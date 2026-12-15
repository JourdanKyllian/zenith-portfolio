'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  FileText,
  Plus,
  Search,
  ExternalLink,
  RefreshCw,
  Edit3,
  Trash2,
  Loader2,
  X,
  Check,
  AlertTriangle,
  Settings,
  FolderOpen,
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import Toast from '@/components/ui/Toast';
import ConfirmModal from '@/components/ui/ConfirmModal';
import { getActiveActorName } from '@/components/admin/AdminProfileSelector';
import {
  getMoodboardsOverview,
  createMoodboardFromPool,
  renameMoodboard,
  deleteMoodboard,
  saveMoodboardsFolderUrl,
  type MoodboardItem,
} from '@/app/actions/moodboards';

function formatShortDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit' });
}

/**
 * Espace collaboratif Moodboards (barre latérale façon ChatGPT + éditeur Google Docs intégré).
 * Utilise un pool de Google Docs vierges pré-créés dans un dossier Drive partagé.
 */
export default function AdminMoodboardsPage() {
  const [moodboards, setMoodboards] = useState<MoodboardItem[]>([]);
  const [availableCount, setAvailableCount] = useState(0);
  const [folderUrlInput, setFolderUrlInput] = useState('');
  const [missingFolderConfig, setMissingFolderConfig] = useState(false);
  const [missingTable, setMissingTable] = useState(false);
  const [driveError, setDriveError] = useState<string | undefined>(undefined);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [showFolderModal, setShowFolderModal] = useState(false);
  const [isSavingFolder, setIsSavingFolder] = useState(false);

  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [feedback, setFeedback] = useState<{ text: string; type: 'success' | 'error' } | null>(null);

  // Création d'un moodboard
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [isCreating, setIsCreating] = useState(false);

  // Renommage inline
  const [renamingId, setRenamingId] = useState<number | null>(null);
  const [renameValue, setRenameValue] = useState('');

  const [deleteTarget, setDeleteTarget] = useState<MoodboardItem | null>(null);
  const accessTokenRef = useRef<string | null>(null);

  const loadOverview = useCallback(async (showSpinner = false) => {
    if (showSpinner) setIsRefreshing(true);
    const token =
      accessTokenRef.current ?? (await supabase.auth.getSession()).data.session?.access_token;

    const res = await getMoodboardsOverview(token);
    setMoodboards(res.moodboards);
    setAvailableCount(res.availableCount);
    setFolderUrlInput(res.folderUrl);
    setMissingFolderConfig(res.missingFolderConfig);
    setMissingTable(res.missingTable);
    setDriveError(res.driveError);

    setSelectedId((prev) => {
      if (prev && res.moodboards.some((m) => m.id === prev)) return prev;
      return res.moodboards[0]?.id ?? null;
    });

    setIsLoading(false);
    setIsRefreshing(false);
  }, []);

  useEffect(() => {
    let active = true;
    void (async () => {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (!active) return;
      accessTokenRef.current = session?.access_token ?? null;
      await loadOverview(false);
    })();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      accessTokenRef.current = session?.access_token ?? null;
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, [loadOverview]);

  const filteredMoodboards = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return moodboards;
    return moodboards.filter(
      (m) =>
        m.title.toLowerCase().includes(q) ||
        m.created_by.toLowerCase().includes(q)
    );
  }, [moodboards, searchQuery]);

  const activeMoodboard = useMemo(
    () => moodboards.find((m) => m.id === selectedId) ?? null,
    [moodboards, selectedId]
  );

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    if (isCreating) return;
    setIsCreating(true);
    setFeedback(null);

    const token =
      accessTokenRef.current ?? (await supabase.auth.getSession()).data.session?.access_token;

    const res = await createMoodboardFromPool(newTitle, getActiveActorName(), token);

    if (res.success && res.moodboard) {
      const created = res.moodboard;
      setMoodboards((prev) => [created, ...prev]);
      setSelectedId(created.id);
      if (typeof res.remainingCount === 'number') {
        setAvailableCount(res.remainingCount);
      }
      setNewTitle('');
      setShowCreateModal(false);
      setFeedback({ text: `Moodboard « ${created.title} » prêt.`, type: 'success' });
    } else {
      setFeedback({ text: res.error || 'Création impossible.', type: 'error' });
    }
    setIsCreating(false);
  }

  async function handleSaveRename(id: number) {
    if (!renameValue.trim()) {
      setRenamingId(null);
      return;
    }
    const token =
      accessTokenRef.current ?? (await supabase.auth.getSession()).data.session?.access_token;
    const res = await renameMoodboard(id, renameValue, getActiveActorName(), token);
    if (res.success && res.moodboard) {
      const updated = res.moodboard;
      setMoodboards((prev) => prev.map((m) => (m.id === updated.id ? updated : m)));
      setFeedback({ text: 'Titre mis à jour.', type: 'success' });
    } else {
      setFeedback({ text: res.error || 'Renommage impossible.', type: 'error' });
    }
    setRenamingId(null);
  }

  async function handleConfirmDelete() {
    if (!deleteTarget) return;
    const target = deleteTarget;
    setDeleteTarget(null);

    const token =
      accessTokenRef.current ?? (await supabase.auth.getSession()).data.session?.access_token;
    const res = await deleteMoodboard(target.id, target.title, getActiveActorName(), token);
    if (res.success) {
      setFeedback({
        text: `« ${target.title} » retiré de la liste.`,
        type: 'success',
      });
      await loadOverview(false);
    } else {
      setFeedback({ text: res.error || 'Suppression impossible.', type: 'error' });
    }
  }

  async function handleSaveFolder(e: React.FormEvent) {
    e.preventDefault();
    if (isSavingFolder) return;
    setIsSavingFolder(true);
    setFeedback(null);

    const token =
      accessTokenRef.current ?? (await supabase.auth.getSession()).data.session?.access_token;
    const res = await saveMoodboardsFolderUrl(folderUrlInput, getActiveActorName(), token);

    if (res.success) {
      setShowFolderModal(false);
      setFeedback({ text: 'Dossier Google Drive enregistré.', type: 'success' });
      await loadOverview(true);
    } else {
      setFeedback({ text: res.error || 'Impossible d’enregistrer le dossier.', type: 'error' });
    }
    setIsSavingFolder(false);
  }

  const poolBadgeClass =
    availableCount === 0
      ? 'bg-red-500/15 border-red-500/40 text-red-300'
      : availableCount <= 3
        ? 'bg-amber-500/15 border-amber-500/40 text-amber-300'
        : 'bg-z-blue/10 border-z-blue/30 text-z-blue';

  return (
    <div className="max-w-[1600px] mx-auto p-2 sm:p-4 h-[calc(100vh-4.5rem)] flex flex-col gap-3">
      {feedback && (
        <Toast
          type={feedback.type}
          message={feedback.text}
          onClose={() => setFeedback(null)}
        />
      )}

      {(missingTable || (driveError && !missingFolderConfig)) && (
        <div className="p-4 rounded-xl bg-amber-500/10 border border-amber-500/30 text-xs space-y-2 shrink-0">
          <p className="font-sub font-bold uppercase tracking-wider text-amber-300 flex items-center gap-2">
            <AlertTriangle size={14} />
            Configuration requise pour les Moodboards
          </p>
          {missingTable && (
            <p className="text-z-text/85">
              Exécutez le script SQL de création de la table <code className="text-white">moodboards</code> dans Supabase SQL Editor.
            </p>
          )}
          {driveError && !missingFolderConfig && (
            <p className="text-red-300">{driveError}</p>
          )}
        </div>
      )}

      {!isLoading && missingFolderConfig ? (
        /* ÉCRAN D'INITIALISATION : SAISIE DE L'URL DU DOSSIER DRIVE AVANT DE CONTINUER */
        <div className="flex-1 flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveFolder}
            className="w-full max-w-xl rounded-2xl bg-z-card border border-z-blue/35 shadow-2xl p-6 sm:p-8 space-y-5"
          >
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-xl bg-z-blue/15 border border-z-blue/35 flex items-center justify-center text-z-blue shrink-0">
                <FolderOpen size={22} />
              </div>
              <div>
                <span className="font-sub text-[10px] font-bold uppercase tracking-[0.25em] text-z-blue">
                  Première configuration
                </span>
                <h1 className="font-display font-bold text-xl sm:text-2xl uppercase tracking-wide text-white">
                  Lier votre dossier Google Drive
                </h1>
              </div>
            </div>

            <div className="p-4 rounded-xl bg-z-bg border border-z-border space-y-2.5 text-xs text-z-text/85 leading-relaxed">
              <p className="font-semibold text-white">Comment récupérer l&apos;URL en 3 étapes :</p>
              <ol className="list-decimal pl-4 space-y-1.5 text-z-muted">
                <li>
                  Dans <strong className="text-white">Google Drive</strong>, créez un nouveau dossier dédié (par exemple{' '}
                  <code className="text-z-blue">Moodboard</code>) et créez-y quelques Google Docs vides (qui serviront de réserve).
                </li>
                <li>
                  Partagez ce dossier en <strong className="text-white">Éditeur</strong> avec l&apos;équipe, et en{' '}
                  <strong className="text-white">Lecteur</strong> avec le compte de service Google du site.
                </li>
                <li>
                  <strong className="text-white">Ouvrez ce dossier</strong> dans Google Drive, puis{' '}
                  <strong className="text-white">copiez simplement l&apos;URL</strong> affichée dans la barre d&apos;adresse de votre navigateur (ex.{' '}
                  <code className="text-white/80">https://drive.google.com/drive/folders/1AbC...</code>).
                </li>
              </ol>
            </div>

            <div className="space-y-1.5">
              <label className="text-[10px] uppercase font-bold tracking-widest text-z-muted block">
                URL du dossier Google Drive *
              </label>
              <input
                type="text"
                required
                autoFocus
                value={folderUrlInput}
                onChange={(e) => setFolderUrlInput(e.target.value)}
                placeholder="https://drive.google.com/drive/folders/..."
                className="w-full bg-z-bg border border-z-border rounded-xl px-3.5 py-2.5 text-sm text-white placeholder:text-z-muted/50 focus:border-z-blue focus:outline-none"
              />
            </div>

            <button
              type="submit"
              disabled={isSavingFolder}
              className="w-full btn-blue py-3 px-5 rounded-xl text-xs font-bold uppercase tracking-widest inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
            >
              {isSavingFolder && <Loader2 size={14} className="animate-spin" />}
              Enregistrer et continuer
            </button>
          </form>
        </div>
      ) : (
        /* CONTENEUR PRINCIPAL TYPE CHATGPT */
        <div className="flex-1 min-h-0 flex flex-col lg:flex-row gap-3">
        {/* BARRE LATÉRALE GAUCHE : LISTE DES MOODBOARDS + POOL */}
        <aside className="w-full lg:w-72 xl:w-80 shrink-0 bg-z-card border border-z-border rounded-2xl p-3 flex flex-col gap-3 max-h-[300px] lg:max-h-none">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <FileText size={16} className="text-z-blue shrink-0" />
              <h1 className="font-display font-bold text-base uppercase tracking-wide text-white truncate">
                Moodboards
              </h1>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <span
                className={`px-2 py-0.5 rounded-md border text-[10px] font-mono font-bold ${poolBadgeClass}`}
                title="Nombre de Google Docs vierges restants dans le dossier Drive"
              >
                {availableCount} vierge{availableCount > 1 ? 's' : ''}
              </span>
              <button
                type="button"
                onClick={() => void loadOverview(true)}
                disabled={isRefreshing}
                title="Actualiser le stock Drive"
                className="p-1.5 rounded-lg border border-z-border bg-z-bg text-z-muted hover:text-white cursor-pointer transition-colors"
              >
                <RefreshCw size={12} className={isRefreshing ? 'animate-spin' : ''} />
              </button>
              <button
                type="button"
                onClick={() => setShowFolderModal(true)}
                title="Changer le dossier Google Drive"
                aria-label="Configurer le dossier Google Drive"
                className="p-1.5 rounded-lg border border-z-border bg-z-bg text-z-muted hover:text-white cursor-pointer transition-colors"
              >
                <Settings size={12} />
              </button>
            </div>
          </div>

          <button
            type="button"
            disabled={missingFolderConfig || missingTable || availableCount === 0}
            onClick={() => {
              setNewTitle('');
              setShowCreateModal(true);
            }}
            className="w-full btn-blue py-2.5 px-3 rounded-xl text-xs font-bold uppercase tracking-widest inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-45 disabled:pointer-events-none"
          >
            <Plus size={14} />
            Nouveau moodboard
          </button>

          <div className="relative">
            <Search
              size={13}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-z-muted pointer-events-none"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filtrer..."
              className="w-full bg-z-bg border border-z-border rounded-lg py-1.5 pl-8 pr-2.5 text-xs text-white placeholder:text-z-muted/50 focus:border-z-blue focus:outline-none"
            />
          </div>

          <div className="flex-1 min-h-0 overflow-y-auto custom-scrollbar space-y-1 pr-0.5">
            {isLoading ? (
              Array.from({ length: 5 }).map((_, idx) => (
                <div key={idx} className="h-11 rounded-xl bg-white/5 animate-pulse" />
              ))
            ) : filteredMoodboards.length === 0 ? (
              <p className="text-xs text-z-muted/75 text-center py-8 px-2">
                {moodboards.length === 0
                  ? 'Aucun moodboard créé. Cliquez sur « Nouveau moodboard » pour démarrer.'
                  : 'Aucun résultat pour cette recherche.'}
              </p>
            ) : (
              filteredMoodboards.map((m) => {
                const isActive = m.id === activeMoodboard?.id;
                const isRenaming = renamingId === m.id;

                return (
                  <div
                    key={m.id}
                    className={`group rounded-xl border px-3 py-2 transition-colors ${
                      isActive
                        ? 'bg-z-blue/15 border-z-blue/50 text-white'
                        : 'bg-transparent border-transparent hover:bg-white/[0.04] text-z-text'
                    }`}
                  >
                    {isRenaming ? (
                      <div className="flex items-center gap-1">
                        <input
                          type="text"
                          autoFocus
                          value={renameValue}
                          onChange={(e) => setRenameValue(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') void handleSaveRename(m.id);
                            if (e.key === 'Escape') setRenamingId(null);
                          }}
                          className="flex-1 min-w-0 bg-z-bg border border-z-blue rounded px-2 py-1 text-xs text-white focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => void handleSaveRename(m.id)}
                          className="p-1 text-emerald-400 hover:text-emerald-300 cursor-pointer"
                        >
                          <Check size={13} />
                        </button>
                        <button
                          type="button"
                          onClick={() => setRenamingId(null)}
                          className="p-1 text-z-muted hover:text-white cursor-pointer"
                        >
                          <X size={13} />
                        </button>
                      </div>
                    ) : (
                      <div className="flex items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => setSelectedId(m.id)}
                          className="flex-1 min-w-0 text-left cursor-pointer"
                        >
                          <p className="text-xs font-semibold truncate">{m.title}</p>
                          <p className="text-[10px] text-z-muted truncate">
                            {m.created_by} · {formatShortDate(m.updated_at)}
                          </p>
                        </button>

                        <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              setRenamingId(m.id);
                              setRenameValue(m.title);
                            }}
                            title="Renommer"
                            className="p-1 rounded text-z-muted hover:text-white cursor-pointer"
                          >
                            <Edit3 size={12} />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(m)}
                            title="Retirer de la liste"
                            className="p-1 rounded text-red-400/80 hover:text-red-400 cursor-pointer"
                          >
                            <Trash2 size={12} />
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </aside>

        {/* ZONE PRINCIPALE DROITE : ÉDITEUR GOOGLE DOCS INTÉGRÉ */}
        <section className="flex-1 min-w-0 min-h-[420px] bg-z-card border border-z-border rounded-2xl overflow-hidden flex flex-col shadow-2xl">
          {activeMoodboard ? (
            <>
              <div className="px-4 py-2.5 border-b border-z-border bg-white/[0.02] flex flex-wrap items-center justify-between gap-2 shrink-0">
                <div className="min-w-0">
                  <h2 className="font-display font-bold text-sm sm:text-base uppercase tracking-wide text-white truncate">
                    {activeMoodboard.title}
                  </h2>
                  <p className="text-[10px] text-z-muted">
                    Créé par {activeMoodboard.created_by} · Enregistrement temps réel sur Google Drive
                  </p>
                </div>

                <a
                  href={`https://docs.google.com/document/d/${activeMoodboard.drive_file_id}/edit`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-z-border bg-z-bg hover:border-z-blue/50 text-[11px] font-medium text-z-muted hover:text-white transition-colors shrink-0"
                >
                  <ExternalLink size={12} className="text-z-blue" />
                  Ouvrir dans Google Docs
                </a>
              </div>

              <iframe
                key={activeMoodboard.drive_file_id}
                src={`https://docs.google.com/document/d/${activeMoodboard.drive_file_id}/edit?embedded=true`}
                title={activeMoodboard.title}
                className="w-full flex-1 border-0 bg-white"
                allow="clipboard-read; clipboard-write"
              />
            </>
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center p-8 text-center space-y-3">
              <FileText size={44} className="text-z-muted/30" />
              <div className="space-y-1 max-w-sm">
                <p className="font-display font-bold text-base uppercase tracking-wide text-white">
                  Sélectionnez ou créez un moodboard
                </p>
                <p className="text-xs text-z-muted">
                  Chaque nouveau moodboard utilise automatiquement un Google Doc vierge de votre dossier Drive partagé.
                </p>
              </div>
            </div>
          )}
        </section>
      </div>
      )}

      {/* MODALE CRÉATION MOODBOARD */}
      {showCreateModal && (
        <div
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-start justify-center p-4 pt-16 overflow-y-auto"
          role="dialog"
          aria-modal="true"
          aria-label="Nouveau moodboard"
        >
          <form
            onSubmit={handleCreate}
            className="w-full max-w-md rounded-2xl bg-z-card border border-z-blue/35 shadow-2xl overflow-hidden"
          >
            <div className="px-5 py-3.5 border-b border-z-border flex items-center justify-between bg-white/[0.02]">
              <h2 className="font-sub text-xs font-bold uppercase tracking-[0.2em] text-white flex items-center gap-2">
                <FileText size={14} className="text-z-blue" />
                Nouveau moodboard
              </h2>
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                className="p-1.5 rounded-lg text-z-muted hover:text-white cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>

            <div className="p-5 space-y-3">
              <div className="space-y-1">
                <label className="text-[10px] uppercase font-bold tracking-widest text-z-muted block">
                  Nom du moodboard / projet *
                </label>
                <input
                  type="text"
                  required
                  autoFocus
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  placeholder="Ex : Clip Rap — Ambiance Néon"
                  className="w-full bg-z-bg border border-z-border rounded-lg px-3 py-2 text-sm text-white focus:border-z-blue focus:outline-none"
                />
              </div>
              <p className="text-[11px] text-z-muted">
                Un Google Doc vierge du stock ({availableCount} disponible{availableCount > 1 ? 's' : ''}) lui sera automatiquement attribué.
              </p>
            </div>

            <div className="px-5 py-3.5 border-t border-z-border bg-white/[0.02] flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                className="px-4 py-2 rounded-lg bg-white/5 text-xs font-bold uppercase tracking-widest text-z-muted hover:text-white cursor-pointer"
              >
                Annuler
              </button>
              <button
                type="submit"
                disabled={isCreating}
                className="btn-blue px-5 py-2 rounded-lg text-xs font-bold uppercase tracking-widest inline-flex items-center gap-2 cursor-pointer disabled:opacity-60"
              >
                {isCreating && <Loader2 size={14} className="animate-spin" />}
                Créer
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODALE DOSSIER GOOGLE DRIVE */}
      {showFolderModal && (
        <div
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-start justify-center p-4 pt-16 overflow-y-auto"
          role="dialog"
          aria-modal="true"
          aria-label="Dossier Google Drive Moodboards"
        >
          <form
            onSubmit={handleSaveFolder}
            className="w-full max-w-lg rounded-2xl bg-z-card border border-z-blue/35 shadow-2xl overflow-hidden"
          >
            <div className="px-5 py-3.5 border-b border-z-border flex items-center justify-between bg-white/[0.02]">
              <h2 className="font-sub text-xs font-bold uppercase tracking-[0.2em] text-white flex items-center gap-2">
                <FolderOpen size={14} className="text-z-blue" />
                Dossier Google Drive Moodboards
              </h2>
              <button
                type="button"
                onClick={() => setShowFolderModal(false)}
                className="p-1.5 rounded-lg text-z-muted hover:text-white cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>

            <div className="p-5 space-y-3">
              <div className="space-y-1">
                <label className="text-[10px] uppercase font-bold tracking-widest text-z-muted block">
                  URL ou ID du dossier Drive partagé
                </label>
                <input
                  type="text"
                  required
                  value={folderUrlInput}
                  onChange={(e) => setFolderUrlInput(e.target.value)}
                  placeholder="https://drive.google.com/drive/folders/..."
                  className="w-full bg-z-bg border border-z-border rounded-lg px-3 py-2 text-sm text-white focus:border-z-blue focus:outline-none"
                />
              </div>
              <p className="text-[11px] text-z-muted">
                Partagez ce dossier en lecture avec votre compte de service Drive et en édition avec l&apos;équipe (Morgan, Axel, Gabin).
              </p>
            </div>

            <div className="px-5 py-3.5 border-t border-z-border bg-white/[0.02] flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowFolderModal(false)}
                className="px-4 py-2 rounded-lg bg-white/5 text-xs font-bold uppercase tracking-widest text-z-muted hover:text-white cursor-pointer"
              >
                Annuler
              </button>
              <button
                type="submit"
                disabled={isSavingFolder}
                className="btn-blue px-5 py-2 rounded-lg text-xs font-bold uppercase tracking-widest inline-flex items-center gap-2 cursor-pointer disabled:opacity-60"
              >
                {isSavingFolder && <Loader2 size={14} className="animate-spin" />}
                Enregistrer
              </button>
            </div>
          </form>
        </div>
      )}

      <ConfirmModal
        isOpen={Boolean(deleteTarget)}
        title={
          deleteTarget
            ? `Retirer « ${deleteTarget.title} » de la liste ?`
            : 'Retirer ce moodboard ?'
        }
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
