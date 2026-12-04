import { supabase } from '@/lib/supabase';

/**
 * Vérifie côté serveur qu'un jeton d'accès Supabase correspond bien
 * au propriétaire du portfolio (`NEXT_PUBLIC_PORTFOLIO_USER_ID`).
 */
export async function verifyAdminAccessToken(
  accessToken: string | null | undefined
): Promise<boolean> {
  const expectedUserId = process.env.NEXT_PUBLIC_PORTFOLIO_USER_ID;
  if (!supabase || !expectedUserId || !accessToken || !accessToken.trim()) {
    return false;
  }

  try {
    const { data, error } = await supabase.auth.getUser(accessToken.trim());
    if (error || !data?.user) {
      return false;
    }
    return data.user.id === expectedUserId;
  } catch {
    return false;
  }
}
