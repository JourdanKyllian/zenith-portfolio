'use client';

import { useEffect, useRef, useState } from 'react';
import { AlertCircle, CheckCircle2, X } from 'lucide-react';

interface ToastProps {
  type: 'success' | 'error' | 'warning';
  message: string;
  onClose: () => void;
  durationMs?: number;
}

/**
 * Notification flottante temporaire (disparaît automatiquement après 4s),
 * dotée d'une croix de fermeture et du geste swipe-up sur mobile.
 */
export default function Toast({
  type,
  message,
  onClose,
  durationMs = 4000,
}: ToastProps) {
  const [dragY, setDragY] = useState(0);
  const startYRef = useRef<number | null>(null);
  const onCloseRef = useRef(onClose);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    const timer = setTimeout(() => {
      onCloseRef.current();
    }, durationMs);
    return () => clearTimeout(timer);
  }, [message, type, durationMs]);

  const styles = {
    success: 'bg-[#0D1A16]/95 text-emerald-300 border-emerald-500/40 shadow-[0_12px_36px_rgba(16,185,129,0.2)]',
    error: 'bg-[#1D0F13]/95 text-red-300 border-red-500/40 shadow-[0_12px_36px_rgba(239,68,68,0.2)]',
    warning: 'bg-[#1D170C]/95 text-amber-300 border-amber-500/40 shadow-[0_12px_36px_rgba(245,158,11,0.2)]',
  };

  const icons = {
    success: <CheckCircle2 size={16} className="shrink-0 mt-0.5 text-emerald-400" />,
    error: <AlertCircle size={16} className="shrink-0 mt-0.5 text-red-400" />,
    warning: <AlertCircle size={16} className="shrink-0 mt-0.5 text-amber-400" />,
  };

  return (
    <div
      role="status"
      aria-live="polite"
      onTouchStart={(e) => {
        startYRef.current = e.touches[0]?.clientY ?? null;
      }}
      onTouchMove={(e) => {
        if (startYRef.current === null) return;
        const currentY = e.touches[0]?.clientY ?? startYRef.current;
        const delta = currentY - startYRef.current;
        if (delta < 0) {
          setDragY(delta);
        }
      }}
      onTouchEnd={() => {
        if (dragY < -28) {
          onClose();
        } else {
          setDragY(0);
        }
        startYRef.current = null;
      }}
      style={{
        transform: dragY < 0 ? `translateY(${dragY}px)` : undefined,
        opacity: dragY < 0 ? Math.max(0.2, 1 + dragY / 80) : 1,
      }}
      className={`fixed top-4 left-4 right-4 sm:left-auto sm:right-6 sm:w-96 z-[70] flex items-start justify-between gap-3 p-3.5 rounded-xl border backdrop-blur-md text-xs font-bold leading-relaxed transition-transform duration-150 touch-pan-y select-none ${styles[type]}`}
    >
      <div className="flex items-start gap-2.5 min-w-0">
        {icons[type]}
        <span className="break-words">{message}</span>
      </div>
      <button
        type="button"
        onClick={onClose}
        aria-label="Fermer la notification"
        className="p-1 rounded-lg hover:bg-white/10 text-current/70 hover:text-white shrink-0 cursor-pointer transition-colors"
      >
        <X size={14} />
      </button>
    </div>
  );
}
