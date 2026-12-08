'use client';

import { useEffect, useState, useCallback } from 'react';
import {
  Ticket,
  Plus,
  Trash2,
  Power,
  CheckCircle2,
  QrCode,
  Loader2,
  Eye,
  PenTool,
  Monitor,
  Smartphone,
  ToggleLeft,
  ToggleRight,
  ExternalLink,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import Link from 'next/link';
import Toast from '@/components/ui/Toast';
import { supabase } from '@/lib/supabase';
import {
  getAdminEventsWithStats,
  createTicketingEvent,
  toggleEventActive,
  deleteTicketingEvent,
  markTicketCheckedIn,
  type EventWithAvailability,
  type TicketOrder,
  type CheckedInTicketInfo,
} from '@/app/actions/ticketing';
import TicketQrScanner from '@/components/admin/TicketQrScanner';

/**
 * Interface d'administration de la billetterie :
 * création/suppression d'événements, suivi du stock en direct et validation des billets.
 */
export default function AdminBilletteriePage() {
  const [events, setEvents] = useState<EventWithAvailability[]>([]);
  const [orders, setOrders] = useState<TicketOrder[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [feedback, setFeedback] = useState<{
    text: string;
    type: 'success' | 'error';
  } | null>(null);

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [posterUrl, setPosterUrl] = useState('');
  const [eventDate, setEventDate] = useState('');
  const [venue, setVenue] = useState('');
  const [priceEuros, setPriceEuros] = useState('12');
  const [capacity, setCapacity] = useState('100');
  const [isActiveOnCreate, setIsActiveOnCreate] = useState(false);
  const [isCreating, setIsCreating] = useState(false);
  const [togglingEventId, setTogglingEventId] = useState<number | null>(null);
  const [deletingEventId, setDeletingEventId] = useState<number | null>(null);
  const [eventsPage, setEventsPage] = useState(1);
  const [viewMode, setViewMode] = useState<'manage' | 'preview'>('manage');
  const [previewDevice, setPreviewDevice] = useState<'desktop' | 'mobile'>('desktop');

  const [checkCode, setCheckCode] = useState('');
  const [checkFeedback, setCheckFeedback] = useState<{
    text: string;
    type: 'success' | 'error';
  } | null>(null);
  const [lastVerifiedTicket, setLastVerifiedTicket] = useState<CheckedInTicketInfo | null>(null);
  const [showScanner, setShowScanner] = useState(false);

  const refreshData = useCallback(async () => {
    const { data: { session } } = await supabase.auth.getSession();
    const res = await getAdminEventsWithStats(session?.access_token);
    setEvents(res.events);
    setOrders(res.orders);
    setIsLoading(false);
  }, []);

  useEffect(() => {
    let active = true;
    supabase.auth.getSession().then(({ data: { session } }) => {
      if (!active) return;
      getAdminEventsWithStats(session?.access_token).then((res) => {
        if (!active) return;
        setEvents(res.events);
        setOrders(res.orders);
        setIsLoading(false);
      });
    });
    return () => {
      active = false;
    };
  }, []);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setIsCreating(true);
    setFeedback(null);

    const { data: { session } } = await supabase.auth.getSession();
    const res = await createTicketingEvent(
      {
        title,
        description,
        posterUrl,
        eventDate,
        venue,
        priceEuros: Number(priceEuros),
        capacity: Number(capacity),
        isActive: isActiveOnCreate,
      },
      session?.access_token
    );

    if (res.success) {
      setTitle('');
      setDescription('');
      setPosterUrl('');
      setEventDate('');
      setVenue('');
      setIsActiveOnCreate(false);
      setFeedback({
        text: isActiveOnCreate
          ? 'Événement créé et billetterie activée !'
          : 'Événement créé en brouillon (masqué du public).',
        type: 'success',
      });
      await refreshData();
    } else {
      setFeedback({
        text: res.error || 'Impossible de créer l’événement.',
        type: 'error',
      });
    }
    setIsCreating(false);
  }

  async function handleToggle(ev: EventWithAvailability) {
    if (togglingEventId === ev.id) return;
    setTogglingEventId(ev.id);
    const { data: { session } } = await supabase.auth.getSession();
    const res = await toggleEventActive(ev.id, !ev.is_active, session?.access_token);
    if (res.success) {
      await refreshData();
    } else if (res.error) {
      setFeedback({ text: res.error, type: 'error' });
    }
    setTogglingEventId(null);
  }

  async function handleDelete(eventId: number) {
    if (deletingEventId === eventId) return;
    setDeletingEventId(eventId);
    const { data: { session } } = await supabase.auth.getSession();
    const res = await deleteTicketingEvent(eventId, session?.access_token);
    if (res.success) {
      setFeedback({ text: 'Événement supprimé.', type: 'success' });
      await refreshData();
    } else if (res.error) {
      setFeedback({ text: res.error, type: 'error' });
    }
    setDeletingEventId(null);
  }

  async function verifyAndCheckIn(rawCode: string) {
    setCheckFeedback(null);
    const { data: { session } } = await supabase.auth.getSession();
    const res = await markTicketCheckedIn(rawCode, session?.access_token);
    if (res.success && res.ticket) {
      setLastVerifiedTicket(res.ticket);
      setCheckFeedback({
        text: `Entrée validée : ${res.ticket.buyerName} (${res.ticket.quantity} place${res.ticket.quantity > 1 ? 's' : ''})`,
        type: 'success',
      });
      setCheckCode('');
      setShowScanner(false);
      await refreshData();
    } else {
      setLastVerifiedTicket(null);
      setCheckFeedback({
        text: res.error || 'Billet invalide.',
        type: 'error',
      });
    }
  }

  async function handleCheckIn(e: React.FormEvent) {
    e.preventDefault();
    await verifyAndCheckIn(checkCode);
  }

  return (
    <div className="relative z-10 space-y-8">
      <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display font-bold text-3xl uppercase tracking-wider text-white">
            Billetterie
          </h1>
          <p className="font-body text-sm text-z-muted mt-1">
            Préparez vos événements en brouillon et prévisualisez la boutique avant de les activer pour le public.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <Link
            href="/admin/billetterie/apercu"
            target="_blank"
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-z-card border border-z-border hover:border-z-blue/50 text-xs font-bold uppercase tracking-wider text-z-text hover:text-white transition-colors"
          >
            <ExternalLink size={14} className="text-z-blue" /> Ouvrir la boutique admin
          </Link>

          <div className="flex bg-z-card p-1 rounded-xl border border-z-border w-fit">
          <button
            type="button"
            onClick={() => setViewMode('manage')}
            className={`flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-bold uppercase tracking-wider transition-all cursor-pointer ${
              viewMode === 'manage'
                ? 'bg-z-blue text-white shadow-lg shadow-z-blue/25'
                : 'text-z-muted hover:text-white'
            }`}
          >
            <PenTool size={14} /> Gestion
          </button>
          <button
            type="button"
            onClick={() => setViewMode('preview')}
            className={`flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-bold uppercase tracking-wider transition-all cursor-pointer ${
              viewMode === 'preview'
                ? 'bg-z-blue text-white shadow-lg shadow-z-blue/25'
                : 'text-z-muted hover:text-white'
            }`}
          >
            <Eye size={14} /> Prévisualiser boutique
          </button>
          </div>
        </div>
      </header>

      {viewMode === 'preview' ? (
        <section className="space-y-4">
          <div className="flex items-center justify-between gap-3 bg-z-card border border-z-border rounded-xl p-3">
            <span className="text-xs font-body text-z-muted">
              {events.length > 0
                ? `${events.length} événement(s) affiché(s) en aperçu (brouillons inclus)`
                : 'Aucun événement à prévisualiser — créez un brouillon dans Gestion.'}
            </span>
            <div className="flex bg-z-bg p-1 rounded-lg border border-z-border">
              <button
                type="button"
                onClick={() => setPreviewDevice('desktop')}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-[10px] font-bold uppercase tracking-wider cursor-pointer ${
                  previewDevice === 'desktop' ? 'bg-white/10 text-white' : 'text-z-muted hover:text-white'
                }`}
              >
                <Monitor size={13} /> Bureau
              </button>
              <button
                type="button"
                onClick={() => setPreviewDevice('mobile')}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-[10px] font-bold uppercase tracking-wider cursor-pointer ${
                  previewDevice === 'mobile' ? 'bg-white/10 text-white' : 'text-z-muted hover:text-white'
                }`}
              >
                <Smartphone size={13} /> Mobile
              </button>
            </div>
          </div>

          <div className="flex justify-center bg-[#06070b] border border-z-border rounded-2xl p-2 sm:p-4 overflow-hidden">
            {events.length > 0 ? (
              <iframe
                key={events.length}
                src="/admin/billetterie/apercu?embed=1"
                title="Aperçu de la boutique billetterie"
                className={`transition-all duration-300 bg-z-bg ${
                  previewDevice === 'mobile'
                    ? 'w-[375px] h-[75vh] rounded-[2rem] border-8 border-z-card shadow-2xl'
                    : 'w-full h-[75vh] rounded-xl border border-z-border/40'
                }`}
              />
            ) : (
              <div className="py-16 text-center text-xs text-z-muted">
                Créez un événement (même en brouillon) dans l’onglet Gestion pour voir l’aperçu en direct.
              </div>
            )}
          </div>
        </section>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Formulaire de création */}
        <section className="lg:col-span-5 bg-z-card border border-z-border rounded-xl p-6 shadow-2xl space-y-5">
          <h2 className="font-sub text-xs uppercase tracking-[0.2em] text-z-blue flex items-center gap-2">
            <Plus size={16} /> Nouvel événement
          </h2>

          <form onSubmit={handleCreate} className="space-y-4">
            <div className="space-y-1.5">
              <label className="text-[10px] uppercase font-bold tracking-widest text-z-muted ml-1">
                Titre de l&apos;événement
              </label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Projection Documentaire — Triathlète"
                className="w-full bg-z-bg border border-z-border rounded-lg p-3 text-sm text-white focus:border-z-blue focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label className="text-[10px] uppercase font-bold tracking-widest text-z-muted ml-1">
                  Date &amp; Heure
                </label>
                <input
                  type="datetime-local"
                  required
                  value={eventDate}
                  onChange={(e) => setEventDate(e.target.value)}
                  className="w-full bg-z-bg border border-z-border rounded-lg p-3 text-xs text-white focus:border-z-blue focus:outline-none"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-[10px] uppercase font-bold tracking-widest text-z-muted ml-1">
                  Lieu
                </label>
                <input
                  type="text"
                  required
                  value={venue}
                  onChange={(e) => setVenue(e.target.value)}
                  placeholder="Cinéma / Salle"
                  className="w-full bg-z-bg border border-z-border rounded-lg p-3 text-sm text-white focus:border-z-blue focus:outline-none"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label className="text-[10px] uppercase font-bold tracking-widest text-z-muted ml-1">
                  Prix (€)
                </label>
                <input
                  type="number"
                  step="0.5"
                  min="1"
                  required
                  value={priceEuros}
                  onChange={(e) => setPriceEuros(e.target.value)}
                  className="w-full bg-z-bg border border-z-border rounded-lg p-3 text-sm text-white focus:border-z-blue focus:outline-none"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-[10px] uppercase font-bold tracking-widest text-z-muted ml-1">
                  Stock (places)
                </label>
                <input
                  type="number"
                  min="1"
                  required
                  value={capacity}
                  onChange={(e) => setCapacity(e.target.value)}
                  className="w-full bg-z-bg border border-z-border rounded-lg p-3 text-sm text-white focus:border-z-blue focus:outline-none"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-[10px] uppercase font-bold tracking-widest text-z-muted ml-1">
                Affiche (lien Google Drive ou URL image)
              </label>
              <input
                type="url"
                value={posterUrl}
                onChange={(e) => setPosterUrl(e.target.value)}
                placeholder="https://drive.google.com/file/d/..."
                className="w-full bg-z-bg border border-z-border rounded-lg p-3 text-sm text-white placeholder:text-z-muted/40 focus:border-z-blue focus:outline-none"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-[10px] uppercase font-bold tracking-widest text-z-muted ml-1">
                Description
              </label>
              <textarea
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Présentation de la projection, programme, accès..."
                className="w-full bg-z-bg border border-z-border rounded-lg p-3 text-sm text-white focus:border-z-blue focus:outline-none resize-none"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-[10px] uppercase font-bold tracking-widest text-z-muted ml-1 block">
                Visibilité à la création
              </label>
              <button
                type="button"
                onClick={() => setIsActiveOnCreate((prev) => !prev)}
                className={`flex items-center gap-3 w-fit px-4 py-2 rounded-lg font-bold text-xs uppercase tracking-widest transition-colors cursor-pointer ${
                  isActiveOnCreate
                    ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20'
                    : 'bg-z-bg border border-z-border text-z-muted'
                }`}
              >
                {isActiveOnCreate ? <ToggleRight size={18} /> : <ToggleLeft size={18} />}
                {isActiveOnCreate ? 'Public (Actif dès la création)' : 'Brouillon (Masqué du public)'}
              </button>
            </div>

            {feedback && (
              <Toast
                type={feedback.type}
                message={feedback.text}
                onClose={() => setFeedback(null)}
              />
            )}

            <button
              type="submit"
              disabled={isCreating}
              className="btn-blue w-full py-3 rounded-lg text-xs font-bold uppercase tracking-widest flex items-center justify-center gap-2 cursor-pointer"
            >
              {isCreating ? <Loader2 size={14} className="animate-spin" /> : <Plus size={14} />}
              Créer l&apos;événement
            </button>
          </form>
        </section>

        {/* Liste des événements + Contrôle entrée */}
        <div className="lg:col-span-7 space-y-6">
          <section className="bg-z-card border border-z-border rounded-xl p-6 shadow-2xl space-y-4">
            <h2 className="font-sub text-xs uppercase tracking-[0.2em] text-z-blue flex items-center gap-2">
              <QrCode size={16} /> Contrôle billet (Jour J)
            </h2>
            <form onSubmit={handleCheckIn} className="flex flex-col sm:flex-row gap-3">
              <input
                type="text"
                value={checkCode}
                onChange={(e) => setCheckCode(e.target.value)}
                placeholder="Code billet (ex : ZP-A1B2C3D4)"
                className="flex-1 bg-z-bg border border-z-border rounded-lg p-3 text-sm text-white uppercase focus:border-z-blue focus:outline-none"
              />
              <button
                type="submit"
                className="btn-blue px-6 py-3 rounded-lg text-xs font-bold uppercase tracking-widest cursor-pointer"
              >
                Valider l&apos;entrée
              </button>
              <button
                type="button"
                onClick={() => setShowScanner(true)}
                className="px-4 py-3 rounded-lg bg-z-bg border border-z-blue/40 hover:bg-z-blue/15 text-z-blue text-xs font-bold uppercase tracking-widest inline-flex items-center justify-center gap-2 cursor-pointer transition-colors"
              >
                <QrCode size={15} /> Scanner QR
              </button>
            </form>
            {lastVerifiedTicket && (
              <div className="p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-xs flex flex-wrap items-center justify-between gap-3">
                <div className="space-y-0.5">
                  <p className="font-bold text-emerald-300">
                    {lastVerifiedTicket.buyerName} · {lastVerifiedTicket.ticketCode}
                  </p>
                  <p className="text-z-muted text-[11px]">
                    {lastVerifiedTicket.eventTitle} · {lastVerifiedTicket.buyerEmail}
                  </p>
                </div>
                <span className="px-2.5 py-1 rounded-full bg-emerald-500/20 border border-emerald-400/40 font-mono text-[11px] font-bold text-emerald-300">
                  {lastVerifiedTicket.quantity} place{lastVerifiedTicket.quantity > 1 ? 's' : ''}
                </span>
              </div>
            )}
            {checkFeedback && (
              <Toast
                type={checkFeedback.type}
                message={checkFeedback.text}
                onClose={() => setCheckFeedback(null)}
              />
            )}
          </section>

          <section className="bg-z-card border border-z-border rounded-xl p-6 shadow-2xl space-y-4">
            <h2 className="font-sub text-xs uppercase tracking-[0.2em] text-z-blue flex items-center gap-2">
              <Ticket size={16} /> Événements &amp; Stocks
            </h2>

            {isLoading ? (
              <div className="space-y-4">
                {Array.from({ length: 3 }).map((_, idx) => (
                  <div
                    key={idx}
                    className="p-4 rounded-xl bg-z-bg border border-z-border flex flex-col sm:flex-row sm:items-center justify-between gap-4 animate-pulse"
                  >
                    <div className="space-y-2.5 flex-1">
                      <div className="flex items-center gap-2">
                        <div className="w-2 h-2 rounded-full bg-z-blue/30" />
                        <div className="h-5 w-48 bg-z-blue/15 rounded" />
                      </div>
                      <div className="h-3 w-56 bg-white/10 rounded" />
                      <div className="flex gap-3 pt-1">
                        <div className="h-3 w-16 bg-emerald-500/15 rounded" />
                        <div className="h-3 w-16 bg-amber-500/15 rounded" />
                        <div className="h-3 w-24 bg-z-blue/15 rounded" />
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <div className="h-9 w-24 bg-white/10 rounded-lg" />
                      <div className="h-9 w-9 bg-red-500/10 rounded-lg" />
                    </div>
                  </div>
                ))}
              </div>
            ) : events.length === 0 ? (
              <p className="text-xs text-z-muted">
                Aucun événement enregistré. La billetterie est masquée sur le site public.
              </p>
            ) : (
              (() => {
                const pageSize = 3;
                const totalPages = Math.max(1, Math.ceil(events.length / pageSize));
                const safePage = Math.min(eventsPage, totalPages);
                const visibleEvents = events.slice(
                  (safePage - 1) * pageSize,
                  safePage * pageSize
                );

                return (
                  <div className="space-y-4">
                    <div className="space-y-4">
                      {visibleEvents.map((ev) => (
                  <div
                    key={ev.id}
                    className="p-4 rounded-xl bg-z-bg border border-z-border flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                  >
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <span
                          className={`w-2 h-2 rounded-full ${
                            ev.is_active ? 'bg-emerald-400' : 'bg-z-muted'
                          }`}
                        />
                        <h3 className="font-display font-bold text-lg uppercase text-white">
                          {ev.title}
                        </h3>
                      </div>
                      <p className="text-xs text-z-muted">
                        {new Date(ev.event_date).toLocaleString('fr-FR')} · {ev.venue} ·{' '}
                        <strong className="text-white">
                          {(ev.price_cents / 100).toFixed(2).replace('.', ',')} €
                        </strong>
                      </p>
                      <div className="flex flex-wrap gap-3 text-[11px] pt-1">
                        <span className="text-emerald-400">
                          Vendues : <strong>{ev.paid_count}</strong>
                        </span>
                        <span className="text-amber-300">
                          En cours : <strong>{ev.pending_count}</strong>
                        </span>
                        <span className="text-z-blue">
                          Disponibles : <strong>{ev.available_seats}</strong> / {ev.capacity}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        disabled={togglingEventId === ev.id || deletingEventId === ev.id}
                        onClick={() => handleToggle(ev)}
                        title={ev.is_active ? 'Désactiver' : 'Activer'}
                        className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border text-[10px] font-sub font-bold uppercase tracking-wider transition-colors cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed ${
                          ev.is_active
                            ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-400 hover:bg-emerald-500/20'
                            : 'border-z-border bg-z-card text-z-muted hover:text-white hover:border-z-blue/40'
                        }`}
                      >
                        {togglingEventId === ev.id ? (
                          <>
                            <Loader2 size={13} className="animate-spin text-z-blue" />
                            <span>{ev.is_active ? 'Désactivation...' : 'Activation...'}</span>
                          </>
                        ) : (
                          <>
                            <Power size={13} />
                            <span>{ev.is_active ? 'Actif' : 'Activer'}</span>
                          </>
                        )}
                      </button>
                      <button
                        type="button"
                        disabled={togglingEventId === ev.id || deletingEventId === ev.id}
                        onClick={() => handleDelete(ev.id)}
                        title="Supprimer l'événement"
                        className="p-2.5 rounded-lg border border-z-border bg-z-card text-red-400 hover:bg-red-500/10 transition-colors cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
                      >
                        {deletingEventId === ev.id ? (
                          <Loader2 size={15} className="animate-spin" />
                        ) : (
                          <Trash2 size={15} />
                        )}
                      </button>
                    </div>
                  </div>
                      ))}
                      {events.length > 3 &&
                        Array.from({
                          length: Math.max(0, pageSize - visibleEvents.length),
                        }).map((_, idx) => (
                          <div
                            key={`event-spacer-${idx}`}
                            aria-hidden="true"
                            className="p-4 rounded-xl border border-transparent select-none pointer-events-none invisible"
                          >
                            <div className="space-y-1">
                              <h3 className="font-display font-bold text-lg">&nbsp;</h3>
                              <p className="text-xs">&nbsp;</p>
                              <div className="text-[11px] pt-1">&nbsp;</div>
                            </div>
                          </div>
                        ))}
                    </div>

                    {events.length > 3 && (
                      <div className="pt-3 border-t border-z-border flex items-center justify-between gap-4 text-xs text-z-muted">
                        <span className="tabular-nums">
                          {events.length} événements · Page {safePage}/{totalPages}
                        </span>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={safePage <= 1}
                            onClick={() => setEventsPage((p) => Math.max(1, p - 1))}
                            aria-label="Page précédente"
                            className="w-8 h-8 rounded-lg border border-z-border bg-z-bg flex items-center justify-center hover:text-white hover:border-z-blue/40 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                          >
                            <ChevronLeft size={14} />
                          </button>
                          <button
                            type="button"
                            disabled={safePage >= totalPages}
                            onClick={() => setEventsPage((p) => Math.min(totalPages, p + 1))}
                            aria-label="Page suivante"
                            className="w-8 h-8 rounded-lg border border-z-border bg-z-bg flex items-center justify-center hover:text-white hover:border-z-blue/40 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                          >
                            <ChevronRight size={14} />
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })()
            )}
          </section>

          {orders.length > 0 && (
            <section className="bg-z-card border border-z-border rounded-xl p-6 shadow-2xl space-y-4">
              <h2 className="font-sub text-xs uppercase tracking-[0.2em] text-z-blue flex items-center gap-2">
                <CheckCircle2 size={16} /> Dernières commandes ({orders.length})
              </h2>
              <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
                {orders.slice(0, 20).map((ord) => (
                  <div
                    key={ord.id}
                    className="p-3 rounded-lg bg-z-bg border border-z-border/70 flex items-center justify-between gap-3 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="text-white font-medium truncate">
                        {ord.buyer_name} ({ord.quantity} pl.) —{' '}
                        <span className="text-z-blue font-mono">{ord.ticket_code}</span>
                      </p>
                      <p className="text-z-muted text-[11px] truncate">{ord.buyer_email}</p>
                    </div>
                    <span
                      className={`px-2 py-1 rounded text-[10px] font-sub font-bold uppercase shrink-0 ${
                        ord.status === 'paid'
                          ? ord.checked_in_at
                            ? 'bg-emerald-500/15 text-emerald-400'
                            : 'bg-z-blue/15 text-z-blue'
                          : 'bg-white/5 text-z-muted'
                      }`}
                    >
                      {ord.status === 'paid'
                        ? ord.checked_in_at
                          ? 'Scanné'
                          : 'Payé'
                        : ord.status}
                    </span>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      </div>
      )}

      {showScanner && (
        <TicketQrScanner
          onScan={(code) => {
            setCheckCode(code);
            void verifyAndCheckIn(code);
          }}
          onClose={() => setShowScanner(false)}
        />
      )}
    </div>
  );
}
