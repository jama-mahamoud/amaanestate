export const OFFICIAL_ADSENSE_PUBLISHER_ID = 'ca-pub-7965451372324178';

/**
 * Official Google AdSense / Google publisher products supported languages (50 entries,
 * with Spanish & Spanish Latin America both normalized to canonical `es`, plus
 * legacy/BCP-47 alias normalization for `zh-cn`/`zh-hans`, `zh-tw`/`zh-hant`,
 * `fil`/`tl`, `he`/`iw`, `id`/`in`, `no`/`nb`/`nn`).
 * Source: Google AdSense Help — "Languages Google publisher products support"
 * Note: Somali ('so'), Amharic ('am'), Oromo ('om'), Swahili ('sw'), Tigrinya ('ti')
 * are NOT in this list.
 */
export const ADSENSE_SUPPORTED_LANGUAGES = new Set<string>([
  'ar',
  'bn',
  'bg',
  'ca',
  'zh-cn',
  'zh-tw',
  'hr',
  'cs',
  'da',
  'nl',
  'en',
  'et',
  'fil',
  'fi',
  'fr',
  'de',
  'el',
  'gu',
  'he',
  'hi',
  'hu',
  'id',
  'it',
  'ja',
  'kn',
  'ko',
  'lv',
  'lt',
  'ms',
  'ml',
  'mr',
  'no',
  'pl',
  'pt',
  'pa',
  'ro',
  'ru',
  'sr',
  'sk',
  'sl',
  'es',
  'sv',
  'ta',
  'te',
  'th',
  'tr',
  'uk',
  'ur',
  'vi',
]);

export const EXCLUDED_ADSENSE_EXACT_ROUTES = new Set<string>([
  '/admin',
  '/admin/login',
  '/login',
  '/register',
  '/account',
  '/search',
  '/newsletter',
  '/contact',
  '/advertise',
  '/privacy-policy',
  '/terms',
  '/cookie-policy',
  '/advertising-disclosure',
  '/corrections-policy',
  '/about',
  '/editorial-policy',
  '/global-markets',
  '/global-markets/comparisons',
  '/articles/what-is-amaanestate-exploring-our-mission-vision-and-global-real-estate-platform',
  '/404',
  '/not-found',
]);

const SOMALI_INDICATOR_WORDS = new Set<string>([
  'iyo',
  'ee',
  'oo',
  'waa',
  'lagu',
  'waxaa',
  'sidoo',
  'balse',
  'guryaha',
  'deegaanka',
  'kiraynta',
  'kirada',
  'iibka',
  'soomaaliya',
  'soomaalida',
  'muqdisho',
  'hargeysa',
  'dhismaha',
  'dhaqaalaha',
  'maalgelinta',
  'maalgalinta',
  'nidaamka',
  'faa',
  'khasaare',
  'qaabka',
  'magaalada',
  'bulshada',
  'qoysaska',
  'dadka',
  'haddii',
  'kale',
  'guud',
  'dhulka',
  'qiimaha',
  'ganacsiga',
]);

const SWAHILI_INDICATOR_WORDS = new Set<string>([
  'na',
  'kwa',
  'ya',
  'wa',
  'katika',
  'nyumba',
  'ardhi',
  'fedha',
  'biashara',
  'mji',
  'serikali',
  'wakazi',
]);

const OROMO_INDICATOR_WORDS = new Set<string>([
  'fi',
  'akka',
  'keessa',
  'mana',
  'lafaa',
  'magaalaa',
  'dinagdee',
  'ummata',
  'qabeenya',
]);

const ENGLISH_STOPWORDS = new Set<string>([
  'the',
  'and',
  'of',
  'in',
  'to',
  'for',
  'is',
  'are',
  'with',
  'that',
  'from',
  'by',
  'on',
  'as',
  'this',
  'an',
  'or',
  'at',
  'be',
  'will',
  'have',
  'has',
  'market',
  'housing',
  'real',
  'estate',
]);

export function normalizeLanguageTag(
  lang?: string | null,
  fallback: string = 'und'
): string {
  const cleaned = (lang || '').trim().replace(/_/g, '-').toLowerCase();
  if (!cleaned || cleaned === 'und' || cleaned === 'unknown' || cleaned === 'null' || cleaned === 'none') {
    return fallback;
  }

  // BCP-47 Chinese script & region tags -> Simplified ('zh-cn') or Traditional ('zh-tw')
  if (
    cleaned === 'zh-tw' ||
    cleaned === 'zh-hk' ||
    cleaned === 'zh-mo' ||
    cleaned === 'zh-hant' ||
    cleaned.startsWith('zh-hant-')
  ) {
    return 'zh-tw';
  }
  if (
    cleaned === 'zh' ||
    cleaned === 'zh-cn' ||
    cleaned === 'zh-sg' ||
    cleaned === 'zh-hans' ||
    cleaned.startsWith('zh-hans-')
  ) {
    return 'zh-cn';
  }

  const base = cleaned.split('-')[0];
  if (!base || base === 'und') return fallback;

  // Legacy ISO 639-1 & Norwegian sub-tag aliases
  if (base === 'iw') return 'he';
  if (base === 'in') return 'id';
  if (base === 'tl') return 'fil';
  if (base === 'nb' || base === 'nn') return 'no';

  return base;
}

export function isLanguageSupportedByAdSense(lang?: string | null): boolean {
  const normalized = normalizeLanguageTag(lang, 'und');
  if (!normalized || normalized === 'und') return false;
  if (ADSENSE_SUPPORTED_LANGUAGES.has(normalized)) return true;
  const base = normalized.split('-')[0];
  return ADSENSE_SUPPORTED_LANGUAGES.has(base);
}

