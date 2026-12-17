'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Handshake,
  Plus,
  UploadCloud,
  Edit3,
  Trash2,
  Loader2,
  X,
  Globe,
  ExternalLink,
  Search,
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import Toast from '@/components/ui/Toast';
import ConfirmModal from '@/components/ui/ConfirmModal';
import { AVAILABLE_SOCIALS } from '@/config/socials';
import { getActiveActorName } from '@/components/admin/AdminProfileSelector';
import {
  getAdminSponsors,
  upsertAdminSponsor,
  deleteAdminSponsor,
  type SponsorItem,
} from '@/app/actions/sponsors';

const SPONSOR_LINK_OPTIONS = [
  {
    id: 'website',
    label: 'Site web',
    placeholder: 'https://exemple.fr',
  },
  ...AVAILABLE_SOCIALS.map((s) => ({
    id: s.id,
    label: s.label,
    placeholder: s.placeholder,
  })),
];

function resolveSponsorLogo(url: string): string {
  const trimmed = url.trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('data:') || !trimmed.includes('drive.google.com')) {
    return trimmed;
  }
  const fileDMatch = trimmed.match(/\/d\/([a-zA-Z0-9-_]+)/);
  if (fileDMatch) return `https://drive.google.com/thumbnail?id=${fileDMatch[1]}&sz=w600`;
  const idParamMatch = trimmed.match(/id=([a-zA-Z0-9-_]+)/);
  if (idParamMatch) return `https://drive.google.com/thumbnail?id=${idParamMatch[1]}&sz=w600`;
  return trimmed;
}

/**
 * Redimensionne et compresse un fichier image en WebP léger (max 320 px)
 * ou conserve le SVG tel quel pour stockage direct sans bucket externe.
 */
async function fileToOptimizedDataUrl(file: File): Promise<string> {
  if (file.type === 'image/svg+xml') {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ''));
      reader.onerror = () => reject(new Error('Lecture SVG impossible.'));
      reader.readAsDataURL(file);
    });
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new window.Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Image invalide.'));
      el.src = objectUrl;
    });

    const maxDim = 320;
    const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
    const w = Math.max(1, Math.round(img.width * scale));
    const h = Math.max(1, Math.round(img.height * scale));

    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas indisponible.');
    ctx.drawImage(img, 0, 0, w, h);

    return canvas.toDataURL('image/webp', 0.88);
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

/**
 * Page d'administration des Sponsors / Partenaires affichés dans le footer du site.
 */
