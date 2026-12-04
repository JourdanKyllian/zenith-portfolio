'use server';

import { verifyAdminAccessToken } from '@/lib/adminAuth';

export interface TranscribeAiResult {
  success: boolean;
  text?: string;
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
      '@type'?: string;
      retryDelay?: string;
    }>;
  };
}

const GEMINI_MODEL = 'gemini-2.5-flash';
const DEFAULT_COOLDOWN_SECONDS = 60;

function parseRetryDelaySeconds(
  retryAfterHeader: string | null,
  errorData: GeminiResponse['error']
): number | null {
  if (retryAfterHeader) {
    const numeric = Number.parseInt(retryAfterHeader, 10);
    if (Number.isFinite(numeric) && numeric > 0) return numeric;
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
  return null;
}

/**
 * Transcrit un enregistrement audio en français via la compréhension audio native de Gemini.
 */
export async function transcribeAudioWithAi(
  formData: FormData,
  accessToken?: string | null
): Promise<TranscribeAiResult> {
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
      error: 'Clé GEMINI_API_KEY manquante dans la configuration serveur.',
    };
  }

  const audioFile = formData.get('audio');
  if (!(audioFile instanceof File) || audioFile.size === 0) {
    return {
      success: false,
      error: 'Aucun enregistrement audio reçu.',
    };
  }

  if (audioFile.size > 4 * 1024 * 1024) {
    return {
      success: false,
      error: "L'enregistrement est trop long. Essayez des dictées plus courtes.",
    };
  }

  const arrayBuffer = await audioFile.arrayBuffer();
  const base64Audio = Buffer.from(arrayBuffer).toString('base64');
  const mimeType = audioFile.type.split(';')[0] || 'audio/webm';

  try {
    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent?key=${encodeURIComponent(apiKey)}`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          contents: [
            {
              role: 'user',
              parts: [
                {
                  text: "Transcris fidèlement cet enregistrement vocal en français avec une ponctuation naturelle et propre. N'invente rien, ne résume pas et retourne uniquement le texte transcrit sans commentaire.",
                },
                {
                  inlineData: {
                    mimeType,
                    data: base64Audio,
                  },
                },
              ],
            },
          ],
          generationConfig: {
            temperature: 0.1,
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
        error: detectedSeconds
          ? `Limite gratuite IA atteinte. Déblocage prévu vers ${retryAt.toLocaleTimeString('fr-FR')} (dans ${waitSeconds}s).`
          : `Limite gratuite IA atteinte (429). Patientez ${waitSeconds}s.`,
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
        error: `Erreur lors de la transcription (${response.status})${detail}`,
      };
    }

    const data = (await response.json()) as GeminiResponse;
    const text = data.candidates?.[0]?.content?.parts?.[0]?.text?.trim();

    if (!text) {
      return {
        success: false,
        error: 'Aucune parole détectée dans l’enregistrement.',
      };
    }

    return {
      success: true,
      text,
    };
  } catch (err) {
    console.error('Erreur transcribeAudioWithAi :', err);
    return {
      success: false,
      error: 'Impossible de joindre le service de transcription.',
    };
  }
}
