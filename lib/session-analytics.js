import { createHash } from 'node:crypto';
import { acceptedSolutionCompletion, acceptedSolutionCompletionProvenance, isLessonComplete, snapshotSolutionCompletion } from './solution-completion.js';
import { pick, pickArray } from './i18n.js';
import {
  computeConceptsPerTurn,
  computeTutorQuestionRatio,
  idleRatioStatus,
  isDesyncReply,
  maxIdleStreakStatus,
  tutorReplyHasQuestion,
} from './session-metrics.js';

export function createSessionAnalytics() {
  return {
    startedAt: new Date().toISOString(),
    turns: 0,
    productiveTurns: 0,
    idleTurns: 0,
    currentIdleStreak: 0,
    maxIdleStreak: 0,
    lastConceptDelta: 0,
    lastMode: null,
    modeCounts: {},
    completionTurn: null,
    misconceptions: 0,
    tutorUncertainty: 0,
    tutorUncertaintyStreak: 0,
    scaffolds: 0,
    scaffoldMaxTier: 0,
    engagementTriggers: 0,
    desyncEvents: 0,
    leakageRedactions: 0,
    tutorQuestions: 0,
    tutorTurns: 0,
    conceptsAdvancedTotal: 0,
    usageTotals: { prompt_tokens: 0, completion_tokens: 0, total_tokens: 0 },
    lastTurnFlags: { desync: false, scaffold_level: null },
    pendingTurnFlags: { scaffold_level: null },
    events: [],
  };
}

export function ensureSessionAnalytics(session) {
  if (!session.analytics || typeof session.analytics !== 'object') {
    session.analytics = createSessionAnalytics();
  }
  const a = session.analytics;
  if (!a.modeCounts || typeof a.modeCounts !== 'object') a.modeCounts = {};
  if (!Array.isArray(a.events)) a.events = [];
  if (!a.usageTotals || typeof a.usageTotals !== 'object') {
    a.usageTotals = { prompt_tokens: 0, completion_tokens: 0, total_tokens: 0 };
  }
  if (!a.lastTurnFlags || typeof a.lastTurnFlags !== 'object') {
    a.lastTurnFlags = { desync: false, scaffold_level: null };
  }
  if (!a.pendingTurnFlags || typeof a.pendingTurnFlags !== 'object') {
    a.pendingTurnFlags = { scaffold_level: null };
  }
  return a;
}

export function appendInsightEvent(session, event) {
  const a = ensureSessionAnalytics(session);
  const turn = event.turn ?? (a.turns || 0);
  const { turn: _ignored, ...payload } = event;
  a.events.push({ turn, ...payload });
  if (a.events.length > 120) a.events = a.events.slice(-120);
}

export function nextSessionTurn(session) {
  return (ensureSessionAnalytics(session).turns || 0) + 1;
}

const LEARNER_QUESTION_LIFECYCLE = 'maestro.learner-question-lifecycle.v1';

function lifecycleShape(value) {
  return value?.schema === LEARNER_QUESTION_LIFECYCLE
    && Array.isArray(value.origins) && Array.isArray(value.resolutions)
    && typeof value.legacyPendingUnknown === 'boolean';
}

/** Private lifecycle state; analytics events expose only origin turn/source. */
export function ensureLearnerQuestionLifecycle(session) {
  if (!lifecycleShape(session.learnerQuestionLifecycle)) {
    session.learnerQuestionLifecycle = {
      schema: LEARNER_QUESTION_LIFECYCLE, origins: [], resolutions: [],
      legacyPendingUnknown: session.openConcernPending === true,
    };
  }
  return session.learnerQuestionLifecycle;
}

function originResolved(session, origin, lifecycle) {
  return lifecycle.resolutions.some(item => Number(item.origin_turn) === Number(origin.turn)
    && item.source_id === origin.source_id);
}

export function pendingLearnerQuestions(session) {
  const lifecycle = ensureLearnerQuestionLifecycle(session);
  return lifecycle.origins.filter(origin => typeof origin.question === 'string'
    && origin.question.trim() && origin.source_id === 'learner.open_concern'
    && Number.isInteger(Number(origin.turn)) && Number(origin.turn) > 0
    && !originResolved(session, origin, lifecycle))
    .sort((a, b) => Number(a.turn) - Number(b.turn));
}

export function projectLearnerQuestionPending(session) {
  const lifecycle = ensureLearnerQuestionLifecycle(session);
  session.openConcernPending = lifecycle.legacyPendingUnknown || pendingLearnerQuestions(session).length > 0;
  return session.openConcernPending;
}

export function markLegacyLearnerQuestionPending(session, pending = true) {
  const lifecycle = ensureLearnerQuestionLifecycle(session);
  if (pending && !pendingLearnerQuestions(session).length) lifecycle.legacyPendingUnknown = true;
  else if (!pendingLearnerQuestions(session).length) lifecycle.legacyPendingUnknown = false;
  return projectLearnerQuestionPending(session);
}

