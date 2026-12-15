'use server';

import { createClient } from '@supabase/supabase-js';
import { supabase } from '@/lib/supabase';
import { verifyAdminAccessToken } from '@/lib/adminAuth';
import { recordAdminActivity } from '@/app/actions/auditLog';
import type { PaymentMethod } from '@/app/actions/activite';

export type GiftCardStatus = 'stock' | 'active' | 'used' | 'cancelled';

export interface GiftCard {
  id: number;
  user_id?: string;
  code: string;
  status: GiftCardStatus;
  amount_cents: number;
  payment_method: PaymentMethod | null;
  buyer_name: string | null;
  recipient_name: string | null;
  notes: string | null;
  sold_at: string | null;
  used_at: string | null;
  used_for: string | null;
  created_at: string;
  updated_at: string;
}

export interface UpsertGiftCardInput {
  id?: number;
  code: string;
  status: GiftCardStatus;
  amount_euros: number;
  payment_method?: PaymentMethod | null;
  buyer_name: string;
  recipient_name: string;
  notes: string;
  used_for?: string;
  actor?: string;
}

const GIFT_CARD_COLUMNS =
  'id, code, status, amount_cents, payment_method, buyer_name, recipient_name, notes, sold_at, used_at, used_for, created_at, updated_at';

function getAdminDb(accessToken?: string | null) {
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

function extractTrailingNumber(code: string): number {
  const match = code.match(/(\d+)\s*$/);
  return match ? Number.parseInt(match[1], 10) : 0;
}

/**
 * Génère un lot de cartes cadeaux vierges en stock (#0001, #0002, ...).
 */
export async function generateGiftCardBatch(
  input: {
    quantity: number;
    prefix?: string;
    defaultAmountEuros?: number;
    actor?: string;
  },
  accessToken?: string | null
): Promise<{ success: boolean; createdCount?: number; error?: string }> {
  const isAdmin = await verifyAdminAccessToken(accessToken);
  if (!isAdmin) return { success: false, error: 'Accès non autorisé.' };

  const userId = process.env.NEXT_PUBLIC_PORTFOLIO_USER_ID;
  const db = getAdminDb(accessToken);
  if (!db || !userId) return { success: false, error: 'Configuration manquante.' };

  const quantity = Math.min(Math.max(Math.floor(input.quantity), 1), 1000);
  const prefix = (input.prefix ?? '#').trim() || '#';
  const amountCents = Math.max(0, Math.round((Number(input.defaultAmountEuros) || 0) * 100));

  const { data: existingRows, error: fetchError } = await db
    .from('gift_cards')
    .select('code')
    .eq('user_id', userId);

  if (fetchError) {
    return { success: false, error: fetchError.message };
  }

  let maxNum = 0;
  const existingCodes = new Set<string>();
  for (const row of (existingRows as { code: string }[] | null) ?? []) {
    existingCodes.add(row.code.trim().toUpperCase());
    const n = extractTrailingNumber(row.code);
    if (n > maxNum) maxNum = n;
  }

  const now = new Date().toISOString();
  const toInsert: Array<Record<string, unknown>> = [];
  let cursor = maxNum;

  while (toInsert.length < quantity) {
    cursor += 1;
    const formatted = `${prefix}${String(cursor).padStart(4, '0')}`;
    if (existingCodes.has(formatted.toUpperCase())) continue;
    existingCodes.add(formatted.toUpperCase());
    toInsert.push({
      user_id: userId,
      code: formatted,
      status: 'stock',
      amount_cents: amountCents,
      payment_method: null,
      buyer_name: null,
      recipient_name: null,
      notes: null,
      sold_at: null,
      used_at: null,
      used_for: null,
      updated_at: now,
    });
  }

  const { error: insertError } = await db.from('gift_cards').insert(toInsert);
  if (insertError) return { success: false, error: insertError.message };

  await recordAdminActivity(
    {
      actor: input.actor || 'Équipe',
      action: 'Création',
      entity_type: 'Carte cadeau',
      entity_label: `Lot de ${toInsert.length} cartes (${toInsert[0]?.code} → ${toInsert[toInsert.length - 1]?.code})`,
    },
    accessToken
  );

  return { success: true, createdCount: toInsert.length };
}

export async function upsertAdminGiftCard(
  input: UpsertGiftCardInput,
  accessToken?: string | null
): Promise<{ success: boolean; card?: GiftCard; error?: string }> {
  const isAdmin = await verifyAdminAccessToken(accessToken);
  if (!isAdmin) return { success: false, error: 'Accès non autorisé.' };

  const userId = process.env.NEXT_PUBLIC_PORTFOLIO_USER_ID;
  const db = getAdminDb(accessToken);
  if (!db || !userId) return { success: false, error: 'Configuration manquante.' };

  const code = input.code.trim();
  if (!code) return { success: false, error: 'Le numéro de carte (ID) est obligatoire.' };

  const amountCents = Math.max(0, Math.round((Number(input.amount_euros) || 0) * 100));
  const paymentMethod: PaymentMethod | null =
    input.payment_method === 'especes' ||
    input.payment_method === 'cheque' ||
    input.payment_method === 'virement'
      ? input.payment_method
      : null;
  const now = new Date().toISOString();

  if (input.id) {
    const { data: existing } = await db
      .from('gift_cards')
      .select('status, sold_at, used_at')
      .eq('id', input.id)
      .eq('user_id', userId)
      .single();

    const soldAt =
      input.status === 'stock'
        ? null
        : existing?.sold_at || (input.status === 'active' || input.status === 'used' ? now : null);
    const usedAt =
      input.status === 'used' ? existing?.used_at || now : null;

    const { data, error } = await db
      .from('gift_cards')
      .update({
        code,
        status: input.status,
        amount_cents: amountCents,
        payment_method: paymentMethod,
        buyer_name: input.buyer_name.trim() || null,
        recipient_name: input.recipient_name.trim() || null,
        notes: input.notes.trim() || null,
        sold_at: soldAt,
        used_at: usedAt,
        used_for: input.status === 'used' ? input.used_for?.trim() || null : null,
        updated_at: now,
      })
      .eq('id', input.id)
      .eq('user_id', userId)
      .select(GIFT_CARD_COLUMNS)
      .single();

    if (error) return { success: false, error: error.message };

    await recordAdminActivity(
      {
        actor: input.actor || 'Équipe',
        action: 'Modification',
        entity_type: 'Carte cadeau',
        entity_label: `${code} (${input.status})`,
      },
      accessToken
    );

    return { success: true, card: data as GiftCard };
  }

  const { data, error } = await db
    .from('gift_cards')
    .insert([
      {
        user_id: userId,
        code,
        status: input.status,
        amount_cents: amountCents,
        payment_method: paymentMethod,
        buyer_name: input.buyer_name.trim() || null,
        recipient_name: input.recipient_name.trim() || null,
        notes: input.notes.trim() || null,
        sold_at: input.status === 'active' || input.status === 'used' ? now : null,
        used_at: input.status === 'used' ? now : null,
        used_for: input.status === 'used' ? input.used_for?.trim() || null : null,
        updated_at: now,
      },
    ])
    .select(GIFT_CARD_COLUMNS)
    .single();

  if (error) return { success: false, error: error.message };

  await recordAdminActivity(
    {
      actor: input.actor || 'Équipe',
      action: 'Création',
      entity_type: 'Carte cadeau',
      entity_label: code,
    },
    accessToken
  );

  return { success: true, card: data as GiftCard };
}

export async function markGiftCardAsUsed(
  cardId: number,
  usedFor: string,
  accessToken?: string | null,
  actor = 'Équipe'
): Promise<{ success: boolean; card?: GiftCard; error?: string }> {
  const isAdmin = await verifyAdminAccessToken(accessToken);
  if (!isAdmin) return { success: false, error: 'Accès non autorisé.' };

  const userId = process.env.NEXT_PUBLIC_PORTFOLIO_USER_ID;
  const db = getAdminDb(accessToken);
  if (!db || !userId) return { success: false, error: 'Configuration manquante.' };

  const { data: existing, error: fetchError } = await db
    .from('gift_cards')
    .select('status, sold_at, code')
    .eq('id', cardId)
    .eq('user_id', userId)
    .single();

  if (fetchError || !existing) {
    return { success: false, error: 'Carte cadeau introuvable.' };
  }

  if (existing.status === 'used') {
    return { success: false, error: 'Cette carte cadeau a déjà été utilisée (usage unique).' };
  }

  const now = new Date().toISOString();
  const { data, error } = await db
    .from('gift_cards')
    .update({
      status: 'used',
      sold_at: existing.sold_at || now,
      used_at: now,
      used_for: usedFor.trim() || null,
      updated_at: now,
    })
    .eq('id', cardId)
    .eq('user_id', userId)
    .select(GIFT_CARD_COLUMNS)
    .single();

  if (error) return { success: false, error: error.message };

  await recordAdminActivity(
    {
      actor,
      action: 'Modification',
      entity_type: 'Carte cadeau',
      entity_label: `${existing.code} marquée utilisée`,
    },
    accessToken
  );

  return { success: true, card: data as GiftCard };
}

export async function deleteAdminGiftCard(
  cardId: number,
  accessToken?: string | null,
  actor = 'Équipe',
  codeLabel = `#${cardId}`
): Promise<{ success: boolean; error?: string }> {
  const isAdmin = await verifyAdminAccessToken(accessToken);
  if (!isAdmin) return { success: false, error: 'Accès non autorisé.' };

  const userId = process.env.NEXT_PUBLIC_PORTFOLIO_USER_ID;
  const db = getAdminDb(accessToken);
  if (!db || !userId) return { success: false, error: 'Configuration manquante.' };

  const { error } = await db
    .from('gift_cards')
    .delete()
    .eq('id', cardId)
    .eq('user_id', userId);

  if (error) return { success: false, error: error.message };

  await recordAdminActivity(
    {
      actor,
      action: 'Suppression',
      entity_type: 'Carte cadeau',
      entity_label: codeLabel,
    },
    accessToken
  );

  return { success: true };
}
