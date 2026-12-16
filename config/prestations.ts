export interface PrestationItem {
  id: string;
  title: string;
  /** Objet exact envoyé dans le formulaire de contact et le sujet de l'e-mail. */
  subject: string;
  group?: string;
  summary: string;
  deliverables: string[];
  formats: string[];
}

export interface PrestationCategory {
  id: string;
  label: string;
  summary: string;
  items: PrestationItem[];
}

function makeItem(
  categoryPrefix: string,
  id: string,
  title: string,
  summary: string,
  deliverables: string[],
  formats: string[],
  group?: string
): PrestationItem {
  return {
    id,
    title,
    subject: `${categoryPrefix} — ${title}`,
    group,
    summary,
    deliverables,
    formats,
  };
}

export const PRESTATION_CATEGORIES: PrestationCategory[] = [
  {
    id: 'graphisme',
    label: 'Graphisme et identité visuelle',
    summary:
      'Création de votre identité de marque, supports de communication imprimés ou digitaux et animations graphiques sur-mesure.',
    items: [
      makeItem(
        'Graphisme',
        'logo',
        'Création et refonte de logo',
        'Conception d’un logotype distinctif ou modernisation de votre logo existant pour refléter votre positionnement.',
        ['Propositions créatives & déclinaisons', 'Versions couleur, monochrome et icône', 'Fichiers vectoriels & web haute définition'],
        ['SVG / Vectoriel', 'PNG Transparent', 'PDF Print']
      ),
      makeItem(
        'Graphisme',
        'charte-graphique',
        'Charte graphique',
        'Document de référence complet définissant vos couleurs, typographies, règles d’usage et univers visuel.',
        ['Palette colorimétrique & typographies', 'Règles d’utilisation du logo et gabarits', 'Guide PDF prêt à partager à vos partenaires'],
        ['Guide PDF', 'Kit Assets', 'Templates']
      ),
      makeItem(
        'Graphisme',
        'direction-artistique',
        'Direction artistique',
        'Définition de la ligne esthétique globale de vos campagnes, shootings, vidéos et supports de marque.',
        ['Moodboard & concepts visuels', 'Cohérence esthétique multi-supports', 'Suivi créatif de la production'],
        ['Moodboard', 'Dossier DA', 'Suivi Prod']
      ),
      makeItem(
        'Graphisme',
        'branding-rebranding',
        'Branding et rebranding',
        'Construction complète ou repositionnement global de votre image de marque pour gagner en impact et en crédibilité.',
        ['Audit visuel & positionnement', 'Nouvelle identité et déclinaisons', 'Kit de lancement réseaux & print'],
        ['Identité complète', 'Social Kit', 'Print']
      ),
      makeItem(
        'Graphisme',
        'mascotte',
        'Création de mascotte',
        'Création d’un personnage ou emblème original sur-mesure pour incarner votre marque ou votre communauté.',
        ['Recherches de style et poses clés', 'Déclinaisons d’expressions et tenues', 'Fichiers vectoriels haute résolution'],
        ['Vectoriel', 'Stickers', 'Réseaux']
      ),
      makeItem(
        'Graphisme',
        'illustration',
        'Illustration',
        'Illustrations personnalisées pour vos campagnes, éditions, réseaux sociaux ou supports événementiels.',
        ['Esquisses & validation du style', 'Mise en couleur haute définition', 'Exports adaptés web et impression'],
        ['PNG / TIFF', 'Vectoriel', 'Print 300 DPI']
      ),
      makeItem(
        'Graphisme',
        'affiches',
        'Création d’affiches',
        'Affiches percutantes pour concerts, tournois, spectacles, lancements ou campagnes locales.',
        ['Composition typographique & retouche', 'Déclinaisons formats print et stories', 'Fichier prêt pour l’imprimeur'],
        ['A3 / A2 / A1', '4x3', 'Format Story']
      ),
      makeItem(
        'Graphisme',
        'flyers-depliants',
        'Flyers et dépliants',
        'Conception claire et attractive de flyers et dépliants multi-volets pour présenter vos offres.',
        ['Mise en page hiérarchisée recto-verso', 'Intégration QR codes et visuels', 'Exports avec fonds perdus 300 DPI'],
        ['A5 / A6', '2 ou 3 volets', 'PDF Print']
      ),
      makeItem(
        'Graphisme',
        'cartes-visite',
        'Cartes de visite',
        'Cartes de visite professionnelles au design mémorable et finitions soignées.',
        ['Recto-verso personnalisé à votre charte', 'Préparation vernis sélectif / dorure si besoin', 'Fichiers prêts à imprimer'],
        ['85×55 mm', 'PDF CMJN', 'Finition Pro']
      ),
      makeItem(
        'Graphisme',
        'brochures-catalogues',
        'Brochures et catalogues',
        'Mise en page structurée de vos brochures commerciales et catalogues produits.',
        ['Chemin de fer & gabarits de pages', 'Intégration textes, photos et tableaux', 'Versions impression et PDF interactif'],
        ['A4 / Carré', 'PDF Interactif', 'Print CMJN']
      ),
      makeItem(
        'Graphisme',
        'magazines',
        'Magazines',
        'Création éditoriale complète de magazines, revues ou journaux d’entreprise.',
        ['Maquette éditoriale & grille typographique', 'Mise en page des articles et visuels', 'Préparation prépresse complète'],
        ['Print A4', 'PDF Feuilletable', 'Prépresse']
      ),
      makeItem(
        'Graphisme',
        'packaging-etiquettes',
        'Packaging et étiquettes',
        'Design d’emballages, coffrets et étiquettes produits pensés pour se démarquer en rayon.',
        ['Adaptation au gabarit de découpe', 'Hiérarchie mentions légales & branding', 'Rendu maquette et fichier imprimeur'],
        ['Gabarit Découpe', 'CMJN + Pantone', 'Mockup 3D']
      ),
      makeItem(
        'Graphisme',
        'visuels-reseaux',
        'Visuels pour les réseaux sociaux',
        'Posts, carrousels, couvertures et templates graphiques optimisés pour Instagram, LinkedIn, TikTok ou YouTube.',
        ['Série de visuels ou templates réutilisables', 'Formats adaptés à chaque plateforme', 'Respect strict de votre charte'],
        ['1080×1350', '1080×1920', '16:9 / Carré']
      ),
      makeItem(
        'Graphisme',
        'bannieres-pub',
        'Bannières publicitaires',
        'Bannières web et social ads conçues pour capter l’attention et convertir.',
        ['Déclinaisons multi-tailles web & ads', 'Accroche visuelle et call-to-action', 'Fichiers légers optimisés'],
        ['Display Web', 'Meta / Google Ads', 'YouTube / Twitch']
      ),
      makeItem(
        'Graphisme',
        'motion-design-2d-3d',
        'Motion design 2D et 3D',
        'Animations graphiques 2D/3D, titrages dynamiques, habillages vidéo et visuels animés.',
        ['Storyboard & direction visuelle', 'Animation 2D/3D fluide et sound design', 'Exports haute définition et alpha'],
        ['MP4 / ProRes', '16:9 & 9:16', 'Fond transparent']
      ),
    ],
  },
  {
    id: 'audiovisuel',
    label: 'Production audiovisuelle',
    summary:
      'Captation terrain ou studio, prise de vue aérienne, montage, étalonnage et diffusion en direct.',
    items: [
      makeItem(
        'Audiovisuel',
        'film-entreprise',
        'Film d’entreprise',
        'Présentation immersive de votre société, de vos équipes et de votre savoir-faire.',
        ['Repérage & préparation du tournage', 'Captation 4K stabilisée et prise de son pro', 'Montage, étalonnage et musique libre de droits'],
        ['4K UHD', '16:9 Web', 'Déclinaisons courtes']
      ),
      makeItem(
        'Audiovisuel',
        'film-institutionnel',
        'Film institutionnel',
        'Film de référence valorisant les valeurs, l’impact et les projets d’une organisation ou collectivité.',
        ['Écriture éditoriale & interviews dirigées', 'Captation multi-angles & drone', 'Master haute qualité pour diffusion publique'],
        ['4K Master', 'Sous-titres FR/EN', 'Web & Événements']
      ),
      makeItem(
        'Audiovisuel',
        'spot-publicitaire',
        'Spot publicitaire',
        'Format court et percutant pensé pour la publicité TV locale, cinéma, YouTube ou réseaux sociaux.',
        ['Concept créatif & découpage rythmé', 'Éclairage soigné & sound design impactant', 'Formats 15 s, 30 s ou 60 s'],
        ['15 s / 30 s', '16:9 & 9:16', 'Master Ads']
      ),
      makeItem(
        'Audiovisuel',
        'video-promotionnelle',
        'Vidéo promotionnelle',
        'Mise en avant dynamique d’une offre, d’un lieu, d’un service ou d’un lancement commercial.',
        ['Captation dynamique sur site', 'Montage rythmé & titrages animés', 'Exports prêts pour vos campagnes'],
        ['16:9', '9:16 Reels', 'Web']
      ),
      makeItem(
        'Audiovisuel',
        'video-produit',
        'Vidéo de présentation de produit',
        'Plans macros, éclairage studio et démonstration claire pour sublimer votre produit.',
        ['Mise en scène studio ou contexte d’usage', 'Plans détaillés haute netteté', 'Montage orienté conversion'],
        ['E-commerce', '16:9 & 1:1', '9:16 Social']
      ),
      makeItem(
        'Audiovisuel',
        'documentaire',
        'Documentaire',
        'Récit authentique et immersif sur un parcours, un métier, un événement ou un projet au long cours.',
        ['Immersion terrain & entretiens approfondis', 'Narration structurée et ambiance sonore', 'Étalonnage cinéma'],
        ['4K Cinéma', 'Format long', 'Festival / Web']
      ),
      makeItem(
        'Audiovisuel',
        'interview',
        'Interview',
        'Captation d’entretiens face caméra ou journalistiques avec son cristallin et lumière maîtrisée.',
        ['Setup multi-caméras & micros HF/perche', 'Habillage nom/fonction animé', 'Version complète + extraits courts'],
        ['16:9', 'Extraits 9:16', 'Sous-titrage']
      ),
      makeItem(
        'Audiovisuel',
        'temoignage-client',
        'Témoignage client',
        'Retours d’expérience authentiques de vos clients pour rassurer et convaincre vos futurs prospects.',
        ['Mise en confiance et questions guidées', 'Plans d’illustration de votre activité', 'Format court prêt pour site & LinkedIn'],
        ['1–2 min', '16:9 & 9:16', 'Sous-titres']
      ),
      makeItem(
        'Audiovisuel',
        'aftermovie',
        'Aftermovie',
        'Captation de l’énergie et des temps forts de vos soirées, tournois, salons ou festivals.',
        ['Captation terrain fluide et réactive', 'Montage rythmé calé sur la musique', 'Livraison rapide après l’événement'],
        ['Aftermovie 16:9', 'Reels / TikTok', 'Stories']
      ),
      makeItem(
        'Audiovisuel',
        'captation-spectacle',
        'Captation de spectacle et de concert',
        'Enregistrement multi-caméras et prise de son directe pour concerts, stand-up et scènes vivantes.',
        ['Synchronisation multi-caméras', 'Captation audio console + ambiance salle', 'Montage intégral & extraits promotionnels'],
        ['Full HD / 4K', 'Master Scène', 'Extraits Shorts']
      ),
      makeItem(
        'Audiovisuel',
        'video-recrutement',
        'Vidéo de recrutement',
        'Valorisation de votre marque employeur et du quotidien de vos équipes pour attirer les bons talents.',
        ['Interviews collaborateurs & plans métier', 'Ton humain et dynamique', 'Formats adaptés LinkedIn & site carrière'],
        ['16:9', '9:16 / 4:5', 'Sous-titres']
      ),
      makeItem(
        'Audiovisuel',
        'teaser',
        'Teaser',
        'Format court à fort suspens pour annoncer un événement, une sortie ou un nouveau projet.',
        ['Rythme rapide & sound design percutant', 'Titrages d’annonce et dates clés', 'Optimisé pour partage immédiat'],
        ['15–45 s', '9:16 & 16:9', 'Stories']
      ),
      makeItem(
        'Audiovisuel',
        'reels-tiktok-shorts',
        'Reels, TikTok et Shorts',
        'Formats verticaux pensés dès le tournage ou le montage pour maximiser la rétention sur mobile.',
        ['Accroche forte dès les 3 premières secondes', 'Sous-titres dynamiques & sound design', 'Export 9:16 haute netteté'],
        ['9:16 Vertical', '60 fps / 30 fps', 'Pack mensuel']
      ),
      makeItem(
        'Audiovisuel',
        'drone',
        'Prises de vues par drone',
        'Plans aériens fluides et spectaculaires pour sublimer vos lieux, chantiers, événements ou domaines.',
        ['Préparation de vol & sécurité', 'Captation 4K stabilisée', 'Dérushage ou intégration au montage'],
        ['4K Aérien', '16:9 & 9:16', 'Rushes ou Monté']
      ),
      makeItem(
        'Audiovisuel',
        'montage-video',
        'Montage vidéo',
        'Montage professionnel à partir de vos propres rushs pour YouTube, réseaux sociaux ou usage interne.',
        ['Dérushage & structuration narrative', 'Rythme, transitions, titrages et audio', 'Export optimisé pour chaque plateforme'],
        ['16:9 YouTube', '9:16 Vertical', 'Master H.264/ProRes']
      ),
      makeItem(
        'Audiovisuel',
        'etalonnage',
        'Étalonnage',
        'Harmonisation colorimétrique et création d’une esthétique cinéma sur DaVinci Resolve.',
        ['Correction exposition & balance des blancs', 'Harmonisation multi-caméras', 'Look créatif sur-mesure'],
        ['Rec.709', 'LOG / RAW', 'Master Couleur']
      ),
      makeItem(
        'Audiovisuel',
        'animation-logo',
        'Animation de logo',
        'Intro et outro vidéo animées de votre logo pour signer professionnellement tous vos contenus.',
        ['Animation 2D/3D adaptée à votre identité', 'Habillage sonore (whoosh / impact)', 'Version fond noir + fond transparent'],
        ['4K MP4', 'Alpha ProRes/WebM', 'Boucle']
      ),
      makeItem(
        'Audiovisuel',
        'diffusion-direct',
        'Diffusion en direct',
        'Réalisation et streaming live multi-caméras pour conférences, événements sportifs, concerts ou plateaux.',
        ['Régie live multi-caméras & incrustations', 'Gestion audio & stabilité du flux', 'Enregistrement du replay en parallèle'],
        ['YouTube / Twitch', 'LinkedIn Live', 'Replay HD']
      ),
    ],
  },
  {
    id: 'photographie',
    label: 'Photographie',
    summary:
      'Reportages, portraits, événements, packshots produits, prise de vue aérienne et retouche avancée.',
    items: [
      makeItem(
        'Photographie',
        'portrait-pro',
        'Portrait professionnel',
        'Portraits soignés en studio ou en situation pour dirigeants, artistes, créateurs et équipes.',
        ['Direction de pose & éclairage studio/naturel', 'Sélection & retouche peau/lumière naturelle', 'Livraison galerie haute définition + web'],
        ['HD Print', 'Format LinkedIn', 'Galerie privée']
      ),
      makeItem(
        'Photographie',
        'trombinoscope',
        'Trombinoscope',
        'Série homogène de portraits pour l’ensemble de vos collaborateurs sur site.',
        ['Installation d’un mini-studio mobile dans vos locaux', 'Cohérence de cadrage et d’éclairage', 'Livraison nommée et recadrée par personne'],
        ['Lot nommé', 'Carré & Portrait', 'Web & Intranet']
      ),
      makeItem(
        'Photographie',
        'reportage-entreprise',
        'Reportage d’entreprise',
        'Immersion photographique dans vos locaux pour constituer une banque d’images authentique et professionnelle.',
        ['Photos d’équipes au travail, locaux et gestes métier', 'Tri, colorimétrie homogène et retouche', 'Galerie exploitable site, presse et réseaux'],
        ['Banque HD', 'Format Web', 'Droits pro']
      ),
      makeItem(
        'Photographie',
        'photo-evenementielle',
        'Photographie événementielle',
        'Couverture complète de vos soirées, tournois sportifs, concerts, inaugurations et séminaires.',
        ['Captation discrète des moments forts et ambiances', 'Traitement rapide des meilleurs clichés', 'Galerie en ligne partageable'],
        ['Galerie HD', 'Sélection presse', 'Format Social']
      ),
      makeItem(
        'Photographie',
        'photo-immobiliere',
        'Photographie immobilière et architecturale',
        'Mise en valeur des volumes, perspectives et lumières pour agences, architectes, hôtels et particuliers.',
        ['Objectif grand-angle & redressement des verticales', 'Gestion équilibrée des lumières intérieures/extérieures', 'Livraison rapide prête pour annonces'],
        ['HD Web & Print', 'HDR Naturel', 'Galerie']
      ),
      makeItem(
        'Photographie',
        'photo-culinaire',
        'Photographie culinaire',
        'Photos appétissantes et texturées pour restaurants, cartes, chefs, traiteurs et marques alimentaires.',
        ['Mise en scène & lumière directionnelle', 'Retouche colorimétrique fidèle des plats', 'Formats adaptés menus, UberEats & Instagram'],
        ['Menus & Print', 'Réseaux 4:5', 'Site Web']
      ),
      makeItem(
        'Photographie',
        'packshot',
        'Photographie de produits et packshot',
        'Prises de vue nettes sur fond uni ou mises en scène pour e-commerce, catalogues et campagnes.',
        ['Éclairage studio maîtrisé sans reflets parasites', 'Détourage propre ou ambiance décor', 'Exports optimisés fiches produits'],
        ['Fond blanc / noir', 'Mise en scène', 'Web & Print']
      ),
      makeItem(
        'Photographie',
        'photo-publicitaire',
        'Photographie publicitaire',
        'Visuels créatifs à forte valeur ajoutée pensés pour l’affichage, les campagnes sociales et les lancements.',
        ['Conception de la scène et direction artistique', 'Retouche avancée & compositing si besoin', 'Fichiers haute définition grand format'],
        ['Grand format', 'Campagne Ads', 'TIFF / PNG / JPG']
      ),
      makeItem(
        'Photographie',
        'photo-chantier',
        'Photographie de chantier',
        'Suivi visuel de l’avancement de vos chantiers et mise en valeur des réalisations BTP / architecture.',
        ['Passages ponctuels ou suivi régulier', 'Vues d’ensemble et détails techniques', 'Archives datées prêtes pour rapports & com'],
        ['HD Archivage', 'Avant / Après', 'Rapport & Web']
      ),
      makeItem(
        'Photographie',
        'photo-aerienne',
        'Photographie aérienne',
        'Clichés vus du ciel par drone pour domaines, sites industriels, événements ou immobilier.',
        ['Prises de vue haute résolution', 'Angles zénithaux et panoramiques', 'Retouche colorimétrique complète'],
        ['RAW / HD', 'Grand format', 'Web & Print']
      ),
      makeItem(
        'Photographie',
        'retouche-photo',
        'Retouche photographique',
        'Optimisation colorimétrique, nettoyage d’éléments gênants, peau, lumière et restauration de vos clichés.',
        ['Correction exposition, contraste et couleurs', 'Nettoyage précis et naturel', 'Export haute qualité'],
        ['JPG / PNG / TIFF', 'Print 300 DPI', 'Web']
      ),
      makeItem(
        'Photographie',
        'photomontages-miniatures',
        'Photomontages / miniatures / vignettes',
        'Création de miniatures YouTube cliquables et photomontages créatifs à fort impact visuel.',
        ['Détourage, incrustation et jeu de lumière', 'Typographie lisible même sur mobile', 'Livraison prête à publier'],
        ['1280×720 YouTube', 'Twitch / Social', 'Source PSD']
      ),
    ],
  },
  {
    id: 'reseaux-sociaux',
    label: 'Réseaux sociaux',
    summary:
      'Déploiement, gestion éditoriale, création de contenus, publicité et accompagnement sur vos plateformes.',
    items: [
      makeItem(
        'Réseaux sociaux',
        'creation-comptes',
        'Création et configuration de comptes',
        'Mise en place propre et optimisée de vos profils professionnels (bio, visuels, liens, sécurité).',
        ['Paramétrage complet des comptes pro', 'Rédaction bio & intégration charte', 'Connexion outils Meta / Analytics'],
        ['Instagram / TikTok', 'LinkedIn / Facebook', 'YouTube']
      ),
      makeItem(
        'Réseaux sociaux',
        'community-management',
        'Community management',
        'Animation quotidienne et proximité avec votre communauté pour fidéliser et engager votre audience.',
        ['Animation régulière des publications', 'Modération et échanges avec la communauté', 'Suivi de l’engagement'],
        ['Mensuel', 'Multi-plateformes', 'Suivi']
      ),
      makeItem(
        'Réseaux sociaux',
        'social-media-management',
        'Social media management',
        'Pilotage complet de votre présence sociale aligné sur vos objectifs commerciaux et d’image.',
        ['Planification, production et publication', 'Veille tendances & optimisation des formats', 'Suivi des performances mensuelles'],
        ['Gestion complète', 'Reporting', 'Multi-réseaux']
      ),
      makeItem(
        'Réseaux sociaux',
        'strategie-editoriale',
        'Stratégie éditoriale',
        'Définition des piliers de contenu, du ton et des formats les plus pertinents pour votre cible.',
        ['Analyse de cible et concurrence', 'Piliers éditoriaux & angles de prise de parole', 'Feuille de route actionnable'],
        ['Document Stratégie', 'Piliers & Ton', 'Plan d’action']
      ),
      makeItem(
        'Réseaux sociaux',
        'creation-contenus',
        'Création de contenus',
        'Production régulière de photos, vidéos courtes, carrousels et stories prêts à publier.',
        ['Tournage / shooting dédié ou montage', 'Visuels & vidéos adaptés aux algorithmes', 'Livrables classés par date de publication'],
        ['Reels / TikTok', 'Carrousels', 'Stories']
      ),
      makeItem(
        'Réseaux sociaux',
        'calendrier-editorial',
        'Calendrier éditorial',
        'Organisation claire et anticipée de toutes vos publications semaine après semaine.',
        ['Planning mensuel structuré par thématique', 'Jours et créneaux optimaux', 'Validation simplifiée avant mise en ligne'],
        ['Planning mensuel', 'Validation fluide', 'Multi-comptes']
      ),
      makeItem(
        'Réseaux sociaux',
        'redaction-publications',
        'Rédaction des publications',
        'Copywriting adapté à chaque réseau : accroches, storytelling, appels à l’action et hashtags ciblés.',
        ['Textes optimisés pour la lecture mobile', 'Accroches et CTA orientés interaction', 'Jeux de hashtags pertinents'],
        ['Copywriting', 'FR / EN', 'Prêt à poster']
      ),
      makeItem(
        'Réseaux sociaux',
        'programmation-publication',
        'Programmation et publication',
        'Mise en ligne régulière et automatisée de vos contenus aux meilleurs créneaux horaires.',
        ['Planification sur vos comptes officiels', 'Vérification des aperçus et tags', 'Régularité garantie sans contrainte'],
        ['Meta / TikTok', 'LinkedIn / YouTube', 'Suivi']
      ),
      makeItem(
        'Réseaux sociaux',
        'gestion-commentaires-messages',
        'Gestion des commentaires et messages',
        'Réactivité professionnelle sur vos DM et commentaires pour ne manquer aucune opportunité client.',
        ['Réponses rapides dans le ton de la marque', 'Filtrage des spams et modération', 'Remontée des leads qualifiés'],
        ['DM & Commentaires', 'Modération', 'Suivi leads']
      ),
      makeItem(
        'Réseaux sociaux',
        'jeux-concours',
        'Organisation de jeux-concours',
        'Conception et animation de jeux-concours conformes pour booster votre visibilité et vos abonnés.',
        ['Visuel dédié & mécanique claire', 'Rédaction des conditions de participation', 'Tirage au sort & annonce du gagnant'],
        ['Visuel + Post', 'Stories relais', 'Suivi']
      ),
      makeItem(
        'Réseaux sociaux',
        'campagnes-pub',
        'Gestion des campagnes publicitaires',
        'Création, ciblage et suivi de campagnes sponsorisées (Meta Ads, TikTok Ads) pour générer du trafic ou des leads.',
        ['Paramétrage ciblage & budgets', 'Créas publicitaires photo/vidéo', 'Optimisation continue du coût par résultat'],
        ['Meta Ads', 'TikTok Ads', 'Bilan perf']
      ),
      makeItem(
        'Réseaux sociaux',
        'collaboration-influenceurs',
        'Collaboration avec des influenceurs',
        'Identification de créateurs pertinents et coordination des opérations d’influence locale ou nationale.',
        ['Sélection de profils alignés avec votre image', 'Brief créatif et suivi des livrables', 'Mesure des retombées'],
        ['Casting créateurs', 'Brief & Suivi', 'Bilan']
      ),
      makeItem(
        'Réseaux sociaux',
        'analyse-statistiques',
        'Analyse des statistiques',
        'Lecture claire de vos performances (portée, rétention, clics, conversions) pour ajuster votre stratégie.',
        ['Audit des indicateurs clés (KPIs)', 'Identification des formats qui performent', 'Recommandations concrètes'],
        ['Audit KPIs', 'Insights', 'Actions']
      ),
      makeItem(
        'Réseaux sociaux',
        'reporting-mensuel',
        'Reporting mensuel',
        'Compte-rendu synthétique et visuel chaque mois pour suivre l’évolution de votre visibilité.',
        ['Tableau de bord clair des résultats', 'Comparatif mois par mois', 'Plan d’ajustement pour le mois suivant'],
        ['Rapport PDF', 'Point mensuel', 'KPIs clairs']
      ),
      makeItem(
        'Réseaux sociaux',
        'formation-reseaux',
        'Formation aux réseaux sociaux',
        'Accompagnement pratique pour rendre vos équipes autonomes dans la création et la publication.',
        ['Atelier sur-mesure adapté à votre niveau', 'Bonnes pratiques tournage smartphone & montage', 'Support récapitulatif remis après la session'],
        ['Présentiel / Visio', 'Atelier pratique', 'Support PDF']
      ),
    ],
  },
  {
    id: 'impression',
    label: 'Impression',
    summary:
      'Supports publicitaires, papeterie commerciale, tirages photo, textiles, goodies personnalisés et préparation prépresse.',
    items: [
      makeItem(
        'Impression',
        'supports-publicitaires',
        'Impression de supports publicitaires',
        'Production complète de vos supports de communication physique pour salons, boutiques et événements.',
        ['Impression haute qualité multi-formats', 'Choix de grammages et finitions', 'Livraison prête à déployer'],
        ['Petit & Grand format', 'CMJN', 'Finitions Pro'],
        'Supports publicitaires & papier'
      ),
      makeItem(
        'Impression',
        'rollup-kakemonos',
        'Roll-up et kakémonos',
        'Structures autoportantes et bâches verticales idéales pour salons, conférences et points de vente.',
        ['Impression haute définition anti-reflet', 'Structure aluminium légère + housse de transport', 'Montage en quelques secondes'],
        ['85×200 cm', '100×200 cm', 'Housse incluse'],
        'Supports publicitaires & papier'
      ),
      makeItem(
        'Impression',
        'textiles-personnalises',
        'Textiles personnalisés',
        'Marquage durable de vos vêtements d’équipe, événementiels ou merchandising.',
        ['Flocage, sérigraphie ou broderie selon besoin', 'Positionnement cœur, dos ou manche', 'Petites et grandes séries'],
        ['Broderie / Flocage', 'Sérigraphie', 'Multi-tailles'],
        'Supports publicitaires & papier'
      ),
      makeItem(
        'Impression',
        'objets-publicitaires',
        'Objets publicitaires',
        'Sélection d’objets personnalisés à votre logo pour vos clients, partenaires et événements.',
        ['Personnalisation fidèle à votre charte', 'Conseil sur les articles les plus utiles', 'Gestion des quantités'],
        ['Logo personnalisé', 'Cadeaux clients', 'Séries pros'],
        'Supports publicitaires & papier'
      ),
      makeItem(
        'Impression',
        'stickers-autocollants',
        'Stickers et autocollants',
        'Stickers découpés à la forme, en planche ou à l’unité pour packaging, véhicules ou goodies.',
        ['Découpe droite ou à la forme (die-cut)', 'Finition mate, brillante ou résistante extérieur', 'Impression haute précision'],
        ['Die-cut', 'Vinyle résistant', 'Mat / Brillant'],
        'Supports publicitaires & papier'
      ),
      makeItem(
        'Impression',
        'imp-flyers',
        'Flyers',
        'Impression rapide de flyers sur papier couché mat ou brillant pour vos distributions locales.',
        ['Recto ou recto-verso haute netteté', 'Grammages adaptés (135g à 350g)', 'Contrôle fichier avant tirage'],
        ['A5 / A6 / DL', '135g–350g', 'Mat / Brillant'],
        'Supports publicitaires & papier'
      ),
      makeItem(
        'Impression',
        'imp-cartes-visite',
        'Cartes de visite',
        'Tirage qualitatif de vos cartes de visite avec pelliculage mat, soft-touch ou vernis sélectif.',
        ['Papier épais 350g à 450g', 'Options coins arrondis ou vernis 3D', 'Rendu net et durable'],
        ['85×55 mm', 'Soft-Touch', 'Vernis sélectif'],
        'Supports publicitaires & papier'
      ),
      makeItem(
        'Impression',
        'imp-affiches-pub',
        'Affiches publicitaires',
        'Impression grand format haute résolution pour vitrines, événements, concerts et affichage urbain.',
        ['Couleurs éclatantes et noirs profonds', 'Formats standards ou sur-mesure', 'Papier affiche ou dos bleu'],
        ['A3 / A2 / A1 / A0', 'Abribus', 'Dos bleu'],
        'Supports publicitaires & papier'
      ),
      makeItem(
        'Impression',
        'imp-depliants',
        'Dépliants',
        'Impression et pliage professionnel de vos dépliants 2 ou 3 volets.',
        ['Pli simple, roulé ou accordéon', 'Rainage propre sans craquelure', 'Papier qualitatif'],
        ['A4 ouvert → A5', '3 volets DL', 'Rainage pro'],
        'Supports publicitaires & papier'
      ),
      makeItem(
        'Impression',
        'imp-brochures',
        'Brochures',
        'Brochures piquées 2 points métal ou dos carré collé pour présenter votre entreprise.',
        ['Reliure agrafée ou dos carré', 'Couverture épaisse pelliculée', 'Finition soignée'],
        ['8 à 64 pages', 'Dos carré / Agrafé', 'A4 / A5'],
        'Supports publicitaires & papier'
      ),
      makeItem(
        'Impression',
        'imp-catalogues',
        'Catalogues',
        'Impression de catalogues produits fidèles en colorimétrie et agréables à feuilleter.',
        ['Reliure robuste pour consultation fréquente', 'Rendu photo calibré', 'Tirages adaptés à vos besoins'],
        ['Dos carré collé', 'Couverture rigide/souple', 'Colorimétrie fidèle'],
        'Supports publicitaires & papier'
      ),
      makeItem(
        'Impression',
        'plaquettes-commerciales',
        'Plaquettes commerciales',
        'Plaquettes de présentation haut de gamme pour vos rendez-vous clients et appels d’offres.',
        ['Papier épais avec rainage pro', 'Option rabat porte-documents / encoche carte', 'Pelliculage mat ou soft-touch'],
        ['A4 fermé', 'Rabat carte', 'Pelliculage'],
        'Supports publicitaires & papier'
      ),
      makeItem(
        'Impression',
        'menus-cartes-restaurant',
        'Menus et cartes de restaurant',
        'Cartes et menus résistants aux manipulations quotidiennes pour restaurants, bars et brasseries.',
        ['Pelliculage lavable / anti-rayures', 'Formats pliés, chevalet ou set de table', 'Impression nette des tarifs et visuels'],
        ['Pelliculage lavable', 'Multi-volets', 'Sets de table'],
        'Supports publicitaires & papier'
      ),
      makeItem(
        'Impression',
        'cartes-fidelite',
        'Cartes de fidélité',
        'Cartes à tamponner ou perforer sur papier non pelliculé au verso pour écrire facilement.',
        ['Recto brillant/mat, verso inscriptible', 'Format portefeuille standard', 'Quantités flexibles'],
        ['85×55 mm', 'Papier inscriptible', 'Recto-verso'],
        'Supports publicitaires & papier'
      ),
      makeItem(
        'Impression',
        'imp-cartes-cadeaux',
        'Cartes cadeaux',
        'Cartes cadeaux physiques numérotées (#0001…) ou avec pochettes assorties pour vos clients.',
        ['Papier épais ou PVC type carte bancaire', 'Numérotation séquentielle possible', 'Option pochette cadeau'],
        ['Numérotées', 'Papier 400g / PVC', 'Pochette'],
        'Supports publicitaires & papier'
      ),
      makeItem(
        'Impression',
        'invitations-faire-part',
        'Invitations et faire-part',
        'Cartons d’invitation personnalisés pour inauguraux, soirées privées, galas ou événements personnels.',
        ['Papiers texturés ou de création', 'Finitions soignées', 'Enveloppes assorties sur demande'],
        ['Papiers texturés', 'A6 / Carré', 'Dorure possible'],
        'Supports publicitaires & papier'
      ),
      makeItem(
        'Impression',
        'enveloppes-personnalisees',
        'Enveloppes personnalisées',
        'Enveloppes imprimées à votre logo et coordonnées pour un envoi professionnel dès le premier regard.',
        ['Formats DL, C5 ou C4', 'Avec ou sans fenêtre', 'Bande autocollante'],
        ['DL / C5 / C4', 'Logo couleur', 'Autocollante'],
        'Supports publicitaires & papier'
      ),
      makeItem(
        'Impression',
        'calendriers-personnalises',
        'Calendriers personnalisés',
        'Calendriers muraux, chevalets de bureau ou sous-main personnalisés avec vos visuels.',
        ['Reliure spirale ou contrecollé', 'Personnalisation mensuelle ou annuelle', 'Idéal cadeaux de fin d’année'],
        ['Chevalet / Mural', 'Sous-main', 'Spirale'],
        'Supports publicitaires & papier'
      ),
      makeItem(
        'Impression',
        'tirages-photographiques',
        'Tirages photographiques',
        'Tirages photo professionnels sur papier argentique ou Fine Art pour un rendu fidèle.',
        ['Papier mat, perlé ou brillant', 'Respect des profils colorimétriques', 'Formats standards et panoramiques'],
        ['10×15 à 30×45', 'Fine Art', 'Mat / Perlé'],
        'Impression photographique & textiles'
      ),
      makeItem(
        'Impression',
        'agrandissements-photo',
        'Agrandissements photo',
        'Grands tirages haute définition pour expositions, bureaux, halls d’accueil ou décoration.',
        ['Haute netteté même à grande échelle', 'Option contrecollage Dibond ou encadrement', 'Contrôle qualité avant tirage'],
        ['50×70 / 70×100', 'Dibond / Cadre', 'Fine Art'],
        'Impression photographique & textiles'
      ),
      makeItem(
        'Impression',
        'posters',
        'Posters',
        'Posters grand format prêts à afficher pour événements, boutiques ou merchandising.',
        ['Papier photo ou couché épais', 'Rendu contrasté et durable', 'Conditionnement soigné en tube'],
        ['A2 / A1 / B1', 'Papier épais', 'Livré en tube'],
        'Impression photographique & textiles'
      ),
      makeItem(
        'Impression',
        'tshirts-polos',
        'T-shirts et polos personnalisés',
        'T-shirts et polos de qualité personnalisés pour vos équipes, événements ou boutiques.',
        ['Coton épais confortable', 'Impression DTF, sérigraphie ou broderie', 'Tailles XS à 3XL'],
        ['Coton 180–220g', 'DTF / Broderie', 'XS à 3XL'],
        'Impression photographique & textiles'
      ),
      makeItem(
        'Impression',
        'sweats-vestes',
        'Sweats et vestes personnalisés',
        'Sweats à capuche, cols ronds et vestes personnalisés pour renforcer la cohésion d’équipe.',
        ['Molleton épais et durable', 'Broderie cœur/dos ou marquage haute tenue', 'Coupes homme, femme, unisexe'],
        ['Hoodie / Crewneck', 'Broderie / Print', 'Softshell'],
        'Impression photographique & textiles'
      ),
      makeItem(
        'Impression',
        'vetements-professionnels',
        'Vêtements professionnels',
        'Tenues de travail personnalisées adaptées aux artisans, restaurateurs, clubs et entreprises.',
        ['Textiles robustes lavables à haute température', 'Logo lisible et durable', 'Large choix de coupes et coloris'],
        ['Tenues métier', 'Haute résistance', 'Logo brodé/flocage'],
        'Impression photographique & textiles'
      ),
      makeItem(
        'Impression',
        'casquettes',
        'Casquettes',
        'Casquettes personnalisées brodées ou imprimées pour équipes, clubs sportifs et événements.',
        ['Broderie plate ou 3D', 'Réglage snapback ou boucle métal', 'Nombreux coloris'],
        ['Broderie 3D/Plate', 'Snapback / Trucker', 'Patch'],
        'Impression photographique & textiles'
      ),
      makeItem(
        'Impression',
        'tote-bags',
        'Tote bags',
        'Sacs en coton personnalisés pratiques et réutilisables pour salons, boutiques et packs d’accueil.',
        ['Coton naturel ou épais', 'Impression recto ou recto-verso', 'Anse longue portée épaule'],
        ['Coton 140–280g', '1 à 4 couleurs', 'Recto-verso'],
        'Impression photographique & textiles'
      ),
      makeItem(
        'Impression',
        'mugs-gourdes',
        'Mugs et gourdes',
        'Mugs céramique et gourdes isothermes gravées ou imprimées à votre image.',
        ['Sublimation haute tenue ou gravure laser', 'Modèles isothermes inox ou céramique', 'Idéal welcome packs'],
        ['Sublimation', 'Gravure laser', 'Isotherme'],
        'Impression photographique & textiles'
      ),
      makeItem(
        'Impression',
        'stylos',
        'Stylos',
        'Stylos personnalisés économiques ou haut de gamme pour salons, bureaux et prospection.',
        ['Marquage logo précis sur corps ou clip', 'Encre fluide bleue ou noire', 'Conditionnement en lots'],
        ['Plastique / Métal', 'Tampographie', 'Gravure'],
        'Impression photographique & textiles'
      ),
      makeItem(
        'Impression',
        'carnets-blocs-notes',
        'Carnets et blocs-notes',
        'Carnets rigides et blocs-notes personnalisés pour vos réunions, formations et cadeaux d’affaires.',
        ['Couverture personnalisée à votre charte', 'Pages lignées, blanches ou pointillées', 'Option élastique et ruban marque-page'],
        ['A5 / A4', 'Couverture rigide', 'Bloc encollé'],
        'Impression photographique & textiles'
      ),
      makeItem(
        'Impression',
        'porte-cles',
        'Porte-clés',
        'Porte-clés personnalisés métal, bois ou acrylique découpés ou gravés à votre logo.',
        ['Forme standard ou sur-mesure', 'Impression couleur ou gravure durable', 'Anneau renforcé'],
        ['Métal / Bois', 'Acrylique', 'Sur-mesure'],
        'Impression photographique & textiles'
      ),
      makeItem(
        'Impression',
        'badges',
        'Badges',
        'Badges nominatifs pour équipes et événements ou badges ronds épinglés.',
        ['Attache épingle ou aimantée', 'Impression nette et protégée', 'Personnalisation nominative possible'],
        ['Épingle / Aimant', 'Rond / Nominatif', 'Événementiel'],
        'Impression photographique & textiles'
      ),
      makeItem(
        'Impression',
        'goodies-evenementiels',
        'Goodies événementiels',
        'Packs complets d’articles personnalisés pour tournois, festivals, lancements et salons.',
        ['Sélection cohérente avec votre budget', 'Personnalisation unifiée sur tous les articles', 'Livraison groupée avant l’événement'],
        ['Packs sur-mesure', 'Multi-articles', 'Clé en main'],
        'Impression photographique & textiles'
      ),
      makeItem(
        'Impression',
        'preparation-fichiers-impression',
        'Préparation des fichiers pour impression',
        'Mise aux normes techniques de vos visuels existants pour éviter toute mauvaise surprise au tirage.',
        ['Conversion CMJN & profils ICC', 'Ajout fonds perdus et traits de coupe', 'Vérification résolution et polices'],
        ['PDF/X-1a', 'Fonds perdus 3 mm', '300 DPI'],
        'Services complémentaires'
      ),
      makeItem(
        'Impression',
        'conseil-materiaux-supports',
        'Conseil sur les matériaux et supports',
        'Accompagnement dans le choix du papier, grammage, textile ou finition selon votre usage et budget.',
        ['Comparatif des supports adaptés à votre contexte', 'Recommandations durabilité & rendu tactile', 'Optimisation budget / qualité'],
        ['Papier & Textiles', 'Finitions', 'Devis comparé'],
        'Services complémentaires'
      ),
    ],
  },
  {
    id: 'strategie',
    label: 'Stratégie et conseil en communication',
    summary:
      'Positionnement de marque, naming, plan de communication, storytelling et formation pour structurer votre croissance.',
    items: [
      makeItem(
        'Stratégie',
        'strategie-communication',
        'Stratégie de communication',
        'Plan d’action global pour aligner votre image, vos canaux et vos messages sur vos objectifs business.',
        ['Audit de l’existant et cibles prioritaires', 'Choix des canaux et messages clés', 'Feuille de route opérationnelle'],
        ['Audit complet', 'Plan d’action', 'Accompagnement']
      ),
      makeItem(
        'Stratégie',
        'positionnement-marque',
        'Positionnement de marque',
        'Clarification de ce qui vous rend unique face à la concurrence pour attirer les bons clients.',
        ['Analyse du marché & concurrence', 'Définition proposition de valeur & promesse', 'Synthèse claire pour vos équipes'],
        ['Plateforme de marque', 'Cibles', 'Différenciation']
      ),
      makeItem(
        'Stratégie',
        'naming',
        'Naming (création de nom)',
        'Recherche et sélection de noms mémorables, pertinents et disponibles pour votre marque ou projet.',
        ['Exploration de pistes sémantiques', 'Pré-vérification disponibilité domaines & réseaux', 'Présentation argumentée des finalistes'],
        ['Pistes créatives', 'Dispo domaines', 'Argumentaire']
      ),
      makeItem(
        'Stratégie',
        'creation-slogan',
        'Création de slogan',
        'Formule courte, percutante et facile à retenir pour résumer votre promesse en une phrase.',
        ['Plusieurs axes de ton (pro, audacieux, proche)', 'Tests de lisibilité et impact', 'Déclinaisons pour vos supports'],
        ['Propositions ciblées', 'Signature de marque', 'Multi-supports']
      ),
      makeItem(
        'Stratégie',
        'plan-communication',
        'Plan de communication',
        'Calendrier structuré de vos actions marketing et prises de parole sur 3, 6 ou 12 mois.',
        ['Temps forts commerciaux et lancements', 'Répartition des actions print, vidéo et digitales', 'Suivi des budgets et objectifs'],
        ['Planning 3–12 mois', 'Multi-canaux', 'KPIs']
      ),
      makeItem(
        'Stratégie',
        'storytelling',
        'Storytelling',
        'Mise en récit authentique de votre histoire, vos valeurs et vos projets pour créer un lien fort.',
        ['Entretien de découverte approfondi', 'Rédaction des textes clés (À propos, pitch, script)', 'Ligne narrative cohérente'],
        ['Pitch & À propos', 'Scripts vidéo', 'Ligne narrative']
      ),
      makeItem(
        'Stratégie',
        'accompagnement-conseil',
        'Accompagnement et conseil',
        'Suivi régulier en tant que partenaire créatif et stratégique pour vos décisions d’image au quotidien.',
        ['Points réguliers en visio ou présentiel', 'Avis critique sur vos campagnes et supports', 'Réactivité sur vos projets urgents'],
        ['Suivi mensuel', 'Visio / Présentiel', 'Conseil direct']
      ),
      makeItem(
        'Stratégie',
        'formation-communication',
        'Formation en communication',
        'Sessions pratiques pour transmettre à vos équipes les clés d’une communication moderne et cohérente.',
        ['Programme adapté à votre secteur', 'Cas concrets appliqués à votre entreprise', 'Supports pédagogiques remis après formation'],
        ['Atelier équipe', 'Présentiel / Visio', 'Supports inclus']
      ),
    ],
  },
];

export const ALLOWED_CONTACT_SUBJECTS = new Set<string>([
  'Autre',
  ...PRESTATION_CATEGORIES.flatMap((cat) => [
    cat.label,
    ...cat.items.map((item) => item.subject),
  ]),
]);
