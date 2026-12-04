'use server';

import { normalizeTagKey, parseTags } from '@/lib/tags';
import { verifyAdminAccessToken } from '@/lib/adminAuth';

export interface GenerateTagsInput {
  title: string;
  categoryName?: string | null;
  description: string;
  subProjects: Array<{
    titre: string | null;
    description: string | null;
  }>;
  existingTags?: string[];
}

export interface GenerateTagsResult {
  success: boolean;
  tags?: string[];
  error?: string;
  rateLimited?: boolean;
  retryAfterSeconds?: number;
}

interface GeminiResponse {
  candidates?: Array<{
    content?: {
      parts?: Array<{ text?: string }>;
    };
  }>;
  error?: {
    message?: string;
    details?: Array<{
      retryDelay?: string;
    }>;
  };
}

const GEMINI_MODEL = 'gemini-2.5-flash';
const DEFAULT_COOLDOWN_SECONDS = 60;

function stripHtml(html: string | null | undefined): string {
  if (!html) return '';
  return html.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
}

function parseRetryDelaySeconds(
  retryAfterHeader: string | null,
  errorData: GeminiResponse['error']
): number | null {
  if (retryAfterHeader) {
    const parsed = Number.parseInt(retryAfterHeader, 10);
    if (Number.isFinite(parsed) && parsed > 0) return parsed;
  }
  const retryDetail = errorData?.details?.find((d) => typeof d.retryDelay === 'string');
  if (retryDetail?.retryDelay) {
    const match = retryDetail.retryDelay.match(/(\d+(?:\.\d+)?)s/);
    if (match) {
      const secs = Math.ceil(Number.parseFloat(match[1]));
      if (secs > 0) return secs;
    }
  }
  return null;
}

/**
 * Génère entre 4 et 8 hashtags pertinents via Gemini à partir du titre,
 * de la catégorie, de la description du projet et de ses sous-projets enregistrés.
 */
export async function generateTagsWithAi(
  input: GenerateTagsInput,
  accessToken?: string | null
): Promise<GenerateTagsResult> {
  const isAdmin = await verifyAdminAccessToken(accessToken);
  if (!isAdmin) {
    return {
      success: false,
      error: 'Accès non autorisé (session administrateur requise).',
    };
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return {
      success: false,
      error: "Clé API Gemini manquante (GEMINI_API_KEY).",
    };
  }

  const plainDescription = stripHtml(input.description);
  if (!plainDescription || input.subProjects.length === 0) {
    return {
      success: false,
      error: "Ajoutez une description et au moins un sous-projet enregistré avant de générer des tags.",
    };
  }

  const subProjectsSummary = input.subProjects
    .map((sp, index) => {
      const titlePart = sp.titre?.trim() || `Séquence ${index + 1}`;
      const descPart = stripHtml(sp.description);
      return descPart ? `- ${titlePart} : ${descPart}` : `- ${titlePart}`;
    })
    .join('\n');

  const existingTags = parseTags((input.existingTags ?? []).join(' '));
  const existingKeys = new Set(existingTags.map((t) => normalizeTagKey(t)));

  const userPrompt = [
    `Titre du projet : ${input.title || 'Sans titre'}`,
    input.categoryName ? `Catégorie : ${input.categoryName}` : null,
    `Description du projet : ${plainDescription}`,
    `Sous-projets / séquences :\n${subProjectsSummary}`,
    existingTags.length > 0
      ? `Hashtags déjà saisis sur le projet (NE PAS les ré-émettre ni proposer de quasi-doublons) : ${existingTags.join(' ')}`
      : 'Aucun hashtag n’est encore saisi sur ce projet.',
  ]
    .filter(Boolean)
    .join('\n\n');

  const systemInstruction = [
    "Tu es l'assistant éditorial de Zenith Production (studio audiovisuel, vidéo, photo et graphisme).",
    existingTags.length > 0
      ? 'Complète la liste existante avec 2 à 6 nouveaux hashtags complémentaires et pertinents pour la recherche dans la galerie.'
      : 'Génère entre 4 et 8 hashtags pertinents et précis pour la recherche de ce projet dans la galerie.',
    'Règles strictes :',
    '- Base-toi uniquement sur les informations fournies (titre, catégorie, description et sous-projets). N’invente aucun lieu, marque ou matériel absent du contexte.',
    existingTags.length > 0
      ? '- Ne répète JAMAIS un hashtag déjà saisi ni une variante quasi identique (singulier/pluriel ou avec/sans accent).'
      : null,
    '- Formate chaque hashtag en PascalCase sans espace ni caractère spécial (ex: #HandiSport #Aftermovie #DroneFPV #CoupeDeFrance).',
    '- Privilégie des mots-clés utiles pour un client qui cherche ce type de réalisation (discipline, format, type d’événement, ambiance).',
    '- Réponds uniquement avec la liste des nouveaux hashtags séparés par un espace, sans phrase ni commentaire.',
  ]
    .filter(Boolean)
    .join('\n');

  try {
    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent?key=${encodeURIComponent(apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          systemInstruction: {
            parts: [{ text: systemInstruction }],
          },
          contents: [
            {
              role: 'user',
              parts: [{ text: userPrompt }],
            },
          ],
          generationConfig: {
            temperature: 0.3,
            maxOutputTokens: 256,
          },
        }),
        cache: 'no-store',
      }
    );

    if (response.status === 429) {
      const retryAfterHeader = response.headers.get('retry-after');
      let errorPayload: GeminiResponse['error'] | undefined;
      try {
        const errJson = (await response.json()) as GeminiResponse;
        errorPayload = errJson.error;
      } catch {
        // Ignore si non JSON
      }
      const waitSeconds =
        parseRetryDelaySeconds(retryAfterHeader, errorPayload) ?? DEFAULT_COOLDOWN_SECONDS;

      return {
        success: false,
        rateLimited: true,
        retryAfterSeconds: waitSeconds,
        error: `Limite gratuite IA atteinte. Réessayez dans ${waitSeconds}s.`,
      };
    }

    if (!response.ok) {
      return {
        success: false,
        error: `Erreur du service IA (${response.status}).`,
      };
    }

    const data = (await response.json()) as GeminiResponse;
    const rawOutput = data.candidates?.[0]?.content?.parts?.[0]?.text ?? '';
    const generatedTags = parseTags(rawOutput).filter(
      (tag) => !existingKeys.has(normalizeTagKey(tag))
    );

    if (generatedTags.length === 0) {
      return {
        success: false,
        error:
          existingTags.length > 0
            ? 'Aucun nouveau hashtag complémentaire trouvé par rapport à ceux déjà saisis.'
            : "L'IA n'a pu extraire aucun hashtag pertinent.",
      };
    }

    return {
      success: true,
      tags: generatedTags,
    };
  } catch (err) {
    console.error('Erreur generateTagsWithAi :', err);
    return {
      success: false,
      error: "Impossible de joindre le service IA pour le moment.",
    };
  }
}
