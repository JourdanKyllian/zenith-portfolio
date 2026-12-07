"use client";

import { useEffect, useState, useMemo } from 'react';
import { supabase } from '@/lib/supabase';
import {
  Plus,
  FolderKanban,
  Edit3,
  Trash2,
  Search,
  Filter,
  ArrowUpAZ,
  ArrowDownZA,
  ArrowUp,
  ArrowDown,
  ChevronLeft,
  ChevronRight,
  X,
} from 'lucide-react';
import Link from 'next/link';
import { Projet } from '@/types';
import ConfirmModal from '@/components/ui/ConfirmModal';
import { recordAdminActivity } from '@/app/actions/auditLog';
import { getActiveActorName } from '@/components/admin/AdminProfileSelector';
import DeleteBlockerModal from '@/components/ui/DeleteBlockerModal';
import { purgeCache } from '@/app/actions/revalidate';

/**
 * Page de tableau de bord principal de l'administration.
 * Affiche la liste des projets existants, permet la création, la modification
 * et gère les processus complexes de suppression (relations en base).
 */
export default function DashboardPage() {
  const [projets, setProjets] = useState<Projet[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  const [deleteTarget, setDeleteTarget] = useState<{ id: number, titre: string } | null>(null);
  const [blockerTarget, setBlockerTarget] = useState<{ id: number, titre: string, count: number } | null>(null);
  const [isForceDeleting, setIsForceDeleting] = useState(false);

  const [searchQuery, setSearchQuery] = useState('');
  const [filterOpen, setFilterOpen] = useState(false);
  const [sortField, setSortField] = useState<'date' | 'alpha'>('date');
  const [sortDir, setSortDir] = useState<'desc' | 'asc'>('desc');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'public' | 'draft'>('all');
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(7);

  useEffect(() => {
    const computePageSize = () => {
      if (window.innerWidth < 768) {
        setPageSize(6);
      } else {
        const rows = Math.floor((window.innerHeight - 350) / 62);
        setPageSize(Math.max(5, Math.min(10, rows)));
      }
    };
    computePageSize();
    window.addEventListener('resize', computePageSize);
    return () => window.removeEventListener('resize', computePageSize);
  }, []);

  /**
   * Initialise le composant en chargeant l'inventaire des projets.
   * La requête inclut explicitement la relation `sousprojet` pour le calcul
   * des dépendances fonctionnelles avant suppression.
   */
  useEffect(() => {
    let isMounted = true;

    const loadProjets = async () => {
      const { data, error } = await supabase
        .from('projet')
        .select('id, titre, slug, en_ligne, created_at, categorie:categorie_id(id, name, color), sousprojet(id)')
        .eq('user_id', process.env.NEXT_PUBLIC_PORTFOLIO_USER_ID)
        .order('created_at', { ascending: false });

      if (!isMounted) return;

      if (!error && data) {
        setProjets(data as unknown as Projet[]);
      } else {
        console.error("Erreur lors de la récupération des projets :", error);
      }
      setIsLoading(false);
    };

    loadProjets();

    return () => {
      isMounted = false;
    };
  }, []);

  /**
   * Valide la demande de suppression d'un projet par l'utilisateur.
   * Bloque l'action (Delete Blocker) si le projet possède des séquences attachées.
   * 
   * @param {Projet} projet - L'entité projet ciblée par la suppression.
   */
  const requestDelete = (projet: Projet) => {
    const linkedSubProjectsCount = projet.sousprojet?.length || 0;
    
    if (linkedSubProjectsCount > 0) {
      setBlockerTarget({ id: projet.id, titre: projet.titre, count: linkedSubProjectsCount });
      return;
    }

    const skipUntil = localStorage.getItem('skipDeleteConfirmUntil');
    if (skipUntil && parseInt(skipUntil) > new Date().getTime()) {
      executeDelete(projet.id); 
    } else {
      setDeleteTarget({ id: projet.id, titre: projet.titre }); 
    }
  };

  /**
   * Exécute la suppression standard d'un projet isolé en base de données.
   * 
   * @param {number} id - Identifiant du projet à supprimer.
   */
  const executeDelete = async (id: number) => {
    const deletedTitle = projets.find((p) => p.id === id)?.titre ?? `#${id}`;
    setDeleteTarget(null); 
    setIsLoading(true);
    const { error } = await supabase.from('projet').delete().eq('id', id);

    if (!error) {
      const { data: { session } } = await supabase.auth.getSession();
      void recordAdminActivity(
        {
          actor: getActiveActorName(),
          action: 'Suppression',
          entity_type: 'Projet',
          entity_label: deletedTitle,
        },
        session?.access_token
      );
      await purgeCache();
      setProjets(projets.filter(p => p.id !== id));
    } else {
      console.error("Erreur lors de la suppression :", error);
    }
    setIsLoading(false);
  };

  /**
   * Mécanisme d'écrasement en cascade ("Force Delete").
   * Détruit toutes les séquences médias liées au projet avant d'éliminer le parent.
   */
  const handleForceDeleteProject = async () => {
    if (!blockerTarget) return;
    setIsForceDeleting(true);
    
    await supabase.from('sousprojet').delete().eq('projet_id', blockerTarget.id);
    const { error } = await supabase.from('projet').delete().eq('id', blockerTarget.id);
    
    if (!error) {
      await purgeCache();
      setProjets(projets.filter(p => p.id !== blockerTarget.id));
      setBlockerTarget(null);
    } else {
      console.error("Erreur lors de la suppression forcée :", error);
    }
    
    setIsForceDeleting(false);
  };

  const categoryOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const p of projets) {
      if (p.categorie?.name) {
        map.set(String(p.categorie.id), p.categorie.name);
      }
    }
    return Array.from(map.entries()).sort((a, b) => a[1].localeCompare(b[1], 'fr'));
  }, [projets]);

  const filteredProjets = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = projets.filter((p) => {
      if (statusFilter === 'public' && !p.en_ligne) return false;
      if (statusFilter === 'draft' && p.en_ligne) return false;
      if (categoryFilter !== 'all' && String(p.categorie?.id ?? '') !== categoryFilter) {
        return false;
      }
      if (q) {
        const inTitle = p.titre.toLowerCase().includes(q);
        const inSlug = p.slug.toLowerCase().includes(q);
        const inCat = (p.categorie?.name ?? '').toLowerCase().includes(q);
        if (!inTitle && !inSlug && !inCat) return false;
      }
      return true;
    });

    return [...list].sort((a, b) => {
      if (sortField === 'alpha') {
        const cmp = a.titre.localeCompare(b.titre, 'fr');
        return sortDir === 'asc' ? cmp : -cmp;
      }
      const timeA = new Date(a.created_at).getTime();
      const timeB = new Date(b.created_at).getTime();
      return sortDir === 'asc' ? timeA - timeB : timeB - timeA;
    });
  }, [projets, searchQuery, statusFilter, categoryFilter, sortField, sortDir]);

  const totalPages = Math.max(1, Math.ceil(filteredProjets.length / pageSize));
  const safePage = Math.min(currentPage, totalPages);
  const paginatedProjets = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return filteredProjets.slice(start, start + pageSize);
  }, [filteredProjets, safePage, pageSize]);

  const hasActiveFilters =
    categoryFilter !== 'all' ||
    statusFilter !== 'all' ||
    sortField !== 'date' ||
    sortDir !== 'desc';

  return (
    <>
      <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-5 relative z-20">
        <div>
          <h1 className="font-display font-bold text-2xl sm:text-3xl uppercase tracking-wider text-white">
            Gestion des Projets
          </h1>
          <p className="font-body text-xs sm:text-sm text-z-muted mt-0.5">
            Gérez les réalisations visibles sur le portfolio public.
          </p>
        </div>

        <div className="flex items-center gap-2.5 self-start sm:self-auto relative">
          {/* Barre de recherche compacte */}
          <div className="relative w-44 sm:w-56">
            <Search
              size={14}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-z-muted pointer-events-none"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setCurrentPage(1);
              }}
              placeholder="Rechercher..."
              aria-label="Rechercher un projet"
              className="w-full bg-z-card border border-z-border rounded-lg py-2 pl-8 pr-3 text-xs text-white placeholder:text-z-muted/50 focus:border-z-blue focus:outline-none"
            />
          </div>

          {/* Bouton carré Filtre / Tri */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setFilterOpen((prev) => !prev)}
              aria-expanded={filterOpen}
              aria-label="Filtrer et trier les projets"
              title="Filtres et tri"
              className={`relative w-9 h-9 rounded-lg border flex items-center justify-center transition-colors cursor-pointer ${
                filterOpen || hasActiveFilters
                  ? 'bg-z-blue/15 border-z-blue/50 text-z-blue'
                  : 'bg-z-card border-z-border text-z-muted hover:text-white hover:border-z-blue/40'
              }`}
            >
              <Filter size={15} />
              {hasActiveFilters && (
                <span className="absolute top-1.5 right-1.5 w-1.5 h-1.5 rounded-full bg-z-blue" />
              )}
            </button>

            {filterOpen && (
              <div className="absolute right-0 mt-2 w-72 p-4 rounded-xl bg-z-card border border-z-border shadow-2xl z-50 space-y-4">
                <div className="flex items-center justify-between border-b border-z-border pb-2">
                  <span className="font-sub text-[10px] font-bold uppercase tracking-[0.2em] text-z-blue">
                    Tri &amp; Filtres
                  </span>
                  <button
                    type="button"
                    onClick={() => setFilterOpen(false)}
                    className="text-z-muted hover:text-white cursor-pointer"
                    aria-label="Fermer les filtres"
                  >
                    <X size={14} />
                  </button>
                </div>

                {/* Tri */}
                <div className="space-y-1.5">
                  <span className="text-[10px] uppercase font-bold tracking-widest text-z-muted block">
                    Trier par
                  </span>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        if (sortField === 'alpha') {
                          setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
                        } else {
                          setSortField('alpha');
                          setSortDir('asc');
                        }
                        setCurrentPage(1);
                      }}
                      className={`px-3 py-2 rounded-lg border text-[11px] font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                        sortField === 'alpha'
                          ? 'bg-z-blue/15 border-z-blue/50 text-white'
                          : 'bg-z-bg border-z-border text-z-muted hover:text-white'
                      }`}
                    >
                      {sortField === 'alpha' && sortDir === 'desc' ? (
                        <ArrowDownZA size={14} className="text-z-blue" />
                      ) : (
                        <ArrowUpAZ size={14} className={sortField === 'alpha' ? 'text-z-blue' : ''} />
                      )}
                      <span>Alphabétique</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        if (sortField === 'date') {
                          setSortDir((d) => (d === 'desc' ? 'asc' : 'desc'));
                        } else {
                          setSortField('date');
                          setSortDir('desc');
                        }
                        setCurrentPage(1);
                      }}
                      className={`px-3 py-2 rounded-lg border text-[11px] font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                        sortField === 'date'
                          ? 'bg-z-blue/15 border-z-blue/50 text-white'
                          : 'bg-z-bg border-z-border text-z-muted hover:text-white'
                      }`}
                    >
                      {sortField === 'date' && sortDir === 'asc' ? (
                        <ArrowUp size={13} className="text-z-blue" />
                      ) : (
                        <ArrowDown size={13} className={sortField === 'date' ? 'text-z-blue' : ''} />
                      )}
                      <span>Date</span>
                    </button>
                  </div>
                </div>

                {/* Statut */}
                <div className="space-y-1.5">
                  <span className="text-[10px] uppercase font-bold tracking-widest text-z-muted block">
                    Statut
                  </span>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(
                      [
                        ['all', 'Tous'],
                        ['public', 'Public'],
                        ['draft', 'Brouillon'],
                      ] as const
                    ).map(([key, label]) => (
                      <button
                        key={key}
                        type="button"
                        onClick={() => {
                          setStatusFilter(key);
                          setCurrentPage(1);
                        }}
                        className={`py-1.5 rounded-md border text-[10px] font-bold uppercase tracking-wider cursor-pointer transition-colors ${
                          statusFilter === key
                            ? 'bg-z-blue text-white border-z-blue'
                            : 'bg-z-bg border-z-border text-z-muted hover:text-white'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Catégorie */}
                <div className="space-y-1.5">
                  <label className="text-[10px] uppercase font-bold tracking-widest text-z-muted block">
                    Catégorie
                  </label>
                  <select
                    value={categoryFilter}
                    onChange={(e) => {
                      setCategoryFilter(e.target.value);
                      setCurrentPage(1);
                    }}
                    className="w-full bg-z-bg border border-z-border rounded-lg px-2.5 py-2 text-xs text-white focus:border-z-blue focus:outline-none"
                  >
                    <option value="all">Toutes les catégories</option>
                    {categoryOptions.map(([id, name]) => (
                      <option key={id} value={id}>
                        {name}
                      </option>
                    ))}
                  </select>
                </div>

                {hasActiveFilters && (
                  <button
                    type="button"
                    onClick={() => {
                      setSortField('date');
                      setSortDir('desc');
                      setStatusFilter('all');
                      setCategoryFilter('all');
                      setCurrentPage(1);
                    }}
                    className="w-full py-1.5 text-[10px] font-sub font-bold uppercase tracking-widest text-z-muted hover:text-white cursor-pointer"
                  >
                    Réinitialiser
                  </button>
                )}
              </div>
            )}
          </div>

          <Link
            href="/admin/dashboard/projet/nouveau"
            className="btn-blue px-4 py-2 rounded-lg flex items-center justify-center gap-1.5 text-xs font-bold tracking-widest shadow-lg shadow-z-blue/20 hover:scale-[1.02] transition-all whitespace-nowrap"
          >
            <Plus size={15} /> Nouveau Projet
          </Link>
        </div>
      </header>

      <section className="bg-z-card border border-z-border rounded-xl overflow-hidden relative z-10 shadow-2xl">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse table-fixed min-w-[680px]">
            <thead>
              <tr className="bg-white/5 border-b border-z-border font-sub text-[10px] uppercase tracking-widest text-z-muted">
                <th className="p-4 font-bold w-[48%]">Projet</th>
                <th className="p-4 font-bold w-[24%]">Catégorie</th>
                <th className="p-4 font-bold w-[15%]">Statut</th>
                <th className="p-4 font-bold w-[13%] text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-z-border">
              {isLoading ? (
                Array.from({ length: 4 }).map((_, i) => (
                  <tr key={i} className="animate-pulse bg-white/1">
                    <td className="p-4"><div className="h-4 w-48 bg-z-blue/10 rounded mb-2"></div><div className="h-3 w-32 bg-z-blue/5 rounded"></div></td>
                    <td className="p-4"><div className="h-5 w-20 bg-z-blue/10 rounded"></div></td>
                    <td className="p-4"><div className="h-4 w-16 bg-z-blue/10 rounded"></div></td>
                    <td className="p-4 text-right flex justify-end gap-2"><div className="h-8 w-8 bg-z-blue/10 rounded"></div><div className="h-8 w-8 bg-z-blue/10 rounded"></div></td>
                  </tr>
                ))
              ) : filteredProjets.length === 0 ? (
                <tr>
                  <td colSpan={4} className="p-12 text-center">
                    <FolderKanban size={48} className="mx-auto text-z-muted/30 mb-4" />
                    <p className="font-body text-z-muted">Aucun projet trouvé.</p>
                  </td>
                </tr>
              ) : (
                paginatedProjets.map((projet) => {
                  const linkedSubProjectsCount = projet.sousprojet?.length || 0;
                  const canDelete = linkedSubProjectsCount === 0;

                  return (
                    <tr key={projet.id} className="hover:bg-white/2 transition-colors">
                      <td className="p-4">
                        <div className="font-display font-bold text-sm tracking-wide text-white truncate" title={projet.titre}>
                          {projet.titre}
                        </div>
                        <div className="font-body text-xs text-z-muted mt-0.5 truncate" title={projet.slug}>
                          {projet.slug}
                        </div>
                      </td>
                      <td className="p-4">
                        <span
                          title={projet.categorie?.name || 'Général'}
                          className="inline-block max-w-full truncate px-2 py-1 bg-z-bg border border-z-border rounded text-[10px] font-sub font-bold uppercase tracking-widest text-z-muted align-middle"
                        >
                          {projet.categorie?.name || 'Général'}
                        </span>
                      </td>
                      <td className="p-4">
                        {projet.en_ligne ? (
                          <span className="flex items-center gap-1.5 text-emerald-400 text-xs font-medium"><span className="w-1.5 h-1.5 rounded-full bg-emerald-400"></span> Public</span>
                        ) : (
                          <span className="flex items-center gap-1.5 text-amber-400 text-xs font-medium"><span className="w-1.5 h-1.5 rounded-full bg-amber-400"></span> Brouillon</span>
                        )}
                      </td>
                      <td className="p-4">
                        <div className="flex items-center justify-end gap-2">
                          <Link href={`/admin/dashboard/projet/${projet.id}`} className="p-2 text-z-muted hover:text-white hover:bg-z-blue/20 rounded transition-colors cursor-pointer" title="Modifier"><Edit3 size={16} /></Link>
                          
                          <button 
                              onClick={() => requestDelete(projet)} 
                              className={`p-2 rounded transition-colors cursor-pointer ${
                                canDelete 
                                  ? 'text-z-muted hover:text-red-400 hover:bg-red-400/10' 
                                  : 'text-z-muted/50 hover:text-amber-400 hover:bg-amber-400/10'
                              }`} 
                              title={canDelete ? "Supprimer" : "Suppression impossible : séquences liées"}
                          >
                              <Trash2 size={16} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
              {!isLoading &&
                filteredProjets.length > 0 &&
                Array.from({
                  length: Math.max(0, pageSize - paginatedProjets.length),
                }).map((_, idx) => (
                  <tr key={`spacer-${idx}`} aria-hidden="true" className="select-none pointer-events-none">
                    <td colSpan={4} className="p-4">
                      <div className="font-display font-bold text-sm invisible">&nbsp;</div>
                      <div className="font-body text-xs mt-0.5 invisible">&nbsp;</div>
                    </td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>

        {!isLoading && filteredProjets.length > 0 && (
          <div className="px-4 py-3 border-t border-z-border bg-white/[0.02] flex items-center justify-between gap-4 text-xs text-z-muted">
            <span className="tabular-nums">
              {filteredProjets.length} projet{filteredProjets.length > 1 ? 's' : ''} · Page {safePage}/{totalPages}
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={safePage <= 1}
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                aria-label="Page précédente"
                className="w-8 h-8 rounded-lg border border-z-border bg-z-bg flex items-center justify-center hover:text-white hover:border-z-blue/40 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
              >
                <ChevronLeft size={14} />
              </button>
              <button
                type="button"
                disabled={safePage >= totalPages}
                onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                aria-label="Page suivante"
                className="w-8 h-8 rounded-lg border border-z-border bg-z-bg flex items-center justify-center hover:text-white hover:border-z-blue/40 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
              >
                <ChevronRight size={14} />
              </button>
            </div>
          </div>
        )}
      </section>

      <ConfirmModal isOpen={deleteTarget !== null} title={deleteTarget?.titre || ''} onConfirm={() => deleteTarget && executeDelete(deleteTarget.id)} onCancel={() => setDeleteTarget(null)} />

      <DeleteBlockerModal 
        isOpen={blockerTarget !== null}
        title={blockerTarget?.titre || ''}
        dependencyCount={blockerTarget?.count || 0}
        dependencyName="séquence(s) média(s)"
        explanation="En forçant la suppression, ce projet sera détruit en même temps que toutes les séquences (Vidéos, Drive, PDF) qui le composent. Les fichiers d'origine sur votre Google Drive resteront intacts."
        forceDeleteLabel="Écraser les séquences"
        isForceDeleting={isForceDeleting}
        onClose={() => setBlockerTarget(null)}
        onForceDelete={handleForceDeleteProject}
      />
    </>
  );
}
