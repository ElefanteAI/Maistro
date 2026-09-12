import { pickArray } from './i18n.js';
import { numericValueMatch, keywordMatch } from './matching.js';
import { expressionEquivalentEvidence } from './algebraic-equivalence.js';
import { quantityAssertionText, quantityClaimsEvidence } from './quantity-claim-evidence.js';
import { normalizeNumberWords } from './number-words.js';

/** Whether a numeric statement is negated or merely reported, not adopted. */
export function numericValueNegatedNear(text, index) {
  const raw = String(text || '');
  const boundaries = [...raw.matchAll(/[!?;\n]|,(?!\d)|\.(?!\d)|(?<!\d)\./gu)].map(match => match.index);
  const starts = boundaries.filter(value => value < index);
  const ends = boundaries.filter(value => value >= index);
  const sentenceStart = (starts.at(-1) ?? -1) + 1;
  const sentenceEnd = ends[0] ?? raw.length;
  const before = raw.slice(sentenceStart, index).toLowerCase();
  const after = raw.slice(index, sentenceEnd).toLowerCase();
  const adoptionWindow = raw.slice(index, Math.min(raw.length, index + 180)).toLowerCase()
    .replace(/\b(it|that|this)['’]s\b/gu, '$1 is');
  const explicitlyEndorsed = /(?:["'’”»—-]|[,;.]|\b(?:and|et)\b)\s*(?:and|et)?\s*(?:that|this|it|which|cela|ça|qui|c['’])?\s*\b(?:is|was|est|était)?\s*(?:absolutely|definitely|indeed|bien|tout\s+à\s+fait)?\s*(?:correct(?:e|ement)?|right|true|accurate|vrai(?:e)?|exacte?)\b/u
    .test(adoptionWindow)
    || /(?:[,;.]|[”»])\s*(?:and\s+)?i\s+(?:agree|concur)\b/u.test(adoptionWindow)
    || /\b(?:correctly|rightly|correctement)\s+(?:said|wrote|reported|dit|écrit)\b/u.test(before);
  const beforeAll = raw.slice(0, index);
  const insideStraightQuote = (beforeAll.match(/(?<!\\)"/g) || []).length % 2 === 1;
  const insideCurlyQuote = beforeAll.lastIndexOf('“') > beforeAll.lastIndexOf('”');
  const insideGuillemet = beforeAll.lastIndexOf('«') > beforeAll.lastIndexOf('»');
  const insideSingleQuote = (beforeAll.match(/(?<!\p{L})['’]|['’](?!\p{L})/gu) || []).length % 2 === 1;
  if ((insideStraightQuote || insideCurlyQuote || insideGuillemet || insideSingleQuote) && !explicitlyEndorsed) return true;
  // Reporting a printed choice is not adopting its mathematics. An explicit
  // endorsement still makes the reported claim the speaker's responsibility.
  if (/\b(?:option|choice|statement|choix|énoncé)\s+[a-z0-9]+\s+(?:says|states|claims|reads|dit|indique|affirme)\b/iu.test(before)
    && !explicitlyEndorsed) return true;
  if (/\b(?:you|the\s+student|the\s+learner)\s+(?:said|wrote|reported|got|found)\b|\b(?:your|the\s+student'?s|the\s+learner'?s)\s+(?:answer|result|calculation)\b/i.test(before)
    && !explicitlyEndorsed) return true;
  if (/\b(?:tu\s+as|vous\s+avez|l['’]élève\s+a)\s+(?:dit|écrit|obtenu|trouvé)\b|\b(?:ta|ton|votre|sa)\s+(?:réponse|résultat|calcul)\b/iu.test(before)
    && !explicitlyEndorsed) return true;
  return /\b(?:not|no|isn'?t|doesn'?t|didn'?t|never|wrong|incorrect|mistake|error|false|too\s+(?:large|small|high|low))\b/.test(before)
    || /\b(?:not|wrong|incorrect|mistake|error|false|too\s+(?:large|small|high|low))\b/.test(after)
    || /(?:\bne\b|n['’])[^.!?]{0,50}\bpas\b|\b(?:faux|fausse|incorrecte?|erreur|trop\s+(?:grand|petit|élevé|bas))\b/u.test(`${before} ${after}`);
}

export function assertionClauses(text, { includeQuestions = false } = {}) {
  return String(text || '').replace(/\*\*/g, '')
    .split(/[;\n]|(?<=[!?？])\s*|(?<=\.)\s+|,(?!\d)|\s+\b(?:and|et)\b\s+/u)
    .map(part => part.trim())
    .filter(part => part && (includeQuestions || !/[?？]/.test(part)));
}

/** Shared assertion detection for disclosure, provenance, and result evidence. */
export function statesExpectedNumericResult(text, node, locale = 'en') {
  const expected = Number(node?.numeric_validation?.expected);
  if (!Number.isFinite(expected)) return false;
  const assertionText = normalizeNumberWords(quantityAssertionText(text), locale);
  const aliases = pickArray(node.numeric_validation.required_keywords, locale).value || [];
  const tolerance = node.numeric_validation.tolerance || 0;
  return assertionClauses(assertionText).some(part => {
    if (aliases.length && quantityClaimsEvidence(part, {
      type: 'quantity_claims', claims: [{ aliases, expected, tolerance }],
    })) {
      const owned = aliases.flatMap(alias => [...part.matchAll(new RegExp(
        `(?<![\\p{L}\\p{N}_])${String(alias).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}\\p{N}_])`, 'giu',
      ))]);
      if (owned.some(match => !numericValueNegatedNear(part, match.index))) return true;
    }
    // A leading operand (e.g. 3 in "length = 3 * 4") is not a result.
    const matches = [...part.matchAll(/(?:=|≈|:|\b(?:is|are|equals?|gives?|est|vaut|donne|font)\b)\s*(?:(?:about|around|approximately|environ)\s+)?(-?\d+(?:[.,]\d+)?)(?!\d|[.,]\d|\s*[+*/×÷^−-])/gi)];
    const forward = matches.some(match => numericValueMatch(match[1], expected, tolerance)
      && !numericValueNegatedNear(part, match.index));
    const reversed = part.match(/^\s*(-?\d+(?:[.,]\d+)?)\s*(?:=|≈|\b(?:is|est|equals?|vaut)\b)/i);
    if (!forward && !(reversed && numericValueMatch(reversed[1], expected, tolerance)
      && !numericValueNegatedNear(part, reversed.index || 0))) return false;
    return !aliases.length || aliases.some(alias => keywordMatch(part, alias));
  });
}

/** Keep concise scalar answers, but do not promote an operand or a false numeric
 * equality to a completed result. Disclosure detection above remains broader:
 * even a false calculation can disclose an answer and must still be guarded. */
export function numericValueIsResult(text, node, locale = 'en') {
  const validation = node?.numeric_validation;
  if (!validation) return false;
  const assertionText = normalizeNumberWords(quantityAssertionText(text), locale);
  return assertionClauses(assertionText).some(clause => {
    if (!numericValueMatch(clause, validation.expected, validation.tolerance)) return false;
    const hasRelationOrOperation = /[=≈]|(?:\d|\))\s*[+*/×÷−-]\s*(?:\d|\()/u.test(clause);
    if (!hasRelationOrOperation) return true;
    if (!statesExpectedNumericResult(clause, node, locale)) return false;
    const numericSides = clause.replace(/[.!]\s*$/, '').split(/[=≈]/)
      .map(side => side.trim())
      .filter(side => /^[\s\d.,()+\-−–—*/^×·÷⁰¹²³⁴⁵⁶⁷⁸⁹]+$/.test(side));
    const expected = Number(validation.expected);
    const tolerance = Math.max(1e-10, Number(validation.tolerance || 0) / Math.max(1, Math.abs(expected)));
    return numericSides.every(side => expressionEquivalentEvidence(side, {
      type: 'expression_equivalence', expected: String(expected), tolerance,
    }));
  });
}
