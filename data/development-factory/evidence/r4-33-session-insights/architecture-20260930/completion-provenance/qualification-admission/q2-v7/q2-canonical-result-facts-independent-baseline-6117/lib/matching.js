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
  // Treat the conventional angle marker as the authored word "angle" so
  // evidence such as "∠BAC" matches the bank's equivalent "angle BAC".
  out = out.replaceAll('\u2220', 'angle '); // ∠
  out = out.replaceAll('\u00b0', '');    // °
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

function startsWithUnsignedNumber(text) {
  return /^(?:\d|\.\d)/.test(String(text ?? '').trim());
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
  const beforeBoundary = startsWithUnsignedNumber(text)
    ? '(?<![A-Za-z0-9\\-\u2212\u2013\u2014])'
    : '(?<![A-Za-z0-9])';
  return `${beforeBoundary}${source}(?![A-Za-z0-9]|[.,]\\d)`;
}

export function leakagePhraseRegExp(phrase, flags = 'i') {
  const source = leakagePhraseSource(phrase);
  return source ? new RegExp(source, flags) : null;
}

export function leakagePhraseMatch(text, phrase) {
  const normalizedText = normalizeUnicode(String(text ?? '').toLowerCase());
  const normalizedPhrase = normalizeUnicode(String(phrase ?? '').toLowerCase());
  const source = leakagePhraseSource(normalizedPhrase);
  if (!source) return false;
  const regex = new RegExp(source, 'ig');
  if (!startsWithUnsignedNumber(normalizedPhrase)) return regex.test(normalizedText);
  for (const match of normalizedText.matchAll(regex)) {
    const before = normalizedText.slice(0, match.index);
    if (!/-\s*$/.test(before)) return true;
  }
  return false;
}

