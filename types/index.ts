/**
 * Modèles de données stricts pour le typage TypeScript des retours de l'API Supabase.
 */

export interface Categorie {
  id: string;
  created_at: string;
  name: string;
  slug: string;
  color: string | null;
  user_id: string;
  projet: { id: string }[];
}

export interface Projet {
  id: number;
  created_at: string;
  titre: string;
  categorie_id: number | null;
  description: string | null;
  tags?: string | null;
  en_ligne: boolean;
  miniature_url: string | null;
  slug: string;
  link_instagram: string | null;
  link_youtube: string | null;
  link_tiktok: string | null;
  link_twitch: string | null;
  link_facebook: string | null;
  link_x: string | null;
  link_kick: string | null;
  link_soundcloud: string | null;
  user_id: string;
  categorie?: Categorie;
  sousprojet?: SousProjet[];
}

export interface CategorieSummary {
  id: string;
  name: string;
  slug: string;
  color: string | null;
}

export interface SousProjetSummary {
  youtube_url: string | null;
  drive_url: string | null;
  ordre: number;
}

export interface ProjetSummary {
  id: number;
  titre: string;
  slug: string;
  description: string | null;
  tags?: string | null;
  miniature_url: string | null;
  created_at: string;
  categorie?: CategorieSummary | null;
  sousprojet?: SousProjetSummary[];
}

export interface SousProjet {
  id: number;
  created_at: string;
  titre: string | null;
  description: string | null;
  youtube_url: string | null;
  drive_url: string | null;
  projet_id: number;
  ordre: number;
}
