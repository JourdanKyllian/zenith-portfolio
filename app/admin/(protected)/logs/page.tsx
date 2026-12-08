'use client';

import { useEffect, useState, useCallback } from 'react';
import { History, RefreshCw, Lock } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { ACTIVE_PROFILE_STORAGE_KEY } from '@/components/admin/AdminProfileSelector';
import {
  getAdminActivityLogs,
  type AdminActivityLog,
  type LogSortField,
} from '@/app/actions/auditLog';

/**
 * Page dédiée au Journal d'activité (Logs) sous la catégorie Activité.
 * Réservée uniquement au sous-compte de Gabin (`profile_id === 'grass'`).
 */
export default function AdminLogsPage() {
  const [logs, setLogs] = useState<AdminActivityLog[]>([]);
  const [missingTable, setMissingTable] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [isAuthorizedProfile, setIsAuthorizedProfile] = useState<boolean | null>(null);
  const [actorFilter, setActorFilter] = useState<string>('ALL');
  const [entityFilter, setEntityFilter] = useState<string>('ALL');
  const [sortBy, setSortBy] = useState<LogSortField>('created_at');
  const [ascending, setAscending] = useState<boolean>(false);

  const fetchLogs = useCallback(
    async (
      actor = actorFilter,
      entityType = entityFilter,
      nextSortBy = sortBy,
      nextAsc = ascending
    ) => {
      const profileId = window.localStorage.getItem(ACTIVE_PROFILE_STORAGE_KEY);
      if (profileId !== 'grass') {
        setIsAuthorizedProfile(false);
        setIsLoading(false);
        return;
      }
      setIsLoading(true);
      const { data: { session } } = await supabase.auth.getSession();
      const res = await getAdminActivityLogs(session?.access_token, {
        actor,
        entityType,
        sortBy: nextSortBy,
        ascending: nextAsc,
        limit: 50,
        profileId,
      });
      setLogs(res.logs);
      setMissingTable(res.missingTable);
      setIsLoading(false);
    },
    [actorFilter, entityFilter, sortBy, ascending]
  );

  useEffect(() => {
    let active = true;
    const profileId = window.localStorage.getItem(ACTIVE_PROFILE_STORAGE_KEY);
    supabase.auth.getSession().then(({ data: { session } }) => {
      if (!active) return;
      if (profileId !== 'grass') {
        setIsAuthorizedProfile(false);
        setIsLoading(false);
        return;
      }
      setIsAuthorizedProfile(true);
      getAdminActivityLogs(session?.access_token, {
        actor: 'ALL',
        entityType: 'ALL',
        sortBy: 'created_at',
        ascending: false,
        limit: 50,
        profileId,
      }).then((res) => {
        if (!active) return;
        setLogs(res.logs);
        setMissingTable(res.missingTable);
        setIsLoading(false);
      });
    });
    return () => {
      active = false;
    };
  }, []);

  if (isAuthorizedProfile === false) {
    return (
      <div className="max-w-xl mx-auto mt-16 p-8 rounded-2xl bg-z-card border border-z-border text-center space-y-3 shadow-2xl">
        <div className="w-12 h-12 rounded-xl bg-red-500/10 border border-red-500/30 text-red-400 flex items-center justify-center mx-auto">
          <Lock size={22} />
        </div>
        <h1 className="font-display font-bold text-xl uppercase tracking-wide text-white">
          Accès réservé à Gabin
        </h1>
        <p className="text-xs text-z-muted">
          Le journal des logs est uniquement accessible depuis le profil de Gabin (Bulbizarre).
        </p>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto p-2 sm:p-4 space-y-5">
      <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-z-border pb-4">
        <div>
          <span className="font-sub text-[10px] font-bold uppercase tracking-[0.3em] text-z-blue">
            Activité &amp; Traçabilité
          </span>
          <h1 className="font-display font-bold text-2xl sm:text-3xl uppercase tracking-tight text-white mt-0.5 flex items-center gap-3">
            <History className="text-z-blue" size={26} />
            Journal des Logs
          </h1>
          <p className="text-xs text-z-muted mt-0.5">
            Historique horodaté des actions effectuées par Morgan, Axel et Gabin.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void fetchLogs()}
          disabled={isLoading}
          className="px-4 py-2 rounded-lg bg-z-card border border-z-border hover:border-z-blue/40 text-xs font-bold uppercase tracking-widest text-z-text hover:text-white inline-flex items-center gap-2 self-start sm:self-auto cursor-pointer transition-colors disabled:opacity-50"
        >
          <RefreshCw size={14} className={isLoading ? 'animate-spin' : ''} />
          Actualiser
        </button>
      </header>

      {missingTable ? (
        <div className="p-5 rounded-xl bg-amber-500/10 border border-amber-500/30 space-y-2">
          <p className="font-sub text-xs font-bold uppercase tracking-wider text-amber-400">
            Table admin_activity_logs manquante dans Supabase
          </p>
          <p className="text-xs text-z-text/80">
            Exécutez le script SQL de création de <code className="text-white">admin_activity_logs</code> dans Supabase SQL Editor pour activer le journal.
          </p>
        </div>
      ) : (
        <section className="bg-z-card border border-z-border rounded-xl p-5 space-y-4 shadow-2xl">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {(['ALL', 'Morgan', 'Axel', 'Gabin'] as const).map((actor) => (
                <button
                  key={actor}
                  type="button"
                  onClick={() => {
                    setActorFilter(actor);
                    void fetchLogs(actor, entityFilter, sortBy, ascending);
                  }}
                  className={`px-3 py-1.5 rounded-lg text-[10px] font-sub font-bold uppercase tracking-wider border cursor-pointer transition-colors ${
                    actorFilter === actor
                      ? 'bg-z-blue text-white border-z-blue'
                      : 'bg-z-bg text-z-muted border-z-border hover:text-white'
                  }`}
                >
                  {actor === 'ALL' ? 'Tous les profils' : actor}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                value={entityFilter}
                onChange={(e) => {
                  const nextEntity = e.target.value;
                  setEntityFilter(nextEntity);
                  void fetchLogs(actorFilter, nextEntity, sortBy, ascending);
                }}
                aria-label="Filtrer par section"
                className="bg-z-bg border border-z-border rounded-lg px-2.5 py-1.5 text-[11px] font-bold text-white focus:border-z-blue focus:outline-none cursor-pointer"
              >
                <option value="ALL">Toutes sections</option>
                <option value="Projet">Projet</option>
                <option value="Catégorie">Catégorie</option>
                <option value="Client">Client</option>
                <option value="Prestation">Prestation</option>
                <option value="Tâche">Tâche</option>
              </select>

              <select
                value={`${sortBy}:${ascending ? 'asc' : 'desc'}`}
                onChange={(e) => {
                  const [field, dir] = e.target.value.split(':') as [LogSortField, 'asc' | 'desc'];
                  const nextAsc = dir === 'asc';
                  setSortBy(field);
                  setAscending(nextAsc);
                  void fetchLogs(actorFilter, entityFilter, field, nextAsc);
                }}
                aria-label="Trier les logs"
                className="bg-z-bg border border-z-border rounded-lg px-2.5 py-1.5 text-[11px] font-bold text-white focus:border-z-blue focus:outline-none cursor-pointer"
              >
                <option value="created_at:desc">Date : Plus récent</option>
                <option value="created_at:asc">Date : Plus ancien</option>
                <option value="actor:asc">Profil : A → Z</option>
                <option value="actor:desc">Profil : Z → A</option>
                <option value="entity_type:asc">Section : A → Z</option>
                <option value="entity_type:desc">Section : Z → A</option>
              </select>
            </div>
          </div>

          {isLoading ? (
            <div className="space-y-2 animate-pulse">
              {Array.from({ length: 6 }).map((_, i) => (
                <div key={i} className="h-11 rounded-lg bg-z-bg border border-z-border" />
              ))}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse table-fixed min-w-[680px]">
                <thead>
                  <tr className="border-b border-z-border font-sub text-[10px] uppercase tracking-widest text-z-muted">
                    <th className="py-3 pr-3 font-bold w-[16%]">Profil</th>
                    <th className="py-3 pr-3 font-bold w-[18%]">Action</th>
                    <th className="py-3 pr-3 font-bold w-[16%]">Section</th>
                    <th className="py-3 pr-3 font-bold w-[30%]">Élément</th>
                    <th className="py-3 font-bold w-[20%] text-right">Date &amp; Heure</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-z-border/60 text-xs">
                  {logs.map((log) => (
                    <tr key={log.id} className="hover:bg-white/[0.02]">
                      <td className="py-3 pr-3 font-bold text-white truncate">{log.actor}</td>
                      <td className="py-3 pr-3 text-z-blue font-semibold truncate">{log.action}</td>
                      <td className="py-3 pr-3 text-z-muted truncate">{log.entity_type}</td>
                      <td className="py-3 pr-3 text-z-text truncate" title={log.entity_label}>
                        {log.entity_label}
                      </td>
                      <td className="py-3 text-right font-mono text-[11px] text-z-muted tabular-nums">
                        {new Intl.DateTimeFormat('fr-FR', {
                          day: '2-digit',
                          month: '2-digit',
                          year: 'numeric',
                          hour: '2-digit',
                          minute: '2-digit',
                        }).format(new Date(log.created_at))}
                      </td>
                    </tr>
                  ))}
                  {logs.length === 0 && (
                    <tr>
                      <td colSpan={5} className="py-10 text-center text-z-muted">
                        Aucune action journalisée pour ces critères.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
