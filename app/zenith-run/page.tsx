import type { Metadata } from 'next';
import ZenithRunnerGame from '@/components/ZenithRunnerGame';
import { getTop3Leaderboard } from '@/app/actions/gameLeaderboard';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Zenith Run | ZENITH PRODUCTION',
  robots: {
    index: false,
    follow: false,
  },
};

/**
 * Page Easter Egg du mini-jeu Zenith Run (accessible au clic sur le logo Z dans /about).
 */
export default async function ZenithRunPage() {
  const { top10, season, isContestArchived, endsAt, editionLabel } =
    await getTop3Leaderboard();

  return (
    <ZenithRunnerGame
      initialLeaderboard={top10}
      season={season}
      initialContestArchived={isContestArchived}
      initialEndsAt={endsAt}
      initialEditionLabel={editionLabel}
    />
  );
}
