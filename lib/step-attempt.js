import { pick, pickArray, DEFAULT_LOCALE } from './i18n.js';
import { keywordMatch } from './matching.js';
import {
  conceptHasEvidence,
  evidenceRequiresNumeric,
  findNumericMismatchFeedback,
  hasProportionSetupEvidence,
} from './concept-evidence.js';
import { messageHasUpstreamProportionSetup } from './step-templates.js';
import { isBareMisconceptionClaim, adoptedMisconceptionTrigger } from './misconception-triggers.js';
import { sourceSubtaskAttempt } from './recovery-action.js';
import { evidenceValidationSpecs } from './evidence-validator-registry.js';
import { quantityClaimSequence } from './quantity-claim-evidence.js';
import { independentEvidenceText } from './evidence-provenance.js';
import { expressionEquivalentEvidence } from './algebraic-equivalence.js';
import { requiredNumericContextMatches } from './numeric-mismatch-policy.js';
import { numericResultAssertionStatus } from './numeric-result-evidence.js';

const MATH_ATTEMPT_RE = /\b(?:sin|cos|tan|sine|cosine|tangent|\/|=|\d)\b/i;
const BINOMIAL_PRODUCT_RE = /\([^)]*x[^)]*\)\s*\([^)]*x[^)]*\)/i;

function isFactorStep(conceptId) {
  return /^factors?/i.test(String(conceptId || ''));
}

function messageMatchesOtherConceptEvidence(cart, conceptId, message, locale = DEFAULT_LOCALE) {
  for (const [otherId, otherNode] of Object.entries(cart?.concepts || {})) {
    if (otherId === conceptId) continue;
    if (conceptHasEvidence(otherNode, message, locale, { cart, conceptId: otherId })) return true;
  }
  return false;
}

export function isFactorProductMismatchAttempt(cart, conceptId, message, locale = DEFAULT_LOCALE) {
  const node = cart?.concepts?.[conceptId];
  if (!node || !isFactorStep(conceptId)) return false;
  const raw = String(message || '');
  if (!BINOMIAL_PRODUCT_RE.test(raw)) return false;
  if (conceptHasEvidence(node, raw, locale, { cart, conceptId })) return false;
  if (messageMatchesOtherConceptEvidence(cart, conceptId, raw, locale)) return false;
  return true;
}

/**
 * Bank-wide attempt classification for the active step.
 * Drives delivery (micro-gap vs LLM vs interceptor), not graph advancement.
 */
