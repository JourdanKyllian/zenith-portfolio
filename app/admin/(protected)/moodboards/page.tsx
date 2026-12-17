'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  FileText,
  Plus,
  Search,
  Edit3,
  Trash2,
  Loader2,
  X,
  Check,
  RefreshCw,
  ChevronDown,
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import Toast from '@/components/ui/Toast';
import ConfirmModal from '@/components/ui/ConfirmModal';
import { getActiveActorName } from '@/components/admin/AdminProfileSelector';
import MoodboardDocumentEditor from '@/components/admin/MoodboardDocumentEditor';
import {
  getMoodboards,
  createMoodboard,
  updateMoodboardContent,
  updateMoodboardClient,
  renameMoodboard,
  deleteMoodboard,
  type MoodboardItem,
  type MoodboardClientOption,
} from '@/app/actions/moodboards';

function formatDateShort(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit' });
}

function normalizeSearch(str: string): string {
  return str
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

interface SearchableClientSelectProps {
  clients: MoodboardClientOption[];
  value: string;
  onChange: (nextValue: string) => void;
  emptyLabel: string;
  buttonClassName?: string;
  align?: 'left' | 'right';
}

/**
 * Liste déroulante filtrable stricte pour associer un client existant à une moodboard.
 */
function SearchableClientSelect({
  clients,
  value,
  onChange,
  emptyLabel,
  buttonClassName = '',
  align = 'left',
}: SearchableClientSelectProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    inputRef.current?.focus();

    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
        setQuery('');
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
        setQuery('');
      }
    };

    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  const q = normalizeSearch(query.trim());
  const options = useMemo(
    () =>
      clients
        .map((c) => (c.company ? `${c.name} (${c.company})` : c.name))
        .filter((label) => !q || normalizeSearch(label).includes(q)),
    [clients, q]
  );

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() =>
          setOpen((prev) => {
            if (prev) setQuery('');
            return !prev;
          })
        }
        aria-expanded={open}
        aria-haspopup="listbox"
        className={`flex items-center justify-between gap-2 text-left cursor-pointer transition-colors ${buttonClassName}`}
      >
        <span className="truncate">{value || emptyLabel}</span>
        <ChevronDown
          size={13}
          className={`shrink-0 text-z-muted transition-transform duration-200 ${
            open ? 'rotate-180 text-z-blue' : ''
          }`}
        />
      </button>

      {open && (
        <div
          className={`absolute ${
            align === 'right' ? 'right-0' : 'left-0'
          } top-full mt-1.5 z-50 w-72 max-w-[85vw] rounded-xl bg-z-card border border-z-blue/40 shadow-2xl overflow-hidden`}
        >
          <div className="p-2 border-b border-z-border bg-z-bg/80">
            <div className="relative">
              <Search
                size={12}
                className="absolute left-2.5 top-1/2 -translate-y-1/2 text-z-muted pointer-events-none"
              />
              <input
                ref={inputRef}
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Rechercher un client..."
                className="w-full bg-z-bg border border-z-border rounded-lg pl-7 pr-2.5 py-1.5 text-xs text-white placeholder:text-z-muted/60 focus:border-z-blue focus:outline-none"
              />
            </div>
          </div>

          <div
            role="listbox"
            className="max-h-60 overflow-y-auto custom-scrollbar p-1.5 space-y-0.5"
          >
            <button
              type="button"
              role="option"
              aria-selected={value === ''}
              onClick={() => {
                onChange('');
                setOpen(false);
                setQuery('');
              }}
              className={`w-full text-left px-2.5 py-1.5 rounded-lg text-xs flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                value === ''
                  ? 'bg-z-blue text-white font-semibold'
                  : 'text-z-muted hover:bg-white/[0.06] hover:text-white'
              }`}
            >
              <span className="truncate">{emptyLabel}</span>
              {value === '' && <Check size={12} className="shrink-0" />}
            </button>

            {options.length === 0 ? (
              <p className="px-2.5 py-3 text-center text-[11px] text-z-muted">
                Aucun client trouvé pour « {query.trim()} ».
              </p>
            ) : (
              options.map((label) => {
                const isSelected = value === label;
                return (
                  <button
                    key={label}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    onClick={() => {
                      onChange(label);
                      setOpen(false);
                      setQuery('');
                    }}
                    className={`w-full text-left px-2.5 py-1.5 rounded-lg text-xs flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-z-blue text-white font-semibold'
                        : 'text-z-text/85 hover:bg-white/[0.06] hover:text-white'
                    }`}
                  >
                    <span className="truncate">{label}</span>
                    {isSelected && <Check size={12} className="shrink-0" />}
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}

/**
 * Espace Moodboards interne (type prise de notes / traitement de texte) :
 * liste latérale à gauche (création, filtre, renommage, suppression)
 * et feuille blanche fixe avec éditeur riche complet à droite.
 */
export default function AdminMoodboardsPage() {
  const [moodboards, setMoodboards] = useState<MoodboardItem[]>([]);
  const [clients, setClients] = useState<MoodboardClientOption[]>([]);
  const [activeId, setActiveId] = useState<number | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [missingTable, setMissingTable] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [feedback, setFeedback] = useState<{ text: string; type: 'success' | 'error' } | null>(null);

  const [saveState, setSaveState] = useState<'saved' | 'saving' | 'dirty'>('saved');

  // Modale création
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newClientName, setNewClientName] = useState('');
  const [isCreating, setIsCreating] = useState(false);

  // Renommage inline
  const [renamingId, setRenamingId] = useState<number | null>(null);
  const [renameValue, setRenameValue] = useState('');

  const [deleteTarget, setDeleteTarget] = useState<MoodboardItem | null>(null);

  const accessTokenRef = useRef<string | null>(null);
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const loadMoodboards = useCallback(async (selectId?: number, withSpinner = false) => {
    if (withSpinner) setIsLoading(true);
    const token =
      accessTokenRef.current ??
      (await supabase.auth.getSession()).data.session?.access_token ??
      null;
    accessTokenRef.current = token;

    const res = await getMoodboards(token);
    if (res.missingTable) {
      setMissingTable(true);
      setMoodboards([]);
      setIsLoading(false);
      return;
    }
    setMissingTable(false);
    if (res.error) {
      setFeedback({ text: res.error, type: 'error' });
    }
    setMoodboards(res.moodboards);
    setClients(res.clients);

    if (selectId) {
      setActiveId(selectId);
    } else {
      setActiveId((prev) =>
        prev && res.moodboards.some((m) => m.id === prev)
          ? prev
          : res.moodboards[0]?.id ?? null
      );
    }
    setIsLoading(false);
  }, []);

  useEffect(() => {
    const id = requestAnimationFrame(() => {
      void loadMoodboards();
    });
    return () => cancelAnimationFrame(id);
  }, [loadMoodboards]);

  useEffect(() => {
    return () => {
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    };
  }, []);

  const filteredMoodboards = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return moodboards;
    return moodboards.filter(
      (m) =>
        m.title.toLowerCase().includes(q) ||
        m.created_by.toLowerCase().includes(q) ||
        (m.client_name ? m.client_name.toLowerCase().includes(q) : false)
    );
  }, [moodboards, searchQuery]);

  const activeMoodboard = useMemo(
    () => moodboards.find((m) => m.id === activeId) ?? null,
    [moodboards, activeId]
  );

  const handleContentChange = useCallback(
    (moodboardId: number, nextHtml: string) => {
      setMoodboards((prev) =>
        prev.map((m) => (m.id === moodboardId ? { ...m, content_html: nextHtml } : m))
      );
      setSaveState('dirty');

      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
      saveTimerRef.current = setTimeout(async () => {
        setSaveState('saving');
        const token =
          accessTokenRef.current ??
          (await supabase.auth.getSession()).data.session?.access_token ??
          null;
        const res = await updateMoodboardContent(moodboardId, nextHtml, token);
        if (res.success) {
          setSaveState('saved');
          if (res.updated_at) {
            setMoodboards((prev) =>
              prev.map((m) =>
                m.id === moodboardId ? { ...m, updated_at: res.updated_at! } : m
              )
            );
          }
        } else {
          setSaveState('dirty');
          setFeedback({
            text: res.error || 'Erreur lors de la sauvegarde.',
            type: 'error',
          });
        }
      }, 700);
    },
    []
  );

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    if (isCreating) return;
    setIsCreating(true);
    setFeedback(null);

    const token =
      accessTokenRef.current ??
      (await supabase.auth.getSession()).data.session?.access_token ??
      null;

    const res = await createMoodboard(
      {
        title: newTitle,
        client_name: newClientName || null,
        actor: getActiveActorName(),
      },
      token
    );

    if (res.success && res.moodboard) {
      setShowCreateModal(false);
      setNewTitle('');
      setNewClientName('');
      setFeedback({ text: `Compte-rendu « ${res.moodboard.title} » créé.`, type: 'success' });
      await loadMoodboards(res.moodboard.id);
    } else {
      setFeedback({ text: res.error || 'Création impossible.', type: 'error' });
    }
    setIsCreating(false);
  }

  async function handleClientChange(moodboardId: number, clientName: string) {
    const normalized = clientName.trim() || null;
    setMoodboards((prev) =>
      prev.map((m) => (m.id === moodboardId ? { ...m, client_name: normalized } : m))
    );
    const token =
      accessTokenRef.current ??
      (await supabase.auth.getSession()).data.session?.access_token ??
      null;
    const res = await updateMoodboardClient(moodboardId, normalized, token);
    if (!res.success) {
      setFeedback({
        text: res.error || 'Impossible de lier le client.',
        type: 'error',
      });
    }
  }

  async function handleRenameSubmit(m: MoodboardItem) {
    const trimmed = renameValue.trim();
    setRenamingId(null);
    if (!trimmed || trimmed === m.title) return;

    const token =
      accessTokenRef.current ??
      (await supabase.auth.getSession()).data.session?.access_token ??
      null;
    const res = await renameMoodboard(m.id, trimmed, getActiveActorName(), token);
    if (res.success) {
      setMoodboards((prev) =>
        prev.map((item) => (item.id === m.id ? { ...item, title: trimmed } : item))
      );
    } else {
      setFeedback({ text: res.error || 'Renommage impossible.', type: 'error' });
    }
  }

  async function handleConfirmDelete() {
    if (!deleteTarget) return;
    const target = deleteTarget;
    setDeleteTarget(null);

    const token =
      accessTokenRef.current ??
      (await supabase.auth.getSession()).data.session?.access_token ??
      null;
    const res = await deleteMoodboard(target.id, target.title, getActiveActorName(), token);
    if (res.success) {
      setFeedback({ text: `Compte-rendu « ${target.title} » supprimé.`, type: 'success' });
      await loadMoodboards();
    } else {
      setFeedback({ text: res.error || 'Suppression impossible.', type: 'error' });
    }
  }

  return (
    <div className="max-w-7xl mx-auto p-2 sm:p-4 h-[calc(100vh-5.5rem)] md:h-[calc(100vh-2rem)] flex flex-col gap-3">
      {feedback && (
        <Toast
          type={feedback.type}
          message={feedback.text}
          onClose={() => setFeedback(null)}
        />
      )}

      {missingTable && (
        <div className="p-4 rounded-xl bg-amber-500/10 border border-amber-500/30 space-y-1.5 shrink-0">
          <p className="font-sub text-xs font-bold uppercase tracking-wider text-amber-400">
            Colonne content_html ou client_name manquante dans Supabase
          </p>
          <p className="text-xs text-z-text/80">
            Exécutez <code className="text-white">ALTER TABLE public.moodboards ADD COLUMN IF NOT EXISTS content_html TEXT NOT NULL DEFAULT &apos;&apos;, ADD COLUMN IF NOT EXISTS client_name TEXT;</code> dans Supabase SQL Editor.
          </p>
        </div>
      )}

      {/* CONTENEUR PRINCIPAL TYPE CHATGPT */}
      <div className="flex-1 min-h-0 flex flex-col lg:flex-row gap-3">
        {/* SIDEBAR GAUCHE : LISTE DES MOODBOARDS */}
        <aside className="w-full lg:w-72 shrink-0 bg-z-card border border-z-border rounded-2xl flex flex-col overflow-hidden max-h-60 lg:max-h-none">
          <div className="p-3.5 border-b border-z-border space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <FileText size={16} className="text-z-blue shrink-0" />
                <h1 className="font-display font-bold text-base uppercase tracking-wide text-white truncate">
                  Comptes-rendus
                </h1>
              </div>

              <button
                type="button"
                onClick={() => void loadMoodboards(activeId ?? undefined, true)}
                title="Actualiser"
                className="p-1.5 rounded-lg text-z-muted hover:text-white hover:bg-white/5 cursor-pointer"
              >
                <RefreshCw size={13} className={isLoading ? 'animate-spin' : ''} />
              </button>
            </div>

            <button
              type="button"
              disabled={missingTable}
              onClick={() => {
                setNewTitle('');
                setNewClientName('');
                setShowCreateModal(true);
              }}
              className="w-full btn-blue py-2 px-3 rounded-xl text-[11px] font-bold uppercase tracking-widest inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <Plus size={14} />
              Nouveau compte-rendu
            </button>

            <div className="relative">
              <Search
                size={13}
                className="absolute left-2.5 top-1/2 -translate-y-1/2 text-z-muted pointer-events-none"
              />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Filtrer..."
                className="w-full bg-z-bg border border-z-border rounded-lg py-1.5 pl-8 pr-2.5 text-xs text-white placeholder:text-z-muted/50 focus:border-z-blue focus:outline-none"
              />
            </div>
          </div>

          {/* Liste des moodboards */}
          <div className="flex-1 overflow-y-auto custom-scrollbar p-2 space-y-1">
            {isLoading ? (
              Array.from({ length: 4 }).map((_, idx) => (
                <div key={idx} className="h-11 rounded-xl bg-white/5 animate-pulse" />
              ))
            ) : filteredMoodboards.length === 0 ? (
              <div className="p-5 text-center space-y-2">
                <p className="text-xs text-z-muted">
                  {moodboards.length === 0
                    ? 'Aucun compte-rendu pour le moment.'
                    : 'Aucun résultat pour ce filtre.'}
                </p>
              </div>
            ) : (
              filteredMoodboards.map((m) => {
                const isActive = activeMoodboard?.id === m.id;
                const isRenaming = renamingId === m.id;
                return (
                  <div
                    key={m.id}
                    className={`group rounded-xl border transition-colors ${
                      isActive
                        ? 'bg-z-blue/15 border-z-blue/40 text-white'
                        : 'bg-transparent border-transparent hover:bg-white/[0.04] text-z-text/80'
                    }`}
                  >
                    {isRenaming ? (
                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          void handleRenameSubmit(m);
                        }}
                        className="p-1.5 flex items-center gap-1"
                      >
                        <input
                          type="text"
                          autoFocus
                          value={renameValue}
                          onChange={(e) => setRenameValue(e.target.value)}
                          onBlur={() => void handleRenameSubmit(m)}
                          className="flex-1 min-w-0 bg-z-bg border border-z-blue rounded-lg px-2 py-1 text-xs text-white focus:outline-none"
                        />
                        <button
                          type="submit"
                          className="p-1 text-z-blue hover:text-white cursor-pointer"
                        >
                          <Check size={13} />
                        </button>
                      </form>
                    ) : (
                      <div className="flex items-center gap-1.5 px-2.5 py-2">
                        <button
                          type="button"
                          onClick={() => setActiveId(m.id)}
                          className="flex-1 min-w-0 text-left cursor-pointer"
                        >
                          <p className="text-xs font-semibold truncate">{m.title}</p>
                          <p className="text-[10px] text-z-muted truncate">
                            {m.client_name ? `${m.client_name} · ` : ''}
                            {m.created_by} · {formatDateShort(m.updated_at)}
                          </p>
                        </button>

                        <div className="flex items-center gap-0.5 opacity-100 lg:opacity-0 lg:group-hover:opacity-100 transition-opacity shrink-0">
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
                            title="Supprimer"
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

        {/* ZONE PRINCIPALE DROITE : PAGE BLANCHE TYPE TRAITEMENT DE TEXTE */}
        <section className="flex-1 min-w-0 min-h-[420px] bg-z-card border border-z-border rounded-2xl overflow-hidden flex flex-col shadow-2xl">
          {isLoading ? (
            <div className="flex-1 min-h-0 flex flex-col animate-pulse">
              {/* Header skeleton */}
              <div className="px-4 py-2.5 border-b border-z-border bg-white/[0.02] flex items-center justify-between gap-3 shrink-0">
                <div className="space-y-1.5">
                  <div className="h-4 w-44 bg-white/15 rounded" />
                  <div className="h-2.5 w-32 bg-white/10 rounded" />
                </div>
                <div className="flex items-center gap-2">
                  <div className="h-7 w-[190px] bg-white/10 rounded-lg" />
                  <div className="h-6 w-20 bg-emerald-500/15 rounded-full" />
                </div>
              </div>

              {/* Toolbar skeleton */}
              <div className="px-3 py-2 border-b border-z-border bg-z-card/90 flex items-center justify-between gap-2 shrink-0">
                <div className="flex items-center gap-1.5">
                  <div className="h-6 w-14 bg-white/10 rounded-lg" />
                  <div className="h-6 w-12 bg-white/10 rounded-lg" />
                  <div className="h-6 w-28 bg-white/10 rounded-lg" />
                  <div className="h-6 w-24 bg-white/10 rounded-lg hidden sm:block" />
                </div>
                <div className="flex items-center gap-1.5">
                  <div className="h-6 w-20 bg-white/10 rounded-lg" />
                  <div className="h-6 w-14 bg-white/10 rounded-lg" />
                </div>
              </div>

              {/* A4 sheet skeleton */}
              <div className="flex-1 min-h-0 overflow-hidden bg-[#0C101B] p-4 sm:p-8 flex justify-center">
                <div className="w-full max-w-[794px] bg-white/[0.04] border border-white/10 rounded-xl p-7 sm:p-12 space-y-6">
                  <div className="pb-4 border-b border-white/10 flex items-center justify-between">
                    <div className="h-7 w-28 bg-z-blue/20 rounded" />
                    <div className="h-5 w-32 bg-white/10 rounded" />
                  </div>
                  <div className="space-y-3">
                    <div className="h-4 w-3/4 bg-white/10 rounded" />
                    <div className="h-4 w-full bg-white/10 rounded" />
                    <div className="h-4 w-5/6 bg-white/10 rounded" />
                    <div className="h-4 w-2/3 bg-white/10 rounded" />
                  </div>
                  <div className="space-y-3 pt-4">
                    <div className="h-4 w-1/2 bg-white/10 rounded" />
                    <div className="h-4 w-11/12 bg-white/10 rounded" />
                    <div className="h-4 w-4/5 bg-white/10 rounded" />
                  </div>
                </div>
              </div>
            </div>
          ) : activeMoodboard ? (
            <>
              <div className="px-4 py-2.5 border-b border-z-border bg-white/[0.02] flex flex-wrap items-center justify-between gap-2 shrink-0">
                <div className="min-w-0">
                  <h2 className="font-display font-bold text-sm sm:text-base uppercase tracking-wide text-white truncate">
                    {activeMoodboard.title}
                  </h2>
                  <p className="text-[10px] text-z-muted">
                    Créé par {activeMoodboard.created_by} · Sauvegarde automatique
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <SearchableClientSelect
                    clients={clients}
                    value={activeMoodboard.client_name ?? ''}
                    onChange={(next) => void handleClientChange(activeMoodboard.id, next)}
                    emptyLabel="Aucun client lié"
                    align="right"
                    buttonClassName="bg-z-bg border border-z-border hover:border-z-blue/50 rounded-lg px-2.5 py-1 text-[11px] text-white focus:border-z-blue focus:outline-none w-[190px]"
                  />

                  <span
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-sub font-bold uppercase tracking-wider border shrink-0 ${
                      saveState === 'saving'
                        ? 'bg-z-blue/15 border-z-blue/40 text-z-blue'
                        : saveState === 'dirty'
                          ? 'bg-amber-500/15 border-amber-500/40 text-amber-300'
                          : 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                    }`}
                  >
                    {saveState === 'saving' && <Loader2 size={10} className="animate-spin" />}
                    {saveState === 'saving'
                      ? 'Enregistrement…'
                      : saveState === 'dirty'
                        ? 'Modification…'
                        : 'Enregistré'}
                  </span>
                </div>
              </div>

              <MoodboardDocumentEditor
                key={activeMoodboard.id}
                title={activeMoodboard.title}
                initialHtml={activeMoodboard.content_html}
                clientName={activeMoodboard.client_name}
                onChange={(html) => handleContentChange(activeMoodboard.id, html)}
              />
            </>
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center p-8 text-center space-y-3">
              <FileText size={44} className="text-z-muted/30" />
              <div className="space-y-1 max-w-sm">
                <p className="font-display font-bold text-base uppercase tracking-wide text-white">
                  Sélectionnez ou créez un compte-rendu
                </p>
                <p className="text-xs text-z-muted">
                  Rédigez vos comptes-rendus, briefs créatifs et notes de tournage sur une page blanche structurée.
                </p>
              </div>
            </div>
          )}
        </section>
      </div>

      {/* MODALE CRÉATION MOODBOARD */}
      {showCreateModal && (
        <div
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-start justify-center p-4 pt-16 overflow-y-auto"
          role="dialog"
          aria-modal="true"
          aria-label="Nouveau compte-rendu"
        >
          <form
            onSubmit={handleCreate}
            className="w-full max-w-md rounded-2xl bg-z-card border border-z-blue/35 shadow-2xl overflow-hidden"
          >
            <div className="px-5 py-3.5 border-b border-z-border flex items-center justify-between bg-white/[0.02]">
              <h2 className="font-sub text-xs font-bold uppercase tracking-[0.2em] text-white flex items-center gap-2">
                <FileText size={14} className="text-z-blue" />
                Nouveau compte-rendu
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
                  Nom du compte-rendu / projet *
                </label>
                <input
                  type="text"
                  required
                  autoFocus
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  placeholder="Ex : Compte-rendu — Tournage Châlons"
                  className="w-full bg-z-bg border border-z-border rounded-lg px-3 py-2 text-sm text-white focus:border-z-blue focus:outline-none"
                />
              </div>
              <div className="space-y-1">
                <label className="text-[10px] uppercase font-bold tracking-widest text-z-muted block">
                  Client associé (optionnel)
                </label>
                <SearchableClientSelect
                  clients={clients}
                  value={newClientName}
                  onChange={setNewClientName}
                  emptyLabel="Aucun client (compte-rendu général)"
                  buttonClassName="w-full bg-z-bg border border-z-border hover:border-z-blue/50 rounded-lg px-3 py-2 text-sm text-white focus:border-z-blue focus:outline-none"
                />
              </div>
              <p className="text-[11px] text-z-muted leading-relaxed">
                Ouvre immédiatement une page blanche avec l&apos;en-tête Zenith bleu et le client dédié.
              </p>
            </div>

            <div className="px-5 py-3.5 border-t border-z-border bg-white/[0.02] flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                className="px-4 py-2 rounded-lg bg-white/5 text-xs font-bold uppercase tracking-wider text-z-muted hover:text-white cursor-pointer"
              >
                Annuler
              </button>
              <button
                type="submit"
                disabled={isCreating}
                className="btn-blue px-5 py-2 rounded-lg text-xs font-bold uppercase tracking-widest inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                {isCreating && <Loader2 size={13} className="animate-spin" />}
                Créer
              </button>
            </div>
          </form>
        </div>
      )}

      {deleteTarget && (
        <ConfirmModal
          isOpen={true}
          title={`Supprimer le compte-rendu « ${deleteTarget.title} » ?`}
          onCancel={() => setDeleteTarget(null)}
          onConfirm={() => void handleConfirmDelete()}
        />
      )}
    </div>
  );
}
