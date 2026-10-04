import { createHash } from 'node:crypto';
import { cognitiveProgressForMove, isDesyncReply } from './session-metrics.js';
import { studentProgressLabel, defaultInputAffordances, humanizeConceptId } from './session-progress.js';
import { shapeStudentTurnResponse, shapeStudentTestInsightsResponse } from './student-api.js';
import { isStudentResponsePlane, isTestInsightsPlane } from './tutor-profile.js';
import { bindTutorQuestion } from './recovery-action.js';
import { commitQuestionThreadTurn } from './session-analytics.js';
import { verifyStudentDeliveryReceipt, studentDeliverySupportFact } from './authored-teaching-selection.js';
import {
  acceptedSolutionCompletion,
  isLessonComplete,
  snapshotSolutionCompletion,
} from './solution-completion.js';

function coachedStepForTurn({ mode, conceptDelta, visibleReply, postActiveId, options, targetIdAtTurnStart, locale }) {
  const isStepAdvancingFallback = mode === 'local-fallback'
    || (mode === 'guardrail' && options.pedagogy_source === 'contract_guard');
  const visiblyIntroducesNextStep = isStepAdvancingFallback && conceptDelta > 0 && postActiveId
    && String(visibleReply || '').includes(humanizeConceptId(postActiveId, locale));
  return visiblyIntroducesNextStep
    ? postActiveId : (options.coachedStepId ?? targetIdAtTurnStart ?? postActiveId);
}

/**
 * Build the authoritative TurnBundle payload from post-evaluation session state.
 */
export function buildTurnBundle({
  cart,
  session,
  locale = 'en',
  visibleReply,
  mode,
  options = {},
  litAtTurnStart = 0,
  targetIdAtTurnStart = null,
  wasAllLitAtTurnStart = false,
  getNextBlockedConcept,
  buildTutorMeta,
  buildSessionAnalytics,
  tutorClient,
  fellBack = false,
  graphDelta = [],
}) {
  const allLit = session.litCount === session.totalConcepts;
  const completed = isLessonComplete(cart, session);
  const solutionCompletion = acceptedSolutionCompletion(cart, session);
  const conceptDelta = Math.max(0, session.litCount - litAtTurnStart);
  const [postActiveId] = getNextBlockedConcept(cart, session);
  const progressLabel = studentProgressLabel(cart, session, locale);
  const coachedStepId = coachedStepForTurn({ mode, conceptDelta, visibleReply, postActiveId,
    options, targetIdAtTurnStart, locale });
  const scaffoldMove = ['idle', 'distress', 'guided_step', 'epistemic_challenge'].includes(options.moveClass);
  const attemptLevel = options.attemptLevel || 'none';
  const cognitiveProgress = cognitiveProgressForMove(options.moveClass, attemptLevel, conceptDelta);
  const acknowledgementSupported = conceptDelta > 0 || ['partial', 'complete'].includes(attemptLevel);
  const progressReplyAligned = scaffoldMove
    || !isDesyncReply(visibleReply, conceptDelta, completed, acknowledgementSupported);
  const replyStepAligned = coachedStepId === postActiveId || completed;

  return {
    response: visibleReply,
    ...(options.pedagogy_source === 'interpretation_clarification'
      ? { assessment_notice: 'tutor_uncertain' } : {}),
    progress_label: progressLabel,
    active_step_id: postActiveId,
    input_affordances: defaultInputAffordances(locale, cart, session),
    move_class: options.moveClass || session.orchestratorFlags?.lastMoveClass || null,
    student_intent: options.student_intent || null,
    learner_action: options.learner_action || null,
    ...(options.inquiryInterpretation ? { inquiry_interpretation: {
      turn: options.inquiryInterpretation.binding?.turn ?? null,
      scope: options.inquiryInterpretation.inquiryScope,
      quote: options.inquiryInterpretation.quote,
      status: options.inquiryInterpretation.inquiryScope === 'current_own'
        ? 'unverified_model_interpretation' : 'unassessed',
    } } : {}),
    pedagogy_source: options.pedagogy_source || mode,
    kind: options.kind || 'chat',
    concept_states: session.conceptStates,
    lit_count: session.litCount,
    total_concepts: session.totalConcepts,
    all_lit: allLit,
    session_complete: completed,
    ...(solutionCompletion ? {
      solution_route_id: solutionCompletion.route_id,
      solution_completion: snapshotSolutionCompletion(cart, session),
    } : {}),
    mode,
    meta: buildTutorMeta(tutorClient, locale, fellBack),
    coherence: {
      pre_active_step_id: targetIdAtTurnStart,
      post_active_step_id: postActiveId,
      coached_step_id: coachedStepId,
      progress_reply_aligned: progressReplyAligned,
      reply_step_aligned: replyStepAligned,
      cognitive_progress: cognitiveProgress,
      acknowledgement_supported: acknowledgementSupported,
      attempt_level: attemptLevel,
      attempt_kind: options.attemptKind || null,
    },
    graph_delta: graphDelta,
    guard_failures: options.guard_failures || [],
    guard_stage: options.guard_stage || null,
    guard_reply_preview: options.guard_reply_preview || null,
    guard_reply_previews: options.guard_reply_previews || [],
    analytics: buildSessionAnalytics(session, cart, locale),
    usage: options.usage || null,
    _bundle: {
      conceptDelta,
      wasAllLitAtTurnStart,
      newlyMastered: !wasAllLitAtTurnStart && allLit,
    },
  };
}

