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
} from 'lucide-react';
import {
  getTicketingChallenge,
  type EventWithAvailability,
  type TicketingChallenge,
} from '@/app/actions/ticketing';

interface BilletterieClientProps {
  events: EventWithAvailability[];
  previewMode?: boolean;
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
}: BilletterieClientProps) {
  const searchParams = useSearchParams();
  const statusParam = previewMode ? null : searchParams.get('status');
  const codeParam = previewMode ? null : searchParams.get('code');

  const [selectedEventId, setSelectedEventId] = useState<number>(events[0]?.id ?? 0);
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

  const activeEvent =
    events.find((e) => e.id === selectedEventId) ?? events[0];

  if (!activeEvent) return null;

  const maxQty = Math.min(MAX_TICKETS_PER_ORDER, activeEvent.available_seats);
  const safeQty = maxQty > 0 ? Math.min(quantity, maxQty) : 0;
  const totalEuros = ((activeEvent.price_cents * safeQty) / 100)
    .toFixed(2)
    .replace('.', ',');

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

      window.location.href = data.url;
    } catch {
      setErrorMessage('Erreur réseau lors de la connexion à Stripe.');
      challengeRef.current = await getTicketingChallenge();
      setIsSubmitting(false);
    }
  }

  return (
    <main className="min-h-screen bg-z-bg text-z-text pt-32 pb-20 px-6">
      <div className="absolute top-0 left-1/2 -translate-x-1/2 w-full max-w-4xl h-96 bg-z-blue/10 blur-[120px] pointer-events-none" />

      <div className="max-w-5xl mx-auto relative z-10 space-y-10">
        <div>
          <Link
            href="/"
            className="inline-flex items-center gap-2 text-[11px] font-sub font-bold uppercase tracking-widest text-z-blue hover:text-white transition-colors mb-6"
          >
            <ArrowLeft size={14} /> Retour au portfolio
          </Link>
          <span className="font-sub text-z-blue text-[10px] font-bold uppercase tracking-[0.4em] block mb-3">
            Événement Officiel
          </span>
          <h1 className="font-display font-bold text-4xl sm:text-7xl uppercase tracking-tighter leading-none">
            Billetterie <span className="text-glow">Zenith</span>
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

        {events.length > 1 && (
          <div className="flex flex-wrap gap-3">
            {events.map((ev) => (
              <button
                key={ev.id}
                type="button"
                onClick={() => {
                  setSelectedEventId(ev.id);
                  setQuantity(1);
                }}
                className={`px-5 py-2.5 rounded-xl text-xs font-sub font-bold uppercase tracking-wider border transition-all cursor-pointer ${
                  ev.id === activeEvent.id
                    ? 'bg-z-blue text-white border-z-blue shadow-lg shadow-z-blue/25'
                    : 'bg-z-card text-z-muted border-z-border hover:border-z-blue/40 hover:text-white'
                }`}
              >
                {ev.title}
              </button>
            ))}
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
          {/* Détails de l'événement */}
          <div className="lg:col-span-7 p-7 sm:p-9 rounded-2xl bg-z-card border border-z-border space-y-6 shadow-2xl">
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
      </div>
    </main>
  );
}