export function classifyStepAttempt(cart, conceptId, message, locale = DEFAULT_LOCALE, options = {}) {
  const node = cart?.concepts?.[conceptId];
  if (!node || !conceptId) return { level: 'none', kind: null };
  const hasCompleteEvidence = conceptHasEvidence(node, message, locale, { cart, conceptId });
  const isEquivalentAuthoredAlternative = wrong => hasCompleteEvidence
    && evidenceValidationSpecs(node).some(spec => spec.type === 'expression_equivalence'
      && expressionEquivalentEvidence(wrong, spec));
  const hasEquivalentAdoptedAlternative = () => Object.entries(node.misconceptions || {}).some(
    ([wrong, correction]) => isEquivalentAuthoredAlternative(wrong)
      && adoptedMisconceptionTrigger(message, wrong, correction, locale, node),
  );

  // A concise reply belongs to the calculation the tutor actually asked.
  // It must not be reinterpreted as the whole goal merely because values match.
  const subtask = sourceSubtaskAttempt(cart, options.session, conceptId, message, locale);
  if (subtask) {
    // Source-authored misconceptions take precedence over the opening/task
    // projection and its broad evidence keywords.  Otherwise a wrong claim
    // such as "exponential" plus the correct word "constant" is accepted as
    // complete before the misconception owner can respond.
    if (isBareMisconceptionClaim(node, message, locale) && !hasEquivalentAdoptedAlternative()) {
      return { ...subtask, level: 'misconception', kind: 'misconception' };
    }
    for (const [wrong, correction] of Object.entries(node.misconceptions || {})) {
      if (adoptedMisconceptionTrigger(message, wrong, correction, locale, node)
        && !isEquivalentAuthoredAlternative(wrong)) {
        return { ...subtask, level: 'misconception', kind: 'misconception' };
      }
    }
    if (subtask.conflictedConceptId === conceptId) return subtask;
    // A specifically owned wrong whole result takes precedence over a
    // contextual subtask answer. A bare scalar that correctly answers the
    // tutor's smaller calculation has no whole-result ownership.
    if (node.numeric_validation) {
      const numericMismatch = findNumericMismatchFeedback(node, message, locale, {
        cart, targetId: conceptId,
      });
      if (numericMismatch && numericResultAssertionStatus(message, node, locale) === 'contradicted') {
        return { ...subtask, level: 'misconception', kind: 'numeric_mismatch' };
      }
    }
    // An unanswered broad tutor question must not mask complete evidence for
    // the active source-backed step. Misconceptions and contradicted numeric
    // results above still take precedence over this accepted work.
    if (subtask.kind === 'unverified_task' && hasCompleteEvidence) {
      return { level: 'complete', kind: 'evidence' };
    }
    // Preserve a valid intermediate operation for the active numeric step
    // when a broad tutor question remains unverified.
    if (subtask.kind === 'unverified_task' && hasProportionSetupEvidence(node, message)) {
      const requiresNumeric = evidenceRequiresNumeric(node);
      return { ...subtask, level: requiresNumeric ? 'partial' : 'complete',
        kind: requiresNumeric ? 'proportion_setup' : 'proportion' };
    }
    if (subtask.independentMessage && conceptHasEvidence(node, subtask.independentMessage, locale, { cart, conceptId })) {
      return { level: 'complete', kind: 'evidence' };
    }
    const independent = independentEvidenceText(node, subtask.independentMessage || '', options.session?.history || [], locale);
    const components = evidenceValidationSpecs(node).filter(spec => spec.type === 'quantity_claims')
      .flatMap(spec => quantityClaimSequence([independent], spec, { node }));
    if (components.includes('conflicted')) return { ...subtask, level: 'misconception', kind: 'quantity_component_mismatch' };
    if (components.includes('verified')) return { ...subtask, level: 'partial', kind: 'quantity_component' };
    if (subtask.clarificationRequest && subtask.independentMessage) {
      const independent = classifyStepAttempt(cart, conceptId, subtask.independentMessage, locale);
      if (independent.level !== 'none') return { ...subtask, ...independent };
    }
    return subtask;
  }
  const lower = String(message || '').toLowerCase();
  if (isBareMisconceptionClaim(node, message, locale) && !hasEquivalentAdoptedAlternative()) {
    return { level: 'misconception', kind: 'misconception' };
  }
  for (const [wrong, correction] of Object.entries(node.misconceptions || {})) {
    if (adoptedMisconceptionTrigger(message, wrong, correction, locale, node)
      && !isEquivalentAuthoredAlternative(wrong)) {
      return { level: 'misconception', kind: 'misconception' };
    }
  }
  if (hasCompleteEvidence) {
    return { level: 'complete', kind: 'evidence' };
  }

  if (findNumericMismatchFeedback(node, message, locale, { cart, targetId: conceptId })) {
    return { level: 'misconception', kind: 'numeric_mismatch' };
  }

  if (isFactorProductMismatchAttempt(cart, conceptId, message, locale)) {
    return { level: 'misconception', kind: 'factor_product_mismatch' };
  }

  if (hasProportionSetupEvidence(node, message)) {
    const kind = evidenceRequiresNumeric(node) ? 'proportion_setup' : 'proportion';
    return { level: evidenceRequiresNumeric(node) ? 'partial' : 'complete', kind };
  }

  if (messageHasUpstreamProportionSetup(cart, conceptId, message)) {
    return { level: 'partial', kind: 'upstream_proportion' };
  }

  const keywords = Array.from(new Set([
    ...pickArray(node.evidence_keywords, locale).value,
    ...pickArray(node.evidence_keywords, 'en').value,
  ]));
  if (keywords.some((kw) => keywordMatch(message, kw))) {
    return { level: 'partial', kind: 'keyword_near' };
  }

  if (node.proportion_validation && MATH_ATTEMPT_RE.test(message)) {
    return { level: 'partial', kind: 'math_attempt' };
  }

  return { level: 'none', kind: null };
}

function hasConceptDependency(cart, conceptId, ancestorId, seen = new Set()) {
  if (!conceptId || !ancestorId || seen.has(conceptId)) return false;
  if (conceptId === ancestorId) return true;
  seen.add(conceptId);
  return (cart?.concepts?.[conceptId]?.depends_on || [])
    .some(parent => hasConceptDependency(cart, parent, ancestorId, seen));
}

