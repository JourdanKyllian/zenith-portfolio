'use client';

import { useState, useEffect, useRef } from 'react';
import { X, Loader2, RotateCcw, Clock } from 'lucide-react';
import { formatSingleTag, normalizeTagKey, parseTags } from '@/lib/tags';
import { generateTagsWithAi, GenerateTagsInput } from '@/app/actions/generateTagsWithAi';
import { supabase } from '@/lib/supabase';

interface TagInputProps {
  value: string;
  onChange: (val: string) => void;
  aiContext?: GenerateTagsInput | null;
}

/**
 * Champ de saisie interactif de hashtags avec préfixe `#` intégré,
 * création de badges au clic sur Entrée / virgule, formatage PascalCase
 * et suggestion IA contextuelle (disponible si description + >= 1 sous-projet).
 */
export default function TagInput({ value, onChange, aiContext }: TagInputProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [draft, setDraft] = useState('');
  const [isGenerating, setIsGenerating] = useState(false);
  const [previousValue, setPreviousValue] = useState<string | null>(null);
  const [aiMessage, setAiMessage] = useState<string | null>(null);
  const [cooldownSeconds, setCooldownSeconds] = useState(0);

  const tags = parseTags(value);

  const hasDescription = Boolean(
    aiContext?.description && aiContext.description.replace(/<[^>]*>/g, '').trim().length > 0
  );
  const canSuggestAi = Boolean(aiContext && hasDescription && aiContext.subProjects.length > 0);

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

  const commitDraft = (rawText: string) => {
    const parts = rawText
      .split(',')
      .map((part) => formatSingleTag(part))
      .filter((t): t is string => Boolean(t));
    if (parts.length === 0) {
      setDraft('');
      return;
    }

    const existingKeys = new Set(tags.map((t) => normalizeTagKey(t)));
    const nextTags = [...tags];

    for (const part of parts) {
      const key = normalizeTagKey(part);
      if (!existingKeys.has(key)) {
        existingKeys.add(key);
        nextTags.push(part);
      }
    }

    setPreviousValue(null);
    onChange(nextTags.join(' '));
    setDraft('');
  };

  const removeTag = (tagToRemove: string) => {
    const nextTags = tags.filter((t) => t !== tagToRemove);
    setPreviousValue(null);
    onChange(nextTags.join(' '));
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' || e.key === ',') {
      e.preventDefault();
      if (draft.trim()) {
        commitDraft(draft);
      }
      return;
    }

    if (e.key === 'Backspace' && !draft && tags.length > 0) {
      e.preventDefault();
      removeTag(tags[tags.length - 1]);
    }
  };

  const handleSuggestTags = async () => {
    if (!aiContext || !canSuggestAi || isGenerating || cooldownSeconds > 0) return;

    setIsGenerating(true);
    setAiMessage(null);

    const { data: { session } } = await supabase.auth.getSession();
    const result = await generateTagsWithAi(
      {
        ...aiContext,
        existingTags: tags,
      },
      session?.access_token
    );

    if (result.success && result.tags && result.tags.length > 0) {
      setPreviousValue(value);
      const existingKeys = new Set(tags.map((t) => normalizeTagKey(t)));
      const merged = [...tags];
      for (const suggested of result.tags) {
        const key = normalizeTagKey(suggested);
        if (!existingKeys.has(key)) {
          existingKeys.add(key);
          merged.push(suggested);
        }
      }
      onChange(merged.join(' '));
    } else {
      setAiMessage(result.error || 'Impossible de suggérer des hashtags.');
      if (result.rateLimited && result.retryAfterSeconds) {
        setCooldownSeconds(result.retryAfterSeconds);
      }
    }

    setIsGenerating(false);
  };

  const handleUndoAi = () => {
    if (previousValue === null) return;
    onChange(previousValue);
    setPreviousValue(null);
    setAiMessage(null);
  };

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <label className="text-[10px] uppercase font-bold tracking-widest text-z-muted ml-1">
          Tags (#hashtags)
        </label>

        {canSuggestAi && (
          <div className="flex items-center gap-2">
            {previousValue !== null && (
              <button
                type="button"
                onClick={handleUndoAi}
                className="inline-flex items-center gap-1 px-2 py-1 rounded text-[10px] font-sub font-bold uppercase tracking-wider text-z-muted hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
                title="Revenir aux tags avant l'ajout IA"
              >
                <RotateCcw size={11} />
                Annuler IA
              </button>
            )}

            <div className="relative group">
              <button
                type="button"
                onClick={handleSuggestTags}
                disabled={isGenerating || cooldownSeconds > 0}
                aria-label="Suggérer des hashtags avec l'IA"
                className={`inline-flex items-center justify-center gap-1.5 h-7 px-2.5 rounded-md text-[11px] font-sub font-bold uppercase tracking-wider border transition-all duration-300 ${
                  isGenerating || cooldownSeconds > 0
                    ? 'bg-z-bg/60 border-z-border text-z-muted/60 cursor-not-allowed opacity-60'
                    : 'bg-linear-to-r from-[#C9A227]/20 via-[#E8C864]/15 to-[#9E7B16]/20 border-[#D4AF37]/50 text-[#E6C665] shadow-[0_0_12px_rgba(212,175,55,0.18)] hover:from-[#D4AF37] hover:via-[#EAD07A] hover:to-[#B88B1E] hover:text-[#12121A] hover:border-[#F3DF98] hover:shadow-[0_0_16px_rgba(212,175,55,0.38)] cursor-pointer'
                }`}
              >
                {isGenerating ? (
                  <Loader2 size={12} className="animate-spin" />
                ) : cooldownSeconds > 0 ? (
                  <>
                    <Clock size={11} />
                    <span className="tabular-nums">{cooldownSeconds}s</span>
                  </>
                ) : (
                  <>
                    <svg
                      viewBox="0 0 24 24"
                      fill="currentColor"
                      aria-hidden="true"
                      className="w-3.5 h-3.5 shrink-0"
                    >
                      <path d="M10 2L11.9 7.1L17 9L11.9 10.9L10 16L8.1 10.9L3 9L8.1 7.1L10 2Z" />
                      <path d="M18.5 13L19.4 15.6L22 16.5L19.4 17.4L18.5 20L17.6 17.4L15 16.5L17.6 15.6L18.5 13Z" />
                      <path d="M17.5 3L18.1 4.6L19.7 5.2L18.1 5.8L17.5 7.4L16.9 5.8L15.3 5.2L16.9 4.6L17.5 3Z" />
                    </svg>
                    <span>IA</span>
                  </>
                )}
              </button>

              <div
                role="tooltip"
                className="pointer-events-none absolute right-0 top-full mt-2 w-max max-w-[230px] px-2.5 py-1.5 rounded-md bg-z-card border border-z-border shadow-xl text-[10px] font-body text-z-text/90 opacity-0 -translate-y-1 group-hover:opacity-100 group-hover:translate-y-0 group-focus-within:opacity-100 group-focus-within:translate-y-0 transition-all duration-200 z-20"
              >
                {isGenerating
                  ? 'Analyse du projet et des séquences…'
                  : cooldownSeconds > 0
                  ? `Limite IA atteinte — réessayez dans ${cooldownSeconds}s`
                  : tags.length > 0
                  ? 'Compléter avec de nouveaux #hashtags (sans répéter ceux déjà saisis)'
                  : 'Générer des #hashtags depuis la description et les sous-projets'}
              </div>
            </div>
          </div>
        )}
      </div>

      <div
        onClick={() => inputRef.current?.focus()}
        className="group w-full bg-z-bg border border-z-border rounded-lg p-2.5 focus-within:border-z-blue focus-within:ring-1 focus-within:ring-z-blue/30 transition-all flex flex-wrap items-center gap-2 cursor-text"
      >
        {tags.map((tag) => (
          <span
            key={tag}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-white/5 border border-white/10 text-xs text-z-text/85 font-medium"
          >
            <span>{tag}</span>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                removeTag(tag);
              }}
              aria-label={`Supprimer ${tag}`}
              className="text-z-muted/70 hover:text-white transition-colors cursor-pointer"
            >
              <X size={12} />
            </button>
          </span>
        ))}

        <div className="flex items-center gap-2 flex-1 min-w-44">
          <span
            aria-hidden="true"
            className="inline-flex items-center justify-center w-6 h-6 rounded-md border border-z-blue/60 bg-z-blue/20 text-white text-xs font-bold shrink-0 transition-all group-focus-within:bg-z-blue group-focus-within:border-z-blue group-focus-within:shadow-[0_0_12px_rgba(37,99,235,0.45)]"
          >
            #
          </span>
          <input
            ref={inputRef}
            type="text"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={handleKeyDown}
            onBlur={() => {
              if (draft.trim()) commitDraft(draft);
            }}
            placeholder={tags.length === 0 ? 'Ex: handi sport (Entrée pour ajouter)' : 'Ajouter un tag...'}
            className="w-full bg-transparent text-sm text-z-text placeholder:text-z-muted/40 focus:outline-none py-0.5"
          />
        </div>
      </div>

      {aiMessage && (
        <p className="text-[11px] text-amber-400/90 ml-1">{aiMessage}</p>
      )}

      <p className="text-[11px] text-z-muted/70 ml-1">
        Écrivez normalement (ex : <span className="text-z-text/70">handi sport</span>) puis appuyez sur{' '}
        <kbd className="px-1 py-0.5 rounded bg-white/5 border border-white/10 text-[10px]">Entrée</kbd> →{' '}
        <span className="text-z-text/70">#HandiSport</span>.
      </p>
    </div>
  );
}
