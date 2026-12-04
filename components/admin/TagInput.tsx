'use client';

import { useState } from 'react';
import { X, Hash } from 'lucide-react';
import { formatSingleTag, parseTags } from '@/lib/tags';

interface TagInputProps {
  value: string;
  onChange: (val: string) => void;
}

/**
 * Champ de saisie interactif de hashtags avec préfixe `#` intégré,
 * création de badges au clic sur Entrée / virgule et formatage PascalCase automatique.
 */
export default function TagInput({ value, onChange }: TagInputProps) {
  const [draft, setDraft] = useState('');
  const tags = parseTags(value);

  const commitDraft = (rawText: string) => {
    const parts = rawText.split(',').map((part) => formatSingleTag(part)).filter((t): t is string => Boolean(t));
    if (parts.length === 0) {
      setDraft('');
      return;
    }

    const existingKeys = new Set(tags.map((t) => t.toLowerCase()));
    const nextTags = [...tags];

    for (const part of parts) {
      const key = part.toLowerCase();
      if (!existingKeys.has(key)) {
        existingKeys.add(key);
        nextTags.push(part);
      }
    }

    onChange(nextTags.join(' '));
    setDraft('');
  };

  const removeTag = (tagToRemove: string) => {
    const nextTags = tags.filter((t) => t !== tagToRemove);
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

  return (
    <div className="space-y-2">
      <label className="text-[10px] uppercase font-bold tracking-widest text-z-muted ml-1">
        Tags (#hashtags)
      </label>

      <div className="w-full bg-z-bg border border-z-border rounded-lg p-2.5 focus-within:border-z-blue transition-colors flex flex-wrap items-center gap-2">
        {tags.map((tag) => (
          <span
            key={tag}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-white/5 border border-white/10 text-xs text-z-muted font-medium"
          >
            <span>{tag}</span>
            <button
              type="button"
              onClick={() => removeTag(tag)}
              aria-label={`Supprimer ${tag}`}
              className="text-z-muted/60 hover:text-white transition-colors cursor-pointer"
            >
              <X size={12} />
            </button>
          </span>
        ))}

        <div className="flex items-center gap-1 flex-1 min-w-44 px-1">
          <Hash size={14} className="text-z-blue/70 shrink-0" />
          <input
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

      <p className="text-[11px] text-z-muted/70 ml-1">
        Écrivez normalement (ex : <span className="text-z-text/70">handi sport</span>) puis appuyez sur <kbd className="px-1 py-0.5 rounded bg-white/5 border border-white/10 text-[10px]">Entrée</kbd> → <span className="text-z-text/70">#HandiSport</span>.
      </p>
    </div>
  );
}
