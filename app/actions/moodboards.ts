'use server';

import { createClient } from '@supabase/supabase-js';
import { supabase } from '@/lib/supabase';
import { verifyAdminAccessToken } from '@/lib/adminAuth';
import { recordAdminActivity } from '@/app/actions/auditLog';

export interface MoodboardItem {
  id: number;
  title: string;
  content_html: string;
  client_name: string | null;
  created_by: string;
  created_at: string;
  updated_at: string;
}

export interface MoodboardClientOption {
  id: number;
  name: string;
  company: string | null;
}

const MOODBOARD_COLUMNS =
  'id, title, content_html, client_name, created_by, created_at, updated_at';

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
  clients: MoodboardClientOption[];
  missingTable?: boolean;
  error?: string;
}> {
  const isAdmin = await verifyAdminAccessToken(accessToken);
  if (!isAdmin) return { moodboards: [], clients: [], error: 'Accès non autorisé.' };

  const userId = process.env.NEXT_PUBLIC_PORTFOLIO_USER_ID;
  const db = getAdminDb(accessToken);
  if (!db || !userId) {
    return { moodboards: [], clients: [], error: 'Configuration manquante.' };
  }

  const [{ data, error }, { data: clientsData }] = await Promise.all([
    db
      .from('moodboards')
      .select(MOODBOARD_COLUMNS)
      .eq('user_id', userId)
      .order('updated_at', { ascending: false }),
    db
      .from('clients')
      .select('id, name, company')
      .eq('user_id', userId)
      .order('name', { ascending: true }),
  ]);

  if (error) {
    if (error.code === '42P01' || error.code === '42703') {
      return { moodboards: [], clients: [], missingTable: true };
    }
    return { moodboards: [], clients: [], error: error.message };
  }

  return {
    moodboards: (data as MoodboardItem[] | null) ?? [],
    clients: (clientsData as MoodboardClientOption[] | null) ?? [],
  };
}

/**
 * Crée un nouveau moodboard vierge directement en base.
 */
export async function createMoodboard(
  input: { title: string; client_name?: string | null; actor?: string },
  accessToken?: string | null
): Promise<{ success: boolean; moodboard?: MoodboardItem; error?: string }> {
  const isAdmin = await verifyAdminAccessToken(accessToken);
  if (!isAdmin) return { success: false, error: 'Accès non autorisé.' };

  const userId = process.env.NEXT_PUBLIC_PORTFOLIO_USER_ID;
  const db = getAdminDb(accessToken);
  if (!db || !userId) return { success: false, error: 'Configuration manquante.' };

  const title = input.title.trim();
  if (!title) return { success: false, error: 'Le nom du compte-rendu est obligatoire.' };

  const now = new Date().toISOString();
  const actor = input.actor?.trim() || 'Équipe';
  const clientName = input.client_name?.trim() || null;

  const { data, error } = await db
    .from('moodboards')
    .insert([
      {
        user_id: userId,
        title,
        content_html: '',
        client_name: clientName,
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
      entity_type: 'Compte-rendu',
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
 * Met à jour le client associé à un moodboard.
 */
export async function updateMoodboardClient(
  id: number,
  clientName: string | null,
  accessToken?: string | null
): Promise<{ success: boolean; error?: string }> {
  const isAdmin = await verifyAdminAccessToken(accessToken);
  if (!isAdmin) return { success: false, error: 'Accès non autorisé.' };

  const userId = process.env.NEXT_PUBLIC_PORTFOLIO_USER_ID;
  const db = getAdminDb(accessToken);
  if (!db || !userId) return { success: false, error: 'Configuration manquante.' };

  const { error } = await db
    .from('moodboards')
    .update({
      client_name: clientName?.trim() || null,
      updated_at: new Date().toISOString(),
    })
    .eq('id', id)
    .eq('user_id', userId);

  if (error) return { success: false, error: error.message };
  return { success: true };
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
      entity_type: 'Compte-rendu',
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
      entity_type: 'Compte-rendu',
      entity_label: titleLabel,
    },
    accessToken
  );

  return { success: true };
}