export function isAdSenseEligiblePath(pathname?: string | null): boolean {
  const raw = (pathname || '/').split(/[?#]/)[0].trim();
  const clean = raw.length > 1 ? raw.replace(/\/+$/, '').toLowerCase() : raw.toLowerCase() || '/';

  if (EXCLUDED_ADSENSE_EXACT_ROUTES.has(clean)) {
    return false;
  }
  if (
    clean.startsWith('/admin/') ||
    clean.startsWith('/auth/') ||
    clean === '/auth' ||
    clean.startsWith('/api/')
  ) {
    return false;
  }
  if (clean.startsWith('/global-markets/')) {
    const segments = clean.split('/').filter(Boolean);
    // Suppress thin country directory pages (/global-markets/:countrySlug);
    // allow full market reports (/global-markets/:countrySlug/:reportSlug)
    // and comparison reports (/global-markets/comparisons/:comparisonSlug).
    return segments.length === 3 && Boolean(segments[1]) && Boolean(segments[2]);
  }
  return true;
}

function stripTagsQuick(raw?: string | null): string {
  if (!raw) return '';
  return raw
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function classifyContentLanguage(params: {
  title?: string | null;
  excerpt?: string | null;
  content?: string | null;
  alternateLanguage?: string | null;
  explicitLang?: string | null;
}): string {
  const explicitRaw = (params.explicitLang || '').trim();
  if (explicitRaw) {
    const normalizedExplicit = normalizeLanguageTag(explicitRaw, 'und');
    if (normalizedExplicit !== 'und') {
      return normalizedExplicit;
    }
  }

  const altLang = (params.alternateLanguage || '').trim().toLowerCase();
  if (altLang === 'en') {
    return 'so';
  }

  const sample = stripTagsQuick(
    `${params.title || ''} ${params.excerpt || ''} ${(params.content || '').slice(0, 1600)}`
  );

  if (!sample) return 'und';

  // High-confidence script detection for non-Latin scripts
  const arabicMatches = sample.match(/[\u0600-\u06FF]/g);
  if (arabicMatches && arabicMatches.length >= 24) {
    return 'ar';
  }

  const ethiopicMatches = sample.match(/[\u1200-\u137F]/g);
  if (ethiopicMatches && ethiopicMatches.length >= 20) {
    return 'am';
  }

  // Unclassified non-Latin scripts without explicit language metadata fail closed ('und')
  const nonLatinMatches = sample.match(/[^\u0000-\u024F\s\d\p{P}\p{S}]/gu);
  if (nonLatinMatches && nonLatinMatches.length >= 24) {
    return 'und';
  }

  const tokens = sample.toLowerCase().split(/[^a-z']+/).filter(Boolean);
  if (tokens.length === 0) return 'und';

  let somaliTotal = 0;
  const somaliDistinct = new Set<string>();
  let swahiliDistinct = 0;
  const swSeen = new Set<string>();
  let oromoDistinct = 0;
  const omSeen = new Set<string>();
  let englishStopwordCount = 0;

  for (const token of tokens) {
    if (SOMALI_INDICATOR_WORDS.has(token)) {
      somaliTotal += 1;
      somaliDistinct.add(token);
      if (somaliDistinct.size >= 3 || somaliTotal >= 5) {
        return 'so';
      }
    }
    if (SWAHILI_INDICATOR_WORDS.has(token) && !swSeen.has(token)) {
      swSeen.add(token);
      swahiliDistinct += 1;
    }
    if (OROMO_INDICATOR_WORDS.has(token) && !omSeen.has(token)) {
      omSeen.add(token);
      oromoDistinct += 1;
    }
    if (ENGLISH_STOPWORDS.has(token)) {
      englishStopwordCount += 1;
    }
  }

  if (swahiliDistinct >= 4) return 'sw';
  if (oromoDistinct >= 4) return 'om';

  // Fail closed when multi-sentence Latin prose has zero English indicators
  if (tokens.length >= 15 && englishStopwordCount === 0) {
    return 'und';
  }

  return 'en';
}

export interface AdSenseEligibilityDecision {
  eligible: boolean;
  normalizedLang: string;
  reason: string;
}

export function evaluateAdSensePageEligibility(params: {
  pathname?: string | null;
  lang?: string | null;
  noIndex?: boolean;
  isNotFound?: boolean;
  adsenseEnabled?: boolean;
}): AdSenseEligibilityDecision {
  const normalizedLang = normalizeLanguageTag(params.lang, 'und');

  if (params.adsenseEnabled === false) {
    return {
      eligible: false,
      normalizedLang,
      reason: 'adsense_disabled_in_settings',
    };
  }

  if (params.isNotFound) {
    return {
      eligible: false,
      normalizedLang,
      reason: 'not_found_route',
    };
  }

  if (params.noIndex) {
    return {
      eligible: false,
      normalizedLang,
      reason: 'noindex_route',
    };
  }

  if (!isAdSenseEligiblePath(params.pathname)) {
    return {
      eligible: false,
      normalizedLang,
      reason: 'excluded_utility_or_auth_route',
    };
  }

  if (!normalizedLang || normalizedLang === 'und') {
    return {
      eligible: false,
      normalizedLang: 'und',
      reason: 'undetermined_language',
    };
  }

  if (!isLanguageSupportedByAdSense(normalizedLang)) {
    return {
      eligible: false,
      normalizedLang,
      reason: `unsupported_adsense_language:${normalizedLang}`,
    };
  }

  return {
    eligible: true,
    normalizedLang,
    reason: 'eligible_supported_content',
  };
}
