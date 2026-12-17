'use client';

import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Bold,
  Italic,
  Underline,
  Strikethrough,
  AlignLeft,
  AlignCenter,
  AlignRight,
  AlignJustify,
  List,
  ListOrdered,
  Undo2,
  Redo2,
  RemoveFormatting,
  Highlighter,
  Palette,
  ZoomIn,
  ZoomOut,
  FilePlus2,
  Trash2,
  Download,
} from 'lucide-react';

interface MoodboardDocumentEditorProps {
  title?: string;
  initialHtml: string;
  clientName?: string | null;
  onChange: (serializedContent: string) => void;
}

const TEXT_COLORS = [
  { label: 'Noir', value: '#111827' },
  { label: 'Gris foncé', value: '#4B5563' },
  { label: 'Bleu Zenith', value: '#007BFF' },
  { label: 'Bleu marine', value: '#1E3A8A' },
  { label: 'Rouge', value: '#DC2626' },
  { label: 'Orange', value: '#EA580C' },
  { label: 'Vert', value: '#16A34A' },
  { label: 'Violet', value: '#7C3AED' },
];

const HIGHLIGHT_COLORS = [
  { label: 'Aucun', value: 'transparent' },
  { label: 'Jaune', value: '#FEF08A' },
  { label: 'Bleu clair', value: '#BFDBFE' },
  { label: 'Vert clair', value: '#BBF7D0' },
  { label: 'Rose clair', value: '#FBCFE8' },
  { label: 'Orange clair', value: '#FED7AA' },
];

const FONT_SIZES = [10, 11, 12, 14, 15, 18, 20, 24, 28, 32, 36, 48];
const ZOOM_STEPS = [75, 90, 100, 115, 125];

function parsePages(raw: string): string[] {
  if (raw.startsWith('{"zenithPages":true,')) {
    try {
      const parsed = JSON.parse(raw) as { zenithPages?: boolean; pages?: unknown };
      if (parsed.zenithPages && Array.isArray(parsed.pages) && parsed.pages.length > 0) {
        return parsed.pages.map((p) => (typeof p === 'string' ? p : ''));
      }
    } catch {
      // Fallback en page unique si JSON invalide
    }
  }
  return [raw];
}

function serializePages(pages: string[]): string {
  if (pages.length <= 1) return pages[0] ?? '';
  return JSON.stringify({ zenithPages: true, pages });
}

function isHtmlEmpty(html: string): boolean {
  return (
    html
      .replace(/<[^>]*>/g, '')
      .replace(/\u200B/g, '')
      .trim().length === 0 && !html.includes('<li')
  );
}

/**
 * Éditeur de document multi-pages façon traitement de texte sur feuilles blanches fixes (format A4),
 * avec Ctrl+Entrée pour insérer une nouvelle page, logo Zenith bleu sur la page 1,
 * nom du client dédié et barre d'outils complète.
 */