function numericClaimHasContext(node, message, locale = DEFAULT_LOCALE) {
  const raw = String(message || '');
  // Evaluate clauses independently: a valid function setup and a wrong result
  // can coexist in one learner turn and must not erase each other.
  const clauses = raw.split(/[\n.;!?]+/).map(part => part.trim()).filter(Boolean);
  const keywords = [
    ...pickArray(node?.evidence_keywords, locale).value,
    ...pickArray(node?.evidence_keywords, 'en').value,
  ].filter(keyword => /[a-z]/i.test(String(keyword)));
  const description = String(pick(node?.description, locale).value
    || pick(node?.description, 'en').value || '').toLowerCase();
  const resultCue = /\b(?:left|remain(?:s|ed|ing)?|remaining|total|answer|result|more|hours?|lit(?:er|re)s?)\b/i;
  return clauses.some(clause => {
    // A declared function/equation is setup, not a failed numeric result.
    // Include multi-letter functions such as sin/cos/tan; treating the angle
    // or a variable in sin(45)=h/BD as a BD answer steals the active turn.
    if (/\b[a-z]{2,10}\s*\([^)]*\)\s*=/i.test(clause)) return false;
    const lower = clause.toLowerCase();
    if (keywords.some(keyword => keywordMatch(lower, String(keyword).toLowerCase()))) return true;
    const values = clause.match(/[-+]?\d+(?:[.,]\d+)?/g) || [];
    if (values.length >= 2 && !/[a-z]\s*=|[a-z]\s*\(/i.test(clause)) return true;
    return resultCue.test(clause)
      && /\b(?:lit(?:er|re)s?|hours?|time|amount|water|length|distance|mass|cost|area|volume)\b/i.test(description)
      && /\b(?:lit(?:er|re)s?|hours?|time|amount|water|length|distance|mass|cost|area|volume)\b/i.test(clause);
  });
}

/**
 * Shared turn ownership: the active graph step is not always the step the
 * learner just attempted. Prefer a source-validated misconception owner so a
 * wrong downstream quantity cannot light the current step or close the lesson.
 */
export function findRelevantStepAttempt(cart, session, message, locale = DEFAULT_LOCALE, activeStepId = null) {
  const order = cart?.concept_order || Object.keys(cart?.concepts || {});
  const activeIndex = Math.max(0, order.indexOf(activeStepId));
  const candidates = order.map(id => ({
      conceptId: id,
      node: cart?.concepts?.[id],
      attempt: classifyStepAttempt(cart, id, message, locale, { session }),
    }));
  const direct = candidates.find(item => item.conceptId === activeStepId);
  // A non-active numeric mismatch owns the turn only when the learner made an
  // explicit result claim. A natural labelled result may be clear even when
  // comma-grouping prevents the strict numeric parser from resolving it; a
  // quantity used only as a variable or denominator is not such a claim.
  const ownsContradiction = item => item.attempt?.kind !== 'numeric_mismatch'
    || numericResultAssertionStatus(message, item.node, locale, { diagnosticConditionalConclusion: true }) === 'contradicted'
    || numericClaimHasContext(item.node, message, locale);
  // A declared, explicitly adopted conceptual error is the primary teaching
  // need even when the same turn also contains an incidental numeric mismatch.
  const authoredMisconception = candidates.find(item =>
    item.attempt?.level === 'misconception' && item.attempt.kind === 'misconception');
  if (authoredMisconception) return authoredMisconception;
  // Prefer the learner's declared quantity over array order or the graph cursor.
  // A broad numeric mismatch on the active step may describe another quantity.
  const namedMisconception = candidates.find(item => item.attempt?.level === 'misconception'
    && item.attempt.kind === 'numeric_mismatch'
    && ownsContradiction(item)
    && requiredNumericContextMatches(item.node, message)
    && numericClaimHasContext(item.node, message, locale));
  if (namedMisconception) return namedMisconception;
  if (direct?.attempt?.level === 'misconception' && ownsContradiction(direct)) return direct;

  // An explicitly adopted, cartridge-authored misconception about a
  // downstream method must not be hidden by evidence for an earlier goal or
  // by a partial answer to the tutor's last subtask.
  const downstreamMisconception = candidates.find(item => {
    if (item.attempt?.level !== 'misconception' || item.attempt.kind !== 'numeric_mismatch') return false;
    if (!ownsContradiction(item)) return false;
    if (activeStepId && order.indexOf(item.conceptId) <= activeIndex) return false;
    if (activeStepId && !hasConceptDependency(cart, item.conceptId, activeStepId)) return false;
    return numericClaimHasContext(item.node, message, locale);
  });
  if (downstreamMisconception) return downstreamMisconception;
  // Only source-validated new work may move teaching ownership beyond the
  // active task. A broad keyword can make an already-lit strategy or an
  // unrelated downstream step look "complete" even when the active calculation
  // is wrong. Graph advancement still evaluates every concept independently.
  const validatedCompletion = candidates.find(item => item.attempt?.level === 'complete'
    && session?.conceptStates?.[item.conceptId] !== 'LIT'
    && (evidenceValidationSpecs(item.node).length > 0 || item.node?.numeric_validation));
  return (direct?.attempt?.level === 'complete' ? direct : validatedCompletion)
    || direct || { conceptId: activeStepId || null, attempt: { level: 'none', kind: null } };
}
