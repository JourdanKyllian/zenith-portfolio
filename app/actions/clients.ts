'use server';

import { createClient } from '@supabase/supabase-js';
import { supabase } from '@/lib/supabase';
import { verifyAdminAccessToken } from '@/lib/adminAuth';
import { recordAdminActivity } from '@/app/actions/auditLog';

export interface ClientProfile {
  id: number;
  user_id?: string;
  name: string;
  company: string | null;
  email: string | null;
  phone: string | null;
  siret: string | null;
  address: string | null;
  tiime_client_ref?: string | null;
  social_links?: Record<string, string> | null;
  photo_url: string | null;
  notes: string | null;
  to_recontact?: boolean;
  created_at: string;
  updated_at: string;
}

export interface UpsertClientInput {
  id?: number;
  name: string;
  company: string;
  email: string;
  phone: string;
  siret: string;
  address: string;
  tiime_client_ref?: string;
  social_links?: Record<string, string>;
  photo_url: string;
  notes: string;
  to_recontact?: boolean;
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

const CLIENT_PUBLIC_COLUMNS =
  'id, name, company, email, phone, siret, address, social_links, photo_url, notes, to_recontact, created_at, updated_at';

export interface GetClientsOptions {
  search?: string;
  offset?: number;
  limit?: number;
}

export async function getAdminClients(
  accessToken?: string | null,
  options: GetClientsOptions = {}
): Promise<{
  clients: ClientProfile[];
  totalCount: number;
  hasMore: boolean;
  missingTable: boolean;
}> {
  const isAdmin = await verifyAdminAccessToken(accessToken);
  const userId = process.env.NEXT_PUBLIC_PORTFOLIO_USER_ID;
  const db = getAdminDb(accessToken);

  if (!isAdmin || !db || !userId) {
    return { clients: [], totalCount: 0, hasMore: false, missingTable: false };
  }

  const offset = Math.max(0, options.offset ?? 0);
  const limit = Math.min(Math.max(options.limit ?? 12, 1), 50);
  const rawSearch = (options.search ?? '').trim().replace(/[,%()]/g, ' ');

  let query = db
    .from('clients')
    .select(CLIENT_PUBLIC_COLUMNS, { count: 'exact' })
    .eq('user_id', userId);

  if (rawSearch) {
    query = query.or(
      `name.ilike.%${rawSearch}%,company.ilike.%${rawSearch}%,email.ilike.%${rawSearch}%,siret.ilike.%${rawSearch}%`
    );
  }

  const { data, count, error } = await query
    .order('name', { ascending: true })
    .range(offset, offset + limit - 1);

  if (error) {
    const isMissing =
      error.code === '42P01' || error.message.toLowerCase().includes('clients');
    return { clients: [], totalCount: 0, hasMore: false, missingTable: isMissing };
  }

  const rows = (data as ClientProfile[] | null) || [];
  const totalCount = count ?? rows.length;

  return {
    clients: rows,
    totalCount,
    hasMore: offset + rows.length < totalCount,
    missingTable: false,
  };
}

export async function upsertAdminClient(
  input: UpsertClientInput,
  accessToken?: string | null
): Promise<{ success: boolean; client?: ClientProfile; error?: string }> {
  const isAdmin = await verifyAdminAccessToken(accessToken);
  if (!isAdmin) return { success: false, error: 'Accès non autorisé.' };

  const userId = process.env.NEXT_PUBLIC_PORTFOLIO_USER_ID;
  const db = getAdminDb(accessToken);
  if (!db || !userId) return { success: false, error: 'Configuration manquante.' };

  const name = input.name.trim();
  if (!name) {
    return { success: false, error: 'Le nom du client est obligatoire.' };
  }

  const cleanedSocials: Record<string, string> = {};
  if (input.social_links) {
    for (const [k, v] of Object.entries(input.social_links)) {
      const trimmed = typeof v === 'string' ? v.trim() : '';
      if (trimmed) cleanedSocials[k] = trimmed;
    }
  }

  const payload = {
    user_id: userId,
    name,
    company: input.company.trim() || null,
    email: input.email.trim() || null,
    phone: input.phone.trim() || null,
    siret: input.siret.trim() || null,
    address: input.address.trim() || null,
    social_links: cleanedSocials,
    photo_url: input.photo_url.trim() || null,
    notes: input.notes.trim() || null,
    to_recontact: Boolean(input.to_recontact),
    updated_at: new Date().toISOString(),
  };

  if (input.id) {
    const { data, error } = await db
      .from('clients')
      .update(payload)
      .eq('id', input.id)
      .eq('user_id', userId)
      .select(CLIENT_PUBLIC_COLUMNS)
      .single();
    if (error) return { success: false, error: error.message };
    await recordAdminActivity(
      {
        actor: input.actor || 'Équipe',
        action: 'Modification',
        entity_type: 'Client',
        entity_label: name,
      },
      accessToken
    );
    return { success: true, client: data as ClientProfile };
  }

  const { data, error } = await db
    .from('clients')
    .insert([payload])
    .select(CLIENT_PUBLIC_COLUMNS)
    .single();
  if (error) return { success: false, error: error.message };
  await recordAdminActivity(
    {
      actor: input.actor || 'Équipe',
      action: 'Création',
      entity_type: 'Client',
      entity_label: name,
    },
    accessToken
  );
  return { success: true, client: data as ClientProfile };
}

export async function deleteAdminClient(
  clientId: number,
  accessToken?: string | null,
  actor = 'Équipe',
  clientName = `#${clientId}`
): Promise<{ success: boolean; error?: string }> {
  const isAdmin = await verifyAdminAccessToken(accessToken);
  if (!isAdmin) return { success: false, error: 'Accès non autorisé.' };

  const userId = process.env.NEXT_PUBLIC_PORTFOLIO_USER_ID;
  const db = getAdminDb(accessToken);
  if (!db || !userId) return { success: false, error: 'Configuration manquante.' };

  const { error } = await db
    .from('clients')
    .delete()
    .eq('id', clientId)
    .eq('user_id', userId);

  if (error) return { success: false, error: error.message };
  await recordAdminActivity(
    {
      actor,
      action: 'Suppression',
      entity_type: 'Client',
      entity_label: clientName,
    },
    accessToken
  );
  return { success: true };
}
