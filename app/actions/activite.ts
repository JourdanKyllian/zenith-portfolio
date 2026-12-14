'use server';

import { createClient } from '@supabase/supabase-js';
import { supabase } from '@/lib/supabase';
import { verifyAdminAccessToken } from '@/lib/adminAuth';
import { recordAdminActivity } from '@/app/actions/auditLog';

export type MissionStatus = 'prospect' | 'en_cours' | 'facturee' | 'annulee';
export type PaymentMethod = 'especes' | 'cheque' | 'virement';

export interface ClientMission {
  id: number;
  user_id?: string;
  client_name: string;
  title: string;
  category: string;
  status: MissionStatus;
  budget_cents: number;
  deposit_cents: number;
  payment_method?: PaymentMethod | null;
  tiime_ref: string | null;
  planned_date: string | null;
  cancel_reason: string | null;
  notes: string | null;
  created_at: string;
  updated_at: string;
}

export interface UpsertMissionInput {
  id?: number;
  client_name: string;
  title: string;
  category: string;
  status: MissionStatus;
  budget_euros: number;
  deposit_euros: number;
  payment_method?: PaymentMethod | null;
  tiime_ref: string;
  planned_date: string;
  cancel_reason: string;
  notes: string;
  actor?: string;
}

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

const MISSION_COLUMNS =
  'id, client_name, title, category, status, budget_cents, deposit_cents, payment_method, tiime_ref, planned_date, cancel_reason, notes, created_at, updated_at';

export interface MissionKpiSummary {
  potentialCents: number;
  activeTotalCents: number;
  remainingToCollectCents: number;
  collectedCents: number;
  canceledCents: number;
  canceledCount: number;
  cancelRate: number;
  activeNetCents: number;
  collectedNetCents: number;
  forecastNetCents: number;
}

interface StatRow {
  status: MissionStatus;
  budget_cents: number;
  deposit_cents: number;
  payment_method?: PaymentMethod | null;
}

const EMPTY_STATS: MissionKpiSummary = {
  potentialCents: 0,
  activeTotalCents: 0,
  remainingToCollectCents: 0,
  collectedCents: 0,
  canceledCents: 0,
  canceledCount: 0,
  cancelRate: 0,
  activeNetCents: 0,
  collectedNetCents: 0,
  forecastNetCents: 0,
};

function applyNetPaymentFactor(cents: number, method?: PaymentMethod | null): number {
  return method === 'virement' ? Math.round(cents * 0.75) : cents;
}

function summarizeStatRows(rows: StatRow[]): MissionKpiSummary {
  let potentialCents = 0;
  let potentialNetCents = 0;
  let activeTotalCents = 0;
  let activeNetCents = 0;
  let remainingToCollectCents = 0;
  let remainingToCollectNetCents = 0;
  let collectedCents = 0;
  let collectedNetCents = 0;
  let canceledCents = 0;
  let canceledCount = 0;

  for (const m of rows) {
    if (m.status === 'prospect') {
      potentialCents += m.budget_cents;
      potentialNetCents += applyNetPaymentFactor(m.budget_cents, m.payment_method);
    } else if (m.status === 'en_cours') {
      const rem = Math.max(0, m.budget_cents - m.deposit_cents);
      activeTotalCents += m.budget_cents;
      activeNetCents += applyNetPaymentFactor(m.budget_cents, m.payment_method);
      collectedCents += m.deposit_cents;
      collectedNetCents += applyNetPaymentFactor(m.deposit_cents, m.payment_method);
      remainingToCollectCents += rem;
      remainingToCollectNetCents += applyNetPaymentFactor(rem, m.payment_method);
    } else if (m.status === 'facturee') {
      collectedCents += m.budget_cents;
      collectedNetCents += applyNetPaymentFactor(m.budget_cents, m.payment_method);
    } else if (m.status === 'annulee') {
      canceledCents += m.budget_cents;
      canceledCount += 1;
    }
  }

  return {
    potentialCents,
    activeTotalCents,
    remainingToCollectCents,
    collectedCents,
    canceledCents,
    canceledCount,
    cancelRate: rows.length > 0 ? Math.round((canceledCount / rows.length) * 100) : 0,
    activeNetCents,
    collectedNetCents,
    forecastNetCents: potentialNetCents + remainingToCollectNetCents,
  };
}

export interface GetMissionsOptions {
  search?: string;
  status?: 'all' | MissionStatus;
  offset?: number;
  limit?: number;
}

/**
 * Calcule les KPIs globaux avec uniquement 3 colonnes numériques (ultra-léger).
 */