export function recordLearnerQuestionOrigin(session, { turn = nextSessionTurn(session), question, source_id = 'learner.open_concern' } = {}) {
  const lifecycle = ensureLearnerQuestionLifecycle(session);
  const originTurn = Number(turn);
  const text = typeof question === 'string' ? question : '';
  if (source_id !== 'learner.open_concern' || !Number.isInteger(originTurn) || originTurn < 1 || !text.trim()) {
    return null;
  }
  if (lifecycle.origins.some(item => Number(item.turn) === originTurn && item.source_id === source_id)) {
    return lifecycle.origins.find(item => Number(item.turn) === originTurn && item.source_id === source_id);
  }
  appendInsightEvent(session, { turn: originTurn, type: 'learner_question_open', source_id });
  const origin = { turn: originTurn, source_id, question: text };
  lifecycle.origins.push(origin);
  projectLearnerQuestionPending(session);
  return origin;
}

/** Resolve only when the existing confirmation applies to one identified question. */
export function resolveLearnerQuestion(session, { turn = nextSessionTurn(session), basis = 'explicit_learner_confirmation' } = {}) {
  const lifecycle = ensureLearnerQuestionLifecycle(session);
  const pending = pendingLearnerQuestions(session);
  if (pending.length === 0 && lifecycle.legacyPendingUnknown) {
    lifecycle.legacyPendingUnknown = false;
    projectLearnerQuestionPending(session);
    return true;
  }
  if (pending.length !== 1) return false;
  const origin = pending[0];
  lifecycle.resolutions.push({ origin_turn: Number(origin.turn), source_id: origin.source_id,
    turn: Number(turn), basis });
  appendInsightEvent(session, { turn: Number(turn), type: 'learner_question_resolved',
    origin_turn: Number(origin.turn), source_id: origin.source_id });
  projectLearnerQuestionPending(session);
  return true;
}

/** Private lifecycle state owns identity; diagnostic events may rotate independently. */
export function restoreLearnerQuestionLifecycle(session, candidate) {
  const fallbackLegacy = session.openConcernPending === true;
  const origins = candidate?.origins;
  const originValid = origin => Boolean(origin && typeof origin === 'object' && !Array.isArray(origin)
    && typeof origin.question === 'string' && origin.question.trim()
    && origin.source_id === 'learner.open_concern' && Number.isInteger(origin.turn) && origin.turn > 0);
  const resolutionValid = item => Boolean(item && typeof item === 'object' && !Array.isArray(item)
    && Number.isInteger(item.origin_turn) && item.origin_turn > 0
    && item.source_id === 'learner.open_concern' && Number.isInteger(item.turn)
    && item.turn > item.origin_turn && item.basis === 'explicit_learner_confirmation');
  const valid = lifecycleShape(candidate) && origins.every(originValid)
    && new Set(origins.map(origin => origin.turn)).size === origins.length
    && candidate.resolutions.every(resolutionValid)
    && new Set(candidate.resolutions.map(item => item.origin_turn)).size === candidate.resolutions.length
    && candidate.resolutions.every(item => origins.some(origin => origin.turn === item.origin_turn
      && origin.source_id === item.source_id));
  const hasPendingOrigins = valid && origins.some(origin => !candidate.resolutions.some(item =>
    Number(item.origin_turn) === Number(origin.turn) && item.source_id === origin.source_id));
  const projectionMatchesSnapshot = valid && (candidate.legacyPendingUnknown || hasPendingOrigins) === fallbackLegacy;
  session.learnerQuestionLifecycle = valid && projectionMatchesSnapshot
    ? { schema: LEARNER_QUESTION_LIFECYCLE, origins: origins.map(origin => ({
      turn: Number(origin.turn), source_id: origin.source_id, question: origin.question,
    })), resolutions: candidate.resolutions.map(item => ({ ...item })),
      legacyPendingUnknown: candidate.legacyPendingUnknown }
    : { schema: LEARNER_QUESTION_LIFECYCLE, origins: [], resolutions: [], legacyPendingUnknown: fallbackLegacy };
  projectLearnerQuestionPending(session);
  return valid && projectionMatchesSnapshot;
}

/** Return unanswered concern turns before a proposed reply turn.
 * A later reply may close the one open concern, but multiple concurrent
 * concerns remain ambiguous and are deliberately not auto-cleared. */
