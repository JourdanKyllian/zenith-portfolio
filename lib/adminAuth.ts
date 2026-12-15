import { createClient } from '@supabase/supabase-js';
import { supabase } from '@/lib/supabase';

export const ADMIN_SESSION_COOKIE = 'zenith_admin_token';

const SECURITY_LOG_THROTTLE_MS = 60_000;
let lastSecurityLogAt = 0;

async function logRejectedAdminAttempt(reason: string): Promise<void> {
  const now = Date.now();
  if (now - lastSecurityLogAt < SECURITY_LOG_THROTTLE_MS) return;
  lastSecurityLogAt = now;

  console.warn(`[SECURITY] Accès admin refusé : ${reason}`);

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  const userId = process.env.NEXT_PUBLIC_PORTFOLIO_USER_ID;
  if (!url || !serviceKey || !userId) return;

  try {
    const adminDb = createClient(url, serviceKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    await adminDb.from('admin_activity_logs').insert([
      {
        user_id: userId,
        actor: 'Sécurité',
        action: 'Accès refusé',
        entity_type: 'Authentification',
        entity_label: reason.slice(0, 120),
      },
    ]);
  } catch {
    // Silencieux si la table n'est pas joignable
  }
}

/**
 * Vérifie côté serveur qu'un jeton d'accès Supabase correspond bien
 * au propriétaire du portfolio (`NEXT_PUBLIC_PORTFOLIO_USER_ID`),
 * sans cache mémoire afin de garantir une révocation immédiate.
 */
export async function verifyAdminAccessToken(
  accessToken: string | null | undefined
): Promise<boolean> {
  const expectedUserId = process.env.NEXT_PUBLIC_PORTFOLIO_USER_ID;
  if (!supabase || !expectedUserId || !accessToken || !accessToken.trim()) {
    return false;
  }

  const token = accessToken.trim();

  try {
    const { data, error } = await supabase.auth.getUser(token);
    if (error || !data?.user) {
      void logRejectedAdminAttempt('Jeton invalide ou expiré');
      return false;
    }
    const isOwner = data.user.id === expectedUserId;
    if (!isOwner) {
      void logRejectedAdminAttempt(`Tentative inter-tenant (${data.user.email || data.user.id})`);
    }
    return isOwner;
  } catch {
    return false;
  }
}
