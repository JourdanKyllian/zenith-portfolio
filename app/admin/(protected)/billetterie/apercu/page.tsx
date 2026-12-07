'use client';

import { useEffect, useState, Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { ArrowLeft, Loader2 } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import {
  getAdminEventsWithStats,
  type EventWithAvailability,
} from '@/app/actions/ticketing';
import BilletterieClient from '@/components/BilletterieClient';

function AdminBilletteriePreviewContent() {
  const searchParams = useSearchParams();
  const isEmbed = searchParams.get('embed') === '1';

  const [events, setEvents] = useState<EventWithAvailability[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    let active = true;
    supabase.auth.getSession().then(({ data: { session } }) => {
      if (!active) return;
      getAdminEventsWithStats(session?.access_token).then((res) => {
        if (!active) return;
        setEvents(res.events);
        setIsLoading(false);
      });
    });
    return () => {
      active = false;
    };
  }, []);

  return (
    <div className="relative min-h-screen bg-z-bg">
      {!isEmbed && (
        <div className="sticky top-0 z-50 bg-z-card/95 backdrop-blur-md border-b border-z-border px-4 sm:px-6 py-3 flex items-center justify-between gap-4">
          <Link
            href="/admin/billetterie"
            className="inline-flex items-center gap-2 text-xs font-sub font-bold uppercase tracking-widest text-z-muted hover:text-white transition-colors"
          >
            <ArrowLeft size={14} /> Retour à la gestion billetterie
          </Link>

          <span className="font-sub text-[10px] font-bold uppercase tracking-[0.2em] text-amber-400 bg-amber-500/10 border border-amber-500/30 px-3 py-1 rounded-full">
            Aperçu Admin (Actifs + Brouillons)
          </span>
        </div>
      )}

      {isLoading ? (
        <div className="min-h-[60vh] flex items-center justify-center text-z-muted text-xs font-sub uppercase tracking-widest gap-2">
          <Loader2 size={16} className="animate-spin text-z-blue" />
          Chargement de la boutique...
        </div>
      ) : events.length === 0 ? (
        <div className="min-h-[60vh] flex flex-col items-center justify-center text-center px-6 space-y-4">
          <p className="font-display font-bold text-2xl uppercase text-white">
            Aucun événement à prévisualiser
          </p>
          <p className="font-body text-sm text-z-muted max-w-md">
            Créez d&apos;abord un événement (même en brouillon) dans la gestion de la billetterie pour voir le rendu complet de la boutique ici.
          </p>
          {!isEmbed && (
            <Link
              href="/admin/billetterie"
              className="btn-blue px-6 py-3 rounded-lg text-xs font-bold uppercase tracking-widest"
            >
              Créer un événement
            </Link>
          )}
        </div>
      ) : (
        <Suspense fallback={null}>
          <BilletterieClient events={events} previewMode />
        </Suspense>
      )}
    </div>
  );
}

/**
 * Page d'aperçu plein écran de la boutique billetterie réservée à l'administrateur
 * (`/admin/billetterie/apercu`). Affiche à la fois les événements actifs et les brouillons.
 */
export default function AdminBilletteriePreviewPage() {
  return (
    <Suspense fallback={null}>
      <AdminBilletteriePreviewContent />
    </Suspense>
  );
}