export function outstandingOpenConcernTurns(session, beforeTurn = Number.POSITIVE_INFINITY) {
  const events = ensureSessionAnalytics(session).events || [];
  const unavailableSources = new Set(['completion.open_concern.unresolved', 'recovery.open_concern.guard_rejected',
    'recovery.open_concern.repeat', 'recovery.student_question.guard_rejected']);
  const rejectedSources = new Set(['recovery.open_concern.guard_rejected', 'recovery.open_concern.repeat',
    'recovery.student_question.guard_rejected']);
  const deliveredReply = event => event.type === 'teaching_support'
    && (event.source_id === 'completion.open_concern.tutor'
      || String(event.source_id || '').startsWith('completion.concern.')
      || /\.completion_concern_tutor$/.test(String(event.source_id || '')));
  const ordered = events.map((event, index) => ({ event, index }))
    .filter(({ event }) => Number.isFinite(Number(event.turn)) && event.turn < beforeTurn)
    .sort((a, b) => a.event.turn - b.event.turn || a.index - b.index);
  const rejectedTurns = new Set(ordered.filter(({ event }) => event.type === 'teaching_support'
    && rejectedSources.has(event.source_id)).map(({ event }) => event.turn));
  const pending = [];
  for (const { event } of ordered) {
    if (event.type === 'concern_resolution'
      && event.source_id === 'learner.confirmed_concern_resolution') {
      if (pending.length === 1 && pending[0] < event.turn) pending.pop();
      continue;
    }
    if (event.type !== 'teaching_support') continue;
    if (unavailableSources.has(event.source_id)) {
      if (!pending.includes(event.turn)) pending.push(event.turn);
      continue;
    }
    if (!deliveredReply(event) || rejectedTurns.has(event.turn)) continue;
    // Without a stable concern ID, one later response may resolve only a single
    // outstanding concern. If several are open, preserve them for tutor review.
    if (pending.length === 1 && pending[0] < event.turn) pending.pop();
  }
  return pending;
}

export function recordConceptLitInsight(session, conceptId, { sourceTurn = null } = {}) {
  const source = Number.isInteger(sourceTurn) && sourceTurn > 0 ? sourceTurn : null;
  appendInsightEvent(session, {
    turn: nextSessionTurn(session),
    type: 'concept_lit',
    concept_id: conceptId,
    ...(source ? { source_turn: source } : {}),
  });
}

export function recordMisconceptionInsight(session, { conceptId, misconceptionKey }) {
  const a = ensureSessionAnalytics(session);
  a.misconceptions++;
  appendInsightEvent(session, {
    turn: nextSessionTurn(session),
    type: 'misconception',
    concept_id: conceptId || null,
    misconception_key: misconceptionKey || null,
  });
}

export function recordScaffoldInsight(session, conceptId, level) {
  const a = ensureSessionAnalytics(session);
  const tier = Math.max(1, Math.min(3, Number(level) || 1));
  a.scaffolds++;
  a.scaffoldMaxTier = Math.max(a.scaffoldMaxTier || 0, tier);
  a.pendingTurnFlags.scaffold_level = tier;
  appendInsightEvent(session, {
    turn: nextSessionTurn(session),
    type: 'scaffold',
    concept_id: conceptId || null,
    scaffold_level: tier,
  });
}

export function recordEngagementInsight(session) {
  const a = ensureSessionAnalytics(session);
  a.engagementTriggers++;
  appendInsightEvent(session, { turn: nextSessionTurn(session), type: 'engagement' });
}

/**
 * Expose only the source-owned numeric outcomes of an already accepted route.
 * This is deliberately not a method-mastery projection: graph states remain
 * literal, and a numeric validator is never shown without its revalidated
 * learner-owned route receipt.
 */
function verifiedSolutionResults(session, cart, locale) {
  const receipt = acceptedSolutionCompletion(cart, session);
  if (!receipt) return { accepted: false, completion: null, results: [] };
  const route = (cart?.solution_routes || []).find(item => item.id === receipt.route_id);
  const requirements = route?.evidence_requirements;
  if (!Array.isArray(requirements) || !requirements.length) {
    return { accepted: false, completion: null, results: [] };
  }
  const requirementTypes = [...new Set(requirements.map(item => item?.type))];
  const evidenceType = requirementTypes.length === 1 && requirementTypes[0] === 'concept_numeric_result'
    ? 'numeric_results'
    : (requirementTypes.length === 1 && requirementTypes[0] === 'expression_equivalence'
      ? 'algebraic_equivalence'
      : 'declared_route');
  const completion = {
    status: 'verified',
    route_id: receipt.route_id,
    route_label: pick(route?.label, locale).value || pick(route?.label, 'en').value || receipt.route_id,
    evidence_type: evidenceType,
    requirement_count: requirements.length,
  };
  const provenance = acceptedSolutionCompletionProvenance(cart, session);
  if (provenance) {
    completion.original_turn = provenance.original_turn;
    completion.accepted_at = provenance.accepted_at;
    completion.proof_sha256 = provenance.proof_sha256;
    completion.contract_sha256 = provenance.contract_sha256;
    completion.source_sha256 = provenance.source_sha256;
  }
  if (evidenceType !== 'numeric_results') {
    return { accepted: true, completion, results: [] };
  }
  const seen = new Set();
  const results = requirements.flatMap(requirement => {
    const conceptId = requirement.concept_id;
    const validation = cart?.concepts?.[conceptId]?.numeric_validation;
    const quantityLabel = pickArray(validation?.required_keywords, locale).value?.[0];
    if (seen.has(conceptId) || !Number.isFinite(Number(validation?.expected)) || !quantityLabel) return [];
    seen.add(conceptId);
    return [{ concept_id: conceptId, quantity_label: quantityLabel }];
  });
  return results.length === requirements.length
    ? { accepted: true, completion, results }
    : { accepted: false, completion: null, results: [] };
}

/** Describe recorded evidence, not inferred ability or learning causality.
 * Existing content-free events retain their turn/concept identity on resume. */
