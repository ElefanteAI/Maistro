import { normalizeUnicode } from './matching.js';

function compactRationalText(text) {
  return normalizeUnicode(String(text ?? '').toLowerCase())
    .replace(/\bover\b/g, '/')
    .replace(/\bdivided\s+by\b/g, '/')
    .replace(/\bequal\s+to\b/g, '=')
    .replace(/\bequals?\b/g, '=')
    .replace(/[{}[\]]/g, '')
    .replace(/\s*([=+\-*/^(),])\s*/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
}

function normalizeFactorToken(raw) {
  return compactRationalText(raw)
    .replace(/\s/g, '')
    .replace(/\+\-/g, '-')
    .replace(/\-\+/g, '-');
}

function parseFactorTokens(expr) {
  let rest = compactRationalText(expr).replace(/\s/g, '');
  const factors = [];

  const leadCoeff = rest.match(/^(\d+(?:\.\d+)?)(?=\()/);
  if (leadCoeff) {
    factors.push(leadCoeff[1]);
    rest = rest.slice(leadCoeff[0].length);
  }

  const leadVar = rest.match(/^([a-z])(?=\()/i);
  if (leadVar) {
    factors.push(leadVar[1]);
    rest = rest.slice(1);
  }

  for (const match of rest.matchAll(/\(([^)]+)\)/g)) {
    factors.push(normalizeFactorToken(match[1]));
  }

  if (!factors.length && rest) {
    factors.push(normalizeFactorToken(rest));
  }

  return factors.filter(Boolean);
}

function factorMultisetMatches(actualFactors, expectedFactors = []) {
  const expected = expectedFactors.map(normalizeFactorToken).filter(Boolean).sort();
  const actual = actualFactors.map(normalizeFactorToken).filter(Boolean).sort();
  if (expected.length === 0 || actual.length !== expected.length) return false;
  for (let i = 0; i < expected.length; i++) {
    if (actual[i] !== expected[i]) return false;
  }
  return true;
}

function extractLabeledFraction(message, label) {
  let compact = compactRationalText(message);
  if (!compact.includes('/')) return null;

  if (label) {
    const lab = String(label).toLowerCase().replace(/×/g, 'x');
    const marker = `${lab}=`;
    const idx = compact.lastIndexOf(marker);
    if (idx !== -1) compact = compact.slice(idx + marker.length);
  }

  const slash = compact.indexOf('/');
  if (slash === -1) return null;

  let numStart = compact.lastIndexOf('=', slash);
  numStart = numStart === -1 ? 0 : numStart + 1;
  const numerator = compact.slice(numStart, slash).replace(/^[+\-*/,.\s]+/, '').trim();
  const denominator = compact.slice(slash + 1).replace(/[.,;].*$/, '').trim();
  if (!numerator || !denominator) return null;
  return { numerator, denominator };
}

/**
 * Declarative factored-fraction evidence (commutative numerator factors).
 * spec: { label?, numerator_factors[], denominator_factors[] }
 */
export function factoredFractionEvidence(message, spec) {
  if (!spec || spec.type !== 'factored_fraction') return false;
  const fraction = extractLabeledFraction(message, spec.label);
  if (!fraction) return false;

  const numFactors = parseFactorTokens(fraction.numerator);
  const denFactors = parseFactorTokens(fraction.denominator);

  return factorMultisetMatches(numFactors, spec.numerator_factors || [])
    && factorMultisetMatches(denFactors, spec.denominator_factors || []);
}
