'use server';

import crypto from 'node:crypto';
import { cache } from 'react';
import { createClient } from '@supabase/supabase-js';
import { supabase } from '@/lib/supabase';
import { verifyAdminAccessToken } from '@/lib/adminAuth';
import { purgeCache } from '@/app/actions/revalidate';

function getServiceSupabase(accessToken?: string | null) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (url && serviceKey) {
    return createClient(url, serviceKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
  }
  if (url && anonKey && accessToken) {
    return createClient(url, anonKey, {
      global: { headers: { Authorization: `Bearer ${accessToken}` } },
      auth: { persistSession: false, autoRefreshToken: false },
    });
  }
  return supabase;
}

const TICKETING_POW_DIFFICULTY = 3;

export interface TicketingChallenge {
  salt: string;
  ts: number;
  difficulty: number;
  sig: string;
}

function getTicketingSecret(): string {
  return (
    process.env.CONTACT_FORM_SECRET ||
    process.env.STRIPE_SECRET_KEY ||
    process.env.RESEND_API_KEY ||
    'zenith-ticketing-fallback-secret'
  );
}

/**
 * Génère un défi cryptographique signé HMAC (stateless, sans cookie) pour le checkout billetterie.
 */
export async function getTicketingChallenge(): Promise<TicketingChallenge> {
  const salt = crypto.randomBytes(16).toString('hex');
  const ts = Date.now();
  const difficulty = TICKETING_POW_DIFFICULTY;
  const sig = crypto
    .createHmac('sha256', getTicketingSecret())
    .update(`${salt}:${ts}:${difficulty}`)
    .digest('hex');
  return { salt, ts, difficulty, sig };
}

export interface TicketingEvent {
  id: number;
  user_id: string;
  slug: string;
  title: string;
  description: string | null;
  poster_url: string | null;
  event_date: string;
  venue: string;
  price_cents: number;
  capacity: number;
  is_active: boolean;
  created_at: string;
}

export interface EventWithAvailability extends TicketingEvent {
  paid_count: number;
  pending_count: number;
  available_seats: number;
}

export interface TicketOrder {
  id: number;
  user_id: string;
  event_id: number;
  stripe_session_id: string | null;
  buyer_name: string;
  buyer_email: string;
  quantity: number;
  total_cents: number;
  status: 'pending' | 'paid' | 'expired' | 'refunded';
  ticket_code: string;
  expires_at: string;
  checked_in_at: string | null;
  created_at: string;
}

const loadPublicActiveEventsCached = cache(
  async (): Promise<EventWithAvailability[]> => {
    const userId = process.env.NEXT_PUBLIC_PORTFOLIO_USER_ID;
    const serverDb = getServiceSupabase();
    if (!serverDb || !userId) return [];

    try {
      const { data: events, error } = await serverDb
        .from('events')
        .select('*')
        .eq('user_id', userId)
        .eq('is_active', true)
        .order('event_date', { ascending: true });

      if (error || !events || events.length === 0) return [];

      const eventList = events as TicketingEvent[];
      const eventIds = eventList.map((e) => e.id);
      const nowIso = new Date().toISOString();

      const { data: orders } = await serverDb
        .from('ticket_orders')
        .select('event_id, quantity, status, expires_at')
        .in('event_id', eventIds)
        .in('status', ['paid', 'pending']);

      const orderRows =
        (orders as Array<{
          event_id: number;
          quantity: number;
          status: string;
          expires_at: string;
        }> | null) || [];

      return eventList.map((ev) => {
        let paid = 0;
        let pending = 0;
        for (const ord of orderRows) {
          if (ord.event_id !== ev.id) continue;
          if (ord.status === 'paid') {
            paid += ord.quantity;
          } else if (ord.status === 'pending' && ord.expires_at > nowIso) {
            pending += ord.quantity;
          }
        }
        return {
          ...ev,
          paid_count: paid,
          pending_count: pending,
          available_seats: Math.max(0, ev.capacity - paid - pending),
        };
      });
    } catch {
      return [];
    }
  }
);

/**
 * Récupère les événements actifs pour le portfolio courant avec le décompte
 * temps réel des places payées, en cours de réservation (non expirées) et disponibles.
 */