export function buildTutorDebrief(session, cart, locale = 'en') {
  const events = ensureSessionAnalytics(session).events || [];
  const concepts = cart?.concepts || {};
  const label = id => pick(concepts[id]?.description, locale).value || id;
  // These source IDs are event outcomes, not question-specific teaching rules.
  // An unavailable explanation must never become evidence of supplied help.
  const rejectedConcernTurns = new Set(events.filter(event => event.type === 'teaching_support'
    && ['recovery.open_concern.guard_rejected', 'recovery.open_concern.repeat',
      'recovery.student_question.guard_rejected'].includes(event.source_id))
    .map(event => event.turn));
  const deliveredConcernReplies = events.filter(event => event.type === 'teaching_support'
    && (event.source_id === 'completion.open_concern.tutor'
      || String(event.source_id || '').startsWith('completion.concern.')
      || /\.completion_concern_tutor$/.test(String(event.source_id || ''))
      // A later authored route explanation is visible teaching support too.
      // Report its chronology without assuming it answered the earlier concern.
      || /^solution_routes\.[a-z0-9_]+\.teaching_explanation$/i.test(String(event.source_id || '')))
    && !rejectedConcernTurns.has(event.turn));
  const concernResolutions = events.filter(event => event.type === 'concern_resolution'
    && event.source_id === 'learner.confirmed_concern_resolution');
  const learnerResolutionAfter = event => concernResolutions.find(resolution =>
    Number(resolution.turn) > Number(event.turn));
  const unavailable = events.filter(event => event.type === 'teaching_support'
    && ['completion.open_concern.unresolved', 'recovery.support_exhausted', 'recovery.open_concern.repeat',
      'recovery.open_concern.guard_rejected', 'recovery.student_question.guard_rejected'].includes(event.source_id)
    && !learnerResolutionAfter(event));
  const difficulties = events.filter(event => event.type === 'misconception' && concepts[event.concept_id]);
  const difficultyIds = [...new Set(difficulties.map(event => event.concept_id))];
  const supports = events.filter(event => !unavailable.includes(event)
    && !(String(event.source_id || '').startsWith('completion.concern.')
      && rejectedConcernTurns.has(event.turn))
    && ((event.type === 'scaffold'
    && event.concept_id && concepts[event.concept_id])
    || (event.type === 'teaching_support' && event.source_id)));
  const supportLabel = event => {
    if (event.source_id === 'completion.open_concern.tutor'
      || String(event.source_id || '').startsWith('completion.concern.')
      || /\.completion_concern_tutor$/.test(String(event.source_id || ''))) {
      const learnerResolution = learnerResolutionAfter(event);
      if (learnerResolution) return locale === 'fr'
        ? `Réponse du tuteur fournie; l’élève a indiqué que la question était résolue au tour ${learnerResolution.turn} (non vérifié indépendamment).`
        : `Tutor response delivered; learner indicated the concern was resolved at turn ${learnerResolution.turn} (not independently verified).`;
      return locale === 'fr'
        ? 'Réponse du tuteur fournie; compréhension non confirmée'
        : 'Tutor response delivered; understanding not confirmed';
    }
    if (concepts[event.concept_id]) return label(event.concept_id);
    const routeId = /^solution_routes\.([a-z0-9_]+)\./.exec(event.source_id || '')?.[1];
    const route = cart.solution_routes?.find(item => item.id === routeId);
    return pick(route?.label, locale).value || (locale === 'fr' ? 'Explication fournie' : 'Explanation supplied');
  };
  // A LIT transition records graph progress only. It does not identify which
  // authored method or route the learner used, so keep it separate from
  // independently witnessed method demonstrations.
  const graphProgress = Object.entries(session.conceptStates || {})
    .filter(([id, state]) => state === 'LIT' && concepts[id])
    .map(([id]) => {
      const proof = events.find(event => event.type === 'concept_lit' && event.concept_id === id);
      const applicationTurn = Number.isInteger(proof?.turn) && proof.turn > 0 ? proof.turn : null;
      const sourceTurn = Number.isInteger(proof?.source_turn) && proof.source_turn > 0
        && applicationTurn !== null && proof.source_turn <= applicationTurn
        ? proof.source_turn : null;
      const priorSupport = proof && sourceTurn !== null ? supports.filter(event => {
        if (event.type === 'misconception' || event.concept_id !== id) return false;
        const supportTurn = Number(event.turn);
        // Learner evidence originates before that turn's Tutor response. A
        // later application event must not make same-turn support look causal.
        return Number.isFinite(supportTurn) && supportTurn < sourceTurn;
      }) : [];
      return { concept_id: id, description: label(id), turn: sourceTurn,
        source_turn: sourceTurn, application_turn: proof?.turn ?? null,
        support_status: sourceTurn === null ? 'progress_origin_unverified'
          : priorSupport.length ? 'progress_after_logged_support' : 'progress_without_prior_logged_support' };
    });
  const solutionResults = verifiedSolutionResults(session, cart, locale);
  const support = supports.map(event => {
    const subsequent = graphProgress.find(item => item.concept_id === event.concept_id
      && item.turn !== null && item.turn > event.turn);
      const concernResolution = String(event.source_id || '').startsWith('completion.concern.')
        || event.source_id === 'completion.open_concern.tutor'
        ? learnerResolutionAfter(event) : null;
      const routeId = event.route_id || /^solution_routes\.([a-z0-9_]+)\./
        .exec(String(event.source_id || event.authored_source_id || ''))?.[1];
      const routeEvidence = solutionResults.completion && routeId === solutionResults.completion.route_id
        ? events.find(candidate => candidate.type === 'verified_solution_completion'
          && Number(candidate.turn) === Number(solutionResults.completion.original_turn)
          && Number(candidate.turn) > Number(event.turn)
          && candidate.route_id === routeId
          && candidate.source_sha256 === solutionResults.completion.source_sha256
          && candidate.contract_sha256 === solutionResults.completion.contract_sha256
          && candidate.proof_sha256 === solutionResults.completion.proof_sha256
          && candidate.source_sha256 === event.source_sha256
          && candidate.contract_sha256 === event.contract_sha256)
        : null;
      const subsequentEvidenceTurn = Math.max(
        Number.isFinite(Number(subsequent?.turn)) ? Number(subsequent.turn) : -Infinity,
        Number.isFinite(Number(routeEvidence?.turn)) ? Number(routeEvidence.turn) : -Infinity,
      );
      return { concept_id: event.concept_id, description: supportLabel(event), source_id: event.source_id || null,
        ...(event.authored_source_id ? { authored_source_id: event.authored_source_id } : {}),
        turn: event.turn, type: event.type, scaffold_level: event.scaffold_level ?? null,
        ...(concernResolution ? { resolution_status: 'learner_indicated_resolved_not_independently_verified',
          learner_resolution_turn: concernResolution.turn } : {}),
        subsequent_evidence_turn: Number.isFinite(subsequentEvidenceTurn) ? subsequentEvidenceTurn : null,
        subsequent_evidence_application_turn: Number.isFinite(Number(subsequent?.application_turn))
          ? Number(subsequent.application_turn) : null,
        ...(routeEvidence ? { subsequent_solution_evidence_turn: routeEvidence.turn } : {}),
        ...(routeId && solutionResults.completion && !event.source_sha256
          ? { subsequent_solution_evidence_status: 'help_source_unconfirmed' } : {}) };
  });
  const observedMathErrors = events.filter(event => event.type === 'observed_math_error').map(event => {
    const route = cart.solution_routes?.find(item => item.id === event.route_id);
    const currentHash = route?.source_expression
      ? createHash('sha256').update(String(route.source_expression)).digest('hex') : null;
    const linkedSupport = events.some(candidate => candidate.type === 'teaching_support'
      && Number(candidate.turn) === Number(event.turn)
      && candidate.addresses_claim_ids?.includes(event.claim_id));
    return { claim_id: event.claim_id, route_id: event.route_id || null,
      source_id: event.source_id || null, source_sha256: event.source_sha256 || null,
      turn: event.turn ?? null, raw_start: event.raw_start ?? null, raw_end: event.raw_end ?? null,
      reason: event.reason || 'unknown', witness: event.witness || null,
      attribution_status: currentHash && currentHash === event.source_sha256
        ? 'source_current' : 'source_changed_unconfirmed', assistance_status: linkedSupport ? 'delivered' : 'not_linked' };
  });
  const supportedIds = [...new Set(support.map(item => item.concept_id).filter(id => concepts[id]))];
  const untouched = Object.entries(session.conceptStates || {})
    .filter(([id, state]) => state !== 'LIT' && concepts[id] && !supportedIds.includes(id) && !difficultyIds.includes(id))
    .map(([id]) => ({ concept_id: id, description: label(id) }));
  const unassessed = Object.keys(concepts).map(id => ({ concept_id: id,
    description: locale === 'fr'
      ? `Méthode précise non consignée : ${label(id)}`
      : `Specific method not recorded: ${label(id)}`,
    reason: 'method_evidence_not_recorded' }));
  // A complete accepted route records a solution, but does not make
  // untouched authored methods learner weaknesses. Only logged support has a
  // grounded follow-up in that case.
  //
  // Support that arrives at or after the learner's own evidence does not cast
  // doubt on that evidence. Re-testing a skill the learner already demonstrated
  // unaided would report help that never preceded the work, so a post-support
  // independence check is grounded only when the support came first, or when the
  // concept still has no evidence at all. `support_status` already draws this
  // distinction; follow-up must agree with it rather than flag every touched id.
  const needsIndependenceCheck = id => {
    const shown = graphProgress.find(item => item.concept_id === id);
    if (!shown) return true;
    return shown.support_status === 'progress_after_logged_support';
  };
  const groundedSupportedIds = [...new Set([...supportedIds.filter(needsIndependenceCheck),
    ...difficultyIds.filter(id => session.conceptStates?.[id] !== 'LIT')])];
  const followUpIds = groundedSupportedIds.length
    ? groundedSupportedIds
    : (solutionResults.accepted ? [] : untouched.slice(0, 2).map(item => item.concept_id));
  const unresolvedSupport = [
    ...[...new Set([...supportedIds, ...difficultyIds])].filter(id => session.conceptStates?.[id] !== 'LIT')
      .map(id => ({ concept_id: id, description: label(id) })),
      ...unavailable.map(event => {
        // Preserve the historical limitation. If a later accepted concern reply
        // exists, report that chronology without claiming it answered this exact
        // concern or proved that the learner understood it.
        const subsequentTutorResponse = event.source_id === 'completion.open_concern.unresolved'
          ? deliveredConcernReplies.find(reply => reply.turn > event.turn)
          : null;
        // Later work is not proof that an earlier question was answered. Retain
        // the limitation, but distinguish it from a skill still lacking evidence.
        const laterProof = event.source_id === 'recovery.support_exhausted'
          && session.conceptStates?.[event.concept_id] === 'LIT'
          && events.find(proof => proof.type === 'concept_lit'
            && proof.concept_id === event.concept_id && proof.turn > event.turn);
        return {
      concept_id: event.concept_id || null,
      description: event.source_id === 'completion.open_concern.unresolved'
        ? (subsequentTutorResponse
          ? (locale === 'fr'
            ? `Aucune réponse étayée à la question au tour ${event.turn}; une réponse du tuteur a été fournie plus tard (tour ${subsequentTutorResponse.turn}). Vérifier si elle répondait à la question; compréhension non confirmée.`
            : `No supported reply to the question at turn ${event.turn}; a tutor response was delivered later (turn ${subsequentTutorResponse.turn}). Check whether it addressed the question; understanding is unconfirmed.`)
          : (locale === 'fr' ? 'Question de l’élève non résolue à la fin' : 'Learner question unresolved at completion'))
        : event.source_id === 'recovery.open_concern.repeat'
          ? (locale === 'fr'
            ? 'Question de l’élève restée ouverte après une réponse répétée'
            : 'Learner question remained open after a repeated response')
        : ['recovery.open_concern.guard_rejected', 'recovery.student_question.guard_rejected'].includes(event.source_id)
          ? (locale === 'fr'
            ? 'La réponse à la question de l’élève n’a pas passé la validation; la question reste à revoir'
            : 'The tutor answer to the learner question did not pass validation; the question remains for review')
        : (locale === 'fr' ? 'MAESTRO ne disposait plus d’aide vérifiée' : 'MAESTRO had no further verified help')
            + (concepts[event.concept_id] ? `: ${label(event.concept_id)}` : '')
            + (laterProof ? (locale === 'fr'
              ? ' — travail démontré plus tard; la limite de l’aide reste consignée'
              : ' — work demonstrated later; the earlier support limitation remains recorded') : ''),
      source_id: event.source_id,
      turn: event.turn ?? null,
        reason: 'tutor_support_unavailable',
        ...(subsequentTutorResponse ? { subsequent_tutor_response_turn: subsequentTutorResponse.turn } : {}),
        ...(laterProof ? { subsequent_evidence_turn: laterProof.turn } : {}),
      }; }),
  ];
  // A delivered response is not evidence that an explicit learner concern was
  // resolved. Keep that outcome visible even when every graph concept is LIT.
  // The reply/source reference lets a tutor inspect the exact support without
  // treating it as a weakness or claiming the learner understood it.
  if (session?.openConcernPending === true) {
    const latestConcernReply = [...deliveredConcernReplies].reverse()[0] || null;
    unresolvedSupport.push({
      concept_id: null,
      description: latestConcernReply
        ? (locale === 'fr'
          ? 'La question de l’élève reste ouverte; une réponse a été donnée, mais sa résolution et sa compréhension ne sont pas confirmées.'
          : 'The learner’s question remains open; a tutor response was delivered, but resolution and understanding are unconfirmed.')
        : (locale === 'fr'
          ? 'La question de l’élève reste ouverte; aucune réponse acceptée n’est consignée.'
          : 'The learner’s question remains open; no accepted response is recorded.'),
      source_id: latestConcernReply?.source_id || 'completion.open_concern.pending',
      ...(latestConcernReply?.authored_source_id
        ? { authored_source_id: latestConcernReply.authored_source_id } : {}),
      turn: latestConcernReply?.turn ?? null,
      reason: 'concern_outcome_unconfirmed',
    });
  }
  return {
    demonstrated: [],
    graph_progress: graphProgress,
    solution_completion: solutionResults.completion,
    verified_solution_results: solutionResults.results,
    support,
    observed_math_errors: observedMathErrors,
    unassessed,
    unresolved_support: unresolvedSupport,
    follow_up: followUpIds.map(id => ({ concept_id: id, description: label(id),
      reason: supportedIds.includes(id) ? 'check_independent_application_after_support'
        : (difficultyIds.includes(id) ? 'observed_difficulty_needs_check' : 'not_assessed_in_this_lesson') })),
    interpretation_uncertainty_count: ensureSessionAnalytics(session).tutorUncertainty || 0,
    coverage: 'recorded_events_only_not_causal_or_exhaustive',
  };
}

