import { Suspense } from 'react';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getPublicActiveEvents } from '@/app/actions/ticketing';
import BilletterieClient from '@/components/BilletterieClient';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Billetterie | ZENITH PRODUCTION',
  robots: {
    index: false,
    follow: false,
  },
};

/**
 * Page publique de billetterie (désindexée de Google et masquée en 404
 * tant qu'aucun événement actif n'est présent pour l'utilisateur courant).
 */
export default async function BilletteriePage() {
  const events = await getPublicActiveEvents();
  if (events.length === 0) {
    notFound();
  }

  return (
    <Suspense fallback={null}>
      <BilletterieClient events={events} />
    </Suspense>
  );
}
