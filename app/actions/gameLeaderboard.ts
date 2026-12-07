'use server';

import { createHmac, timingSafeEqual } from 'node:crypto';
import { supabase } from '@/lib/supabase';
import {
  isPseudoOffensive,
  validateInstaPseudo,
  type PseudoValidationResult,
} from '@/lib/pseudoModeration';

export interface LeaderboardEntry {
  pseudo: string;
  score: number;
}

export interface SubmitScoreResult {
  top3: LeaderboardEntry[];
  top10: LeaderboardEntry[];
  personalBest: number;
  rank: number | null;
  isNewPersonalBest: boolean;
  isTop3: boolean;
  season: string;
  isContestArchived: boolean;
  endsAt: string | null;
  editionLabel: string;
}

interface GameEditionRow {
  id: number;
  label: string;
  season_key: string;
  starts_at: string;
  ends_at: string | null;
}

/**
 * Calcule la saison annuelle en cours (heure de Paris).
 * La réinitialisation a lieu chaque 31 janvier à 00h00 Europe/Paris :
 * du 1er au 30 janvier, la saison active reste celle de l'année précédente.
 */
function getCurrentParisSeason(): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Paris',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date());

  const year = Number(parts.find((p) => p.type === 'year')?.value ?? '2026');
  const month = Number(parts.find((p) => p.type === 'month')?.value ?? '1');
  const day = Number(parts.find((p) => p.type === 'day')?.value ?? '1');

  if (month === 1 && day < 31) {
    return String(year - 1);
  }
  return String(year);
}

/**
 * Date limite du concours pour la saison donnée : 23 décembre à 23h59:59 Europe/Paris
 * (soit archivage strict à partir du 24 décembre à 00h00:00 +01:00).
 */
function getContestCutoffIso(season: string): string {
  return `${season}-12-23T23:59:59+01:00`;
}

async function getActiveEdition(): Promise<{
  season: string;
  cutoffIso: string | null;
  isContestArchived: boolean;
  editionLabel: string;
}> {
  const fallbackSeason = getCurrentParisSeason();
  const fallbackCutoff = getContestCutoffIso(fallbackSeason);
  const userId = process.env.NEXT_PUBLIC_PORTFOLIO_USER_ID;

  if (supabase && userId) {
    try {
      const { data, error } = await supabase
        .from('game_editions')
        .select('id, label, season_key, starts_at, ends_at')
        .eq('user_id', userId)
        .order('starts_at', { ascending: false })
        .limit(1)
        .maybeSingle();

      if (!error && data) {
        const edition = data as GameEditionRow;
        const isArchived = edition.ends_at
          ? Date.now() >= Date.parse(edition.ends_at)
          : false;
        return {
          season: edition.season_key,
          cutoffIso: edition.ends_at,
          isContestArchived: isArchived,
          editionLabel: edition.label,
        };
      }
    } catch {
      // Fallback si la table game_editions n'est pas encore créée
    }
  }

  return {
    season: fallbackSeason,
    cutoffIso: fallbackCutoff,
    isContestArchived: Date.now() >= Date.parse(fallbackCutoff),
    editionLabel: `Saison ${fallbackSeason}`,
  };
}

function getRunTokenSecret(): string {
  return (
    process.env.GAME_RUN_SECRET ||
    process.env.STRIPE_SECRET_KEY ||
    process.env.GEMINI_API_KEY ||
    process.env.NEXT_PUBLIC_PORTFOLIO_USER_ID ||
    'zenith-run-dev-secret'
  );
}

function signRunPayload(payloadB64: string): string {
  return createHmac('sha256', getRunTokenSecret())
    .update(payloadB64)
    .digest('base64url');
}

/**
 * Vérification sémantique légère via Gemini pour bloquer les jeux de mots,
 * références suggestives/extrémistes ou contournements absents du dictionnaire local.
 * En cas d'indisponibilité ou de quota atteint, laisse passer pour ne pas bloquer le jeu.
 */