export function buildSessionAnalytics(session, {
  cart = null,
  locale = 'en',
  activeConcept = { id: null, description: null },
  litCount = 0,
  pendingEvidenceCount = 0,
  totalConcepts = 0,
} = {}) {
  const a = ensureSessionAnalytics(session);
  const total = Number(totalConcepts) || 0;
  const lit = Number(litCount) || 0;
  const turns = a.turns || 0;
  const idle = a.idleTurns || 0;
  const completed = isLessonComplete(cart, { ...session, litCount: lit, totalConcepts: total });
  const route = cart ? acceptedSolutionCompletion(cart, session) : null;
  const solutionResults = route ? verifiedSolutionResults(session, cart, locale) : { accepted: false, completion: null, results: [] };

  return {
    ...(cart?.concepts ? { tutor_debrief: buildTutorDebrief(session, cart, locale) } : {}),
    ...(route ? { solution: {
      completed: true,
      route_id: route.route_id,
      completion_turn: solutionResults.completion.original_turn ?? null,
      unassessed_concepts: Object.keys(session.conceptStates || {}).filter(id => session.conceptStates[id] !== 'LIT'),
    } } : {}),
    started_at: a.startedAt,
    elapsed_seconds: Math.max(0, Math.round((Date.now() - Date.parse(a.startedAt)) / 1000)),
    mastery: {
      evidence_scope: 'recorded_progress_not_verified_conceptual_understanding',
      lit,
      total,
      percent: total ? Math.round((lit / total) * 100) : 0,
      // Completion is projected from the shared owner; graph counts remain recorded progress.
      completed,
      completion_turn: !completed || (route && lit < total) ? null : a.completionTurn,
      active_concept_id: route ? null : activeConcept.id || null,
      active_concept_description: route ? null : activeConcept.description || null,
      pending_evidence_count: route ? 0 : Number(pendingEvidenceCount) || 0,
      last_concept_delta: a.lastConceptDelta || 0,
    },
    turns: {
      student: turns,
      productive: a.productiveTurns || 0,
      idle,
      idle_ratio: turns ? Number((idle / turns).toFixed(3)) : 0,
      current_idle_streak: a.currentIdleStreak || 0,
      max_idle_streak: a.maxIdleStreak || 0,
      turns_per_lit_concept: lit ? Number((turns / lit).toFixed(2)) : null,
    },
    modes: {
      current: a.lastMode,
      counts: { ...a.modeCounts },
    },
    interventions: {
      misconceptions: a.misconceptions || 0,
      tutor_uncertainty: a.tutorUncertainty || 0,
      tutor_uncertainty_streak: a.tutorUncertaintyStreak || 0,
      scaffolds: a.scaffolds || 0,
      scaffold_max_tier: a.scaffoldMaxTier || 0,
      engagement_triggers: a.engagementTriggers || 0,
    },
    quality: {
      concepts_per_turn: computeConceptsPerTurn(lit, turns),
      tutor_question_ratio: computeTutorQuestionRatio(a.tutorQuestions, a.tutorTurns),
      desync_events: a.desyncEvents || 0,
      leakage_redactions: a.leakageRedactions || 0,
      idle_ratio_status: idleRatioStatus(turns ? idle / turns : 0),
      max_idle_streak_status: maxIdleStreakStatus(a.maxIdleStreak || 0),
    },
    usage_totals: { ...a.usageTotals },
    last_turn_flags: { ...a.lastTurnFlags },
  };
}

