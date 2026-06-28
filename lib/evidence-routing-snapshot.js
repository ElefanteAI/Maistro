import { classifyStepAttempt } from './step-attempt.js';
import { conceptHasEvidence, hasProportionSetupEvidence } from './concept-evidence.js';
import {
  shouldPreferComputeNudge,
  shouldPreferCartridgeTemplate,
  buildCartridgeTemplateReply,
  buildProportionComputeNudge
} from './step-templates.js';
import { buildMicroGapReply } from './pedagogy-selector.js';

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
