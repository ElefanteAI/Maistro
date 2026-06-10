// Keyword matching helpers for cartridge concept evidence.
// Keep ordinary-language matching strict; only compact math-like phrases.

const UNICODE_SUP = { '⁰':'0','¹':'1','²':'2','³':'3','⁴':'4','⁵':'5','⁶':'6','⁷':'7','⁸':'8','⁹':'9','⁻':'-','⁺':'+' };
const UNICODE_SUB = { '₀':'0','₁':'1','₂':'2','₃':'3','₄':'4','₅':'5','₆':'6','₇':'7','₈':'8','₉':'9','₋':'-','₊':'+' };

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

function compactMathForMatch(text) {
  return normalizeUnicode(String(text).toLowerCase())
    .replace(/\s+/g, '')
    .replace(/[{}]/g, '');
}

function isCompactMathCandidate(text) {
  return /[0-9=<>+\-*/^()[\]√≈]/.test(text);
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
    const escaped = escapeRegExp(kw);
    try {
      if (/^-?\d+$/.test(kw)) {
        return new RegExp(`(?<!\\d)${escaped}(?!\\d)`).test(msg);
      }
      return new RegExp(`\\b${escaped}\\b`).test(msg);
    } catch {
      return msg.includes(kw);
    }
  }

  if (msg.includes(kw)) return true;

  if (isCompactMathCandidate(kw)) {
    const compactKw = compactMathForMatch(kw);
    const compactMsg = compactMathForMatch(msg);
    if (compactKw.length > 2 && compactMsg.includes(compactKw)) return true;
  }

  return false;
}