function sanitizeInsightEvent(event = {}) {
  const allowed = [
    'turn',
    'type',
    'concept_id',
    'mode',
    'delta',
    'scaffold_level',
    'misconception_key',
    'source_id',
    'source_turn',
    'authored_source_id',
    'claim_id',
    'route_id',
    'source_sha256',
    'contract_sha256',
    'proof_sha256',
    'raw_start',
    'raw_end',
    'reason',
    'witness',
    'addresses_claim_ids',
  ];
  const safe = {};
  for (const key of allowed) {
    if (event[key] !== undefined) safe[key] = event[key];
  }
  return safe;
}

function summarizeConceptStates(conceptStates = {}) {
  const counts = { LIT: 0, BLOCKED: 0, UNLIT: 0 };
  for (const state of Object.values(conceptStates || {})) {
    if (counts[state] == null) counts[state] = 0;
    counts[state]++;
  }
  return counts;
}

export function buildSessionInsightSnapshot(session, {
  sessionId,
  cartridgeId,
  cart = null,
  completionCart = null,
  locale = 'en',
  studentId = null,
  studentLabel = null,
  source = 'session_export',
  version = null,
  timestamp = new Date().toISOString(),
  activeConcept = { id: null, description: null },
  pendingEvidenceCount = 0,
  totalConcepts = null,
} = {}) {
  const conceptStates = { ...(session?.conceptStates || {}) };
  const total = totalConcepts ?? session?.totalConcepts ?? Object.keys(conceptStates).length;
  const lit = Number(session?.litCount) || 0;
  const analytics = buildSessionAnalytics(session, {
    cart: completionCart || cart,
    locale,
    activeConcept,
    litCount: lit,
    pendingEvidenceCount,
    totalConcepts: total,
  });
  const completionOwnerCart = completionCart || cart;
  const completionSession = { ...session, litCount: lit, totalConcepts: Number(total) || 0 };
  const completed = analytics.mastery.completed === true;
  const solutionCompletion = acceptedSolutionCompletion(completionOwnerCart, session);
  const solutionSnapshot = solutionCompletion ? snapshotSolutionCompletion(completionOwnerCart, session) : null;
  const hasUnansweredConcern = session?.openConcernPending === true;
  const sessionComplete = isLessonComplete(completionOwnerCart, completionSession);

  return {
    schema: 'maestro-session-insight-v1',
    session_id: sessionId,
    cartridge_id: cartridgeId,
    student_id: studentId || null,
    student_label: studentLabel || null,
    source,
    exported_at: timestamp,
    completed_at: sessionComplete
      ? (solutionSnapshot ? (solutionSnapshot.provenance?.accepted_at || null) : timestamp) : null,
    session_complete: sessionComplete,
    open_concern_pending: hasUnansweredConcern,
    ...(solutionCompletion ? { solution_completion: solutionSnapshot } : {}),
    meta: {
      locale,
      ...(version ? { version } : {}),
      ...(cart?.level ? { level: cart.level } : {}),
      ...(cart?.question_title ? { cartridge_title: cart.question_title } : {}),
      ...(cart?.concept_tag ? { concept_tag: cart.concept_tag } : {}),
    },
    analytics,
    concept_states: conceptStates,
    concept_states_summary: summarizeConceptStates(conceptStates),
    mastery_summary: {
      lit,
      total,
      percent: analytics.mastery.percent,
      completed,
      completion_turn: analytics.mastery.completion_turn,
    },
    modes_summary: { ...analytics.modes.counts },
    events: (ensureSessionAnalytics(session).events || []).map(sanitizeInsightEvent),
  };
}

