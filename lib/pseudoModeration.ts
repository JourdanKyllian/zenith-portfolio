export interface PseudoValidationResult {
  valid: boolean;
  pseudo: string;
  error?: string;
}

/**
 * Termes strictement interdits (sous-chaînes non ambiguës après normalisation leetspeak/accents).
 */
const BANNED_SUBSTRINGS = [
  // Figures totalitaires / haine / extrémisme
  'hitler',
  'adolf',
  'stalin',
  'staline',
  'mussolini',
  'goebbels',
  'himmler',
  'petain',
  'nazi',
  'gestapo',
  'waffenss',
  'shoah',
  'holocaust',
  'benladen',
  'binladen',
  'daesh',
  'alqaeda',
  'ku-klux',
  'kuklux',
  // Insultes graves / haine (FR & EN)
  'bougnoule',
  'negro',
  'nigger',
  'nigga',
  'youpin',
  'feuj',
  'chinetoque',
  'bamboula',
  'tapette',
  'gouine',
  'faggot',
  'retard',
  // Vulgarités / insultes courantes (FR & EN)
  'connard',
  'connasse',
  'encule',
  'salope',
  'putain',
  'bordel',
  'filsdepute',
  'niquete',
  'niquetamere',
  'niqueton',
  'nique',
  'batard',
  'grocon',
  'trouduc',
  'branleur',
  'couille',
  'chatte',
  'fuck',
  'bitch',
  'asshole',
  'motherfuck',
  'whore',
  'slut',
  'cunt',
  'dickhead',
  'pussy',
  'porno',
];

/**
 * Termes courts interdits uniquement en tant que mot/segment exact (séparé par ., _ ou chiffres)
 * pour éviter les faux positifs (ex: "husson", "cassandre", "classe").
 */
const BANNED_EXACT_TOKENS = new Set([
  'ss',
  'kkk',
  'fdp',
  'ntm',
  'tg',
  'ftg',
  'pd',
  'pds',
  'pute',
  'con',
  'cons',
  'conne',
  'cul',
  'bite',
  'bites',
  'zob',
  'sexe',
  'sex',
  'porn',
  'merde',
  'shit',
  'dick',
  'cock',
  'ass',
  'isis',
  'reich',
]);

function normalizeLeetspeak(raw: string): string {
  return raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/0/g, 'o')
    .replace(/[1!|]/g, 'i')
    .replace(/3/g, 'e')
    .replace(/[4@]/g, 'a')
    .replace(/[5$]/g, 's')
    .replace(/7/g, 't')
    .replace(/8/g, 'b')
    .replace(/9/g, 'g');
}

export function isPseudoOffensive(rawPseudo: string): boolean {
  const withoutAt = rawPseudo.trim().replace(/^@+/, '');
  const leetNormalized = normalizeLeetspeak(withoutAt);
  const compact = leetNormalized.replace(/[._\-\s]+/g, '');

  if (BANNED_SUBSTRINGS.some((term) => compact.includes(term.replace(/-/g, '')))) {
    return true;
  }

  const tokens = leetNormalized.split(/[._\-\s]+/).filter(Boolean);
  if (tokens.some((token) => BANNED_EXACT_TOKENS.has(token))) {
    return true;
  }

  // Vérifie aussi les tokens sans chiffres collés (ex: fdp93 -> fdp)
  const alphaTokens = withoutAt
    .toLowerCase()
    .split(/[._\-\s0-9]+/)
    .filter(Boolean);
  if (alphaTokens.some((token) => BANNED_EXACT_TOKENS.has(token))) {
    return true;
  }

  return false;
}

/**
 * Valide et normalise un pseudonyme au format Instagram (`@identifiant`),
 * tout en bloquant les noms haineux, insultants ou inappropriés.
 */
export function validateInstaPseudo(rawInput: string): PseudoValidationResult {
  const cleanedHandle = rawInput.trim().replace(/^@+/, '').toLowerCase();

  if (cleanedHandle.length < 2 || cleanedHandle.length > 30) {
    return {
      valid: false,
      pseudo: cleanedHandle ? `@${cleanedHandle}` : '',
      error: 'Entrez un identifiant Instagram valide (entre 2 et 30 caractères).',
    };
  }

  if (!/^[a-z0-9._]+$/.test(cleanedHandle)) {
    return {
      valid: false,
      pseudo: `@${cleanedHandle}`,
      error: 'Un identifiant Instagram ne peut contenir que des lettres, chiffres, points (.) et underscores (_).',
    };
  }

  if (cleanedHandle.startsWith('.') || cleanedHandle.endsWith('.') || cleanedHandle.includes('..')) {
    return {
      valid: false,
      pseudo: `@${cleanedHandle}`,
      error: 'Un identifiant Instagram ne peut pas commencer, finir par un point ou contenir « .. ».',
    };
  }

  if (isPseudoOffensive(cleanedHandle)) {
    return {
      valid: false,
      pseudo: `@${cleanedHandle}`,
      error: 'Ce pseudonyme n’est pas autorisé dans le classement.',
    };
  }

  return {
    valid: true,
    pseudo: `@${cleanedHandle}`,
  };
}
