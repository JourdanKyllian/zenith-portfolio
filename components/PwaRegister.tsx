'use client';

import { useEffect } from 'react';

/**
 * Enregistre le Service Worker (/sw.js) côté navigateur pour activer
 * l'installation PWA native sur Android / Chrome / Samsung Internet.
 */
export default function PwaRegister() {
  useEffect(() => {
    if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return;
    navigator.serviceWorker.register('/sw.js').catch(() => {
      // Silencieux si bloqué en navigation privée ou environnement local restreint
    });
  }, []);

  return null;
}
