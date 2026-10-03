import { DEFAULT_LOCALE } from './i18n.js';
import { findRelevantStepAttempt } from './step-attempt.js';
import { isLlmPrimaryDelivery } from './llm-primary-policy.js';
import { shouldRouteToIdleScaffold } from './reply-routing-policy.js';
import {
  idleRouteLLMEnabled,
  isRepeatedTutorReply,
  replyFingerprint,
} from './scaffold-escalation.js';
import { messageHasMathProgressSignal } from './student-move-classifier.js';

const AFFECT_CLASSES = new Set(['injection', 'quit', 'distress', 'epistemic_challenge']);

/**
 * Post-evaluate turn context — single source for delivery decisions (spec invariant).
 */
export function buildTurnPedagogyContext(cart, session, message, locale, options = {}) {
  const litAtTurnStart = Number(options.litAtTurnStart) || 0;
  const litAfter = Number(session?.litCount) || 0;
  const graphDelta = Array.isArray(options.graphDelta) ? options.graphDelta : [];
  const getNextBlockedConcept = options.getNextBlockedConcept;
  const [activeStepId] = getNextBlockedConcept
    ? getNextBlockedConcept(cart, session)
    : [null];
  const activeConcept = activeStepId ? cart?.concepts?.[activeStepId] : null;
  const relevant = findRelevantStepAttempt(cart, session, message, locale, activeStepId);
  const attempt = relevant.attempt;
  return {
    litAtTurnStart,
    litAfter,
    litDelta: Math.max(0, litAfter - litAtTurnStart),
    activeStepId,
    activeStepHasProportion: Boolean(activeConcept?.proportion_validation?.type),
    activeStepForceCartridgeTemplate: Boolean(activeConcept?.force_cartridge_template),
    attempt,
    attemptConceptId: relevant.conceptId || activeStepId || null,
    graphAdvanced: litAfter > litAtTurnStart,
    advancedStepIds: graphDelta
      .filter((delta) => delta?.to === 'LIT')
      .map((delta) => String(delta.concept_id || ''))
      .filter(Boolean),
  };
}

/** Productive student work routes to tutor LLM — cartridge is fallback, not primary teacher. */
export function shouldRouteProductiveToTutor(studentMove, message, turnContext, req, session) {
  if (!studentMove || studentMove.class !== 'productive') return false;
  if (turnContext?.graphAdvanced) return false;
  const attempt = turnContext?.attempt;
  if (attempt?.level === 'misconception') return false;
  if (attempt?.level === 'partial' || attempt?.level === 'complete') return true;
  if (messageHasMathProgressSignal(message)) return true;
  if (idleRouteLLMEnabled(req, session, turnContext?.activeStepId, message)) return true;
  return false;
}

export function ensurePedagogyEmitState(session) {
  if (!session.pedagogyEmits) session.pedagogyEmits = {};
  return session.pedagogyEmits;
}

export function recordDeterministicEmit(session, stepId, reply) {
  if (!stepId) return;
  const fp = replyFingerprint(reply);
  if (!fp) return;
  const state = ensurePedagogyEmitState(session);
  const prior = state[stepId] || { last: '', count: 0 };
  if (fp === prior.last) prior.count += 1;
  else {
    prior.last = fp;
    prior.count = 1;
  }
  state[stepId] = prior;
}

export function deterministicEmitCount(session, stepId, reply) {
  const fp = replyFingerprint(reply);
  const prior = session?.pedagogyEmits?.[stepId];
  if (!fp || !prior || prior.last !== fp) return 0;
  return prior.count;
}

/** Any deterministic path that would repeat blocks and escalates to tutor. */
export function shouldEscalateDeterministicToTutor(session, stepId, reply) {
  if (isRepeatedTutorReply(session, reply)) return true;
  return deterministicEmitCount(session, stepId, reply) >= 1;
}

/**
 * Delivery route after graph apply (Phase 4 owner).
 * Returns { route, ... } — never emits reply text.
 */
export function resolvePedagogyRoute({
  studentMove,
  message,
  locale = DEFAULT_LOCALE,
  req,
  session,
  turnContext,
}) {
  const llmPrimary = isLlmPrimaryDelivery(req);

  // A mixed turn may contain valid progress and a wrong downstream result.
  // Correct the unresolved result before acknowledging graph movement; otherwise
  // the progress branch hides the learner's actual misconception.
  if (turnContext.attempt?.level === 'misconception') {
    return { route: 'interceptor', reason: 'misconception' };
  }

  if (turnContext.graphAdvanced) {
    if (llmPrimary) {
      return {
        route: 'tutor_llm',
        reason: turnContext.activeStepForceCartridgeTemplate ? 'forced_template_after_advance' : 'graph_advanced',
      };
    }
    const algebraAdvance = (turnContext.advancedStepIds || []).some((id) => (
      /^(?:factors?|simplif|cancels?)/i.test(String(id || ''))
    ));
    if (/^(?:factors?|cancels?)/i.test(String(turnContext.activeStepId || ''))
      || /answer|choice|option/i.test(String(turnContext.activeStepId || ''))
      || algebraAdvance) {
      return { route: 'progress_ack', reason: 'graph_advanced' };
    }
    return { route: 'progress_ack', reason: 'graph_advanced' };
  }

  if (AFFECT_CLASSES.has(studentMove?.class)) {
    return { route: 'affect', reason: studentMove.class };
  }

  if (turnContext.activeStepForceCartridgeTemplate) {
    if (llmPrimary) return { route: 'tutor_llm', reason: 'forced_template' };
    return { route: 'cartridge_probe', reason: 'forced_template' };
  }

  if (shouldRouteToIdleScaffold(studentMove, message, locale)) {
    if (idleRouteLLMEnabled(req, session, turnContext.activeStepId, message)) {
      return { route: 'tutor_llm', reason: 'idle_escalation' };
    }
    return { route: 'idle_scaffold', reason: 'idle_scaffold' };
  }

  if (turnContext.attempt?.level === 'partial' && turnContext.attempt?.kind === 'proportion_setup') {
    if (llmPrimary) return { route: 'tutor_llm', reason: 'proportion_setup' };
    return { route: 'micro_gap', reason: 'proportion_setup' };
  }

  if (
    turnContext.activeStepHasProportion
    && turnContext.attempt?.level !== 'complete'
    && turnContext.attempt?.kind !== 'upstream_proportion'
  ) {
    if (llmPrimary) return { route: 'tutor_llm', reason: 'proportion_template' };
    return { route: 'cartridge_probe', reason: 'proportion_template' };
  }

  if (shouldRouteProductiveToTutor(studentMove, message, turnContext, req, session)) {
    return { route: 'tutor_llm', reason: 'productive_math' };
  }

  if (turnContext.attempt?.level === 'partial') {
    if (llmPrimary) {
      return { route: 'tutor_llm', reason: turnContext.attempt.kind || 'partial' };
    }
    return { route: 'micro_gap', reason: turnContext.attempt.kind || 'partial' };
  }

  return { route: 'cartridge_probe', reason: 'template_or_interceptor' };
}
