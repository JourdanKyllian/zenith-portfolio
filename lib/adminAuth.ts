import { supabase } from '@/lib/supabase';

const VERIFIED_TOKEN_TTL_MS = 30_000;
const verifiedTokenCache = new Map<string, number>();

/**
 * Vérifie côté serveur qu'un jeton d'accès Supabase correspond bien
 * au propriétaire du portfolio (`NEXT_PUBLIC_PORTFOLIO_USER_ID`),
 * avec un cache mémoire court (30s) pour éviter la latence réseau répétée.
 */
export async function verifyAdminAccessToken(
  accessToken: string | null | undefined
): Promise<boolean> {
  const expectedUserId = process.env.NEXT_PUBLIC_PORTFOLIO_USER_ID;
  if (!supabase || !expectedUserId || !accessToken || !accessToken.trim()) {
    return false;
  }

  const token = accessToken.trim();
  const cachedUntil = verifiedTokenCache.get(token);
  if (cachedUntil && cachedUntil > Date.now()) {
    return true;
  }

  try {
    const { data, error } = await supabase.auth.getUser(token);
    if (error || !data?.user) {
      verifiedTokenCache.delete(token);
      return false;
    }
    const isOwner = data.user.id === expectedUserId;
    if (isOwner) {
      verifiedTokenCache.set(token, Date.now() + VERIFIED_TOKEN_TTL_MS);
    }
    return isOwner;
  } catch {
    return false;
  }
}
