'use server';

import { revalidatePath } from 'next/cache';
import { createClient } from '@supabase/supabase-js';
import { supabase } from '@/lib/supabase';
import { verifyAdminAccessToken } from '@/lib/adminAuth';
import { recordAdminActivity } from '@/app/actions/auditLog';

export interface SponsorItem {
  id: number;
  name: string;
  logo_url: string;
  links: Record<string, string>;
  display_order: number;
  created_at: string;
  updated_at: string;
}

export interface UpsertSponsorInput {
  id?: number;
  name: string;
  logo_url: string;
  links: Record<string, string>;
  display_order?: number;
  actor?: string;
}

const SPONSOR_COLUMNS =
  'id, name, logo_url, links, display_order, created_at, updated_at';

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

function sanitizeLinks(raw: Record<string, string>): Record<string, string> {
  const clean: Record<string, string> = {};
  for (const [k, v] of Object.entries(raw || {})) {
    const key = k.trim();
    const val = typeof v === 'string' ? v.trim() : '';
    if (key && val) {
      clean[key] = val;
    }
  }
  return clean;
}

/**
 * Récupère les sponsors publics pour le pied de page.
 * Retourne [] silencieusement si la table n'existe pas encore.
 */
export async function getPublicSponsors(): Promise<SponsorItem[]> {
  const userId = process.env.NEXT_PUBLIC_PORTFOLIO_USER_ID;
  if (!supabase || !userId) return [];

  try {
    const { data, error } = await supabase
      .from('sponsors')
      .select(SPONSOR_COLUMNS)
      .eq('user_id', userId)
      .order('display_order', { ascending: true })
      .order('id', { ascending: true });

    if (error || !data) return [];
    return data as SponsorItem[];
  } catch {
    return [];
  }
}

/**
 * Récupère tous les sponsors côté administration.
 */
export async function getAdminSponsors(accessToken?: string | null): Promise<{
  sponsors: SponsorItem[];
  missingTable?: boolean;
  error?: string;
}> {
  const isAdmin = await verifyAdminAccessToken(accessToken);
  if (!isAdmin) return { sponsors: [], error: 'Accès non autorisé.' };

  const userId = process.env.NEXT_PUBLIC_PORTFOLIO_USER_ID;
  const db = getAdminDb(accessToken);
  if (!db || !userId) return { sponsors: [], error: 'Configuration manquante.' };

  const { data, error } = await db
    .from('sponsors')
    .select(SPONSOR_COLUMNS)
    .eq('user_id', userId)
    .order('display_order', { ascending: true })
    .order('id', { ascending: true });

  if (error) {
    if (
      error.code === '42P01' ||
      error.code === 'PGRST205' ||
      error.message?.includes('schema cache')
    ) {
      return { sponsors: [], missingTable: true };
    }
    return { sponsors: [], error: error.message };
  }

  return { sponsors: (data as SponsorItem[] | null) ?? [] };
}

/**
 * Crée ou met à jour un sponsor et revalide le footer du site public.
 */
export async function upsertAdminSponsor(
  input: UpsertSponsorInput,
  accessToken?: string | null
): Promise<{ success: boolean; sponsor?: SponsorItem; error?: string }> {
  const isAdmin = await verifyAdminAccessToken(accessToken);
  if (!isAdmin) return { success: false, error: 'Accès non autorisé.' };

  const userId = process.env.NEXT_PUBLIC_PORTFOLIO_USER_ID;
  const db = getAdminDb(accessToken);
  if (!db || !userId) return { success: false, error: 'Configuration manquante.' };

  const name = input.name.trim();
  const logoUrl = input.logo_url.trim();
  if (!name) return { success: false, error: 'Le nom du sponsor est obligatoire.' };
  if (!logoUrl) return { success: false, error: 'Le logo du sponsor est obligatoire.' };

  const links = sanitizeLinks(input.links);
  const displayOrder = Number.isFinite(input.display_order) ? Number(input.display_order) : 0;
  const now = new Date().toISOString();
  const actor = input.actor?.trim() || 'Équipe';

  if (input.id) {
    const { data, error } = await db
      .from('sponsors')
      .update({
        name,
        logo_url: logoUrl,
        links,
        display_order: displayOrder,
        updated_at: now,
      })
      .eq('id', input.id)
      .eq('user_id', userId)
      .select(SPONSOR_COLUMNS)
      .single();

    if (error) return { success: false, error: error.message };

    await recordAdminActivity(
      { actor, action: 'Modification', entity_type: 'Sponsor', entity_label: name },
      accessToken
    );
    revalidatePath('/', 'layout');
    return { success: true, sponsor: data as SponsorItem };
  }

  const { data, error } = await db
    .from('sponsors')
    .insert([
      {
        user_id: userId,
        name,
        logo_url: logoUrl,
        links,
        display_order: displayOrder,
        updated_at: now,
      },
    ])
    .select(SPONSOR_COLUMNS)
    .single();

  if (error) return { success: false, error: error.message };

  await recordAdminActivity(
    { actor, action: 'Création', entity_type: 'Sponsor', entity_label: name },
    accessToken
  );
  revalidatePath('/', 'layout');
  return { success: true, sponsor: data as SponsorItem };
}

/**
 * Supprime un sponsor et met à jour le footer.
 */
export async function deleteAdminSponsor(
  id: number,
  nameLabel: string,
  actor = 'Équipe',
  accessToken?: string | null
): Promise<{ success: boolean; error?: string }> {
  const isAdmin = await verifyAdminAccessToken(accessToken);
  if (!isAdmin) return { success: false, error: 'Accès non autorisé.' };

  const userId = process.env.NEXT_PUBLIC_PORTFOLIO_USER_ID;
  const db = getAdminDb(accessToken);
  if (!db || !userId) return { success: false, error: 'Configuration manquante.' };

  const { error } = await db
    .from('sponsors')
    .delete()
    .eq('id', id)
    .eq('user_id', userId);

  if (error) return { success: false, error: error.message };

  await recordAdminActivity(
    { actor, action: 'Suppression', entity_type: 'Sponsor', entity_label: nameLabel },
    accessToken
  );
  revalidatePath('/', 'layout');
  return { success: true };
}
