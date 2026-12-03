/**
 * Configuration frontend de la redirection vers le site de billetterie externe.
 * La visibilité réelle est pilotée automatiquement par la présence d'au moins
 * une ligne pour `NEXT_PUBLIC_PORTFOLIO_USER_ID` dans la table `events` sur Supabase.
 */
export const TICKETING_CONFIG = {
  /** Coupe-circuit manuel côté frontend (mettre à `false` pour masquer de force). */
  enabled: true,
  /** URL du site externe dédié à la billetterie. */
  url: 'https://billetterie.zenithproduction.fr',
  /** Nom de la table Supabase vérifiée pour ce `user_id`. */
  tableName: 'events',
} as const;
