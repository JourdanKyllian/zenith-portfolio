"use client";

import React, { useRef, useEffect, useState } from 'react';
import { Bold, Italic, Underline, RotateCcw, Loader2, Clock, Mic, Square } from 'lucide-react';
import { formatTextWithAi } from '@/app/actions/formatTextWithAi';
import { transcribeAudioWithAi } from '@/app/actions/transcribeAudioWithAi';
import { supabase } from '@/lib/supabase';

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
  const [isRecording, setIsRecording] = useState(false);
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [previousHtml, setPreviousHtml] = useState<string | null>(null);
  const [aiMessage, setAiMessage] = useState<string | null>(null);
  const [cooldownSeconds, setCooldownSeconds] = useState(0);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);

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

    const { data: { session } } = await supabase.auth.getSession();
    const result = await formatTextWithAi(currentHtml, session?.access_token);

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

  async function handleToggleRecording() {
    if (isRecording) {
      mediaRecorderRef.current?.stop();
      setIsRecording(false);
      return;
    }

    if (isTranscribing || isFormatting || cooldownSeconds > 0) return;
    setAiMessage(null);

    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setAiMessage("Votre navigateur ne prend pas en charge l'enregistrement vocal.");
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const preferredMime = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
        ? 'audio/webm;codecs=opus'
        : MediaRecorder.isTypeSupported('audio/mp4')
        ? 'audio/mp4'
        : '';

      const recorder = new MediaRecorder(stream, {
        ...(preferredMime ? { mimeType: preferredMime } : {}),
        audioBitsPerSecond: 32000,
      });

      audioChunksRef.current = [];
      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
          audioChunksRef.current.push(event.data);
        }
      };

      recorder.onstop = async () => {
        stream.getTracks().forEach((track) => track.stop());
        const blob = new Blob(audioChunksRef.current, {
          type: recorder.mimeType || 'audio/webm',
        });
        if (blob.size === 0) return;

        setIsTranscribing(true);
        const formData = new FormData();
        formData.append('audio', blob, 'dictation.webm');

        const { data: { session } } = await supabase.auth.getSession();
        const result = await transcribeAudioWithAi(formData, session?.access_token);
        if (result.success && result.text) {
          const currentHtml = editorRef.current?.innerHTML ?? value;
          setPreviousHtml(currentHtml);
          const escapedText = result.text
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;');
          const hasExistingContent = currentHtml.replace(/<[^>]*>/g, '').trim().length > 0;
          const nextHtml = hasExistingContent
            ? `${currentHtml}<p>${escapedText}</p>`
            : `<p>${escapedText}</p>`;

          if (editorRef.current) {
            editorRef.current.innerHTML = nextHtml;
          }
          onChange(nextHtml);
        } else {
          setAiMessage(result.error || 'Échec de la transcription vocale.');
          if (result.rateLimited && result.retryAfterSeconds) {
            setCooldownSeconds(result.retryAfterSeconds);
          }
        }
        setIsTranscribing(false);
      };

      mediaRecorderRef.current = recorder;
      recorder.start();
      setIsRecording(true);
    } catch {
      setAiMessage("Accès au microphone refusé ou indisponible.");
    }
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

          <div className="relative group">
            <button
              type="button"
              onClick={handleToggleRecording}
              disabled={isTranscribing || isFormatting || cooldownSeconds > 0}
              aria-label={isRecording ? 'Arrêter la dictée vocale' : 'Dicter au micro avec Gemini'}
              className={`inline-flex items-center justify-center gap-1 h-7 px-2 rounded-md text-[11px] font-sub font-bold uppercase tracking-wider border transition-all ${
                isRecording
                  ? 'bg-red-500/20 border-red-500/50 text-red-400 animate-pulse cursor-pointer'
                  : isTranscribing || isFormatting || cooldownSeconds > 0
                  ? 'bg-z-bg/60 border-z-border text-z-muted/60 cursor-not-allowed opacity-60'
                  : 'bg-z-card border-z-border text-z-muted hover:border-z-blue/40 hover:text-z-blue cursor-pointer'
              }`}
            >
              {isTranscribing ? (
                <Loader2 size={12} className="animate-spin" />
              ) : isRecording ? (
                <Square size={10} fill="currentColor" />
              ) : (
                <Mic size={12} />
              )}
            </button>

            <div
              role="tooltip"
              className="pointer-events-none absolute right-0 top-full mt-2 w-max max-w-[220px] px-2.5 py-1.5 rounded-md bg-z-card border border-z-border shadow-xl text-[10px] font-body text-z-text/90 opacity-0 -translate-y-1 group-hover:opacity-100 group-hover:translate-y-0 group-focus-within:opacity-100 group-focus-within:translate-y-0 transition-all duration-200 z-20"
            >
              {isTranscribing
                ? 'Transcription Gemini en cours…'
                : isRecording
                ? 'Enregistrement… cliquez pour arrêter'
                : 'Dicter vos idées au micro (Gemini)'}
            </div>
          </div>

          <div className="relative group">
            <button
              type="button"
              onClick={handleAiFormat}
              disabled={isFormatting || isRecording || isTranscribing || cooldownSeconds > 0}
              aria-label="Corriger l'orthographe et mettre en page avec l'IA"
              className={`inline-flex items-center justify-center gap-1.5 h-7 px-2.5 rounded-md text-[11px] font-sub font-bold uppercase tracking-wider border transition-all duration-300 ${
                isFormatting || cooldownSeconds > 0
                  ? 'bg-z-bg/60 border-z-border text-z-muted/60 cursor-not-allowed opacity-60'
                  : 'bg-linear-to-r from-[#C9A227]/20 via-[#E8C864]/15 to-[#9E7B16]/20 border-[#D4AF37]/50 text-[#E6C665] shadow-[0_0_12px_rgba(212,175,55,0.18)] hover:from-[#D4AF37] hover:via-[#EAD07A] hover:to-[#B88B1E] hover:text-[#12121A] hover:border-[#F3DF98] hover:shadow-[0_0_16px_rgba(212,175,55,0.38)] cursor-pointer'
              }`}
            >
              {isFormatting ? (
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
              className="pointer-events-none absolute right-0 top-full mt-2 w-max max-w-[220px] px-2.5 py-1.5 rounded-md bg-z-card border border-z-border shadow-xl text-[10px] font-body text-z-text/90 opacity-0 -translate-y-1 group-hover:opacity-100 group-hover:translate-y-0 group-focus-within:opacity-100 group-focus-within:translate-y-0 transition-all duration-200 z-20"
            >
              {isFormatting
                ? 'Correction et mise en page en cours…'
                : cooldownSeconds > 0
                ? `Limite IA atteinte — réessayez dans ${cooldownSeconds}s`
                : 'Corriger l’orthographe et mettre en forme par IA'}
            </div>
          </div>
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
