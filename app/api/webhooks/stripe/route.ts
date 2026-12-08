import { NextResponse } from 'next/server';
import crypto from 'node:crypto';
import { Resend } from 'resend';
import { supabase } from '@/lib/supabase';

function getTicketingResendClient(): Resend | null {
  const key = (process.env.RESEND_TICKETING_API_KEY || process.env.RESEND_API_KEY)?.trim();
  return key ? new Resend(key) : null;
}

function verifyStripeSignature(
  rawBody: string,
  sigHeader: string | null,
  secret: string
): boolean {
  if (!sigHeader) return false;
  const parts = sigHeader.split(',').reduce<Record<string, string>>((acc, item) => {
    const [k, v] = item.split('=');
    if (k && v) acc[k.trim()] = v.trim();
    return acc;
  }, {});

  const timestamp = parts.t;
  const v1 = parts.v1;
  if (!timestamp || !v1) return false;

  const expected = crypto
    .createHmac('sha256', secret)
    .update(`${timestamp}.${rawBody}`, 'utf8')
    .digest('hex');

  if (expected.length !== v1.length) return false;
  return crypto.timingSafeEqual(Buffer.from(expected, 'utf8'), Buffer.from(v1, 'utf8'));
}

interface StripeWebhookEvent {
  type?: string;
  data?: {
    object?: {
      id?: string;
      metadata?: {
        order_id?: string;
        ticket_code?: string;
      };
    };
  };
}

/**
 * Webhook Stripe vérifié cryptographiquement :
 * valide le paiement en base et expédie le billet par e-mail via Resend.
 */
export async function POST(request: Request) {
  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET?.trim();
  if (!webhookSecret || !supabase) {
    return NextResponse.json({ error: 'Webhook non configuré.' }, { status: 503 });
  }

  const rawBody = await request.text();
  const sigHeader = request.headers.get('stripe-signature');

  if (!verifyStripeSignature(rawBody, sigHeader, webhookSecret)) {
    return NextResponse.json({ error: 'Signature Stripe invalide.' }, { status: 400 });
  }

  let event: StripeWebhookEvent;
  try {
    event = JSON.parse(rawBody) as StripeWebhookEvent;
  } catch {
    return NextResponse.json({ error: 'JSON invalide.' }, { status: 400 });
  }

  const sessionObj = event.data?.object;
  const orderId = Number(sessionObj?.metadata?.order_id);

  if (event.type === 'checkout.session.completed' && Number.isFinite(orderId)) {
    const { data: order } = await supabase
      .from('ticket_orders')
      .select('id, event_id, buyer_name, buyer_email, quantity, total_cents, status, ticket_code')
      .eq('id', orderId)
      .maybeSingle();

    if (order) {
      const typed = order as {
        id: number;
        event_id: number;
        buyer_name: string;
        buyer_email: string;
        quantity: number;
        total_cents: number;
        status: string;
        ticket_code: string;
      };

      if (typed.status !== 'paid') {
        await supabase
          .from('ticket_orders')
          .update({ status: 'paid' })
          .eq('id', typed.id);

        const { data: ev } = await supabase
          .from('events')
          .select('title, event_date, venue')
          .eq('id', typed.event_id)
          .maybeSingle();

        const typedEv = ev as { title: string; event_date: string; venue: string } | null;
        const formattedPrice = (typed.total_cents / 100).toFixed(2).replace('.', ',');
        const qrImageUrl = `https://quickchart.io/qr?text=${encodeURIComponent(typed.ticket_code)}&size=280&margin=2&ecLevel=H&centerImageUrl=${encodeURIComponent('https://zenithproduction.fr/icon.png')}&centerImageSizeRatio=0.22`;

        const ticketingResend = getTicketingResendClient();
        if (ticketingResend) {
          const fromAddress = process.env.RESEND_TICKETING_API_KEY
            ? 'Zenith Production <noreply@billetterie.zenithproduction.fr>'
            : 'Zenith Production <contact@zenithproduction.fr>';

          await ticketingResend.emails.send({
            from: fromAddress,
            to: typed.buyer_email,
            subject: `Votre e-billet [${typed.ticket_code}] — ${typedEv?.title || 'Événement Zenith Production'}`,
            html: `
              <div style="font-family: sans-serif; line-height: 1.6; color: #151522; max-width: 600px; margin: 0 auto; padding: 24px; border: 1px solid #eee; border-radius: 12px;">
                <h2 style="color: #007BFF; margin-top: 0;">Votre e-billet Zenith Production</h2>
                <p>Bonjour <strong>${typed.buyer_name}</strong>,</p>
                <p>Votre paiement de <strong>${formattedPrice} €</strong> pour <strong>${typed.quantity} place(s)</strong> est confirmé.</p>
                <div style="background: #0B101B; color: #ffffff; border: 1px solid #1e293b; border-radius: 14px; padding: 22px; text-align: center; margin: 20px 0;">
                  <p style="margin: 0 0 12px 0; font-size: 11px; text-transform: uppercase; letter-spacing: 2px; color: #94a3b8;">Présentez ce QR Code à l'entrée</p>
                  <img src="${qrImageUrl}" alt="QR Code billet ${typed.ticket_code}" width="220" height="220" style="display: block; margin: 0 auto; border-radius: 10px; background: #ffffff; padding: 8px;" />
                  <p style="margin: 14px 0 0 0; font-size: 22px; font-weight: bold; letter-spacing: 4px; color: #38bdf8;">${typed.ticket_code}</p>
                  <p style="margin: 6px 0 0 0; font-size: 11px; color: #94a3b8;">Valable 1 seule fois · ${typed.quantity} place(s)</p>
                </div>
                ${
                  typedEv
                    ? `<p><strong>Événement :</strong> ${typedEv.title}<br/><strong>Date :</strong> ${new Date(typedEv.event_date).toLocaleString('fr-FR')}<br/><strong>Lieu :</strong> ${typedEv.venue}</p>`
                    : ''
                }
                <p style="font-size: 12px; color: #666;">À très vite,<br/><strong>Zenith Production</strong></p>
                <p style="font-size: 11px; color: #999; margin-top: 16px; border-top: 1px solid #eee; padding-top: 12px;">
                  Cet e-mail est envoyé automatiquement, merci de ne pas y répondre.
                </p>
              </div>
            `,
          });
        }
      }
    }
  } else if (event.type === 'checkout.session.expired' && Number.isFinite(orderId)) {
    await supabase
      .from('ticket_orders')
      .update({ status: 'expired' })
      .eq('id', orderId)
      .eq('status', 'pending');
  }

  return NextResponse.json({ received: true });
}
