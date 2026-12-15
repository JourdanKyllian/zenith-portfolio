'use server';

import { createClient } from '@supabase/supabase-js';
import { supabase } from '@/lib/supabase';
import { verifyAdminAccessToken } from '@/lib/adminAuth';
import { listGoogleDocsInFolder } from '@/lib/googleDrive';
import { recordAdminActivity } from '@/app/actions/auditLog';

export interface MoodboardItem {
  id: number;
  user_id?: string;
  drive_file_id: string;
  title: string;
  created_by: string;
  created_at: string;
  updated_at: string;
}

const MOODBOARD_COLUMNS =
  'id, drive_file_id, title, created_by, created_at, updated_at';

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

async function resolveMoodboardsFolder(
  db: ReturnType<typeof getAdminDb>,
  userId: string
): Promise<string> {
  if (db) {
    const { data } = await db
      .from('parametres')
      .select('moodboards_drive_url')
      .eq('user_id', userId)
      .maybeSingle();
    const fromDb = (data as { moodboards_drive_url?: string | null } | null)
      ?.moodboards_drive_url?.trim();
    if (fromDb) return fromDb;
  }
  return process.env.GOOGLE_MOODBOARDS_FOLDER_ID?.trim() || '';
}

export async function saveMoodboardsFolderUrl(
  folderUrl: string,
  actor: string,
  accessToken?: string | null
): Promise<{ success: boolean; error?: string }> {
  const isAdmin = await verifyAdminAccessToken(accessToken);
  if (!isAdmin) return { success: false, error: 'Accès non autorisé.' };

  const userId = process.env.NEXT_PUBLIC_PORTFOLIO_USER_ID;
  const db = getAdminDb(accessToken);
  if (!db || !userId) return { success: false, error: 'Configuration manquante.' };

  const trimmed = folderUrl.trim();
  const { error } = await db
    .from('parametres')
    .update({ moodboards_drive_url: trimmed || null })
    .eq('user_id', userId);

  if (error) return { success: false, error: error.message };

  await recordAdminActivity(
    {
      actor: actor.trim() || 'Équipe',
      action: 'Modification',
      entity_type: 'Moodboard',
      entity_label: 'Dossier Google Drive Moodboards',
    },
    accessToken
  );

  return { success: true };
}

export async function getMoodboardsOverview(
  accessToken?: string | null
): Promise<{
  moodboards: MoodboardItem[];
  availableCount: number;
  folderUrl: string;
  missingFolderConfig: boolean;
  missingTable: boolean;
  driveError?: string;
}> {
  const isAdmin = await verifyAdminAccessToken(accessToken);
  const userId = process.env.NEXT_PUBLIC_PORTFOLIO_USER_ID;
  const db = getAdminDb(accessToken);

  if (!isAdmin || !db || !userId) {
    return {
      moodboards: [],
      availableCount: 0,
      folderUrl: '',
      missingFolderConfig: false,
      missingTable: false,
    };
  }

  const folderId = await resolveMoodboardsFolder(db, userId);

  if (!folderId) {
    return {
      moodboards: [],
      availableCount: 0,
      folderUrl: '',
      missingFolderConfig: true,
      missingTable: false,
    };
  }

  const [driveRes, dbRes] = await Promise.all([
    listGoogleDocsInFolder(folderId),
    db
      .from('moodboards')
      .select(MOODBOARD_COLUMNS)
      .eq('user_id', userId)
      .order('updated_at', { ascending: false }),
  ]);

  if (dbRes.error) {
    const isMissing =
      dbRes.error.code === '42P01' ||
      dbRes.error.message.toLowerCase().includes('moodboards');
    return {
      moodboards: [],
      availableCount: 0,
      folderUrl: folderId,
      missingFolderConfig: false,
      missingTable: isMissing,
      driveError: driveRes.error,
    };
  }

  const moodboards = (dbRes.data as MoodboardItem[] | null) || [];
  const usedIds = new Set(moodboards.map((m) => m.drive_file_id));
  const availablePool = driveRes.docs.filter((d) => !usedIds.has(d.id));

  return {
    moodboards,
    availableCount: availablePool.length,
    folderUrl: folderId,
    missingFolderConfig: false,
    missingTable: false,
    driveError: driveRes.error,
  };
}

