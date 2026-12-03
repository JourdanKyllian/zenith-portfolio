'use client';

import { useState } from 'react';
import { usePathname } from 'next/navigation';
import { Ticket, ExternalLink, X } from 'lucide-react';
import { TICKETING_CONFIG } from '@/config/ticketing';

interface TicketingFloatingBannerProps {
  showTicketing: boolean;
}

const DISMISS_STORAGE_KEY = 'zenith_ticketing_banner_dismissed';

/**
 * Encart flottant discret affiché sur l'accueil lorsqu'un événement est actif en base.
 * Utilise uniquement `sessionStorage` pour la fermeture temporaire (zéro cookie).
 */
export default function TicketingFloatingBanner({
  showTicketing,
}: TicketingFloatingBannerProps) {
  const pathname = usePathname();
  const [dismissed, setDismissed] = useState(() => {
    if (typeof window === 'undefined') return false;
    try {
      return sessionStorage.getItem(DISMISS_STORAGE_KEY) === '1';
    } catch {
      return false;
    }
  });

  if (!showTicketing || dismissed || pathname !== '/') {
    return null;
  }

  function handleDismiss() {
    setDismissed(true);
    try {
      sessionStorage.setItem(DISMISS_STORAGE_KEY, '1');
    } catch {
      // Ignore si sessionStorage est indisponible
    }
  }

  return (
    <aside
      aria-label="Événement en cours"
      className="fixed bottom-4 right-4 left-4 sm:left-auto sm:bottom-6 sm:right-6 sm:w-96 z-900 rounded-2xl bg-z-card/95 backdrop-blur-xl border border-z-blue/35 p-5 shadow-[0_12px_40px_rgba(0,0,0,0.65)] animate-fade-up"
    >
      <button
        type="button"
        onClick={handleDismiss}
        aria-label="Fermer l'annonce de billetterie"
        className="absolute top-3.5 right-3.5 p-1.5 rounded-lg text-z-muted hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
      >
        <X size={15} />
      </button>

      <div className="flex items-center gap-2 mb-2.5">
        <span className="relative flex h-2 w-2">
          <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-z-blue opacity-75" />
          <span className="relative inline-flex rounded-full h-2 w-2 bg-z-blue" />
        </span>
        <span className="font-sub text-[10px] font-bold uppercase tracking-[0.25em] text-z-blue">
          Événement en cours
        </span>
      </div>

      <p className="font-display font-bold text-lg uppercase tracking-wide text-white pr-6">
        Billetterie disponible
      </p>
      <p className="font-body text-xs text-z-muted mt-1 leading-relaxed">
        Réservez vos places dès maintenant en suivant ce lien.
      </p>

      <a
        href={TICKETING_CONFIG.url}
        target="_blank"
        rel="noopener noreferrer"
        className="btn-blue mt-4 w-full py-3 px-4 rounded-xl flex items-center justify-center gap-2 text-[10px] font-bold uppercase tracking-[0.2em]"
      >
        <Ticket size={14} />
        Accéder à la billetterie
        <ExternalLink size={12} />
      </a>
    </aside>
  );
}
