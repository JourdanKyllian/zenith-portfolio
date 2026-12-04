import { supabase } from '@/lib/supabase';
import { TICKETING_CONFIG } from '@/config/ticketing';

/**
 * Vérifie si la table de billetterie contient au moins une entrée pour
 * l'utilisateur du portfolio courant (`NEXT_PUBLIC_PORTFOLIO_USER_ID`).
 * Retourne `false` sans erreur si la table est vide ou n'existe pas encore.
 */
export async function hasActiveTicketing(): Promise<boolean> {
  if (!TICKETING_CONFIG.enabled) return false;

  const userId = process.env.NEXT_PUBLIC_PORTFOLIO_USER_ID;
  if (!supabase || !userId) return false;

  try {
    const { count, error } = await supabase
      .from(TICKETING_CONFIG.tableName)
      .select('id', { count: 'exact', head: true })
      .eq('user_id', userId)
      .eq('is_active', true)
      .limit(1);

    if (error) return false;
    return (count ?? 0) > 0;
  } catch {
    return false;
  }
}
