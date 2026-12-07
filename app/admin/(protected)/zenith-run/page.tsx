'use client';

import { useEffect, useState, useCallback } from 'react';
import { supabase } from '@/lib/supabase';
import {
  Trophy,
  CalendarClock,
  RotateCcw,
  Trash2,
  Search,
  Save,
  Archive,
  PlayCircle,
  Plus,
  ExternalLink,
} from 'lucide-react';
import Link from 'next/link';
import Toast from '@/components/ui/Toast';
import ConfirmModal from '@/components/ui/ConfirmModal';
import { purgeCache } from '@/app/actions/revalidate';

interface GameEdition {
  id: number;
  label: string;
  season_key: string;
  starts_at: string;
  ends_at: string | null;
  created_at: string;
}

interface GameScoreRow {
  id: number;
  pseudo: string;
  score: number;
  season: string;
  updated_at: string;
}

function toDatetimeLocalValue(iso: string | null): string {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function formatParisDisplay(iso: string | null): string {
  if (!iso) return 'Aucune date limite';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return 'Date invalide';
  return new Intl.DateTimeFormat('fr-FR', {
    timeZone: 'Europe/Paris',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

/**
 * Page d'administration dédiée à Zenith Run :
 * - Gestion des éditions et dates de remise à niveau (reset / clôture affichée côté public)
 * - Consultation complète des archives par édition (sans suppression en base)
 * - Suppression individuelle d'un joueur (demande RGPD / modération)
 */
export default function AdminZenithRunPage() {
  const userId = process.env.NEXT_PUBLIC_PORTFOLIO_USER_ID;

  const [editions, setEditions] = useState<GameEdition[]>([]);
  const [selectedSeason, setSelectedSeason] = useState<string>('2026');
  const [scores, setScores] = useState<GameScoreRow[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [isLoadingEditions, setIsLoadingEditions] = useState(true);
  const [isLoadingScores, setIsLoadingScores] = useState(true);
  const [missingEditionsTable, setMissingEditionsTable] = useState(false);

  const [editLabel, setEditLabel] = useState('');
  const [editEndsAt, setEditEndsAt] = useState('');
  const [isSavingEdition, setIsSavingEdition] = useState(false);

  const [showNewResetForm, setShowNewResetForm] = useState(false);
  const [newLabel, setNewLabel] = useState('');
  const [newEndsAt, setNewEndsAt] = useState('');
  const [isCreatingReset, setIsCreatingReset] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<GameScoreRow | null>(null);
  const [message, setMessage] = useState<{ text: string; type: 'success' | 'error' } | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());

  const applyEditionsData = useCallback(
    (rows: GameEdition[] | null, hasError: boolean) => {
      setNowMs(Date.now());
      if (hasError) {
        setMissingEditionsTable(true);
        setEditions([]);
        setSelectedSeason('2026');
        setEditLabel('Concours Noël 2026');
        setEditEndsAt('2026-12-23T23:59');
      } else {
        setMissingEditionsTable(false);
        const list = rows || [];
        setEditions(list);
        if (list.length > 0) {
          const active = list[0];
          setSelectedSeason((prev) =>
            list.some((r) => r.season_key === prev) ? prev : active.season_key
          );
          setEditLabel(active.label);
          setEditEndsAt(toDatetimeLocalValue(active.ends_at));
        } else {
          setSelectedSeason('2026');
          setEditLabel('Concours Noël 2026');
          setEditEndsAt('2026-12-23T23:59');
        }
      }
      setIsLoadingEditions(false);
    },
    []
  );

  const loadEditions = useCallback(async () => {
    if (!userId) return;
    const { data, error } = await supabase
      .from('game_editions')
      .select('*')
      .eq('user_id', userId)
      .order('starts_at', { ascending: false });

    applyEditionsData((data as GameEdition[] | null) ?? null, Boolean(error));
  }, [userId, applyEditionsData]);

  useEffect(() => {
    let isMounted = true;
    if (!userId) return;

    const fetchEditions = async () => {
      const { data, error } = await supabase
        .from('game_editions')
        .select('*')
        .eq('user_id', userId)
        .order('starts_at', { ascending: false });

      if (!isMounted) return;
      applyEditionsData((data as GameEdition[] | null) ?? null, Boolean(error));
    };

    void fetchEditions();
    return () => {
      isMounted = false;
    };
  }, [userId, applyEditionsData]);

  useEffect(() => {
    let isMounted = true;
    if (!userId) return;

    const fetchScores = async () => {
      const { data, error } = await supabase
        .from('game_scores')
        .select('id, pseudo, score, season, updated_at')
        .eq('user_id', userId)
        .eq('season', selectedSeason)
        .order('score', { ascending: false })
        .order('updated_at', { ascending: true });

      if (!isMounted) return;
      if (!error && data) {
        setScores(data as GameScoreRow[]);
      } else {
        setScores([]);
      }
      setIsLoadingScores(false);
    };

    void fetchScores();
    return () => {
      isMounted = false;
    };
  }, [userId, selectedSeason]);

  const activeEdition = editions[0] ?? null;
  const selectedEditionObj = editions.find((e) => e.season_key === selectedSeason) ?? null;

  const handleSaveActiveEdition = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!userId) return;
    setIsSavingEdition(true);
    setMessage(null);

    const endsIso = editEndsAt ? new Date(editEndsAt).toISOString() : null;

    if (activeEdition) {
      const { error } = await supabase
        .from('game_editions')
        .update({
          label: editLabel.trim() || activeEdition.label,
          ends_at: endsIso,
        })
        .eq('id', activeEdition.id)
        .eq('user_id', userId);

      if (error) {
        setMessage({ text: `Erreur : ${error.message}`, type: 'error' });
      } else {
        await purgeCache();
        await loadEditions();
        setMessage({
          text: 'Date de remise à niveau et intitulé mis à jour.',
          type: 'success',
        });
      }
    } else {
      const { error } = await supabase.from('game_editions').insert([
        {
          user_id: userId,
          label: editLabel.trim() || 'Concours Noël 2026',
          season_key: '2026',
          starts_at: '2026-01-01T00:00:00.000Z',
          ends_at: endsIso,
        },
      ]);

      if (error) {
        setMessage({ text: `Erreur : ${error.message}`, type: 'error' });
      } else {
        await purgeCache();
        await loadEditions();
        setMessage({
          text: 'Édition initiale enregistrée et activée.',
          type: 'success',
        });
      }
    }
    setIsSavingEdition(false);
  };

  const handleCreateNewReset = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!userId) return;
    setIsCreatingReset(true);
    setMessage(null);

    const nowIso = new Date().toISOString();

    // Clôturer proprement l'édition précédente à l'instant T si elle n'était pas encore archivée
    if (activeEdition && (!activeEdition.ends_at || Date.parse(activeEdition.ends_at) > Date.now())) {
      await supabase
        .from('game_editions')
        .update({ ends_at: nowIso })
        .eq('id', activeEdition.id)
        .eq('user_id', userId);
    }

    const nextIndex = editions.length + 1;
    const seasonKey = `ed-${nextIndex}-${new Date().getFullYear()}`;
    const endsIso = newEndsAt ? new Date(newEndsAt).toISOString() : null;

    const { error } = await supabase.from('game_editions').insert([
      {
        user_id: userId,
        label: newLabel.trim() || `Édition #${nextIndex}`,
        season_key: seasonKey,
        starts_at: nowIso,
        ends_at: endsIso,
      },
    ]);

    if (error) {
      setMessage({ text: `Erreur : ${error.message}`, type: 'error' });
    } else {
      await purgeCache();
      setShowNewResetForm(false);
      setNewLabel('');
      setNewEndsAt('');
      await loadEditions();
      setSelectedSeason(seasonKey);
      setMessage({
        text: 'Nouvelle édition lancée ! Les scores précédents restent archivés intactes.',
        type: 'success',
      });
    }
    setIsCreatingReset(false);
  };

  const handleConfirmDeleteScore = async () => {
    if (!deleteTarget || !userId) return;
    const target = deleteTarget;
    setDeleteTarget(null);

    const { error } = await supabase
      .from('game_scores')
      .delete()
      .eq('id', target.id)
      .eq('user_id', userId);

    if (error) {
      setMessage({
        text: `Impossible de supprimer ${target.pseudo} : ${error.message}`,
        type: 'error',
      });
    } else {
      setScores((prev) => prev.filter((s) => s.id !== target.id));
      await purgeCache();
      setMessage({
        text: `Score de ${target.pseudo} supprimé définitivement (RGPD).`,
        type: 'success',
      });
    }
  };

  const filteredScores = scores.filter((s) =>
    s.pseudo.toLowerCase().includes(searchQuery.trim().toLowerCase())
  );

  return (
    <div className="max-w-6xl mx-auto p-6 sm:p-10 space-y-8">
      <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-z-border pb-6">
        <div>
          <span className="font-sub text-[10px] font-bold uppercase tracking-[0.3em] text-z-blue">
            Administration • Mini-jeu
          </span>
          <h1 className="font-display font-bold text-3xl uppercase tracking-tight text-white mt-1 flex items-center gap-3">
            <Trophy className="text-z-blue" size={28} />
            Zenith Run &amp; Archives
          </h1>
          <p className="text-xs text-z-muted mt-1">
            Planifiez les remises à niveau, consultez l’historique complet des scores et gérez les suppressions RGPD.
          </p>
        </div>

        <Link
          href="/zenith-run"
          target="_blank"
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-z-card border border-z-border text-xs font-bold uppercase tracking-widest text-z-text hover:border-z-blue hover:text-white transition-colors w-fit"
        >
          <ExternalLink size={14} /> Voir le jeu public
        </Link>
      </header>

      {message && (
        <Toast
          type={message.type}
          message={message.text}
          onClose={() => setMessage(null)}
        />
      )}

      {missingEditionsTable && (
        <div className="p-5 rounded-xl bg-amber-500/10 border border-amber-500/30 space-y-2">
          <p className="font-sub text-xs font-bold uppercase tracking-wider text-amber-400">
            Table game_editions manquante dans Supabase
          </p>
          <p className="text-xs text-z-text/80">
            Exécutez le script SQL de création de <code className="text-white">game_editions</code> dans Supabase pour activer la gestion des remises à niveau. Les scores existants de la saison 2026 sont déjà consultables ci-dessous.
          </p>
        </div>
      )}

      {/* Section 1 : Édition active & Prochaine remise à niveau */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <form
          onSubmit={handleSaveActiveEdition}
          className="lg:col-span-7 bg-z-card border border-z-border rounded-xl p-6 space-y-5 shadow-xl"
        >
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-sub text-xs font-bold uppercase tracking-[0.2em] text-z-blue flex items-center gap-2">
              <CalendarClock size={16} /> Édition active &amp; Date de reset
            </h2>
            {activeEdition?.ends_at && nowMs >= Date.parse(activeEdition.ends_at) ? (
              <span className="px-2.5 py-1 rounded-full bg-amber-500/15 border border-amber-500/30 text-amber-400 font-sub text-[10px] font-bold uppercase tracking-wider">
                Archivée
              </span>
            ) : (
              <span className="px-2.5 py-1 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 font-sub text-[10px] font-bold uppercase tracking-wider">
                En cours
              </span>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-2">
              <label className="text-[10px] uppercase font-bold tracking-widest text-z-muted ml-1 block">
                Nom de l’édition
              </label>
              <input
                type="text"
                value={editLabel}
                onChange={(e) => setEditLabel(e.target.value)}
                placeholder="Ex : Concours Noël 2026"
                disabled={missingEditionsTable || isLoadingEditions}
                className="w-full bg-z-bg border border-z-border rounded-lg px-3.5 py-2.5 text-sm text-white focus:border-z-blue focus:outline-none disabled:opacity-50"
              />
            </div>

            <div className="space-y-2">
              <label className="text-[10px] uppercase font-bold tracking-widest text-z-muted ml-1 block">
                Date &amp; heure de clôture / reset
              </label>
              <input
                type="datetime-local"
                value={editEndsAt}
                onChange={(e) => setEditEndsAt(e.target.value)}
                disabled={missingEditionsTable || isLoadingEditions}
                className="w-full bg-z-bg border border-z-border rounded-lg px-3.5 py-2.5 text-sm text-white focus:border-z-blue focus:outline-none disabled:opacity-50"
              />
            </div>
          </div>

          <p className="text-[11px] text-z-muted leading-relaxed">
            Cette date s’affiche directement sur Zenith Run (« Reset le … »). Une fois dépassée, le classement est figé automatiquement sans supprimer les scores.
          </p>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <button
              type="submit"
              disabled={missingEditionsTable || isSavingEdition || isLoadingEditions}
              className="btn-blue px-5 py-2.5 rounded-lg inline-flex items-center gap-2 text-xs font-bold uppercase tracking-widest cursor-pointer disabled:opacity-50"
            >
              <Save size={14} /> {isSavingEdition ? 'Enregistrement...' : 'Enregistrer la date'}
            </button>

            <button
              type="button"
              disabled={missingEditionsTable}
              onClick={() => setShowNewResetForm((prev) => !prev)}
              className="px-4 py-2.5 rounded-lg bg-white/5 border border-white/10 hover:border-z-blue/40 text-xs font-bold uppercase tracking-widest text-white inline-flex items-center gap-2 cursor-pointer transition-colors disabled:opacity-50"
            >
              <RotateCcw size={14} /> Nouvelle remise à zéro
            </button>
          </div>
        </form>

        {/* Historique rapide des éditions */}
        <div className="lg:col-span-5 bg-z-card border border-z-border rounded-xl p-6 space-y-4 shadow-xl">
          <h2 className="font-sub text-xs font-bold uppercase tracking-[0.2em] text-z-blue flex items-center gap-2">
            <Archive size={16} /> Historique des éditions
          </h2>

          {editions.length > 0 ? (
            <div className="space-y-2 max-h-56 overflow-y-auto custom-scrollbar pr-1">
              {editions.map((ed, idx) => {
                const isSelected = ed.season_key === selectedSeason;
                const isActive = idx === 0;
                const isClosed = Boolean(ed.ends_at && nowMs >= Date.parse(ed.ends_at));

                return (
                  <button
                    key={ed.id}
                    type="button"
                    onClick={() => {
                      setIsLoadingScores(true);
                      setSelectedSeason(ed.season_key);
                    }}
                    className={`w-full text-left p-3 rounded-lg border transition-all cursor-pointer flex items-center justify-between gap-3 ${
                      isSelected
                        ? 'bg-z-blue/15 border-z-blue/50 text-white'
                        : 'bg-z-bg/60 border-z-border hover:border-white/20 text-z-text/80'
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-bold truncate flex items-center gap-2">
                        {isActive && <PlayCircle size={13} className="text-z-blue shrink-0" />}
                        {ed.label}
                      </p>
                      <p className="text-[11px] text-z-muted mt-0.5 truncate">
                        Clôture : {formatParisDisplay(ed.ends_at)}
                      </p>
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded text-[9px] font-sub font-bold uppercase tracking-wider shrink-0 ${
                        isClosed
                          ? 'bg-amber-500/15 text-amber-400'
                          : 'bg-emerald-500/15 text-emerald-400'
                      }`}
                    >
                      {isClosed ? 'Archivée' : 'Active'}
                    </span>
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="p-3 rounded-lg bg-z-blue/10 border border-z-blue/30 text-xs text-white">
              <p className="font-bold">Saison 2026 (par défaut)</p>
              <p className="text-[11px] text-z-muted mt-0.5">
                Clôture : 23 déc. 2026, 23:59
              </p>
            </div>
          )}
        </div>
      </section>

      {/* Formulaire inline de nouvelle remise à niveau */}
      {showNewResetForm && (
        <form
          onSubmit={handleCreateNewReset}
          className="bg-z-card border border-z-blue/40 rounded-xl p-6 space-y-4 shadow-xl"
        >
          <div className="flex items-center justify-between">
            <h3 className="font-sub text-xs font-bold uppercase tracking-[0.2em] text-z-blue flex items-center gap-2">
              <Plus size={16} /> Lancer une nouvelle édition (repart à zéro sans rien supprimer)
            </h3>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-2">
              <label className="text-[10px] uppercase font-bold tracking-widest text-z-muted ml-1 block">
                Nom de la nouvelle édition
              </label>
              <input
                type="text"
                required
                value={newLabel}
                onChange={(e) => setNewLabel(e.target.value)}
                placeholder="Ex : Session Janvier 2027"
                className="w-full bg-z-bg border border-z-border rounded-lg px-3.5 py-2.5 text-sm text-white focus:border-z-blue focus:outline-none"
              />
            </div>

            <div className="space-y-2">
              <label className="text-[10px] uppercase font-bold tracking-widest text-z-muted ml-1 block">
                Prochaine date de reset / clôture (optionnel)
              </label>
              <input
                type="datetime-local"
                value={newEndsAt}
                onChange={(e) => setNewEndsAt(e.target.value)}
                className="w-full bg-z-bg border border-z-border rounded-lg px-3.5 py-2.5 text-sm text-white focus:border-z-blue focus:outline-none"
              />
            </div>
          </div>

          <div className="flex items-center gap-3">
            <button
              type="submit"
              disabled={isCreatingReset}
              className="btn-blue px-5 py-2.5 rounded-lg text-xs font-bold uppercase tracking-widest cursor-pointer disabled:opacity-50"
            >
              {isCreatingReset ? 'Création...' : 'Confirmer le reset'}
            </button>
            <button
              type="button"
              onClick={() => setShowNewResetForm(false)}
              className="px-4 py-2.5 rounded-lg bg-white/5 text-xs font-bold uppercase tracking-widest text-z-muted hover:text-white cursor-pointer"
            >
              Annuler
            </button>
          </div>
        </form>
      )}

      {/* Section 2 : Archive complète & Gestion RGPD des joueurs */}
      <section className="bg-z-card border border-z-border rounded-xl p-6 space-y-5 shadow-xl">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="font-sub text-xs font-bold uppercase tracking-[0.2em] text-z-blue">
              Classement complet — {selectedEditionObj?.label ?? `Saison ${selectedSeason}`}
            </h2>
            <p className="text-xs text-z-muted mt-1">
              {scores.length} participant{scores.length > 1 ? 's' : ''} enregistré{scores.length > 1 ? 's' : ''} sur cette édition.
            </p>
          </div>

          <div className="relative w-full sm:w-72">
            <Search
              size={14}
              className="absolute left-3.5 top-1/2 -translate-y-1/2 text-z-muted pointer-events-none"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Rechercher un @pseudo..."
              className="w-full bg-z-bg border border-z-border rounded-lg py-2 pl-9 pr-3 text-xs text-white placeholder:text-z-muted/50 focus:border-z-blue focus:outline-none"
            />
          </div>
        </div>

        {isLoadingScores ? (
          <p className="text-xs text-z-muted py-8 text-center animate-pulse">
            Chargement des scores archivés...
          </p>
        ) : filteredScores.length === 0 ? (
          <p className="text-xs text-z-muted py-8 text-center">
            Aucun joueur enregistré pour cette édition.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-z-border text-[10px] font-sub uppercase tracking-widest text-z-muted">
                  <th className="py-3 pr-4">Rang</th>
                  <th className="py-3 pr-4">Pseudo Instagram</th>
                  <th className="py-3 pr-4">Meilleur score</th>
                  <th className="py-3 pr-4">Dernière partie</th>
                  <th className="py-3 text-right">Action (RGPD)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5 text-xs">
                {filteredScores.map((row, idx) => (
                  <tr key={row.id} className="hover:bg-white/[0.02] transition-colors">
                    <td className="py-3 pr-4 font-sub font-bold text-z-muted tabular-nums">
                      #{idx + 1}
                    </td>
                    <td className="py-3 pr-4 font-medium text-white">{row.pseudo}</td>
                    <td className="py-3 pr-4 font-sub font-bold text-z-blue tabular-nums">
                      {row.score} m
                    </td>
                    <td className="py-3 pr-4 text-z-muted">
                      {formatParisDisplay(row.updated_at)}
                    </td>
                    <td className="py-3 text-right">
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(row)}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md bg-red-500/10 border border-red-500/20 text-red-400 hover:bg-red-500/20 text-[10px] font-bold uppercase tracking-wider cursor-pointer transition-colors"
                      >
                        <Trash2 size={12} /> Supprimer
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <ConfirmModal
        isOpen={Boolean(deleteTarget)}
        title={
          deleteTarget
            ? `Supprimer définitivement ${deleteTarget.pseudo} (${deleteTarget.score} m) ?`
            : 'Supprimer ce participant ?'
        }
        onConfirm={handleConfirmDeleteScore}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
