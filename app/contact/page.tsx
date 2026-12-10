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
  Megaphone,
  Layers,
} from 'lucide-react';
import { sendEmail, getContactChallenge, type ContactChallenge } from '@/app/actions/sendEmail';
import StudioLightBackdrop from '@/components/StudioLightBackdrop';

type ContactTab = 'contact' | 'prestations';

const PRESTATIONS = [
  {
    icon: Clapperboard,
    tag: 'Production Vidéo',
    title: 'Clips, Aftermovies & Événementiel',
    missionType: 'Cadrage / Captation',
    points: [
      'Captation terrain multi-angles & régie',
      'Montage dynamique, étalonnage & sound design',
      'Formats optimisés YouTube, Reels & TikTok',
    ],
  },
  {
    icon: Sparkles,
    tag: 'Identité & Print',
    title: 'Design Graphique & Branding',
    missionType: 'Design Graphique',
    points: [
      'Logos, chartes graphiques & direction artistique',
      'Affiches, pochettes, miniatures & supports print',
      'Déclinaisons réseaux sociaux cohérentes',
    ],
  },
  {
    icon: Video,
    tag: 'Post-Production',
    title: 'Montage & Habillage Sur-Mesure',
    missionType: 'Montage Vidéo / Post-prod',
    points: [
      'Dérushage et structuration narrative',
      'Motion design, sous-titrage & habillage',
      'Mixage audio et exports multi-plateformes',
    ],
  },
  {
    icon: Megaphone,
    tag: 'Accompagnement',
    title: 'Contenu Social Media & Stratégie',
    missionType: 'Autre',
    points: [
      'Audit visuel et calendrier éditorial',
      'Séries de contenus récurrents pour marques & créateurs',
      'Coordination créative avec nos collaborateurs',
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
            <div className="animate-fade-in">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {PRESTATIONS.map((presta) => {
                  const Icon = presta.icon;
                  return (
                    <article
                      key={presta.title}
                      className="p-5 rounded-2xl bg-linear-to-br from-z-card to-z-bg border border-z-blue/20 hover:border-z-blue/50 transition-all duration-300 flex flex-col justify-between shadow-lg"
                    >
                      <div>
                        <div className="flex items-center justify-between gap-3 mb-3">
                          <span className="inline-flex items-center gap-2 font-sub text-[10px] font-bold uppercase tracking-[0.2em] text-z-blue bg-z-blue/10 border border-z-blue/20 px-2.5 py-1 rounded-full">
                            <Icon className="w-3.5 h-3.5 text-z-blue" />
                            {presta.tag}
                          </span>
                          <Layers size={15} className="text-z-muted/40" />
                        </div>

                        <h2 className="font-display font-bold text-lg sm:text-xl uppercase tracking-wide text-white mb-2.5">
                          {presta.title}
                        </h2>

                        <ul className="space-y-1.5 mb-4">
                          {presta.points.map((pt) => (
                            <li
                              key={pt}
                              className="font-body text-xs text-z-text/80 flex items-start gap-2"
                            >
                              <Check size={14} className="text-z-blue shrink-0 mt-0.5" />
                              <span>{pt}</span>
                            </li>
                          ))}
                        </ul>
                      </div>

                      <div className="pt-3 border-t border-z-border/60">
                        <button
                          type="button"
                          onClick={() => handleSelectPrestation(presta.missionType)}
                          className="inline-flex items-center font-sub text-[10px] font-bold uppercase tracking-[0.2em] text-z-blue hover:text-white transition-colors cursor-pointer"
                        >
                          Demander un devis
                        </button>
                      </div>
                    </article>
                  );
                })}
              </div>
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
