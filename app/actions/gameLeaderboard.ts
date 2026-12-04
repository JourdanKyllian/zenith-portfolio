'use server';

import { supabase } from '@/lib/supabase';
import { isPseudoOffensive, validateInstaPseudo } from '@/lib/pseudoModeration';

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
  return `${season}-12-24T00:00:00+01:00`;
}

function isContestArchivedForSeason(season: string): boolean {
  return Date.now() >= Date.parse(getContestCutoffIso(season));
}

/**
 * Récupère le Top 3 de la saison courante depuis Supabase.
 */
export async function getTop3Leaderboard(): Promise<{
  top3: LeaderboardEntry[];
  top10: LeaderboardEntry[];
  season: string;
  isContestArchived: boolean;
}> {
  const season = getCurrentParisSeason();
  const cutoffIso = getContestCutoffIso(season);
  const isContestArchived = isContestArchivedForSeason(season);
  const userId = process.env.NEXT_PUBLIC_PORTFOLIO_USER_ID;

  if (!supabase || !userId) {
    return { top3: [], top10: [], season, isContestArchived };
  }

  try {
    const { data, error } = await supabase
      .from('game_scores')
      .select('pseudo, score')
      .eq('user_id', userId)
      .eq('season', season)
      .lt('updated_at', cutoffIso)
      .order('score', { ascending: false })
      .order('updated_at', { ascending: true })
      .limit(25);

    if (error || !data) {
      return { top3: [], top10: [], season, isContestArchived };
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
    };
  } catch {
    return { top3: [], top10: [], season, isContestArchived };
  }
}

/**
 * Enregistre ou met à jour le meilleur score d'un joueur pour la saison active,
 * puis retourne son record personnel, son rang et le Top 3 actualisé.
 */
export async function submitGameScore(
  rawPseudo: string,
  rawDistance: number
): Promise<SubmitScoreResult> {
  const season = getCurrentParisSeason();
  const isContestArchived = isContestArchivedForSeason(season);
  const cutoffIso = getContestCutoffIso(season);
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
    };
  }

  if (!supabase || !userId || !validation.valid) {
    return {
      top3: [],
      top10: [],
      personalBest: distance,
      rank: null,
      isNewPersonalBest: false,
      isTop3: false,
      season,
      isContestArchived: false,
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

    const [{ top3, top10 }, { count: higherCount }] = await Promise.all([
      getTop3Leaderboard(),
      supabase
        .from('game_scores')
        .select('*', { count: 'exact', head: true })
        .eq('user_id', userId)
        .eq('season', season)
        .lt('updated_at', cutoffIso)
        .gt('score', personalBest),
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
    };
  }
}