export async function getAdminMissionStats(
  accessToken?: string | null
): Promise<MissionKpiSummary> {
  const isAdmin = await verifyAdminAccessToken(accessToken);
  const userId = process.env.NEXT_PUBLIC_PORTFOLIO_USER_ID;
  const db = getAdminDb(accessToken);
  if (!isAdmin || !db || !userId) return EMPTY_STATS;

  const { data, error } = await db
    .from('client_missions')
    .select('status, budget_cents, deposit_cents, payment_method')
    .eq('user_id', userId);

  if (error || !data) return EMPTY_STATS;
  return summarizeStatRows(data as StatRow[]);
}

/**
 * Charge en 1 seule requête serveur la première tranche de prestations ET les KPIs globaux.
 */
export async function getAdminActiviteOverview(
  accessToken?: string | null,
  options: GetMissionsOptions = {}
): Promise<{
  missions: ClientMission[];
  totalCount: number;
  hasMore: boolean;
  missingTable: boolean;
  stats: MissionKpiSummary;
}> {
  const isAdmin = await verifyAdminAccessToken(accessToken);
  const userId = process.env.NEXT_PUBLIC_PORTFOLIO_USER_ID;
  const db = getAdminDb(accessToken);
  if (!isAdmin || !db || !userId) {
    return { missions: [], totalCount: 0, hasMore: false, missingTable: false, stats: EMPTY_STATS };
  }

  const offset = Math.max(0, options.offset ?? 0);
  const limit = Math.min(Math.max(options.limit ?? 12, 1), 100);
  const rawSearch = (options.search ?? '').trim().replace(/[,%()]/g, ' ');

  let listQuery = db
    .from('client_missions')
    .select(MISSION_COLUMNS, { count: 'exact' })
    .eq('user_id', userId);

  if (options.status && options.status !== 'all') {
    listQuery = listQuery.eq('status', options.status);
  }
  if (rawSearch) {
    listQuery = listQuery.or(
      `client_name.ilike.%${rawSearch}%,title.ilike.%${rawSearch}%,category.ilike.%${rawSearch}%,tiime_ref.ilike.%${rawSearch}%`
    );
  }

  const [listRes, statsRes] = await Promise.all([
    listQuery.order('created_at', { ascending: false }).range(offset, offset + limit - 1),
    db
      .from('client_missions')
      .select('status, budget_cents, deposit_cents, payment_method')
      .eq('user_id', userId),
  ]);

  if (listRes.error) {
    const isMissing =
      listRes.error.code === '42P01' || listRes.error.message.toLowerCase().includes('client_missions');
    return { missions: [], totalCount: 0, hasMore: false, missingTable: isMissing, stats: EMPTY_STATS };
  }

  const rows = (listRes.data as ClientMission[] | null) || [];
  const totalCount = listRes.count ?? rows.length;
  const statRows = (statsRes.data as StatRow[] | null) || [];

  return {
    missions: rows,
    totalCount,
    hasMore: offset + rows.length < totalCount,
    missingTable: false,
    stats: summarizeStatRows(statRows),
  };
}

export async function getAdminMissions(
  accessToken?: string | null,
  options: GetMissionsOptions = {}
): Promise<{
  missions: ClientMission[];
  totalCount: number;
  hasMore: boolean;
  missingTable: boolean;
}> {
  const isAdmin = await verifyAdminAccessToken(accessToken);
  const userId = process.env.NEXT_PUBLIC_PORTFOLIO_USER_ID;
  const db = getAdminDb(accessToken);

  if (!isAdmin || !db || !userId) {
    return { missions: [], totalCount: 0, hasMore: false, missingTable: false };
  }

  const offset = Math.max(0, options.offset ?? 0);
  const limit = Math.min(Math.max(options.limit ?? 12, 1), 100);
  const rawSearch = (options.search ?? '').trim().replace(/[,%()]/g, ' ');

  let query = db
    .from('client_missions')
    .select(MISSION_COLUMNS, { count: 'exact' })
    .eq('user_id', userId);

  if (options.status && options.status !== 'all') {
    query = query.eq('status', options.status);
  }
  if (rawSearch) {
    query = query.or(
      `client_name.ilike.%${rawSearch}%,title.ilike.%${rawSearch}%,category.ilike.%${rawSearch}%,tiime_ref.ilike.%${rawSearch}%`
    );
  }

  const { data, count, error } = await query
    .order('created_at', { ascending: false })
    .range(offset, offset + limit - 1);

  if (error) {
    const isMissing =
      error.code === '42P01' || error.message.toLowerCase().includes('client_missions');
    return { missions: [], totalCount: 0, hasMore: false, missingTable: isMissing };
  }

  const rows = (data as ClientMission[] | null) || [];
  const totalCount = count ?? rows.length;

  return {
    missions: rows,
    totalCount,
    hasMore: offset + rows.length < totalCount,
    missingTable: false,
  };
}

