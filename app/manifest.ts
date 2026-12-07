import type { MetadataRoute } from 'next';

/**
 * Manifeste PWA natif Next.js (servi sur /manifest.webmanifest).
 * Permet d'installer Zenith Production sur iOS et Android comme une application
 * autonome avec raccourcis rapides vers les écrans d'administration.
 */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'ZENITH PRODUCTION',
    short_name: 'ZENITH',
    description:
      'Studio de production audiovisuelle, portfolio, billetterie et gestion administrative Zenith Production.',
    start_url: '/admin/dashboard',
    scope: '/',
    display: 'standalone',
    orientation: 'portrait-primary',
    background_color: '#090D16',
    theme_color: '#090D16',
    lang: 'fr',
    icons: [
      {
        src: '/icon.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'any',
      },
      {
        src: '/zenith-logo.webp',
        sizes: '512x512',
        type: 'image/webp',
        purpose: 'maskable',
      },
    ],
    shortcuts: [
      {
        name: 'Projets',
        short_name: 'Projets',
        url: '/admin/dashboard',
      },
      {
        name: 'Prestations',
        short_name: 'Prestations',
        url: '/admin/activite',
      },
      {
        name: 'Clients',
        short_name: 'Clients',
        url: '/admin/clients',
      },
      {
        name: 'Billetterie',
        short_name: 'Billetterie',
        url: '/admin/billetterie',
      },
    ],
  };
}