export async function createMoodboardFromPool(
  title: string,
  actor: string,
  accessToken?: string | null
): Promise<{
  success: boolean;
  moodboard?: MoodboardItem;
  remainingCount?: number;
  error?: string;
}> {
  const isAdmin = await verifyAdminAccessToken(accessToken);
  if (!isAdmin) return { success: false, error: 'Accès non autorisé.' };

  const userId = process.env.NEXT_PUBLIC_PORTFOLIO_USER_ID;
  const db = getAdminDb(accessToken);
  if (!db || !userId) {
    return { success: false, error: 'Configuration manquante.' };
  }

  const folderId = await resolveMoodboardsFolder(db, userId);
  if (!folderId) {
    return { success: false, error: 'Renseignez d’abord l’URL du dossier Google Drive.' };
  }

  const trimmedTitle = title.trim();
  if (!trimmedTitle) {
    return { success: false, error: 'Le titre du moodboard est obligatoire.' };
  }

  const [driveRes, existingRes] = await Promise.all([
    listGoogleDocsInFolder(folderId),
    db.from('moodboards').select('drive_file_id').eq('user_id', userId),
  ]);

  if (driveRes.error) {
    return { success: false, error: driveRes.error };
  }

  const usedIds = new Set(
    ((existingRes.data as { drive_file_id: string }[] | null) || []).map(
      (r) => r.drive_file_id
    )
  );
  const availablePool = driveRes.docs.filter((d) => !usedIds.has(d.id));

  if (availablePool.length === 0) {
    return {
      success: false,
      error:
        'Plus aucun Google Doc vierge disponible dans le dossier Drive. Créez-en de nouveaux dans votre dossier partagé.',
    };
  }

  const nextDoc = availablePool[0];
  const now = new Date().toISOString();

  const { data, error } = await db
    .from('moodboards')
    .insert([
      {
        user_id: userId,
        drive_file_id: nextDoc.id,
        title: trimmedTitle,
        created_by: actor.trim() || 'Équipe',
        updated_at: now,
      },
    ])
    .select(MOODBOARD_COLUMNS)
    .single();

  if (error) return { success: false, error: error.message };

  await recordAdminActivity(
    {
      actor: actor.trim() || 'Équipe',
      action: 'Création',
      entity_type: 'Moodboard',
      entity_label: trimmedTitle,
    },
    accessToken
  );

  return {
    success: true,
    moodboard: data as MoodboardItem,
    remainingCount: Math.max(0, availablePool.length - 1),
  };
}

export async function renameMoodboard(
  id: number,
  title: string,
  actor: string,
  accessToken?: string | null
): Promise<{ success: boolean; moodboard?: MoodboardItem; error?: string }> {
  const isAdmin = await verifyAdminAccessToken(accessToken);
  if (!isAdmin) return { success: false, error: 'Accès non autorisé.' };

  const userId = process.env.NEXT_PUBLIC_PORTFOLIO_USER_ID;
  const db = getAdminDb(accessToken);
  if (!db || !userId) return { success: false, error: 'Configuration manquante.' };

  const trimmed = title.trim();
  if (!trimmed) return { success: false, error: 'Le titre est obligatoire.' };

  const { data, error } = await db
    .from('moodboards')
    .update({ title: trimmed, updated_at: new Date().toISOString() })
    .eq('id', id)
    .eq('user_id', userId)
    .select(MOODBOARD_COLUMNS)
    .single();

  if (error) return { success: false, error: error.message };

  await recordAdminActivity(
    {
      actor: actor.trim() || 'Équipe',
      action: 'Modification',
      entity_type: 'Moodboard',
      entity_label: trimmed,
    },
    accessToken
  );

  return { success: true, moodboard: data as MoodboardItem };
}

export async function deleteMoodboard(
  id: number,
  titleLabel: string,
  actor: string,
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
      actor: actor.trim() || 'Équipe',
      action: 'Suppression',
      entity_type: 'Moodboard',
      entity_label: titleLabel,
    },
    accessToken
  );

  return { success: true };
}
