'use client';

import { useState, useEffect, useRef } from 'react';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';
import {
  Calendar,
  MapPin,
  Ticket,
  Users,
  CheckCircle2,
  AlertCircle,
  Loader2,
  ArrowLeft,
  ArrowRight,
} from 'lucide-react';
import {
  getTicketingChallenge,
  type EventWithAvailability,
  type TicketingChallenge,
} from '@/app/actions/ticketing';
import StudioLightBackdrop from '@/components/StudioLightBackdrop';

function resolvePosterImageUrl(urlOrId: string | null | undefined): string | null {
  if (!urlOrId) return null;
  const trimmed = urlOrId.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith('http') && !trimmed.includes('drive.google.com')) {
    return trimmed;
  }
  if (!trimmed.includes('/')) {
    return `https://drive.google.com/thumbnail?id=${trimmed}&sz=w1600`;
  }
  const fileDMatch = trimmed.match(/\/d\/([a-zA-Z0-9-_]+)/);
  if (fileDMatch) {
    return `https://drive.google.com/thumbnail?id=${fileDMatch[1]}&sz=w1600`;
  }
  const idParamMatch = trimmed.match(/id=([a-zA-Z0-9-_]+)/);
  if (idParamMatch) {
    return `https://drive.google.com/thumbnail?id=${idParamMatch[1]}&sz=w1600`;
  }
  return null;
}

interface BilletterieClientProps {
  events: EventWithAvailability[];
  previewMode?: boolean;
  initialSelectedSlug?: string | null;
}

const MAX_TICKETS_PER_ORDER = 5;

async function solveProofOfWork(
  salt: string,
  ts: number,
  difficulty: number
): Promise<string> {
  const prefix = '0'.repeat(difficulty);
  const encoder = new TextEncoder();
  let nonce = 0;

  while (true) {
    const data = encoder.encode(`${salt}:${ts}:${nonce}`);
    const hashBuffer = await crypto.subtle.digest('SHA-256', data);
    const hashArray = Array.from(new Uint8Array(hashBuffer));
    const hashHex = hashArray.map((b) => b.toString(16).padStart(2, '0')).join('');
    if (hashHex.startsWith(prefix)) return nonce.toString();
    nonce += 1;
  }
}

/**
 * Interface publique de réservation de billets (Stripe Checkout) avec protection anti-bot
 * Proof-of-Work, limite à 5 billets par personne et acceptation des CGV.
 */
