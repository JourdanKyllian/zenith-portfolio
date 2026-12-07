'use server';

import { createClient } from '@supabase/supabase-js';
import { supabase } from '@/lib/supabase';
import { verifyAdminAccessToken } from '@/lib/adminAuth';

export interface AdminActivityLog {
  id: number;
  actor: string;
  action: string;
  entity_type: string;
  entity_label: string;
  created_at: string;
}

export interface LogActivityInput {
  actor: string;
  action: string;
  entity_type: string;
  entity_label: string;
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

/**
 * Enregistre une entrée dans le journal d'audit admin (`admin_activity_logs`).
 * Échoue silencieusement si la table n'est pas encore créée dans Supabase.
 */
export async function recordAdminActivity(
  input: LogActivityInput,
  accessToken?: string | null
): Promise<void> {
  try {
    const isAdmin = await verifyAdminAccessToken(accessToken);
    const userId = process.env.NEXT_PUBLIC_PORTFOLIO_USER_ID;
    const db = getAdminDb(accessToken);
    if (!isAdmin || !db || !userId) return;

    await db.from('admin_activity_logs').insert([
      {
        user_id: userId,
        actor: input.actor.trim() || 'Équipe',
        action: input.action.trim(),
        entity_type: input.entity_type.trim(),
        entity_label: input.entity_label.trim(),
      },
    ]);
  } catch {
    // Non-bloquant si la table admin_activity_logs n'existe pas encore
  }
}

/**
 * Récupère les dernières entrées du journal d'activité admin.
 */
export async function getAdminActivityLogs(
  accessToken?: string | null,
  limit = 100
): Promise<{ logs: AdminActivityLog[]; missingTable: boolean }> {
  const isAdmin = await verifyAdminAccessToken(accessToken);
  const userId = process.env.NEXT_PUBLIC_PORTFOLIO_USER_ID;
  const db = getAdminDb(accessToken);

  if (!isAdmin || !db || !userId) {
    return { logs: [], missingTable: false };
  }

  const { data, error } = await db
    .from('admin_activity_logs')
    .select('id, actor, action, entity_type, entity_label, created_at')
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
    .limit(limit);

  if (error) {
    const isMissing =
      error.code === '42P01' || error.message.toLowerCase().includes('admin_activity_logs');
    return { logs: [], missingTable: isMissing };
  }

  return {
    logs: (data as AdminActivityLog[] | null) || [],
    missingTable: false,
  };
}