export async function getPublicActiveEvents(): Promise<EventWithAvailability[]> {
  return loadPublicActiveEventsCached();
}

/**
 * Récupère un événement actif par son slug avec son décompte de places disponibles.
 */
export async function getPublicEventBySlug(
  slug: string
): Promise<EventWithAvailability | null> {
  const events = await getPublicActiveEvents();
  return events.find((e) => e.slug === slug) ?? null;
}

/**
 * Récupère tous les événements (actifs et inactifs) pour l'administration.
 * Protégé par jeton JWT administrateur vérifié côté serveur.
 */
export async function getAdminEventsWithStats(
  accessToken?: string | null
): Promise<{
  events: EventWithAvailability[];
  orders: TicketOrder[];
}> {
  const isAdmin = await verifyAdminAccessToken(accessToken);
  const userId = process.env.NEXT_PUBLIC_PORTFOLIO_USER_ID;
  const serverDb = getServiceSupabase(accessToken);
  if (!isAdmin || !serverDb || !userId) return { events: [], orders: [] };

  try {
    const [{ data: events }, { data: orders }] = await Promise.all([
      serverDb
        .from('events')
        .select('*')
        .eq('user_id', userId)
        .order('event_date', { ascending: true }),
      serverDb
        .from('ticket_orders')
        .select('*')
        .eq('user_id', userId)
        .order('created_at', { ascending: false }),
    ]);

    const eventList = (events as TicketingEvent[] | null) || [];
    const orderList = (orders as TicketOrder[] | null) || [];
    const nowIso = new Date().toISOString();

    const enriched: EventWithAvailability[] = eventList.map((ev) => {
      let paid = 0;
      let pending = 0;
      for (const ord of orderList) {
        if (ord.event_id !== ev.id) continue;
        if (ord.status === 'paid') {
          paid += ord.quantity;
        } else if (ord.status === 'pending' && ord.expires_at > nowIso) {
          pending += ord.quantity;
        }
      }
      return {
        ...ev,
        paid_count: paid,
        pending_count: pending,
        available_seats: Math.max(0, ev.capacity - paid - pending),
      };
    });

    return { events: enriched, orders: orderList };
  } catch {
    return { events: [], orders: [] };
  }
}

export async function createTicketingEvent(
  input: {
    title: string;
    description: string;
    posterUrl?: string;
    eventDate: string;
    venue: string;
    priceEuros: number;
    capacity: number;
    isActive?: boolean;
  },
  accessToken?: string | null
): Promise<{ success: boolean; error?: string }> {
  const isAdmin = await verifyAdminAccessToken(accessToken);
  if (!isAdmin) {
    return { success: false, error: 'Accès non autorisé (session administrateur requise).' };
  }

  const userId = process.env.NEXT_PUBLIC_PORTFOLIO_USER_ID;
  const serverDb = getServiceSupabase(accessToken);
  if (!serverDb || !userId) {
    return { success: false, error: 'Configuration Supabase manquante.' };
  }

  const title = input.title.trim();
  const venue = input.venue.trim();
  if (!title || !venue || !input.eventDate) {
    return { success: false, error: 'Titre, date et lieu sont obligatoires.' };
  }

  const priceCents = Math.max(100, Math.round(input.priceEuros * 100));
  const capacity = Math.max(1, Math.floor(input.capacity));
  const slug =
    title
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') +
    '-' +
    Date.now().toString(36).slice(-4);

  const { error } = await serverDb.from('events').insert([
    {
      user_id: userId,
      slug,
      title,
      description: input.description.trim() || null,
      ...(input.posterUrl?.trim() ? { poster_url: input.posterUrl.trim() } : {}),
      event_date: new Date(input.eventDate).toISOString(),
      venue,
      price_cents: priceCents,
      capacity,
      is_active: Boolean(input.isActive),
    },
  ]);

  if (error) {
    return { success: false, error: error.message };
  }

  await purgeCache();
  return { success: true };
}

