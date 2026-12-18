'use client';

import { useState, useMemo, useEffect } from 'react';
import { useSearchParams } from 'next/navigation';
import { Search, X, ArrowUpDown, ChevronLeft, ChevronRight, SlidersHorizontal } from 'lucide-react';
import ProjectCard from '@/components/project/ProjectCard';
import ZenithEagleWatch from '@/components/project/ZenithEagleWatch';
import StudioLightBackdrop from '@/components/StudioLightBackdrop';
import { CategorieSummary, ProjetSummary } from '@/types';
import { matchesProjectSearch } from '@/lib/tags';

export type GallerySort = 'recent' | 'oldest' | 'az';

const PAGE_SIZE = 9;
const GALLERY_QS_STORAGE_KEY = 'zenith_gallery_qs';

interface GalleryClientProps {
  projets: ProjetSummary[];
  categories: CategorieSummary[];
}

/**
 * Interface client interactive de la galerie globale.
 * Effectue la pagination (9 par page), la recherche, le tri et le filtrage
 * instantanément en mémoire (0 ms) tout en synchronisant l'URL (sans rechargement serveur)
 * pour préserver la position lors du retour arrière.
 */
export default function GalleryClient({ projets, categories }: GalleryClientProps) {
  const searchParams = useSearchParams();

  const [searchInput, setSearchInput] = useState(() => searchParams.get('q') ?? '');
  const [activeCategory, setActiveCategory] = useState(
    () => searchParams.get('category') ?? 'all'
  );
  const [sortOrder, setSortOrder] = useState<GallerySort>(() => {
    const rawSort = searchParams.get('sort');
    return rawSort === 'oldest' || rawSort === 'az' ? rawSort : 'recent';
  });
  const [currentPage, setCurrentPage] = useState(() => {
    const parsed = Number.parseInt(searchParams.get('page') ?? '1', 10);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : 1;
  });
  const [isSearchFocused, setIsSearchFocused] = useState(false);
  const [showFilters, setShowFilters] = useState(false);

  const activeCategoryLabel = useMemo(() => {
    if (activeCategory === 'all') return null;
    return categories.find((c) => c.slug === activeCategory)?.name ?? null;
  }, [activeCategory, categories]);

  useEffect(() => {
    const params = new URLSearchParams();
    if (activeCategory && activeCategory !== 'all') params.set('category', activeCategory);
    const trimmedQ = searchInput.trim();
    if (trimmedQ) params.set('q', trimmedQ);
    if (sortOrder !== 'recent') params.set('sort', sortOrder);
    if (currentPage > 1) params.set('page', currentPage.toString());

    const qs = params.toString();
    const nextUrl = qs ? `/projet?${qs}` : '/projet';
    window.history.replaceState(null, '', nextUrl);

    try {
      if (qs) {
        sessionStorage.setItem(GALLERY_QS_STORAGE_KEY, qs);
      } else {
        sessionStorage.removeItem(GALLERY_QS_STORAGE_KEY);
      }
    } catch {
      // Ignore si sessionStorage est indisponible
    }
  }, [activeCategory, searchInput, sortOrder, currentPage]);

  const filteredProjets = useMemo(() => {
    const q = searchInput.trim().toLowerCase();

    const filtered = projets.filter((p) => {
      if (activeCategory !== 'all' && p.categorie?.slug !== activeCategory) {
        return false;
      }
      if (q && !matchesProjectSearch(p, q)) {
        return false;
      }
      return true;
    });

    if (sortOrder === 'oldest') {
      return [...filtered].sort(
        (a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
      );
    }
    if (sortOrder === 'az') {
      return [...filtered].sort((a, b) => a.titre.localeCompare(b.titre, 'fr'));
    }
    return filtered;
  }, [projets, activeCategory, searchInput, sortOrder]);

  const totalCount = filteredProjets.length;
  const totalPages = Math.max(1, Math.ceil(totalCount / PAGE_SIZE));
  const safePage = Math.min(currentPage, totalPages);

  const paginatedProjets = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE;
    return filteredProjets.slice(start, start + PAGE_SIZE);
  }, [filteredProjets, safePage]);

  const startItem = totalCount === 0 ? 0 : (safePage - 1) * PAGE_SIZE + 1;
  const endItem = Math.min(safePage * PAGE_SIZE, totalCount);

  const pageNumbers: (number | 'ellipsis')[] = [];
  for (let i = 1; i <= totalPages; i++) {
    if (i === 1 || i === totalPages || Math.abs(i - safePage) <= 1) {
      pageNumbers.push(i);
    } else if (pageNumbers[pageNumbers.length - 1] !== 'ellipsis') {
      pageNumbers.push('ellipsis');
    }
  }

  function handlePageChange(nextPage: number, scrollTop = false) {
    setCurrentPage(nextPage);
    if (scrollTop) {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }

  return (
    <main className="min-h-screen bg-z-bg text-z-text pb-24 relative overflow-hidden">
      <StudioLightBackdrop variant="warm" />

      <header className="max-w-7xl mx-auto px-6 pt-32 sm:pt-36 pb-10 relative">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center mb-8">
          <div className="lg:col-span-7 relative z-10">
            <span className="font-sub text-z-blue text-[10px] font-bold uppercase tracking-[0.5em] mb-4 block">
              Archives
            </span>
            <h1 className="font-display font-bold text-5xl sm:text-8xl uppercase tracking-tighter mb-6">
              La <span className="text-glow">Galerie</span>
            </h1>

            <p className="font-body text-z-muted text-sm sm:text-base max-w-2xl leading-relaxed">
              Chaque projet est le fruit d&apos;une écoute attentive et d&apos;une analyse rigoureuse de vos objectifs. Chez Zenith Production, nous décortiquons vos besoins pour concevoir des réalisations visuelles et audiovisuelles sur mesure, sans détour et avec une exigence absolue de qualité.
            </p>
          </div>

          <div className="hidden lg:flex lg:col-span-5 justify-end">
            <ZenithEagleWatch />
          </div>
        </div>

        {/* Barre de recherche, tri & bouton filtres (responsive mobile + PC) */}
        <div className="flex items-center gap-2 sm:gap-3 mb-4">
          <div className="relative flex-1 min-w-0 transition-all duration-200">
            <Search
              size={16}
              className="absolute left-3.5 sm:left-4 top-1/2 -translate-y-1/2 text-z-muted pointer-events-none"
            />
            <input
              type="search"
              value={searchInput}
              onFocus={() => setIsSearchFocused(true)}
              onBlur={() => setIsSearchFocused(false)}
              onChange={(e) => {
                setSearchInput(e.target.value);
                setCurrentPage(1);
              }}
              placeholder="Rechercher par titre, catégorie ou #tag..."
              aria-label="Rechercher un projet"
              className="w-full bg-z-card border border-z-border rounded-xl py-3 sm:py-3.5 pl-10 sm:pl-11 pr-9 text-sm text-z-text placeholder:text-z-muted/60 focus:border-z-blue focus:outline-none transition-colors"
            />
            {searchInput && (
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => {
                  setSearchInput('');
                  setCurrentPage(1);
                }}
                aria-label="Effacer la recherche"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-z-muted hover:text-white transition-colors cursor-pointer"
              >
                <X size={16} />
              </button>
            )}
          </div>

          {/* Tri + bouton filtres (sur mobile, se replient au focus de la recherche) */}
          <div
            className={`flex items-center gap-2 sm:gap-3 shrink-0 transition-all duration-200 ${
              isSearchFocused
                ? 'max-w-0 opacity-0 pointer-events-none overflow-hidden sm:max-w-none sm:opacity-100 sm:pointer-events-auto sm:overflow-visible'
                : 'max-w-[320px] sm:max-w-none opacity-100'
            }`}
          >
            <div className="relative h-[44px] w-[44px] sm:h-[46px] sm:w-48 bg-z-card border border-z-border hover:border-z-blue/40 rounded-xl flex items-center justify-center sm:justify-start sm:px-3.5 gap-2 transition-colors">
              <ArrowUpDown
                size={15}
                className="text-z-blue shrink-0 pointer-events-none"
              />
              <span className="hidden sm:inline text-xs font-sub font-bold uppercase tracking-wider text-z-text truncate pointer-events-none">
                {sortOrder === 'recent'
                  ? 'Plus récents'
                  : sortOrder === 'oldest'
                    ? 'Plus anciens'
                    : 'Ordre A → Z'}
              </span>
              <select
                value={sortOrder}
                onChange={(e) => {
                  setSortOrder(e.target.value as GallerySort);
                  setCurrentPage(1);
                }}
                aria-label="Trier les projets"
                className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
              >
                <option value="recent">Plus récents</option>
                <option value="oldest">Plus anciens</option>
                <option value="az">Ordre A → Z</option>
              </select>
            </div>

            <button
              type="button"
              onClick={() => setShowFilters((prev) => !prev)}
              aria-expanded={showFilters}
              aria-label="Afficher ou masquer les filtres par catégorie"
              className={`relative h-[44px] sm:h-[46px] px-3 sm:px-4 rounded-xl border inline-flex items-center justify-center gap-2 text-[11px] sm:text-xs font-sub font-bold uppercase tracking-wider cursor-pointer transition-colors ${
                showFilters || activeCategory !== 'all'
                  ? 'bg-z-blue/15 border-z-blue text-white'
                  : 'bg-z-card border-z-border text-z-muted hover:text-white hover:border-z-blue/40'
              }`}
            >
              <SlidersHorizontal size={15} className={activeCategory !== 'all' ? 'text-z-blue' : ''} />
              <span className="hidden sm:inline">
                {activeCategoryLabel ? activeCategoryLabel : 'Filtres'}
              </span>
              {activeCategory !== 'all' && (
                <span className="sm:hidden w-1.5 h-1.5 rounded-full bg-z-blue" aria-hidden="true" />
              )}
            </button>
          </div>
        </div>

        {/* Panneau des filtres par catégorie (replié par défaut sur mobile et PC) */}
        {showFilters && (
          <nav
            className="flex flex-wrap gap-2.5 sm:gap-3 p-4 rounded-2xl bg-z-card/70 border border-z-border mb-4 animate-fade-in"
            aria-label="Filtrage par univers"
          >
            <button
              type="button"
              onClick={() => {
                setActiveCategory('all');
                setCurrentPage(1);
                setShowFilters(false);
              }}
              className={`px-4 py-2 rounded-lg text-[10px] font-bold uppercase tracking-wider transition-all border cursor-pointer ${
                activeCategory === 'all'
                  ? 'bg-z-blue text-white border-z-blue shadow-lg shadow-z-blue/20'
                  : 'bg-z-bg text-z-muted border-z-border hover:border-z-blue/40 hover:text-z-text'
              }`}
            >
              Tous ({projets.length})
            </button>

            {categories.map((cat) => {
              const count = projets.filter((p) => p.categorie?.slug === cat.slug).length;
              return (
                <button
                  type="button"
                  key={cat.id}
                  onClick={() => {
                    setActiveCategory(cat.slug);
                    setCurrentPage(1);
                    setShowFilters(false);
                  }}
                  className={`px-4 py-2 rounded-lg text-[10px] font-bold uppercase tracking-wider transition-all border cursor-pointer ${
                    activeCategory === cat.slug
                      ? 'bg-z-blue text-white border-z-blue shadow-lg shadow-z-blue/20'
                      : 'bg-z-bg text-z-muted border-z-border hover:border-z-blue/40 hover:text-z-text'
                  }`}
                >
                  {cat.name} ({count})
                </button>
              );
            })}
          </nav>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-z-blue/10 text-xs text-z-muted font-body">
          <div className="flex flex-wrap items-center gap-2.5">
            <span>
              {totalCount > 0
                ? `Affichage ${startItem}–${endItem} sur ${totalCount} projet${totalCount > 1 ? 's' : ''}`
                : 'Aucun projet trouvé'}
            </span>
            {activeCategoryLabel && (
              <button
                type="button"
                onClick={() => {
                  setActiveCategory('all');
                  setCurrentPage(1);
                }}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-z-blue/15 border border-z-blue/30 text-[10px] font-sub font-bold uppercase tracking-wider text-z-blue hover:text-white cursor-pointer transition-colors"
                title="Retirer le filtre de catégorie"
              >
                {activeCategoryLabel}
                <X size={11} />
              </button>
            )}
          </div>

          {totalPages > 1 && (
            <div className="inline-flex items-center gap-1.5 ml-auto" aria-label="Pagination rapide">
              <button
                type="button"
                disabled={safePage <= 1}
                onClick={() => handlePageChange(safePage - 1)}
                aria-label="Page précédente"
                className="w-8 h-8 rounded-lg bg-z-card border border-z-border flex items-center justify-center text-z-muted hover:text-white hover:border-z-blue/40 disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
              >
                <ChevronLeft size={14} />
              </button>
              <span className="px-2 font-sub text-[11px] font-bold tracking-wider text-z-text/80 tabular-nums">
                {safePage} / {totalPages}
              </span>
              <button
                type="button"
                disabled={safePage >= totalPages}
                onClick={() => handlePageChange(safePage + 1)}
                aria-label="Page suivante"
                className="w-8 h-8 rounded-lg bg-z-card border border-z-border flex items-center justify-center text-z-muted hover:text-white hover:border-z-blue/40 disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
              >
                <ChevronRight size={14} />
              </button>
            </div>
          )}
        </div>
      </header>

      <section className="max-w-7xl mx-auto px-6 relative z-10">
        {paginatedProjets.length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-10">
            {paginatedProjets.map((projet) => (
              <ProjectCard key={projet.id} project={projet} />
            ))}
          </div>
        ) : (
          <div className="text-center py-20 rounded-2xl border border-z-border bg-z-card/40 text-z-muted font-body text-sm space-y-4">
            <p>Aucun projet ne correspond à votre recherche pour le moment.</p>
            {(activeCategory !== 'all' || searchInput) && (
              <button
                type="button"
                onClick={() => {
                  setSearchInput('');
                  setActiveCategory('all');
                  setSortOrder('recent');
                  setCurrentPage(1);
                }}
                className="btn-outline px-5 py-2.5 rounded-lg text-[10px] font-bold uppercase tracking-widest cursor-pointer"
              >
                Réinitialiser les filtres
              </button>
            )}
          </div>
        )}

        {/* Pagination basse */}
        {totalPages > 1 && (
          <nav
            className="mt-16 flex items-center justify-center gap-2 flex-wrap"
            aria-label="Pagination de la galerie"
          >
            <button
              type="button"
              disabled={safePage <= 1}
              onClick={() => handlePageChange(safePage - 1, true)}
              className="px-4 py-2.5 rounded-lg bg-z-card border border-z-border text-xs font-sub font-bold uppercase tracking-wider text-z-muted hover:text-white hover:border-z-blue/40 disabled:opacity-40 disabled:cursor-not-allowed transition-colors flex items-center gap-1.5 cursor-pointer"
            >
              <ChevronLeft size={14} /> Précédent
            </button>

            {pageNumbers.map((item, idx) =>
              item === 'ellipsis' ? (
                <span key={`ellipsis-${idx}`} className="px-2 text-z-muted">
                  …
                </span>
              ) : (
                <button
                  type="button"
                  key={item}
                  onClick={() => handlePageChange(item, true)}
                  aria-current={item === safePage ? 'page' : undefined}
                  className={`w-10 h-10 rounded-lg text-xs font-sub font-bold transition-all border cursor-pointer ${
                    item === safePage
                      ? 'bg-z-blue text-white border-z-blue shadow-lg shadow-z-blue/25'
                      : 'bg-z-card text-z-muted border-z-border hover:border-z-blue/40 hover:text-white'
                  }`}
                >
                  {item}
                </button>
              )
            )}

            <button
              type="button"
              disabled={safePage >= totalPages}
              onClick={() => handlePageChange(safePage + 1, true)}
              className="px-4 py-2.5 rounded-lg bg-z-card border border-z-border text-xs font-sub font-bold uppercase tracking-wider text-z-muted hover:text-white hover:border-z-blue/40 disabled:opacity-40 disabled:cursor-not-allowed transition-colors flex items-center gap-1.5 cursor-pointer"
            >
              Suivant <ChevronRight size={14} />
            </button>
          </nav>
        )}
      </section>
    </main>
  );
}
