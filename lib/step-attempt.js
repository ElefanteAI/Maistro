import { pickArray, DEFAULT_LOCALE } from './i18n.js';
import { keywordMatch } from './matching.js';
import {
  conceptHasEvidence,
  evidenceRequiresNumeric,
  findNumericMismatchFeedback,
  hasProportionSetupEvidence,
} from './concept-evidence.js';
import { messageHasUpstreamProportionSetup } from './step-templates.js';
import { isBareMisconceptionClaim, misconceptionPhraseMatches } from './misconception-triggers.js';
import { sourceSubtaskAttempt } from './recovery-action.js';
import { evidenceValidationSpecs } from './evidence-validator-registry.js';
import { quantityClaimSequence } from './quantity-claim-evidence.js';
import { independentEvidenceText } from './evidence-provenance.js';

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

  // A concise reply belongs to the calculation the tutor actually asked.
  // It must not be reinterpreted as the whole goal merely because values match.
  const subtask = sourceSubtaskAttempt(cart, options.session, conceptId, message, locale);
  if (subtask) {
    if (subtask.conflictedConceptId === conceptId) return subtask;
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
  const hasEvidence = conceptHasEvidence(node, message, locale, { cart, conceptId });
  if (isBareMisconceptionClaim(node, message, locale)) {
    return { level: 'misconception', kind: 'misconception' };
  }
  if (hasEvidence) {
    return { level: 'complete', kind: 'evidence' };
  }
  for (const [wrong, correction] of Object.entries(node.misconceptions || {})) {
    if (misconceptionPhraseMatches(lower, wrong, correction, locale, node)) {
      return { level: 'misconception', kind: 'misconception' };
    }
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