/**
 * Sole emit path — record turn, history, analytics snapshot, build bundle, send JSON.
 */
export async function emitTurnBundle({
  req,
  res,
  cart,
  session,
  locale,
  message,
  completedCalculation = null,
  completedCalculationVersion = null,
  selectedChoiceId = null,
  turnRequestId,
  visibleReply,
  mode,
  options = {},
  litAtTurnStart = 0,
  targetIdAtTurnStart = null,
  answerTask = null,
  wasAllLitAtTurnStart = false,
  sessionId,
  cartridgeId,
  graphDelta = [],
  tutorClient,
  fellBack = false,
  recordSessionTurn,
  persistSessionInsightSnapshot,
  getNextBlockedConcept,
  buildTutorMeta,
  buildSessionAnalytics,
  ensureOrchestratorFlags,
  sendResponse,
}) {
  if (cart?.problem_contract && !verifyStudentDeliveryReceipt(options.studentDeliveryReceipt, {
    cart, session, message, requestId: turnRequestId, turn: (session.analytics?.turns || 0) + 1,
    text: visibleReply, phase: 'precommit',
  })) throw new Error('student_delivery_unverified');
  const deliverySupportFact = studentDeliverySupportFact(options.studentDeliveryReceipt);
  if (deliverySupportFact) options.deliverySupportFact = deliverySupportFact;
  else delete options.deliverySupportFact;
  commitQuestionThreadTurn(session, { turn: (session.analytics?.turns || 0) + 1, message, turnRequestId, visibleReply, options });
  const completed = isLessonComplete(cart, session);
  const conceptDelta = Math.max(0, session.litCount - litAtTurnStart);
  const moveClass = options.moveClass || session.orchestratorFlags?.lastMoveClass || null;
  const acknowledgementSupported = conceptDelta > 0
    || ['partial', 'complete'].includes(options.attemptLevel);

  recordSessionTurn(session, {
    mode,
    conceptDelta,
    completed,
    visibleReply,
    leakageRedacted: options.leakageRedacted || false,
    usage: options.usage || null,
    moveClass,
    acknowledgementSupported,
  });

  if (options.recordHistory !== false) {
    // Preserve the server-validated task scope before a later active step can
    // reinterpret this scalar answer. This is private evidence, not LLM input.
    const sourceTurn = Number.isInteger(session.analytics?.turns) && session.analytics.turns > 0
      ? session.analytics.turns : null;
    const userHistoryEntry = { role: 'user', content: message, ...(sourceTurn ? { turn: sourceTurn } : {}),
      ...(answerTask ? { answerTask } : {}),
      ...(cart?.problem_contract && typeof completedCalculation === 'string' && completedCalculation.trim()
        ? { completed_calculation: {
          value: completedCalculation,
          version: completedCalculationVersion,
          disposition: 'learner_submitted_completed_calculation',
          field: 'completed_calculation',
          turn: sourceTurn || session.analytics?.turns || null,
          request_id: turnRequestId,
          message_sha256: createHash('sha256').update(String(message || '')).digest('hex'),
          calculation_sha256: createHash('sha256').update(completedCalculation).digest('hex'),
          assessment: options.completedCalculationAssessment || null,
          assessment_sha256: createHash('sha256').update(JSON.stringify(options.completedCalculationAssessment || null)).digest('hex'),
        } } : {}),
      ...(cart?.problem_contract && selectedChoiceId ? { selected_choice: {
        id: selectedChoiceId,
        turn: sourceTurn || session.analytics?.turns || null,
        request_id: turnRequestId,
        message_sha256: createHash('sha256').update(String(message || '')).digest('hex'),
        choices_sha256: createHash('sha256').update(JSON.stringify(cart.problem_contract.mathematical_problem?.choices || [])).digest('hex'),
      } } : {}),
    };
    session.history.push(userHistoryEntry);
    const [postActiveId] = getNextBlockedConcept(cart, session);
    const conceptId = coachedStepForTurn({ mode, conceptDelta, visibleReply, postActiveId,
      options, targetIdAtTurnStart, locale });
    const task = options.pedagogy_source === 'interpretation_clarification'
      ? { kind: 'unverified', scope: 'unverified', question: visibleReply }
      : bindTutorQuestion(cart, session, conceptId, visibleReply, locale);
    const teachingTask = task ? { conceptId, ...task } : null;
    session.history.push({ role: 'assistant', content: visibleReply, ...(teachingTask ? { teachingTask } : {}) });
    if (session.history.length > 30) {
      session.history = session.history.slice(-30);
    }
  }

  if (cart?.problem_contract) {
    if (!verifyStudentDeliveryReceipt(options.studentDeliveryReceipt, {
      cart, session, message, requestId: turnRequestId, turn: session.analytics?.turns,
      text: visibleReply, phase: 'published',
    })) throw new Error('student_delivery_unverified');
    Object.defineProperty(session, '_studentDeliveryReceipt', {
      value: options.studentDeliveryReceipt, configurable: true, enumerable: false,
    });
  }

  await persistSessionInsightSnapshot(
    session,
    cart,
    locale,
    sessionId,
    cartridgeId,
    completed ? 'session_complete' : 'session_progress',
  );

  const orchFlags = ensureOrchestratorFlags(session);
  const [postActiveId] = getNextBlockedConcept(cart, session);
  orchFlags.lastActiveStepId = postActiveId;

  const { _bundle, ...payload } = buildTurnBundle({
    cart,
    session,
    locale,
    visibleReply,
    mode,
    options,
    litAtTurnStart,
    targetIdAtTurnStart,
    wasAllLitAtTurnStart,
    getNextBlockedConcept,
    buildTutorMeta,
    buildSessionAnalytics,
    tutorClient,
    fellBack,
    graphDelta,
  });

  return sendResponse(req, res, payload);
}

/**
 * Shape TurnBundle for student or coach response plane.
 */
export function shapeResponseForPlane(payload, req) {
  if (isStudentResponsePlane(req)) {
    if (isTestInsightsPlane(req)) {
      return shapeStudentTestInsightsResponse(payload);
    }
    return shapeStudentTurnResponse(payload);
  }
  return payload;
}