export default function BilletterieClient({
  events,
  previewMode = false,
  initialSelectedSlug = null,
}: BilletterieClientProps) {
  const searchParams = useSearchParams();
  const statusParam = previewMode ? null : searchParams.get('status');
  const codeParam = previewMode ? null : searchParams.get('code');

  const [previewSlug, setPreviewSlug] = useState<string | null>(initialSelectedSlug);
  const [quantity, setQuantity] = useState(1);
  const [buyerName, setBuyerName] = useState('');
  const [buyerEmail, setBuyerEmail] = useState('');
  const [acceptedCgv, setAcceptedCgv] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const challengeRef = useRef<TicketingChallenge | null>(null);

  useEffect(() => {
    if (previewMode) return;
    let active = true;
    getTicketingChallenge().then((challenge) => {
      if (active) challengeRef.current = challenge;
    });
    return () => {
      active = false;
    };
  }, [previewMode]);

  const resolvedSlug = previewMode ? previewSlug : initialSelectedSlug;
  const activeEvent = resolvedSlug
    ? events.find((e) => e.slug === resolvedSlug) ?? null
    : null;

  const maxQty = activeEvent
    ? Math.min(MAX_TICKETS_PER_ORDER, activeEvent.available_seats)
    : 0;
  const safeQty = maxQty > 0 ? Math.min(quantity, maxQty) : 0;
  const totalEuros = activeEvent
    ? ((activeEvent.price_cents * safeQty) / 100).toFixed(2).replace('.', ',')
    : '0,00';

  async function handleCheckout(e: React.FormEvent) {
    e.preventDefault();
    if (previewMode) {
      setErrorMessage('Mode aperçu administrateur : le paiement est désactivé ici.');
      return;
    }
    if (!activeEvent || safeQty <= 0 || isSubmitting) return;
    if (!acceptedCgv) {
      setErrorMessage('Veuillez accepter les CGV et mentions légales pour continuer.');
      return;
    }

    setIsSubmitting(true);
    setErrorMessage(null);

    try {
      let challenge = challengeRef.current;
      if (!challenge) {
        challenge = await getTicketingChallenge();
        challengeRef.current = challenge;
      }

      const nonce = await solveProofOfWork(
        challenge.salt,
        challenge.ts,
        challenge.difficulty
      );

      const response = await fetch('/api/ticketing/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          eventId: activeEvent.id,
          quantity: safeQty,
          buyerName,
          buyerEmail,
          acceptedCgv,
          pow: {
            salt: challenge.salt,
            ts: challenge.ts,
            difficulty: challenge.difficulty,
            sig: challenge.sig,
            nonce,
          },
        }),
      });

      const data = (await response.json()) as { url?: string; error?: string };
      if (!response.ok || !data.url) {
        setErrorMessage(data.error || 'Impossible de lancer le paiement.');
        challengeRef.current = await getTicketingChallenge();
        setIsSubmitting(false);
        return;
      }

      window.location.assign(data.url);
    } catch {
      setErrorMessage('Erreur réseau lors de la connexion à Stripe.');
      challengeRef.current = await getTicketingChallenge();
      setIsSubmitting(false);
    }
  }

  return (
    <main className="min-h-screen bg-z-bg text-z-text pt-32 pb-20 px-6 relative overflow-hidden">
      <StudioLightBackdrop variant="warm" />

      <div className="max-w-5xl mx-auto relative z-10 space-y-10">
        <div>
          {activeEvent ? (
            previewMode ? (
              <button
                type="button"
                onClick={() => {
                  setPreviewSlug(null);
                  setErrorMessage(null);
                }}
                className="inline-flex items-center gap-2 text-[11px] font-sub font-bold uppercase tracking-widest text-z-blue hover:text-white transition-colors mb-6 cursor-pointer"
              >
                <ArrowLeft size={14} /> Tous les événements
              </button>
            ) : (
              <Link
                href="/billetterie"
                className="inline-flex items-center gap-2 text-[11px] font-sub font-bold uppercase tracking-widest text-z-blue hover:text-white transition-colors mb-6"
              >
                <ArrowLeft size={14} /> Tous les événements
              </Link>
            )
          ) : (
            <Link
              href="/"
              className="inline-flex items-center gap-2 text-[11px] font-sub font-bold uppercase tracking-widest text-z-blue hover:text-white transition-colors mb-6"
            >
              <ArrowLeft size={14} /> Retour au portfolio
            </Link>
          )}
          <span className="font-sub text-z-blue text-[10px] font-bold uppercase tracking-[0.4em] block mb-3">
            {activeEvent ? 'Réservation en ligne' : 'Événements Officiels'}
          </span>
          <h1 className="font-display font-bold text-4xl sm:text-7xl uppercase tracking-tighter leading-none">
            {activeEvent ? (
              activeEvent.title
            ) : (
              <>
                Billetterie <span className="text-glow">Zenith</span>
              </>
            )}
          </h1>
        </div>

        {previewMode && (
          <div className="p-4 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-300 text-xs font-body flex items-center justify-between gap-3">
            <span>
              <strong>Aperçu boutique (Admin)</strong> — Vous visualisez le rendu client exact, y compris vos événements en brouillon.
            </span>
          </div>
        )}

        {statusParam === 'success' && (
          <div className="p-6 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 flex items-start gap-4">
            <CheckCircle2 size={24} className="text-emerald-400 shrink-0 mt-0.5" />
            <div>
              <h2 className="font-display font-bold text-xl uppercase text-white">
                Paiement reçu — Merci !
              </h2>
              <p className="font-body text-sm text-z-text/85 mt-1">
                Votre billet {codeParam ? `(${codeParam}) ` : ''}est en cours de confirmation et vous sera envoyé par e-mail d&apos;ici quelques secondes.
              </p>
            </div>
          </div>
        )}

        {statusParam === 'cancel' && (
          <div className="p-5 rounded-2xl bg-amber-500/10 border border-amber-500/30 flex items-start gap-3 text-amber-300 text-sm font-body">
            <AlertCircle size={18} className="shrink-0 mt-0.5" />
            <span>Le paiement a été annulé. Vos places ont été libérées.</span>
          </div>
        )}

        {!activeEvent ? (
          <section className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {events.map((ev) => {
              const priceLabel = (ev.price_cents / 100).toFixed(2).replace('.', ',');
              const isSoldOut = ev.available_seats <= 0;
              const posterImg = resolvePosterImageUrl(ev.poster_url);

              const cardContent = (
                <article className="h-full rounded-2xl bg-z-card border border-z-border hover:border-z-blue/50 transition-all duration-300 flex flex-col justify-between shadow-2xl group overflow-hidden">
                  {posterImg && (
                    <div className="relative aspect-16/9 w-full overflow-hidden border-b border-z-border/60 bg-z-bg">
                      <img
                        src={posterImg}
                        alt={ev.title}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                      />
                    </div>
                  )}
                  <div className="p-7 flex-1 flex flex-col justify-between gap-6">
                  <div className="space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 font-sub text-[10px] font-bold uppercase tracking-[0.2em] text-z-blue bg-z-blue/10 border border-z-blue/20 px-3 py-1 rounded-full">
                        <Ticket size={12} /> Événement
                      </span>
                      <div className="flex items-center gap-2">
                        {previewMode && !ev.is_active && (
                          <span className="font-sub text-[10px] font-bold uppercase tracking-widest px-2.5 py-1 rounded-full border text-amber-400 bg-amber-500/10 border-amber-500/30">
                            Brouillon
                          </span>
                        )}
                        <span
                          className={`font-sub text-[10px] font-bold uppercase tracking-widest px-3 py-1 rounded-full border ${
                            !isSoldOut
                              ? 'text-emerald-400 bg-emerald-500/10 border-emerald-500/20'
                              : 'text-red-400 bg-red-500/10 border-red-500/20'
                          }`}
                        >
                          {!isSoldOut
                            ? `${ev.available_seats} place${ev.available_seats > 1 ? 's' : ''}`
                            : 'Complet'}
                        </span>
                      </div>
                    </div>

                    <h2 className="font-display font-bold text-2xl sm:text-3xl uppercase tracking-wide text-white group-hover:text-z-blue transition-colors">
                      {ev.title}
                    </h2>

                    {ev.description && (
                      <p className="font-body text-xs sm:text-sm text-z-text/75 leading-relaxed line-clamp-3">
                        {ev.description}
                      </p>
                    )}

                    <div className="space-y-1.5 pt-2 text-xs text-z-muted font-body">
                      <p className="flex items-center gap-2">
                        <Calendar size={14} className="text-z-blue shrink-0" />
                        <span>
                          {new Date(ev.event_date).toLocaleString('fr-FR', {
                            dateStyle: 'long',
                            timeStyle: 'short',
                          })}
                        </span>
                      </p>
                      <p className="flex items-center gap-2">
                        <MapPin size={14} className="text-z-blue shrink-0" />
                        <span>{ev.venue}</span>
                      </p>
                    </div>
                  </div>

                  <div className="pt-4 border-t border-z-border/70 flex items-center justify-between gap-4">
                    <div>
                      <span className="block font-sub text-[9px] uppercase tracking-widest text-z-muted">
                        Tarif
                      </span>
                      <span className="font-display font-bold text-2xl text-white">
                        {priceLabel} €
                      </span>
                    </div>

                    <span className="btn-blue px-5 py-2.5 rounded-xl text-[11px] font-bold uppercase tracking-widest inline-flex items-center gap-2 group-hover:scale-[1.02] transition-transform">
                      {isSoldOut ? 'Voir les détails' : 'Réserver'}
                      <ArrowRight size={14} />
                    </span>
                  </div>
                  </div>
                </article>
              );

              if (previewMode) {
                return (
                  <button
                    key={ev.id}
                    type="button"
                    onClick={() => {
                      setPreviewSlug(ev.slug);
                      setQuantity(1);
                      setErrorMessage(null);
                    }}
                    className="text-left w-full cursor-pointer"
                  >
                    {cardContent}
                  </button>
                );
              }

              return (
                <Link key={ev.id} href={`/billetterie/${ev.slug}`} className="block">
                  {cardContent}
                </Link>
              );
            })}
          </section>
        ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
          {/* Détails de l'événement */}
          <div className="lg:col-span-7 rounded-2xl bg-z-card border border-z-border shadow-2xl overflow-hidden">
            {resolvePosterImageUrl(activeEvent.poster_url) && (
              <div className="relative aspect-16/9 w-full overflow-hidden border-b border-z-border/60 bg-z-bg">
                <img
                  src={resolvePosterImageUrl(activeEvent.poster_url) ?? ''}
                  alt={activeEvent.title}
                  className="w-full h-full object-cover"
                />
              </div>
            )}
            <div className="p-7 sm:p-9 space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <span className="inline-flex items-center gap-2 font-sub text-[10px] font-bold uppercase tracking-[0.2em] text-z-blue bg-z-blue/10 border border-z-blue/20 px-3 py-1.5 rounded-full">
                <Ticket size={13} /> Projection &amp; Rencontre
              </span>
              <span
                className={`font-sub text-[10px] font-bold uppercase tracking-widest px-3 py-1.5 rounded-full border ${
                  activeEvent.available_seats > 0
                    ? 'text-emerald-400 bg-emerald-500/10 border-emerald-500/20'
                    : 'text-red-400 bg-red-500/10 border-red-500/20'
                }`}
              >
                {activeEvent.available_seats > 0
                  ? `${activeEvent.available_seats} place${activeEvent.available_seats > 1 ? 's' : ''} restante${activeEvent.available_seats > 1 ? 's' : ''}`
                  : 'Complet'}
              </span>
            </div>

            <h2 className="font-display font-bold text-3xl sm:text-4xl uppercase tracking-wide text-white">
              {activeEvent.title}
            </h2>

            {activeEvent.description && (
              <p className="font-body text-sm sm:text-base text-z-text/80 leading-relaxed whitespace-pre-line">
                {activeEvent.description}
              </p>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-4 border-t border-z-border/70">
              <div className="flex items-start gap-3">
                <Calendar size={18} className="text-z-blue shrink-0 mt-0.5" />
                <div>
                  <p className="font-sub text-[10px] uppercase tracking-widest text-z-muted">
                    Date &amp; Heure
                  </p>
                  <p className="font-body text-sm text-white mt-0.5">
                    {new Date(activeEvent.event_date).toLocaleString('fr-FR', {
                      dateStyle: 'long',
                      timeStyle: 'short',
                    })}
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3">
                <MapPin size={18} className="text-z-blue shrink-0 mt-0.5" />
                <div>
                  <p className="font-sub text-[10px] uppercase tracking-widest text-z-muted">
                    Lieu
                  </p>
                  <p className="font-body text-sm text-white mt-0.5">
                    {activeEvent.venue}
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3">
                <Users size={18} className="text-z-blue shrink-0 mt-0.5" />
                <div>
                  <p className="font-sub text-[10px] uppercase tracking-widest text-z-muted">
                    Jauge totale
                  </p>
                  <p className="font-body text-sm text-white mt-0.5">
                    {activeEvent.capacity} places (max {MAX_TICKETS_PER_ORDER} / personne)
                  </p>
                </div>
              </div>
            </div>
            </div>
          </div>

          {/* Formulaire de réservation Stripe */}
          <div className="lg:col-span-5 p-7 sm:p-8 rounded-2xl bg-z-card border border-z-blue/25 shadow-2xl">
            <div className="flex items-baseline justify-between mb-6 pb-4 border-b border-z-border/70">
              <span className="font-sub text-xs uppercase tracking-widest text-z-muted">
                Tarif unitaire
              </span>
              <span className="font-display font-bold text-3xl text-white">
                {(activeEvent.price_cents / 100).toFixed(2).replace('.', ',')} €
              </span>
            </div>

            {activeEvent.available_seats > 0 ? (
              <form onSubmit={handleCheckout} className="space-y-5">
                <div className="space-y-2">
                  <label
                    htmlFor="ticket-qty"
                    className="text-[10px] uppercase font-bold tracking-widest text-z-muted ml-1 block"
                  >
                    Nombre de places (max {MAX_TICKETS_PER_ORDER})
                  </label>
                  <select
                    id="ticket-qty"
                    value={safeQty}
                    onChange={(e) => setQuantity(Number(e.target.value))}
                    className="w-full bg-z-bg border border-z-border rounded-lg p-3.5 text-sm text-white focus:border-z-blue focus:outline-none"
                  >
                    {Array.from({ length: maxQty }, (_, i) => i + 1).map((n) => (
                      <option key={n} value={n}>
                        {n} place{n > 1 ? 's' : ''}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-2">
                  <label
                    htmlFor="buyer-name"
                    className="text-[10px] uppercase font-bold tracking-widest text-z-muted ml-1 block"
                  >
                    Nom complet
                  </label>
                  <input
                    id="buyer-name"
                    type="text"
                    required
                    value={buyerName}
                    onChange={(e) => setBuyerName(e.target.value)}
                    placeholder="Prénom NOM"
                    className="w-full bg-z-bg border border-z-border rounded-lg p-3.5 text-sm text-white focus:border-z-blue focus:outline-none"
                  />
                </div>

                <div className="space-y-2">
                  <label
                    htmlFor="buyer-email"
                    className="text-[10px] uppercase font-bold tracking-widest text-z-muted ml-1 block"
                  >
                    E-mail (réception du billet)
                  </label>
                  <input
                    id="buyer-email"
                    type="email"
                    required
                    value={buyerEmail}
                    onChange={(e) => setBuyerEmail(e.target.value)}
                    placeholder="vous@exemple.com"
                    className="w-full bg-z-bg border border-z-border rounded-lg p-3.5 text-sm text-white focus:border-z-blue focus:outline-none"
                  />
                </div>

                <label className="flex items-start gap-2.5 text-xs font-body text-z-muted cursor-pointer">
                  <input
                    type="checkbox"
                    required
                    checked={acceptedCgv}
                    onChange={(e) => setAcceptedCgv(e.target.checked)}
                    className="mt-1 accent-z-blue shrink-0"
                  />
                  <span>
                    J&apos;accepte les{' '}
                    <Link
                      href="/billetterie/cgv"
                      className="text-z-blue underline hover:text-white"
                    >
                      CGV, CGU et Mentions Légales
                    </Link>{' '}
                    (billets ni échangeables, ni remboursables).
                  </span>
                </label>

                {errorMessage && (
                  <div className="p-3.5 rounded-lg border border-red-500/20 bg-red-500/5 text-red-400 text-xs font-body flex items-start gap-2">
                    <AlertCircle size={15} className="shrink-0 mt-0.5" />
                    <span>{errorMessage}</span>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={isSubmitting || previewMode}
                  className="btn-blue w-full py-4 rounded-xl flex items-center justify-center gap-2 text-xs font-bold uppercase tracking-[0.2em] cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
                >
                  {previewMode ? (
                    <>
                      <Ticket size={15} />
                      Payer {totalEuros} € (Aperçu)
                    </>
                  ) : isSubmitting ? (
                    <>
                      <Loader2 size={15} className="animate-spin" />
                      Redirection vers Stripe...
                    </>
                  ) : (
                    <>
                      <Ticket size={15} />
                      Payer {totalEuros} €
                    </>
                  )}
                </button>

                <p className="text-[11px] font-body text-z-muted text-center leading-relaxed">
                  Paiement sécurisé par Stripe · Aucun compte requis · Places réservées 30 min pendant le paiement.
                </p>
              </form>
            ) : (
              <div className="py-8 text-center space-y-2">
                <p className="font-display font-bold text-xl uppercase text-white">
                  Événement complet
                </p>
                <p className="font-body text-xs text-z-muted">
                  Toutes les places ont été réservées ou vendues.
                </p>
              </div>
            )}
          </div>
        </div>
        )}
      </div>
    </main>
  );
}
