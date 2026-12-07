'use server';

import { createClient } from '@supabase/supabase-js';
import { supabase } from '@/lib/supabase';
import { verifyAdminAccessToken } from '@/lib/adminAuth';
import { recordAdminActivity } from '@/app/actions/auditLog';

export type MissionStatus = 'prospect' | 'en_cours' | 'facturee' | 'annulee';

export interface ClientMission {
  id: number;
  user_id?: string;
  client_name: string;
  title: string;
  category: string;
  status: MissionStatus;
  budget_cents: number;
  deposit_cents: number;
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
  'id, client_name, title, category, status, budget_cents, deposit_cents, tiime_ref, planned_date, cancel_reason, notes, created_at, updated_at';

export async function getAdminMissions(accessToken?: string | null): Promise<{
  missions: ClientMission[];
  missingTable: boolean;
}> {
  const isAdmin = await verifyAdminAccessToken(accessToken);
  const userId = process.env.NEXT_PUBLIC_PORTFOLIO_USER_ID;
  const db = getAdminDb(accessToken);

  if (!isAdmin || !db || !userId) {
    return { missions: [], missingTable: false };
  }

  const { data, error } = await db
    .from('client_missions')
    .select(MISSION_COLUMNS)
    .eq('user_id', userId)
    .order('created_at', { ascending: false });

  if (error) {
    const isMissing =
      error.code === '42P01' || error.message.toLowerCase().includes('client_missions');
    return { missions: [], missingTable: isMissing };
  }

  return {
    missions: (data as ClientMission[] | null) || [],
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