async function isPseudoBlockedByAi(pseudo: string): Promise<boolean> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) return false;

  try {
    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          systemInstruction: {
            parts: [
              {
                text: [
                  'Tu es modérateur pour le classement public tout public d’un studio audiovisuel français (Zenith Production).',
                  'Évalue uniquement si le pseudonyme Instagram fourni est inapproprié : insulte, vulgarité, connotation sexuelle/suggestive (ex: big_daddy, sugar_daddy, milf), haine, racisme, figure/référence totalitaire/extrémiste (ex: mein_kampf), drogue ou violence.',
                  'Tolère les pseudos normaux, prénoms, noms de famille, pseudos créatifs/gaming/photo/vidéo innocents.',
                  'Réponds uniquement par un seul mot : BLOCK ou OK.',
                ].join('\n'),
              },
            ],
          },
          contents: [
            {
              role: 'user',
              parts: [{ text: `Pseudonyme à vérifier : ${pseudo}` }],
            },
          ],
          generationConfig: {
            temperature: 0,
            maxOutputTokens: 8,
            thinkingConfig: {
              thinkingBudget: 0,
            },
          },
        }),
        cache: 'no-store',
      }
    );

    if (!response.ok) return false;
    const data = (await response.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    const verdict = data.candidates?.[0]?.content?.parts?.[0]?.text?.trim().toUpperCase() ?? '';
    return verdict.startsWith('BLOCK');
  } catch {
    return false;
  }
}

/**
 * Valide un pseudonyme côté serveur (format Instagram + dictionnaire local + modération IA Gemini).
 */
export async function validateGamePseudoServer(
  rawInput: string
): Promise<PseudoValidationResult> {
  const localCheck = validateInstaPseudo(rawInput);
  if (!localCheck.valid) {
    return localCheck;
  }

  const aiBlocked = await isPseudoBlockedByAi(localCheck.pseudo);
  if (aiBlocked) {
    return {
      valid: false,
      pseudo: localCheck.pseudo,
      error: 'Ce pseudonyme n’est pas autorisé dans le classement.',
    };
  }

  return localCheck;
}

/**
 * Crée un jeton signé côté serveur au démarrage d'une partie pour vérifier
 * la durée réelle écoulée entre le début et le Game Over (anti-speedhack / anti-replay).
 */
export async function startGameRun(rawPseudo: string): Promise<string | null> {
  const { isContestArchived } = await getActiveEdition();
  if (isContestArchived) return null;

  const validation = validateInstaPseudo(rawPseudo);
  if (!validation.valid) return null;

  const payload = JSON.stringify({
    p: validation.pseudo,
    t: Date.now(),
  });
  const payloadB64 = Buffer.from(payload, 'utf8').toString('base64url');
  const sig = signRunPayload(payloadB64);
  return `${payloadB64}.${sig}`;
}

function verifyRunToken(
  token: string | null | undefined,
  expectedPseudo: string,
  claimedDistance: number
): boolean {
  if (!token || !token.includes('.')) return false;
  const [payloadB64, sig] = token.split('.');
  if (!payloadB64 || !sig) return false;

  const expectedSig = signRunPayload(payloadB64);
  const sigBuf = Buffer.from(sig);
  const expectedBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expectedBuf.length || !timingSafeEqual(sigBuf, expectedBuf)) {
    return false;
  }

  try {
    const parsed = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8')) as {
      p?: string;
      t?: number;
    };
    if (parsed.p !== expectedPseudo || typeof parsed.t !== 'number') {
      return false;
    }

    const elapsedSeconds = (Date.now() - parsed.t) / 1000;
    if (elapsedSeconds < 0 || elapsedSeconds > 3600 * 4) {
      return false;
    }

    // Vitesse max physique du jeu : 13.8 px/frame * 60 fps / 14 px/m = 59.14 m/s (+ marge 5% et grâce réseau 20m)
    const maxPossibleMeters = elapsedSeconds * 62 + 20;
    return claimedDistance <= maxPossibleMeters;
  } catch {
    return false;
  }
}

/**
 * Récupère le Top 3 de la saison courante depuis Supabase.
 */
export async function getTop3Leaderboard(): Promise<{
  top3: LeaderboardEntry[];
  top10: LeaderboardEntry[];
  season: string;
  isContestArchived: boolean;
  endsAt: string | null;
  editionLabel: string;
}> {
  const { season, cutoffIso, isContestArchived, editionLabel } = await getActiveEdition();
  const userId = process.env.NEXT_PUBLIC_PORTFOLIO_USER_ID;

  if (!supabase || !userId) {
    return {
      top3: [],
      top10: [],
      season,
      isContestArchived,
      endsAt: cutoffIso,
      editionLabel,
    };
  }

  try {
    let query = supabase
      .from('game_scores')
      .select('pseudo, score')
      .eq('user_id', userId)
      .eq('season', season);

    if (cutoffIso) {
      query = query.lte('updated_at', cutoffIso);
    }

    const { data, error } = await query
      .order('score', { ascending: false })
      .order('updated_at', { ascending: true })
      .limit(25);

    if (error || !data) {
      return {
        top3: [],
        top10: [],
        season,
        isContestArchived,
        endsAt: cutoffIso,
        editionLabel,
      };
    }

    const top10 = (data as LeaderboardEntry[])
      .filter((entry) => !isPseudoOffensive(entry.pseudo))
      .slice(0, 10)
      .map((entry) => ({
        pseudo: entry.pseudo,
        score: entry.score,
      }));

    return {
      top3: top10.slice(0, 3),
      top10,
      season,
      isContestArchived,
      endsAt: cutoffIso,
      editionLabel,
    };
  } catch {
    return {
      top3: [],
      top10: [],
      season,
      isContestArchived,
      endsAt: cutoffIso,
      editionLabel,
    };
  }
}

