import { algebraicEvidenceClaims, evaluateMathExpression, expressionEquivalentEvidence } from './algebraic-equivalence.js';
import { quantityAssertionText } from './quantity-claim-evidence.js';

function sameExpression(candidate, expected, variables) {
  return expressionEquivalentEvidence(candidate, {
    type: 'expression_equivalence', expected, variables,
  });
}

/** Match an authored wrong equivalence by mathematics, not spelling. This is
 * teaching relevance only; a match never grants or removes learner mastery. */
export function matchedMisconceptionEquations(message, concept) {
  const declarations = concept?.misconception_equations;
  if (!Array.isArray(declarations) || !declarations.length) return [];
  const claims = algebraicEvidenceClaims(quantityAssertionText(message), {}, { learnerCandidate: true });
  const matches = [];
  for (const declaration of declarations) {
    const variables = declaration.variables;
    for (const claim of claims) {
      const sides = claim.text.split('=');
      if (sides.length < 2) continue;
      const [left, right] = sides.map(side => side.trim());
      if (!left || !right) continue;
      if ((sides.length === 2 && sameExpression(left, declaration.source_expression, variables)
        && sameExpression(right, declaration.wrong_expression, variables))
        || (sides.length === 2 && sameExpression(right, declaration.source_expression, variables)
          && sameExpression(left, declaration.wrong_expression, variables))
        || (declaration.match_wrong_side_only === true
          && sides.some(side => sameExpression(side.trim(), declaration.wrong_expression, variables)))) {
        matches.push(declaration.key);
        break;
      }
    }
  }
  return matches;
}

/** A learner may ask whether two symbolic forms express the same identity.
 * This is a request for clarification, not a claim that the false form is true. */
export function matchedIdentityClarification(message, concept) {
  const declarations = concept?.misconception_equations;
  if (!Array.isArray(declarations)) return null;
  const text = String(message || '');
  const lastQuestion = text.split(/[?？]/u).slice(-2, -1)[0]?.split(/(?<=[.!\n])\s+/u).at(-1) || '';
  if (!lastQuestion || !/\b(?:same\s+as|equal\s+to|equivalent\s+to|different\s+from|même\s+que|égal\s+à|équivalent\s+à|différent\s+de)\b/iu.test(lastQuestion)) return null;
  const claims = algebraicEvidenceClaims(lastQuestion, {}, { learnerCandidate: true }).map(item => item.text);
  for (const declaration of declarations) {
    if (!declaration.question_clarification) continue;
    const hasSource = claims.some(item => sameExpression(item, declaration.source_expression, declaration.variables));
    const hasWrong = claims.some(item => sameExpression(item, declaration.wrong_expression, declaration.variables));
    if (hasSource && hasWrong) return declaration.question_clarification;
  }
  return null;
}

/** Compilation rejects an unsupported or mathematically identical declaration.
 * The wrong side must actually differ from its source for at least one safe
 * numeric sample; unknown syntax is not treated as a misconception. */
export function misconceptionEquationSpecError(spec, concept, cart = null) {
  if (!Array.isArray(spec) || !spec.length) return 'misconception_equations must be non-empty';
  for (const item of spec) {
    if (!item || typeof item !== 'object' || Array.isArray(item)
      || !['key', 'source_expression', 'wrong_expression', 'variables'].every(key => Object.hasOwn(item, key))
      || Object.keys(item).some(key => !['key', 'source_expression', 'wrong_expression', 'variables', 'match_wrong_side_only', 'question_clarification'].includes(key))) {
      return 'misconception_equations entry must declare key, source_expression, wrong_expression and variables';
    }
    if (typeof item.key !== 'string' || !Object.hasOwn(concept?.misconceptions || {}, item.key)) {
      return 'misconception_equations key must name an authored correction';
    }
    if (item.match_wrong_side_only !== undefined && typeof item.match_wrong_side_only !== 'boolean') {
      return 'misconception_equations match_wrong_side_only must be boolean';
    }
    if (item.question_clarification !== undefined && (typeof item.question_clarification !== 'string'
      || !Object.hasOwn(cart?.conversation_anchors?.clarification_responses || {}, item.question_clarification))) {
      return 'misconception_equations question_clarification must name an authored clarification';
    }
    if (!Array.isArray(item.variables) || !item.variables.length
      || item.variables.some(value => typeof value !== 'string' || !/^[a-z]$/iu.test(value))
      || new Set(item.variables).size !== item.variables.length) return 'misconception_equations variables must be unique single-letter names';
    if (typeof item.source_expression !== 'string' || typeof item.wrong_expression !== 'string'
      || !item.source_expression.trim() || !item.wrong_expression.trim()) return 'misconception_equations expressions must be non-empty';
    let differs = false;
    for (const sample of [0, 1, 2, 3]) {
      const bindings = Object.fromEntries(item.variables.map((name, index) => [name, sample + index]));
      let source;
      let wrong;
      try {
        source = evaluateMathExpression(item.source_expression, bindings);
        wrong = evaluateMathExpression(item.wrong_expression, bindings);
      } catch { return 'misconception_equations contains unsupported expression syntax'; }
      if (!Number.isFinite(source) || !Number.isFinite(wrong)) return 'misconception_equations must evaluate to finite values';
      if (Math.abs(source - wrong) > 1e-8) differs = true;
    }
    if (!differs) return 'misconception_equations wrong expression equals its source';
  }
  return null;
}
