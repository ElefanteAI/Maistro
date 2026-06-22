import { normalizeUnicode, extractNumericValues } from './matching.js';

function compactProportionText(text) {
  return normalizeUnicode(String(text ?? '').toLowerCase())
    .replace(/\bover\b/g, '/')
    .replace(/\bdivided\s+by\b/g, '/')
    .replace(/\bequal\s+to\b/g, '=')
    .replace(/\bequals?\b/g, '=')
    .replace(/\b(sin|cos|tan)(-?\d+(?:\.\d+)?)\b/g, '$1($2)')
    .replace(/\b(sin|cos|tan)\s+([a-z])\b/g, '$1($2)')
    .replace(/\b(sin|cos|tan)([a-z])(?![a-z0-9(])/g, '$1($2)')
    .replace(/[{}]/g, '')
    .replace(/\s*([=<>+\-*/^()[\]≈,])\s*/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
}

function parseNumericSide(raw) {
  const value = Number(String(raw ?? '').replace(',', '.'));
  if (!Number.isFinite(value)) return { kind: 'symbol', value: String(raw ?? '').toLowerCase() };
  return { kind: 'number', value };
}

function sideMatchesAlias(side, aliases = []) {
  const normalized = String(side ?? '').toLowerCase();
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