export default function MoodboardDocumentEditor({
  title = 'Moodboard',
  initialHtml,
  clientName,
  onChange,
}: MoodboardDocumentEditorProps) {
  const [pages, setPages] = useState<string[]>(() => parsePages(initialHtml));
  const [activePageIndex, setActivePageIndex] = useState(0);
  const [zoom, setZoom] = useState(100);
  const [openMenu, setOpenMenu] = useState<'color' | 'highlight' | null>(null);
  const [selectedSize, setSelectedSize] = useState(15);
  const [printPages, setPrintPages] = useState<string[] | null>(null);

  const pageRefs = useRef<Array<HTMLDivElement | null>>([]);
  const pagesDataRef = useRef<string[]>(pages);
  const initializedCountRef = useRef(0);
  const pendingFocusIndexRef = useRef<number | null>(null);
  const toolbarRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    pages.forEach((html, idx) => {
      const el = pageRefs.current[idx];
      if (el && el.dataset.initialized !== 'true') {
        el.innerHTML = html;
        el.dataset.initialized = 'true';
      }
    });
    initializedCountRef.current = pages.length;

    if (pendingFocusIndexRef.current !== null) {
      const target = pageRefs.current[pendingFocusIndexRef.current];
      pendingFocusIndexRef.current = null;
      if (target) {
        target.focus();
        target.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    }
  }, [pages]);

  useEffect(() => {
    if (!openMenu) return;
    const handleOutside = (e: MouseEvent) => {
      if (toolbarRef.current && !toolbarRef.current.contains(e.target as Node)) {
        setOpenMenu(null);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [openMenu]);

  function syncPageHtml(idx: number) {
    const el = pageRefs.current[idx];
    if (!el) return;
    const nextPages = [...pagesDataRef.current];
    nextPages[idx] = el.innerHTML;
    pagesDataRef.current = nextPages;
    setPages(nextPages);
    onChange(serializePages(nextPages));
  }

  function insertNewPageAfter(idx: number) {
    const nextPages = [...pagesDataRef.current];
    nextPages.splice(idx + 1, 0, '');
    pagesDataRef.current = nextPages;
    pendingFocusIndexRef.current = idx + 1;
    setActivePageIndex(idx + 1);
    setPages(nextPages);
    onChange(serializePages(nextPages));
  }

  function removePageAt(idx: number) {
    if (pagesDataRef.current.length <= 1) return;
    const nextPages = pagesDataRef.current.filter((_, i) => i !== idx);
    pagesDataRef.current = nextPages;
    // Réinitialise les refs DOM pour refléter le nouvel indexation
    pageRefs.current.forEach((el) => {
      if (el) delete el.dataset.initialized;
    });
    const nextFocus = Math.max(0, idx - 1);
    pendingFocusIndexRef.current = nextFocus;
    setActivePageIndex(nextFocus);
    setPages(nextPages);
    onChange(serializePages(nextPages));
  }

  function exec(command: string, value?: string) {
    const el = pageRefs.current[activePageIndex] ?? pageRefs.current[0];
    if (!el) return;
    el.focus();
    document.execCommand(command, false, value);
    syncPageHtml(activePageIndex);
  }

  function handleSizeChange(sizePx: number) {
    setSelectedSize(sizePx);
    const editor = pageRefs.current[activePageIndex] ?? pageRefs.current[0];
    if (!editor) return;
    editor.focus();

    const selection = window.getSelection();
    if (selection && !selection.isCollapsed) {
      document.execCommand('fontSize', false, '7');
      const fonts = editor.querySelectorAll('font[size="7"]');
      fonts.forEach((fontEl) => {
        const span = document.createElement('span');
        span.style.fontSize = `${sizePx}px`;
        span.innerHTML = fontEl.innerHTML;
        fontEl.replaceWith(span);
      });
    } else {
      const span = document.createElement('span');
      span.style.fontSize = `${sizePx}px`;
      span.appendChild(document.createTextNode('\u200B'));
      if (selection && selection.rangeCount > 0) {
        const range = selection.getRangeAt(0);
        range.insertNode(span);
        const nextRange = document.createRange();
        nextRange.setStart(span.firstChild!, 1);
        nextRange.collapse(true);
        selection.removeAllRanges();
        selection.addRange(nextRange);
      } else {
        editor.appendChild(span);
      }
    }
    syncPageHtml(activePageIndex);
  }

  function changeZoom(delta: number) {
    const idx = ZOOM_STEPS.indexOf(zoom);
    const nextIdx = Math.min(Math.max(idx + delta, 0), ZOOM_STEPS.length - 1);
    setZoom(ZOOM_STEPS[nextIdx]);
  }

  function handleExportPdf() {
    const snapshot = pagesDataRef.current.map((fallback, idx) => {
      const el = pageRefs.current[idx];
      return el ? el.innerHTML : fallback;
    });
    const prevTitle = document.title;
    document.title = title.trim() || 'Moodboard';
    setPrintPages(snapshot);
    document.body.classList.add('printing-moodboard');

    const cleanup = () => {
      document.body.classList.remove('printing-moodboard');
      document.title = prevTitle;
      setPrintPages(null);
      window.removeEventListener('afterprint', cleanup);
    };

    window.addEventListener('afterprint', cleanup);
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        window.print();
      });
    });
  }

  return (
    <div className="flex-1 min-h-0 flex flex-col bg-[#0C101B]">
      {/* BARRE D'OUTILS TRAITEMENT DE TEXTE */}
      <div
        ref={toolbarRef}
        className="px-3 py-2 border-b border-z-border bg-z-card/90 flex flex-wrap items-center gap-1 shrink-0"
      >
        <div className="flex items-center gap-0.5 pr-2 border-r border-z-border/70">
          <button
            type="button"
            onMouseDown={(e) => {
              e.preventDefault();
              exec('undo');
            }}
            title="Annuler"
            className="p-1.5 rounded-lg text-z-muted hover:text-white hover:bg-white/10 cursor-pointer transition-colors"
          >
            <Undo2 size={14} />
          </button>
          <button
            type="button"
            onMouseDown={(e) => {
              e.preventDefault();
              exec('redo');
            }}
            title="Rétablir"
            className="p-1.5 rounded-lg text-z-muted hover:text-white hover:bg-white/10 cursor-pointer transition-colors"
          >
            <Redo2 size={14} />
          </button>
        </div>

        <div className="pr-2 border-r border-z-border/70">
          <select
            value={selectedSize}
            onChange={(e) => handleSizeChange(Number(e.target.value))}
            title="Taille de police"
            className="bg-z-bg border border-z-border rounded-lg px-2 py-1 text-[11px] font-mono tabular-nums text-white focus:border-z-blue focus:outline-none cursor-pointer"
          >
            {FONT_SIZES.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-0.5 pr-2 border-r border-z-border/70">
          <button
            type="button"
            onMouseDown={(e) => {
              e.preventDefault();
              exec('bold');
            }}
            title="Gras"
            className="p-1.5 rounded-lg text-z-muted hover:text-white hover:bg-white/10 cursor-pointer transition-colors"
          >
            <Bold size={14} />
          </button>
          <button
            type="button"
            onMouseDown={(e) => {
              e.preventDefault();
              exec('italic');
            }}
            title="Italique"
            className="p-1.5 rounded-lg text-z-muted hover:text-white hover:bg-white/10 cursor-pointer transition-colors"
          >
            <Italic size={14} />
          </button>
          <button
            type="button"
            onMouseDown={(e) => {
              e.preventDefault();
              exec('underline');
            }}
            title="Souligné"
            className="p-1.5 rounded-lg text-z-muted hover:text-white hover:bg-white/10 cursor-pointer transition-colors"
          >
            <Underline size={14} />
          </button>
          <button
            type="button"
            onMouseDown={(e) => {
              e.preventDefault();
              exec('strikeThrough');
            }}
            title="Barré"
            className="p-1.5 rounded-lg text-z-muted hover:text-white hover:bg-white/10 cursor-pointer transition-colors"
          >
            <Strikethrough size={14} />
          </button>
        </div>

        {/* Couleur texte & Surlignage */}
        <div className="flex items-center gap-0.5 pr-2 border-r border-z-border/70 relative">
          <div className="relative">
            <button
              type="button"
              onMouseDown={(e) => {
                e.preventDefault();
                setOpenMenu((prev) => (prev === 'color' ? null : 'color'));
              }}
              title="Couleur du texte"
              className="p-1.5 rounded-lg text-z-muted hover:text-white hover:bg-white/10 cursor-pointer transition-colors"
            >
              <Palette size={14} />
            </button>
            {openMenu === 'color' && (
              <div className="absolute left-0 top-full mt-1.5 z-30 p-2 rounded-xl bg-z-card border border-z-border shadow-2xl flex items-center gap-1.5">
                {TEXT_COLORS.map((c) => (
                  <button
                    key={c.value}
                    type="button"
                    title={c.label}
                    onMouseDown={(e) => {
                      e.preventDefault();
                      exec('foreColor', c.value);
                      setOpenMenu(null);
                    }}
                    className="w-5 h-5 rounded-full border border-white/25 cursor-pointer hover:scale-110 transition-transform"
                    style={{ backgroundColor: c.value }}
                  />
                ))}
              </div>
            )}
          </div>

          <div className="relative">
            <button
              type="button"
              onMouseDown={(e) => {
                e.preventDefault();
                setOpenMenu((prev) => (prev === 'highlight' ? null : 'highlight'));
              }}
              title="Surligner"
              className="p-1.5 rounded-lg text-z-muted hover:text-white hover:bg-white/10 cursor-pointer transition-colors"
            >
              <Highlighter size={14} />
            </button>
            {openMenu === 'highlight' && (
              <div className="absolute left-0 top-full mt-1.5 z-30 p-2 rounded-xl bg-z-card border border-z-border shadow-2xl flex items-center gap-1.5">
                {HIGHLIGHT_COLORS.map((c) => (
                  <button
                    key={c.value}
                    type="button"
                    title={c.label}
                    onMouseDown={(e) => {
                      e.preventDefault();
                      exec('hiliteColor', c.value);
                      setOpenMenu(null);
                    }}
                    className="w-5 h-5 rounded-full border border-white/25 cursor-pointer hover:scale-110 transition-transform flex items-center justify-center text-[9px] text-white"
                    style={{
                      backgroundColor: c.value === 'transparent' ? '#1E293B' : c.value,
                    }}
                  >
                    {c.value === 'transparent' ? '×' : ''}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Alignement */}
        <div className="flex items-center gap-0.5 pr-2 border-r border-z-border/70">
          <button
            type="button"
            onMouseDown={(e) => {
              e.preventDefault();
              exec('justifyLeft');
            }}
            title="Aligner à gauche"
            className="p-1.5 rounded-lg text-z-muted hover:text-white hover:bg-white/10 cursor-pointer transition-colors"
          >
            <AlignLeft size={14} />
          </button>
          <button
            type="button"
            onMouseDown={(e) => {
              e.preventDefault();
              exec('justifyCenter');
            }}
            title="Centrer"
            className="p-1.5 rounded-lg text-z-muted hover:text-white hover:bg-white/10 cursor-pointer transition-colors"
          >
            <AlignCenter size={14} />
          </button>
          <button
            type="button"
            onMouseDown={(e) => {
              e.preventDefault();
              exec('justifyRight');
            }}
            title="Aligner à droite"
            className="p-1.5 rounded-lg text-z-muted hover:text-white hover:bg-white/10 cursor-pointer transition-colors"
          >
            <AlignRight size={14} />
          </button>
          <button
            type="button"
            onMouseDown={(e) => {
              e.preventDefault();
              exec('justifyFull');
            }}
            title="Justifier"
            className="p-1.5 rounded-lg text-z-muted hover:text-white hover:bg-white/10 cursor-pointer transition-colors"
          >
            <AlignJustify size={14} />
          </button>
        </div>

        {/* Listes & Effacer formatage */}
        <div className="flex items-center gap-0.5 pr-2 border-r border-z-border/70">
          <button
            type="button"
            onMouseDown={(e) => {
              e.preventDefault();
              exec('insertUnorderedList');
            }}
            title="Liste à puces"
            className="p-1.5 rounded-lg text-z-muted hover:text-white hover:bg-white/10 cursor-pointer transition-colors"
          >
            <List size={14} />
          </button>
          <button
            type="button"
            onMouseDown={(e) => {
              e.preventDefault();
              exec('insertOrderedList');
            }}
            title="Liste numérotée"
            className="p-1.5 rounded-lg text-z-muted hover:text-white hover:bg-white/10 cursor-pointer transition-colors"
          >
            <ListOrdered size={14} />
          </button>
          <button
            type="button"
            onMouseDown={(e) => {
              e.preventDefault();
              exec('removeFormat');
            }}
            title="Effacer la mise en forme"
            className="p-1.5 rounded-lg text-z-muted hover:text-white hover:bg-white/10 cursor-pointer transition-colors"
          >
            <RemoveFormatting size={14} />
          </button>
        </div>

        {/* Ajouter une page (Ctrl+Entrée) */}
        <div className="flex items-center gap-1 pr-2 border-r border-z-border/70">
          <button
            type="button"
            onClick={() => insertNewPageAfter(activePageIndex)}
            title="Nouvelle page (Ctrl + Entrée)"
            className="px-2 py-1 rounded-lg bg-z-blue/15 border border-z-blue/30 text-z-blue hover:bg-z-blue hover:text-white text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer transition-colors"
          >
            <FilePlus2 size={13} />
            <span className="hidden sm:inline">Page</span>
          </button>
        </div>

        {/* Contrôle du zoom & Export PDF A4 */}
        <div className="flex items-center gap-1 ml-auto">
          <button
            type="button"
            onClick={() => changeZoom(-1)}
            disabled={zoom <= ZOOM_STEPS[0]}
            title="Dézoomer"
            className="p-1.5 rounded-lg text-z-muted hover:text-white hover:bg-white/10 disabled:opacity-35 cursor-pointer transition-colors"
          >
            <ZoomOut size={14} />
          </button>
          <span className="text-[11px] font-mono text-z-muted tabular-nums w-10 text-center">
            {zoom}%
          </span>
          <button
            type="button"
            onClick={() => changeZoom(1)}
            disabled={zoom >= ZOOM_STEPS[ZOOM_STEPS.length - 1]}
            title="Zoomer"
            className="p-1.5 rounded-lg text-z-muted hover:text-white hover:bg-white/10 disabled:opacity-35 cursor-pointer transition-colors"
          >
            <ZoomIn size={14} />
          </button>

          <button
            type="button"
            onClick={handleExportPdf}
            title="Télécharger en PDF (format A4)"
            className="ml-1 px-2.5 py-1 rounded-lg bg-white/5 border border-z-border hover:border-z-blue/50 text-white text-[11px] font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
          >
            <Download size={13} className="text-z-blue" />
            PDF
          </button>
        </div>
      </div>

      {/* FEUILLES BLANCHES A4 MULTI-PAGES (794×1123px, SANS SCROLL HORIZONTAL) */}
      <div className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden custom-scrollbar p-4 sm:p-8 flex flex-col items-center gap-6">
        {pages.map((pageHtml, idx) => {
          const empty = isHtmlEmpty(pageHtml);
          return (
            <div
              key={idx}
              className="w-full max-w-[794px] min-h-[1123px] bg-white text-[#111827] rounded-xl shadow-[0_20px_60px_rgba(0,0,0,0.55)] border border-white/15 relative transition-all duration-150 shrink-0 flex flex-col"
              style={{ zoom: `${zoom}%` }}
            >
              {/* EN-TÊTE PAGE 1 : LOGO ZENITH BLEU + CLIENT DÉDIÉ */}
              {idx === 0 ? (
                <div className="px-7 sm:px-12 pt-7 pb-4 border-b border-gray-200 flex flex-wrap items-center justify-between gap-3 select-none shrink-0">
                  <div className="flex flex-col leading-none">
                    <span className="font-martyric text-2xl sm:text-3xl text-[#007BFF] tracking-wide">
                      ZENITH
                    </span>
                    <span className="font-sub text-[9px] font-bold uppercase tracking-[0.35em] text-[#007BFF]/80 mt-0.5">
                      Production
                    </span>
                  </div>

                  {clientName && (
                    <div className="text-right">
                      <span className="block text-[9px] font-sub font-bold uppercase tracking-[0.2em] text-gray-400">
                        Client dédié
                      </span>
                      <span className="text-xs sm:text-sm font-bold text-[#111827]">
                        {clientName}
                      </span>
                    </div>
                  )}
                </div>
              ) : (
                <div className="px-7 sm:px-12 pt-5 pb-2 border-b border-gray-100 flex items-center justify-between text-[10px] font-mono text-gray-400 select-none shrink-0">
                  <span>{title}</span>
                  {pages.length > 1 && (
                    <button
                      type="button"
                      onClick={() => removePageAt(idx)}
                      title="Supprimer cette page"
                      className="inline-flex items-center gap-1 text-red-400 hover:text-red-600 cursor-pointer"
                    >
                      <Trash2 size={11} />
                      Supprimer la page
                    </button>
                  )}
                </div>
              )}

              <div className="relative flex-1 flex flex-col">
                {empty && (
                  <span className="pointer-events-none absolute top-8 left-7 sm:left-12 text-sm text-gray-400 select-none">
                    {idx === 0
                      ? 'Rédigez votre moodboard… (Ctrl + Entrée pour ajouter une page)'
                      : `Page ${idx + 1} — continuez votre document…`}
                  </span>
                )}
                <div
                  ref={(el) => {
                    pageRefs.current[idx] = el;
                  }}
                  dir="ltr"
                  contentEditable
                  suppressContentEditableWarning
                  onFocus={() => setActivePageIndex(idx)}
                  onInput={() => syncPageHtml(idx)}
                  onBlur={() => syncPageHtml(idx)}
                  onKeyDown={(e) => {
                    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
                      e.preventDefault();
                      insertNewPageAfter(idx);
                    }
                  }}
                  className="w-full flex-1 px-7 sm:px-12 py-7 sm:py-8 text-[15px] leading-relaxed focus:outline-none break-words [&_ul]:list-disc [&_ul]:pl-6 [&_ol]:list-decimal [&_ol]:pl-6 [&_li]:my-1"
                />
              </div>

              {/* PIED DE PAGE A4 : NUMÉROTATION EN BAS À DROITE DANS LA MARGE BASSE */}
              <div className="px-7 sm:px-12 pb-6 pt-3 flex items-center justify-end text-[11px] font-mono text-gray-400 select-none shrink-0">
                <span>
                  Page {idx + 1} / {pages.length}
                </span>
              </div>
            </div>
          );
        })}
      </div>

      {/* PORTAIL D'IMPRESSION / EXPORT PDF A4 */}
      {printPages &&
        typeof document !== 'undefined' &&
        createPortal(
          <div id="moodboard-print-portal" className="hidden">
            {printPages.map((html, idx) => (
              <div key={idx} className="moodboard-print-page">
                {idx === 0 ? (
                  <div className="px-12 pt-9 pb-4 border-b border-gray-200 flex items-center justify-between gap-3 shrink-0">
                    <div className="flex flex-col leading-none">
                      <span className="font-martyric text-3xl text-[#007BFF] tracking-wide">
                        ZENITH
                      </span>
                      <span className="font-sub text-[9px] font-bold uppercase tracking-[0.35em] text-[#007BFF]/80 mt-0.5">
                        Production
                      </span>
                    </div>
                    {clientName && (
                      <div className="text-right">
                        <span className="block text-[9px] font-sub font-bold uppercase tracking-[0.2em] text-gray-400">
                          Client dédié
                        </span>
                        <span className="text-sm font-bold text-[#111827]">
                          {clientName}
                        </span>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="px-12 pt-6 pb-2 border-b border-gray-100 text-[10px] font-mono text-gray-400 shrink-0">
                    {title}
                  </div>
                )}

                <div
                  className="flex-1 px-12 py-8 text-[15px] leading-relaxed break-words [&_ul]:list-disc [&_ul]:pl-6 [&_ol]:list-decimal [&_ol]:pl-6 [&_li]:my-1"
                  dangerouslySetInnerHTML={{ __html: html }}
                />

                <div className="px-12 pb-7 pt-3 flex items-center justify-end text-[11px] font-mono text-gray-400 shrink-0">
                  <span>
                    Page {idx + 1} / {printPages.length}
                  </span>
                </div>
              </div>
            ))}
          </div>,
          document.body
        )}
    </div>
  );
}
