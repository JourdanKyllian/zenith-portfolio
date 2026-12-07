export interface PseudoValidationResult {
  valid: boolean;
  pseudo: string;
  error?: string;
}

/**
 * Termes strictement interdits (sous-chaînes non ambiguës après normalisation leetspeak/accents).
 */
const BANNED_SUBSTRINGS = [
  // Figures totalitaires / haine / extrémisme / terrorisme
  'hitler',
  'hitlr',
  'htlr',
  'adolf',
  'meinkampf',
  'fuhrer',
  'fuehrer',
  'siegheil',
  'heilhitler',
  'swastika',
  'svastika',
  'auschwitz',
  'treblinka',
  'dachau',
  'zyklon',
  'whitepower',
  'supremacist',
  'stalin',
  'staline',
  'mussolini',
  'goebbels',
  'himmler',
  'goering',
  'petain',
  'neonazi',
  'nazism',
  'nazisme',
  'gestapo',
  'waffenss',
  'thirdreich',
  'troisiemereich',
  'shoah',
  'holocaust',
  'genocide',
  'benladen',
  'binladen',
  'daesh',
  'alqaeda',
  'taliban',
  'terrorist',
  'terroriste',
  'djihad',
  'kuklux',
  'columbine',
  // Insultes graves / discours haineux (FR & EN)
  'bougnoule',
  'negro',
  'nigger',
  'nigga',
  'youpin',
  'feuj',
  'chinetoque',
  'bamboula',
  'bicot',
  'tapette',
  'gouine',
  'tarlouze',
  'pedale',
  'faggot',
  'tranny',
  'shemale',
  'retard',
  'mongolien',
  'trisomique',
  'handicape',
  // Vulgarités / insultes / sexualité explicite (FR)
  'connard',
  'connasse',
  'encule',
  'enculer',
  'salope',
  'salopard',
  'putain',
  'petasse',
  'pouffiasse',
  'bordel',
  'filsdepute',
  'niquete',
  'niquetamere',
  'niqueton',
  'niqueles',
  'nique',
  'niketamere',
  'batard',
  'grocon',
  'groscon',
  'trouduc',
  'troudukul',
  'branleur',
  'branleuse',
  'branlette',
  'couille',
  'couillon',
  'chatte',
  'suceuse',
  'suceur',
  'fellation',
  'sodomie',
  'violeur',
  'pedophile',
  'pedophilie',
  'pedoporn',
  'inceste',
  'porno',
  'prostitue',
  'cagole',
  'bouffon',
  'ordure',
  'crevard',
  'enfoire',
  'merdeux',
  'merdeuse',
  'chiant',
  // Vulgarités / insultes / sexualité explicite (EN & autres)
  'fuck',
  'bitch',
  'asshole',
  'motherfuck',
  'whore',
  'slut',
  'cunt',
  'dickhead',
  'pussy',
  'blowjob',
  'handjob',
  'cocksucker',
  'bullshit',
  'bastard',
  'dumbass',
  'jackass',
  'dipshit',
  'shithead',
  'wanker',
  'twat',
  'prick',
  'boobs',
  'titties',
  'hentai',
  'bukkake',
  'dildo',
  'vagina',
  'penis',
  'clitoris',
  'orgasm',
  'bigdaddy',
  'sugardaddy',
  'sugarmommy',
  'onlyfans',
  'chaturbate',
  'horny',
  'kinky',
  'nudes',
  'escort',
  'stripper',
  'sextoy',
  'stepbro',
  'stepsis',
  'kike',
  'spic',
  'chink',
  'wetback',
  'beaner',
  'scheisse',
  'arschloch',
  'hurensohn',
  'puta',
  'cabron',
  'maricon',
  'pendejo',
  'vaffanculo',
  'stronzo',
];

/**
 * Termes courts interdits uniquement en tant que mot/segment exact (séparé par ., _ ou chiffres)
 * pour éviter les faux positifs (ex: "husson", "cassandre", "classe", "raton" vs "marathon").
 */
const BANNED_EXACT_TOKENS = new Set([
  'ss',
  'hh',
  'nazi',
  'nazis',
  'kkk',
  'fdp',
  'ntm',
  'tg',
  'ftg',
  'pd',
  'pds',
  'pute',
  'putes',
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
  'cum',
  'tit',
  'tits',
  'fag',
  'fags',
  'hoe',
  'hoes',
  'isis',
  'reich',
  'milf',
  'bdsm',
  'nsfw',
  'anal',
  'rape',
  'viol',
  'raton',
  'jihad',
  'nique',
  'nik',
  'suce',
  'piss',
  'crap',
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
  const collapsed = compact.replace(/(.)\1+/g, '$1');

  if (
    BANNED_SUBSTRINGS.some((term) => {
      const cleanTerm = term.replace(/-/g, '');
      return compact.includes(cleanTerm) || collapsed.includes(cleanTerm);
    })
  ) {
    return true;
  }

  const tokens = leetNormalized.split(/[._\-\s]+/).filter(Boolean);
  if (
    tokens.some((token) => {
      const collapsedToken = token.replace(/(.)\1+/g, '$1');
      return BANNED_EXACT_TOKENS.has(token) || BANNED_EXACT_TOKENS.has(collapsedToken);
    })
  ) {
    return true;
  }

  // Vérifie aussi les tokens sans chiffres collés (ex: fdp93 -> fdp, naaazi99 -> nazi)
  const alphaTokens = leetNormalized
    .split(/[._\-\s0-9]+/)
    .filter(Boolean);
  if (
    alphaTokens.some((token) => {
      const collapsedToken = token.replace(/(.)\1+/g, '$1');
      return BANNED_EXACT_TOKENS.has(token) || BANNED_EXACT_TOKENS.has(collapsedToken);
    })
  ) {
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

  if (!/[a-z]/.test(cleanedHandle)) {
    return {
      valid: false,
      pseudo: `@${cleanedHandle}`,
      error: 'Un identifiant Instagram doit contenir au moins une lettre (a-z).',
    };
  }

  const RESERVED_HANDLES = new Set([
    'admin',
    'administrator',
    'moderator',
    'moderateur',
    'support',
    'instagram',
    'zenithproduction',
    'zenith_production',
  ]);
  if (RESERVED_HANDLES.has(cleanedHandle)) {
    return {
      valid: false,
      pseudo: `@${cleanedHandle}`,
      error: 'Cet identifiant réservé n’est pas autorisé.',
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
