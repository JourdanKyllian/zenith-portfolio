@AGENTS.md

# ZENITH PRODUCTION — Guide Contextuel du Projet

## 🛠️ Commandes Utiles
- **Développement local :** `npm run dev`
- **Compiler l'application :** `npm run build`
- **Vérification du code (Linter) :** `npm run lint`

---

## 🧭 Cartographie Architecturale des Pages

### 👤 Focus : Page À Propos (About)
- **Fichier :** `app/about/page.tsx`
- **Objectif :** Présentation de Zenith Production (compétences, matériel, redirection prestations, studio et parcours).
- **Composants internes :**
  - **Hero Section :** En-tête centré avec un halo lumineux diffus en arrière-plan.
  - **Grille sémantique Compétences :** Structure en `ul` / `li` utilisant les icônes de `lucide-react` (Camera, Film, Palette, Target).
  - **Carrousel Matériel (`components/EquipmentCarousel.tsx`) :** Carrousel immersif à 1 photo par vue avec description synchronisée.
  - **Identité Studio :** Section « Derrière la Caméra : Zenith Production » affichant le logo WebP `/public/zenith-logo.webp`.
  - **Frise sonore (`components/SoundwaveTimeline.tsx`) :** Parcours chronologique avec onde sonore réactive au scroll.
- **Règle de maintenance :** Cette page est 100% statique et côté serveur (hors carrousel et timeline client). Toute retouche textuelle se fait directement dans ce fichier.

### 🪐 Autres routes clés
- **Accueil (`app/page.tsx`) :** Section Hero animée, mise en avant des 3 dernières créations et avis Google (`components/GoogleReviewsSection.tsx`).
- **Galerie (`app/projet/page.tsx` & `GalleryClient.tsx`) :** Système d'archives paginé, filtrable et recherchable côté client avec réponse partielle ISR.
- **Fiche Projet (`app/projet/[slug]/page.tsx`) :** Récupération dynamique des données (Supabase) et génération asynchrone des médias (Google Drive API).
- **Contact (`app/contact/page.tsx`) :** Onglets Prestations & Contact (coordonnées + formulaire sécurisé lié à `app/actions/sendEmail.ts`).

---

## 🎨 Charte Graphique & Couleurs (Tailwind v4)

Les couleurs de l'interface sombre de Zenith Production sont centralisées via des variables CSS. Ne jamais utiliser de codes hexadécimaux bruts pour les structures globales :
- Fond principal : `bg-z-bg`
- Cartes & Modules : `bg-z-card`
- Bordures fines : `border-z-border`
- Couleur signature (Bleu néon) : `text-z-blue` ou `bg-z-blue`
- Texte secondaire : `text-z-muted`

### 🏷️ Règle critique pour les catégories :
Le nom et la couleur des badges de catégories affichés sur le site sont gérés de manière dynamique via la colonne `color` de Supabase. Pour toute modification ou ajout de couleur, vous devez impérativement mettre à jour le dictionnaire de mapping situé dans `config/colors.ts`.