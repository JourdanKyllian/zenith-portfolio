'use server';

import { createClient } from '@supabase/supabase-js';
import { supabase } from '@/lib/supabase';
import { verifyAdminAccessToken } from '@/lib/adminAuth';
import { recordAdminActivity } from '@/app/actions/auditLog';

export interface MoodboardItem {
  id: number;
  title: string;
  content_html: string;
  created_by: string;
  created_at: string;
  updated_at: string;
}

const MOODBOARD_COLUMNS =
  'id, title, content_html, created_by, created_at, updated_at';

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
 * Récupère tous les moodboards stockés dans Supabase.
 */
export async function getMoodboards(accessToken?: string | null): Promise<{
  moodboards: MoodboardItem[];
  missingTable?: boolean;
  error?: string;
}> {
  const isAdmin = await verifyAdminAccessToken(accessToken);
  if (!isAdmin) return { moodboards: [], error: 'Accès non autorisé.' };

  const userId = process.env.NEXT_PUBLIC_PORTFOLIO_USER_ID;
  const db = getAdminDb(accessToken);
  if (!db || !userId) return { moodboards: [], error: 'Configuration manquante.' };

  const { data, error } = await db
    .from('moodboards')
    .select(MOODBOARD_COLUMNS)
    .eq('user_id', userId)
    .order('updated_at', { ascending: false });

  if (error) {
    if (error.code === '42P01' || error.code === '42703') {
      return { moodboards: [], missingTable: true };
    }
    return { moodboards: [], error: error.message };
  }

  return { moodboards: (data as MoodboardItem[] | null) ?? [] };
}

/**
 * Crée un nouveau moodboard vierge directement en base.
 */
export async function createMoodboard(
  input: { title: string; actor?: string },
  accessToken?: string | null
): Promise<{ success: boolean; moodboard?: MoodboardItem; error?: string }> {
  const isAdmin = await verifyAdminAccessToken(accessToken);
  if (!isAdmin) return { success: false, error: 'Accès non autorisé.' };

  const userId = process.env.NEXT_PUBLIC_PORTFOLIO_USER_ID;
  const db = getAdminDb(accessToken);
  if (!db || !userId) return { success: false, error: 'Configuration manquante.' };

  const title = input.title.trim();
  if (!title) return { success: false, error: 'Le nom du moodboard est obligatoire.' };

  const now = new Date().toISOString();
  const actor = input.actor?.trim() || 'Équipe';

  const { data, error } = await db
    .from('moodboards')
    .insert([
      {
        user_id: userId,
        title,
        content_html: '',
        created_by: actor,
        updated_at: now,
      },
    ])
    .select(MOODBOARD_COLUMNS)
    .single();

  if (error) return { success: false, error: error.message };

  await recordAdminActivity(
    {
      actor,
      action: 'Création',
      entity_type: 'Moodboard',
      entity_label: title,
    },
    accessToken
  );

  return { success: true, moodboard: data as MoodboardItem };
}

/**
 * Met à jour le contenu HTML d'un moodboard (sauvegarde automatique).
 */
export async function updateMoodboardContent(
  id: number,
  contentHtml: string,
  accessToken?: string | null
): Promise<{ success: boolean; updated_at?: string; error?: string }> {
  const isAdmin = await verifyAdminAccessToken(accessToken);
  if (!isAdmin) return { success: false, error: 'Accès non autorisé.' };

  const userId = process.env.NEXT_PUBLIC_PORTFOLIO_USER_ID;
  const db = getAdminDb(accessToken);
  if (!db || !userId) return { success: false, error: 'Configuration manquante.' };

  const now = new Date().toISOString();
  const { error } = await db
    .from('moodboards')
    .update({ content_html: contentHtml, updated_at: now })
    .eq('id', id)
    .eq('user_id', userId);

  if (error) return { success: false, error: error.message };
  return { success: true, updated_at: now };
}

/**
 * Renomme un moodboard existant.
 */
export async function renameMoodboard(
  id: number,
  newTitle: string,
  actor = 'Équipe',
  accessToken?: string | null
): Promise<{ success: boolean; error?: string }> {
  const isAdmin = await verifyAdminAccessToken(accessToken);
  if (!isAdmin) return { success: false, error: 'Accès non autorisé.' };

  const userId = process.env.NEXT_PUBLIC_PORTFOLIO_USER_ID;
  const db = getAdminDb(accessToken);
  if (!db || !userId) return { success: false, error: 'Configuration manquante.' };

  const title = newTitle.trim();
  if (!title) return { success: false, error: 'Le titre ne peut pas être vide.' };

  const { error } = await db
    .from('moodboards')
    .update({ title, updated_at: new Date().toISOString() })
    .eq('id', id)
    .eq('user_id', userId);

  if (error) return { success: false, error: error.message };

  await recordAdminActivity(
    {
      actor,
      action: 'Modification',
      entity_type: 'Moodboard',
      entity_label: title,
    },
    accessToken
  );

  return { success: true };
}

/**
 * Supprime un moodboard de la base.
 */
export async function deleteMoodboard(
  id: number,
  titleLabel: string,
  actor = 'Équipe',
  accessToken?: string | null
): Promise<{ success: boolean; error?: string }> {
  const isAdmin = await verifyAdminAccessToken(accessToken);
  if (!isAdmin) return { success: false, error: 'Accès non autorisé.' };

  const userId = process.env.NEXT_PUBLIC_PORTFOLIO_USER_ID;
  const db = getAdminDb(accessToken);
  if (!db || !userId) return { success: false, error: 'Configuration manquante.' };

  const { error } = await db
    .from('moodboards')
    .delete()
    .eq('id', id)
    .eq('user_id', userId);

  if (error) return { success: false, error: error.message };

  await recordAdminActivity(
    {
      actor,
      action: 'Suppression',
      entity_type: 'Moodboard',
      entity_label: titleLabel,
    },
    accessToken
  );

  return { success: true };
}
