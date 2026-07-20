import { keywordMatch } from './matching.js';

const NUMBER = String.raw`[-+]?\d+(?:[.,]\d+)?`;
const OPERATOR = String.raw`[+\-*/]`;

function normalizeArithmeticWords(value) {
  return String(value ?? '')
    .toLowerCase()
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
  const text = normalizeArithmeticWords(message);
  const forward = new RegExp(`(${NUMBER})\\s*(${OPERATOR})\\s*(${NUMBER})\\s*(?:=|≈|~)\\s*(${NUMBER})`, 'g');
  const reverse = new RegExp(`(${NUMBER})\\s*(?:=|≈|~)\\s*(${NUMBER})\\s*(${OPERATOR})\\s*(${NUMBER})`, 'g');
  const candidates = [];
  for (const match of text.matchAll(forward)) {
    candidates.push({ left: toNumber(match[1]), operator: match[2], right: toNumber(match[3]), result: toNumber(match[4]) });
  }
  for (const match of text.matchAll(reverse)) {
    candidates.push({ left: toNumber(match[2]), operator: match[3], right: toNumber(match[4]), result: toNumber(match[1]) });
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

  const direct = closeEnough(candidate.left, expectedLeft, operandTolerance)
    && closeEnough(candidate.right, expectedRight, operandTolerance);
  if (direct) return true;
  if (!['+', '*'].includes(operator)) return false;
  return closeEnough(candidate.left, expectedRight, operandTolerance)
    && closeEnough(candidate.right, expectedLeft, operandTolerance);
}

export function arithmeticRelationEvidence(message, spec = {}) {
  if (spec?.type !== 'arithmetic_relation') return false;
  if (!Array.isArray(spec.operands) || spec.operands.length !== 2) return false;
  const aliases = Array.isArray(spec.context_aliases) ? spec.context_aliases : [];
  if (aliases.length > 0 && !aliases.some(alias => keywordMatch(message, alias))) return false;
  return relationCandidates(message).some(candidate => candidateMatches(candidate, spec));
}