export function recordSessionTurn(session, {
  completed,
  conceptDelta,
  leakageRedacted,
  mode,
  usage,
  visibleReply,
  moveClass = null,
  acknowledgementSupported = false,
}) {
  const a = ensureSessionAnalytics(session);
  const delta = Math.max(0, Number(conceptDelta) || 0);
  const modeKey = mode || 'unknown';
  const allLit = completed === true;
  const productiveMove = ['productive', 'guided_step', 'answer_pick'].includes(moveClass);
  const idleMove = moveClass === 'idle' || moveClass === 'distress' || moveClass === 'quit';
  a.turns++;
  a.lastConceptDelta = delta;
  a.lastMode = modeKey;
  if (modeKey === 'interpretation_clarification') {
    a.tutorUncertainty = (a.tutorUncertainty || 0) + 1;
    a.tutorUncertaintyStreak = (a.tutorUncertaintyStreak || 0) + 1;
    appendInsightEvent(session, { type: 'tutor_uncertainty', delta: 0 });
  } else a.tutorUncertaintyStreak = 0;
  a.modeCounts[modeKey] = (a.modeCounts[modeKey] || 0) + 1;
  a.lastTurnFlags = {
    desync: false,
    scaffold_level: a.pendingTurnFlags?.scaffold_level ?? null,
  };
  a.pendingTurnFlags = { scaffold_level: null };

  if (delta > 0) {
    a.productiveTurns++;
    a.currentIdleStreak = 0;
    a.conceptsAdvancedTotal = (a.conceptsAdvancedTotal || 0) + delta;
    appendInsightEvent(session, { type: 'concept_progress', delta });
  } else if (productiveMove) {
    a.productiveTurns++;
    a.currentIdleStreak = 0;
  } else if (idleMove || !moveClass) {
    a.idleTurns++;
    a.currentIdleStreak++;
    a.maxIdleStreak = Math.max(a.maxIdleStreak || 0, a.currentIdleStreak);
  } else {
    a.productiveTurns++;
    a.currentIdleStreak = 0;
  }

  if (visibleReply) {
    a.tutorTurns++;
    if (tutorReplyHasQuestion(visibleReply)) a.tutorQuestions++;
  }

  if (leakageRedacted) {
    a.leakageRedactions++;
    appendInsightEvent(session, { type: 'leakage_redaction' });
  }

  if (isDesyncReply(visibleReply, delta, allLit, acknowledgementSupported)) {
    a.desyncEvents++;
    a.lastTurnFlags.desync = true;
    appendInsightEvent(session, { type: 'desync', delta });
  }

  if (usage && typeof usage === 'object') {
    a.usageTotals.prompt_tokens += Number(usage.prompt_tokens) || 0;
    a.usageTotals.completion_tokens += Number(usage.completion_tokens) || 0;
    a.usageTotals.total_tokens += Number(usage.total_tokens) || 0;
  }

  appendInsightEvent(session, { type: 'mode', mode: modeKey, delta });

  if (completed && a.completionTurn == null) {
    a.completionTurn = a.turns;
  }
}
