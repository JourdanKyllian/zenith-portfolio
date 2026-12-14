"use client";

import { useState, useRef, useEffect, Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import {
  Mail,
  Phone,
  MapPin,
  MessageSquare,
  Send,
  CheckCircle2,
  AlertCircle,
  Copy,
  Check,
  ExternalLink,
  Clapperboard,
  Sparkles,
  Video,
  Layers,
  Camera,
  ChevronDown,
} from 'lucide-react';
import { sendEmail, getContactChallenge, type ContactChallenge } from '@/app/actions/sendEmail';
import StudioLightBackdrop from '@/components/StudioLightBackdrop';

type ContactTab = 'contact' | 'prestations';

interface PrestationItem {
  id: string;
  title: string;
  missionType: string;
  summary: string;
  deliverables: string[];
  formats: string[];
}

interface PrestationCategory {
  id: string;
  label: string;
  icon: typeof Clapperboard;
  items: PrestationItem[];
}

const PRESTATION_CATEGORIES: PrestationCategory[] = [
  {
    id: 'video',
    label: 'Production Vidéo',
    icon: Clapperboard,
    items: [
      {
        id: 'clips',
        title: 'Clips & Vidéos Musicales',
        missionType: 'Cadrage / Captation',
        summary:
          'Réalisation complète de clips artistiques et sessions live, de la préparation du tournage au rendu cinéma.',
        deliverables: [
          'Repérage, découpage technique et direction artistique',
          'Captation 4K stabilisée et éclairage studio / extérieur',
          'Montage rythmé, étalonnage cinéma et exports multi-formats',
        ],
        formats: ['4K Cinéma', '16:9 YouTube', 'Teasers 9:16'],
      },
      {
        id: 'aftermovie',
        title: 'Aftermovies & Événementiel',
        missionType: 'Cadrage / Captation',
        summary:
          'Immersion au cœur de vos événements (concerts, tournois sportifs, soirées, salons) pour capturer l’énergie du moment.',
        deliverables: [
          'Captation terrain multi-angles et prise d’ambiance sonore',
          'Montage dynamique avec sound design et transitions fluides',
          'Livraison rapide de formats courts pour relayer l’événement',
        ],
        formats: ['Aftermovie complet', 'Reels / TikTok', 'Stories'],
      },
      {
        id: 'brand-film',
        title: 'Films de Marque & Publicité',
        missionType: 'Cadrage / Captation',
        summary:
          'Mise en valeur de votre entreprise, savoir-faire ou produit avec une esthétique soignée et percutante.',
        deliverables: [
          'Script, interviews dirigées et plans d’illustration',
          'Captation audio claire (micros cravate / perche) et lumière studio',
          'Version principale + déclinaisons publicitaires courtes',
        ],
        formats: ['Spot 30–60 s', 'Site web', 'Réseaux sociaux'],
      },
    ],
  },
  {
    id: 'postprod',
    label: 'Post-Production & Montage',
    icon: Video,
    items: [
      {
        id: 'montage-reseaux',
        title: 'Montage Vidéo (YouTube, Reels, TikTok)',
        missionType: 'Montage Vidéo / Post-prod',
        summary:
          'Montage sur-mesure à partir de vos rushs pour maximiser la rétention et le rythme sur chaque plateforme.',
        deliverables: [
          'Dérushage, structuration narrative et coupes dynamiques',
          'Sous-titrage animé, sound design et musiques libres de droits',
          'Étalonnage harmonisé et export optimisé sans perte de qualité',
        ],
        formats: ['9:16 Vertical', '16:9 YouTube', '1:1 Carré'],
      },
      {
        id: 'etalonnage-mix',
        title: 'Étalonnage & Sound Design',
        missionType: 'Montage Vidéo / Post-prod',
        summary:
          'Sublimation colorimétrique et travail sonore avancé pour donner une identité cinéma à vos séquences.',
        deliverables: [
          'Harmonisation multi-caméras et création d’une ambiance couleur',
          'Nettoyage audio des voix, bruitages et spatialisation',
          'Export master haute qualité prêt pour diffusion',
        ],
        formats: ['Rec.709', 'ProRes / H.264', 'Master Web'],
      },
      {
        id: 'motion-habillage',
        title: 'Motion Design & Habillage',
        missionType: 'Montage Vidéo / Post-prod',
        summary:
          'Création de titres animés, intros/outros et éléments graphiques intégrés directement à vos vidéos.',
        deliverables: [
          'Titrages animés, lower-thirds et transitions sur-mesure',
          'Animation de votre logo et génériques de chaîne',
          'Modèles réutilisables pour vos prochaines publications',
        ],
        formats: ['Transparent Alpha', 'Full HD / 4K', 'Templates'],
      },
    ],
  },
  {
    id: 'photo',
    label: 'Photographie & Retouche',
    icon: Camera,
    items: [
      {
        id: 'photo-event',
        title: 'Shooting Événementiel & Concerts',
        missionType: 'Autre',
        summary:
          'Reportage photo discret et réactif en conditions lumineuses exigeantes (scène, club, événement sportif).',
        deliverables: [
          'Couverture complète des temps forts et coulisses',
          'Tri sélectif et développement colorimétrique homogène',
          'Galerie privée haute définition prête au téléchargement',
        ],
        formats: ['HD Web', 'Haute Définition Print', 'Sélection express'],
      },
      {
        id: 'photo-portrait',
        title: 'Portraits, Sport & Corporate',
        missionType: 'Autre',
        summary:
          'Séances photo dirigées pour artistes, athlètes, équipes ou dirigeants souhaitant une image forte.',
        deliverables: [
          'Direction de pose et mise en lumière studio ou extérieure',
          'Sélection des meilleurs clichés avec vous',
          'Retouches naturelles de peau, textures et contrastes',
        ],
        formats: ['Dossier presse', 'Réseaux sociaux', 'Affiches'],
      },
      {
        id: 'retouche-photo',
        title: 'Retouches Photographiques Avancées',
        missionType: 'Design Graphique',
        summary:
          'Traitement, nettoyage et colorimétrie avancée sur vos séries de photos existantes.',
        deliverables: [
          'Correction d’exposition, colorimétrie et netteté',
          'Suppression d’éléments gênants et détourages propres',
          'Livraison calibrée pour le web et l’impression',
        ],
        formats: ['JPEG / PNG', 'TIFF Print', 'Formats sociaux'],
      },
    ],
  },
  {
    id: 'branding',
    label: 'Identité & Stratégie',
    icon: Sparkles,
    items: [
      {
        id: 'branding-logo',
        title: 'Identité Visuelle, Logos & Chartes',
        missionType: 'Design Graphique',
        summary:
          'Conception d’une identité forte et mémorable pour affirmer votre univers visuel sur tous vos supports.',
        deliverables: [
          'Création de logo principal et déclinaisons (monochrome, icône)',
          'Palette de couleurs, typographies et règles d’usage',
          'Fichiers vectoriels et kits prêts pour le web et le print',
        ],
        formats: ['SVG / Vectoriel', 'PDF Charte', 'PNG Transparent'],
      },
      {
        id: 'affiches-pochettes',
        title: 'Affiches, Pochettes & Miniatures',
        missionType: 'Design Graphique',
        summary:
          'Visuels clés à fort impact pensés pour capter l’attention sur les plateformes de streaming, YouTube et en affichage.',
        deliverables: [
          'Pochettes d’albums/singles, affiches de spectacles ou tournois',
          'Miniatures YouTube et bannières adaptées aux différents écrans',
          'Fichiers sources HD et déclinaisons formats stories',
        ],
        formats: ['3000×3000 px', 'A3 / A2 Print', '16:9 YouTube'],
      },
      {
        id: 'social-strategy',
        title: 'Stratégie & Contenu Social Media',
        missionType: 'Autre',
        summary:
          'Accompagnement éditorial et production de séries de contenus réguliers pour développer votre audience.',
        deliverables: [
          'Audit de votre présence visuelle et axes d’amélioration',
          'Planification de formats récurrents adaptés à votre cible',
          'Coordination créative entre photo, vidéo et graphisme',
        ],
        formats: ['Calendrier éditorial', 'Packs mensuels', 'Suivi créatif'],
      },
    ],
  },
];

/**
 * Résout le défi Proof-of-Work SHA-256 côté navigateur via Web Crypto API (sans cookie).
 */
async function solveProofOfWork(salt: string, ts: number, difficulty: number): Promise<string> {
  const prefix = '0'.repeat(difficulty);
  const encoder = new TextEncoder();
  let nonce = 0;

  while (true) {
    const data = encoder.encode(`${salt}:${ts}:${nonce}`);
    const hashBuffer = await crypto.subtle.digest('SHA-256', data);
    const hashArray = Array.from(new Uint8Array(hashBuffer));
    const hashHex = hashArray.map((b) => b.toString(16).padStart(2, '0')).join('');

    if (hashHex.startsWith(prefix)) {
      return nonce.toString();
    }
    nonce += 1;
  }
}

function ContactPageContent() {
  const searchParams = useSearchParams();
  const [activeTab, setActiveTab] = useState<ContactTab>(() =>
    searchParams.get('tab') === 'prestations' ? 'prestations' : 'contact'
  );
  const [selectedMission, setSelectedMission] = useState('Montage Vidéo / Post-prod');

  const [openCategoryId, setOpenCategoryId] = useState<string>(PRESTATION_CATEGORIES[0].id);
  const [selectedPrestationId, setSelectedPrestationId] = useState<string>(
    PRESTATION_CATEGORIES[0].items[0].id
  );

  const selectedPrestation = (() => {
    for (const cat of PRESTATION_CATEGORIES) {
      const found = cat.items.find((item) => item.id === selectedPrestationId);
      if (found) return { category: cat, item: found };
    }
    return {
      category: PRESTATION_CATEGORIES[0],
      item: PRESTATION_CATEGORIES[0].items[0],
    };
  })();

  const [status, setStatus] = useState<'idle' | 'loading' | 'success' | 'error'>('idle');
  const [feedbackMessage, setFeedbackMessage] = useState<string | null>(null);
  const [emailCopied, setEmailCopied] = useState(false);

  const challengeRef = useRef<ContactChallenge | null>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const submittingRef = useRef(false);

  useEffect(() => {
    let active = true;
    getContactChallenge().then((challenge) => {
      if (active) challengeRef.current = challenge;
    });
    return () => {
      active = false;
    };
  }, []);

  function switchTab(nextTab: ContactTab) {
    setActiveTab(nextTab);
    const nextUrl = nextTab === 'prestations' ? '/contact?tab=prestations' : '/contact';
    window.history.replaceState(null, '', nextUrl);
  }

  function handleSelectPrestation(missionType: string) {
    setSelectedMission(missionType);
    switchTab('contact');
  }

  async function handleCopyEmail() {
    try {
      await navigator.clipboard.writeText('zenithprod.contact@gmail.com');
      setEmailCopied(true);
      setTimeout(() => setEmailCopied(false), 2500);
    } catch {
      // Fallback silencieux si le presse-papiers est bloqué
    }
  }

  /**
   * Orchestre la soumission asynchrone des données du formulaire vers l'API.
   * Verrou synchrone anti-double-envoi + résolution du Proof-of-Work HMAC (100 % cookieless).
   */
  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (submittingRef.current || status === 'loading' || status === 'success') return;
    submittingRef.current = true;
    setStatus('loading');
    setFeedbackMessage(null);

    const formEl = e.currentTarget;
    const formData = new FormData(formEl);

    try {
      let challenge = challengeRef.current;
      challengeRef.current = null;
      if (!challenge) {
        challenge = await getContactChallenge();
      }

      const nonce = await solveProofOfWork(challenge.salt, challenge.ts, challenge.difficulty);
      formData.set('pow_salt', challenge.salt);
      formData.set('pow_ts', challenge.ts.toString());
      formData.set('pow_difficulty', challenge.difficulty.toString());
      formData.set('pow_sig', challenge.sig);
      formData.set('pow_nonce', nonce);

      const result = await sendEmail(formData);

      if (result.success) {
        setStatus('success');
        formRef.current?.reset();
        challengeRef.current = await getContactChallenge();
        setTimeout(() => setStatus('idle'), 5000);
      } else {
        setStatus('error');
        setFeedbackMessage(result.error || "Une erreur est survenue lors du traitement du message.");
        challengeRef.current = await getContactChallenge();
      }
    } catch {
      setStatus('error');
      setFeedbackMessage("Une erreur est survenue lors de l'envoi. Veuillez réessayer.");
      challengeRef.current = await getContactChallenge();
    } finally {
      submittingRef.current = false;
    }
  }

  return (
    <main className="min-h-screen bg-z-bg text-z-text relative overflow-hidden">
      <StudioLightBackdrop variant="warm" />

      <section className="relative z-10 pt-24 sm:pt-28 pb-10 px-4 sm:px-6">
        <div className="max-w-6xl mx-auto relative z-10">
          <div className="text-center mb-6">
            <h1 className="font-display font-bold text-4xl sm:text-5xl uppercase tracking-tighter mb-4 animate-fade-up">
              <span className="text-glow animate-neon-flicker [animation-duration:6.5s]">
                Collaborons
              </span>
            </h1>

            {/* Onglets Prestations / Contact */}
            <div
              role="tablist"
              aria-label="Navigation Contact et Prestations"
              className="inline-flex items-center p-1 rounded-xl bg-z-card border border-z-border gap-1"
            >
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'prestations'}
                onClick={() => switchTab('prestations')}
                className={`px-5 py-2 rounded-lg font-sub text-[10px] font-bold uppercase tracking-[0.2em] transition-all cursor-pointer ${
                  activeTab === 'prestations'
                    ? 'bg-z-blue text-white shadow-lg shadow-z-blue/25'
                    : 'text-z-muted hover:text-white'
                }`}
              >
                Prestations
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'contact'}
                onClick={() => switchTab('contact')}
                className={`px-5 py-2 rounded-lg font-sub text-[10px] font-bold uppercase tracking-[0.2em] transition-all cursor-pointer ${
                  activeTab === 'contact'
                    ? 'bg-z-blue text-white shadow-lg shadow-z-blue/25'
                    : 'text-z-muted hover:text-white'
                }`}
              >
                Contact
              </button>
            </div>
          </div>

          {activeTab === 'prestations' ? (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 lg:gap-6 items-start animate-fade-in">
              {/* Liste verticale à gauche : catégories en accordéon exclusif */}
              <aside className="lg:col-span-5 rounded-2xl bg-z-card border border-z-border divide-y divide-z-border overflow-hidden shadow-xl">
                {PRESTATION_CATEGORIES.map((cat) => {
                  const isOpen = openCategoryId === cat.id;
                  const CatIcon = cat.icon;
                  return (
                    <div key={cat.id}>
                      <button
                        type="button"
                        onClick={() =>
                          setOpenCategoryId((prev) => (prev === cat.id ? '' : cat.id))
                        }
                        aria-expanded={isOpen}
                        className={`w-full px-4 py-3.5 flex items-center justify-between gap-3 text-left cursor-pointer transition-colors ${
                          isOpen ? 'bg-z-blue/10 text-white' : 'hover:bg-white/[0.03] text-z-text'
                        }`}
                      >
                        <span className="flex items-center gap-2.5 min-w-0">
                          <span
                            className={`w-8 h-8 rounded-lg border flex items-center justify-center shrink-0 ${
                              isOpen
                                ? 'bg-z-blue/20 border-z-blue/40 text-z-blue'
                                : 'bg-z-bg border-z-border text-z-muted'
                            }`}
                          >
                            <CatIcon size={15} />
                          </span>
                          <span className="font-display font-bold text-sm uppercase tracking-wide truncate">
                            {cat.label}
                          </span>
                        </span>
                        <ChevronDown
                          size={16}
                          className={`shrink-0 text-z-muted transition-transform duration-200 ${
                            isOpen ? 'rotate-180 text-z-blue' : ''
                          }`}
                        />
                      </button>

                      {isOpen && (
                        <div className="bg-z-bg/60 border-t border-z-border/60 p-2 space-y-1">
                          {cat.items.map((item) => {
                            const active = selectedPrestation.item.id === item.id;
                            return (
                              <button
                                key={item.id}
                                type="button"
                                onClick={() => setSelectedPrestationId(item.id)}
                                className={`w-full text-left px-3 py-2.5 rounded-xl text-xs font-medium transition-all cursor-pointer flex items-center justify-between gap-2 ${
                                  active
                                    ? 'bg-z-blue text-white shadow-md shadow-z-blue/20 font-semibold'
                                    : 'text-z-muted hover:text-white hover:bg-white/[0.04]'
                                }`}
                              >
                                <span className="truncate">{item.title}</span>
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })}
              </aside>

              {/* Panneau droit : détail complet de la prestation sélectionnée */}
              <article className="lg:col-span-7 p-6 sm:p-8 rounded-2xl bg-linear-to-br from-z-card to-z-bg border border-z-blue/25 shadow-2xl space-y-6">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <span className="inline-flex items-center gap-2 font-sub text-[10px] font-bold uppercase tracking-[0.2em] text-z-blue bg-z-blue/10 border border-z-blue/25 px-3 py-1 rounded-full">
                    {(() => {
                      const ActiveIcon = selectedPrestation.category.icon;
                      return <ActiveIcon className="w-3.5 h-3.5 text-z-blue" />;
                    })()}
                    {selectedPrestation.category.label}
                  </span>
                  <Layers size={16} className="text-z-muted/40" />
                </div>

                <div className="space-y-2.5">
                  <h2 className="font-display font-bold text-2xl sm:text-3xl uppercase tracking-wide text-white">
                    {selectedPrestation.item.title}
                  </h2>
                  <p className="font-body text-sm text-z-text/80 leading-relaxed">
                    {selectedPrestation.item.summary}
                  </p>
                </div>

                <div className="space-y-2.5 pt-2 border-t border-z-border/60">
                  <span className="font-sub text-[10px] font-bold uppercase tracking-[0.2em] text-z-muted block">
                    Ce qui est inclus
                  </span>
                  <ul className="space-y-2">
                    {selectedPrestation.item.deliverables.map((pt) => (
                      <li
                        key={pt}
                        className="font-body text-xs sm:text-sm text-z-text/85 flex items-start gap-2.5"
                      >
                        <Check size={15} className="text-z-blue shrink-0 mt-0.5" />
                        <span>{pt}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  {selectedPrestation.item.formats.map((fmt) => (
                    <span
                      key={fmt}
                      className="px-2.5 py-1 rounded-md bg-z-bg border border-z-border font-sub text-[10px] uppercase tracking-wider text-z-muted"
                    >
                      {fmt}
                    </span>
                  ))}
                </div>

                <div className="pt-4 border-t border-z-border/60 flex flex-wrap items-center justify-between gap-3">
                  <span className="text-xs text-z-muted">
                    Besoin d&apos;un chiffrage sur-mesure ?
                  </span>
                  <button
                    type="button"
                    onClick={() => handleSelectPrestation(selectedPrestation.item.missionType)}
                    className="btn-blue px-6 py-3 rounded-xl font-sub text-[10px] font-bold uppercase tracking-[0.2em] cursor-pointer"
                  >
                    Demander un devis
                  </button>
                </div>
              </article>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-5 gap-6 lg:gap-8 items-start animate-fade-in">
              <div className="lg:col-span-2">
                <div className="p-6 rounded-2xl bg-z-card border border-z-border">
                  <h3 className="font-display font-bold text-lg uppercase mb-4">Coordonnées</h3>
                  <div className="space-y-4">
                    <div className="space-y-3">
                      <button
                        type="button"
                        onClick={handleCopyEmail}
                        className="w-full flex items-center gap-4 group text-left cursor-pointer"
                        title="Cliquer pour copier l'adresse e-mail"
                      >
                        <div className="w-10 h-10 rounded-lg bg-z-blue/10 flex items-center justify-center text-z-blue group-hover:bg-z-blue/20 transition-colors shrink-0">
                          <Mail size={18} />
                        </div>
                        <div className="min-w-0">
                          <p className="text-[10px] uppercase text-z-muted font-bold tracking-widest">Email</p>
                          <p className="text-sm font-medium break-all group-hover:text-z-blue transition-colors">
                            zenithprod.contact@gmail.com
                          </p>
                        </div>
                      </button>

                      <div className="pl-14 flex flex-wrap items-center gap-3">
                        <button
                          type="button"
                          onClick={handleCopyEmail}
                          className="inline-flex items-center gap-1.5 text-[10px] font-sub font-bold uppercase tracking-wider px-2.5 py-1 rounded-md border border-z-border bg-z-bg text-z-muted hover:border-z-blue/40 hover:text-z-blue transition-colors cursor-pointer"
                        >
                          {emailCopied ? (
                            <>
                              <Check size={12} className="text-emerald-400" />
                              <span className="text-emerald-400">Copié</span>
                            </>
                          ) : (
                            <>
                              <Copy size={12} />
                              <span>Copier</span>
                            </>
                          )}
                        </button>

                        <a
                          href="mailto:zenithprod.contact@gmail.com"
                          className="inline-flex items-center gap-1.5 text-[11px] font-body text-z-muted hover:text-z-blue transition-colors"
                        >
                          <ExternalLink size={12} />
                          App mail
                        </a>

                        <a
                          href="https://mail.google.com/mail/?view=cm&to=zenithprod.contact@gmail.com"
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 text-[11px] font-body text-z-muted hover:text-z-blue transition-colors"
                        >
                          <ExternalLink size={12} />
                          Gmail
                        </a>
                      </div>
                    </div>

                    <a href="tel:+33785548835" className="flex items-center gap-4 group">
                      <div className="w-10 h-10 rounded-lg bg-z-blue/10 flex items-center justify-center text-z-blue group-hover:bg-z-blue/20 transition-colors">
                        <Phone size={18} />
                      </div>
                      <div>
                        <p className="text-[10px] uppercase text-z-muted font-bold tracking-widest">Téléphone</p>
                        <p className="text-sm font-medium group-hover:text-z-blue transition-colors">07 85 54 88 35</p>
                      </div>
                    </a>

                    <div className="flex items-center gap-4">
                      <div className="w-10 h-10 rounded-lg bg-[#D98C30]/10 flex items-center justify-center text-[#E5A952]">
                        <MapPin size={18} />
                      </div>
                      <div>
                        <p className="text-[10px] uppercase text-z-muted font-bold tracking-widest">Zone</p>
                        <p className="text-sm font-medium">Marne (Déplacements possibles)</p>
                      </div>
                    </div>

                    <div className="flex items-center gap-4 group">
                      <div className="w-10 h-10 rounded-lg bg-emerald-500/10 flex items-center justify-center text-emerald-400">
                        <MessageSquare size={18} />
                      </div>
                      <div>
                        <p className="text-[10px] uppercase text-z-muted font-bold tracking-widest">Statut</p>
                        <p className="text-sm font-medium text-emerald-400">Disponible en Freelance</p>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              <div className="lg:col-span-3 p-6 sm:p-7 rounded-2xl bg-z-card border border-z-border shadow-2xl">
                <form onSubmit={handleSubmit} ref={formRef} className="space-y-4">
                  <div className="absolute -left-[9999px] top-auto w-px h-px overflow-hidden">
                    <label htmlFor="company_tax_id">Identifiant légal de l&apos;entreprise :</label>
                    <input
                      type="text"
                      id="company_tax_id"
                      name="company_tax_id"
                      tabIndex={-1}
                      autoComplete="off"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="space-y-1.5">
                      <label htmlFor="fullname" className="text-[10px] uppercase font-bold tracking-widest text-z-muted ml-1">
                        Nom complet
                      </label>
                      <input
                        id="fullname"
                        name="name"
                        required
                        type="text"
                        placeholder="Prenom NOM"
                        className="w-full bg-z-bg border border-z-border rounded-lg px-3.5 py-2.5 text-sm focus:border-z-blue focus:outline-none transition-colors"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <label htmlFor="email" className="text-[10px] uppercase font-bold tracking-widest text-z-muted ml-1">
                        Email
                      </label>
                      <input
                        id="email"
                        name="email"
                        required
                        type="email"
                        placeholder="contact@exemple.com"
                        className="w-full bg-z-bg border border-z-border rounded-lg px-3.5 py-2.5 text-sm focus:border-z-blue focus:outline-none transition-colors"
                      />
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <label htmlFor="mission_type" className="text-[10px] uppercase font-bold tracking-widest text-z-muted ml-1">
                      Type de mission
                    </label>
                    <select
                      id="mission_type"
                      name="type"
                      value={selectedMission}
                      onChange={(e) => setSelectedMission(e.target.value)}
                      className="w-full bg-z-bg border border-z-border rounded-lg px-3.5 py-2.5 text-sm focus:border-z-blue focus:outline-none transition-colors appearance-none"
                    >
                      <option>Montage Vidéo / Post-prod</option>
                      <option>Cadrage / Captation</option>
                      <option>Design Graphique</option>
                      <option>Autre</option>
                    </select>
                  </div>

                  <div className="space-y-1.5">
                    <label htmlFor="message" className="text-[10px] uppercase font-bold tracking-widest text-z-muted ml-1">
                      Message
                    </label>
                    <textarea
                      id="message"
                      name="message"
                      required
                      rows={3}
                      placeholder="Dites-moi tout sur votre projet..."
                      className="w-full bg-z-bg border border-z-border rounded-lg px-3.5 py-2.5 text-sm focus:border-z-blue focus:outline-none transition-colors resize-none"
                    ></textarea>
                  </div>

                  {status === 'error' && feedbackMessage && (
                    <div className="flex items-start gap-2.5 p-3 rounded-lg border border-red-500/20 bg-red-500/5 text-red-400 text-xs font-body leading-relaxed animate-fade-in">
                      <AlertCircle size={16} className="shrink-0 mt-0.5" />
                      <span>{feedbackMessage}</span>
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={status === 'loading' || status === 'success'}
                    className={`btn-blue w-full py-3.5 px-4 rounded-lg flex items-center justify-center gap-3 text-xs font-bold transition-all ${
                      status === 'loading' || status === 'success' ? 'opacity-70 cursor-not-allowed' : 'hover:scale-[1.01]'
                    }`}
                  >
                    {status === 'loading' ? (
                      'Envoi en cours...'
                    ) : status === 'success' ? (
                      <>
                        <CheckCircle2 size={16} /> Envoyé !
                      </>
                    ) : status === 'error' ? (
                      <>
                        <AlertCircle size={16} /> Échec de la demande
                      </>
                    ) : (
                      <>
                        <Send size={16} /> Envoyer la demande
                      </>
                    )}
                  </button>
                </form>
              </div>
            </div>
          )}
        </div>
      </section>
    </main>
  );
}

/**
 * Page publique de contact et de présentation des prestations.
 */
export default function ContactPage() {
  return (
    <Suspense fallback={null}>
      <ContactPageContent />
    </Suspense>
  );
}
