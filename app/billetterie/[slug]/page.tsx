import { Suspense } from 'react';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getPublicEventBySlug } from '@/app/actions/ticketing';
import BilletterieClient from '@/components/BilletterieClient';

export const dynamic = 'force-dynamic';

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const event = await getPublicEventBySlug(slug);
  return {
    title: event ? `${event.title} | Billetterie ZENITH` : 'Billetterie | ZENITH PRODUCTION',
    robots: {
      index: false,
      follow: false,
    },
  };
}

/**
 * Page dédiée à un événement de la billetterie (`/billetterie/[slug]`).
 */
export default async function BilletterieEventPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const event = await getPublicEventBySlug(slug);
  if (!event) {
    notFound();
  }

  return (
    <Suspense fallback={null}>
      <BilletterieClient events={[event]} initialSelectedSlug={event.slug} />
    </Suspense>
  );
}
