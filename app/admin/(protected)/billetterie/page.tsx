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
} from 'lucide-react';
import Alert from '@/components/ui/Alert';
import { supabase } from '@/lib/supabase';
import {
  getAdminEventsWithStats,
  createTicketingEvent,
  toggleEventActive,
  deleteTicketingEvent,
  markTicketCheckedIn,
  type EventWithAvailability,
  type TicketOrder,
} from '@/app/actions/ticketing';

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
  const [eventDate, setEventDate] = useState('');
  const [venue, setVenue] = useState('');
  const [priceEuros, setPriceEuros] = useState('12');
  const [capacity, setCapacity] = useState('100');
  const [isCreating, setIsCreating] = useState(false);

  const [checkCode, setCheckCode] = useState('');
  const [checkFeedback, setCheckFeedback] = useState<{
    text: string;
    type: 'success' | 'error';
  } | null>(null);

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
        eventDate,
        venue,
        priceEuros: Number(priceEuros),
        capacity: Number(capacity),
      },
      session?.access_token
    );

    if (res.success) {
      setTitle('');
      setDescription('');
      setEventDate('');
      setVenue('');
      setFeedback({ text: 'Événement créé et billetterie activée !', type: 'success' });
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
    const { data: { session } } = await supabase.auth.getSession();
    const res = await toggleEventActive(ev.id, !ev.is_active, session?.access_token);
    if (res.success) {
      await refreshData();
    } else if (res.error) {
      setFeedback({ text: res.error, type: 'error' });
    }
  }

  async function handleDelete(eventId: number) {
    const { data: { session } } = await supabase.auth.getSession();
    const res = await deleteTicketingEvent(eventId, session?.access_token);
    if (res.success) {
      setFeedback({ text: 'Événement supprimé.', type: 'success' });
      await refreshData();
    } else if (res.error) {
      setFeedback({ text: res.error, type: 'error' });
    }
  }

  async function handleCheckIn(e: React.FormEvent) {
    e.preventDefault();
    setCheckFeedback(null);
    const { data: { session } } = await supabase.auth.getSession();
    const res = await markTicketCheckedIn(checkCode, session?.access_token);
    if (res.success) {
      setCheckFeedback({ text: `Billet ${checkCode.toUpperCase()} validé !`, type: 'success' });
      setCheckCode('');
      await refreshData();
    } else {
      setCheckFeedback({
        text: res.error || 'Billet invalide.',
        type: 'error',
      });
    }
  }

  return (
    <div className="relative z-10 space-y-8">
      <header>
        <h1 className="font-display font-bold text-3xl uppercase tracking-wider text-white">
          Billetterie
        </h1>
        <p className="font-body text-sm text-z-muted mt-1">
          Tant qu&apos;aucun événement actif n&apos;existe, la billetterie reste invisible sur le site public.
        </p>
      </header>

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

            {feedback && <Alert type={feedback.type}>{feedback.text}</Alert>}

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
            </form>
            {checkFeedback && <Alert type={checkFeedback.type}>{checkFeedback.text}</Alert>}
          </section>

          <section className="bg-z-card border border-z-border rounded-xl p-6 shadow-2xl space-y-4">
            <h2 className="font-sub text-xs uppercase tracking-[0.2em] text-z-blue flex items-center gap-2">
              <Ticket size={16} /> Événements &amp; Stocks
            </h2>

            {isLoading ? (
              <p className="text-xs text-z-muted">Chargement...</p>
            ) : events.length === 0 ? (
              <p className="text-xs text-z-muted">
                Aucun événement enregistré. La billetterie est masquée sur le site public.
              </p>
            ) : (
              <div className="space-y-4">
                {events.map((ev) => (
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
                        onClick={() => handleToggle(ev)}
                        title={ev.is_active ? 'Désactiver' : 'Activer'}
                        className="p-2.5 rounded-lg border border-z-border bg-z-card text-z-muted hover:text-white hover:border-z-blue/40 transition-colors cursor-pointer"
                      >
                        <Power size={15} className={ev.is_active ? 'text-emerald-400' : ''} />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(ev.id)}
                        title="Supprimer l'événement"
                        className="p-2.5 rounded-lg border border-z-border bg-z-card text-red-400 hover:bg-red-500/10 transition-colors cursor-pointer"
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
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
    </div>
  );
}
