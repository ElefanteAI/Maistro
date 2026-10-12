import { normalizeUnicode, numericValueMatch, extractNumericValues } from './matching.js';
import { conceptHasEvidence, hasProportionSetupEvidence } from './concept-evidence.js';
import { evidenceValidationSpecs } from './evidence-validator-registry.js';
import { pickArray } from './i18n.js';
import {
  assertionClauses,
  learnerNumericCandidateText,
  normalizeLearnerMathNotation,
  statesExpectedNumericResult,
} from './numeric-result-evidence.js';
import { algebraicEvidenceClaims } from './algebraic-equivalence.js';
import { quantityAssertionText } from './quantity-claim-evidence.js';
import { normalizeNumberWords } from './number-words.js';
export { assertionClauses, statesExpectedNumericResult } from './numeric-result-evidence.js';

function normalizedEquation(clause) {
  const normalized = normalizeUnicode(clause.toLowerCase())
    .replace(/,(?=\d)/g, '.')
    .replace(/\b(?:is|are|equals?|gives?|est|vaut|donne|font)\b/g, '=')
    .replace(/\b(sin|cos|tan|sqrt|arcsin)\s*\(/g, '$1(')
    // Strip conversational prefixes without changing the mathematical action.
    .replace(/^(?:\p{L}+(?:['’]\p{L}+)?\s+)+(?=[\p{L}\d(])/u, '')
    .replace(/[.!?？\s]+$/g, '').replace(/\s+/g, '');
  const sides = normalized.split(/[=≈]/);
  if (sides.length < 2 || !sides.every(Boolean)) return null;
  if (sides.length > 2 && /^\p{L}+$/u.test(sides[0])) sides.shift();
  return sides.length === 2 ? sides.sort().join('=') : sides.join('=');
}

/** Remove supplied assertions per concept; do not discard independent mixed work. */
export function independentEvidenceText(node, message, history = [], locale = 'en', { learnerCandidate = false } = {}) {
  const supplied = history.filter(entry => entry?.role === 'assistant');
  const algebraicSpecs = evidenceValidationSpecs(node).filter(spec =>
    ['expression_equivalence', 'equation_equivalence', 'relation_equivalence'].includes(spec.type));
  // A collection is one mathematical witness. Removing a copied equation
  // elsewhere in the turn must not turn its commas into statement boundaries.
  const clauseOptions = { preserveConjunctionSubjects: evidenceValidationSpecs(node)
    .some(spec => spec.type === 'numeric_collection') };
  const claimNodes = [node, ...evidenceValidationSpecs(node).flatMap(spec => {
    const claims = spec.type === 'quantity_claims' ? spec.claims || []
      : spec.type === 'quantity_comparison' ? [spec.left, spec.right]
        : spec.type === 'arithmetic_relation' ? [{ expected: spec.result,
          tolerance: spec.tolerance || 0, aliases: spec.context_aliases || [] }] : [];
    return claims.filter(Boolean).map(claim => ({ numeric_validation: {
      ...claim, required_keywords: claim.aliases || [],
    } }));
  })];
  const numericText = text => normalizeNumberWords(normalizeLearnerMathNotation(text), locale);
  const canonicalMessage = numericText(String(message || ''));
  const suppliedClauses = entry => assertionClauses(quantityAssertionText(numericText(entry.content)), clauseOptions);
  const claims = (text, candidate = false) => algebraicSpecs.flatMap(spec => algebraicEvidenceClaims(text, spec, { learnerCandidate: candidate }));
  let projectedCandidate = false;
  const candidateView = clauses => clauses.map(clause => {
    if (!learnerCandidate || !/[?？]/.test(clause)) return clause;
    const parsed = claims(clause, true);
    if (parsed.length) {
      projectedCandidate = true;
      return [...new Set(parsed.map(claim => claim.text))].join('; ');
    }
    const numericCandidate = learnerNumericCandidateText(clause, node, locale, { contextText: canonicalMessage });
    if (numericCandidate) projectedCandidate = true;
    return numericCandidate || clause;
  }).join('; ');
  const hasCandidateParser = algebraicSpecs.length > 0 || Boolean(node?.numeric_validation);
  if (!supplied.length && (!learnerCandidate || !hasCandidateParser || !/[?？]/.test(String(message)))) return canonicalMessage;
  // Learner questions may contain proposed work. Tutor questions must never be
  // interpreted as supplied answers, so their parsing deliberately stays strict.
  const suppliedClaims = supplied.flatMap(entry => suppliedClauses(entry).flatMap(clause => claims(clause)));
  const suppliedSyntax = new Set(suppliedClaims.map(claim => claim.fingerprint).filter(Boolean));
  const suppliedExpressionParts = new Set(suppliedClaims.flatMap(claim => claim.parts || []));
  // Whole-equation/expression fingerprints identify an assertion. Do not treat
  // every operand of a supplied equation as a supplied standalone assertion:
  // that made a new derivation look copied merely because it reused the left side.
  const suppliedEquations = new Set(supplied.flatMap(entry => suppliedClauses(entry).map(normalizedEquation)).filter(Boolean));
  const numberedLabels = claimNodes.flatMap(claimNode => pickArray(claimNode?.numeric_validation?.required_keywords, locale).value || [])
    .filter(label => /\d/.test(label))
    .map(label => new RegExp(`(?<![\\p{L}\\p{N}_])${String(label).replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+')}(?![\\p{L}\\p{N}_])`, 'giu'));
  let removed = false;
  const kept = assertionClauses(quantityAssertionText(canonicalMessage), { ...clauseOptions, includeQuestions: true }).flatMap(clause => {
    const equation = normalizedEquation(clause);
    // A digit in an authored label (test 4, group 2, etc.) is not an
    // independently calculated value that can turn a copied result into work.
    const values = extractNumericValues(numberedLabels.reduce((text, label) => text.replace(label, ''), clause));
    const valueMatchingNodes = claimNodes.filter(claimNode => numericValueMatch(
      clause, Number(claimNode?.numeric_validation?.expected), claimNode?.numeric_validation?.tolerance || 0,
    ));
    const labelledNodes = valueMatchingNodes.filter(claimNode => statesExpectedNumericResult(clause, claimNode, locale));
    const ownedNodes = labelledNodes.length ? labelledNodes : valueMatchingNodes;
    const copiedNumber = values.length === 1 && (
      ownedNodes.some(claimNode => supplied.some(entry => statesExpectedNumericResult(entry.content, claimNode, locale)))
      || (!node?.numeric_validation && conceptHasEvidence(node, clause, locale)
        && supplied.some(entry => statesExpectedNumericResult(entry.content, { numeric_validation: { expected: values[0] } }, locale)))
    );
    const syntax = claims(clause, true);
    // Rewriting the tutor's two displayed expressions as a new equality is
    // still copied work. Compare parsed expression parts, not polynomial
    // equivalence: a genuinely new transformation must remain eligible.
    const assembledFromSuppliedParts = syntax.some(claim =>
      claim.parts?.length >= 2 && claim.parts.every(part => suppliedExpressionParts.has(part)));
    if (copiedNumber || (equation && suppliedEquations.has(equation)) || assembledFromSuppliedParts) {
      removed = true;
      return [];
    }
    const independentSyntax = syntax.filter(claim => !claim.fingerprint || !suppliedSyntax.has(claim.fingerprint));
    if (independentSyntax.length !== syntax.length) {
      removed = true;
      // A second, unrelated calculation must not preserve a copied product in
      // the same prose clause. The remaining mathematical claims must prove the
      // target on their own; new expansions or transformations remain intact.
      return [...new Set(independentSyntax.map(claim => claim.text))];
    }
    return [clause];
  });
  // Preserve an already-valid mixed work + question turn byte-for-byte when no
  // supplied assertion was removed. Re-projecting the whole turn through
  // assertionClauses can change statement boundaries (for example `a = 4x`
  // becomes a standalone foreign-variable claim) and make a valid expansion
  // fail only because the learner also asked a question. Candidate projection is
  // still required for genuinely interrogative proposals such as “Is ... correct?”
  // that the strict assertion parser intentionally does not accept directly.
  const nonInterrogativeClauses = assertionClauses(quantityAssertionText(canonicalMessage), { ...clauseOptions, includeQuestions: true })
    .filter(clause => !/[?？]/.test(clause));
  const independentlyValidClause = nonInterrogativeClauses.find(clause => (
    algebraicSpecs.some(spec => algebraicEvidenceClaims(clause, spec, { learnerCandidate: true })
      .some(claim => claim.fingerprint))
    && conceptHasEvidence(node, clause, locale)
  ));
  if (!removed && learnerCandidate && algebraicSpecs.length && /[?？]/.test(String(message))
    && independentlyValidClause) {
    // Keep the exact verified clause rather than the whole mixed turn. A later
    // question may name another, unproved expression; requiring the entire turn
    // to pass made valid earlier work disappear and caused canonical reassignment.
    return independentlyValidClause;
  }
  const projected = candidateView(kept);
  return removed || (learnerCandidate && hasCandidateParser && projectedCandidate)
    ? projected : canonicalMessage;
}

/** A supplied answer is not evidence; independently validated new work still is. */
export function isTutorSuppliedEcho(node, message, history = [], locale = 'en') {
  const independent = independentEvidenceText(node, message, history, locale);
  const canonicalMessage = normalizeNumberWords(String(message || ''), locale);
  if (independent === canonicalMessage) return false;
  return !independent.trim() || !(
    conceptHasEvidence(node, independent, locale, { allowBareActiveNumeric: true })
    || hasProportionSetupEvidence(node, independent)
  );
}