/**
 * Enregistre ou met à jour le meilleur score d'un joueur pour la saison active,
 * puis retourne son record personnel, son rang et le Top 3 actualisé.
 */
export async function submitGameScore(
  rawPseudo: string,
  rawDistance: number,
  runToken?: string | null
): Promise<SubmitScoreResult> {
  const { season, cutoffIso, isContestArchived, editionLabel } = await getActiveEdition();
  const validation = validateInstaPseudo(rawPseudo);
  const pseudo = validation.pseudo;
  const distance = Math.max(0, Math.min(999999, Math.floor(rawDistance)));
  const userId = process.env.NEXT_PUBLIC_PORTFOLIO_USER_ID;

  if (isContestArchived) {
    const { top3, top10 } = await getTop3Leaderboard();
    return {
      top3,
      top10,
      personalBest: distance,
      rank: null,
      isNewPersonalBest: false,
      isTop3: false,
      season,
      isContestArchived: true,
      endsAt: cutoffIso,
      editionLabel,
    };
  }

  if (!supabase || !userId || !validation.valid || !verifyRunToken(runToken, pseudo, distance)) {
    const { top3, top10 } = await getTop3Leaderboard();
    return {
      top3,
      top10,
      personalBest: distance,
      rank: null,
      isNewPersonalBest: false,
      isTop3: false,
      season,
      isContestArchived: false,
      endsAt: cutoffIso,
      editionLabel,
    };
  }

  try {
    const { data: existing } = await supabase
      .from('game_scores')
      .select('id, score')
      .eq('user_id', userId)
      .eq('season', season)
      .eq('pseudo', pseudo)
      .maybeSingle();

    if (!existing && (await isPseudoBlockedByAi(pseudo))) {
      const { top3, top10 } = await getTop3Leaderboard();
      return {
        top3,
        top10,
        personalBest: distance,
        rank: null,
        isNewPersonalBest: false,
        isTop3: false,
        season,
        isContestArchived: false,
        endsAt: cutoffIso,
        editionLabel,
      };
    }

    let personalBest = distance;
    let isNewPersonalBest = false;

    if (existing) {
      const prevScore = (existing as { id: number; score: number }).score;
      if (distance > prevScore) {
        await supabase
          .from('game_scores')
          .update({ score: distance, updated_at: new Date().toISOString() })
          .eq('id', (existing as { id: number; score: number }).id);
        isNewPersonalBest = true;
      } else {
        personalBest = prevScore;
      }
    } else if (distance > 0) {
      await supabase.from('game_scores').insert([
        {
          user_id: userId,
          season,
          pseudo,
          score: distance,
        },
      ]);
      isNewPersonalBest = true;
    }

    let countQuery = supabase
      .from('game_scores')
      .select('*', { count: 'exact', head: true })
      .eq('user_id', userId)
      .eq('season', season)
      .gt('score', personalBest);

    if (cutoffIso) {
      countQuery = countQuery.lte('updated_at', cutoffIso);
    }

    const [{ top3, top10 }, { count: higherCount }] = await Promise.all([
      getTop3Leaderboard(),
      countQuery,
    ]);

    const rank = typeof higherCount === 'number' ? higherCount + 1 : null;
    const isTop3 = rank !== null && rank <= 3 && personalBest > 0;

    return {
      top3,
      top10,
      personalBest,
      rank,
      isNewPersonalBest,
      isTop3,
      season,
      isContestArchived: false,
      endsAt: cutoffIso,
      editionLabel,
    };
  } catch (err) {
    console.error('Erreur submitGameScore :', err);
    return {
      top3: [],
      top10: [],
      personalBest: distance,
      rank: null,
      isNewPersonalBest: false,
      isTop3: false,
      season,
      isContestArchived: false,
      endsAt: cutoffIso,
      editionLabel,
    };
  }
}
