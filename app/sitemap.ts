import { MetadataRoute } from 'next';

/**
 * Générateur du plan de site (Sitemap XML).
 * N'expose que les pages de référence principales à indexer sur Google
 * (Accueil, La Galerie, À Propos, Contact).
 */
export default function sitemap(): MetadataRoute.Sitemap {
  const baseUrl = 'https://zenithproduction.fr';
  const lastModified = new Date();

  return [
    { url: baseUrl, lastModified, priority: 1.0 },
    { url: `${baseUrl}/projet`, lastModified, priority: 0.9 },
    { url: `${baseUrl}/about`, lastModified, priority: 0.8 },
    { url: `${baseUrl}/contact`, lastModified, priority: 0.8 },
  ];
}
