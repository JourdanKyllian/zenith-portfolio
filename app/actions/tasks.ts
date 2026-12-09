'use server';

import { createClient } from '@supabase/supabase-js';
import { supabase } from '@/lib/supabase';
import { verifyAdminAccessToken } from '@/lib/adminAuth';
import { recordAdminActivity } from '@/app/actions/auditLog';

export type TaskStatus = 'todo' | 'in_progress' | 'done';
export type TaskAssignee = 'Morgan' | 'Axel' | 'Gabin' | 'Équipe';

export interface TaskHistoryEntry {
  actor: string;
  action: string;
  timestamp: string;
}

export interface AdminTask {
  id: number;
  user_id?: string;
  title: string;
  description_html: string;
  status: TaskStatus;
  assignee: TaskAssignee;
  created_by: string;
  history: TaskHistoryEntry[];
  done_at?: string | null;
  created_at: string;
  updated_at: string;
}

export interface UpsertTaskInput {
  id?: number;
  title: string;
  description_html: string;
  status: TaskStatus;
  assignee: TaskAssignee;
  actor: string;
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

const STATUS_LABELS: Record<TaskStatus, string> = {
  todo: 'À faire',
  in_progress: 'En cours',
  done: 'Fait',
};

const TASK_COLUMNS =
  'id, title, description_html, status, assignee, created_by, history, done_at, created_at, updated_at';

const DONE_RETENTION_MS = 4 * 24 * 60 * 60 * 1000;

export async function purgeExpiredDoneTasks(
  accessToken?: string | null
): Promise<{ deletedCount: number }> {
  const isAdmin = await verifyAdminAccessToken(accessToken);
  const userId = process.env.NEXT_PUBLIC_PORTFOLIO_USER_ID;
  const db = getAdminDb(accessToken);

  if (!isAdmin || !db || !userId) {
    return { deletedCount: 0 };
  }

  const cutoffIso = new Date(Date.now() - DONE_RETENTION_MS).toISOString();
  const { data, error } = await db
    .from('tasks')
    .delete()
    .eq('user_id', userId)
    .eq('status', 'done')
    .not('done_at', 'is', null)
    .lte('done_at', cutoffIso)
    .select('id');

  if (error) {
    return { deletedCount: 0 };
  }

  return { deletedCount: Array.isArray(data) ? data.length : 0 };
}

export async function getAdminTasks(accessToken?: string | null): Promise<{
  tasks: AdminTask[];
  missingTable: boolean;
}> {
  const isAdmin = await verifyAdminAccessToken(accessToken);
  const userId = process.env.NEXT_PUBLIC_PORTFOLIO_USER_ID;
  const db = getAdminDb(accessToken);

  if (!isAdmin || !db || !userId) {
    return { tasks: [], missingTable: false };
  }

  await purgeExpiredDoneTasks(accessToken);

  const { data, error } = await db
    .from('tasks')
    .select(TASK_COLUMNS)
    .eq('user_id', userId)
    .order('updated_at', { ascending: false });

  if (error) {
    const isMissing =
      error.code === '42P01' || error.message.toLowerCase().includes('tasks');
    return { tasks: [], missingTable: isMissing };
  }

  return {
    tasks: (data as AdminTask[] | null) || [],
    missingTable: false,
  };
}

export async function upsertAdminTask(
  input: UpsertTaskInput,
  accessToken?: string | null
): Promise<{ success: boolean; error?: string }> {
  const isAdmin = await verifyAdminAccessToken(accessToken);
  if (!isAdmin) return { success: false, error: 'Accès non autorisé.' };

  const userId = process.env.NEXT_PUBLIC_PORTFOLIO_USER_ID;
  const db = getAdminDb(accessToken);
  if (!db || !userId) return { success: false, error: 'Configuration manquante.' };

  const title = input.title.trim();
  if (!title) return { success: false, error: 'Le titre de la tâche est obligatoire.' };

  const actor = input.actor.trim() || 'Équipe';
  const now = new Date().toISOString();

  if (input.id) {
    const { data: existing } = await db
      .from('tasks')
      .select('history, status, assignee, done_at')
      .eq('id', input.id)
      .eq('user_id', userId)
      .single();

    const prevHistory = (existing?.history as TaskHistoryEntry[] | null) ?? [];
    const details: string[] = [];
    if (existing && existing.status !== input.status) {
      details.push(`déplacée vers « ${STATUS_LABELS[input.status]} »`);
    }
    if (existing && existing.assignee !== input.assignee) {
      details.push(`attribuée à ${input.assignee}`);
    }
    const actionLabel =
      details.length > 0 ? `a modifié (${details.join(', ')})` : 'a mis à jour la tâche';

    const nextHistory: TaskHistoryEntry[] = [
      { actor, action: actionLabel, timestamp: now },
      ...prevHistory,
    ].slice(0, 40);

    const nextDoneAt =
      input.status === 'done'
        ? existing?.status === 'done'
          ? (existing.done_at ?? now)
          : now
        : null;

    const { error } = await db
      .from('tasks')
      .update({
        title,
        description_html: input.description_html,
        status: input.status,
        assignee: input.assignee,
        history: nextHistory,
        done_at: nextDoneAt,
        updated_at: now,
      })
      .eq('id', input.id)
      .eq('user_id', userId);

    if (error) return { success: false, error: error.message };
    await recordAdminActivity(
      {
        actor,
        action: 'Modification',
        entity_type: 'Tâche',
        entity_label: title,
      },
      accessToken
    );
    return { success: true };
  }

  const initialHistory: TaskHistoryEntry[] = [
    {
      actor,
      action: `a créé la tâche dans « ${STATUS_LABELS[input.status]} » (attribuée à ${input.assignee})`,
      timestamp: now,
    },
  ];

  const { error } = await db.from('tasks').insert([
    {
      user_id: userId,
      title,
      description_html: input.description_html,
      status: input.status,
      assignee: input.assignee,
      created_by: actor,
      history: initialHistory,
      done_at: input.status === 'done' ? now : null,
      updated_at: now,
    },
  ]);

  if (error) return { success: false, error: error.message };
  await recordAdminActivity(
    {
      actor,
      action: 'Création',
      entity_type: 'Tâche',
      entity_label: title,
    },
    accessToken
  );
  return { success: true };
}

export async function moveAdminTask(
  taskId: number,
  nextStatus: TaskStatus,
  actor: string,
  accessToken?: string | null
): Promise<{ success: boolean; error?: string }> {
  const isAdmin = await verifyAdminAccessToken(accessToken);
  if (!isAdmin) return { success: false, error: 'Accès non autorisé.' };

  const userId = process.env.NEXT_PUBLIC_PORTFOLIO_USER_ID;
  const db = getAdminDb(accessToken);
  if (!db || !userId) return { success: false, error: 'Configuration manquante.' };

  const { data: existing, error: fetchError } = await db
    .from('tasks')
    .select('status, history')
    .eq('id', taskId)
    .eq('user_id', userId)
    .single();

  if (fetchError || !existing) {
    return { success: false, error: fetchError?.message || 'Tâche introuvable.' };
  }

  if (existing.status === nextStatus) {
    return { success: true };
  }

  const now = new Date().toISOString();
  const prevHistory = (existing.history as TaskHistoryEntry[] | null) ?? [];
  const nextHistory: TaskHistoryEntry[] = [
    {
      actor: actor.trim() || 'Équipe',
      action: `a déplacé de « ${STATUS_LABELS[existing.status as TaskStatus]} » vers « ${STATUS_LABELS[nextStatus]} »`,
      timestamp: now,
    },
    ...prevHistory,
  ].slice(0, 40);

  const { error } = await db
    .from('tasks')
    .update({
      status: nextStatus,
      history: nextHistory,
      done_at: nextStatus === 'done' ? now : null,
      updated_at: now,
    })
    .eq('id', taskId)
    .eq('user_id', userId);

  if (error) return { success: false, error: error.message };
  await recordAdminActivity(
    {
      actor: actor.trim() || 'Équipe',
      action: `Déplacement → ${STATUS_LABELS[nextStatus]}`,
      entity_type: 'Tâche',
      entity_label: `#${taskId}`,
    },
    accessToken
  );
  return { success: true };
}

export async function deleteAdminTask(
  taskId: number,
  accessToken?: string | null
): Promise<{ success: boolean; error?: string }> {
  const isAdmin = await verifyAdminAccessToken(accessToken);
  if (!isAdmin) return { success: false, error: 'Accès non autorisé.' };

  const userId = process.env.NEXT_PUBLIC_PORTFOLIO_USER_ID;
  const db = getAdminDb(accessToken);
  if (!db || !userId) return { success: false, error: 'Configuration manquante.' };

  const { error } = await db
    .from('tasks')
    .delete()
    .eq('id', taskId)
    .eq('user_id', userId);

  if (error) return { success: false, error: error.message };
  return { success: true };
}
