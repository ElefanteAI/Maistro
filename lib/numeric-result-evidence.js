import { pickArray } from './i18n.js';
import { numericValueMatch, keywordMatch } from './matching.js';
import { expressionEquivalentEvidence } from './algebraic-equivalence.js';
import { assessQuantityClaim, quantityAssertionText, quantityClaimsEvidence } from './quantity-claim-evidence.js';
import { normalizeNumberWords } from './number-words.js';
import { cleanLlmResponse } from './llm-response-cleaner.js';

/** Normalize a bounded set of presentation-only LaTeX forms before learner
 * evidence parsing. Keep unsupported commands intact so this never invents a
 * different equation from malformed input. */
export function normalizeLearnerMathNotation(text) {
  let normalized = cleanLlmResponse(text)
    .replace(/\\(?:left|right)\b/giu, '')
    .replace(/\\(?:cdot|times)\b/giu, '*')
    .replace(/\\div\b/giu, '/')
    .replace(/\\(?:approx|simeq)\b/giu, '≈')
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
  return normalized;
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
    || /\b(?:not|no|isn'?t|doesn'?t|didn'?t|never|wrong|incorrect|mistake|error|false|too\s+(?:large|small|high|low))\b/.test(before)
    || /\b(?:not|wrong|incorrect|mistake|error|false|too\s+(?:large|small|high|low))\b/.test(after)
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
  return numericExpressionSide(side) ? String(side || '').trim() : numericQuantityScalar(side);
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
  const assertionText = normalizeNumberWords(quantityAssertionText(text), locale);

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
  const assertionText = normalizeNumberWords(quantityAssertionText(text), locale);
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
export function numericValueIsResult(text, node, locale = 'en', { requireFullChain = false } = {}) {
  const validation = node?.numeric_validation;
  if (!validation) return false;
  const assertionText = normalizeNumberWords(quantityAssertionText(text), locale);
  if (inverseTrigResultEvidence(assertionText, node, locale)) return true;
  const aliases = pickArray(validation.required_keywords, locale).value || [];
  const continuationAliases = validation.continuation_aliases || [];
  const originalClauses = new Set(assertionClauses(assertionText));
  return assertionClausesWithNumericContinuations(assertionText, aliases, { continuationAliases }).some(clause => {
    if (!numericValueMatch(clause, validation.expected, validation.tolerance)) return false;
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

/** Classify an explicitly owned numeric result without inventing another
 * numeric contract. The concept's existing expected value, tolerance and
 * quantity aliases remain authoritative. Optional continuation_aliases are
 * considered only on rows adjacent to an explicit quantity heading. */
export function numericResultAssertionStatus(text, node, locale = 'en') {
  const validation = node?.numeric_validation;
  const expected = Number(validation?.expected);
  if (!Number.isFinite(expected)) return 'missing';
  const aliases = pickArray(validation.required_keywords, locale).value || [];
  const continuationAliases = Array.isArray(validation.continuation_aliases)
    ? validation.continuation_aliases : [];
  const assertionText = normalizeNumberWords(quantityAssertionText(text), locale);
  const clauses = assertionClausesWithNumericContinuations(assertionText, aliases, {
    continuationAliases,
    preserveConjunctionSubjects: true,
  });
  const claim = { aliases, expected, tolerance: validation.tolerance || 0 };
  let contradicted = false;
  let hasSupportedClaim = false;
  let hasUnsupportedClaim = false;
  const ownsScalarAssertion = (clause, ownedAliases) => ownedAliases.some(alias => {
    const label = String(alias).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    // A source-declared mathematical symbol can head an independent equation
    // after prose. Do not mistake an operand or a joined subject for that
    // equation's owner. Verbal quantity names retain the stricter boundary.
    if (/^(?:[A-Z]{1,3}|[a-z])$/u.test(alias)) {
      const symbolic = new RegExp(`(?<![\\p{L}\\p{N}_])${label}(?![\\p{L}\\p{N}_])\\s*[=≈~]\\s*`, 'u');
      for (const match of clause.matchAll(new RegExp(symbolic.source, 'gu'))) {
        const prefix = clause.slice(0, match.index);
        if (/[=+\-−*/^()\d]\s*$/u.test(prefix) || /\b(?:and|et)\s*$/iu.test(prefix)) continue;
        const side = clause.slice(match.index + match[0].length).replace(/[.!]\s*$/u, '');
        if (numericTerminalScalar(side)) return true;
      }
    }
    const match = new RegExp(
      `^\\s*(?:the\\s+)?${label}(?![\\p{L}\\p{N}_])\\s*(?:(?:=|≈|~|:)|(?:is|est|vaut|donne)\\b)\\s*(?:(?:about|around|approximately|environ)\\s+)?`,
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
    const arithmeticValid = chain.slice(0, -1).every((part, index) => expressionEquivalentEvidence(part, {
      type: 'expression_equivalence', expected: chain[index + 1], tolerance: 0.005,
    }));
    const terminalMatchesOwner = expressionEquivalentEvidence(chain.at(-1), {
      type: 'expression_equivalence', expected: String(expected),
      tolerance: Math.max(1e-10, Number(validation.tolerance || 0) / Math.max(1, Math.abs(expected))),
    });
    return !arithmeticValid || !terminalMatchesOwner;
  });
  for (const clause of clauses) {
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
      if (!assessment.found) continue;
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
          || ownsFalseCheckableChain(clause, ownedAliases)) contradicted = true;
        else hasUnsupportedClaim = true;
      }
    }
  }
  if (contradicted) return 'contradicted';
  if (hasUnsupportedClaim && !hasSupportedClaim) return 'missing';
  if (statesExpectedNumericResult(assertionText, node, locale)
    && numericValueIsResult(assertionText, node, locale)) return 'verified';
  // `assessQuantityClaim` can find an owned label inside an unfinished or
  // unsupported derivation. Presence alone is not a learner-error verdict:
  // only the explicit scalar and fully checkable-chain branches above may
  // classify a claim as contradictory.
  return 'missing';
}
