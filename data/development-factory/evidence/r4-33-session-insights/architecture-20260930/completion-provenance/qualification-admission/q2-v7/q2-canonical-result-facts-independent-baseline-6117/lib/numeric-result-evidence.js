import { pickArray } from './i18n.js';
import { numericValueMatch, keywordMatch, extractNumericValues } from './matching.js';
import { evaluateMathExpression, expressionEquivalentEvidence, falseNumericEqualityValues } from './algebraic-equivalence.js';
import { assessQuantityClaim, quantityAssertionText, quantityClaimsEvidence } from './quantity-claim-evidence.js';
import { normalizeNumberWords } from './number-words.js';
import { cleanLlmResponse } from './llm-response-cleaner.js';
import { arithmeticRelationEvidence } from './arithmetic-relation-evidence.js';

/** Normalize a bounded set of presentation-only LaTeX forms before learner
 * evidence parsing. Keep unsupported commands intact so this never invents a
 * different equation from malformed input. */
export function normalizeLearnerMathNotation(text) {
  const sourceAngleClaims = String(text || '').split(/[;\n]/u).flatMap(clause => {
    const relation = clause.search(/[=≈~]/u);
    if (relation < 0) return [];
    const left = clause.slice(0, relation);
    const right = clause.slice(relation + 1).split(/[=≈~]/u).at(-1);
    const angles = [
      ...[...left.matchAll(/∠\s*([A-Z]{3})\b/giu)].map(match => match[1]),
      ...[...left.matchAll(/\\angle\s*([A-Z]{3})\b/giu)].map(match => match[1]),
    ];
    return angles.map(angle => `⟦${angle.toUpperCase()}|${right.replace(/⟧/gu, '')}⟧`);
  });
  let normalized = cleanLlmResponse(text)
    // A coefficient immediately followed by a named trig function is a
    // product. Keep the function token separate for source-symbol binding.
    .replace(/(\d)(?=(?:sin|cos|tan)\s*\()/giu, '$1 ')
    // A coefficient immediately followed by a named trig function is a
    // product. Keep the function token separate for source-symbol binding.
    .replace(/(\d)(?=(?:sin|cos|tan)\s*\()/giu, '$1 ')
    // Preserve source rays in a separate evidence-only clause while retaining
    // the established middle-vertex normalization for calculation.
    .replace(/[∠∢]\s*[A-Z]([A-Z])[A-Z]\b/giu, '$1')
    .replace(/[∠∢]\s*([A-Z])\b/giu, '$1')
    // Standard school notation often omits parentheses around a one-letter
    // angle argument. Normalize that notation before evidence checks while
    // leaving prose such as "cos inverse" unchanged.
    .replace(/\b(sin|cos|tan)\s+([A-Z])\b/gu, (_match, fn, angle) => `${fn}(${angle})`)
    .replace(/\\(?:left|right)\b/giu, '')
    .replace(/\\angle\s*[A-Z]([A-Z])[A-Z]\b/giu, '$1')
    .replace(/\\angle\s*([A-Z])\b/giu, '$1')
    .replace(/\\(?:cdot|times)\b/giu, '*')
    .replace(/\\div\b/giu, '/')
    .replace(/\\(?:approx|simeq)\b/giu, '≈')
    .replace(/\^\s*\\circ\b/giu, '°')
    .replace(/\\circ\b/giu, '°')
    .replace(/\\triangle\b/giu, 'triangle')
    .replace(/\\(?:sin|cos|tan|arcsin|arccos|arctan)\b/giu, command => command.slice(1));

  // Resolve innermost fractions first. Balanced nested fractions converge
  // across passes; unmatched braces remain visible and therefore unsupported.
  for (let pass = 0; pass < 8; pass += 1) {
    const next = normalized.replace(/\\frac\s*\{([^{}]*)\}\s*\{([^{}]*)\}/giu, (_match, top, bottom) => {
      const operand = value => {
        const compact = String(value).trim();
        const withoutUnarySign = compact.replace(/^[+-]\s*/u, '');
        return /[+\-*/=≈<>]/u.test(withoutUnarySign) ? `(${compact})` : compact;
      };
      return `${operand(top)}/${operand(bottom)}`;
    });
    if (next === normalized) break;
    normalized = next;
  }
  // Keep metadata outside the learner's clause so numeric and keyword parsers
  // see the same normalized statement; angle ownership checks read this line.
  const uniqueClaims = [...new Set(sourceAngleClaims)];
  return uniqueClaims.length ? `${normalized}\n${uniqueClaims.join(' ')}` : normalized;
}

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
  const explicitlyRejected = /\b(?:but|mais)\s+(?:(?:that|this|it|which|cela|ça|qui)\s+)?(?:is|was|est|était)?\s*(?:wrong|incorrect|false|faux|fausse|une\s+erreur)\b/u
    .test(adoptionWindow);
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
  if (/\b(?:(?:the|my|your)\s+)?(?:tutor|teacher|maestro)\s+(?:said|says|wrote|writes|reported|reports|gave|gives|showed|shows)\b/iu.test(before)
    && !explicitlyEndorsed) return true;
  if (/\b(?:tu\s+as|vous\s+avez|l['’]élève\s+a)\s+(?:dit|écrit|obtenu|trouvé)\b|\b(?:ta|ton|votre|sa)\s+(?:réponse|résultat|calcul)\b/iu.test(before)
    && !explicitlyEndorsed) return true;
  return explicitlyRejected
    || /\b(?:not|no|non|isn'?t|doesn'?t|didn'?t|never|wrong|incorrect|mistake|error|false|too\s+(?:large|small|high|low))\b/.test(before)
    || /\b(?:not|non|wrong|incorrect|mistake|error|false|too\s+(?:large|small|high|low))\b/.test(after)
    || /(?:\bne\b|n['’])[^.!?]{0,50}\bpas\b|\b(?:faux|fausse|incorrecte?|erreur|trop\s+(?:grand|petit|élevé|bas))\b/u.test(`${before} ${after}`);
}

export function assertionClauses(text, { includeQuestions = false, preserveConjunctionSubjects = false } = {}) {
  return String(text || '').replace(/\*\*/g, '')
    .split(preserveConjunctionSubjects
      ? /[;\n]|(?<=[!?？])\s*|(?<=\.)\s+/u
      : /[;\n]|(?<=[!?？])\s*|(?<=\.)\s+|,(?!\d)|\s+\b(?:and|et)\b\s+/u)
    .map(part => part.trim())
    .filter(part => part && (includeQuestions || !/[?？]/.test(part)));
}

/** Project only a complete learner-owned numeric candidate out of a tentative
 * question. The caller opts into this learner boundary; tutor assertions keep
 * using the strict assertion parser. */
export function learnerNumericCandidateText(text, node, locale = 'en', { contextText = text } = {}) {
  const validation = node?.numeric_validation;
  const expected = Number(validation?.expected);
  const tolerance = Number(validation?.tolerance ?? 0);
  const raw = normalizeNumberWords(quantityAssertionText(text), locale).trim();
  if (!Number.isFinite(expected) || !Number.isFinite(tolerance) || !/[?？]\s*$/u.test(raw)) return '';

  const candidate = raw.replace(/[?？]\s*$/u, '').trim();
  const owned = candidate.replace(/^\s*(?:so|then|thus|donc|alors)\b\s*[,.:;-]?\s*/iu, '');
  if (!owned || /^(?:what|which|who|why|how|is|are|am|was|were|do|does|did|can|could|would|should|will|est-ce|quel(?:le)?|comment|pourquoi)\b/iu.test(owned)) return '';
  if (/^(?:what\s+)?if\b/iu.test(owned) || !/[=≈~]/u.test(owned)) return '';

  const relationIndex = owned.search(/[=≈~]/u);
  const subject = owned.slice(0, relationIndex);
  if (!/\p{L}/u.test(subject)) return '';
  const aliases = pickArray(validation.required_keywords, locale).value || [];
  const semanticAliases = aliases.filter(alias => /\p{L}/u.test(alias) && !/\d/u.test(alias));
  const keywordOwners = pickArray(node?.evidence_keywords, locale).value.flatMap(keyword => {
    const relation = String(keyword).search(/[=≈~:]/u);
    if (relation < 1) return [];
    const owner = String(keyword).slice(0, relation).trim();
    return /\p{L}/u.test(owner) && !/\d/u.test(owner) ? [owner] : [];
  });
  const ownerAliases = [...new Set(semanticAliases.length ? semanticAliases : keywordOwners)];
  if (!ownerAliases.length || !ownerAliases.some(alias => keywordMatch(subject, alias))) return '';

  if (!numericValueMatch(owned, expected, tolerance)) return '';
  if (!numericValueIsResult(owned, node, locale, { requireFullChain: true })) return '';
  const context = normalizeNumberWords(quantityAssertionText(contextText), locale);
  const clauseOffset = context.indexOf(raw);
  const hasAdoptedExpected = [...raw.matchAll(/-?\d+(?:[.,]\d+)?/gu)].some(match => {
    const value = Number(match[0].replace(',', '.'));
    if (!Number.isFinite(value) || Math.abs(value - expected) > tolerance) return false;
    const index = clauseOffset >= 0 ? clauseOffset + match.index : match.index;
    return !numericValueNegatedNear(clauseOffset >= 0 ? context : raw, index);
  });
  if (!hasAdoptedExpected) return '';
  return owned;
}

function numericContinuationRow(row) {
  const trimmed = String(row || '').trim();
  if (!/^[=≈~]/u.test(trimmed) || /[?？;:]/u.test(trimmed)) return false;
  const expression = trimmed.slice(1).trim()
    .replace(/\b(?:sin|cos|tan|sqrt|arcsin)\b/giu, '')
    .replace(/π/gu, '');
  return Boolean(expression)
    && (/^[\d\s.,()+\-−–—*/^×·÷°]+$/u.test(expression)
      || numericQuantityScalar(expression));
}

function numericExpressionSide(side) {
  return /^[\s\d.,()+\-−–—*/^×·÷⁰¹²³⁴⁵⁶⁷⁸⁹]+$/u.test(String(side || ''));
}

/** Reuse the quantity-claim unit grammar for a terminal scalar. Units are
 * syntactic labels here: the owning quantity declaration still supplies the
 * value and tolerance, and this does not assert dimensional correctness. */
function numericQuantityScalar(side) {
  const raw = String(side || '').trim();
  const scalar = /^(-?\d+(?:[.,]\d+)?)\s+\S.*$/u.exec(raw);
  if (!scalar) return '';
  const marker = '__numeric_result__';
  return assessQuantityClaim(`${raw} = ${marker}`, {
    aliases: [marker], expected: Number(scalar[1].replace(',', '.')), tolerance: 0,
  }).valid ? scalar[1] : '';
}

function numericExpressionValue(side) {
  const raw = String(side || '').trim();
  if (numericExpressionSide(raw)) return raw;
  try {
    // Evaluate only the bounded arithmetic/trig/radical grammar already used
    // by quantity claims; never treat arbitrary prose as a numeric expression.
    return String(evaluateMathExpression(raw));
  } catch {
    return numericQuantityScalar(raw);
  }
}

function mathematicalOwnerMatches(text, alias) {
  if (keywordMatch(text, alias)) return true;
  const owner = String(alias || '').match(/^\s*(sin|cos|tan)\s*\(\s*([A-Z]{1,3})\s*\)\s*$/iu);
  if (!owner) return false;
  const ownerVertex = owner[2].length === 3 ? owner[2][1] : owner[2];
  const expressions = /\b(sin|cos|tan)\s*\(\s*(?:∠\s*)?([A-Z]{1,3})\s*\)/giu;
  return [...String(text || '').matchAll(expressions)].some(match => {
    const argument = match[2];
    const vertex = argument.length === 3 ? argument[1] : argument;
    return match[1].toLowerCase() === owner[1].toLowerCase()
      && vertex.toLowerCase() === ownerVertex.toLowerCase();
  });
}

/** Preserve source-ray ownership for named three-letter angles before the
 * generic notation normalizer reduces them to their middle vertex. Numeric
 * aliases are the authority for which source angles this result may name. */
function sourceAngleOwnershipMatches(text, node, locale = 'en') {
  const aliases = pickArray(node?.numeric_validation?.required_keywords, locale).value || [];
  const declaredAngles = new Set(aliases.flatMap(alias => {
    const raw = String(alias);
    return [
      ...[...raw.matchAll(/(?:sin|cos|tan)\s*\(\s*(?:∠\s*)?([A-Z]{3})\b/giu)].map(match => match[1]),
      ...[...raw.matchAll(/∠\s*([A-Z]{3})\b/giu)].map(match => match[1]),
      ...[...raw.matchAll(/\b(?:angle\s+)?([A-Z]{3})\b/giu)]
        .filter(match => !/^(?:sin|cos|tan)$/iu.test(match[1]))
        .map(match => match[1]),
    ].map(angle => angle.toUpperCase());
  }));
  if (!declaredAngles.size) return true;

  const raw = String(text || '');
  const expected = Number(node?.numeric_validation?.expected);
  const tolerance = Number(node?.numeric_validation?.tolerance ?? 0);
  const claims = [...raw.matchAll(/⟦([A-Z]{3})\|([^⟧]*)⟧/giu)];
  return claims.every(([, angle, right]) => {
    const claimsExpectedResult = numericValueMatch(right, expected, tolerance)
      || explicitExpressionResultMatch(`result = ${right}`, expected, tolerance);
    return !claimsExpectedResult || declaredAngles.has(angle.toUpperCase());
  });
}

function stripSourceAngleMetadata(text) {
  return String(text || '').replace(/⟦[A-Z]{3}\|[^⟧]*⟧/giu, '');
}

function explicitExpressionOwnerAliases(node, locale = 'en') {
  const validationAliases = pickArray(node?.numeric_validation?.required_keywords, locale).value || [];
  const declaredVariable = String(node?.proportion_validation?.variable || '').trim();
  return Array.from(new Set([
    ...validationAliases,
    ...(declaredVariable ? [declaredVariable] : []),
  ]));
}

function explicitExpressionResultMatch(text, expected, tolerance) {
  const normalized = normalizeLearnerMathNotation(String(text || ''))
    .replace(/[−–—]/gu, '-')
    .replace(/[×·]/gu, '*')
    .replace(/÷/gu, '/');
  const parts = normalized.split(/\s*(?:=|≈|~)\s*/u);
  if (parts.length < 2) return false;
  const values = [];
  let namedResult = false;
  for (const [index, part] of parts.entries()) {
    const expression = part.trim().replace(/°/gu, '');
    try {
      values.push(evaluateMathExpression(expression));
    } catch {
      // One leading named result (cos A, A, BD) may be nonnumeric; every
      // following side must still be an evaluable expression. In particular,
      // a made-up unit or prose suffix cannot be skipped as if it proved the
      // expected number.
      if (index === 0 && /^[\p{L}\p{M}_∠\s()]+$/u.test(expression)) {
        namedResult = true;
        continue;
      }
      return false;
    }
  }
  if (values.length < (namedResult ? 1 : 2)
    || values.some(value => !Number.isFinite(value))) return false;
  // A named fraction is a complete scalar answer (a = -1/24). A named
  // unevaluated operation (length = 3 * 4) remains setup until its result is
  // stated; otherwise a copied tutor result can be laundered through new setup.
  if (namedResult && values.length === 1
    && !/^[-+]?\d+\s*\/\s*\d+$/u.test(parts.at(-1).trim())) return false;
  // Only accept a complete explicit equality chain when every evaluable side
  // agrees with the cartridge's expected result. This recognizes equivalent
  // forms (for example 193/210 and 0.919) without crediting a correct prefix
  // followed by a wrong answer.
  return values.every(value => numericValueMatch(String(value), expected, tolerance));
}

function numericTerminalScalar(side) {
  const value = String(side || '').trim();
  // Keep only a number and an optional unit token. In particular, a numeric
  // trig operand (`86 sin 55`) is not a scalar merely because it begins with
  // a number.
  return /^-?\d+(?:[.,]\d+)?(?:\s+[\p{L}µ]+(?:[²³]|\^\d+)?)?$/u.test(value);
}

function inverseTrigDegrees(fn, operand) {
  if (fn === 'sin') return Math.asin(operand) * 180 / Math.PI;
  if (fn === 'cos') return Math.acos(operand) * 180 / Math.PI;
  if (fn === 'tan') return Math.atan(operand) * 180 / Math.PI;
  return NaN;
}

/** A learner may present a complete inverse-trig calculation as a tentative
 * candidate (for example, `A = sin⁻¹(0.758)... that's about 49°?`). Keep
 * that checkable work without treating a bare confirmation question as proof.
 * Definite tutor assertions remain governed by statesExpectedNumericResult and
 * numericResultAssertionStatus, which intentionally stay strict. */
export function inverseTrigResultEvidence(text, node, locale = 'en') {
  const validation = node?.numeric_validation;
  const expected = Number(validation?.expected);
  const tolerance = Number(validation?.tolerance ?? 0);
  if (!Number.isFinite(expected) || !Number.isFinite(tolerance)) return false;

  const aliases = pickArray(validation.required_keywords, locale).value || [];
  if (!aliases.length) return false;
  const assertionText = normalizeNumberWords(quantityAssertionText(stripSourceAngleMetadata(text)), locale);

  const callPattern = /(?:\barc(sin|cos|tan)\s*\(\s*(-?\d+(?:[.,]\d+)?)\s*\)|\b(sin|cos|tan)\s*(?:\^\s*[-−]\s*1|⁻¹)\s*\(\s*(-?\d+(?:[.,]\d+)?)\s*\)|\binverse\s+(sine|cosine|tangent)\s+(?:of\s+)?(-?\d+(?:[.,]\d+)?))/giu;
  const functionName = match => (match[1] || match[3]
    || ({ sine: 'sin', cosine: 'cos', tangent: 'tan' })[String(match[5] || '').toLowerCase()]);
  const operandText = match => match[2] || match[4] || match[6];

  for (const match of assertionText.matchAll(callPattern)) {
    const clauseStart = Math.max(
      assertionText.lastIndexOf('\n', match.index - 1),
      assertionText.lastIndexOf(';', match.index - 1),
      assertionText.lastIndexOf('?', match.index - 1),
      assertionText.lastIndexOf('？', match.index - 1),
    ) + 1;
    const prefix = assertionText.slice(clauseStart, match.index);
    if (/^\s*(?:what\s+)?if\b/iu.test(prefix)
      || numericValueNegatedNear(assertionText, match.index)) continue;
    const ownsCall = aliases.some(alias => new RegExp(
      `(?<![\\p{L}\\p{N}_])${String(alias).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}\\p{N}_])\\s*(?:=|≈|~|:|\\b(?:is|est|vaut|donne)\\b)\\s*$`,
      'iu',
    ).test(prefix));
    if (!ownsCall) continue;

    const operand = Number(String(operandText(match)).replace(',', '.'));
    const calculated = inverseTrigDegrees(functionName(match), operand);
    if (!Number.isFinite(calculated) || Math.abs(calculated - expected) > tolerance) continue;

    const suffix = assertionText.slice(match.index + match[0].length, match.index + match[0].length + 120);
    const candidate = /^\s*(?:[.,…]\s*)*(?:(?:(?:that|it)(?:['’]s|\s+is)?\s*)?(?:=|≈|~|(?:about|around|approximately|roughly|environ)\b)|(?:but\s+)?or\s+(?:is\s+it\s+)?(?:maybe\s+)?)\s*(-?\d+(?:[.,]\d+)?)\s*°?(?=\s*(?:[?？.!;,]|$))/iu.exec(suffix);
    if (!candidate) {
      const prior = assertionText.slice(Math.max(0, match.index - 240), match.index);
      const operandWitnesses = [...prior.matchAll(/-?\d+(?:[.,]\d+)?/gu)].filter(valueMatch => {
        const value = Number(valueMatch[0].replace(',', '.'));
        if (!Number.isFinite(value) || Math.abs(value - operand) > 0.0005) return false;
        const absoluteIndex = Math.max(0, match.index - 240) + valueMatch.index;
        if (numericValueNegatedNear(assertionText, absoluteIndex)) return false;
        const lead = prior.slice(Math.max(0, valueMatch.index - 36), valueMatch.index);
        return /(?:=|≈|~|\b(?:is|equals?|gives?|gives?\s+like|est|vaut|donne)\s+(?:about|around|approximately|roughly|like|environ)?\s*)$/iu.test(lead);
      });
      if (operandWitnesses.length) return true;
      continue;
    }
    const claimed = Number(candidate[1].replace(',', '.'));
    if (Number.isFinite(claimed)
      && Math.abs(claimed - expected) <= tolerance
      && Math.abs(claimed - calculated) <= tolerance) return true;
  }
  return false;
}

function supportedTrigSubstitution(side, nextSide) {
  const nextExpression = numericExpressionValue(nextSide);
  if (!nextExpression) return false;
  const normalized = String(side || '').replace(/,(?=\d)/g, '.');
  let calls = 0;
  const substituted = normalized.replace(
    /\b(sin|cos|tan)\s*\(\s*(-?\d+(?:\.\d+)?)\s*°?\s*\)/giu,
    (_whole, fn, rawAngle) => {
      calls += 1;
      const radians = Number(rawAngle) * Math.PI / 180;
      return String(fn.toLowerCase() === 'sin' ? Math.sin(radians)
        : fn.toLowerCase() === 'cos' ? Math.cos(radians) : Math.tan(radians));
    },
  );
  if (!calls) return false;
  // Only bounded numerical trig substitution is supported here. An unknown
  // symbol stays UNKNOWN instead of being discarded from an otherwise valid
  // terminal value.
  if (/\p{L}/u.test(substituted)) return false;
  return expressionEquivalentEvidence(nextExpression, {
    type: 'expression_equivalence', expected: substituted, tolerance: 0.005,
  });
}

function fullNumericChainSupported(clause) {
  const sides = String(clause || '').replace(/[.!]\s*$/, '').split(/[=≈]/).map(side => side.trim());
  if (sides.length < 3) return true;
  // The first side owns the named result. Every later unsupported side must be
  // a checkable numeric trig substitution into the immediately following row.
  for (let index = 1; index < sides.length; index += 1) {
    if (numericExpressionValue(sides[index])) continue;
    if (!supportedTrigSubstitution(sides[index], sides[index + 1])) return false;
  }
  return true;
}

/** Keep a line-leading calculation continuation attached to the immediately
 * preceding, explicitly named result. Blank rows, prose, questions and
 * unrelated assertions remain hard boundaries. */
function beginsDeclaredContinuation(row, continuationAliases) {
  const trimmed = String(row || '').trim();
  return continuationAliases.some(alias => new RegExp(
    `^(?:${String(alias).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')})\\s*(?:=|≈|~|:)`,
    'iu',
  ).test(trimmed));
}

function declaredQuantityHeading(row, aliases) {
  const trimmed = String(row || '').trim();
  return /:\s*$/u.test(trimmed)
    && !/[=≈~?？]/u.test(trimmed)
    && aliases.some(alias => keywordMatch(trimmed, alias));
}

export function assertionClausesWithNumericContinuations(text, aliases = [], options = {}) {
  if (!aliases.length || !/[\r\n]/u.test(String(text || ''))) return assertionClauses(text, options);
  const { continuationAliases = [], ...clauseOptions } = options;
  const groups = [];
  let heading = null;
  for (const row of String(text || '').replace(/\*\*/g, '').split(/\r?\n/u)) {
    if (!row.trim()) {
      groups.push(null);
      heading = null;
      continue;
    }
    if (declaredQuantityHeading(row, aliases)) {
      heading = row.trim();
      groups.push(row);
      continue;
    }
    if (heading && beginsDeclaredContinuation(row, continuationAliases)) {
      // The symbolic alias is owned only by this adjacent, explicitly named
      // quantity heading. Keep each row separate so a worked calculation is
      // not flattened into a false multi-equality chain.
      groups.push(`${heading} ${row.trim()}`);
      continue;
    }
    heading = null;
    const prior = groups.at(-1);
    const ownedPrior = prior && /[=≈~]/u.test(prior)
      && !/[?？]/u.test(prior)
      && aliases.some(alias => keywordMatch(prior, alias));
    if (ownedPrior && numericContinuationRow(row)) {
      groups[groups.length - 1] = `${prior} ${row.trim()}`;
    } else {
      groups.push(row);
    }
  }
  return groups.flatMap(group => group === null ? [] : assertionClauses(group, clauseOptions));
}

/** Shared assertion detection for disclosure, provenance, and result evidence. */
export function statesExpectedNumericResult(text, node, locale = 'en') {
  const expected = Number(node?.numeric_validation?.expected);
  if (!Number.isFinite(expected)) return false;
  if (!sourceAngleOwnershipMatches(text, node, locale)) return false;
  const assertionText = normalizeNumberWords(quantityAssertionText(stripSourceAngleMetadata(text)), locale);
  const aliases = pickArray(node.numeric_validation.required_keywords, locale).value || [];
  const continuationAliases = node.numeric_validation.continuation_aliases || [];
  const tolerance = node.numeric_validation.tolerance || 0;
  return assertionClausesWithNumericContinuations(assertionText, aliases, { continuationAliases }).some(part => {
    if (aliases.length && quantityClaimsEvidence(part, {
      type: 'quantity_claims', claims: [{ aliases, expected, tolerance }],
    })) {
      const owned = aliases.flatMap(alias => [...part.matchAll(new RegExp(
        `(?<![\\p{L}\\p{N}_])${String(alias).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}\\p{N}_])`, 'giu',
      ))]);
      if (owned.some(match => !numericValueNegatedNear(part, match.index))) return true;
    }
    const expressionAliases = explicitExpressionOwnerAliases(node, locale);
    const expressionResult = explicitExpressionResultMatch(part, expected, tolerance)
      && expressionAliases.length > 0
      && expressionAliases.some(alias => mathematicalOwnerMatches(part, alias))
      && !numericValueNegatedNear(part, 0);
    if (expressionResult) return true;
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

/** Strict expression-equivalence path for an explicit calculated equality.
 * Keep it separate from legacy quantity parsing so this path never widens
 * unit/prose acceptance or promotes a scalar operand to a result. */
export function explicitNumericExpressionIsResult(text, node, locale = 'en') {
  const expected = Number(node?.numeric_validation?.expected);
  if (!Number.isFinite(expected)) return false;
  if (!sourceAngleOwnershipMatches(text, node, locale)) return false;
  const assertionText = normalizeNumberWords(quantityAssertionText(stripSourceAngleMetadata(text)), locale);
  const aliases = explicitExpressionOwnerAliases(node, locale);
  if (!aliases.length) return false;
  const continuationAliases = node.numeric_validation.continuation_aliases || [];
  const tolerance = Number(node.numeric_validation.tolerance || 0);
  return assertionClausesWithNumericContinuations(assertionText, aliases, { continuationAliases }).some(part => (
    explicitExpressionResultMatch(part, expected, tolerance)
      && aliases.some(alias => mathematicalOwnerMatches(part, alias))
      && !numericValueNegatedNear(part, 0)
  ));
}

/** Keep concise scalar answers, but do not promote an operand or a false numeric
 * equality to a completed result. Disclosure detection above remains broader:
 * even a false calculation can disclose an answer and must still be guarded. */
export function numericValueIsResult(text, node, locale = 'en', { requireFullChain = false } = {}) {
  const validation = node?.numeric_validation;
  if (!validation) return false;
  if (!sourceAngleOwnershipMatches(text, node, locale)) return false;
  const assertionText = normalizeNumberWords(quantityAssertionText(stripSourceAngleMetadata(text)), locale);
  if (inverseTrigResultEvidence(assertionText, node, locale)) return true;
  const aliases = pickArray(validation.required_keywords, locale).value || [];
  const continuationAliases = validation.continuation_aliases || [];
  const originalClauses = new Set(assertionClauses(assertionText));
  return assertionClausesWithNumericContinuations(assertionText, aliases, { continuationAliases }).some(clause => {
    if (!numericValueMatch(clause, validation.expected, validation.tolerance)
      && !explicitNumericExpressionIsResult(clause, node, locale)) return false;
    const hasRelationOrOperation = /[=≈]|(?:\d|\))\s*[+*/×÷−-]\s*(?:\d|\()/u.test(clause);
    if (!hasRelationOrOperation) {
      return [...clause.matchAll(/-?\d+(?:[.,]\d+)?/gu)].some(match => (
        numericValueMatch(match[0], validation.expected, validation.tolerance)
        && !numericValueNegatedNear(clause, match.index)
      ));
    }
    if (!statesExpectedNumericResult(clause, node, locale)) return false;
    if ((requireFullChain || !originalClauses.has(clause)) && !fullNumericChainSupported(clause)) return false;
    const numericSides = clause.replace(/[.!]\s*$/, '').split(/[=≈]/)
      .map(numericExpressionValue)
      .filter(Boolean);
    const expected = Number(validation.expected);
    const tolerance = Math.max(1e-10, Number(validation.tolerance || 0) / Math.max(1, Math.abs(expected)));
    return numericSides.every(side => expressionEquivalentEvidence(side, {
      type: 'expression_equivalence', expected: String(expected), tolerance,
    }));
  });
}

function conditionalResultConclusion(text) {
  // A route framed as "if I use this method, I get ..." is not mastery evidence,
  // but its explicit result still needs to be screened for a dangerous error.
  // Keep only the result-bearing suffix and use it exclusively in diagnostic
  // mismatch screening below; evidence/completion callers remain strict.
  const conditional = /\b(?:if|unless|suppose|supposing|assuming|hypothetically|si|supposons|supposer|hypothèse)\b|\b(?:en supposant|à condition que|a condition que|à moins que|a moins que)\b/iu;
  const assertedResult = /\b(?:i|we)\s+(?:(?:would|will)\s+)?(?:get|got|obtain(?:ed)?|calculate(?:d)?|find|found|work(?:ed)?\s+out\s+to|come\s+out\s+to)\b|\b(?:je|nous|on)\s+(?:obtiens?|obtenons|trouve|trouvons|calcule|calculons|donne|donnons)\b/iu;
  return quantityAssertionText(text, { includeConditional: true }).split(/(?<=[.!?])\s+|\n/u).flatMap(sentence => {
    if (!conditional.test(sentence)) return [];
    const premise = conditional.exec(sentence);
    const result = assertedResult.exec(sentence);
    return premise && result && result.index > premise.index ? [sentence.slice(result.index)] : [];
  }).join('\n');
}

/** Split independent quantity statements joined by prose conjunctions without
 * splitting ordinary conjunctions inside a mathematical explanation. */
function splitConjoinedNamedResults(clause) {
  return String(clause || '').split(/(?:,\s*|\s+\b(?:and|et|then|so|therefore|puis|donc|ensuite|alors)\b\s+)(?=(?:the\s+|la\s+|le\s+|les\s+)?[\p{L}][\p{L}\p{N}_]*(?:\s+[\p{L}\p{N}_]+){0,5}\s*(?:=|≈|~|:|(?:is|are|equals?|est|vaut)\b)\s*(?:[-+−]?[\p{L}\d(√½]))/giu)
    .map(part => part.trim())
    .filter(Boolean);
}

/** Classify an explicitly owned numeric result without inventing another
 * numeric contract. The concept's existing expected value, tolerance and
 * quantity aliases remain authoritative. Optional continuation_aliases are
 * considered only on rows adjacent to an explicit quantity heading. The
 * diagnosticConditionalConclusion option is for contradiction routing only;
 * it must never be used to establish learner evidence or completion. */
export function numericResultAssertionStatus(text, node, locale = 'en', { diagnosticConditionalConclusion = false } = {}) {
  const validation = node?.numeric_validation;
  const expected = Number(validation?.expected);
  if (!Number.isFinite(expected)) return 'missing';
  if (!sourceAngleOwnershipMatches(text, node, locale)) return 'contradicted';
  const aliases = pickArray(validation.required_keywords, locale).value || [];
  const continuationAliases = Array.isArray(validation.continuation_aliases)
    ? validation.continuation_aliases : [];
  const normalizedText = normalizeLearnerMathNotation(stripSourceAngleMetadata(text));
  const strictText = quantityAssertionText(normalizedText);
  const diagnosticText = diagnosticConditionalConclusion
    ? conditionalResultConclusion(normalizedText) : '';
  const assertionText = normalizeNumberWords(diagnosticText ? `${strictText}\n${diagnosticText}` : strictText, locale);
  // A named quantity contract can identify a concrete wrong scalar even when
  // the looser prose/result scanner cannot parse the surrounding chain. This
  // contradiction must outrank another correct endpoint elsewhere in the
  // same turn; otherwise an earlier formula or copied endpoint launders the
  // learner's explicit wrong claim into mastery.
  const declaredQuantityClaims = (node?.evidence_validations || [])
    .filter(spec => spec?.type === 'quantity_claims')
    .flatMap(spec => spec.claims || []);
  if (declaredQuantityClaims.some(quantityClaim => {
    const assessed = assessQuantityClaim(assertionText, quantityClaim);
    return assessed.found && !assessed.valid;
  })) return 'contradicted';
  const clauses = assertionClausesWithNumericContinuations(assertionText, aliases, {
    continuationAliases,
    preserveConjunctionSubjects: true,
  }).flatMap(splitConjoinedNamedResults);
  const claim = { aliases, expected, tolerance: validation.tolerance || 0 };
  let contradicted = false;
  let hasSupportedClaim = false;
  let hasUnsupportedClaim = false;
  const ownedSymbolicTerminal = (clause, ownedAliases) => {
    for (const alias of ownedAliases) {
      if (!/^(?:[A-Z]{1,3}|[a-z])$/u.test(alias)) continue;
      const label = String(alias).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const symbolic = new RegExp(`(?<![\\p{L}\\p{N}_])${label}(?![\\p{L}\\p{N}_])\\s*[=≈~]\\s*`, 'gu');
      for (const match of clause.matchAll(symbolic)) {
        const prefix = clause.slice(0, match.index);
        if (/[=+\-−*/^()×·÷\d]\s*$/u.test(prefix) || /\b(?:and|et)\s*$/iu.test(prefix)) continue;
        const side = clause.slice(match.index + match[0].length).replace(/[.!]\s*$/u, '');
        const terminal = side.split(/[=≈~]/u).at(-1)?.trim();
        if (numericTerminalScalar(terminal)) return terminal;
      }
    }
    return null;
  };
  const ownsScalarAssertion = (clause, ownedAliases) => ownedAliases.some(alias => {
    const label = String(alias).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    // A named scalar can put the quantity after its value ("4 hours left").
    // The quantity assessor already checked ownership; do not demote this
    // explicit wrong scalar to an unsupported derivation solely by word order.
    const reverse = new RegExp(`([-+]?\\d+(?:[.,]\\d+)?)\\s+${label}[.!]?\\s*$`, 'iu').exec(clause);
    if (reverse && !/[=+*/^()\d-]\s*$/u.test(clause.slice(0, reverse.index))) {
      return !numericValueMatch(reverse[1], expected, validation.tolerance || 0);
    }
    // A source-declared mathematical symbol can head an independent equation
    // after prose. Do not mistake an operand or a joined subject for that
    // equation's owner. Verbal quantity names retain the stricter boundary.
    if (/^(?:[A-Z]{1,3}|[a-z])$/u.test(alias)) {
      const symbolic = new RegExp(`(?<![\\p{L}\\p{N}_])${label}(?![\\p{L}\\p{N}_])\\s*[=≈~]\\s*`, 'u');
      for (const match of clause.matchAll(new RegExp(symbolic.source, 'gu'))) {
        const prefix = clause.slice(0, match.index);
        if (/[=+\-−*/^()\d]\s*$/u.test(prefix) || /\b(?:and|et)\s*$/iu.test(prefix)) continue;
        const side = clause.slice(match.index + match[0].length).replace(/[.!]\s*$/u, '');
        // A named result may follow an expression containing an unknown
        // intermediate (for example, `h = BD sin 45° ≈ 80.3`). We cannot
        // validate that derivation, but we can still compare its explicit
        // terminal scalar with the cartridge-owned target. Do not let an
        // unsupported operand hide a plainly wrong claimed result.
        const terminal = side.split(/[=≈~]/u).at(-1)?.trim();
        if (numericTerminalScalar(terminal)) {
          return !numericValueMatch(terminal, expected, validation.tolerance || 0);
        }
      }
    }
    const match = new RegExp(
      `^\\s*(?:(?:so|thus|therefore|donc|alors)\\s+)?(?:the\\s+)?${label}(?![\\p{L}\\p{N}_])\\s*(?:(?:=|≈|~|:)|(?:is|est|vaut|donne)\\b)\\s*(?:(?:about|around|approximately|environ)\\s+)?`,
      'iu',
    ).exec(clause);
    if (!match) return false;
    // A terminal scalar may carry a syntactic unit, but not an unfinished
    // operand such as `86 sin 55`. That latter form is evidence only when the
    // full chain is independently checkable below.
    const side = clause.slice(match.index + match[0].length)
      .replace(/[.!]\s*$/u, '').split(/[=≈~]/u)[0];
    return numericTerminalScalar(side);
  });
  const ownsFalseCheckableChain = (clause, ownedAliases) => ownedAliases.some(alias => {
    const label = new RegExp(
      `(?<![\\p{L}\\p{N}_])${String(alias).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}\\p{N}_])`,
      'iu',
    );
    const occurrence = label.exec(clause);
    if (!occurrence) return false;
    const tail = clause.slice(occurrence.index + occurrence[0].length);
    const relation = /^\s*(?:=|≈|~|:|(?:is|est|vaut|donne)\b)\s*/iu.exec(tail);
    if (!relation) return false;
    const chain = tail.slice(relation[0].length).replace(/[.!]\s*$/u, '')
      .split(/[=≈~]/u).map(part => part.trim());
    if (chain.length < 2 || chain.some(part => !numericExpressionValue(part))) return false;
    const numericChain = chain.map(numericExpressionValue);
    const arithmeticValid = numericChain.slice(0, -1).every((part, index) => expressionEquivalentEvidence(part, {
      type: 'expression_equivalence', expected: numericChain[index + 1], tolerance: 0.005,
    }));
    const terminalMatchesOwner = expressionEquivalentEvidence(numericChain.at(-1), {
      type: 'expression_equivalence', expected: String(expected),
      tolerance: Math.max(1e-10, Number(validation.tolerance || 0) / Math.max(1, Math.abs(expected))),
    });
    return !arithmeticValid || !terminalMatchesOwner;
  });
  for (const clause of clauses) {
    // An adopted result may put its number before the named quantity. This is
    // still a quantity assertion, not merely a number occurring nearby:
    // "the calculation of 149400 hours represents the total time". Keep the
    // relation and the cartridge-owned name together, and never credit a
    // quotation, question, or negated statement as an assertion.
    const reversedResult = aliases.flatMap(alias => {
      const label = String(alias).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const pattern = new RegExp(
        `\\b(?:the|this|that|le|la|ce|cette)?\\s*(?:calculation|result|value|answer|calcul|r[eé]sultat|valeur)\\s+(?:of|de|d['’])\\s+([+-]?(?:\\d{1,3}(?:[ ,]\\d{3})+|\\d+)(?:[.,]\\d+)?)\\s*(?:[a-zA-Z]+)?\\s+(?:represents?|means?|equals?|is|gives?|repr[eé]sente|est|donne)\\s+(?:the|la|le|les)?\\s*${label}(?![\\p{L}\\p{N}_])`,
        'iu',
      );
      const match = pattern.exec(clause);
      if (!match || numericValueNegatedNear(clause, match.index)) return [];
      return extractNumericValues(match[1]);
    });
    if (reversedResult.length) {
      if (reversedResult.some(value => !numericValueMatch(String(value), expected, validation.tolerance || 0))) contradicted = true;
      else hasSupportedClaim = true;
      continue;
    }
    // Learners sometimes embed a proposed result inside a question instead of
    // writing `quantity = value` ("I'm getting 1500 hours for how many more
    // hours are needed?"). Bind that number only when the same clause
    // explicitly attaches it to a cartridge-declared quantity alias; a nearby
    // total/elapsed number is not enough. This keeps stale proof from surviving
    // an explicit, later wrong candidate while leaving a genuine question
    // without a proposed value as merely unresolved.
    const proposedQuantityMismatch = aliases.some(alias => {
      const label = String(alias).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const proposed = new RegExp(
        `([-+]?\\d+(?:[.,]\\d+)?)\\s+(?:hours?|hrs?|heures?|minutes?|mins?|jours?|days?|years?|ann[eé]es?|lit(?:er|re)s?|l|cm|m|kg|degrees?|degr[eé]s?)\\s+(?:for|as|to answer|pour|comme)\\s+(?:(?:how many|what|which|combien|quel(?:le)?)\\s+)?(?:the\\s+)?${label}(?![\\p{L}\\p{N}_])`,
        'iu',
      ).exec(clause);
      if (!proposed || numericValueNegatedNear(clause, proposed.index)) return false;
      return !numericValueMatch(proposed[1], expected, validation.tolerance || 0);
    });
    if (proposedQuantityMismatch) {
      contradicted = true;
      continue;
    }
    const assessments = [{ assessment: assessQuantityClaim(clause, claim), ownedAliases: aliases }];
    const headingOwnsContinuation = aliases.some(alias => keywordMatch(clause, alias))
      && continuationAliases.some(alias => keywordMatch(clause, alias));
    if (headingOwnsContinuation) {
      assessments.push({
        assessment: assessQuantityClaim(clause, { ...claim, aliases: continuationAliases }),
        ownedAliases: continuationAliases,
      });
    }
    for (const { assessment, ownedAliases } of assessments) {
      if (!assessment.found) {
        // Natural-language wrapping can make the quantity parser reject the
        // whole equation (`The height is ... h = BD sin 45° ≈ 80.3`). Keep the
        // explicit source-symbol result visible without crediting its method.
        const terminal = ownedSymbolicTerminal(clause, ownedAliases);
        if (terminal !== null) {
          if (numericValueMatch(terminal, expected, validation.tolerance || 0)) hasSupportedClaim = true;
          else contradicted = true;
        }
        continue;
      }
      if (assessment.valid) {
        hasSupportedClaim = true;
        continue;
      }
      // A route requirement owns the resulting quantity, not every displayed
      // derivation syntax. Only an explicit scalar result can supersede an
      // older result as a contradiction; unsupported expressions stay
      // unverified and are left to the existing math guards.
      if (!assessment.valid) {
        if (ownsScalarAssertion(clause, ownedAliases)
          || ownsFalseCheckableChain(clause, ownedAliases)) {
          contradicted = true;
        }
        else hasUnsupportedClaim = true;
      }
    }
  }
  if (contradicted) return 'contradicted';
  // A near-tolerance terminal value cannot validate a derivation that also
  // contains an explicitly false, numeric-only equality. The step's final
  // quantity is credited only after its displayed arithmetic is coherent.
  const falseArithmeticValues = clauses.flatMap(clause => {
    // A terminal approximation is only as precise as its displayed place, and
    // may depend on rounded intermediate quantities. Keep the arithmetic check
    // strict for exact claims; for an explicitly approximate owned result, use
    // the smaller of its authored answer tolerance and the displayed unit.
    // This prevents harmless accumulated rounding (e.g. 1659.855 ≈ 1659.8)
    // from becoming a false misconception while still rejecting material math
    // errors and values outside the cartridge's declared range.
    // A rounded intermediate reused later is not a false premise merely
    // because its last decimal differs by ordinary rounding (for example,
    // height 20.718... ≈ 20.7 feeding an area calculation).
    const approximated = [...clause.matchAll(/(?:≈|~)\s*(-?\d+(?:[.,]\d+)?)/gu)].at(-1);
    const displayDecimals = approximated?.[1].match(/[.,](\d+)$/u)?.[1].length ?? 0;
    const authoredTolerance = Number(validation.tolerance || 0);
    // Upstream operands may themselves be rounded. Allow one small last-place
    // carry beyond ordinary half-unit rounding, never beyond authored range.
    const displayTolerance = approximated ? 0.6 * 10 ** -displayDecimals : 0.01;
    const arithmeticTolerance = approximated
      ? Math.max(0.01, authoredTolerance > 0
        ? Math.min(authoredTolerance, displayTolerance) : displayTolerance)
      : 0.01;
    return falseNumericEqualityValues(clause, arithmeticTolerance, locale);
  });
  const arithmeticErrorFeedsOwnedResult = clauses.some(clause => {
    if (!aliases.some(alias => keywordMatch(clause, alias))
      || !statesExpectedNumericResult(clause, node, locale)
      || !numericValueIsResult(clause, node, locale)) return false;
    const claimedNumbers = (clause.match(/-?\d+(?:[.,]\d+)?/gu) || [])
      .map(value => Number(value.replace(',', '.')))
      .filter(Number.isFinite);
    // A clause can contain two distinct claims: a symbolic setup and a
    // separately named result (e.g. a BD quadratic, then BD ≈ 29.3).
    // A numeric scanner may flag the constant-to-zero tail of the symbolic
    // equation. Attribute an arithmetic error to this result only when the
    // false equality includes a value in the result's authored range.
    const authoredOperands = (node.evidence_validations || [])
      .filter(spec => spec.type === 'arithmetic_relation' && Array.isArray(spec.operands))
      .flatMap(spec => spec.operands.map(Number).filter(Number.isFinite));
    const ownedExpressionNumbers = aliases.flatMap(alias => {
      const label = String(alias).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const relation = new RegExp(`(?<![\\p{L}\\p{N}_])${label}(?![\\p{L}\\p{N}_])\\s*(?:=|≈|~|:|is|est)\\s*([^,;\\n]+)`, 'giu');
      return [...clause.matchAll(relation)].flatMap(match =>
        (match[1].match(/-?\d+(?:[.,]\d+)?/gu) || []).map(value => Number(value.replace(',', '.'))));
    }).filter(Number.isFinite);
    return falseArithmeticValues.some(value => {
      const reusedAsOperand = ownedExpressionNumbers.slice(0, -1)
        .some(number => Math.abs(number - value) < 1e-8);
      return (numericValueMatch(String(value), expected, validation.tolerance || 0)
          || authoredOperands.some(operand => Math.abs(operand - value) < 1e-8)
          || reusedAsOperand)
        && claimedNumbers.some(number => Math.abs(number - value) < 1e-8);
    });
  });
  if (arithmeticErrorFeedsOwnedResult) return 'contradicted';
  // A source-declared complete calculation binds its result without requiring
  // an authored noun phrase. Reuse the same witness as concept advancement;
  // explicit conflicting owned results above still take precedence.
  if ((node.evidence_validations || []).some(spec => spec.type === 'arithmetic_relation'
    && arithmeticRelationEvidence(assertionText, spec))) return 'verified';
  const completeOwnedResult = statesExpectedNumericResult(assertionText, node, locale)
    && numericValueIsResult(assertionText, node, locale);
  // A complete, independently checkable result may coexist with later prose
  // that restates the relationship without a fresh number. Unsupported
  // fragments stay uncredited, but must not erase the verified result.
  if (hasUnsupportedClaim && !hasSupportedClaim && !completeOwnedResult) return 'missing';
  if (completeOwnedResult || hasSupportedClaim) return 'verified';
  // `assessQuantityClaim` can find an owned label inside an unfinished or
  // unsupported derivation. Presence alone is not a learner-error verdict:
  // only the explicit scalar and fully checkable-chain branches above may
  // classify a claim as contradictory.
  return 'missing';
}
