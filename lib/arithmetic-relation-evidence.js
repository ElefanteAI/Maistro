import { keywordMatch } from './matching.js';
import { quantityAssertionText } from './quantity-claim-evidence.js';
import { expressionEquivalentEvidence } from './algebraic-equivalence.js';

const NUMBER = String.raw`[-+]?\d+(?:[.,]\d+)?`;
const OPERATOR = String.raw`[+\-*/]`;
const UNIT = String.raw`(?:lit(?:er|re)s?|l|hours?|hrs?|h|minutes?|mins?|min|seconds?|secs?|s|cm|mm|km|m)(?:\s*\/\s*(?:hours?|hrs?|h|minutes?|mins?|min|seconds?|secs?|s))?`;

export function arithmeticUnit(value) {
  return String(value ?? '').toLowerCase().replace(/\s+/g, '')
    .replace(/lit(?:er|re)s?/g, 'l').replace(/hours?|hrs?/g, 'h')
    .replace(/minutes?|mins?/g, 'min').replace(/seconds?|secs?/g, 's');
}

export function arithmeticValue(operator, left, right) {
  return ({ '+': () => left + right, '-': () => left - right,
    '*': () => left * right, '/': () => left / right })[operatorSymbol(operator)]?.();
}

function normalizeArithmeticWords(value) {
  return String(value ?? '')
    .toLowerCase()
    .replace(/(?<!\d)(\d{1,3}(?:[ ,\u00a0\u202f\u2009]\d{3})+)(?!\d)/g, value => value.replace(/[ ,\u00a0\u202f\u2009]/g, ''))
    // A common spoken/written bridge after a calculation ("..., which is
    // 14") is part of the equality, not a new variable or a different claim.
    // Normalize the bridge before parsing; otherwise a correct calculation
    // embedded in ordinary prose can be mistaken for a conflicting scalar.
    .replace(/,?\s+(?:which|that|qui)\s+(?:is|equals?|gives?|makes?|est|égale?|donne)\b/giu, ' = ')
    .replace(/[−–—]/g, '-')
    .replace(/[×·]/g, '*')
    .replace(/÷/g, '/')
    .replace(/\b(?:divided\s+by|divis(?:é|e)e?\s+par)\b/g, '/')
    .replace(/\b(?:multiplied\s+by|times|fois)\b/g, '*')
    .replace(/\b(?:plus|added\s+to)\b/g, '+')
    .replace(/\b(?:minus|moins)\b/g, '-')
    .replace(/\b(?:equals?|is|gives?|makes?|est|vaut|donne)\b/g, '=');
}

function toNumber(value) {
  return Number(String(value).replace(',', '.'));
}

function closeEnough(actual, expected, tolerance = 0) {
  return Number.isFinite(actual)
    && Number.isFinite(Number(expected))
    && Math.abs(actual - Number(expected)) <= Number(tolerance || 0);
}