export function stripInternalTrackerLanguage(text) {
  return String(text || '')
    .replace(/\n*```concept_eval\n[\s\S]*?```\s*/gi, '\n')
    // Strip machine-shaped identifiers, never arbitrary parenthesized words:
    // (length), (largeur) and lowercase geometry labels can be mathematical operands.
    // Plain words such as (conclusion) are not reliably distinguishable from prose.
    .replace(/\s*\([A-Za-z][A-Za-z0-9]*_[A-Za-z0-9_]*\)\s*/g, ' ')
    .replace(/\b(?:you(?:'ve| have)?\s+)?(?:successfully\s+)?(?:lit(?: up)?|unlocked|marked|advanced)\s+(?:the\s+)?concept(?:\s+of)?\s+/gi, 'worked on ')
    .replace(/\b(?:concept|step)\s+(?:is|has been)\s+(?:lit|unlocked|marked|advanced|mastered)\b/gi, 'step is complete')
    .replace(/\bLIT\b/g, 'complete')
    .replace(/\b(?:BLOCKED|UNLIT)\b/g, 'not ready yet')
    .replace(/\bconcept_eval\b/gi, '')
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/\s+([!?.,;:])/g, '$1')
    .replace(/ *\n */g, '\n')
    .trim();
}

function canonicalizeTrigCalls(text) {
  let out = String(text);
  out = out.replace(/\b(sin|cos|tan)(-?\d+(?:\.\d+)?)\b/g, '$1($2)');
  out = out.replace(/\b(sin|cos|tan)\s+([a-z])\b/g, '$1($2)');
  out = out.replace(/\b(sin|cos|tan)([a-z])(?![a-z0-9(])/g, '$1($2)');
  return out;
}

function compactMathForMatch(text) {
  return canonicalizeTrigCalls(
    normalizeUnicode(String(text).toLowerCase())
      .replace(/\bplus\b/g, '+')
      .replace(/\bminus\b/g, '-')
      .replace(/\btimes\b/g, '*')
      .replace(/\bmultiplied\s+by\b/g, '*')
      .replace(/\bequal\s+to\b/g, '=')
      .replace(/\bequals?\b/g, '=')
      .replace(/\b([a-z][a-z0-9]*|\d+(?:\.\d+)?)\s+is\s+(-?\s*(?:\d+(?:\.\d+)?|\.\d+|[a-z][a-z0-9]*))/g, '$1=$2')
      .replace(/[{}]/g, '')
      .replace(/\s*([=<>+\-*/^()[\]√≈,])\s*/g, '$1')
      .replace(/(?<=[a-z0-9])\*\(/g, '(')
      .replace(/(?<=\d)\s+(?=[a-z](?:\d|\b))/g, '')
      .replace(/(?<=\b[a-z])\s+(?=\d)/g, '')
      .replace(/(?<=\d)\s+(?=\d)/g, '')
      .replace(/\s+/g, ' ')
      .trim()
  );
}

function isCompactMathCandidate(text) {
  return /[0-9=<>+\-*/^()[\]√≈]/.test(text);
}

function isCompactBoundary(char) {
  return !char || !/[a-z0-9.]/i.test(char);
}

function parseLocalizedNumber(raw) {
  let value = String(raw ?? '').trim().replace(/\s+/g, '');
  if (!value) return null;

  const lastComma = value.lastIndexOf(',');
  const lastDot = value.lastIndexOf('.');
  if (lastComma !== -1 && lastDot !== -1) {
    const decimalSep = lastComma > lastDot ? ',' : '.';
    const thousandsSep = decimalSep === ',' ? '.' : ',';
    value = value.replaceAll(thousandsSep, '').replace(decimalSep, '.');
  } else if (lastComma !== -1) {
    const [before, after] = value.split(',');
    value = after?.length === 3 && before.length <= 3 && before !== '0'
      ? `${before}${after}`
      : `${before}.${after ?? ''}`;
  }

  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

export function extractNumericValues(text) {
  const normalized = normalizeUnicode(String(text ?? '').toLowerCase());
  const values = [];
  const regex = /(^|[^a-z0-9])([+-]?(?:(?:\d{1,3}(?:[ ,]\d{3})+|\d+)(?:[.,]\d+)?|\.\d+))(?:ish)?(?![a-z0-9])/gi;
  for (const match of normalized.matchAll(regex)) {
    const parsed = parseLocalizedNumber(match[2]);
    if (parsed !== null) values.push(parsed);
  }
  return values;
}

function requiredKeywordContextMatches(message, options = {}) {
  const required = Array.isArray(options.required_keywords) ? options.required_keywords : [];
  const groups = Array.isArray(options.required_keyword_groups) ? options.required_keyword_groups : [];

  if (required.length > 0 && !required.some(keyword => keywordMatch(message, keyword))) return false;
  for (const group of groups) {
    const choices = Array.isArray(group) ? group : [group];
    if (choices.length > 0 && !choices.some(keyword => keywordMatch(message, keyword))) return false;
  }
  return true;
}

export function numericValueMatch(message, expected, tolerance = 0, options = {}) {
  const target = Number(expected);
  const margin = Number(tolerance ?? 0);
  if (!Number.isFinite(target) || !Number.isFinite(margin) || margin < 0) return false;
  if (!requiredKeywordContextMatches(message, options)) return false;
  return extractNumericValues(message).some(value => Math.abs(value - target) <= margin);
}

function shortKeywordMatch(message, keyword) {
  const escaped = escapeRegExp(keyword);
  try {
    if (/^-?\d+$/.test(keyword)) {
      const regex = new RegExp(`(?<!\\d)${escaped}(?!\\d)`, 'g');
      if (keyword.startsWith('-')) return regex.test(message);
      for (const match of message.matchAll(regex)) {
        const before = message.slice(0, match.index);
        if (!/-\s*$/.test(before)) return true;
      }
      return false;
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

function ordinaryLanguagePhraseMatch(message, keyword) {
  const source = escapeRegExp(keyword).replace(/\s+/g, '\\s+');
  try {
    return new RegExp(
      `(?<![\\p{L}\\p{N}'’])${source}(?![\\p{L}\\p{N}'’])`,
      'iu',
    ).test(message);
  } catch {
    return new RegExp(`(?<![a-z0-9])${source}(?![a-z0-9])`, 'i').test(message);
  }
}

function compactMathIncludes(haystack, needle) {
  let index = haystack.indexOf(needle);
  const needsBeforeBoundary = /[a-z0-9]/i.test(needle[0] || '');
  const needsAfterBoundary = /[a-z0-9]/i.test(needle[needle.length - 1] || '');
  const unsignedNumberNeedle = startsWithUnsignedNumber(needle);
  while (index !== -1) {
    const before = haystack[index - 1];
    const after = haystack[index + needle.length];
    const afterText = haystack.slice(index + needle.length);
    const numericUnitBoundary = /\d$/.test(needle) && /^(?:points?|pts?|cm2?|cm|units?)(?![a-z0-9])/i.test(afterText);
    const numericApproxBoundary = /\d$/.test(needle) && /^ish(?![a-z0-9])/i.test(afterText);
    if (
      (!unsignedNumberNeedle || before !== '-') &&
      (!needsBeforeBoundary || isCompactBoundary(before)) &&
      (!needsAfterBoundary || isCompactBoundary(after) || numericUnitBoundary || numericApproxBoundary)
    ) return true;
    index = haystack.indexOf(needle, index + 1);
  }
  return false;
}

const TRIG_EVIDENCE_KEYWORDS = new Set(['tan', 'sin', 'cos', 'sec', 'csc', 'cot']);

function trigEvidenceKeywordMatch(message, keyword) {
  if (!TRIG_EVIDENCE_KEYWORDS.has(keyword)) return false;
  const escaped = escapeRegExp(keyword);
  try {
    return new RegExp(`(?<![\\p{L}\\p{N}'’])${escaped}(?![\\p{L}\\p{N}'’])`, 'u').test(message);
  } catch {
    return new RegExp(`(?<![a-z0-9])${escaped}(?![a-z0-9])`, 'i').test(message);
  }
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

  if (TRIG_EVIDENCE_KEYWORDS.has(kw)) {
    return trigEvidenceKeywordMatch(msg, kw);
  }

  if (isCompactMathCandidate(kw)) {
    if (leakagePhraseMatch(msg, kw)) return true;
    const compactKw = compactMathForMatch(kw);
    const compactMsg = compactMathForMatch(msg);
    if (compactKw.length > 2 && compactMathIncludes(compactMsg, compactKw)) return true;
  } else if (ordinaryLanguagePhraseMatch(msg, kw)) {
    return true;
  } else if (ordinaryLanguageVariantMatch(msg, kw)) {
    return true;
  }

  return false;
}
