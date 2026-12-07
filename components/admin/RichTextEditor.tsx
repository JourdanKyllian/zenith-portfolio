'use client';

import { useEffect, useRef } from 'react';
import { Bold, Italic, Underline, List, ListOrdered, Highlighter, RemoveFormatting } from 'lucide-react';

interface RichTextEditorProps {
  value: string;
  onChange: (html: string) => void;
  placeholder?: string;
}

/**
 * Éditeur de texte riche léger basé sur `contentEditable` pour mettre en page
 * les descriptions de tâches (gras, italique, souligné, listes, surlignage).
 */
export default function RichTextEditor({
  value,
  onChange,
  placeholder = 'Décrivez la tâche, ajoutez des étapes ou des liens...',
}: RichTextEditorProps) {
  const editorRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (editorRef.current && editorRef.current.innerHTML !== value) {
      editorRef.current.innerHTML = value;
    }
  }, [value]);

  function exec(command: string, arg?: string) {
    editorRef.current?.focus();
    document.execCommand(command, false, arg);
    if (editorRef.current) {
      onChange(editorRef.current.innerHTML);
    }
  }

  return (
    <div className="rounded-xl border border-z-border bg-z-bg overflow-hidden focus-within:border-z-blue transition-colors">
      <div className="flex flex-wrap items-center gap-1 px-2.5 py-2 border-b border-z-border bg-white/[0.03]">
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

        <span className="w-px h-4 bg-z-border mx-1" />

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

        <span className="w-px h-4 bg-z-border mx-1" />

        <button
          type="button"
          onMouseDown={(e) => {
            e.preventDefault();
            exec('hiliteColor', 'rgba(0, 123, 255, 0.28)');
          }}
          title="Surligner en bleu Zenith"
          className="p-1.5 rounded-lg text-z-blue hover:bg-z-blue/15 cursor-pointer transition-colors"
        >
          <Highlighter size={14} />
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

      <div className="relative">
        {!value && (
          <p className="pointer-events-none absolute top-3 left-3.5 text-xs text-z-muted/45 select-none">
            {placeholder}
          </p>
        )}
        <div
          ref={editorRef}
          contentEditable
          suppressContentEditableWarning
          onInput={(e) => onChange(e.currentTarget.innerHTML)}
          className="min-h-[140px] max-h-[260px] overflow-y-auto p-3.5 text-sm text-white focus:outline-none [&_ul]:list-disc [&_ul]:pl-5 [&_ol]:list-decimal [&_ol]:pl-5 [&_li]:my-0.5"
        />
      </div>
    </div>
  );
}