function relationCandidates(message) {
  const text = normalizeArithmeticWords(quantityAssertionText(message));
  const quantity = `(${NUMBER})(?:\\s*(${UNIT})(?![\\p{L}]))?`;
  const calculatedOperand = `(${NUMBER}(?:\\s*[+*/\\-]\\s*${NUMBER})*)(?:\\s*(${UNIT})(?![\\p{L}]))?`;
  const forward = new RegExp(`${quantity}\\s*(${OPERATOR})\\s*${calculatedOperand}\\s*(?:=|≈|~)\\s*${quantity}`, 'gu');
  const reverse = new RegExp(`${quantity}\\s*(?:=|≈|~)\\s*${quantity}\\s*(${OPERATOR})\\s*${quantity}`, 'gu');
  const candidates = [];
  for (const clause of text.split(/[;\n]|(?<=[!?])\s*|(?<=\.)\s+/u)) {
    // A request to explain an equality does not assert it. A tentative worked
    // candidate ("I got ... right?") remains eligible for mathematical checking.
    if (/\b(?:not|never|pas|jamais)\b|n['’]est/iu.test(clause)
      || /^\s*(?:why|how|explain|what|pourquoi|comment|explique)\b/iu.test(clause)) continue;
    for (const [pattern, reversed] of [[forward, false], [reverse, true]]) {
      for (const match of clause.matchAll(pattern)) {
        const before = clause.slice(0, match.index);
        const after = clause.slice(match.index + match[0].length);
        // Match the whole operation, never a correct fragment of a different
        // expression or a contradictory chain. Unsupported extensions stay visible.
        // A naming chain ("Range = maximum - minimum = 20 - 10 = 10") binds the
        // candidate to its named owner through symbolic links; only letters and
        // operators may appear between the links, so a numeric chain fragment
        // ("... = 1000 = 20 - 10 = 10") is still rejected.
        const namedResultPrefix = /(?:^|[.;,])\s*[\p{L}_][\p{L}_\s]*[=≈](?:[\p{L}_\s+\-*/()]*[=≈])*\s*$/u.test(before);
        if ((!namedResultPrefix && /[\d.=≈+*/^()\-]\s*$/u.test(before))
          || /^[\p{L}\d]/u.test(after)
          || /^\s*[=≈+*/^()\-\d]/u.test(after)) continue;
        candidates.push(reversed
          ? { left: toNumber(match[3]), leftUnit: match[4], operator: match[5], right: toNumber(match[6]), rightUnit: match[7], result: toNumber(match[1]), resultUnit: match[2] }
          : { left: toNumber(match[1]), leftUnit: match[2], operator: match[3], right: match[4], rightUnit: match[5], result: toNumber(match[6]), resultUnit: match[7] });
      }
    }
  }
  return candidates;
}

function operatorSymbol(value) {
  const normalized = normalizeArithmeticWords(value).trim();
  const aliases = { add: '+', subtract: '-', multiply: '*', divide: '/' };
  return aliases[normalized] || normalized;
}

function candidateMatches(candidate, spec) {
  const [expectedLeft, expectedRight] = spec.operands.map(Number);
  const operator = operatorSymbol(spec.operator);
  const operandTolerance = Number(spec.operand_tolerance ?? 0);
  const resultTolerance = Number(spec.tolerance ?? 0);
  if (candidate.operator !== operator || !closeEnough(candidate.result, spec.result, resultTolerance)) return false;
  const expressionMatches = (expression, expected, tolerance) => expressionEquivalentEvidence(String(expression), {
    type: 'expression_equivalence', expected: String(expected),
    tolerance: Math.max(1e-10, tolerance / Math.max(1, Math.abs(expected))),
  });
  // Verify actual precedence in the full expression before matching a computed
  // operand to its source role (15000 - 10*6 is not 15000 - (10+50)).
  if (!expressionMatches(`${candidate.left}${operator}${candidate.right}`, candidate.result, resultTolerance)) return false;
  const unitMatches = (actual, expected) => !actual || (expected && arithmeticUnit(actual) === arithmeticUnit(expected));
  if (!unitMatches(candidate.resultUnit, spec.result_unit)) return false;

  const direct = closeEnough(candidate.left, expectedLeft, operandTolerance)
    && expressionMatches(candidate.right, expectedRight, operandTolerance);
  if (direct && unitMatches(candidate.leftUnit, spec.operand_units?.[0])
    && unitMatches(candidate.rightUnit, spec.operand_units?.[1])) return true;
  if (!['+', '*'].includes(operator)) return false;
  return closeEnough(candidate.left, expectedRight, operandTolerance)
    && expressionMatches(candidate.right, expectedLeft, operandTolerance)
    && unitMatches(candidate.leftUnit, spec.operand_units?.[1])
    && unitMatches(candidate.rightUnit, spec.operand_units?.[0]);
}

export function arithmeticRelationEvidence(message, spec = {}) {
  if (spec?.type !== 'arithmetic_relation') return false;
  if (!Array.isArray(spec.operands) || spec.operands.length !== 2) return false;
  const aliases = Array.isArray(spec.context_aliases) ? spec.context_aliases : [];
  if (aliases.length > 0 && !aliases.some(alias => keywordMatch(message, alias))) return false;
  return relationCandidates(message).some(candidate => candidateMatches(candidate, spec));
}
