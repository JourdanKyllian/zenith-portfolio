'use server';

import { createClient } from '@supabase/supabase-js';
import { supabase } from '@/lib/supabase';
import { verifyAdminAccessToken } from '@/lib/adminAuth';
import type { AdminProfile, StarterTheme } from '@/components/admin/AdminProfileSelector';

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
 * Charge les profils de l'équipe (Morgan, Axel, Gabin) depuis Supabase `team_profiles`.
 */
export async function getAdminTeamProfiles(
  accessToken?: string | null
): Promise<{
  profiles: Partial<Record<StarterTheme, { firstName: string; photoUrl: string }>>;
  missingTable: boolean;
}> {
  const isAdmin = await verifyAdminAccessToken(accessToken);
  const userId = process.env.NEXT_PUBLIC_PORTFOLIO_USER_ID;
  const db = getAdminDb(accessToken);

  if (!isAdmin || !db || !userId) {
    return { profiles: {}, missingTable: false };
  }

  const { data, error } = await db
    .from('team_profiles')
    .select('profile_id, first_name, photo_url')
    .eq('user_id', userId);

  if (error) {
    const isMissing =
      error.code === '42P01' || error.message.toLowerCase().includes('team_profiles');
    return { profiles: {}, missingTable: isMissing };
  }

  const map: Partial<Record<StarterTheme, { firstName: string; photoUrl: string }>> = {};
  for (const row of (data as { profile_id: StarterTheme; first_name: string; photo_url: string | null }[] | null) || []) {
    map[row.profile_id] = {
      firstName: row.first_name,
      photoUrl: row.photo_url ?? '',
    };
  }

  return { profiles: map, missingTable: false };
}

/**
 * Sauvegarde le prénom et la photo Google Drive d'un profil Starter dans Supabase `team_profiles`.
 */
export async function saveAdminTeamProfile(
  profile: AdminProfile,
  accessToken?: string | null
): Promise<{ success: boolean; error?: string }> {
  const isAdmin = await verifyAdminAccessToken(accessToken);
  if (!isAdmin) return { success: false, error: 'Accès non autorisé.' };

  const userId = process.env.NEXT_PUBLIC_PORTFOLIO_USER_ID;
  const db = getAdminDb(accessToken);
  if (!db || !userId) return { success: false, error: 'Configuration manquante.' };

  const { error } = await db.from('team_profiles').upsert(
    [
      {
        user_id: userId,
        profile_id: profile.id,
        first_name: profile.firstName.trim() || profile.starterLabel,
        photo_url: profile.photoUrl.trim() || null,
        updated_at: new Date().toISOString(),
      },
    ],
    { onConflict: 'user_id,profile_id' }
  );

  if (error) return { success: false, error: error.message };
  return { success: true };
}
