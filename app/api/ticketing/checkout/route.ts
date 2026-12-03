import { NextResponse } from 'next/server';
import crypto from 'node:crypto';
import { supabase } from '@/lib/supabase';

const MAX_TICKETS_PER_ORDER = 5;
const MAX_TICKETS_PER_EMAIL_PER_EVENT = 5;
const POW_DIFFICULTY = 3;
const MIN_CHECKOUT_DELAY_MS = 2000;
const MAX_CHALLENGE_AGE_MS = 2 * 60 * 60 * 1000;

interface CheckoutPayload {
  eventId?: number;
  quantity?: number;
  buyerName?: string;
  buyerEmail?: string;
  acceptedCgv?: boolean;
  pow?: {
    salt?: string;
    ts?: number;
    difficulty?: number;
    sig?: string;
    nonce?: string;
  };
}

interface StripeSessionResponse {
  id?: string;
  url?: string;
  error?: { message?: string };
}

function getTicketingSecret(): string {
  return (
    process.env.CONTACT_FORM_SECRET ||
    process.env.STRIPE_SECRET_KEY ||
    process.env.RESEND_API_KEY ||
    'zenith-ticketing-fallback-secret'
  );
}

function verifyPowChallenge(pow: CheckoutPayload['pow']): string | null {
  const salt = (pow?.salt || '').trim();
  const ts = Number(pow?.ts);
  const difficulty = Number(pow?.difficulty);
  const sig = (pow?.sig || '').trim();
  const nonce = (pow?.nonce || '').trim();

  if (!salt || !sig || !nonce || !Number.isFinite(ts) || difficulty !== POW_DIFFICULTY) {
    return 'Vérification de sécurité manquante. Veuillez recharger la page.';
  }

  const expectedSig = crypto
    .createHmac('sha256', getTicketingSecret())
    .update(`${salt}:${ts}:${difficulty}`)
    .digest('hex');

  if (
    expectedSig.length !== sig.length ||
    !crypto.timingSafeEqual(Buffer.from(expectedSig, 'utf8'), Buffer.from(sig, 'utf8'))
  ) {
    return 'Jeton de sécurité invalide. Veuillez recharger la page.';
  }

  const elapsed = Date.now() - ts;
  if (elapsed < MIN_CHECKOUT_DELAY_MS) {
    return 'Action trop rapide. Veuillez vérifier vos informations.';
  }
  if (elapsed > MAX_CHALLENGE_AGE_MS) {
    return 'La session a expiré. Veuillez recharger la page.';
  }

  const hash = crypto
    .createHash('sha256')
    .update(`${salt}:${ts}:${nonce}`)
    .digest('hex');

  if (!hash.startsWith('0'.repeat(POW_DIFFICULTY))) {
    return 'Validation anti-bot échouée. Veuillez réessayer.';
  }

  return null;
}

/**
 * Crée une réservation temporaire sécurisée (anti-bot PoW, rate limit IP, plafond par e-mail,
 * verrou atomique SQL) puis génère une session Stripe Checkout avec Idempotency-Key.
 */
