// Keyword matching helpers for cartridge concept evidence.
// Keep ordinary-language matching strict; only compact math-like phrases.

const UNICODE_SUP = { '⁰':'0','¹':'1','²':'2','³':'3','⁴':'4','⁵':'5','⁶':'6','⁷':'7','⁸':'8','⁹':'9','⁻':'-','⁺':'+' };
const UNICODE_SUB = { '₀':'0','₁':'1','₂':'2','₃':'3','₄':'4','₅':'5','₆':'6','₇':'7','₈':'8','₉':'9','₋':'-','₊':'+' };
const ASCII_SUP = Object.fromEntries(Object.entries(UNICODE_SUP).map(([u, a]) => [a, u]));

export function normalizeUnicode(text) {
  let out = String(text ?? '');
  for (const [u, a] of Object.entries(UNICODE_SUP)) out = out.replaceAll(u, a);
  for (const [u, a] of Object.entries(UNICODE_SUB)) out = out.replaceAll(u, a);
  out = out.replaceAll('\u2212', '-');   // −
  out = out.replaceAll('\u2013', '-');   // –
  out = out.replaceAll('\u2014', '-');   // —
  out = out.replaceAll('\u2264', '<=');  // ≤
  out = out.replaceAll('\u2265', '>=');  // ≥
  out = out.replaceAll('\u2248', '≈');
  out = out.replaceAll('\u00d7', '*');   // ×
  out = out.replaceAll('\u00f7', '/');   // ÷
  out = out.replaceAll('\u03c0', 'pi');  // π
  out = out.replaceAll('\u03a0', 'pi');  // Π
  out = out.replace(/\^\{([+-]?\d+)\}/g, '$1'); // b^{32} -> b32
  out = out.replace(/\^([+-]?\d+)/g, '$1'); // r^3 -> r3
  out = out.replace(/[\u00a0\u202f\u2007\u2009]/g, ' ');
  return out;
}

function escapeRegExp(text) {
  return String(text).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function leakagePhraseSource(phrase) {
  const text = String(phrase ?? '').trim();
  if (!text) return null;
  let source = '';
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    const next = text[i + 1];
    if (/\s/.test(ch)) {
      source += '\\s+';
    } else if (ch === '^' && /^[+-]?\d$/.test(next || '')) {
      const sup = ASCII_SUP[next];
      source += sup ? `(?:\\^?${escapeRegExp(next)}|${escapeRegExp(sup)})` : `\\^?${escapeRegExp(next)}`;
      i++;
    } else if (ch === '-' || ch === '\u2212' || ch === '\u2013' || ch === '\u2014') {
      source += '[\\-\u2212\u2013\u2014]';
    } else if (Object.prototype.hasOwnProperty.call(UNICODE_SUP, ch)) {
      source += `(?:${escapeRegExp(ch)}|\\^?${escapeRegExp(UNICODE_SUP[ch])})`;
    } else {
      source += escapeRegExp(ch);
    }
  }
  return `(?<![A-Za-z0-9])${source}(?![A-Za-z0-9]|[.,]\\d)`;
}

export function leakagePhraseRegExp(phrase, flags = 'i') {
  const source = leakagePhraseSource(phrase);
  return source ? new RegExp(source, flags) : null;
}

export function leakagePhraseMatch(text, phrase) {
  const normalizedText = normalizeUnicode(String(text ?? '').toLowerCase());
  const normalizedPhrase = normalizeUnicode(String(phrase ?? '').toLowerCase());
  const regex = leakagePhraseRegExp(normalizedPhrase, 'i');
  return regex ? regex.test(normalizedText) : false;
}

function compactMathForMatch(text) {
  return normalizeUnicode(String(text).toLowerCase())
    .replace(/[{}]/g, '')
    .replace(/\s*([=<>+\-*/^()[\]√≈,])\s*/g, '$1')
    .replace(/(?<=\d)\s+(?=[a-z])/g, '')
    .replace(/(?<=[a-z])\s+(?=\d)/g, '')
    .replace(/(?<=\d)\s+(?=\d)/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function isCompactMathCandidate(text) {
  return /[0-9=<>+\-*/^()[\]√≈]/.test(text);
}

function isCompactBoundary(char) {
  return !char || !/[a-z0-9.]/i.test(char);
}

function shortKeywordMatch(message, keyword) {
  const escaped = escapeRegExp(keyword);
  try {
    if (/^-?\d+$/.test(keyword)) {
      return new RegExp(`(?<!\\d)${escaped}(?!\\d)`).test(message);
    }
    return new RegExp(`(?<![\\p{L}\\p{N}'’])${escaped}(?![\\p{L}\\p{N}'’])`, 'u').test(message);
  } catch {
    return message.includes(keyword);
  }
}

function inflectedTokenSource(token) {
  const normalized = String(token || '').toLowerCase();
  const variants = new Set([normalized]);
  if (/^[a-z]{2,}ing$/.test(normalized)) {
    const stem = normalized.slice(0, -3);
    variants.add(stem);
    variants.add(`${stem}e`);
    variants.add(`${stem}es`);
    variants.add(`${stem}s`);
  }
  return Array.from(variants).map(escapeRegExp).join('|');
}

function ordinaryLanguageVariantMatch(message, keyword) {
  const tokens = String(keyword || '').trim().split(/\s+/).filter(Boolean);
  if (!tokens.length || !tokens.some(t => /^[a-z]{2,}ing$/i.test(t))) return false;
  const source = tokens.map(t => `(?:${inflectedTokenSource(t)})`).join('\\s+');
  try {
    return new RegExp(`(?<![a-z0-9])${source}(?![a-z0-9])`, 'i').test(message);
  } catch {
    return false;
  }
}

function compactMathIncludes(haystack, needle) {
  let index = haystack.indexOf(needle);
  const needsBeforeBoundary = /[a-z0-9]/i.test(needle[0] || '');
  const needsAfterBoundary = /[a-z0-9]/i.test(needle[needle.length - 1] || '');
  while (index !== -1) {
    const before = haystack[index - 1];
    const after = haystack[index + needle.length];
    if (
      (!needsBeforeBoundary || isCompactBoundary(before)) &&
      (!needsAfterBoundary || isCompactBoundary(after))
    ) return true;
    index = haystack.indexOf(needle, index + 1);
  }
  return false;
}

// Smart keyword match:
// - Very short keywords keep boundary protection.
// - Ordinary language keeps substring matching with normalized unicode.
// - Math-like keywords also get compact whitespace/brace-insensitive matching.
export function keywordMatch(message, keyword) {
  const msg = normalizeUnicode(String(message ?? '').toLowerCase());
  const kw = normalizeUnicode(String(keyword ?? '').toLowerCase());
  if (kw.length === 0) return false;

  if (kw.length <= 2) {
    return shortKeywordMatch(msg, kw);
  }

  if (isCompactMathCandidate(kw)) {
    if (leakagePhraseMatch(msg, kw)) return true;
    const compactKw = compactMathForMatch(kw);
    const compactMsg = compactMathForMatch(msg);
    if (compactKw.length > 2 && compactMathIncludes(compactMsg, compactKw)) return true;
  } else if (msg.includes(kw)) {
    return true;
  } else if (ordinaryLanguageVariantMatch(msg, kw)) {
    return true;
  }

  return false;
}
