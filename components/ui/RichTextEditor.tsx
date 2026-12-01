"use client";

import React, { useRef, useEffect, useState } from 'react';
import { Bold, Italic, Underline, Sparkles, RotateCcw, Loader2, Clock } from 'lucide-react';
import { formatTextWithAi } from '@/app/actions/formatTextWithAi';

interface RichTextEditorProps {
  value: string;
  onChange: (val: string) => void;
  placeholder?: string;
  minHeight?: string;
}

/**
 * Éditeur de texte enrichi (WYSIWYG) s'appuyant sur l'attribut `contentEditable`.
 * Fournit des options de formatage basiques (Gras, Italique, Souligné) et un assistant IA
 * respectant les règles éditoriales de `config/EDITOR_AI_RULES.md`.
 *
 * @param {RichTextEditorProps} props - Contenu HTML lié et callbacks de mutation.
 */
export default function RichTextEditor({ value, onChange, placeholder, minHeight = "150px" }: RichTextEditorProps) {
  const editorRef = useRef<HTMLDivElement>(null);
  const isFocused = useRef(false);

  const [isFormatting, setIsFormatting] = useState(false);
  const [previousHtml, setPreviousHtml] = useState<string | null>(null);
  const [aiMessage, setAiMessage] = useState<string | null>(null);
  const [cooldownSeconds, setCooldownSeconds] = useState(0);

  useEffect(() => {
    if (editorRef.current && !isFocused.current && editorRef.current.innerHTML !== value) {
      editorRef.current.innerHTML = value || '';
    }
  }, [value]);

  useEffect(() => {
    if (cooldownSeconds <= 0) return;
    const timer = setTimeout(() => {
      setCooldownSeconds((prev) => {
        if (prev <= 1) {
          setAiMessage(null);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearTimeout(timer);
  }, [cooldownSeconds]);

  const emitChange = () => {
    if (editorRef.current) {
      onChange(editorRef.current.innerHTML);
    }
  };

  /**
   * Exécute une commande de formatage sur la sélection textuelle active.
   * L'utilisation de `preventDefault` empêche le navigateur de faire perdre le focus au curseur.
   */
  const handleCommand = (command: string, e: React.MouseEvent) => {
    e.preventDefault();
    document.execCommand(command, false, undefined);
    emitChange();
    editorRef.current?.focus();
  };

  async function handleAiFormat() {
    if (isFormatting || cooldownSeconds > 0) return;

    const currentHtml = editorRef.current?.innerHTML ?? value;
    setIsFormatting(true);
    setAiMessage(null);

    const result = await formatTextWithAi(currentHtml);

    if (result.success && result.html) {
      setPreviousHtml(currentHtml);
      if (editorRef.current) {
        editorRef.current.innerHTML = result.html;
      }
      onChange(result.html);
    } else {
      setAiMessage(result.error || "Impossible de corriger le texte.");
      if (result.rateLimited && result.retryAfterSeconds) {
        setCooldownSeconds(result.retryAfterSeconds);
      }
    }

    setIsFormatting(false);
  }

  function handleUndoAi() {
    if (previousHtml === null) return;
    if (editorRef.current) {
      editorRef.current.innerHTML = previousHtml;
    }
    onChange(previousHtml);
    setPreviousHtml(null);
    setAiMessage(null);
  }

  return (
    <div className="w-full bg-z-bg border border-z-border rounded-lg overflow-hidden focus-within:border-z-blue transition-colors">
      <div className="flex flex-wrap items-center justify-between gap-2 p-2 border-b border-z-border bg-z-card/80">
        <div className="flex items-center gap-1">
          <button
            type="button"
            onMouseDown={(e) => handleCommand('bold', e)}
            className="p-1.5 hover:bg-white/10 rounded text-z-muted hover:text-white transition-colors cursor-pointer"
            title="Gras"
          >
            <Bold size={14} />
          </button>
          <button
            type="button"
            onMouseDown={(e) => handleCommand('italic', e)}
            className="p-1.5 hover:bg-white/10 rounded text-z-muted hover:text-white transition-colors cursor-pointer"
            title="Italique"
          >
            <Italic size={14} />
          </button>
          <button
            type="button"
            onMouseDown={(e) => handleCommand('underline', e)}
            className="p-1.5 hover:bg-white/10 rounded text-z-muted hover:text-white transition-colors cursor-pointer"
            title="Souligné"
          >
            <Underline size={14} />
          </button>
        </div>

        <div className="flex items-center gap-2">
          {previousHtml !== null && (
            <button
              type="button"
              onClick={handleUndoAi}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded text-[10px] font-sub font-bold uppercase tracking-wider text-z-muted hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
              title="Revenir au texte avant l'intervention de l'IA"
            >
              <RotateCcw size={12} />
              Annuler IA
            </button>
          )}

          <button
            type="button"
            onClick={handleAiFormat}
            disabled={isFormatting || cooldownSeconds > 0}
            className={`inline-flex items-center gap-1.5 px-3 py-1 rounded text-[10px] font-sub font-bold uppercase tracking-wider border transition-all ${
              isFormatting || cooldownSeconds > 0
                ? 'bg-z-bg/60 border-z-border text-z-muted/60 cursor-not-allowed opacity-60'
                : 'bg-z-blue/10 border-z-blue/30 text-z-blue hover:bg-z-blue hover:text-white cursor-pointer'
            }`}
            title="Corriger l'orthographe et mettre en page avec l'IA"
          >
            {isFormatting ? (
              <>
                <Loader2 size={12} className="animate-spin" />
                Correction...
              </>
            ) : cooldownSeconds > 0 ? (
              <>
                <Clock size={12} />
                Patientez {cooldownSeconds}s
              </>
            ) : (
              <>
                <Sparkles size={12} />
                Corriger &amp; mettre en forme
              </>
            )}
          </button>
        </div>
      </div>

      {aiMessage && (
        <div className="px-3 py-2 bg-amber-500/10 border-b border-amber-500/20 text-amber-300 text-[11px] font-body">
          {aiMessage}
        </div>
      )}

      <div
        ref={editorRef}
        contentEditable
        onFocus={() => { isFocused.current = true; }}
        onBlur={() => { isFocused.current = false; emitChange(); }}
        onInput={emitChange}
        className="p-4 text-sm focus:outline-none text-z-text rich-editor-content leading-relaxed"
        style={{ minHeight }}
        data-placeholder={placeholder}
      />
    </div>
  );
}
