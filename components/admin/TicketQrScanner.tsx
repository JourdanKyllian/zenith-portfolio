'use client';

import { useEffect, useRef, useState } from 'react';
import { Camera, X, AlertCircle } from 'lucide-react';

interface DetectedBarcode {
  rawValue?: string;
}

interface BarcodeDetectorInstance {
  detect(source: HTMLVideoElement): Promise<DetectedBarcode[]>;
}

interface BarcodeDetectorConstructor {
  new (options?: { formats?: string[] }): BarcodeDetectorInstance;
}

interface TicketQrScannerProps {
  onScan: (code: string) => void;
  onClose: () => void;
}

/**
 * Extrait un code billet Zenith (ex: ZP-A1B2C3D4) depuis la chaîne brute d'un QR code.
 */
function extractTicketCode(raw: string): string {
  const trimmed = raw.trim();
  const match = trimmed.match(/ZP-[A-Z0-9]{4,}/i);
  if (match) return match[0].toUpperCase();
  return trimmed.toUpperCase();
}

/**
 * Lecteur QR Code caméra temps réel pour le contrôle des billets (Jour J).
 * Utilise l'API native `BarcodeDetector` (Chrome / Android / Edge / Samsung Internet).
 */
export default function TicketQrScanner({ onScan, onClose }: TicketQrScannerProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const lastScannedRef = useRef<{ code: string; at: number }>({ code: '', at: 0 });
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    let stream: MediaStream | null = null;
    let rafId = 0;

    const startCamera = async () => {
      const detectorCtor = (
        window as unknown as { BarcodeDetector?: BarcodeDetectorConstructor }
      ).BarcodeDetector;

      if (!detectorCtor) {
        setError(
          'Votre navigateur ne supporte pas le scan QR natif (utilisez Chrome / Android / Edge ou saisissez le code manuellement).'
        );
        return;
      }

      if (!navigator.mediaDevices?.getUserMedia) {
        setError('Caméra indisponible sur cet appareil ou contexte non sécurisé (HTTPS requis).');
        return;
      }

      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: 'environment' } },
          audio: false,
        });
        if (!active) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }

        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play();
        }

        const detector = new detectorCtor({ formats: ['qr_code'] });
        let lastCheck = 0;

        const tick = async (ts: number) => {
          if (!active) return;
          if (ts - lastCheck > 180 && videoRef.current && videoRef.current.readyState >= 2) {
            lastCheck = ts;
            try {
              const results = await detector.detect(videoRef.current);
              const raw = results[0]?.rawValue;
              if (raw) {
                const code = extractTicketCode(raw);
                const now = Date.now();
                if (
                  code &&
                  (code !== lastScannedRef.current.code || now - lastScannedRef.current.at > 2500)
                ) {
                  lastScannedRef.current = { code, at: now };
                  onScan(code);
                }
              }
            } catch {
              // Ignorer erreur ponctuelle de frame vidéo
            }
          }
          rafId = window.requestAnimationFrame((nextTs) => {
            void tick(nextTs);
          });
        };

        rafId = window.requestAnimationFrame((nextTs) => {
          void tick(nextTs);
        });
      } catch {
        setError('Accès caméra refusé. Autorisez la caméra dans les paramètres du navigateur.');
      }
    };

    void startCamera();

    return () => {
      active = false;
      if (rafId) window.cancelAnimationFrame(rafId);
      if (stream) {
        stream.getTracks().forEach((t) => t.stop());
      }
    };
  }, [onScan]);

  return (
    <div
      className="fixed inset-0 z-50 bg-black/85 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Scanner un QR Code billet"
    >
      <div className="w-full max-w-md rounded-2xl bg-z-card border border-z-blue/40 shadow-2xl overflow-hidden">
        <div className="px-4 py-3 border-b border-z-border flex items-center justify-between">
          <span className="font-sub text-xs font-bold uppercase tracking-widest text-z-blue flex items-center gap-2">
            <Camera size={15} /> Scanner QR Code
          </span>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer le scanner"
            className="p-1.5 rounded-lg text-z-muted hover:text-white hover:bg-white/5 cursor-pointer"
          >
            <X size={16} />
          </button>
        </div>

        <div className="p-4 space-y-3">
          {error ? (
            <div className="p-4 rounded-xl bg-red-500/10 border border-red-500/30 text-xs text-red-300 flex items-start gap-2.5">
              <AlertCircle size={16} className="shrink-0 mt-0.5 text-red-400" />
              <span>{error}</span>
            </div>
          ) : (
            <div className="relative aspect-square rounded-xl overflow-hidden bg-black border border-z-border">
              <video
                ref={videoRef}
                playsInline
                muted
                className="w-full h-full object-cover"
              />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-10 rounded-2xl border-2 border-z-blue/80 shadow-[0_0_0_9999px_rgba(0,0,0,0.45)]"
              />
            </div>
          )}

          <p className="text-[11px] text-z-muted text-center">
            Placez le QR code du billet dans le cadre. Chaque billet est vérifié une seule fois.
          </p>
        </div>
      </div>
    </div>
  );
}