function buildMissionPayload(input: UpsertMissionInput, userId: string) {
  const budgetCents = Math.max(0, Math.round((Number(input.budget_euros) || 0) * 100));
  const depositCents = Math.max(
    0,
    Math.min(budgetCents, Math.round((Number(input.deposit_euros) || 0) * 100))
  );

  return {
    user_id: userId,
    client_name: input.client_name.trim(),
    title: input.title.trim(),
    category: input.category.trim() || 'Autre',
    status: input.status,
    budget_cents: budgetCents,
    deposit_cents: input.status === 'facturee' ? budgetCents : depositCents,
    payment_method:
      input.payment_method === 'especes' ||
      input.payment_method === 'cheque' ||
      input.payment_method === 'virement'
        ? input.payment_method
        : null,
    tiime_ref: input.tiime_ref.trim() || null,
    planned_date: input.planned_date.trim() || null,
    cancel_reason: input.status === 'annulee' ? input.cancel_reason.trim() || null : null,
    notes: input.notes.trim() || null,
    updated_at: new Date().toISOString(),
  };
}

export async function upsertAdminMission(
  input: UpsertMissionInput,
  accessToken?: string | null
): Promise<{ success: boolean; error?: string }> {
  const isAdmin = await verifyAdminAccessToken(accessToken);
  if (!isAdmin) {
    return { success: false, error: 'Accès non autorisé.' };
  }

  const userId = process.env.NEXT_PUBLIC_PORTFOLIO_USER_ID;
  const db = getAdminDb(accessToken);
  if (!db || !userId) {
    return { success: false, error: 'Configuration Supabase manquante.' };
  }

  if (!input.client_name.trim() || !input.title.trim()) {
    return { success: false, error: 'Le nom du client et le titre sont obligatoires.' };
  }

  const payload = buildMissionPayload(input, userId);

  if (input.id) {
    const { error } = await db
      .from('client_missions')
      .update(payload)
      .eq('id', input.id)
      .eq('user_id', userId);
    if (error) return { success: false, error: error.message };
    await recordAdminActivity(
      {
        actor: input.actor || 'Équipe',
        action: 'Modification',
        entity_type: 'Prestation',
        entity_label: `${input.client_name.trim()} — ${input.title.trim()}`,
      },
      accessToken
    );
    return { success: true };
  }

  const { error } = await db.from('client_missions').insert([payload]);
  if (error) return { success: false, error: error.message };
  await recordAdminActivity(
    {
      actor: input.actor || 'Équipe',
      action: 'Création',
      entity_type: 'Prestation',
      entity_label: `${input.client_name.trim()} — ${input.title.trim()}`,
    },
    accessToken
  );
  return { success: true };
}

export async function importAdminMissions(
  items: UpsertMissionInput[],
  accessToken?: string | null,
  actor = 'Équipe'
): Promise<{ success: boolean; importedCount: number; error?: string }> {
  const isAdmin = await verifyAdminAccessToken(accessToken);
  if (!isAdmin) return { success: false, importedCount: 0, error: 'Accès non autorisé.' };

  const userId = process.env.NEXT_PUBLIC_PORTFOLIO_USER_ID;
  const db = getAdminDb(accessToken);
  if (!db || !userId) return { success: false, importedCount: 0, error: 'Configuration manquante.' };

  const validPayloads = items
    .filter((item) => item.client_name.trim() && item.title.trim())
    .map((item) => buildMissionPayload(item, userId));

  if (validPayloads.length === 0) {
    return {
      success: false,
      importedCount: 0,
      error: 'Aucune prestation valide trouvée (Client et Prestation requis).',
    };
  }

  const { error } = await db.from('client_missions').insert(validPayloads);
  if (error) return { success: false, importedCount: 0, error: error.message };
  await recordAdminActivity(
    {
      actor,
      action: 'Import',
      entity_type: 'Prestation',
      entity_label: `${validPayloads.length} prestation(s)`,
    },
    accessToken
  );
  return { success: true, importedCount: validPayloads.length };
}

export async function deleteAdminMission(
  missionId: number,
  accessToken?: string | null,
  actor = 'Équipe',
  missionLabel = `#${missionId}`
): Promise<{ success: boolean; error?: string }> {
  const isAdmin = await verifyAdminAccessToken(accessToken);
  if (!isAdmin) return { success: false, error: 'Accès non autorisé.' };

  const userId = process.env.NEXT_PUBLIC_PORTFOLIO_USER_ID;
  const db = getAdminDb(accessToken);
  if (!db || !userId) return { success: false, error: 'Configuration manquante.' };

  const { error } = await db
    .from('client_missions')
    .delete()
    .eq('id', missionId)
    .eq('user_id', userId);

  if (error) return { success: false, error: error.message };
  await recordAdminActivity(
    {
      actor,
      action: 'Suppression',
      entity_type: 'Prestation',
      entity_label: missionLabel,
    },
    accessToken
  );
  return { success: true };
}
