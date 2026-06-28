import { classifyStepAttempt } from './step-attempt.js';
import { conceptHasEvidence, hasProportionSetupEvidence } from './concept-evidence.js';
import {
  shouldPreferComputeNudge,
  shouldPreferCartridgeTemplate,
  buildCartridgeTemplateReply,
  buildProportionComputeNudge,
  messageHasProportionForStep
} from './step-templates.js';
import { buildMicroGapReply } from './pedagogy-selector.js';
import { getNextBlockedConcept } from './session-progress.js';

export function snapshotEvidenceTurn(cart, conceptId, message, locale = 'en') {
  const concept = (cart.concepts && cart.concepts[conceptId]) || null;
  if (!concept) return null;

  const classify = classifyStepAttempt(cart, conceptId, message, locale);
  const hasSetup = hasProportionSetupEvidence(concept, message);
  const fullCredit = conceptHasEvidence(concept, message, locale, { cart, conceptId });
  const preferComputeNudge = shouldPreferComputeNudge(concept, message, cart, conceptId);
  const preferTemplate = shouldPreferCartridgeTemplate(concept, message, { locale, studentMove: { class: 'productive' } });

  let computeNudgeReply = null;
  if (preferComputeNudge) {
    computeNudgeReply = buildProportionComputeNudge(cart, conceptId, locale);
  }

  let microGapReply = null;
  if (preferTemplate) {
    microGapReply = buildCartridgeTemplateReply(cart, conceptId, locale);
  } else if (classify && classify.kind) {
    microGapReply = buildMicroGapReply(cart, conceptId, locale, { kind: classify.kind || 'partial' });
  }

  return {
    classify,
    hasSetup,
    fullCredit,
    preferComputeNudge,
    preferTemplate,
    microGapReply,
    computeNudgeReply
  };
}

/**
 * Blocked-step snapshot exercising the *shipped* routing contract:
 * getNextBlockedConcept(session) -> classify/shoulds -> build clean nudge or micro.
 * Use with buildSessionAtBlockedConcept for mid-graph cases (e.g. area_JNP product).
 */
export function snapshotBlockedStepTurn(cart, session, message, locale = 'en') {
  const [activeId, activeConcept] = getNextBlockedConcept(cart, session);
  if (!activeId || !activeConcept) return null;

  const classify = classifyStepAttempt(cart, activeId, message, locale);
  const hasSetup = hasProportionSetupEvidence(activeConcept, message);
  const fullCredit = conceptHasEvidence(activeConcept, message, locale, { cart, conceptId: activeId });
  const preferCompute = shouldPreferComputeNudge(activeConcept, message, cart, activeId);
  const preferTemplate = shouldPreferCartridgeTemplate(activeConcept, message, { locale, studentMove: { class: 'productive' } });

  let reply = null;
  if (preferCompute) {
    reply = buildProportionComputeNudge(cart, activeId, locale);
  } else if (classify && classify.kind === 'proportion_setup') {
    // mirror the micro_gap path used for proportion_setup
    reply = buildMicroGapReply(cart, activeId, locale, { kind: classify.kind });
  } else if (preferTemplate) {
    reply = buildCartridgeTemplateReply(cart, activeId, locale);
  } else if (classify && classify.kind) {
    reply = buildMicroGapReply(cart, activeId, locale, { kind: classify.kind });
  }

  return {
    activeId,
    classify,
    hasSetup,
    fullCredit,
    preferComputeNudge: preferCompute,
    preferTemplate,
    reply
  };
}
