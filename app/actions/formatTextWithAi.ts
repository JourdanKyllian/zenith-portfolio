'use server';

import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { supabase } from '@/lib/supabase';
import { verifyAdminAccessToken } from '@/lib/adminAuth';
import { DEFAULT_AI_EDITOR_RULES } from '@/config/defaultAiRules';

export interface FormatAiResult {
  success: boolean;
  html?: string;
  error?: string;
  rateLimited?: boolean;
  retryAfterSeconds?: number;
  retryAtIso?: string;
}

interface GeminiCandidatePart {
  text?: string;
}

interface GeminiResponse {
  candidates?: Array<{
    content?: {
      parts?: GeminiCandidatePart[];
    };
  }>;
  error?: {
    code?: number;
    message?: string;
    status?: string;
    details?: Array<{
      '@type'?: string;
      retryDelay?: string;
    }>;
  };
}

const GEMINI_MODEL = 'gemini-2.5-flash';
const DEFAULT_COOLDOWN_SECONDS = 60;

async function loadEditorRules(): Promise<string> {
  if (supabase && process.env.NEXT_PUBLIC_PORTFOLIO_USER_ID) {
    try {
      const { data } = await supabase
        .from('parametres')
        .select('ai_editor_rules')
        .eq('user_id', process.env.NEXT_PUBLIC_PORTFOLIO_USER_ID)
        .single();

      const customRules = (data as { ai_editor_rules?: string | null } | null)?.ai_editor_rules;
      if (customRules && customRules.trim()) {
        return customRules;
      }
    } catch {
      // Fallback vers le fichier local si la colonne n'existe pas encore
    }
  }

  try {
    const rulesPath = path.join(process.cwd(), 'config', 'EDITOR_AI_RULES.md');
    return await readFile(rulesPath, 'utf8');
  } catch {
    return DEFAULT_AI_EDITOR_RULES;
  }
}

function stripMarkdownFences(raw: string): string {
  return raw
    .replace(/^```(?:html)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
}

/**
 * Conserve uniquement les balises de mise en forme supportées par RichTextEditor.
 */
function sanitizeEditorHtml(rawHtml: string): string {
  const withoutDangerousBlocks = rawHtml
    .replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, '')
    .replace(/<style[\s\S]*?>[\s\S]*?<\/style>/gi, '');

  const allowedTags = new Set(['strong', 'b', 'em', 'i', 'u', 'p', 'br', 'div']);

  return withoutDangerousBlocks.replace(
    /<\/?([a-zA-Z0-9]+)(?:\s+[^>]*)?>/g,
    (fullMatch, tagName: string) => {
      const lower = tagName.toLowerCase();
      if (!allowedTags.has(lower)) return '';
      if (fullMatch.startsWith('</')) return `</${lower}>`;
      if (lower === 'br') return '<br />';
      return `<${lower}>`;
    }
  );
}

function parseRetryDelaySeconds(
  retryAfterHeader: string | null,
  errorData: GeminiResponse['error']
): number | null {
  if (retryAfterHeader) {
    const numeric = Number.parseInt(retryAfterHeader, 10);
    if (Number.isFinite(numeric) && numeric > 0) return numeric;
    const dateMs = Date.parse(retryAfterHeader);
    if (Number.isFinite(dateMs)) {
      const diffSec = Math.ceil((dateMs - Date.now()) / 1000);
      if (diffSec > 0) return diffSec;
    }
  }

  const retryInfo = errorData?.details?.find((d) =>
    d['@type']?.includes('RetryInfo')
  );
  if (retryInfo?.retryDelay) {
    const match = retryInfo.retryDelay.match(/(\d+(?:\.\d+)?)s/);
    if (match) {
      const parsed = Math.ceil(Number.parseFloat(match[1]));
      if (parsed > 0) return parsed;
    }
  }

  const msgMatch = errorData?.message?.match(/retry in\s+(\d+(?:\.\d+)?)s/i);
  if (msgMatch) {
    const parsed = Math.ceil(Number.parseFloat(msgMatch[1]));
    if (parsed > 0) return parsed;
  }

  return null;
}

/**
 * Corrige et met en forme le texte HTML de l'éditeur admin via Gemini (Free Tier)
 * en suivant les règles définies dans `config/EDITOR_AI_RULES.md`.
 */
export async function formatTextWithAi(
  currentHtml: string,
  accessToken?: string | null
): Promise<FormatAiResult> {
  const isAdmin = await verifyAdminAccessToken(accessToken);
  if (!isAdmin) {
    return {
      success: false,
      error: 'Accès non autorisé (session administrateur requise).',
    };
  }

  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    return {
      success: false,
      error: "Clé GEMINI_API_KEY manquante dans la configuration serveur.",
    };
  }

  const plainCheck = currentHtml.replace(/<[^>]*>/g, ' ').trim();
  if (!plainCheck) {
    return {
      success: false,
      error: "Veuillez d'abord saisir un texte à corriger.",
    };
  }

  if (currentHtml.length > 8000) {
    return {
      success: false,
      error: "Le texte est trop long pour être traité en une seule fois.",
    };
  }

  const systemRules = await loadEditorRules();

  try {
    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent?key=${encodeURIComponent(apiKey)}`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          systemInstruction: {
            parts: [{ text: systemRules }],
          },
          contents: [
            {
              role: 'user',
              parts: [
                {
                  text: `Voici le texte à corriger et mettre en page :\n\n${currentHtml}`,
                },
              ],
            },
          ],
          generationConfig: {
            temperature: 0.25,
            maxOutputTokens: 2048,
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
        // Ignore si le corps n'est pas du JSON
      }

      const detectedSeconds = parseRetryDelaySeconds(retryAfterHeader, errorPayload);
      const waitSeconds = detectedSeconds ?? DEFAULT_COOLDOWN_SECONDS;
      const retryAt = new Date(Date.now() + waitSeconds * 1000);

      return {
        success: false,
        rateLimited: true,
        retryAfterSeconds: waitSeconds,
        retryAtIso: retryAt.toISOString(),
        error: detectedSeconds
          ? `Limite gratuite IA atteinte. Déblocage prévu vers ${retryAt.toLocaleTimeString('fr-FR')} (dans ${waitSeconds}s).`
          : `Limite gratuite IA atteinte (429). Bouton temporairement bloqué (${waitSeconds}s avant nouvel essai).`,
      };
    }

    if (!response.ok) {
      let detail = '';
      try {
        const errJson = (await response.json()) as GeminiResponse;
        if (errJson.error?.message) {
          detail = ` : ${errJson.error.message}`;
        }
      } catch {
        // Ignore si le corps n'est pas du JSON
      }
      return {
        success: false,
        error: `Erreur du service IA (${response.status})${detail}`,
      };
    }

    const data = (await response.json()) as GeminiResponse;
    const rawOutput = data.candidates?.[0]?.content?.parts?.[0]?.text;

    if (!rawOutput) {
      return {
        success: false,
        error: "L'IA n'a renvoyé aucun texte.",
      };
    }

    const cleanedHtml = sanitizeEditorHtml(stripMarkdownFences(rawOutput));
    if (!cleanedHtml.trim()) {
      return {
        success: false,
        error: "Le résultat généré est vide.",
      };
    }

    return {
      success: true,
      html: cleanedHtml,
    };
  } catch (err) {
    console.error('Erreur formatTextWithAi :', err);
    return {
      success: false,
      error: "Impossible de joindre le service IA pour le moment.",
    };
  }
}
