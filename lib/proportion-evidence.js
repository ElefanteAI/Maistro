import { normalizeUnicode, extractNumericValues } from './matching.js';

const TRIG_ENGLISH_WORDS = [
  ['__TRIG_SINE__', 'sine', /\bsine\b/g],
  ['__TRIG_COSINE__', 'cosine', /\bcosine\b/g],
  ['__TRIG_TANGENT__', 'tangent', /\btangent\b/g],
];

function compactProportionText(text) {
  let compact = normalizeUnicode(String(text ?? '').toLowerCase());
  for (const [token, , pattern] of TRIG_ENGLISH_WORDS) {
    compact = compact.replace(pattern, token);
  }
  compact = compact
    .replace(/\bover\b/g, '/')
    .replace(/\bdivided\s+by\b/g, '/')
    .replace(/\bequal\s+to\b/g, '=')
    .replace(/\bequals?\b/g, '=')
    .replace(/\b(sin|cos|tan)\s*(-?\d+(?:\.\d+)?)\b/g, '$1($2)')
    .replace(/\b(sin|cos|tan)\s+([a-z])\b/g, '$1($2)')
    .replace(/\b(sin|cos|tan)([a-z])(?![a-z0-9(])/g, '$1($2)')
    .replace(/[{}]/g, '')
    .replace(/\s*([=<>+\-*/^()[\]≈,])\s*/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
  for (const [token, word] of TRIG_ENGLISH_WORDS) {
    compact = compact.replaceAll(token, word);
  }
  return compact;
}

function cleanProportionSide(raw) {
  return String(raw ?? '').toLowerCase().replace(/[^a-z0-9.°]/g, '');
}

function parseNumericSide(raw) {
  const value = Number(String(raw ?? '').replace(',', '.'));
  if (!Number.isFinite(value)) return { kind: 'symbol', value: String(raw ?? '').toLowerCase() };
  return { kind: 'number', value };
}

function sideMatchesAlias(side, aliases = []) {
  const normalized = cleanProportionSide(side);
  if (!normalized) return false;
  for (const alias of aliases) {
    const key = String(alias).toLowerCase();
    if (key === normalized) return true;
    if (parseNumericSide(key).kind === 'number' && parseNumericSide(normalized).kind === 'number') {
      const a = parseNumericSide(key).value;
      const b = parseNumericSide(normalized).value;
      const tolerance = Math.max(0.05, Math.abs(a) * 0.01);
      if (Math.abs(a - b) <= tolerance) return true;
    }
  }
  return false;
}

function angleMatchesAlias(angle, aliases = []) {
  const normalized = String(angle ?? '').toLowerCase().replace(/°/g, '');
  return aliases.some(alias => String(alias).toLowerCase().replace(/°/g, '') === normalized);
}

function extractSineLawTerms(text) {
  const compact = compactProportionText(text);
  const terms = [];
  for (const match of compact.matchAll(/([a-z0-9.]+)\/sin\(([^)]+)\)/g)) {
    terms.push({ side: match[1], angle: match[2] });
  }
  for (const match of compact.matchAll(/sin\(([^)]+)\)\/([a-z0-9.]+)/g)) {
    terms.push({ side: match[2], angle: match[1] });
  }
  return terms;
}

function extractTrigRatioTerms(text) {
  const compact = compactProportionText(text);
  const terms = [];
  for (const match of compact.matchAll(/(sin|cos|tan)\(([^)]+)\)=([^/=+\-*]+)\/([^/=+\-*,;]+)/g)) {
    terms.push({
      fn: match[1],
      angle: cleanProportionSide(match[2]),
      numerator: cleanProportionSide(match[3]),
      denominator: cleanProportionSide(match[4]),
    });
  }
  for (const match of compact.matchAll(/([^/=+\-*]+)\/(sin|cos|tan)\(([^)]+)\)/g)) {
    terms.push({
      fn: match[2],
      angle: match[3],
      numerator: match[1],
      denominator: null,
      inverted: true,
    });
  }
  return terms;
}

export function trigRatioEvidence(message, spec = {}) {
  const fn = String(spec.fn || '').toLowerCase();
  const angles = Array.isArray(spec.angle) ? spec.angle : [spec.angle].filter(Boolean);
  const numerators = Array.isArray(spec.numerator) ? spec.numerator : [spec.numerator].filter(Boolean);
  const denominators = Array.isArray(spec.denominator) ? spec.denominator : [spec.denominator].filter(Boolean);
  if (!fn || !angles.length || !numerators.length || !denominators.length) return false;

  return extractTrigRatioTerms(message).some((term) => (
    term.fn === fn
    && angleMatchesAlias(term.angle, angles)
    && sideMatchesAlias(term.numerator, numerators)
    && (term.inverted || sideMatchesAlias(term.denominator, denominators))
  ));
}

export function sineLawPairingEvidence(message, pairSpecs = []) {
  if (!Array.isArray(pairSpecs) || pairSpecs.length < 2) return false;
  const terms = extractSineLawTerms(message);
  if (terms.length < 2) return false;

  const matchedSpecs = new Set();
  for (const term of terms) {
    for (let i = 0; i < pairSpecs.length; i++) {
      const spec = pairSpecs[i];
      const sides = Array.isArray(spec.sides) ? spec.sides : [];
      const angles = Array.isArray(spec.angles) ? spec.angles : [];
      if (sideMatchesAlias(term.side, sides) && angleMatchesAlias(term.angle, angles)) {
        matchedSpecs.add(i);
      }
    }
  }
  return matchedSpecs.size >= pairSpecs.length;
}

