import { google } from 'googleapis';

/**
 * Client d'authentification asymétrique Google Cloud (Service Account).
 * Initialisé de manière statique avec une portée (scope) restreinte à la lecture seule
 * pour garantir la sécurité d'accès au stockage.
 */
const auth = new google.auth.JWT({
  email: process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL,
  key: process.env.GOOGLE_PRIVATE_KEY?.includes('-----BEGIN PRIVATE KEY-----') 
    ? process.env.GOOGLE_PRIVATE_KEY 
    : process.env.GOOGLE_PRIVATE_KEY?.replace(/\\n/g, '\n'),
  scopes: ['https://www.googleapis.com/auth/drive.readonly']
});

const drive = google.drive({ version: 'v3', auth });

/**
 * Structure de données standardisée regroupant les différents médias extraits d'un dossier Drive.
 */
export interface DriveAssets {
  images: string[];
  youtubeUrl: string | null;
  pdf: {
    id: string;
    name: string;
    previewUrl: string;
    thumbnailUrl: string;
  } | null;
  videoUrl: string | null;
}

/**
 * Extrait de manière sécurisée l'identifiant unique (ID) d'un dossier Google Drive à partir d'une URL publique ou de l'ID brut.
 *
 * @param {string} urlOrId - L'URL complète ou l'identifiant direct du dossier.
 * @returns {string} L'identifiant alphanumérique isolé.
 */
export function extractFolderId(urlOrId: string): string {
  if (!urlOrId) return '';
  const match = urlOrId.match(/folders\/([a-zA-Z0-9-_]+)/);
  return match ? match[1] : urlOrId;
}

/**
 * Interroge l'API Google Drive en lecture seule pour lister, classifier et générer les liens d'accès
 * directs des fichiers médias contenus dans un dossier spécifique.
 * Prend en charge les images, les vidéos natives, les fichiers PDF et les configurations de redirection (youtube.txt).
 *
 * @param {string} folderUrlOrId - L'URL ou l'identifiant du dossier Drive cible.
 * @returns {Promise<DriveAssets>} Une promesse résolvant l'objet structuré des médias prêts à l'affichage.
 */
export async function getProjectAssetsFromDrive(folderUrlOrId: string): Promise<DriveAssets> {
  const folderId = extractFolderId(folderUrlOrId);
  if (!folderId) return { images: [], youtubeUrl: null, pdf: null, videoUrl: null };

  try {
    const response = await drive.files.list({
      q: `'${folderId}' in parents and trashed = false`,
      fields: 'files(id, name, mimeType)',
    });

    const files = response.data.files || [];
    const images: string[] = [];
    let youtubeUrl: string | null = null;
    let pdf: DriveAssets['pdf'] = null;
    let videoUrl: string | null = null;

    files.sort((a, b) => (a.name || '').localeCompare(b.name || ''));

    for (const file of files) {
      if (!file.id) continue;

      if (file.mimeType?.startsWith('image/')) {
        images.push(`https://drive.google.com/thumbnail?id=${file.id}&sz=w1200`);
      }

      if (file.mimeType === 'application/pdf') {
        pdf = {
          id: file.id,
          name: file.name || 'Document PDF',
          previewUrl: `https://drive.google.com/file/d/${file.id}/preview`,
          thumbnailUrl: `https://drive.google.com/thumbnail?id=${file.id}&sz=w1200`
        };
      }

      if (file.mimeType?.startsWith('video/')) {
        videoUrl = `https://drive.google.com/file/d/${file.id}/preview`;
      }

      if (file.name === 'youtube.txt') {
        try {
          const fileContent = await drive.files.get({ fileId: file.id, alt: 'media' });
          const rawData = fileContent.data as unknown;
          if (typeof rawData === 'string') youtubeUrl = rawData.trim();
        } catch (e) {
          console.error("Échec de la lecture du fichier de configuration youtube.txt", e);
        }
      }
    }

    return { images, youtubeUrl, pdf, videoUrl };
  } catch (error) {
    console.error('Échec de la résolution des assets via Google Drive API:', error);
    return { images: [], youtubeUrl: null, pdf: null, videoUrl: null };
  }
}

/**
 * Récupère le lien de téléchargement direct et le lien de prévisualisation (viewer) pour le Curriculum Vitae stocké sur Google Drive.
 *
 * @param {string} folderUrlOrId - L'URL ou l'identifiant du dossier public contenant le PDF du CV.
 * @returns {Promise<{ cvUrl: string | null; previewUrl: string | null }>} Un objet contenant les liens d'accès au document.
 */
export async function getCvAssetsFromDrive(folderUrlOrId: string): Promise<{ cvUrl: string | null; previewUrl: string | null }> {
  const folderId = extractFolderId(folderUrlOrId);
  if (!folderId) return { cvUrl: null, previewUrl: null };

  try {
    const response = await drive.files.list({
      q: `'${folderId}' in parents and trashed = false`,
      fields: 'files(id, name, mimeType)',
    });

    const pdfFile = (response.data.files || []).find(f => f.mimeType === 'application/pdf');
    if (pdfFile?.id) {
      return {
        cvUrl: `https://docs.google.com/uc?export=view&id=${pdfFile.id}`,
        previewUrl: `https://drive.google.com/file/d/${pdfFile.id}/preview`
      };
    }

    return { cvUrl: null, previewUrl: null };
  } catch (error) {
    console.error('Échec de la récupération du CV via Google Drive API:', error);
    return { cvUrl: null, previewUrl: null };
  }
}

export interface DriveGoogleDoc {
  id: string;
  name: string;
  createdTime?: string | null;
}

/**
 * Liste tous les documents Google Docs présents dans un dossier Drive partagé
 * (ordonnés du plus ancien au plus récent pour une attribution séquentielle du pool).
 */
export async function listGoogleDocsInFolder(
  folderUrlOrId: string
): Promise<{ docs: DriveGoogleDoc[]; error?: string }> {
  const folderId = extractFolderId(folderUrlOrId);
  if (!folderId) return { docs: [], error: 'Identifiant de dossier Drive manquant.' };

  try {
    const response = await drive.files.list({
      q: `'${folderId}' in parents and mimeType = 'application/vnd.google-apps.document' and trashed = false`,
      fields: 'files(id, name, createdTime)',
      orderBy: 'createdTime asc',
      pageSize: 500,
    });

    const docs: DriveGoogleDoc[] = (response.data.files || [])
      .filter((f): f is { id: string; name: string; createdTime?: string | null } =>
        Boolean(f.id && f.name)
      )
      .map((f) => ({
        id: f.id,
        name: f.name,
        createdTime: f.createdTime ?? null,
      }));

    return { docs };
  } catch (error) {
    console.error('Échec du listing Google Docs Drive API:', error);
    return { docs: [], error: 'Impossible de lire le dossier Google Drive.' };
  }
}
