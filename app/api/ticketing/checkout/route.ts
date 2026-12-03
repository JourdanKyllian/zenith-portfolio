import { NextResponse } from 'next/server';
import crypto from 'node:crypto';
import { supabase } from '@/lib/supabase';

interface CheckoutPayload {
  eventId?: number;
  quantity?: number;
  buyerName?: string;
  buyerEmail?: string;
}

interface StripeSessionResponse {
  id?: string;
  url?: string;
  error?: { message?: string };
}

/**
 * Crée une réservation temporaire (verrou atomique via RPC `reserve_ticket_order` si disponible)
 * puis génère une session Stripe Checkout hébergée (expiration 30 min).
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

  const eventId = Number(body.eventId);
  const quantity = Math.max(1, Math.min(10, Math.floor(Number(body.quantity || 1))));
  const buyerName = (body.buyerName || '').trim().slice(0, 80);
  const buyerEmail = (body.buyerEmail || '').trim().toLowerCase().slice(0, 180);

  if (!Number.isFinite(eventId) || !buyerName || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(buyerEmail)) {
    return NextResponse.json(
      { error: 'Veuillez renseigner un nom et une adresse e-mail valides.' },
      { status: 400 }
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
    // Fallback si la RPC n'est pas encore installée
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
    const nowIso = new Date().toISOString();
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

  await supabase
    .from('ticket_orders')
    .update({ stripe_session_id: stripeJson.id })
    .eq('id', orderId);

  return NextResponse.json({ url: stripeJson.url });
}