export default function AdminSponsorsPage() {
  const [sponsors, setSponsors] = useState<SponsorItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [missingTable, setMissingTable] = useState(false);
  const [feedback, setFeedback] = useState<{ text: string; type: 'success' | 'error' } | null>(null);

  // Modale création / édition
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<number | undefined>(undefined);
  const [name, setName] = useState('');
  const [logoUrl, setLogoUrl] = useState('');
  const [displayOrder, setDisplayOrder] = useState('0');
  const [links, setLinks] = useState<Record<string, string>>({});
  const [activeLinkKeys, setActiveLinkKeys] = useState<string[]>([]);
  const [networkSearch, setNetworkSearch] = useState('');
  const [networkDropdownOpen, setNetworkDropdownOpen] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [isProcessingLogo, setIsProcessingLogo] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<SponsorItem | null>(null);

  const accessTokenRef = useRef<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const networkPickerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!networkDropdownOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (networkPickerRef.current && !networkPickerRef.current.contains(e.target as Node)) {
        setNetworkDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [networkDropdownOpen]);

  const loadSponsors = useCallback(async () => {
    const token =
      accessTokenRef.current ??
      (await supabase.auth.getSession()).data.session?.access_token ??
      null;
    accessTokenRef.current = token;

    const res = await getAdminSponsors(token);
    if (res.missingTable) {
      setMissingTable(true);
      setSponsors([]);
      setIsLoading(false);
      return;
    }
    setMissingTable(false);
    if (res.error) setFeedback({ text: res.error, type: 'error' });
    setSponsors(res.sponsors);
    setIsLoading(false);
  }, []);

  useEffect(() => {
    const id = requestAnimationFrame(() => {
      void loadSponsors();
    });
    return () => cancelAnimationFrame(id);
  }, [loadSponsors]);

  function openNewForm() {
    setEditingId(undefined);
    setName('');
    setLogoUrl('');
    setDisplayOrder(String(sponsors.length + 1));
    setLinks({});
    setActiveLinkKeys([]);
    setNetworkSearch('');
    setNetworkDropdownOpen(false);
    setShowForm(true);
  }

  function openEditForm(s: SponsorItem) {
    setEditingId(s.id);
    setName(s.name);
    setLogoUrl(s.logo_url);
    setDisplayOrder(String(s.display_order ?? 0));
    const nextLinks = { ...(s.links || {}) };
    setLinks(nextLinks);
    setActiveLinkKeys(Object.keys(nextLinks).filter((k) => Boolean(nextLinks[k]?.trim())));
    setNetworkSearch('');
    setNetworkDropdownOpen(false);
    setShowForm(true);
  }

  async function handleLogoFiles(files: FileList | null) {
    const file = files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setFeedback({ text: 'Veuillez déposer un fichier image (PNG, JPG, WebP, SVG).', type: 'error' });
      return;
    }
    setIsProcessingLogo(true);
    try {
      const optimized = await fileToOptimizedDataUrl(file);
      setLogoUrl(optimized);
    } catch {
      setFeedback({ text: 'Impossible de traiter cette image.', type: 'error' });
    } finally {
      setIsProcessingLogo(false);
    }
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (isSaving) return;
    setIsSaving(true);
    setFeedback(null);

    const token =
      accessTokenRef.current ??
      (await supabase.auth.getSession()).data.session?.access_token ??
      null;

    const res = await upsertAdminSponsor(
      {
        id: editingId,
        name,
        logo_url: logoUrl,
        links,
        display_order: Number.parseInt(displayOrder, 10) || 0,
        actor: getActiveActorName(),
      },
      token
    );

    if (res.success) {
      setShowForm(false);
      setFeedback({
        text: editingId ? `Sponsor « ${name} » mis à jour.` : `Sponsor « ${name} » ajouté.`,
        type: 'success',
      });
      await loadSponsors();
    } else {
      setFeedback({ text: res.error || 'Enregistrement impossible.', type: 'error' });
    }
    setIsSaving(false);
  }

  async function handleConfirmDelete() {
    if (!deleteTarget) return;
    const target = deleteTarget;
    setDeleteTarget(null);

    const token =
      accessTokenRef.current ??
      (await supabase.auth.getSession()).data.session?.access_token ??
      null;

    const res = await deleteAdminSponsor(target.id, target.name, getActiveActorName(), token);
    if (res.success) {
      setFeedback({ text: `Sponsor « ${target.name} » supprimé.`, type: 'success' });
      await loadSponsors();
    } else {
      setFeedback({ text: res.error || 'Suppression impossible.', type: 'error' });
    }
  }

  return (
    <div className="max-w-7xl mx-auto p-2 sm:p-4 space-y-6">
      <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-z-border pb-4">
        <div>
          <span className="font-sub text-[10px] font-bold uppercase tracking-[0.3em] text-z-blue">
            Portfolio · Partenaires
          </span>
          <h1 className="font-display font-bold text-2xl sm:text-3xl uppercase tracking-tight text-white mt-0.5 flex items-center gap-3">
            <Handshake className="text-z-blue" size={26} />
            Sponsors
          </h1>
          <p className="text-xs text-z-muted mt-0.5">
            Logos partenaires affichés au centre du pied de page avec menu déroulant des liens au clic.
          </p>
        </div>

        <button
          type="button"
          disabled={missingTable}
          onClick={openNewForm}
          className="btn-blue px-4 py-2.5 rounded-xl text-xs font-bold uppercase tracking-widest inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 self-start sm:self-auto"
        >
          <Plus size={15} />
          Nouveau sponsor
        </button>
      </header>

      {feedback && (
        <Toast
          type={feedback.type}
          message={feedback.text}
          onClose={() => setFeedback(null)}
        />
      )}

      {missingTable && (
        <div className="p-5 rounded-xl bg-amber-500/10 border border-amber-500/30 space-y-2">
          <p className="font-sub text-xs font-bold uppercase tracking-wider text-amber-400">
            Table sponsors manquante dans Supabase
          </p>
          <p className="text-xs text-z-text/80">
            Exécutez le script SQL de création de <code className="text-white">sponsors</code> dans Supabase SQL Editor pour activer les logos partenaires.
          </p>
        </div>
      )}

      {isLoading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {Array.from({ length: 3 }).map((_, idx) => (
            <div
              key={idx}
              className="p-5 rounded-2xl bg-z-card border border-z-border space-y-4 animate-pulse"
            >
              <div className="h-20 rounded-xl bg-white/5" />
              <div className="h-4 w-36 bg-white/15 rounded" />
              <div className="h-6 w-24 bg-white/10 rounded" />
            </div>
          ))}
        </div>
      ) : sponsors.length === 0 ? (
        <div className="p-12 rounded-2xl bg-z-card border border-z-border text-center space-y-3">
          <Handshake size={40} className="mx-auto text-z-muted/30" />
          <p className="text-sm text-z-muted">
            Aucun sponsor configuré. Ajoutez votre premier partenaire pour l&apos;afficher dans le footer.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {sponsors.map((s) => {
            const activeLinks = Object.entries(s.links || {}).filter(([, v]) => Boolean(v?.trim()));
            return (
              <article
                key={s.id}
                className="p-5 rounded-2xl bg-z-card border border-z-border hover:border-z-blue/35 transition-colors flex flex-col gap-4 shadow-xl"
              >
                <div className="h-24 rounded-xl bg-z-night/80 border border-white/10 flex items-center justify-center p-4 overflow-hidden">
                  <img
                    src={resolveSponsorLogo(s.logo_url)}
                    alt={s.name}
                    className="max-h-full max-w-full object-contain"
                  />
                </div>

                <div className="space-y-2 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="font-display font-bold text-lg uppercase tracking-wide text-white truncate">
                      {s.name}
                    </h2>
                    <span className="text-[10px] font-mono text-z-muted shrink-0">
                      #{s.display_order}
                    </span>
                  </div>

                  {activeLinks.length > 0 ? (
                    <div className="flex flex-wrap gap-1.5">
                      {activeLinks.map(([key, url]) => {
                        const meta = SPONSOR_LINK_OPTIONS.find((o) => o.id === key);
                        return (
                          <a
                            key={key}
                            href={url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-white/5 border border-z-border text-[10px] font-sub font-bold uppercase tracking-wider text-z-muted hover:text-white hover:border-z-blue/40 transition-colors"
                          >
                            <ExternalLink size={10} className="text-z-blue" />
                            {meta?.label || key}
                          </a>
                        );
                      })}
                    </div>
                  ) : (
                    <p className="text-[11px] text-z-muted/60 italic">Aucun lien configuré</p>
                  )}
                </div>

                <div className="pt-3 border-t border-z-border flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => openEditForm(s)}
                    className="px-3 py-1.5 rounded-lg border border-z-border bg-z-bg text-xs text-z-muted hover:text-white hover:border-z-blue/40 inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                  >
                    <Edit3 size={13} />
                    Modifier
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(s)}
                    className="p-2 rounded-lg border border-z-border bg-z-bg text-red-400 hover:bg-red-500/10 cursor-pointer transition-colors"
                    title="Supprimer"
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* MODALE CRÉATION / ÉDITION SPONSOR */}
      {showForm && (
        <div
          className="fixed inset-0 z-[100] bg-black/80 backdrop-blur-sm flex items-start justify-center p-4 pt-6 sm:pt-10 overflow-y-auto"
          role="dialog"
          aria-modal="true"
          aria-label="Fiche sponsor"
        >
          <form
            onSubmit={handleSave}
            className="w-full max-w-xl rounded-2xl bg-z-card border border-z-blue/35 shadow-2xl overflow-hidden flex flex-col max-h-[90dvh]"
          >
            <div className="shrink-0 px-5 py-3.5 border-b border-z-border flex items-center justify-between bg-white/[0.02]">
              <h2 className="font-sub text-xs font-bold uppercase tracking-[0.2em] text-white flex items-center gap-2">
                <Handshake size={15} className="text-z-blue" />
                {editingId ? 'Modifier le sponsor' : 'Nouveau sponsor'}
              </h2>
              <button
                type="button"
                onClick={() => setShowForm(false)}
                className="p-1.5 rounded-lg text-z-muted hover:text-white cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>

            <div className="p-5 space-y-4 overflow-y-auto custom-scrollbar flex-1 min-h-0">
              {/* Zone Drag & Drop Logo */}
              <div className="space-y-2">
                <label className="text-[10px] uppercase font-bold tracking-widest text-z-muted block">
                  Logo du sponsor * (glisser-déposer ou URL)
                </label>

                <div
                  onDragOver={(e) => {
                    e.preventDefault();
                    setIsDragging(true);
                  }}
                  onDragLeave={() => setIsDragging(false)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setIsDragging(false);
                    void handleLogoFiles(e.dataTransfer.files);
                  }}
                  onClick={() => fileInputRef.current?.click()}
                  className={`rounded-xl border-2 border-dashed p-5 text-center cursor-pointer transition-colors ${
                    isDragging
                      ? 'border-z-blue bg-z-blue/10'
                      : 'border-z-border hover:border-z-blue/50 bg-z-bg/60'
                  }`}
                >
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => void handleLogoFiles(e.target.files)}
                  />
                  {isProcessingLogo ? (
                    <div className="py-4 flex flex-col items-center gap-2 text-xs text-z-muted">
                      <Loader2 size={20} className="animate-spin text-z-blue" />
                      Optimisation du logo…
                    </div>
                  ) : logoUrl ? (
                    <div className="space-y-2 flex flex-col items-center">
                      <img
                        src={resolveSponsorLogo(logoUrl)}
                        alt="Aperçu logo"
                        className="max-h-20 max-w-[220px] object-contain"
                      />
                      <span className="text-[11px] text-z-muted">
                        Cliquez ou glissez une autre image pour remplacer
                      </span>
                    </div>
                  ) : (
                    <div className="py-3 flex flex-col items-center gap-2">
                      <UploadCloud size={24} className="text-z-blue" />
                      <p className="text-xs font-medium text-white">
                        Glissez le logo ici ou cliquez pour choisir
                      </p>
                      <p className="text-[11px] text-z-muted">
                        PNG, WebP, SVG ou JPG (converti et optimisé automatiquement)
                      </p>
                    </div>
                  )}
                </div>

                <input
                  type="text"
                  value={logoUrl}
                  onChange={(e) => setLogoUrl(e.target.value)}
                  placeholder="Ou collez une URL d'image / Google Drive..."
                  className="w-full bg-z-bg border border-z-border rounded-lg px-3 py-2 text-xs text-white focus:border-z-blue focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                <div className="sm:col-span-3 space-y-1">
                  <label className="text-[10px] uppercase font-bold tracking-widest text-z-muted block">
                    Nom du sponsor / entreprise / agence *
                  </label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Ex : AMS Agency"
                    className="w-full bg-z-bg border border-z-border rounded-lg px-3 py-2 text-sm text-white focus:border-z-blue focus:outline-none"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-[10px] uppercase font-bold tracking-widest text-z-muted block">
                    Ordre
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={displayOrder}
                    onChange={(e) => setDisplayOrder(e.target.value)}
                    className="w-full bg-z-bg border border-z-border rounded-lg px-3 py-2 text-sm text-white focus:border-z-blue focus:outline-none"
                  />
                </div>
              </div>

              {/* Liens attribuables (recherche + ajout dynamique comme Configuration) */}
              <div className="space-y-3 pt-2 border-t border-z-border">
                <label className="text-[10px] uppercase font-bold tracking-widest text-z-muted block">
                  Liens du sponsor (affichés au clic dans le footer)
                </label>

                {/* Barre de recherche pour ajouter un réseau / Site web */}
                <div ref={networkPickerRef} className="relative">
                  <div className="relative">
                    <Search
                      size={13}
                      className="absolute left-3 top-1/2 -translate-y-1/2 text-z-muted pointer-events-none"
                    />
                    <input
                      type="text"
                      value={networkSearch}
                      onFocus={() => setNetworkDropdownOpen(true)}
                      onChange={(e) => {
                        setNetworkSearch(e.target.value);
                        setNetworkDropdownOpen(true);
                      }}
                      placeholder="Rechercher un réseau social ou Site web à ajouter..."
                      className="w-full bg-z-bg border border-z-border focus:border-z-blue rounded-lg pl-8 pr-3 py-2 text-xs text-white placeholder:text-z-muted/50 focus:outline-none"
                    />
                  </div>

                  {networkDropdownOpen && (
                    <div className="mt-1.5 rounded-xl bg-z-bg border border-z-blue/40 shadow-2xl max-h-48 overflow-y-auto custom-scrollbar p-1.5 space-y-0.5">
                      {(() => {
                        const q = networkSearch
                          .trim()
                          .normalize('NFD')
                          .replace(/[\u0300-\u036f]/g, '')
                          .toLowerCase();
                        const available = SPONSOR_LINK_OPTIONS.filter(
                          (opt) =>
                            !activeLinkKeys.includes(opt.id) &&
                            (!q ||
                              opt.label
                                .normalize('NFD')
                                .replace(/[\u0300-\u036f]/g, '')
                                .toLowerCase()
                                .includes(q))
                        );

                        if (available.length === 0) {
                          return (
                            <p className="px-3 py-2.5 text-center text-[11px] text-z-muted">
                              {activeLinkKeys.length === SPONSOR_LINK_OPTIONS.length
                                ? 'Tous les réseaux disponibles ont déjà été ajoutés.'
                                : `Aucun réseau trouvé pour « ${networkSearch.trim()} ».`}
                            </p>
                          );
                        }

                        return available.map((opt) => {
                          const socialMeta = AVAILABLE_SOCIALS.find((s) => s.id === opt.id);
                          const IconComponent = socialMeta?.icon;
                          return (
                            <button
                              key={opt.id}
                              type="button"
                              onClick={() => {
                                setActiveLinkKeys((prev) => [...prev, opt.id]);
                                setNetworkSearch('');
                                setNetworkDropdownOpen(false);
                              }}
                              className="w-full text-left px-3 py-2 rounded-lg text-xs text-z-text/90 hover:text-white hover:bg-z-blue/15 flex items-center justify-between gap-2 transition-colors cursor-pointer"
                            >
                              <span className="inline-flex items-center gap-2.5">
                                <span className="w-6 h-6 rounded-md bg-z-card border border-z-border flex items-center justify-center shrink-0">
                                  {IconComponent ? (
                                    <IconComponent size={13} className="text-z-blue" />
                                  ) : (
                                    <Globe size={13} className="text-z-blue" />
                                  )}
                                </span>
                                <span className="font-medium">{opt.label}</span>
                              </span>
                              <Plus size={13} className="text-z-blue shrink-0" />
                            </button>
                          );
                        });
                      })()}
                    </div>
                  )}
                </div>

                {/* Liste des liens ajoutés */}
                {activeLinkKeys.length === 0 ? (
                  <p className="text-[11px] text-z-muted/60 italic">
                    Aucun lien ajouté pour le moment. Utilisez la recherche ci-dessus pour en ajouter.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {activeLinkKeys.map((key) => {
                      const opt = SPONSOR_LINK_OPTIONS.find((o) => o.id === key);
                      const socialMeta = AVAILABLE_SOCIALS.find((s) => s.id === key);
                      const IconComponent = socialMeta?.icon;
                      return (
                        <div key={key} className="flex items-center gap-2">
                          <div
                            title={opt?.label || key}
                            className="w-9 h-9 rounded-lg bg-z-bg border border-z-border flex items-center justify-center shrink-0"
                          >
                            {IconComponent ? (
                              <IconComponent size={15} className="text-z-blue" />
                            ) : (
                              <Globe size={15} className="text-z-blue" />
                            )}
                          </div>
                          <input
                            type="url"
                            value={links[key] ?? ''}
                            onChange={(e) =>
                              setLinks((prev) => ({ ...prev, [key]: e.target.value }))
                            }
                            placeholder={opt?.placeholder || 'https://...'}
                            className="flex-1 min-w-0 bg-z-bg border border-z-border rounded-lg px-3 py-2 text-xs text-white placeholder:text-z-muted/40 focus:border-z-blue focus:outline-none"
                          />
                          <button
                            type="button"
                            onClick={() => {
                              setActiveLinkKeys((prev) => prev.filter((k) => k !== key));
                              setLinks((prev) => {
                                const next = { ...prev };
                                delete next[key];
                                return next;
                              });
                            }}
                            title="Retirer ce lien"
                            className="p-2 rounded-lg border border-z-border bg-z-bg text-z-muted hover:text-red-400 hover:border-red-500/30 cursor-pointer transition-colors shrink-0"
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>

            <div className="shrink-0 px-5 py-3.5 border-t border-z-border bg-white/[0.02] flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowForm(false)}
                className="px-4 py-2 rounded-lg bg-white/5 text-xs font-bold uppercase tracking-wider text-z-muted hover:text-white cursor-pointer"
              >
                Annuler
              </button>
              <button
                type="submit"
                disabled={isSaving || !name.trim() || !logoUrl.trim()}
                className="btn-blue px-5 py-2 rounded-lg text-xs font-bold uppercase tracking-widest inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                {isSaving && <Loader2 size={13} className="animate-spin" />}
                Enregistrer
              </button>
            </div>
          </form>
        </div>
      )}

      {deleteTarget && (
        <ConfirmModal
          isOpen={true}
          title={`Supprimer le sponsor « ${deleteTarget.name} » ?`}
          onCancel={() => setDeleteTarget(null)}
          onConfirm={() => void handleConfirmDelete()}
        />
      )}
    </div>
  );
}