export async function POST(request: Request) {
  const stripeKey = process.env.STRIPE_SECRET_KEY?.trim();
  const userId = process.env.NEXT_PUBLIC_PORTFOLIO_USER_ID;

  if (!stripeKey || !supabase || !userId) {
    return NextResponse.json(
      { error: 'La billetterie Stripe n’est pas encore configurée.' },
      { status: 503 }
    );
  }

  let body: CheckoutPayload;
  try {
    body = (await request.json()) as CheckoutPayload;
  } catch {
    return NextResponse.json({ error: 'Requête invalide.' }, { status: 400 });
  }

  const powError = verifyPowChallenge(body.pow);
  if (powError) {
    return NextResponse.json({ error: powError }, { status: 403 });
  }

  if (!body.acceptedCgv) {
    return NextResponse.json(
      { error: 'Veuillez accepter les CGV et mentions légales avant de payer.' },
      { status: 400 }
    );
  }

  const eventId = Number(body.eventId);
  const quantity = Math.max(
    1,
    Math.min(MAX_TICKETS_PER_ORDER, Math.floor(Number(body.quantity || 1)))
  );
  const buyerName = (body.buyerName || '').trim().slice(0, 80);
  const buyerEmail = (body.buyerEmail || '').trim().toLowerCase().slice(0, 180);

  if (!Number.isFinite(eventId) || !buyerName || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(buyerEmail)) {
    return NextResponse.json(
      { error: 'Veuillez renseigner un nom et une adresse e-mail valides.' },
      { status: 400 }
    );
  }

  // Rate limiting IP (max 4 checkouts / 15 min)
  const ip = request.headers.get('x-forwarded-for')?.split(',')[0].trim() || '127.0.0.1';
  const rateLimitKey = `ticketing:${ip}`;
  const fifteenMinAgoIso = new Date(Date.now() - 15 * 60 * 1000).toISOString();

  try {
    const { count: recentAttempts } = await supabase
      .from('form_rate_limits')
      .select('*', { count: 'exact', head: true })
      .eq('ip_address', rateLimitKey)
      .gte('created_at', fifteenMinAgoIso);

    if (recentAttempts && recentAttempts >= 4) {
      return NextResponse.json(
        { error: 'Trop de tentatives récentes. Veuillez patienter quelques minutes.' },
        { status: 429 }
      );
    }
  } catch {
    // Continue si la table rate limit n'est pas joignable
  }

  // Plafond par e-mail sur cet événement (max 5 billets au total par personne)
  const nowIso = new Date().toISOString();
  const { data: emailOrders } = await supabase
    .from('ticket_orders')
    .select('quantity, status, expires_at')
    .eq('event_id', eventId)
    .eq('buyer_email', buyerEmail)
    .in('status', ['paid', 'pending']);

  const alreadyHeld = ((emailOrders as Array<{
    quantity: number;
    status: string;
    expires_at: string;
  }> | null) || [])
    .filter((o) => o.status === 'paid' || (o.status === 'pending' && o.expires_at > nowIso))
    .reduce((acc, o) => acc + o.quantity, 0);

  if (alreadyHeld + quantity > MAX_TICKETS_PER_EMAIL_PER_EVENT) {
    return NextResponse.json(
      {
        error: `Limite de ${MAX_TICKETS_PER_EMAIL_PER_EVENT} billets par personne atteinte pour cet événement.`,
      },
      { status: 409 }
    );
  }

  const ticketCode = `ZP-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
  const expiresAtIso = new Date(Date.now() + 30 * 60 * 1000).toISOString();

  // Tentative via fonction RPC atomique PostgreSQL (`reserve_ticket_order`)
  const { data: rpcData, error: rpcError } = await supabase.rpc('reserve_ticket_order', {
    p_user_id: userId,
    p_event_id: eventId,
    p_buyer_name: buyerName,
    p_buyer_email: buyerEmail,
    p_quantity: quantity,
    p_ticket_code: ticketCode,
    p_expires_at: expiresAtIso,
  });

  let orderId: number;
  let eventTitle: string;
  let unitPriceCents: number;

  if (!rpcError && rpcData) {
    const res = rpcData as {
      ok: boolean;
      error?: string;
      order_id?: number;
      event_title?: string;
      price_cents?: number;
    };
    if (!res.ok || !res.order_id || !res.price_cents || !res.event_title) {
      return NextResponse.json(
        { error: res.error || 'Plus assez de places disponibles.' },
        { status: 409 }
      );
    }
    orderId = res.order_id;
    eventTitle = res.event_title;
    unitPriceCents = res.price_cents;
  } else {
    const { data: ev } = await supabase
      .from('events')
      .select('id, title, price_cents, capacity, is_active')
      .eq('id', eventId)
      .eq('user_id', userId)
      .eq('is_active', true)
      .maybeSingle();

    if (!ev) {
      return NextResponse.json({ error: 'Événement introuvable.' }, { status: 404 });
    }

    const typedEv = ev as { id: number; title: string; price_cents: number; capacity: number };
    const { data: existingOrders } = await supabase
      .from('ticket_orders')
      .select('quantity, status, expires_at')
      .eq('event_id', typedEv.id)
      .in('status', ['paid', 'pending']);

    const used = ((existingOrders as Array<{ quantity: number; status: string; expires_at: string }> | null) || [])
      .filter((o) => o.status === 'paid' || (o.status === 'pending' && o.expires_at > nowIso))
      .reduce((acc, o) => acc + o.quantity, 0);

    if (used + quantity > typedEv.capacity) {
      return NextResponse.json(
        { error: 'Plus assez de places disponibles pour cette quantité.' },
        { status: 409 }
      );
    }

    const { data: inserted, error: insertErr } = await supabase
      .from('ticket_orders')
      .insert([
        {
          user_id: userId,
          event_id: typedEv.id,
          buyer_name: buyerName,
          buyer_email: buyerEmail,
          quantity,
          total_cents: typedEv.price_cents * quantity,
          status: 'pending',
          ticket_code: ticketCode,
          expires_at: expiresAtIso,
        },
      ])
      .select('id')
      .single();

    if (insertErr || !inserted) {
      return NextResponse.json(
        { error: 'Impossible de réserver vos places.' },
        { status: 500 }
      );
    }

    orderId = (inserted as { id: number }).id;
    eventTitle = typedEv.title;
    unitPriceCents = typedEv.price_cents;
  }

  const origin = request.headers.get('origin') || 'https://zenithproduction.fr';
  const stripeExpiresAt = Math.floor(Date.now() / 1000) + 30 * 60;

  const formParams = new URLSearchParams();
  formParams.set('mode', 'payment');
  formParams.set('customer_email', buyerEmail);
  formParams.set('expires_at', String(stripeExpiresAt));
  formParams.set('success_url', `${origin}/billetterie?status=success&code=${encodeURIComponent(ticketCode)}`);
  formParams.set('cancel_url', `${origin}/billetterie?status=cancel`);
  formParams.set('line_items[0][price_data][currency]', 'eur');
  formParams.set('line_items[0][price_data][unit_amount]', String(unitPriceCents));
  formParams.set('line_items[0][price_data][product_data][name]', `Billet — ${eventTitle}`);
  formParams.set('line_items[0][quantity]', String(quantity));
  formParams.set('metadata[order_id]', String(orderId));
  formParams.set('metadata[ticket_code]', ticketCode);
  formParams.set('metadata[user_id]', userId);

  const stripeRes = await fetch('https://api.stripe.com/v1/checkout/sessions', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${stripeKey}`,
      'Content-Type': 'application/x-www-form-urlencoded',
      'Idempotency-Key': `checkout-order-${orderId}`,
    },
    body: formParams.toString(),
  });

  const stripeJson = (await stripeRes.json()) as StripeSessionResponse;
  if (!stripeRes.ok || !stripeJson.url || !stripeJson.id) {
    await supabase.from('ticket_orders').update({ status: 'expired' }).eq('id', orderId);
    return NextResponse.json(
      { error: stripeJson.error?.message || 'Erreur lors de l’ouverture de Stripe.' },
      { status: 502 }
    );
  }

  await Promise.all([
    supabase
      .from('ticket_orders')
      .update({ stripe_session_id: stripeJson.id })
      .eq('id', orderId),
    supabase
      .from('form_rate_limits')
      .insert([{ ip_address: rateLimitKey }]),
  ]);

  return NextResponse.json({ url: stripeJson.url });
}
