import { createHash } from 'node:crypto';
import { acceptedAlgebraicResultFacts, acceptedSolutionCompletion, acceptedSolutionCompletionProvenance, isLessonComplete, snapshotSolutionCompletion } from './solution-completion.js';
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
    tutorQuestionRatioObserved: null,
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

export function isValidTutorQuestionCounts(questions, turns) {
  return Number.isInteger(questions) && questions >= 0 && Number.isInteger(turns) && turns >= 0
    && questions <= turns;
}

export function isValidTutorQuestionRatio(ratio) {
  return Number.isFinite(ratio) && ratio >= 0 && ratio <= 1;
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

const QUESTION_THREADS_SCHEMA = 'maestro.question-threads.v1';
const runtimeConcernDispositionOwner = new WeakMap();
const V1_QUESTION_LIFECYCLE = 'maestro.learner-question-lifecycle.v1';

function threadIdFor(origin) { return `learner.open_concern:${Number(origin.turn)}`; }

const SOURCE_FACT_FIELD_NAMES = [
  'source_relationship_id',
  'source_fact_sha256',
  'source_display_reference_status',
  'source_display_reference',
  'delivered_support_fact',
];
const SOURCE_FACT_OPTION_NAMES = {
  source_relationship_id: 'sourceRelationshipId',
  source_fact_sha256: 'sourceFactSha256',
  source_display_reference_status: 'sourceDisplayReferenceStatus',
  source_display_reference: 'sourceDisplayReference',
  delivered_support_fact: 'deliverySupportFact',
};

function copySourceFactFields(record = {}) {
  return Object.fromEntries(SOURCE_FACT_FIELD_NAMES
    .filter(key => Object.hasOwn(record, key))
    .map(key => [key, record[key]]));
}

function sourceFactFieldsFromOptions(options = {}) {
  return Object.fromEntries(SOURCE_FACT_FIELD_NAMES
    .filter(key => Object.hasOwn(options, SOURCE_FACT_OPTION_NAMES[key])
      && options[SOURCE_FACT_OPTION_NAMES[key]] !== undefined)
    .map(key => [key, options[SOURCE_FACT_OPTION_NAMES[key]]]));
}

export function ensureQuestionThreads(session) {
  const store = session.questionThreads;
  if (!store || store.schema !== QUESTION_THREADS_SCHEMA || !Array.isArray(store.threads)) {
    session.questionThreads = { schema: QUESTION_THREADS_SCHEMA, threads: [],
      confirmation_target_thread_id: null, legacy_pending_unknown: session.openConcernPending === true,
      unbound_deliveries: [], inquiry_interpretations: [] };
  }
  if (!Array.isArray(session.questionThreads.unbound_deliveries)) session.questionThreads.unbound_deliveries = [];
  if (!Array.isArray(session.questionThreads.inquiry_interpretations)) session.questionThreads.inquiry_interpretations = [];
  return session.questionThreads;
}

function isValidDeliveredSupportFact(fact, delivery = null) {
  // Legacy tutor deliveries preserve inquiry continuity without certifying a
  // source fact. Calls that assess source evidence still require the fact.
  if (delivery !== null && fact === undefined) return true;
  if (!fact || fact.schema !== 'maestro.delivered-support-fact.v1'
    || typeof fact.source_id !== 'string' || typeof fact.role !== 'string'
    || typeof fact.source_path !== 'string'
    || !/^[a-f0-9]{64}$/u.test(fact.source_sha256 || '')
    || !/^[a-f0-9]{64}$/u.test(fact.catalog_sha256 || '')
    || !['en', 'fr'].includes(fact.locale)
    || !/^[a-f0-9]{64}$/u.test(fact.text_sha256 || '')
    || typeof fact.text !== 'string' || createHash('sha256').update(fact.text).digest('hex') !== fact.text_sha256
    || !Number.isInteger(fact.turn)
    || !(fact.concept_id === null || (typeof fact.concept_id === 'string' && fact.concept_id.trim()))) return false;
  const { binding_sha256, ...payload } = fact;
  if (!/^[a-f0-9]{64}$/u.test(binding_sha256 || '')
    || binding_sha256 !== createHash('sha256').update(JSON.stringify(payload)).digest('hex')) return false;
  if (delivery === null) return true;
  if (!fact || fact.schema !== 'maestro.delivered-support-fact.v1'
    || typeof fact.source_id !== 'string' || fact.source_id !== delivery.authored_source_id
    || typeof fact.role !== 'string' || typeof fact.source_path !== 'string'
    || !/^[a-f0-9]{64}$/u.test(fact.source_sha256 || '')
    || !/^[a-f0-9]{64}$/u.test(fact.catalog_sha256 || '')
    || !['en', 'fr'].includes(fact.locale)
    || fact.text !== delivery.final_text || fact.text_sha256 !== delivery.content_sha256
    || fact.turn !== delivery.turn
    || !(fact.concept_id === null || (typeof fact.concept_id === 'string' && fact.concept_id.trim()))) return false;
  return true;
}

function hasBoundSupportFact(event) {
  const fact = event?.delivered_support_fact;
  return isValidDeliveredSupportFact(fact)
    && fact.turn === event.turn && fact.concept_id === (event.concept_id || null)
    && fact.source_id === (event.authored_source_id || event.source_id);
}

function isValidQuestionThreadDelivery(delivery, originTurn) {
  const supportedSource = delivery?.source_id === 'completion.concern.authored_selection'
    || delivery?.source_id === 'completion.open_concern.tutor'
    || /^solution_routes\.[a-z0-9_]+\.completion_concern_tutor$/.test(String(delivery?.source_id || ''));
  return Boolean(delivery && typeof delivery === 'object'
    && Number.isInteger(delivery.turn) && delivery.turn >= originTurn
    && supportedSource
    && typeof delivery.final_text === 'string' && delivery.final_text.trim()
    && /^[a-f0-9]{64}$/.test(delivery.content_sha256)
    && createHash('sha256').update(delivery.final_text).digest('hex') === delivery.content_sha256
    && isValidDeliveredSupportFact(delivery.delivered_support_fact, delivery));
}

/**
 * Canonical unresolved questions are returned by default. A current-teaching
 * view may omit one exact target only while the matching confirmation stage is
 * fresh; this read never commits or mutates lifecycle state.
 */
export function pendingLearnerQuestions(session, currentTeachingView = null) {
  const store = ensureQuestionThreads(session);
  const pending = store.threads.filter(thread => !thread.confirmation
    && thread.origin?.source_id === 'learner.open_concern')
    .map(thread => ({ turn: thread.origin.turn, source_id: thread.origin.source_id,
      question: thread.origin.question, thread_id: thread.thread_id }))
    .sort((a, b) => a.turn - b.turn);
  if (!currentTeachingView || currentTeachingView.stageResult !== true
    || !Number.isInteger(currentTeachingView.turn)
    || typeof currentTeachingView.message !== 'string'
    || typeof currentTeachingView.requestId !== 'string' || !currentTeachingView.requestId) return pending;

  const staged = session.pendingQuestionThreadConfirmation;
  if (!staged || staged.turn !== currentTeachingView.turn
    || staged.message !== currentTeachingView.message
    || staged.request_id !== currentTeachingView.requestId) return pending;
  const target = store.threads.find(thread => thread.thread_id === staged.thread_id);
  const deliveries = target?.deliveries;
  if (!target || target.confirmation || store.confirmation_target_thread_id !== target.thread_id
    || target.origin?.source_id !== 'learner.open_concern'
    || !Number.isInteger(target.origin.turn) || target.origin.turn < 1
    || target.thread_id !== threadIdFor(target.origin) || target.origin.turn >= staged.turn
    || !pending.some(item => item.thread_id === target.thread_id)
    || !Array.isArray(deliveries) || !deliveries.length
    || !deliveries.every(delivery => isValidQuestionThreadDelivery(delivery, target.origin.turn))
    || new Set(deliveries.map(delivery => delivery.turn)).size !== deliveries.length
    || deliveries.some((delivery, index) => index > 0 && delivery.turn <= deliveries[index - 1].turn)
    || deliveries.at(-1).turn >= staged.turn) return pending;
  return pending.filter(item => item.thread_id !== target.thread_id);
}

export function projectLearnerQuestionPending(session) {
  const store = ensureQuestionThreads(session);
  session.openConcernPending = store.legacy_pending_unknown === true
    || pendingLearnerQuestions(session).length > 0
    || store.inquiry_interpretations.some(item => item.scope === 'uncertain'
      && item.status === 'unassessed' && !item.resolved_by);
  return session.openConcernPending;
}

/** Issue a transient, exact-turn authorization for current problem-contract concern state. */
export function createRuntimeConcernDisposition(session, {
  turn, requestId, message, interpretation = null, problemContract = false,
} = {}) {
  if (!problemContract) return null;
  const n = Number(turn);
  const text = String(message || '');
  const digest = createHash('sha256').update(text).digest('hex');
  const binding = interpretation?.binding;
  const scope = ['current_own', 'reported_noncurrent', 'uncertain', 'no_current_inquiry']
    .includes(interpretation?.inquiryScope)
    && Number.isInteger(binding?.turn) && binding.turn === n
    && binding.turnRequestId === requestId
    && binding.messageSha256 === digest
    && typeof interpretation.quote === 'string' && interpretation.quote.trim()
    && text.includes(interpretation.quote)
    ? interpretation.inquiryScope : 'unassessed';
  const disposition = Object.freeze({ turn: n, requestId: String(requestId || ''),
    messageSha256: digest, scope, quote: scope === 'unassessed' ? null : interpretation.quote,
    uncertaintyTarget: interpretation?.uncertaintyTarget && typeof interpretation.uncertaintyTarget === 'object'
      ? structuredClone(interpretation.uncertaintyTarget) : null,
    bound: scope !== 'unassessed' });
  runtimeConcernDispositionOwner.set(disposition, session);
  return disposition;
}

export function runtimeConcernDispositionScope(session, disposition, { turn, requestId, message } = {}) {
  if (!disposition || runtimeConcernDispositionOwner.get(disposition) !== session
    || !Number.isInteger(Number(turn)) || disposition.turn !== Number(turn)
    || disposition.requestId !== String(requestId || '')
    || disposition.messageSha256 !== createHash('sha256').update(String(message || '')).digest('hex')) return null;
  return disposition.scope;
}

export function ownsRuntimeConcernDisposition(session, disposition) {
  return Boolean(disposition && runtimeConcernDispositionOwner.get(disposition) === session);
}

/** Read the canonical concern state that this exact accepted transition would commit. */
export function projectRuntimeConcernPendingAfterTurn(session, disposition, { turn, requestId, message } = {}) {
  const scope = runtimeConcernDispositionScope(session, disposition, { turn, requestId, message });
  if (scope === null || scope === 'unassessed') return null;
  const store = ensureQuestionThreads(session);
  const stagedView = { stageResult: true, turn: Number(turn), message: String(message || ''), requestId: String(requestId || '') };
  const remainingQuestions = pendingLearnerQuestions(session, stagedView);
  const target = disposition.uncertaintyTarget;
  const targetRecord = target && store.inquiry_interpretations.find(item => item.scope === 'uncertain'
    && item.status === 'unassessed' && !item.resolved_by
    && item.turn === target.turn && item.request_id === target.request_id
    && item.message_sha256 === target.message_sha256);
  const resolvesTarget = Boolean(targetRecord && Number(turn) > targetRecord.turn
    && ['current_own', 'reported_noncurrent'].includes(scope));
  return store.legacy_pending_unknown === true
    || remainingQuestions.length > 0
    || store.inquiry_interpretations.some(item => item.scope === 'uncertain'
      && item.status === 'unassessed' && !item.resolved_by
      && !(resolvesTarget && item === targetRecord))
    || scope === 'uncertain'
    || scope === 'current_own';
}

export function markLegacyLearnerQuestionPending(session, pending = true, disposition = null, binding = {}) {
  // The boolean exists for old snapshot/cartridge compatibility. Current bound
  // turns must use the canonical interpretation/origin commit below.
  if (disposition !== null && disposition !== undefined) {
    if (runtimeConcernDispositionScope(session, disposition, binding) === null) {
      return session.openConcernPending === true;
    }
    // Invalid/stale owner tokens are fail-closed: do not fall through to the
    // compatibility Boolean writer for a current problem-contract turn.
    return projectLearnerQuestionPending(session);
  }
  const store = ensureQuestionThreads(session);
  store.legacy_pending_unknown = Boolean(pending);
  return projectLearnerQuestionPending(session);
}

export function recordLearnerQuestionOrigin(session, { turn = nextSessionTurn(session), question, source_id = 'learner.open_concern', interpretation = null, declared_action = null } = {}) {
  const store = ensureQuestionThreads(session); const originTurn = Number(turn);
  const text = typeof question === 'string' ? question : '';
  if (source_id !== 'learner.open_concern' || !Number.isInteger(originTurn) || originTurn < 1 || !text.trim()) return null;
  const id = threadIdFor({ turn: originTurn });
  const found = store.threads.find(item => item.thread_id === id);
  if (found) return found.origin;
  const thread = { thread_id: id, origin: { turn: originTurn, source_id, question: text,
    ...(interpretation ? { interpretation: structuredClone(interpretation) } : {}),
    ...(declared_action === 'help' ? { declared_action: 'help', intent_authority: 'learner_control' } : {}) },
    deliveries: [], confirmation: null, legacy_resolution: null };
  store.threads.push(thread); store.confirmation_target_thread_id = null;
  appendInsightEvent(session, { turn: originTurn, type: 'learner_question_open', source_id, thread_id: id });
  projectLearnerQuestionPending(session);
  return thread.origin;
}

export function stageLearnerQuestionConfirmation(session, { turn = nextSessionTurn(session), basis = 'explicit_learner_confirmation', message, request_id } = {}) {
  const store = ensureQuestionThreads(session);
  const thread = store.threads.find(item => item.thread_id === store.confirmation_target_thread_id);
  if (!thread || thread.confirmation || !thread.deliveries.length
    || typeof message !== 'string' || !message.trim() || typeof request_id !== 'string' || !request_id
    || Number(turn) <= Number(thread.deliveries.at(-1).turn)) return false;
  session.pendingQuestionThreadConfirmation = { thread_id: thread.thread_id, turn: Number(turn), basis, message, request_id };
  return true;
}

/** Commit delivered text and a staged acknowledgment only after the turn passed delivery validation. */
export function commitQuestionThreadTurn(session, { turn, message, turnRequestId, visibleReply, options = {} } = {}) {
  const store = ensureQuestionThreads(session);
  const n = Number(turn);
  const evaluatorCorrection = options.studentDeliveryReceipt?.evaluator_correction;
  if (options.evaluatorCorrectionClaimId
    && evaluatorCorrection?.claim_id === options.evaluatorCorrectionClaimId
    && evaluatorCorrection.source_id && evaluatorCorrection.source_sha256
    && evaluatorCorrection.payload_sha256
    && typeof visibleReply === 'string' && visibleReply.trim()) {
    appendInsightEvent(session, { turn: n, type: 'teaching_support',
      source_id: evaluatorCorrection.source_id, source_sha256: evaluatorCorrection.source_sha256,
      source_role: 'evaluator_verified_contradiction', source_payload_sha256: evaluatorCorrection.payload_sha256,
      claim_id: evaluatorCorrection.claim_id, addresses_claim_ids: [evaluatorCorrection.claim_id],
      final_text: visibleReply, content_sha256: createHash('sha256').update(visibleReply).digest('hex'),
      relation_status: 'evaluator_verified' });
  }
  const acceptedConcernSupport = options.completionConcernSupport === true
    && options.deliveryFailure !== true
    && ['validated_llm', 'authored_selection'].includes(options.pedagogy_source);
  const interpretation = options.inquiryInterpretation;
  const disposition = options.questionTurnDisposition;
  const dispositionScope = disposition && runtimeConcernDispositionOwner.get(disposition) === session
    && disposition.turn === n && disposition.requestId === String(turnRequestId || '')
    && disposition.messageSha256 === createHash('sha256').update(String(message || '')).digest('hex')
    ? disposition.scope : null;
  const acceptedInterpretation = options.deliveryFailure !== true
    && typeof visibleReply === 'string' && visibleReply.trim();
  const boundInterpretation = acceptedInterpretation && interpretation
    && Number.isInteger(interpretation.binding?.turn) && interpretation.binding.turn === n
    && interpretation.binding.turnRequestId === turnRequestId
    && interpretation.binding.messageSha256 === createHash('sha256').update(String(message || '')).digest('hex')
    && typeof interpretation.quote === 'string' && interpretation.quote && String(message || '').includes(interpretation.quote)
    && ['current_own', 'reported_noncurrent', 'uncertain', 'no_current_inquiry'].includes(interpretation.inquiryScope)
    && (disposition == null || dispositionScope === interpretation.inquiryScope)
    ? interpretation : null;
  const targetRef = boundInterpretation?.uncertaintyTarget;
  const targetRecord = targetRef ? store.inquiry_interpretations.find(item => item.scope === 'uncertain'
    && item.status === 'unassessed' && !item.resolved_by
    && item.turn === targetRef.turn && item.request_id === targetRef.request_id
    && item.message_sha256 === targetRef.message_sha256) : null;
  const clarifiesExactTarget = Boolean(targetRecord && n > targetRecord.turn
    && ['current_own', 'reported_noncurrent'].includes(boundInterpretation.inquiryScope));
  if (clarifiesExactTarget) {
    targetRecord.resolved_by = { turn: n, request_id: turnRequestId,
      scope: boundInterpretation.inquiryScope, quote: boundInterpretation.quote,
      message: String(message || ''), message_sha256: boundInterpretation.binding.messageSha256 };
    appendInsightEvent(session, { turn: n, type: 'learner_inquiry_interpretation_resolved',
      source_id: 'learner.inquiry.explicit_clarification', target_turn: targetRecord.turn,
      message_sha256: boundInterpretation.binding.messageSha256 });
  }
  if (boundInterpretation && (!clarifiesExactTarget || boundInterpretation.inquiryScope === 'current_own')
    && !store.inquiry_interpretations.some(item => item.turn === n
    && item.request_id === turnRequestId)) {
    store.inquiry_interpretations.push({ turn: n, request_id: turnRequestId,
      scope: boundInterpretation.inquiryScope, quote: boundInterpretation.quote,
      message: String(message || ''), message_sha256: boundInterpretation.binding.messageSha256,
      status: boundInterpretation.inquiryScope === 'current_own' ? 'unverified_model_interpretation' : 'unassessed' });
    if (store.inquiry_interpretations.length > 200) {
      const pending = store.inquiry_interpretations.filter(item => item.scope === 'uncertain'
        ? !item.resolved_by : item.scope === 'current_own'
          && !store.threads.find(thread => thread.origin.turn === item.turn)?.confirmation);
      const pendingSet = new Set(pending);
      const boundedHistory = store.inquiry_interpretations.filter(item => !pendingSet.has(item)).slice(-200);
      store.inquiry_interpretations = [...boundedHistory, ...pending].sort((a, b) => a.turn - b.turn);
    }
    appendInsightEvent(session, { turn: n, type: 'learner_inquiry_interpretation',
      source_id: 'learner.inquiry.first_reply', scope: boundInterpretation.inquiryScope,
      quote: boundInterpretation.quote, message_sha256: boundInterpretation.binding.messageSha256 });
  }
  if (boundInterpretation?.inquiryScope === 'current_own') {
    recordLearnerQuestionOrigin(session, { turn: n, question: String(message || ''),
      interpretation: { scope: boundInterpretation.inquiryScope, quote: boundInterpretation.quote,
        message_sha256: boundInterpretation.binding.messageSha256, request_id: turnRequestId,
        status: 'unverified_model_interpretation' } });
  } else if (!boundInterpretation && options.learner_action === 'help'
    && dispositionScope === 'current_own' && acceptedInterpretation) {
    recordLearnerQuestionOrigin(session, { turn: n, question: String(message || ''), declared_action: 'help' });
  } else if (boundInterpretation && boundInterpretation.resultCloseAuthorized !== true
    && !clarifiesExactTarget && acceptedConcernSupport && typeof visibleReply === 'string' && visibleReply.trim()) {
    const sourceId = options.completionConcernRouteId
      ? `solution_routes.${options.completionConcernRouteId}.completion_concern_tutor`
      : 'completion.open_concern.tutor';
    store.unbound_deliveries.push({ turn: n, source_id: sourceId,
      content_sha256: createHash('sha256').update(visibleReply).digest('hex'), relation_status: 'unbound_unknown' });
    if (store.unbound_deliveries.length > 200) store.unbound_deliveries.shift();
  }
  if (acceptedConcernSupport) {
    const thread = store.threads.find(item => item.origin.turn === n && !item.confirmation
      && item.origin.question === String(message || ''));
    const sourceId = options.pedagogy_source === 'authored_selection'
      ? 'completion.concern.authored_selection'
      : options.completionConcernRouteId
        ? `solution_routes.${options.completionConcernRouteId}.completion_concern_tutor`
        : 'completion.open_concern.tutor';
    if (thread && typeof visibleReply === 'string' && visibleReply.trim()
      && !thread.deliveries.some(item => item.turn === n)) {
      const delivery = { turn: n, source_id: sourceId, final_text: visibleReply,
        content_sha256: createHash('sha256').update(visibleReply).digest('hex'),
        ...(options.authoredSourceId ? { authored_source_id: options.authoredSourceId } : {}),
        ...sourceFactFieldsFromOptions(options) };
      thread.deliveries.push(delivery); store.confirmation_target_thread_id = thread.thread_id;
      const prior = ensureSessionAnalytics(session).events.find(event => event.type === 'teaching_support'
        && Number(event.turn) === n && event.source_id === sourceId);
      if (prior) Object.assign(prior, { thread_id: thread.thread_id, origin_turn: thread.origin.turn,
        content_sha256: delivery.content_sha256, final_text: delivery.final_text,
        ...(delivery.authored_source_id ? { authored_source_id: delivery.authored_source_id } : {}),
        ...copySourceFactFields(delivery) });
      else appendInsightEvent(session, { turn: n, type: 'teaching_support', source_id: sourceId,
        thread_id: thread.thread_id, origin_turn: thread.origin.turn, content_sha256: delivery.content_sha256,
        final_text: delivery.final_text, ...copySourceFactFields(delivery) });
    }
  }
  const staged = session.pendingQuestionThreadConfirmation;
  if (staged && staged.turn === n && staged.message === String(message || '')
    && staged.request_id === turnRequestId) {
    const thread = store.threads.find(item => item.thread_id === staged.thread_id);
    const delivery = thread?.deliveries.at(-1);
    if (thread && !thread.confirmation && delivery && delivery.turn < n
      && store.confirmation_target_thread_id === thread.thread_id) {
      thread.confirmation = { turn: n, basis: staged.basis, delivery_turn: delivery.turn };
      store.confirmation_target_thread_id = null;
      appendInsightEvent(session, { turn: n, type: 'concern_resolution',
        source_id: 'learner.confirmed_concern_resolution', thread_id: thread.thread_id,
        origin_turn: thread.origin.turn, support_turn: delivery.turn, basis: staged.basis });
    }
  }
  delete session.pendingQuestionThreadConfirmation;
  projectLearnerQuestionPending(session);
  return store;
}

export function restoreQuestionThreads(session, candidate, legacyCandidate) {
  const fallbackPending = session.openConcernPending === true;
  const validThread = thread => {
    if (!thread || typeof thread !== 'object' || Array.isArray(thread) || !thread.origin
      || typeof thread.thread_id !== 'string' || !Number.isInteger(thread.origin.turn) || thread.origin.turn < 1
      || thread.thread_id !== threadIdFor(thread.origin) || thread.origin.source_id !== 'learner.open_concern'
      || typeof thread.origin.question !== 'string' || !thread.origin.question.trim()
      || !Array.isArray(thread.deliveries) || !thread.deliveries.every(item => isValidQuestionThreadDelivery(item, thread.origin.turn))
      || new Set(thread.deliveries.map(item => item.turn)).size !== thread.deliveries.length
      || thread.deliveries.some((item, index, list) => index > 0 && item.turn <= list[index - 1].turn)) return false;
    const interpretation = thread.origin.interpretation;
    if (interpretation != null && (interpretation.scope !== 'current_own'
      || typeof interpretation.quote !== 'string' || !interpretation.quote.trim()
      || !thread.origin.question.includes(interpretation.quote)
      || interpretation.message_sha256 !== createHash('sha256').update(thread.origin.question).digest('hex')
      || typeof interpretation.request_id !== 'string' || !interpretation.request_id
      || interpretation.status !== 'unverified_model_interpretation')) return false;
    const confirmation = thread.confirmation;
    return confirmation == null || (Number.isInteger(confirmation.turn) && confirmation.turn > 1
      && confirmation.basis === 'explicit_learner_confirmation'
      && confirmation.turn > thread.origin.turn
      && thread.deliveries.every(item => item.turn < confirmation.turn)
      && thread.deliveries.some(item => item.turn === confirmation.delivery_turn));
  };
  const validInterpretation = item => item && typeof item === 'object' && !Array.isArray(item)
    && Number.isInteger(item.turn) && item.turn > 0 && typeof item.request_id === 'string' && item.request_id
    && ['current_own', 'reported_noncurrent', 'uncertain', 'no_current_inquiry'].includes(item.scope)
    && typeof item.quote === 'string' && item.quote.trim()
    && typeof item.message === 'string' && item.message.includes(item.quote)
    && /^[a-f0-9]{64}$/.test(item.message_sha256)
    && item.message_sha256 === createHash('sha256').update(item.message).digest('hex')
    && ['unverified_model_interpretation', 'unassessed'].includes(item.status)
    && (item.resolved_by == null || (item.scope === 'uncertain'
      && Number.isInteger(item.resolved_by.turn) && item.resolved_by.turn > item.turn
      && typeof item.resolved_by.request_id === 'string' && item.resolved_by.request_id
      && ['current_own', 'reported_noncurrent'].includes(item.resolved_by.scope)
      && typeof item.resolved_by.message === 'string'
      && typeof item.resolved_by.quote === 'string' && item.resolved_by.message.includes(item.resolved_by.quote)
      && /^[a-f0-9]{64}$/.test(item.resolved_by.message_sha256)
      && item.resolved_by.message_sha256 === createHash('sha256').update(item.resolved_by.message).digest('hex')));
  const canonicalValid = candidate?.schema === QUESTION_THREADS_SCHEMA && Array.isArray(candidate.threads)
    && candidate.threads.every(validThread)
    && new Set(candidate.threads.map(item => item.thread_id)).size === candidate.threads.length
    && typeof candidate.legacy_pending_unknown === 'boolean'
    && (candidate.inquiry_interpretations == null || (Array.isArray(candidate.inquiry_interpretations)
      && candidate.inquiry_interpretations.every(validInterpretation)
      && candidate.inquiry_interpretations.every(item => item.scope !== 'current_own'
        || candidate.threads.some(thread => thread.origin.turn === item.turn
          && thread.origin.question === item.message
          && thread.origin.interpretation?.quote === item.quote
          && thread.origin.interpretation?.message_sha256 === item.message_sha256
          && thread.origin.interpretation?.request_id === item.request_id))))
    && (candidate.confirmation_target_thread_id == null || candidate.threads.some(thread =>
      thread.thread_id === candidate.confirmation_target_thread_id && !thread.confirmation && thread.deliveries.length));
  if (canonicalValid) {
    session.questionThreads = structuredClone(candidate);
    if (!Array.isArray(session.questionThreads.unbound_deliveries)) session.questionThreads.unbound_deliveries = [];
    if (!Array.isArray(session.questionThreads.inquiry_interpretations)) session.questionThreads.inquiry_interpretations = [];
  } else {
    const legacy = legacyCandidate?.schema === V1_QUESTION_LIFECYCLE ? legacyCandidate : null;
    const threads = [];
    const seenThreadIds = new Set();
    let legacyConflict = Boolean(legacyCandidate && !legacy);
    if (legacy && Array.isArray(legacy.origins)) {
      for (const origin of legacy.origins) {
        if (!origin || origin.source_id !== 'learner.open_concern' || !Number.isInteger(origin.turn)
          || origin.turn < 1 || typeof origin.question !== 'string' || !origin.question.trim()) {
          legacyConflict = true; continue;
        }
        const id = threadIdFor(origin);
        if (seenThreadIds.has(id)) { legacyConflict = true; continue; }
        seenThreadIds.add(id);
        const resolutions = Array.isArray(legacy.resolutions) ? legacy.resolutions.filter(item =>
          item?.origin_turn === origin.turn && item.source_id === origin.source_id) : [];
        threads.push({ thread_id: threadIdFor(origin), origin: { ...origin }, deliveries: [], confirmation: null,
          legacy_resolution: resolutions.length ? { records: resolutions.map(item => ({ ...item })),
            support_link: 'unknown', status: 'uncertified' } : null });
      }
    } else if (legacy) legacyConflict = true;
    if (legacy && Array.isArray(legacy.resolutions) && legacy.resolutions.some(item =>
      !item || !threads.some(thread => item.origin_turn === thread.origin.turn
        && item.source_id === thread.origin.source_id))) legacyConflict = true;
    session.questionThreads = { schema: QUESTION_THREADS_SCHEMA, threads,
      confirmation_target_thread_id: null,
      legacy_pending_unknown: legacy?.legacyPendingUnknown === true || fallbackPending
        || threads.some(thread => thread.legacy_resolution) || legacyConflict || (candidate != null && !canonicalValid),
      unbound_deliveries: [], inquiry_interpretations: [],
      ...(legacyCandidate || candidate ? { legacy_source: { ...(legacyCandidate ? { v1: structuredClone(legacyCandidate) } : {}),
        ...(candidate != null && !canonicalValid ? { invalid_question_threads: structuredClone(candidate) } : {}) },
        legacy_source_status: 'uncertified' } : {}) };
  }
  const recorded = ensureSessionAnalytics(session).events || [];
  const unbound = session.questionThreads.unbound_deliveries;
  if (!canonicalValid) {
    for (const event of recorded.filter(item => item?.type === 'teaching_support'
      && !item.thread_id && (item.source_id === 'completion.open_concern.tutor'
        || String(item.source_id || '').startsWith('completion.concern.')
        || /\.completion_concern_tutor$/.test(String(item.source_id || ''))))) {
      const id = `${event.turn}:${event.source_id}:${event.content_sha256 || ''}`;
      if (!unbound.some(item => `${item.turn}:${item.source_id}:${item.content_sha256 || ''}` === id)) {
        unbound.push({ turn: event.turn, source_id: event.source_id,
          ...(event.content_sha256 ? { content_sha256: event.content_sha256 } : {}),
          relation_status: 'unbound_unknown' });
      }
    }
  }
  session.questionThreads.unbound_deliveries = unbound;
  projectLearnerQuestionPending(session);
  return session.questionThreads.schema === QUESTION_THREADS_SCHEMA;
}

// Compatibility projections for the existing orchestrator API; canonical state is questionThreads.
export function resolveLearnerQuestion(session, options = {}) { return stageLearnerQuestionConfirmation(session, options); }
export function restoreLearnerQuestionLifecycle(session, candidate) { return restoreQuestionThreads(session, null, candidate); }
export function ensureLearnerQuestionLifecycle(session) { return ensureQuestionThreads(session); }

export function outstandingOpenConcernTurns(session, beforeTurn = Number.POSITIVE_INFINITY) {
  if (!session?.questionThreads) {
    const events = ensureSessionAnalytics(session).events || [];
    const unavailableSources = new Set(['completion.open_concern.unresolved', 'recovery.open_concern.guard_rejected',
      'recovery.open_concern.repeat', 'recovery.student_question.guard_rejected']);
    const rejectedSources = new Set(['recovery.open_concern.guard_rejected', 'recovery.open_concern.repeat',
      'recovery.student_question.guard_rejected']);
    const ordered = events.filter(event => Number.isFinite(Number(event.turn)) && event.turn < beforeTurn)
      .sort((a, b) => Number(a.turn) - Number(b.turn));
    const pending = [];
    for (const event of ordered) {
      if (event.type === 'concern_resolution' && event.source_id === 'learner.confirmed_concern_resolution') {
        if (pending.length === 1 && pending[0] < event.turn) pending.pop();
      } else if (event.type === 'teaching_support' && unavailableSources.has(event.source_id)) {
        if (!pending.includes(event.turn)) pending.push(event.turn);
      } else if (event.type === 'teaching_support' && !rejectedSources.has(event.source_id)
        && (event.source_id === 'completion.open_concern.tutor'
          || String(event.source_id || '').startsWith('completion.concern.')
          || /\.completion_concern_tutor$/.test(String(event.source_id || ''))) && pending.length === 1
        && pending[0] < event.turn) pending.pop();
    }
    return pending;
  }
  return pendingLearnerQuestions(session).map(item => item.turn).filter(turn => turn < beforeTurn);
}

function canonicalAuthoredDeliveryConcept(delivery, thread) {
  if (!Number.isInteger(delivery?.turn) || delivery.turn < Number(thread?.origin?.turn)
    || typeof delivery.final_text !== 'string' || !delivery.final_text.trim()
    || createHash('sha256').update(delivery.final_text).digest('hex') !== delivery.content_sha256
    || !isValidDeliveredSupportFact(delivery.delivered_support_fact, delivery)) return null;
  return delivery.delivered_support_fact?.concept_id || null;
}

function questionThreadProjectionEvents(session, cart, locale) {
  const store = ensureQuestionThreads(session);
  const linked = store.threads.flatMap(thread => [
    { turn: thread.origin.turn, type: 'learner_question_open', source_id: thread.origin.source_id,
      thread_id: thread.thread_id, question: thread.origin.question },
    ...thread.deliveries.map(delivery => {
      const conceptId = canonicalAuthoredDeliveryConcept(delivery, thread);
      return { turn: delivery.turn, type: 'teaching_support', source_id: delivery.source_id,
        thread_id: thread.thread_id, origin_turn: thread.origin.turn,
        content_sha256: delivery.content_sha256, final_text: delivery.final_text,
        ...(conceptId ? { concept_id: conceptId } : {}),
        ...(delivery.authored_source_id ? { authored_source_id: delivery.authored_source_id } : {}),
        ...copySourceFactFields(delivery) };
    }),
    ...(thread.confirmation ? [{ turn: thread.confirmation.turn, type: 'concern_resolution',
      source_id: 'learner.confirmed_concern_resolution', thread_id: thread.thread_id,
      origin_turn: thread.origin.turn, support_turn: thread.confirmation.delivery_turn,
      basis: thread.confirmation.basis }] : []),
  ]);
  const interpretations = store.inquiry_interpretations.map(item => ({ turn: item.turn,
    type: 'learner_inquiry_interpretation', source_id: 'learner.inquiry.first_reply',
    scope: item.scope, quote: item.quote, message_sha256: item.message_sha256, status: item.status,
    ...(item.resolved_by ? { resolved_by: item.resolved_by } : {}) }));
  return [...linked, ...interpretations, ...store.unbound_deliveries.map(item => ({ turn: item.turn,
    type: 'teaching_support', source_id: item.source_id, relation_status: 'unbound_unknown',
    ...(item.content_sha256 ? { content_sha256: item.content_sha256 } : {}) }))];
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
  if (evidenceType === 'algebraic_equivalence') {
    return { accepted: true, completion, results: acceptedAlgebraicResultFacts(cart, session, locale) };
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
  const storedEvents = ensureSessionAnalytics(session).events || [];
  const hasThreadAuthority = session.questionThreads?.schema === QUESTION_THREADS_SCHEMA;
  const isConcernDelivery = event => event.type === 'teaching_support'
    && (String(event.source_id || '').startsWith('completion.concern.')
      || event.source_id === 'completion.open_concern.tutor'
      || /\.completion_concern_tutor$/.test(String(event.source_id || '')));
  const events = hasThreadAuthority ? [...storedEvents.filter(event => event.type !== 'learner_question_open'
    && event.type !== 'learner_question_resolved' && event.type !== 'concern_resolution'
    && event.type !== 'learner_inquiry_interpretation' && event.type !== 'learner_inquiry_interpretation_resolved'
    && !isConcernDelivery(event)), ...questionThreadProjectionEvents(session, cart, locale)]
    : storedEvents.map(event => isConcernDelivery(event)
      ? { ...event, concept_id: null, authored_source_id: null, relation_status: 'unbound_unknown' } : event);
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
  const learnerResolutionAfter = event => concernResolutions.find(resolution => hasThreadAuthority
    ? event.thread_id && resolution.thread_id === event.thread_id && Number(resolution.turn) > Number(event.turn)
    : Number(resolution.turn) > Number(event.turn));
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
    if (event.source_role === 'evaluator_verified_contradiction') return pick({
      en: 'Computed counterexample verified',
      fr: 'Contre-exemple calculé vérifié',
    }, locale).value;
    if (event.source_id === 'completion.open_concern.tutor'
      || String(event.source_id || '').startsWith('completion.concern.')
      || /\.completion_concern_tutor$/.test(String(event.source_id || ''))) {
      if (event.relation_status === 'unbound_unknown') return locale === 'fr'
        ? 'Réponse de tutorat héritée enregistrée; lien avec une question précise inconnu; compréhension non confirmée.'
        : 'Legacy tutor help recorded; link to a specific question is unknown; understanding is unconfirmed.';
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
        if (event.type === 'misconception' || !hasBoundSupportFact(event)
          || event.delivered_support_fact.concept_id !== id) return false;
        const supportTurn = Number(event.turn);
        // Learner evidence originates before that turn's Tutor response. A
        // later application event must not make same-turn support look causal.
        return Number.isFinite(supportTurn) && supportTurn < sourceTurn;
      }) : [];
      const priorUnknownSupport = proof && sourceTurn !== null ? events.some(event => {
        if (event.type !== 'teaching_support' || unavailable.includes(event)
          || rejectedConcernTurns.has(event.turn) || Number(event.turn) >= sourceTurn) return false;
        return !hasBoundSupportFact(event) || event.delivered_support_fact.concept_id === null;
      }) : false;
      return { concept_id: id, description: label(id), turn: sourceTurn,
        source_turn: sourceTurn, application_turn: proof?.turn ?? null,
        support_status: sourceTurn === null ? 'progress_origin_unverified'
          : priorSupport.length ? 'progress_after_logged_support'
            : priorUnknownSupport ? 'progress_prior_support_unknown' : 'progress_without_prior_logged_support' };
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
        ...copySourceFactFields(event),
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
    const sourceRouteId = /^solution_routes\.([a-z0-9_]+)\.source_expression$/u
      .exec(String(event.source_id || ''))?.[1] || null;
    const route = sourceRouteId
      ? cart.solution_routes?.find(item => item.id === sourceRouteId)
      : null;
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
      ...copySourceFactFields(latestConcernReply || {}),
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
    inquiry_interpretations: events.filter(event => event.type === 'learner_inquiry_interpretation')
      .map(event => ({ turn: event.turn, scope: event.scope, quote: event.quote,
        status: event.status || (event.scope === 'current_own' ? 'unverified_model_interpretation' : 'unassessed'),
        ...(event.resolved_by ? { clarified_on_turn: event.resolved_by.turn,
          clarification_scope: event.resolved_by.scope } : {}) })),
    system_support_limitations: events.filter(event => event.type === 'system_support_unavailable')
      .map(event => ({ turn: event.turn, notice: event.notice || 'source_unavailable',
        reason: 'system_source_support_unavailable', learning_effect: 'none_recorded' })),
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
  const tutorCountsKnown = isValidTutorQuestionCounts(a.tutorQuestions, a.tutorTurns);
  const observedTutorRatio = isValidTutorQuestionRatio(a.tutorQuestionRatioObserved)
    ? a.tutorQuestionRatioObserved : null;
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
      tutor_question_ratio: tutorCountsKnown ? computeTutorQuestionRatio(a.tutorQuestions, a.tutorTurns) : observedTutorRatio,
      tutor_questions: tutorCountsKnown ? a.tutorQuestions : null,
      tutor_turns: tutorCountsKnown ? a.tutorTurns : null,
      tutor_question_ratio_basis: tutorCountsKnown ? 'computed_from_counts'
        : observedTutorRatio !== null ? 'legacy_observed_counts_unknown' : 'unknown',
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
    ...SOURCE_FACT_FIELD_NAMES,
    'claim_id',
    'disposition',
    'source_owner',
    'assessment',
    'syntax',
    'provenance',
    'route_id',
    'source_sha256',
    'source_role',
    'source_payload_sha256',
    'content_sha256',
    'relation_status',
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
    if (isValidTutorQuestionCounts(a.tutorQuestions, a.tutorTurns)) {
      a.tutorTurns++;
      if (tutorReplyHasQuestion(visibleReply)) a.tutorQuestions++;
    }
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
