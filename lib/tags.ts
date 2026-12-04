import type { ProjetSummary } from '@/types';

/**
 * Supprime les accents et met en minuscules pour la comparaison de recherche et dédoublonnage.
 */
export function normalizeTagKey(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

/**
 * Découpe une chaîne (tag PascalCase, titre, catégorie) en mots normalisés.
 * Ex: "#HandiSport2025" -> ["handi", "sport", "2025"]
 */
function splitIntoSearchWords(text: string): string[] {
  const withSpaces = text
    .replace(/^#+/, '')
    .replace(/([a-zà-ÿ])([A-ZÀ-Ÿ])/g, '$1 $2')
    .replace(/([a-zA-ZÀ-ÿ])(\d)/g, '$1 $2')
    .replace(/(\d)([a-zA-ZÀ-ÿ])/g, '$1 $2')
    .replace(/[-_.,/;:+]+/g, ' ');

  return normalizeTagKey(withSpaces)
    .split(/\s+/)
    .filter(Boolean);
}

/**
 * Formate un texte libre en un hashtag lisible en PascalCase sans caractères spéciaux.
 * Ex: "handi sport !" -> "#HandiSport", "COUPÉ décalé" -> "#CoupéDécalé"
 */
export function formatSingleTag(raw: string): string | null {
  const cleaned = raw
    .replace(/^#+/, '')
    .replace(/[^a-zA-ZÀ-ÿ0-9\s-]/g, ' ')
    .trim();

  if (!cleaned) return null;

  const words = cleaned.split(/[\s-]+/).filter(Boolean);
  if (words.length === 0) return null;

  const pascal = words
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
    .join('');

  return `#${pascal}`;
}

/**
 * Extrait et normalise une liste de hashtags (#Tag) depuis une chaîne stockée en base.
 */
export function parseTags(raw: string | null | undefined): string[] {
  if (!raw) return [];

  const tokens = raw
    .split(/[\s,;]+/)
    .map((token) => formatSingleTag(token))
    .filter((t): t is string => Boolean(t));

  const seen = new Set<string>();
  const result: string[] = [];

  for (const tag of tokens) {
    const key = normalizeTagKey(tag);
    if (!seen.has(key)) {
      seen.add(key);
      result.push(tag);
    }
  }

  return result;
}

/**
 * Formate les hashtags pour l'enregistrement en base ("#HandiSport #Aftermovie").
 */
export function normalizeTags(raw: string | null | undefined): string | null {
  const tags = parseTags(raw);
  return tags.length > 0 ? tags.join(' ') : null;
}

/**
 * Vérifie si un ensemble de mots cibles correspond à une requête de recherche
 * en respectant le début des mots (évite que "port" ne sorte "sport"),
 * tout en gérant les recherches multi-mots ou collées ("handi sport" <-> "handisport").
 */
function matchesWordsOrCompact(targetText: string, queryWords: string[], compactQuery: string): boolean {
  const words = splitIntoSearchWords(targetText);
  if (words.length === 0) return false;

  const compactTarget = words.join('');

  if (compactTarget.startsWith(compactQuery)) {
    return true;
  }

  if (queryWords.length > 1) {
    return queryWords.every((qw) => words.some((tw) => tw.startsWith(qw)));
  }

  return words.some((tw) => tw.startsWith(compactQuery));
}

/**
 * Filtre un projet selon la requête de recherche :
 * - Requête commençant par `#` : recherche uniquement dans les hashtags (`tags`).
 * - Sinon : recherche dans le titre, le nom de la catégorie et les hashtags (jamais dans la description).
 */
export function matchesProjectSearch(project: ProjetSummary, rawQuery: string): boolean {
  const trimmed = rawQuery.trim();
  if (!trimmed) return true;

  const isHashtagOnly = trimmed.startsWith('#');
  const queryWithoutHash = trimmed.replace(/^#+/, '').trim();
  const projectTags = parseTags(project.tags);

  if (isHashtagOnly && !queryWithoutHash) {
    return projectTags.length > 0;
  }

  const queryWords = splitIntoSearchWords(queryWithoutHash);
  const compactQuery = queryWords.join('');
  if (!compactQuery) return true;

  const matchesTags = projectTags.some((tag) =>
    matchesWordsOrCompact(tag, queryWords, compactQuery)
  );

  if (isHashtagOnly) {
    return matchesTags;
  }

  if (matchesWordsOrCompact(project.titre, queryWords, compactQuery)) {
    return true;
  }

  if (project.categorie?.name && matchesWordsOrCompact(project.categorie.name, queryWords, compactQuery)) {
    return true;
  }

  return matchesTags;
}
