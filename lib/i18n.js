// Locale resolver for MAESTRO bilingual content.
// Implements the bilingual-i18n skill discipline.
//
// Cartridge fields may be in one of two shapes during migration:
//   1. Bare string (legacy)        -> treated as { en: <string> }, fr falls back to en.
//   2. Object { en: "...", fr: "..." } -> picked by locale, falls back to en if locale missing.
//
// The resolver tracks whether a fallback was used so the response can carry
// `meta.locale_fallback` (no silent fallback, per the skill).

export const SUPPORTED_LOCALES = ['en', 'fr'];
export const DEFAULT_LOCALE = 'en';

export function isSupportedLocale(locale) {
  return SUPPORTED_LOCALES.includes(locale);
}

function normalizeLocaleToken(candidate) {
  if (!candidate || typeof candidate !== 'string') return null;
  return candidate.trim().split(';')[0]?.split('-')[0]?.toLowerCase() || null;
}

function localeCandidatesFromRequest(req) {
  const candidates = [
    { source: 'query', raw: req.query?.locale, explicit: true },
    { source: 'body', raw: req.body?.locale, explicit: true },
  ]
    .map(c => ({ ...c, locale: normalizeLocaleToken(c.raw) }))
    .filter(c => c.locale);

  const acceptLanguage = req.headers?.['accept-language'];
  if (typeof acceptLanguage === 'string') {
    for (const raw of acceptLanguage.split(',')) {
      const locale = normalizeLocaleToken(raw);
      if (locale) candidates.push({ source: 'accept-language', raw, locale, explicit: false });
    }
  }

  return candidates;
}

export function unsupportedLocaleFromRequest(req) {
  for (const candidate of localeCandidatesFromRequest(req)) {
    if (candidate.explicit && !isSupportedLocale(candidate.locale)) return candidate;
  }
  return null;
}

export function resolveLocaleFromRequest(req) {
  for (const candidate of localeCandidatesFromRequest(req)) {
    if (isSupportedLocale(candidate.locale)) return candidate.locale;
  }
  return DEFAULT_LOCALE;
}

// Resolve a single field that may be string | { en, fr } | undefined | null.
// Returns { value, fellBack: boolean }.
export function pick(field, locale) {
  if (field == null) return { value: null, fellBack: false };
  if (typeof field === 'string') {
    // Legacy unmigrated field — assume English.
    return { value: field, fellBack: locale !== 'en' };
  }
  if (typeof field === 'object') {
    if (Array.isArray(field)) {
      // Array of strings or array of {en,fr} objects.
      let anyFell = false;
      const arr = field.map(item => {
        const r = pick(item, locale);
        if (r.fellBack) anyFell = true;
        return r.value;
      });
      return { value: arr, fellBack: anyFell };
    }
    if (locale in field && field[locale] != null && field[locale] !== '') {
      return { value: field[locale], fellBack: false };
    }
    // Fallback: en
    if ('en' in field && field.en != null && field.en !== '') {
      return { value: field.en, fellBack: locale !== 'en' };
    }
    // No usable string — return null.
    return { value: null, fellBack: false };
  }
  return { value: field, fellBack: false };
}

// Resolve every leaf in an object/array recursively. Used for entire blocks
// like conversation_anchors. Returns { value, fellBack }.
export function pickDeep(node, locale) {
  if (node == null) return { value: node, fellBack: false };
  if (typeof node === 'string' || typeof node === 'number' || typeof node === 'boolean') {
    return { value: node, fellBack: false };
  }
  if (Array.isArray(node)) {
    let fellBack = false;
    const out = node.map(child => {
      const r = pickDeep(child, locale);
      if (r.fellBack) fellBack = true;
      return r.value;
    });
    return { value: out, fellBack };
  }
  // Object — is it a translation pair?
  const keys = Object.keys(node);
  const looksLikeTranslationPair =
    keys.length > 0 &&
    keys.every(k => SUPPORTED_LOCALES.includes(k)) &&
    keys.some(k => typeof node[k] === 'string');
  if (looksLikeTranslationPair) return pick(node, locale);

  let fellBack = false;
  const out = {};
  for (const [k, v] of Object.entries(node)) {
    const r = pickDeep(v, locale);
    if (r.fellBack) fellBack = true;
    out[k] = r.value;
  }
  return { value: out, fellBack };
}

// Resolve per-locale array fields (evidence_keywords, leakage_patterns).
// Shape: either ["a","b"] (legacy en) or { en: [...], fr: [...] }.
export function pickArray(field, locale) {
  if (field == null) return { value: [], fellBack: false };
  if (Array.isArray(field)) return { value: field, fellBack: locale !== 'en' };
  if (typeof field === 'object' && (field.en || field.fr)) {
    if (Array.isArray(field[locale]) && field[locale].length > 0) return { value: field[locale], fellBack: false };
    if (Array.isArray(field.en)) return { value: field.en, fellBack: locale !== 'en' };
  }
  return { value: [], fellBack: false };
}

// Locale-pinned instruction prefix for the LLM system prompt.
export function localePromptPrefix(locale) {
  if (locale === 'fr') {
    return [
      'IMPORTANT — LOCALE : Tu réponds UNIQUEMENT en français québécois (fr-CA).',
      'Utilise la virgule décimale (15,6 et non 15.6) et les guillemets « ».',
      'Préserve les expressions LaTeX ($...$ et $$...$$) et les noms de variables exactement.',
      'Ne mélange pas les langues : tout le contenu de tes réponses est en français.',
      ''
    ].join('\n');
  }
  return [
    'LOCALE: Respond ONLY in English.',
    ''
  ].join('\n');
}
