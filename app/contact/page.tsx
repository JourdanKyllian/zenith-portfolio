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
  Palette,
  Share2,
  Printer,
  Compass,
  Layers,
  Camera,
  ChevronDown,
  Search,
} from 'lucide-react';
import { sendEmail, getContactChallenge, type ContactChallenge } from '@/app/actions/sendEmail';
import StudioLightBackdrop from '@/components/StudioLightBackdrop';
import { PRESTATION_CATEGORIES } from '@/config/prestations';

type ContactTab = 'contact' | 'prestations';

const CATEGORY_ICONS: Record<string, typeof Clapperboard> = {
  graphisme: Palette,
  audiovisuel: Clapperboard,
  photographie: Camera,
  'reseaux-sociaux': Share2,
  impression: Printer,
  strategie: Compass,
};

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
  const [selectedMission, setSelectedMission] = useState(
    PRESTATION_CATEGORIES[0].items[0].subject
  );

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
  const [missionDropdownOpen, setMissionDropdownOpen] = useState(false);
  const [missionSearch, setMissionSearch] = useState('');

  const challengeRef = useRef<ContactChallenge | null>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const missionDropdownRef = useRef<HTMLDivElement>(null);
  const missionSearchInputRef = useRef<HTMLInputElement>(null);
  const submittingRef = useRef(false);

  useEffect(() => {
    if (!missionDropdownOpen) return;
    missionSearchInputRef.current?.focus();

    const handleOutsideClick = (e: MouseEvent) => {
      if (
        missionDropdownRef.current &&
        !missionDropdownRef.current.contains(e.target as Node)
      ) {
        setMissionDropdownOpen(false);
        setMissionSearch('');
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMissionDropdownOpen(false);
        setMissionSearch('');
      }
    };

    document.addEventListener('mousedown', handleOutsideClick);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [missionDropdownOpen]);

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
                  const CatIcon = CATEGORY_ICONS[cat.id] ?? Layers;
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
                        <div className="bg-z-bg/60 border-t border-z-border/60 p-2 space-y-1 max-h-[380px] overflow-y-auto custom-scrollbar">
                          {cat.items.map((item, idx) => {
                            const active = selectedPrestation.item.id === item.id;
                            const showGroupHeader =
                              item.group &&
                              (idx === 0 || cat.items[idx - 1]?.group !== item.group);
                            return (
                              <div key={item.id}>
                                {showGroupHeader && (
                                  <p className="px-3 pt-2 pb-1 text-[10px] font-sub font-bold uppercase tracking-[0.18em] text-z-blue/80">
                                    {item.group}
                                  </p>
                                )}
                                <button
                                  type="button"
                                  onClick={() => setSelectedPrestationId(item.id)}
                                  className={`w-full text-left px-3 py-2 rounded-xl text-xs font-medium transition-all cursor-pointer flex items-center justify-between gap-2 ${
                                    active
                                      ? 'bg-z-blue text-white shadow-md shadow-z-blue/20 font-semibold'
                                      : 'text-z-muted hover:text-white hover:bg-white/[0.04]'
                                  }`}
                                >
                                  <span className="truncate">{item.title}</span>
                                </button>
                              </div>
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
                      const ActiveIcon =
                        CATEGORY_ICONS[selectedPrestation.category.id] ?? Layers;
                      return <ActiveIcon className="w-3.5 h-3.5 text-z-blue" />;
                    })()}
                    {selectedPrestation.category.label}
                  </span>
                  {selectedPrestation.item.group ? (
                    <span className="text-[10px] font-sub uppercase tracking-wider text-z-muted">
                      {selectedPrestation.item.group}
                    </span>
                  ) : (
                    <Layers size={16} className="text-z-muted/40" />
                  )}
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
                    onClick={() => handleSelectPrestation(selectedPrestation.item.subject)}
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

                  <div className="space-y-1.5" ref={missionDropdownRef}>
                    <label
                      htmlFor="mission_type_trigger"
                      className="text-[10px] uppercase font-bold tracking-widest text-z-muted ml-1"
                    >
                      Objet / Prestation souhaitée
                    </label>
                    <input type="hidden" name="type" value={selectedMission} />
                    <div className="relative">
                      <button
                        id="mission_type_trigger"
                        type="button"
                        onClick={() => {
                          setMissionDropdownOpen((prev) => {
                            if (prev) setMissionSearch('');
                            return !prev;
                          });
                        }}
                        aria-expanded={missionDropdownOpen}
                        aria-haspopup="listbox"
                        className="w-full bg-z-bg border border-z-border hover:border-z-blue/50 focus:border-z-blue focus:outline-none rounded-lg px-3.5 py-2.5 text-sm text-left text-white flex items-center justify-between gap-2 transition-colors cursor-pointer"
                      >
                        <span className="truncate">
                          {selectedMission === 'Autre'
                            ? 'Autre / Projet sur-mesure'
                            : selectedMission}
                        </span>
                        <ChevronDown
                          size={15}
                          className={`shrink-0 text-z-muted transition-transform duration-200 ${
                            missionDropdownOpen ? 'rotate-180 text-z-blue' : ''
                          }`}
                        />
                      </button>

                      {missionDropdownOpen && (
                        <div className="absolute left-0 right-0 top-full mt-1.5 z-50 rounded-xl bg-z-card border border-z-blue/40 shadow-2xl overflow-hidden">
                          <div className="p-2 border-b border-z-border bg-z-bg/80">
                            <div className="relative">
                              <Search
                                size={13}
                                className="absolute left-2.5 top-1/2 -translate-y-1/2 text-z-muted pointer-events-none"
                              />
                              <input
                                ref={missionSearchInputRef}
                                type="text"
                                value={missionSearch}
                                onChange={(e) => setMissionSearch(e.target.value)}
                                placeholder="Filtrer les prestations..."
                                className="w-full bg-z-bg border border-z-border rounded-lg pl-8 pr-3 py-1.5 text-xs text-white placeholder:text-z-muted/60 focus:border-z-blue focus:outline-none"
                              />
                            </div>
                          </div>

                          <div
                            role="listbox"
                            className="max-h-64 overflow-y-auto custom-scrollbar p-1.5 space-y-2"
                          >
                            {(() => {
                              const normalize = (s: string) =>
                                s
                                  .normalize('NFD')
                                  .replace(/[\u0300-\u036f]/g, '')
                                  .toLowerCase();
                              const q = normalize(missionSearch.trim());

                              const filteredGroups = PRESTATION_CATEGORIES.map((cat) => {
                                const catMatches = q && normalize(cat.label).includes(q);
                                const items = cat.items.filter(
                                  (item) =>
                                    !q ||
                                    catMatches ||
                                    normalize(item.title).includes(q) ||
                                    (item.group ? normalize(item.group).includes(q) : false)
                                );
                                return { cat, items };
                              }).filter((g) => g.items.length > 0);

                              const showOther =
                                !q ||
                                normalize('Autre / Projet sur-mesure').includes(q);

                              if (filteredGroups.length === 0 && !showOther) {
                                return (
                                  <p className="px-3 py-4 text-center text-xs text-z-muted">
                                    Aucune prestation trouvée. Sélectionnez une prestation existante dans la liste.
                                  </p>
                                );
                              }

                              return (
                                <>
                                  {filteredGroups.map(({ cat, items }) => (
                                    <div key={cat.id} className="space-y-0.5">
                                      <p className="px-2.5 pt-1.5 pb-1 text-[10px] font-sub font-bold uppercase tracking-[0.18em] text-z-blue">
                                        {cat.label}
                                      </p>
                                      {items.map((item) => {
                                        const isSelected = selectedMission === item.subject;
                                        return (
                                          <button
                                            key={item.id}
                                            type="button"
                                            role="option"
                                            aria-selected={isSelected}
                                            onClick={() => {
                                              setSelectedMission(item.subject);
                                              setMissionDropdownOpen(false);
                                              setMissionSearch('');
                                            }}
                                            className={`w-full text-left px-2.5 py-1.5 rounded-lg text-xs flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                                              isSelected
                                                ? 'bg-z-blue text-white font-semibold'
                                                : 'text-z-text/85 hover:bg-white/[0.06] hover:text-white'
                                            }`}
                                          >
                                            <span className="truncate">{item.title}</span>
                                            {isSelected && <Check size={13} className="shrink-0" />}
                                          </button>
                                        );
                                      })}
                                    </div>
                                  ))}
                                  {showOther && (
                                    <div className="pt-1 border-t border-z-border/60">
                                      <button
                                        type="button"
                                        role="option"
                                        aria-selected={selectedMission === 'Autre'}
                                        onClick={() => {
                                          setSelectedMission('Autre');
                                          setMissionDropdownOpen(false);
                                          setMissionSearch('');
                                        }}
                                        className={`w-full text-left px-2.5 py-1.5 rounded-lg text-xs flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                                          selectedMission === 'Autre'
                                            ? 'bg-z-blue text-white font-semibold'
                                            : 'text-z-muted hover:bg-white/[0.06] hover:text-white'
                                        }`}
                                      >
                                        <span>Autre / Projet sur-mesure</span>
                                        {selectedMission === 'Autre' && (
                                          <Check size={13} className="shrink-0" />
                                        )}
                                      </button>
                                    </div>
                                  )}
                                </>
                              );
                            })()}
                          </div>
                        </div>
                      )}
                    </div>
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
