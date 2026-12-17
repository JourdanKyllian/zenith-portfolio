'use client';

import { useEffect, useRef, useState } from 'react';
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
} from 'lucide-react';

interface MoodboardDocumentEditorProps {
  initialHtml: string;
  onChange: (html: string) => void;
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

/**
 * Éditeur de document façon traitement de texte sur feuille blanche fixe (format A4),
 * sans défilement horizontal, avec barre d'outils complète (gras, italique, souligné,
 * barré, tailles, couleurs, surlignage, alignements, listes et zoom).
 */
export default function MoodboardDocumentEditor({
  initialHtml,
  onChange,
}: MoodboardDocumentEditorProps) {
  const editorRef = useRef<HTMLDivElement>(null);
  const hasInitializedRef = useRef(false);
  const [zoom, setZoom] = useState(100);
  const [openMenu, setOpenMenu] = useState<'color' | 'highlight' | null>(null);
  const [selectedSize, setSelectedSize] = useState(15);
  const [isEmpty, setIsEmpty] = useState(
    initialHtml.replace(/<[^>]*>/g, '').trim().length === 0
  );
  const toolbarRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (hasInitializedRef.current || !editorRef.current) return;
    hasInitializedRef.current = true;
    editorRef.current.innerHTML = initialHtml;
    setIsEmpty(
      editorRef.current.innerText.trim().length === 0 &&
        !editorRef.current.innerHTML.includes('<li')
    );
  }, [initialHtml]);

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

  function emitChange() {
    if (!editorRef.current) return;
    const html = editorRef.current.innerHTML;
    setIsEmpty(
      editorRef.current.innerText.trim().length === 0 && !html.includes('<li')
    );
    onChange(html);
  }

  function exec(command: string, value?: string) {
    editorRef.current?.focus();
    document.execCommand(command, false, value);
    emitChange();
  }

  function handleSizeChange(sizePx: number) {
    setSelectedSize(sizePx);
    const editor = editorRef.current;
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
    emitChange();
  }

  function changeZoom(delta: number) {
    const idx = ZOOM_STEPS.indexOf(zoom);
    const nextIdx = Math.min(Math.max(idx + delta, 0), ZOOM_STEPS.length - 1);
    setZoom(ZOOM_STEPS[nextIdx]);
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

        {/* Contrôle du zoom */}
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
        </div>
      </div>

      {/* FEUILLE BLANCHE FIXE (SANS SCROLL HORIZONTAL) */}
      <div className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden custom-scrollbar p-4 sm:p-8 flex justify-center items-start">
        <div
          className="w-full max-w-[794px] min-h-[760px] bg-white text-[#111827] rounded-xl shadow-[0_20px_60px_rgba(0,0,0,0.55)] border border-white/15 relative transition-all duration-150"
          style={{ zoom: `${zoom}%` }}
        >
          {isEmpty && (
            <span className="pointer-events-none absolute top-10 left-8 sm:left-12 text-sm text-gray-400 select-none">
              Rédigez votre moodboard, brief créatif ou note ici…
            </span>
          )}
          <div
            ref={editorRef}
            dir="ltr"
            contentEditable
            suppressContentEditableWarning
            onInput={emitChange}
            onBlur={emitChange}
            className="w-full min-h-[760px] px-7 sm:px-12 py-9 sm:py-10 text-[15px] leading-relaxed focus:outline-none break-words [&_ul]:list-disc [&_ul]:pl-6 [&_ol]:list-decimal [&_ol]:pl-6 [&_li]:my-1"
          />
        </div>
      </div>
    </div>
  );
}
