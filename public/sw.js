// Service Worker minimal Zenith Production (PWA installable, sans cache agressif sur l'admin).
self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('fetch', () => {
  // Stratégie network-only par défaut pour garantir des données temps réel sur Supabase / Stripe / Drive.
});