export async function toggleEventActive(
  eventId: number,
  nextActive: boolean,
  accessToken?: string | null
): Promise<{ success: boolean; error?: string }> {
  const isAdmin = await verifyAdminAccessToken(accessToken);
  if (!isAdmin) return { success: false, error: 'Accès non autorisé.' };

  const userId = process.env.NEXT_PUBLIC_PORTFOLIO_USER_ID;
  const serverDb = getServiceSupabase(accessToken);
  if (!serverDb || !userId) return { success: false, error: 'Non configuré.' };

  const { error } = await serverDb
    .from('events')
    .update({ is_active: nextActive })
    .eq('id', eventId)
    .eq('user_id', userId);

  if (error) return { success: false, error: error.message };
  await purgeCache();
  return { success: true };
}

export async function deleteTicketingEvent(
  eventId: number,
  accessToken?: string | null
): Promise<{ success: boolean; error?: string }> {
  const isAdmin = await verifyAdminAccessToken(accessToken);
  if (!isAdmin) return { success: false, error: 'Accès non autorisé.' };

  const userId = process.env.NEXT_PUBLIC_PORTFOLIO_USER_ID;
  const serverDb = getServiceSupabase(accessToken);
  if (!serverDb || !userId) return { success: false, error: 'Non configuré.' };

  const { error } = await serverDb
    .from('events')
    .delete()
    .eq('id', eventId)
    .eq('user_id', userId);

  if (error) return { success: false, error: error.message };
  await purgeCache();
  return { success: true };
}

export interface CheckedInTicketInfo {
  ticketCode: string;
  buyerName: string;
  buyerEmail: string;
  eventTitle: string;
  quantity: number;
  checkedInAt: string;
}

export async function markTicketCheckedIn(
  ticketCode: string,
  accessToken?: string | null
): Promise<{ success: boolean; ticket?: CheckedInTicketInfo; error?: string }> {
  const isAdmin = await verifyAdminAccessToken(accessToken);
  if (!isAdmin) return { success: false, error: 'Accès non autorisé.' };

  const userId = process.env.NEXT_PUBLIC_PORTFOLIO_USER_ID;
  const serverDb = getServiceSupabase(accessToken);
  if (!serverDb || !userId) return { success: false, error: 'Non configuré.' };

  const cleanCode = ticketCode.trim().toUpperCase();
  if (!cleanCode) return { success: false, error: 'Code billet vide.' };

  const { data: order, error: findErr } = await serverDb
    .from('ticket_orders')
    .select('id, event_id, buyer_name, buyer_email, quantity, status, checked_in_at, ticket_code')
    .eq('user_id', userId)
    .eq('ticket_code', cleanCode)
    .maybeSingle();

  if (findErr || !order) {
    return { success: false, error: `Billet « ${cleanCode} » introuvable.` };
  }

  const typed = order as {
    id: number;
    event_id: number;
    buyer_name: string;
    buyer_email: string;
    quantity: number;
    status: string;
    checked_in_at: string | null;
    ticket_code: string;
  };

  if (typed.status !== 'paid') {
    return { success: false, error: `Le billet ${typed.ticket_code} n’est pas payé ou a expiré.` };
  }
  if (typed.checked_in_at) {
    return {
      success: false,
      error: `Billet déjà scanné le ${new Date(typed.checked_in_at).toLocaleString('fr-FR')} (${typed.buyer_name}).`,
    };
  }

  const nowIso = new Date().toISOString();
  const { data: updated, error } = await serverDb
    .from('ticket_orders')
    .update({ checked_in_at: nowIso })
    .eq('id', typed.id)
    .is('checked_in_at', null)
    .select('id')
    .maybeSingle();

  if (error) return { success: false, error: error.message };
  if (!updated) {
    return { success: false, error: `Billet ${typed.ticket_code} déjà validé à l’instant.` };
  }

  const { data: ev } = await serverDb
    .from('events')
    .select('title')
    .eq('id', typed.event_id)
    .maybeSingle();

  return {
    success: true,
    ticket: {
      ticketCode: typed.ticket_code,
      buyerName: typed.buyer_name,
      buyerEmail: typed.buyer_email,
      eventTitle: (ev as { title?: string } | null)?.title || 'Événement Zenith',
      quantity: typed.quantity || 1,
      checkedInAt: nowIso,
    },
  };
}
