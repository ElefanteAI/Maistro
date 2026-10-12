/**
 * Phase orchestrator — single turn owner (spec: session-orchestrator-spec.md).
 * classify → evaluate → apply → target → route → validate → emit
 */

import { emitTurnBundle } from './turn-bundle.js';
import { createHash } from 'node:crypto';
import { appendInsightEvent, nextSessionTurn,
  pendingLearnerQuestions, projectLearnerQuestionPending,
  resolveLearnerQuestion, markLegacyLearnerQuestionPending,
  createRuntimeConcernDisposition, runtimeConcernDispositionScope,
  ownsRuntimeConcernDisposition, projectRuntimeConcernPendingAfterTurn } from './session-analytics.js';
import { assessSolutionCompletion, assessSolutionRouteTurn, acceptedAlgebraicResultFacts, acceptedSolutionCompletion, authoredSolutionRouteSupport, createSolutionCompletionProvenance, isLessonComplete, solutionRouteProvenanceIdentity, solutionRouteTeachingContext } from './solution-completion.js';
import { pick } from './i18n.js';
import { evaluateTutorReply, tutorReplyRequiresActiveQuestion } from './tutor-math-guard.js';
import { boundSemanticFactAssistance, tutorTeachesListedMisconception } from './tutor-claim-guard.js';
import { neutralizeDesyncPraise } from './session-metrics.js';
import { stripInternalTrackerLanguage } from './matching.js';
import { classifyLearnerIntent, classifyStudentMove, studentMoveNeedsSupport } from './student-move-classifier.js';
import { findRelevantStepAttempt } from './step-attempt.js';
import { selectPreLlmReply } from './reply-selector.js';
import { applyOrchestratorAdvancement } from './concept-evaluator.js';
import { explicitCompletedCalculation } from './learner-math-assessment.js';
import {
  buildTurnPedagogyContext,
  resolvePedagogyRoute,
} from './pedagogy-contract.js';
import { shouldRouteToIdleScaffold } from './reply-routing-policy.js';
import {
  idleRouteLLMEnabled,
  recordIdleMessageRepeat,
  isRepeatedTutorReply,
  ineffectiveRepeatReason,
  wouldExceedTutorReplyRepeatLimit,
  idleScaffoldTier,
  idleStreakForStep,
  messageRequestsRecap,
  recordGraphStall,
} from './scaffold-escalation.js';
import { buildMicroGapReply, gateDeterministicReply } from './pedagogy-selector.js';
import { shouldPreferComputeNudge } from './step-templates.js';
import {
  isAnswerConceptId,
  classifyMcPolynomialAttempt,
  studentMatchesFinalAnswer,
} from './concept-evidence.js';
import { cartridgeFallbackAllowed, isLlmPrimaryDelivery } from './llm-primary-policy.js';
import { authoredClarificationTeachingContext, boundInquiryInterpretationPrompt, buildTutorGuardRepairPrompt, buildTutorPrompt } from './tutor-prompt.js';
import { humanizeConceptId } from './session-progress.js';
import { answerTaskReceipt, buildSmallerOperationReply, sourceSubtaskAttempt } from './recovery-action.js';
import { isSingleRecoveryDirective } from './recovery-directive.js';
import { classifyStepAttempt } from './step-attempt.js';
import { expertPilotEnabled, clarificationMessages, validateBoundInquiryInterpretation, validateInterpretationClarification } from './interpretation-clarification.js';
import { verifiedMathEnabled, buildMathReference, verifiedMathPrompt, validateNaturalMath } from './verified-math.js';
import { createRectangleWorkspace, workspaceSelectionPrompt, workspaceResponseFormat, renderWorkspaceResponse } from './rectangle-math-workspace.js';
import { buildAuthoredTeachingCatalog, hasAuthoredOpenConcernSupport, authoredTeachingSelectionPrompt, NO_RELEVANT_AUTHORED_SUPPORT_ID, renderAuthoredTeachingSelection, selectAuthoredTeachingCandidate, previouslyDeliveredDirectConcern, sourceGroundedConcernCandidate, usesAuthoredTeachingSelection, createStudentDeliveryReceipt, studentDeliverySupportFact, renderStudentDeliveryNotice, resolveStudentDeliveryCopy, selectConnectedInstructionalContinuation, currentWorkDisposition, selectCurrentWorkSource, exactUnknownWorkClarification } from './authored-teaching-selection.js';
import { numericResultAssertionStatus } from './numeric-result-evidence.js';
import {
  buildCompletionClose,
  buildOpenConcernRouteState,
  buildOpenConcernRepeatHandoff,
  classifyCompletionTurn,
  learnerConfirmsConcernResolved,
  shouldTutorHandleOpenConcern,
} from './completion-close.js';

function guardFailureSummary(mathGuard) {
  const failures = Array.isArray(mathGuard?.failures) ? mathGuard.failures : [];
  return failures
    .map((failure) => failure?.code || failure?.reason || 'guard_reject')
    .filter(Boolean)
    .join(', ') || 'guard_reject';
}

function liveCurrentAlgebraicProofView(cart, session, message, turn, locale, completedCalculation = null) {
  const receipt = acceptedSolutionCompletion(cart, session);
  if (!receipt || receipt.schema !== 'maestro.solution-completion.v1'
    || receipt.conclusion?.message !== String(message || '')
    || (cart?.problem_contract && (!completedCalculation
      || receipt.conclusion?.completed_calculation_sha256
        !== createHash('sha256').update(completedCalculation).digest('hex')))
    || receipt.conclusion?.history_index !== (Array.isArray(session.history) ? session.history.length : 0)) return null;
  const provenance = createSolutionCompletionProvenance(receipt, turn);
  if (!provenance) return null;
  const proofSession = { ...session, solutionCompletionProvenance: provenance };
  const facts = acceptedAlgebraicResultFacts(cart, proofSession, locale);
  if (facts.length !== 2 || facts.some(fact => fact.turn !== turn)
    || new Set(facts.map(fact => fact.role)).size !== 2
    || !facts.some(fact => fact.role === 'source_result')
    || !facts.some(fact => fact.role === 'choice_match')) return null;
  return { session: proofSession, facts, receipt, provenance };
}

function guardFailureCodes(mathGuard) {
  return guardFailureSummary(mathGuard).split(/,\s*/).filter(Boolean);
}

function guardReplyPreview(reply) {
  return String(reply || '').replace(/\s+/g, ' ').trim().slice(0, 360);
}

function traceOpenConcernRoute(stage, data) {
  if (process.env.MAESTRO_TRACE_OPEN_CONCERN !== 'true') return;
  console.info(`MAESTRO_OPEN_CONCERN_TRACE ${JSON.stringify({ stage, ...data })}`);
}

function traceAuthoredHelp(data) {
  if (process.env.MAESTRO_TRACE_AUTHORED_HELP !== 'true') return;
  console.info(`MAESTRO_AUTHORED_HELP_TRACE ${JSON.stringify(data)}`);
}

function completionConcernReplyOptions(concern) {
  return concern ? { completionConcernSupport: true,
    completionConcernRouteId: concern.route?.id || null,
    kind: 'completion_concern', openConcernTurn: true } : {};
}

function sourceSubtaskMismatchPrompt(attempt, locale) {
  const operation = String(attempt?.operation || '').trim();
  const wrongValue = String(attempt?.dependentMessage || '').trim();
  if (!operation || !wrongValue) return '';
  return pick({
    en: `${wrongValue} does not match the smaller calculation ${operation}. What result do you get for ${operation}?`,
    fr: `${wrongValue} ne correspond pas au petit calcul ${operation}. Quel résultat obtiens-tu pour ${operation} seulement?`,
  }, locale).value;
}

function solutionRouteTeachingSupport(route, locale) {
  if (!route) return null;
  const teachingExplanation = pick(route.teaching_explanation, locale).value;
  const teachingFollowups = (Array.isArray(route.teaching_followups) ? route.teaching_followups : [])
    .map(item => pick(item, locale).value)
    .map(value => String(value || '').trim())
    .filter(Boolean);
  if (!teachingExplanation && !teachingFollowups.length) return null;
  return {
    route_id: route.id || null,
    label: pick(route.label, locale).value || '',
    teaching_explanation: teachingExplanation || '',
    teaching_followups: teachingFollowups,
  };
}

export function completionConcernPrompt(cart, locale, route, latestMessage = '') {
  const language = locale === 'fr' ? 'French' : 'English';
  const problem = pick(cart?.problem_text, locale).value || cart?.problem_text || '';
  const diagram = pick(cart?.diagram?.description, locale).value || '';
  const routeLabel = pick(route?.label, locale).value || '';
  const routeSupport = solutionRouteTeachingSupport(route, locale);
  const routeSupportText = routeSupport ? [
    routeSupport.teaching_explanation,
    ...routeSupport.teaching_followups,
  ].filter(Boolean) : [];
  return `${language}. You are MAESTRO, a mathematics tutor. The server manages progress and verifies solution evidence. A verified solution is not an answer to a new student concern. The route's completion wording is closing copy only: do not repeat it as teaching or use it to dismiss, replace, or answer the latest question. Read the latest student message as the question to answer now. Answer it directly and naturally using the conversation, problem, diagram, and supported mathematics. Preserve correct work; correct only source-contradicted work; distinguish what the source verifies from what remains uncertain. Do not restart the lesson, ask for work already supplied, or force a reflection question. If the source cannot resolve the concern, name what is unclear and ask one specific clarification. Do not invent facts or claim understanding the student has not shown. Use plain text and at most 80 words.
LATEST STUDENT MESSAGE:
${String(latestMessage || '').trim()}
PROBLEM:
${problem}
${diagram ? `SOURCE DIAGRAM:
${diagram}
` : ''}${routeLabel ? `SUPPORTED SOLUTION ROUTE (context only):
${routeLabel}` : ''}${routeSupportText.length ? `
AUTHORED ROUTE SUPPORT (source context only; use only when it addresses the latest concern):
${routeSupportText.map(text => `- ${text}`).join('\n')}` : ''}`;
}

function appendGuardDiagnostics(emitOptions, stage, mathGuard, reply) {
  const priorFailures = Array.isArray(emitOptions.guard_failures) ? emitOptions.guard_failures : [];
  const priorStages = emitOptions.guard_stage ? String(emitOptions.guard_stage).split('+') : [];
  const priorPreviews = Array.isArray(emitOptions.guard_reply_previews)
    ? emitOptions.guard_reply_previews
    : (emitOptions.guard_reply_preview ? [emitOptions.guard_reply_preview] : []);
  emitOptions.guard_failures = [...new Set([...priorFailures, ...guardFailureCodes(mathGuard)])];
  emitOptions.guard_stage = [...new Set([...priorStages, stage])].join('+');
  emitOptions.guard_reply_previews = [...priorPreviews, guardReplyPreview(reply)].filter(Boolean);
  emitOptions.guard_reply_preview = emitOptions.guard_reply_previews[0] || null;
  if (process.env.MAESTRO_TRACE_TUTOR_GUARD === 'true') {
    console.info(`MAESTRO_TUTOR_GUARD_STAGE ${JSON.stringify({
      stage,
      failures: mathGuard.failures,
      reply_preview: guardReplyPreview(reply),
    })}`);
  }
}

class TutorReplyRejectedError extends Error {
  constructor(activeStepId, diagnostics = {}) {
    super(`No contract-safe tutor fallback for ${activeStepId || 'unknown step'}`);
    this.name = 'TutorReplyRejectedError';
    this.diagnostics = diagnostics;
  }
}

/**
 * A question-free recovery scaffold that still makes exactly one request.
 *
 * The ladder previously demanded a literal `?`, which rejected authored,
 * source-grounded imperative scaffolds ("Checkpoint: … Write the proportion with
 * BC = 120 opposite angle A and AC = 128 opposite angle B = 126 degrees.") on 9
 * of 15 steps across s4q06 and s4q17, pushing recovery toward its throwing
 * branch and producing avoidable outages. A clear directive is legitimate
 * teaching; what must stay excluded is a scaffold that issues several competing
 * asks, because the learner then does not know what to do next.
 *
 * Locale-parameterised imperative verbs only — no cartridge IDs, no phrase
 * whitelists.
 */
/**
 * A recovery scaffold is usable when it makes exactly ONE request of the learner.
 * The rule now lives in `lib/recovery-directive.js` so the emit-time guard in
 * `tutor-math-guard.js` applies the identical definition and the two cannot drift.
 */

function finalContractFallback(locale, allLit, buildLocalTutorReply, cart, session, message, activeStepId = null) {
  if (allLit) return buildLocalTutorReply(cart, session, message, locale);
  // `requireActiveQuestion` stops a scaffold handing back an empty "what next?". A
  // source-authored misconception correction is a COMPLETE reply, and demanding a question
  // mark from it made the only relevant support unreachable: in the saved s4q02 turn the
  // learner restated the signed-value misconception, the draft was rejected for affirming
  // progress on an unverified task, every question-shaped rung was illegal, and the turn
  // contained a 503. Mathematical and disclosure guards are identical either way.
  const isSafeCandidate = (candidate, { requireQuestion = true } = {}) => evaluateTutorReply(candidate, {
    cart,
    activeStepId,
    session,
    studentMessage: message,
    requireActiveQuestion: requireQuestion,
    locale,
  }).allow;
  // A generated correction can be rejected even though the learner's declared
  // misconception was correctly identified. Before falling back to a generic
  // active-step scaffold, retain that misconception's authored owner. The
  // candidate still uses the unchanged active step and the full delivery guard;
  // it gains no authority to reveal future evidence or redirect progression.
  const conceptIds = [...new Set([
    ...(cart?.concept_order || []),
    ...Object.keys(cart?.concepts || {}),
  ])];
  for (const conceptId of conceptIds) {
    const match = tutorTeachesListedMisconception(message, cart, conceptId, locale);
    if (!match) continue;
    const localized = cart?.concepts?.[conceptId]?.misconceptions?.[match.key];
    const correction = typeof localized === 'string'
      ? localized.trim()
      : String(localized?.[locale] || localized?.en || '').trim();
    if (
      correction
      && !isRepeatedTutorReply(session, correction)
      && !wouldExceedTutorReplyRepeatLimit(session, correction)
      && isSafeCandidate(correction, { requireQuestion: false })
    ) {
      return correction;
    }
  }
  const localizedRecovery = cart?.concepts?.[activeStepId]?.recovery_scaffold;
  let recoveryQuestion = typeof localizedRecovery === 'string'
    ? localizedRecovery.trim()
    : String(localizedRecovery?.[locale] || localizedRecovery?.en || '').trim();
  // An answer step's authored scaffold frequently restates the answer-bearing option list;
  // the guard rightly rejects that (unverified_task_answer_judgment +
  // affirmed_student_misconception on the saved s4q02 turn), leaving no legal rung. Reference
  // the problem's choices instead of enumerating the answer option — shared and declarative.
  if (activeStepId && isAnswerConceptId(activeStepId) && /^\s*[A-D][).]\s/m.test(recoveryQuestion)) {
    recoveryQuestion = locale === 'fr'
      ? 'Compare ton ordre aux choix de l\'énoncé et indique la lettre qui correspond à ce que tu as trouvé.'
      : 'Compare your order with the choices in the problem and name the letter that matches what you found.';
  }
  // A recovery scaffold is usable when it makes exactly ONE request of the
  // learner. That request may be an imperative ("Write the proportion with
  // BC = 120 opposite angle A…") rather than a question: requiring a question
  // mark rejected 9 of 15 authored, source-grounded scaffolds across s4q06 and
  // s4q17 and pushed the ladder toward its throwing branch. A clear directive is
  // a legitimate teaching move; two or more competing asks are not.
  const recoveryRequests = (recoveryQuestion.match(/[?？]/g) || []).length;
  const recoveryUsable = recoveryQuestion && (
    recoveryRequests === 1
    || (recoveryRequests === 0 && isSingleRecoveryDirective(recoveryQuestion, locale))
  );
  if (
    recoveryUsable
    && !studentMoveNeedsSupport(classifyStudentMove(message, locale),
      classifyStepAttempt(cart, activeStepId, message, locale, { session }))
    && !isRepeatedTutorReply(session, recoveryQuestion)
    && !wouldExceedTutorReplyRepeatLimit(session, recoveryQuestion, 1)
    && isSafeCandidate(recoveryQuestion)
  ) {
    return recoveryQuestion;
  }
  const smallerOperation = buildSmallerOperationReply(cart, session, activeStepId, locale);
  if (
    smallerOperation
    && !isRepeatedTutorReply(session, smallerOperation)
    && isSafeCandidate(smallerOperation)
  ) {
    return smallerOperation;
  }
  const escalated = buildLocalTutorReply(cart, session, message, locale, {
    progressed: false,
    scaffoldTier: 3,
    contractFallback: true,
  });
  if (
    escalated
    && !isRepeatedTutorReply(session, escalated)
    && !wouldExceedTutorReplyRepeatLimit(session, escalated)
    && isSafeCandidate(escalated)
  ) {
    return escalated;
  }
  // LAST RESORT before failing the turn: an authored, guard-approved recovery
  // scaffold is still real teaching.
  //
  // The preference above skips the scaffold when the learner needs richer support,
  // which is a sensible ORDERING. It is not a reason to abandon the learner: on
  // s4q06 `understands_goal` has no source operations, so buildSmallerOperationReply
  // returned '' and escalation produced nothing usable, leaving the authored
  // scaffold — which passes every guard — unused while the turn 503'd. Three of
  // four plausible openers failed that way, including a capable student correctly
  // naming the sine law, while "I'm not sure where to start" succeeded. Emitting
  // authored teaching beats reporting a service failure to a student.
  if (
    recoveryUsable
    && !isRepeatedTutorReply(session, recoveryQuestion)
    && !wouldExceedTutorReplyRepeatLimit(session, recoveryQuestion, 1)
    && isSafeCandidate(recoveryQuestion)
  ) {
    return recoveryQuestion;
  }
  // Support is genuinely exhausted. Return honest containment rather than throwing so the
  // request boundary never reports a 503 for an in-scope teaching dead end: name the
  // limitation, keep it reportable, offer one next action. A legal rung above always wins;
  // the caller still re-validates the result. This is containment, not teaching acceptance.
  appendInsightEvent(session, {
    turn: nextSessionTurn(session),
    type: 'teaching_support',
    concept_id: activeStepId || null,
    source_id: 'recovery.support_exhausted',
  });
  return buildExhaustedSupportReply(cart, session, activeStepId, locale);
}

/** Keep an unexpected fallback-builder failure inside the student reply path. */
export function safeFinalContractFallback(locale, allLit, buildLocalTutorReply, cart, session, message, activeStepId = null) {
  try {
    const reply = finalContractFallback(locale, allLit, buildLocalTutorReply, cart, session, message, activeStepId);
    if (typeof reply === 'string' && reply.trim()) return reply;
  } catch {
    try { console.warn('MAESTRO fallback failed; using the safe student prompt.'); } catch {}
  }
  return pick({
    en: "I can't verify a reply right now. What part of this calculation would you like to check?",
    fr: 'Je ne peux pas vérifier une réponse pour le moment. Quelle partie du calcul veux-tu examiner ?',
  }, locale).value;
}

function addUsage(base, extra) {
  if (!extra) return base;
  if (!base) return extra;
  const out = { ...base, raw: base.raw };
  for (const field of [
    'calls',
    'prompt_tokens',
    'completion_tokens',
    'total_tokens',
    'cached_tokens',
    'cache_miss_tokens',
    'reasoning_tokens',
  ]) {
    out[field] = (Number(base[field]) || 0) + (Number(extra[field]) || 0);
  }
  return out;
}

const SUPERSCRIPT_DIGITS = {
  '⁰': '0', '¹': '1', '²': '2', '³': '3', '⁴': '4',
  '⁵': '5', '⁶': '6', '⁷': '7', '⁸': '8', '⁹': '9',
};

const REDACTION_PLACEHOLDERS = [
  '[value to compute]',
  '[valeur à calculer]',
  'the expression to check',
  'l’expression à vérifier',
  'the statement to check',
  'l’énoncé à vérifier',
];

/**
 * Mathematical items in `text`: signed numbers (with separators collapsed so "14 940"
 * and "14940" are one value) and the operator/relation symbols around them.
 *
 * This is deliberately NOT an equivalence proof. It reports items the sanitized reply
 * carries that the pre-sanitization text did not, so an altered sign, exponent or
 * operator cannot pass as a silent change. Order and relationship are not judged here;
 * the mathematical and disclosure guards remain the authority on truth.
 */
function mathItems(text) {
  const compact = String(text || '')
    .replace(/[\s\u00a0]/g, '')
    .replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹]/g, ch => SUPERSCRIPT_DIGITS[ch] || ch)
    .replace(/[−–—]/g, '-');
  const items = [];
  const pattern = /[-+]?\d+(?:[.,]\d+)?(?:\^[-+]?\d+)?|[=≈<>≤≥*/^]|[+](?![.\d])/g;
  let match;
  while ((match = pattern.exec(compact))) items.push(match[0]);
  return items;
}

/**
 * True when redaction left nothing the learner can act on: every remaining character is
 * punctuation, markup or a redaction placeholder. Such a reply is not teaching, so the
 * turn must fall through to the existing bounded recovery instead of being delivered.
 */
export function isUnusableSanitizedReply(reply) {
  let stripped = String(reply || '');
  for (const placeholder of REDACTION_PLACEHOLDERS) stripped = stripped.split(placeholder).join(' ');
  stripped = stripped.replace(/[\s*_`#>\-–—:;,.!?()\[\]"'’]+/g, ' ');
  return stripped.trim().length < 3;
}

/**
 * Items present in the sanitized reply that the pre-sanitization text did not carry,
 * counted as a multiset so a duplicated value also registers. Sanctioned redaction may
 * remove content; it may never add or alter an item. Empty is the expected result.
 * A non-empty result is a real change, not proof of mathematical inequivalence.
 */
export function changedMathItems(candidate, visible) {
  const remaining = new Map();
  for (const item of mathItems(candidate)) remaining.set(item, (remaining.get(item) || 0) + 1);
  const changed = [];
  for (const item of mathItems(visible)) {
    const count = remaining.get(item) || 0;
    if (count > 0) remaining.set(item, count - 1);
    else changed.push(item);
  }
  return changed;
}

/**
 * Honest containment for a step whose available support is exhausted. The pre-emit repeat
 * owner previously re-emitted the identical rejected paragraph — the saved s4q02 run
 * shipped the same text for eight consecutive turns while recording the repetition each
 * time. This states the specific limitation, keeps the unresolved issue reportable, and
 * offers one explicit next action that is not the same demand again. It invents no
 * teaching, grants no mastery, and is never used to replace a legal reply.
 */
function buildExhaustedSupportReply(cart, session, activeStepId, locale = DEFAULT_LOCALE) {
  const step = (activeStepId && humanizeConceptId(activeStepId, locale))
    || (locale === 'fr' ? 'cette étape' : 'this step');
  // No promise of future verification: the only action the system actually performs is
  // recording the unresolved point for the tutor, which is what this states.
  return locale === 'fr'
    ? `Je n'ai plus d'explication vérifiée à te proposer pour « ${step} ». Ce point est noté comme non résolu pour ton tuteur. Prochaine action : quelle règle veux-tu appliquer ici ?`
    : `I do not have further verified support to offer for "${step}". This point is recorded as unresolved for your tutor. Next action: which rule do you want to apply here?`;
}

/**
 * Explicit handoff for a step whose support is exhausted and whose limitation has already
 * been delivered (a second consecutive exhausted turn). `attempt` selects a distinct
 * wording so two consecutive exhausted turns can never ship the same paragraph, and the
 * text never promises an action the system cannot perform.
 */
function buildSupportExhaustedHandoff(activeStepId, locale = DEFAULT_LOCALE, attempt = 1) {
  const step = (activeStepId && humanizeConceptId(activeStepId, locale))
    || (locale === 'fr' ? 'cette étape' : 'this step');
  if (locale === 'fr') {
    return attempt <= 1
      ? `Pour « ${step} », je n'ai plus de support vérifié à ajouter : c'est noté comme non résolu. Sur quelle autre étape veux-tu travailler ?`
      : `« ${step} » reste non résolu de mon côté, sans nouveau support vérifié à ajouter. Quelle autre étape veux-tu travailler maintenant ?`;
  }
  return attempt <= 1
    ? `For "${step}" I have no further verified support to add: it is recorded as unresolved. Which other step would you like to work on?`
    : `"${step}" stays unresolved on my side with no further verified support to add. Which step would you like to work on now?`;
}

/** Phase 5 — validate + shape visible student text before emit. */
export function prepareVisibleReply(reply, mode, options, ctx) {
  const {
    cart,
    session,
    message,
    completedCalculation = null,
    completedCalculationVersion = null,
    selectedChoiceId = null,
    learnerAction = null,
    turnRequestId,
    locale,
    litAtTurnStart,
    targetIdAtTurnStart,
    wasAllLitAtTurnStart,
    deps,
  } = ctx;

  if (session.pendingQuestionThreadConfirmation?.request_id !== turnRequestId) {
    delete session.pendingQuestionThreadConfirmation;
  }
  const {
    getNextBlockedConcept,
    buildLocalTutorReply,
    enforcePreMasteryCompletionBoundary,
    redactPreMasteryLeakage,
  } = deps;

  // Delivery can close a verified solution without claiming every method was mastered.
  const lessonComplete = isLessonComplete(cart, session);
  // The server-selected authored explanation task may teach without an
  // artificial follow-up question. Mathematical and evidence guards still run.
  const requireActiveQuestion = tutorReplyRequiresActiveQuestion({
    lessonComplete,
    authoredExplanationSelected: ctx.authoredExplanationSelected || options.authoredExplanationSelected,
    completeReply: options.completeReply,
    openConcernTurn: options.openConcernTurn,
  });
  const newlyCompleted = !wasAllLitAtTurnStart && lessonComplete;
  let replyMode = mode;
  let emitOptions = { ...options };
  const currentProofView = emitOptions.inquiryInterpretation?.resultCloseAuthorized === true
    ? liveCurrentAlgebraicProofView(cart, session, message, nextSessionTurn(session), locale, completedCalculation) : null;
  if (emitOptions.inquiryInterpretation?.resultCloseAuthorized === true && !currentProofView) {
    throw new TutorReplyRejectedError(targetIdAtTurnStart, emitOptions);
  }
  const guardSession = currentProofView?.session || session;
  // Selection metadata describes the selected authored reply. A completion,
  // fallback or deeper scaffold replacing it cannot report that reply as help
  // delivered to the learner. Observed learner errors live in separate events.
  const invalidateReplacedAuthoredDelivery = replacementSource => {
    delete emitOptions.authoredSourceId;
    delete emitOptions.authoredSupportConceptId;
    delete emitOptions.addressesClaimIds;
    delete emitOptions.studentDeliverySourceId;
    delete emitOptions.studentDeliveryReceipt;
    if (emitOptions.pedagogy_source === 'authored_selection') {
      emitOptions.pedagogy_source = replacementSource;
    }
  };
  const completionReply = newlyCompleted && replyMode !== 'local-fallback'
    && !options.completionConcernSupport
    ? buildLocalTutorReply(cart, session, message, locale)
    : reply;
  let boundedReply = lessonComplete ? completionReply : enforcePreMasteryCompletionBoundary(completionReply, cart, session, locale);
  if (boundedReply !== reply) invalidateReplacedAuthoredDelivery('cartridge');

  const [guardStepId] = getNextBlockedConcept(cart, session);
  const guardActiveId = emitOptions.coachedStepId || guardStepId || targetIdAtTurnStart;
  const fallbackAfterRejection = (stage, guard, rejectedReply) => {
    appendGuardDiagnostics(emitOptions, stage, guard, rejectedReply);
    invalidateReplacedAuthoredDelivery(lessonComplete ? 'contract_fallback' : 'contract_guard');
    if (ctx.allowContractFallback === false) throw new TutorReplyRejectedError(guardActiveId, emitOptions);
    const authorizedScope = runtimeConcernDispositionScope(session, emitOptions.questionTurnDisposition,
      { turn: nextSessionTurn(session), requestId: ctx.turnRequestId, message });
    if (authorizedScope !== null) {
      const nextPending = projectRuntimeConcernPendingAfterTurn(session, emitOptions.questionTurnDisposition,
        { turn: nextSessionTurn(session), requestId: ctx.turnRequestId, message });
      if (nextPending === true) {
        emitOptions.coachedStepId = null;
        emitOptions.openConcernTurn = true;
        emitOptions.kind = 'student_question_unresolved';
        emitOptions.completeReply = true;
        return buildOpenConcernRepeatHandoff(locale);
      }
      return safeFinalContractFallback(locale, lessonComplete, buildLocalTutorReply, cart, session, message, guardActiveId);
    }
    if (ownsRuntimeConcernDisposition(session, emitOptions.questionTurnDisposition)) {
      return safeFinalContractFallback(locale, lessonComplete, buildLocalTutorReply, cart, session, message, guardActiveId);
    }
    const learnerIntent = classifyLearnerIntent(message, locale, classifyStudentMove(message, locale));
    if (emitOptions.openConcernTurn || learnerIntent.unresolved_concern === true) {
      // A rejected answer to an unresolved question must not send the learner
      // back to whichever graph step happens to be active or repeat unrelated
      // source text. Preserve the work and record the unanswered question
      // without attributing it to an unrelated concept. A verified solution
      // does not make a rejected concern answered: keep the session open so
      // the Student and Tutor views do not claim a clean finish.
      const sourceId = emitOptions.openConcernTurn
        ? 'recovery.open_concern.guard_rejected'
        : 'recovery.student_question.guard_rejected';
      const turn = nextSessionTurn(session);
      markLegacyLearnerQuestionPending(session, true, emitOptions.questionTurnDisposition,
        { turn, requestId: ctx.turnRequestId, message });
      if (!(session.analytics?.events || []).some(event => event.turn === turn
        && event.source_id === sourceId)) {
        appendInsightEvent(session, {
          turn,
          type: 'teaching_support',
          concept_id: null,
          source_id: sourceId,
        });
      }
      emitOptions.coachedStepId = null;
      emitOptions.kind = emitOptions.openConcernTurn
        ? 'completion_concern_unresolved' : 'student_question_unresolved';
      emitOptions.completeReply = true;
      return buildOpenConcernRepeatHandoff(locale);
    }
    return safeFinalContractFallback(locale, lessonComplete, buildLocalTutorReply, cart, session, message, guardActiveId);
  };
  const enforcePromptFocus = replyMode !== 'misconception'
    && replyMode !== 'clarification'
    && replyMode !== 'interpretation_clarification'
    && !['misconception', 'clarification'].includes(emitOptions.pedagogy_source);
  if (!['guardrail', 'engagement'].includes(replyMode)) {
    const mathGuard = evaluateTutorReply(boundedReply, {
      cart,
      activeStepId: guardActiveId,
      session: guardSession,
      studentMessage: message,
      requireActiveQuestion,
      locale,
      enforcePromptFocus,
    });
    if (!mathGuard.allow) {
      const rejectedReply = boundedReply;
      boundedReply = fallbackAfterRejection('draft', mathGuard, rejectedReply);
      replyMode = lessonComplete ? 'local-fallback' : 'guardrail';
      emitOptions.pedagogy_source = lessonComplete ? 'contract_fallback' : 'contract_guard';
      emitOptions.coachedStepId = emitOptions.openConcernTurn ? null : guardActiveId;
    }
  }

  const conceptDelta = Math.max(0, session.litCount - litAtTurnStart);
  const acknowledgementSupported = conceptDelta > 0
    || ['partial', 'complete'].includes(emitOptions.attemptLevel);
  const skipPraiseNeutralize = ['engagement', 'misconception', 'guardrail'].includes(replyMode);
  const praiseNeutralized = skipPraiseNeutralize
    ? boundedReply
    : neutralizeDesyncPraise(boundedReply, conceptDelta, lessonComplete, acknowledgementSupported);
  let visibleReply = redactPreMasteryLeakage(stripInternalTrackerLanguage(praiseNeutralized), cart, guardSession, locale,
    { studentMessage: message, includeAcceptedAlgebraicFacts: Boolean(currentProofView) });
  const finalGuard = evaluateTutorReply(visibleReply, {
    cart,
    activeStepId: guardActiveId,
    session: guardSession,
    studentMessage: message,
    requireActiveQuestion,
    locale,
    enforcePromptFocus,
  });
  if (!lessonComplete && !['guardrail', 'local-fallback'].includes(replyMode)) {
    // Delivery sanitation is server-owned, so surface-text identity is not the invariant:
    // a sanctioned redaction deliberately changes the text. The previous blanket
    // `visibleReply !== reply` rejection could therefore only ever fire on the server's
    // own redactions. It discarded otherwise-valid teaching and replaced it with a
    // generic fallback; four lessons in
    // `data/benchmarks/bank-recordings/unified-transfer-20260913-run2/` then exhausted
    // their bounded retries and terminated.
    // Two properties are checked instead. Mathematical truth, answer disclosure, focus
    // and repetition remain enforced by finalGuard and the checks that follow.
    const isVerifiedCandidate = reply === ctx.verifiedMathCandidate
      || options.pedagogy_source === 'authored_selection';
    const unusable = isUnusableSanitizedReply(visibleReply);
    const changed = isVerifiedCandidate ? changedMathItems(boundedReply, visibleReply) : [];
    if (unusable || changed.length) {
      finalGuard.allow = false;
      finalGuard.failures.push({
        code: 'verified_math_changed_after_validation',
        severity: 'critical',
        detail: unusable
          ? 'sanitized reply is no longer usable teaching'
          : `sanitation added or altered mathematical items: ${changed.join(', ')}`,
      });
    }
  }
  if (!finalGuard.allow) {
    const rejectedReply = visibleReply;
    visibleReply = fallbackAfterRejection('final', finalGuard, rejectedReply);
    replyMode = lessonComplete ? 'local-fallback' : 'guardrail';
    emitOptions.pedagogy_source = lessonComplete ? 'contract_fallback' : 'contract_guard';
  }

  // Single emission choke point. No delivery path may hand the learner the same
  // ineffective request again. Individual paths (LLM draft, guard repair, idle
  // scaffolds) each screen their own candidate, but a later transformation or a
  // contract fallback can still land on the previous ask, so the last check
  // before emit has to be here.
  //
  // This is progress-aware, not verbatim: a new introductory sentence in front
  // of the same request is still a loop. It is deliberately NOT a loop when the
  // graph advanced, when the scaffold went deeper, or when the reply adds real
  // new content (a definition, a worked partial calculation, a different
  // representation) — an explanation that does not advance the graph is still
  // teaching. Prefer a different legal reply; if none exists, keep this one
  // rather than failing the turn, and always record the repeat so it stays
  // observable instead of shipping as healthy delivery.
  const repeatContext = {
    graphAdvanced: conceptDelta > 0,
    depthChanged: !emitOptions.openConcernTurn && Boolean(emitOptions.scaffoldDepthChanged),
    openConcernPending: Boolean(emitOptions.openConcernTurn),
    // An explicit "say that again" is a legitimate reason to repeat teaching.
    recapRequested: messageRequestsRecap(message),
  };
  const repeatReason = lessonComplete ? null : ineffectiveRepeatReason(session, visibleReply, repeatContext);
  if (repeatReason) {
    appendGuardDiagnostics(
      emitOptions,
      'final',
      { allow: false, failures: [{ code: 'repeated_ineffective_tutor_request', severity: 'critical', detail: repeatReason }] },
      visibleReply,
    );
    let alternative = '';
    if (!emitOptions.openConcernTurn) {
      try {
        alternative = safeFinalContractFallback(locale, lessonComplete, buildLocalTutorReply, cart, session, message, guardActiveId);
      } catch {
        // Every laddered candidate was itself a repeat. Fall through to containment.
        alternative = '';
      }
    }
    const guardAllows = candidate => evaluateTutorReply(candidate, {
      cart,
      activeStepId: guardActiveId,
      session,
      studentMessage: message,
      requireActiveQuestion,
      locale,
      enforcePromptFocus,
    }).allow;
    const stillRepeats = candidate => Boolean(ineffectiveRepeatReason(session, candidate, repeatContext));
    let replacement = alternative && !stillRepeats(alternative) && guardAllows(alternative)
      ? alternative
      : '';
    if (!replacement && !emitOptions.openConcernTurn) {
      // Last resort: change the scaffold DEPTH rather than only the wording. A
      // cosmetic lead-in would defeat the old verbatim fingerprint while leaving
      // the learner with the same unanswered ask, which is the loophole this
      // check exists to close. Walk the existing tier ladder for a genuinely
      // deeper rung, and only accept one that is both non-repeating and legal.
      for (const scaffoldTier of [2, 3, 4]) {
        const deeper = buildLocalTutorReply(cart, session, message, locale, {
          progressed: false,
          scaffoldTier,
          contractFallback: true,
        });
        if (deeper && !stillRepeats(deeper) && guardAllows(deeper)) {
          replacement = deeper;
          break;
        }
      }
    }
    if (replacement) {
      invalidateReplacedAuthoredDelivery('contract_guard');
      visibleReply = replacement;
      if (replacement === alternative) {
        replyMode = 'guardrail';
        emitOptions.pedagogy_source = 'contract_guard';
        emitOptions.coachedStepId = guardActiveId;
      }
    } else {
      // Explicit, ordered outcomes — the rejected paragraph is NEVER retained. The previous
      // version silently re-shipped it whenever the limitation failed validation or itself
      // repeated (an uncovered fall-through), and its wording promised a joint verification
      // the system cannot perform.
      //  1. relevant authored support the cartridge has not delivered yet;
      //  2. the specific limitation, accurately reported;
      //  3. a distinct handoff so two consecutive exhausted turns cannot ship the same text.
      let unusedSupport = '';
      if (!emitOptions.openConcernTurn) {
        try {
          const context = authoredClarificationTeachingContext(cart, session, locale, guardActiveId, {
            latestMessage: message,
            studentMove: classifyStudentMove(message, locale),
          });
          unusedSupport = (context?.explanations || [])
            .map(text => String(text || '').trim())
            .filter(Boolean)
            .join('\n\n');
        } catch {
          unusedSupport = '';
        }
      }
      const limitation = emitOptions.openConcernTurn
        ? buildOpenConcernRepeatHandoff(locale)
        : buildExhaustedSupportReply(cart, session, guardActiveId, locale);
      const handoffs = [
        buildSupportExhaustedHandoff(guardActiveId, locale, 1),
        buildSupportExhaustedHandoff(guardActiveId, locale, 2),
      ];
      const candidates = emitOptions.openConcernTurn ? [limitation] : [unusedSupport, limitation, ...handoffs];
      const chosen = candidates.find(candidate => candidate && !stillRepeats(candidate) && guardAllows(candidate));
      // If none is legal, the handoff is still delivered in place of the rejected
      // paragraph: retaining it silently is the defect this branch exists to remove.
      // Never let an unrelated active-step handoff replace the learner's open
      // question. If its concern-specific fallback is not legal, keep the
      // concern-specific limitation visible rather than silently changing topic.
      invalidateReplacedAuthoredDelivery('contract_guard');
      visibleReply = chosen || (emitOptions.openConcernTurn
        ? limitation
        : handoffs.find(Boolean) || limitation);
      replyMode = 'guardrail';
      emitOptions.pedagogy_source = chosen && chosen === unusedSupport ? 'authored_support' : 'contract_guard';
      emitOptions.coachedStepId = guardActiveId;
      appendInsightEvent(session, {
        turn: nextSessionTurn(session),
        type: 'teaching_support',
        concept_id: emitOptions.openConcernTurn ? null : guardActiveId || null,
        source_id: emitOptions.openConcernTurn
          ? 'recovery.open_concern.repeat'
          : chosen && chosen === unusedSupport ? 'recovery.unused_support' : 'recovery.support_exhausted',
      });
      emitOptions.unresolvedRepeat = true;
      emitOptions.supportExhausted = true;
      if (emitOptions.openConcernTurn) emitOptions.completeReply = true;
    }
  }

  return {
    visibleReply,
    replyMode,
    emitOptions,
    leakageRedacted: visibleReply !== boundedReply,
  };
}

function authoredClarificationKey(context) {
  if (!context?.topic || !Array.isArray(context.explanations) || !context.explanations.length) return '';
  return JSON.stringify([context.topic, ...context.explanations]);
}

/** One deterministic retry after a model-backed authored clarification did not
 * resolve the same support request. The per-source key is consumed once for
 * the session, so later model turns cannot re-arm an explanation loop. */
export function selectRepeatedAuthoredClarificationRecovery({
  cart,
  session,
  message,
  locale = 'en',
  activeStepId,
  studentMove,
  attempt,
  flags,
} = {}) {
  if (['injection', 'quit', 'epistemic_challenge'].includes(studentMove?.class)) return null;
  const context = authoredClarificationTeachingContext(cart, session, locale, activeStepId, {
    latestMessage: message,
    studentMove,
    attempt,
  });
  const key = authoredClarificationKey(context);
  const used = Array.isArray(flags?.authoredClarificationRecoveryUsed)
    ? flags.authoredClarificationRecoveryUsed : [];
  if (!key
    || flags?.lastAuthoredClarificationDelivery !== 'llm'
    || flags?.lastAuthoredClarificationKey !== key
    || used.includes(key)) return null;
  return {
    reply: context.explanations.join('\n\n'),
    topic: context.topic,
    key,
  };
}

/** All delivery paths share this bounded recovery boundary before any emit. */
export async function prepareReplyWithRecovery(reply, mode, options, ctx) {
  const { deliveryFailure, allowRecovery = true, ...emitOptions } = options;
  const { cart, session, message, locale, deps, req, litAtTurnStart } = ctx;
  try {
    if (deliveryFailure) throw new TutorReplyRejectedError(ctx.targetIdAtTurnStart, emitOptions);
    return prepareVisibleReply(reply, mode, emitOptions, ctx);
  } catch (error) {
    if (!(error instanceof TutorReplyRejectedError)
      || !allowRecovery || !expertPilotEnabled(cart) || usesAuthoredTeachingSelection(cart)
      || session.litCount !== litAtTurnStart || ctx.deliveryRecoveryAttempted
      || !deps.isTutorLLMAvailable(req)) throw error;

    // Turn-local, not learner state. Neither a rejected candidate nor recovery
    // may re-evaluate evidence, recurse into recovery, or emit a partial turn.
    ctx.deliveryRecoveryAttempted = true;
    const [activeStepId] = deps.getNextBlockedConcept(cart, session);
    const tutorClient = deps.getTutorClient(req);

    const provider = tutorClient.provider;
    const studentMove = classifyStudentMove(message, locale);
    const contextPrompt = buildTutorPrompt(cart, session, locale, activeStepId, {
      latestMessage: message, studentMove, graphAdvanced: false, litDelta: 0,
      openConcern: Boolean(ctx.teachingQuestion), teachingQuestion: ctx.teachingQuestion,
      stuckCount: deps.getStuckCount(session, activeStepId),
      recoveryScaffold: deps.conceptRecoveryScaffold(cart.concepts?.[activeStepId], locale),
      attempt: classifyStepAttempt(cart, activeStepId, message, locale, { session }),
    });
    let completion;
    try {
      completion = await tutorClient.client.chat.completions.create(
        deps.buildCompletionOptions(provider, {
          model: tutorClient.model,
          messages: clarificationMessages({ contextPrompt, history: session.history, message, locale }),
          temperature: 0.2, max_tokens: 300,
        }), deps.llmRequestOptions(provider),
      );
    } catch (transportError) {
      deps.recordProviderFailure(provider);
      throw transportError;
    }
    deps.recordProviderSuccess(provider);
    const checked = validateInterpretationClarification(completion.choices?.[0]?.message?.content, {
      cart, session, activeStepId, message, locale,
    });
    if (!checked.allow) throw error;
    const recoveryOptions = {
      ...emitOptions, ...error.diagnostics,
      usage: addUsage(emitOptions.usage, deps.normalizeTokenUsage(completion.usage, {
        provider, model: tutorClient.model, source: 'maestro_interpretation_clarification',
      })),
      coachedStepId: activeStepId, pedagogy_source: 'interpretation_clarification',
      kind: 'interpretation_clarification', moveClass: studentMove.class,
      attemptLevel: 'none', attemptKind: 'tutor_uncertain',
    };
    // Guard the final, transformed text too. No second fallback or LLM loop.
    return prepareVisibleReply(checked.reply, 'interpretation_clarification', recoveryOptions,
      { ...ctx, allowContractFallback: false });
  }
}

function createFinalizeReply(ctx) {
  const {
    req,
    res,
    cart,
    session,
    message,
    completedCalculation = null,
    completedCalculationVersion = null,
    selectedChoiceId = null,
    turnRequestId,
    locale,
    sessionId,
    cartridgeId,
    fellBack,
    litAtTurnStart,
    targetIdAtTurnStart,
    wasAllLitAtTurnStart,
    turnGraphDelta,
    deps,
  } = ctx;

  // Capture before graph advancement changes which results are learner-known.
  const taskAttempt = sourceSubtaskAttempt(cart, session, targetIdAtTurnStart, message, locale);
  const answerTask = answerTaskReceipt(taskAttempt, targetIdAtTurnStart, message, session.history, locale);

  return async (reply, mode, options = {}) => {
    let prepared;
    try { prepared = await prepareReplyWithRecovery(reply, mode, options, ctx); }
    catch (error) {
      if (ctx.authoredHelpDiagnostic) traceAuthoredHelp({ ...ctx.authoredHelpDiagnostic, event: 'final',
        final_stage: 'guard_rejected', delivery_verified: false, error_type: error?.code || error?.name || 'guard_failure' });
      throw error;
    }
    let { visibleReply, replyMode, emitOptions, leakageRedacted } = prepared;
    if (emitOptions.deliveryFailure === true) delete emitOptions.inquiryInterpretation;
    if (cart?.problem_contract) {
      const sourceId = emitOptions.studentDeliverySourceId
        || (emitOptions.pedagogy_source === 'authored_selection' ? emitOptions.authoredSourceId : null);
      const noticeType = emitOptions.inquiryInterpretation?.inquiryScope === 'uncertain'
        ? 'attribution_unassessed' : 'source_unavailable';
      let receipt = createStudentDeliveryReceipt({ cart, sourceId,
        notice: sourceId ? null : (emitOptions.studentDeliveryNotice || noticeType),
        evaluatorCorrectionClaimId: emitOptions.evaluatorCorrectionClaimId || null,
        unknownWorkClaimId: emitOptions.unknownWorkClaimId || null,
        text: visibleReply, locale, session, message, requestId: turnRequestId, turn: nextSessionTurn(session) });
      if (!receipt) {
        if (emitOptions.evaluatorCorrectionClaimId) throw new Error('evaluator_correction_delivery_unverified');
        const notice = noticeType;
        const noticeText = renderStudentDeliveryNotice(notice, locale);
        const noticeOptions = { ...emitOptions, studentDeliveryNotice: notice,
          pedagogy_source: 'system_notice' };
        delete noticeOptions.studentDeliverySourceId;
        delete noticeOptions.authoredSourceId;
        delete noticeOptions.authoredSupportConceptId;
        delete noticeOptions.authoredExplanationSelected;
        delete noticeOptions.completionConcernSupport;
        delete noticeOptions.addressesClaimIds;
        // This fixed system limitation is already the final canonical notice.
        // Do not route it back through pedagogic recovery, which can rewrite it
        // and then make an exact notice receipt impossible to mint.
        const noticeGuard = evaluateTutorReply(noticeText, { cart, activeStepId: null,
          session, studentMessage: message, requireActiveQuestion: false, locale });
        if (noticeGuard.allow) {
          visibleReply = noticeText;
          emitOptions = noticeOptions;
          leakageRedacted = false;
          receipt = createStudentDeliveryReceipt({ cart, notice, text: noticeText, locale, session,
            message, requestId: turnRequestId, turn: nextSessionTurn(session) });
        }
      }
      if (!receipt) {
        if (ctx.authoredHelpDiagnostic) traceAuthoredHelp({ ...ctx.authoredHelpDiagnostic, event: 'final',
          final_stage: 'receipt_rejected', delivery_verified: false, final_source: emitOptions.pedagogy_source || null,
          delivery_notice: emitOptions.studentDeliveryNotice || null });
        throw new Error('student_delivery_unverified');
      }
      emitOptions.studentDeliveryReceipt = receipt;
      const work = emitOptions.currentWorkAssessment;
      if (work && (receipt.unknown_work?.claim_id === work.claim_id
        || (receipt.source?.source_id === work.authored_source_id
          && receipt.source?.concept_id === work.source_owner))) {
        appendInsightEvent(session, { turn: nextSessionTurn(session),
          type: 'student_work_disposition', disposition: work.disposition,
          claim_id: work.claim_id, source_id: work.source_id,
          source_sha256: work.source_sha256, source_owner: work.source_owner,
          assessment: work.assessment, syntax: work.syntax,
          provenance: work.provenance,
          ...(receipt.source ? { authored_source_id: receipt.source.source_id } : {}) });
      }
      delete emitOptions.currentWorkAssessment;
      if (ctx.authoredHelpDiagnostic) traceAuthoredHelp({ ...ctx.authoredHelpDiagnostic, event: 'final',
        final_stage: 'receipt_accepted', delivery_verified: true, final_source: emitOptions.pedagogy_source || null,
        delivery_notice: receipt.notice || null, receipt_source_id: receipt.source_id || null });
      if (emitOptions.pedagogy_source === 'system_notice') {
        appendInsightEvent(session, { turn: nextSessionTurn(session), type: 'system_support_unavailable',
          notice: receipt.notice, source_id: 'system.student_copy_unavailable' });
      }
    }
    const pendingScaffoldCandidates = Array.isArray(session.__pendingScaffoldCandidates)
      ? session.__pendingScaffoldCandidates : [];
    delete session.__pendingScaffoldCandidates;
    if (['local-fallback', 'guardrail'].includes(replyMode)
      && emitOptions.deliveryFailure !== true
      && emitOptions.pedagogy_source !== 'system_notice'
      && emitOptions.pedagogy_source !== 'authored_selection'
      && emitOptions.pedagogy_source !== 'misconception'
      && !emitOptions.studentDeliveryNotice) {
      const matchingScaffolds = pendingScaffoldCandidates.filter(candidate => candidate.reply === visibleReply);
      const distinct = new Map(matchingScaffolds.map(candidate => [
        JSON.stringify([candidate.reply, candidate.conceptId, candidate.level]), candidate,
      ]));
      if (distinct.size === 1) {
        const [candidate] = distinct.values();
        deps.recordScaffoldInsight?.(session, candidate.conceptId, candidate.level);
      }
    }
    const tutorClient = deps.getTutorClient(req);
    const deliveredCompletion = acceptedSolutionCompletion(cart, session);
    if (deliveredCompletion?.schema === 'maestro.solution-completion.v1'
      && deliveredCompletion.conclusion?.message === String(message || '')
      && !session.solutionCompletionProvenance) {
      session.solutionCompletionProvenance = createSolutionCompletionProvenance(
        deliveredCompletion, nextSessionTurn(session));
      if (session.solutionCompletionProvenance) appendInsightEvent(session, {
        type: 'verified_solution_completion', turn: session.solutionCompletionProvenance.original_turn,
        route_id: session.solutionCompletionProvenance.route_id,
        source_sha256: session.solutionCompletionProvenance.source_sha256,
        contract_sha256: session.solutionCompletionProvenance.contract_sha256,
        proof_sha256: session.solutionCompletionProvenance.proof_sha256,
      });
    }
    if (emitOptions.pedagogy_source === 'authored_selection' && emitOptions.authoredSourceId) {
      const deliveredSupportFact = studentDeliverySupportFact(emitOptions.studentDeliveryReceipt);
      const routeId = /^solution_routes\.([a-z0-9_]+)\./.exec(emitOptions.authoredSourceId)?.[1];
      const routeIdentity = routeId ? solutionRouteProvenanceIdentity(cart, routeId) : null;
      appendInsightEvent(session, { turn: nextSessionTurn(session), type: 'teaching_support',
        concept_id: deliveredSupportFact?.concept_id || null,
        source_id: emitOptions.completionConcernSupport
          ? 'completion.concern.authored_selection' : emitOptions.authoredSourceId,
        ...(routeIdentity ? { route_id: routeIdentity.route_id,
          source_sha256: routeIdentity.source_sha256, contract_sha256: routeIdentity.contract_sha256 } : {}),
        ...(Array.isArray(emitOptions.addressesClaimIds) && emitOptions.addressesClaimIds.length
          ? { addresses_claim_ids: emitOptions.addressesClaimIds } : {}),
        ...(emitOptions.completionConcernSupport || emitOptions.sourceRelationshipId
          ? { authored_source_id: deliveredSupportFact?.source_id || emitOptions.authoredSourceId } : {}),
        ...(deliveredSupportFact ? { delivered_support_fact: deliveredSupportFact } : {}),
        ...(emitOptions.sourceRelationshipId ? {
          source_relationship_id: emitOptions.sourceRelationshipId,
          source_fact_sha256: emitOptions.sourceFactSha256,
          source_display_reference_status: emitOptions.sourceDisplayReferenceStatus,
          ...(emitOptions.sourceDisplayReferenceStatus === 'rejected_unassessed'
            ? { source_display_reference: emitOptions.sourceDisplayReference } : {}),
        } : {}) });
    }
    // Corrective replies are assistance only once the final visible response
    // has survived recovery and delivery validation. Keep the misconception
    // observation separate, and bind the delivered help to the match's actual
    // concept owner rather than whichever graph step is currently active.
    if (emitOptions.pedagogy_source === 'misconception'
      && emitOptions.teachingSupportConceptId
      && cart?.concepts?.[emitOptions.teachingSupportConceptId]) {
      const deliveredSupportFact = studentDeliverySupportFact(emitOptions.studentDeliveryReceipt);
      appendInsightEvent(session, { turn: nextSessionTurn(session), type: 'teaching_support',
        concept_id: deliveredSupportFact?.concept_id || null, source_id: 'misconception.corrective_response',
        ...(deliveredSupportFact ? { authored_source_id: deliveredSupportFact.source_id,
          delivered_support_fact: deliveredSupportFact } : {}) });
    }
    if (emitOptions.completionConcernSupport && emitOptions.pedagogy_source === 'validated_llm') {
      appendInsightEvent(session, { turn: nextSessionTurn(session), type: 'teaching_support',
        concept_id: null, source_id: emitOptions.completionConcernRouteId
          ? `solution_routes.${emitOptions.completionConcernRouteId}.completion_concern_tutor`
          : 'completion.open_concern.tutor' });
    }
    // A delivered explanation is support, not proof that the learner's stated
    // doubt has disappeared. Keep the session open on this mixed answer+concern
    // turn; a later learner turn can close it without a compulsory reflection
    // question when no concern remains and no rejected answer is outstanding.
    if (emitOptions.openConcernTurn) projectLearnerQuestionPending(session);

    // This runs only after the visible reply has passed the shared delivery
    // boundary. A rejected reply never arms or consumes clarification recovery.
    const orchFlags = deps.ensureOrchestratorFlags(session);
    if (emitOptions.verificationClarificationKey) orchFlags.verificationClarificationKey = emitOptions.verificationClarificationKey;
    const deliveredClarification = emitOptions.authoredClarificationKey
      && ((emitOptions.authoredClarificationDelivery === 'llm'
          && emitOptions.pedagogy_source === 'validated_llm')
        || (emitOptions.authoredClarificationDelivery === 'direct'
          && emitOptions.pedagogy_source === 'clarification'));
    if (deliveredClarification) {
      orchFlags.lastAuthoredClarificationKey = emitOptions.authoredClarificationKey;
      orchFlags.lastAuthoredClarificationDelivery = emitOptions.authoredClarificationDelivery;
      if (emitOptions.authoredClarificationDelivery === 'direct') {
        const used = Array.isArray(orchFlags.authoredClarificationRecoveryUsed)
          ? orchFlags.authoredClarificationRecoveryUsed : [];
        orchFlags.authoredClarificationRecoveryUsed = [...new Set([
          ...used,
          emitOptions.authoredClarificationKey,
        ])];
      }
    } else {
      orchFlags.lastAuthoredClarificationKey = null;
      orchFlags.lastAuthoredClarificationDelivery = null;
    }

    return emitTurnBundle({
      req,
      res,
      cart,
      session,
      locale,
      message,
      completedCalculation,
      completedCalculationVersion,
      selectedChoiceId,
      turnRequestId,
      visibleReply,
      mode: replyMode,
      options: {
        ...emitOptions,
        ...(options.completedCalculationAssessment
          ? { completedCalculationAssessment: options.completedCalculationAssessment } : {}),
        leakageRedacted,
        moveClass: emitOptions.moveClass || session.orchestratorFlags?.lastMoveClass || null,
        student_intent: emitOptions.learner_action ? {
          declared_action: emitOptions.learner_action,
          source: 'learner_control',
        } : emitOptions.inquiryInterpretation ? {
          inquiry_scope: emitOptions.inquiryInterpretation.inquiryScope,
          learner_quote: emitOptions.inquiryInterpretation.quote,
          interpretation_status: emitOptions.inquiryInterpretation.inquiryScope === 'current_own'
            ? 'unverified_model_interpretation' : 'unassessed',
          surface_classification: classifyLearnerIntent(message, locale, classifyStudentMove(message, locale)),
        } : classifyLearnerIntent(message, locale, classifyStudentMove(message, locale)),
      },
      litAtTurnStart,
      targetIdAtTurnStart,
      answerTask,
      wasAllLitAtTurnStart,
      sessionId,
      cartridgeId,
      graphDelta: turnGraphDelta,
      tutorClient,
      fellBack,
      recordSessionTurn: deps.recordSessionTurn,
      persistSessionInsightSnapshot: deps.persistSessionInsightSnapshot,
      getNextBlockedConcept: deps.getNextBlockedConcept,
      buildTutorMeta: deps.buildTutorMeta,
      buildSessionAnalytics: deps.buildSessionAnalytics,
      ensureOrchestratorFlags: deps.ensureOrchestratorFlags,
      sendResponse: deps.sendStudentTurnResponse,
    });
  };
}

/**
 * Run one /api/chat turn — phase machine owner.
 * @returns {Promise<void|Response>} res.json already sent when complete
 */
export async function runChatTurn(ctx) {
  const {
    req,
    cart,
    session,
    message,
    completedCalculation = null,
    completedCalculationVersion = null,
    selectedChoiceId = null,
    learnerAction = null,
    turnRequestId,
    locale,
    litAtTurnStart,
    targetIdAtTurnStart,
    turnGraphDelta,
    flags,
    deps,
  } = ctx;

  const finalizeVisibleReply = createFinalizeReply(ctx);
  let jointTurnTransaction = null;
  let jointTurnTransactionFailed = false;
  let jointTurnUsage = null;
  let mathAssessment = null;
  let questionTurnDisposition = null;
  let workDisposition = null;
  const jointUnavailableReply = pick({
    en: 'I cannot verify a source-backed response to this message right now. Please try again.',
    fr: 'Je ne peux pas vérifier une réponse fondée sur la source pour ce message pour le moment. Réessaie.',
  }, locale).value;
  const tutorPromptMessage = completedCalculation
    ? `${message ? `${message}\n\n` : ''}${pick({ en: 'Completed calculation submitted separately', fr: 'Calcul terminé soumis séparément' }, locale).value}:\n${completedCalculation}`
    : message;
  const finalizeReply = (reply, mode, options = {}) => {
    if (!cart?.problem_contract) return finalizeVisibleReply(reply, mode, options);
    if (jointTurnTransactionFailed || !jointTurnTransaction) {
      const safeOptions = { ...options };
      delete safeOptions.inquiryInterpretation;
      delete safeOptions.completionConcernSupport;
      delete safeOptions.completionConcernRouteId;
      delete safeOptions.openConcernTurn;
      if (questionTurnDisposition) safeOptions.questionTurnDisposition = questionTurnDisposition;
      delete safeOptions.authoredSourceId;
      delete safeOptions.authoredSupportConceptId;
      delete safeOptions.authoredExplanationSelected;
      delete safeOptions.addressesClaimIds;
      if (['solution_close', 'mastery_close', 'completion_concern'].includes(safeOptions.kind)) delete safeOptions.kind;
      if (mathAssessment && completedCalculation) safeOptions.completedCalculationAssessment = mathAssessment;
      return finalizeVisibleReply(jointUnavailableReply, 'clarification', safeOptions);
    }
    const currentOwn = jointTurnTransaction.inquiryScope === 'current_own';
    const selected = jointTurnTransaction.selectedSource || null;
    const canonicalInterpretation = learnerAction ? null : {
      inquiryScope: jointTurnTransaction.inquiryScope,
      quote: jointTurnTransaction.quote,
      binding: jointTurnTransaction.binding,
      ...(jointTurnTransaction.uncertaintyTarget
        ? { uncertaintyTarget: jointTurnTransaction.uncertaintyTarget } : {}),
    };
    const projectedPending = projectRuntimeConcernPendingAfterTurn(session, questionTurnDisposition, {
      turn: nextSessionTurn(session), requestId: turnRequestId, message,
    });
    const currentProofView = liveCurrentAlgebraicProofView(cart, session, message,
      nextSessionTurn(session), locale, completedCalculation);
    const exactVerifiedClose = jointTurnTransaction.inquiryScope === 'no_current_inquiry'
      && options.kind === 'solution_close' && projectedPending === false && Boolean(currentProofView);
    const selectedHelpOwnsDelivery = learnerAction === 'help' && Boolean(selected) && currentOwn;
    const unknownWorkOwnsDelivery = learnerAction === 'work'
      && workDisposition?.kind === 'unknown_exact_span'
      && options.unknownWorkClaimId === workDisposition.claim.id
      && reply === exactUnknownWorkClarification(message, workDisposition.claim, locale);
    const authoredWorkOwnsDelivery = learnerAction === 'work'
      && workDisposition?.kind === 'supported_source_claim'
      && options.workSourceConceptId === workDisposition.conceptId
      && options.pedagogy_source === 'authored_selection'
      && resolveStudentDeliveryCopy(cart, options.authoredSourceId, locale)?.text === reply;
    const safeOptions = { ...options, usage: options.usage || jointTurnUsage,
      ...(canonicalInterpretation ? { inquiryInterpretation: canonicalInterpretation } : {}),
      ...(questionTurnDisposition ? { questionTurnDisposition } : {}) };
    if (learnerAction) {
      safeOptions.learner_action = learnerAction;
      delete safeOptions.inquiryInterpretation;
    }
    let visible = jointUnavailableReply;
    let visibleMode = 'clarification';
    if (selectedHelpOwnsDelivery) {
      delete safeOptions.evaluatorCorrectionClaimId;
      delete safeOptions.addressesClaimIds;
    }
    if (options.evaluatorCorrectionClaimId && !selectedHelpOwnsDelivery) {
      visible = reply;
      safeOptions.evaluatorCorrectionClaimId = options.evaluatorCorrectionClaimId;
      safeOptions.addressesClaimIds = [options.evaluatorCorrectionClaimId];
      delete safeOptions.authoredSourceId;
      delete safeOptions.authoredSupportConceptId;
      delete safeOptions.authoredExplanationSelected;
      delete safeOptions.studentDeliveryNotice;
      safeOptions.pedagogy_source = 'evaluator_correction';
      visibleMode = 'clarification';
    } else if (unknownWorkOwnsDelivery) {
      visible = reply;
      safeOptions.pedagogy_source = 'clarification';
      safeOptions.unknownWorkClaimId = workDisposition.claim.id;
      safeOptions.currentWorkAssessment = { disposition: 'unknown_exact_span',
        claim_id: workDisposition.claim.id, source_id: workDisposition.claim.source_id,
        source_sha256: workDisposition.claim.source_sha256,
        source_owner: null, assessment: workDisposition.claim.assessment,
        syntax: workDisposition.claim.syntax, provenance: workDisposition.claim.provenance };
      delete safeOptions.studentDeliveryNotice;
      delete safeOptions.authoredSourceId;
      delete safeOptions.authoredSupportConceptId;
      delete safeOptions.authoredExplanationSelected;
    } else if (selected && jointTurnTransaction.inquiryScope !== 'no_current_inquiry') {
      visible = selected.text;
      safeOptions.pedagogy_source = 'authored_selection';
      safeOptions.authoredSourceId = selected.id;
      safeOptions.studentDeliverySourceId = selected.studentCopyEntry?.source_id || selected.id;
      safeOptions.authoredSupportConceptId = selected.conceptId || null;
      safeOptions.authoredExplanationSelected = true;
      if (currentOwn) {
        safeOptions.completionConcernSupport = true;
        safeOptions.completionConcernRouteId = null;
        safeOptions.openConcernTurn = true;
      } else {
        delete safeOptions.completionConcernSupport;
        delete safeOptions.completionConcernRouteId;
        delete safeOptions.openConcernTurn;
      }
      visibleMode = 'clarification';
    } else if (exactVerifiedClose) {
      const sourceId = 'solution_routes.verified_result.completion_explanation';
      const checked = sourceId ? resolveStudentDeliveryCopy(cart, sourceId, locale) : null;
      if (!checked) {
        safeOptions.studentDeliveryNotice = jointTurnTransaction.inquiryScope === 'uncertain'
          ? 'attribution_unassessed' : 'source_unavailable';
        visible = renderStudentDeliveryNotice(safeOptions.studentDeliveryNotice, locale);
        safeOptions.pedagogy_source = 'system_notice';
      } else {
        visible = checked.text;
        safeOptions.studentDeliverySourceId = sourceId;
        safeOptions.authoredSourceId = sourceId;
        safeOptions.pedagogy_source = 'authored_selection';
      }
      visibleMode = mode;
    } else if (authoredWorkOwnsDelivery) {
      visible = reply;
      safeOptions.studentDeliverySourceId = options.authoredSourceId;
      safeOptions.authoredSupportConceptId = workDisposition.conceptId;
      safeOptions.authoredExplanationSelected = true;
      safeOptions.pedagogy_source = 'authored_selection';
      safeOptions.currentWorkAssessment = { disposition: 'supported_source_claim',
        claim_id: workDisposition.claim.id, source_id: workDisposition.claim.source_id,
        source_sha256: workDisposition.claim.source_sha256,
        source_owner: workDisposition.conceptId, assessment: workDisposition.claim.assessment,
        syntax: workDisposition.claim.syntax, provenance: workDisposition.claim.provenance,
        authored_source_id: options.authoredSourceId };
      delete safeOptions.studentDeliveryNotice;
      delete safeOptions.workSourceConceptId;
    } else if (jointTurnTransaction.inquiryScope === 'no_current_inquiry' && projectedPending === false) {
      const [nextBookletConcept] = deps.getNextBlockedConcept(cart, session);
      const continuation = selectConnectedInstructionalContinuation({ cart, session, locale,
        turn: nextSessionTurn(session), requestId: turnRequestId, message, projectedPending,
        activeStepId: nextBookletConcept, mathAssessment });
      const bootstrapSourceId = !continuation.anchored && nextBookletConcept
        ? `concepts.${nextBookletConcept}.recovery_scaffold` : null;
      const bootstrapSource = bootstrapSourceId
        ? resolveStudentDeliveryCopy(cart, bootstrapSourceId, locale) : null;
      const nextSource = continuation.anchored ? continuation.candidate : bootstrapSource;
      const nextSourceId = nextSource?.id || bootstrapSourceId;
      if (nextSource) {
        visible = nextSource.text;
        safeOptions.studentDeliverySourceId = nextSourceId;
        safeOptions.authoredSourceId = nextSourceId;
        safeOptions.authoredSupportConceptId = nextSource.conceptId || nextBookletConcept;
        safeOptions.authoredExplanationSelected = true;
        safeOptions.pedagogy_source = 'authored_selection';
      } else {
        safeOptions.studentDeliveryNotice = jointTurnTransaction.inquiryScope === 'uncertain'
          ? 'attribution_unassessed' : 'source_unavailable';
        visible = renderStudentDeliveryNotice(safeOptions.studentDeliveryNotice, locale);
        safeOptions.pedagogy_source = 'system_notice';
      }
    } else {
      safeOptions.pedagogy_source = 'unassessed';
      delete safeOptions.authoredSourceId;
      delete safeOptions.authoredSupportConceptId;
      delete safeOptions.authoredExplanationSelected;
      delete safeOptions.completionConcernSupport;
      delete safeOptions.completionConcernRouteId;
      delete safeOptions.addressesClaimIds;
      delete safeOptions.attemptLevel;
      delete safeOptions.kind;
      if (currentOwn) safeOptions.openConcernTurn = true;
      else delete safeOptions.openConcernTurn;
    }
    if (mathAssessment && completedCalculation) safeOptions.completedCalculationAssessment = mathAssessment;
    return finalizeVisibleReply(visible, visibleMode, safeOptions);
  };
  const mathMessage = cart?.problem_contract ? String(completedCalculation || '') : message;
  mathAssessment = assessSolutionRouteTurn(cart, mathMessage, session.history || [], locale, nextSessionTurn(session));
  for (const claim of mathAssessment.claims.filter(item => mathAssessment.observed_errors.includes(item.id))) {
    appendInsightEvent(session, { turn: mathAssessment.turn, type: 'observed_math_error',
      claim_id: claim.id, route_id: claim.declaration_id, source_id: claim.source_id,
      source_sha256: claim.source_sha256, raw_start: claim.raw_start, raw_end: claim.raw_end,
      reason: 'computed_source_mismatch', witness: claim.witness });
  }
  const orchFlags = deps.ensureOrchestratorFlags(session);
  const classifiedMove = classifyStudentMove(message, locale);
  const studentMove = cart?.problem_contract && learnerAction === 'work' && completedCalculation
    ? { ...classifiedMove, class: 'productive' } : classifiedMove;
  orchFlags.lastMoveClass = studentMove.class;

  // Detect an independently verified complete solution before early teaching
  // shortcuts can consume a mixed "answer + question" turn. Without this
  // preflight, an authored clarification could answer/redirect first and the
  // completed-solution concern route would never see the learner's intent.
  let completionConcern = null;
  const priorCompletionReceipt = acceptedSolutionCompletion(cart, session);
  let earlyCompletionReceipt = priorCompletionReceipt;
  if (!earlyCompletionReceipt) earlyCompletionReceipt = assessSolutionCompletion(cart, session, message, locale, {
    completedCalculation: cart?.problem_contract ? completedCalculation : null,
    selectedChoiceId: cart?.problem_contract ? selectedChoiceId : null,
  });
  if (earlyCompletionReceipt) session.solutionCompletion = earlyCompletionReceipt;
  const acceptedEarlyReceipt = acceptedSolutionCompletion(cart, session);
  const currentTurnSolutionVerified = acceptedEarlyReceipt?.conclusion?.message === String(message || '');
  const earlyCompletionKind = classifyCompletionTurn({ message, locale, studentMove });
  const uncertainTarget = (session.questionThreads?.inquiry_interpretations || [])
    .filter(item => item.scope === 'uncertain' && item.status === 'unassessed' && !item.resolved_by)
    .sort((a, b) => a.turn - b.turn)[0] || null;
  const currentTurn = nextSessionTurn(session);
  let jointCatalog = null;
  let jointTutorClient = null;
  let jointHelpContext = null;
  let jointHelpSelectionId = null;
  let jointHelpNoSupport = false;
  let jointHelpProtocolFailure = false;
  let jointHelpProviderFailure = false;
  let jointHelpSelectorJson = null;
  if (cart?.problem_contract) {
    appendInsightEvent(session, { turn: currentTurn, type: learnerAction
      ? 'learner_action_declared' : 'learner_action_unprovided', request_id: turnRequestId,
    ...(learnerAction ? { learner_action: learnerAction } : {}) });
    if (learnerAction === 'work') {
      jointTurnTransaction = { inquiryScope: 'no_current_inquiry', quote: message,
        binding: { turn: currentTurn, turnRequestId, messageSha256: createHash('sha256').update(message).digest('hex') },
        selectedSource: null };
    } else if (learnerAction === 'help' && deps.isTutorLLMAvailable(req)) {
      try {
        jointTutorClient = deps.getTutorClient(req);
        const [jointActiveStepId] = deps.getNextBlockedConcept(cart, session);
        jointCatalog = buildAuthoredTeachingCatalog({ cart, session, studentMessage: message,
          activeStepId: jointActiveStepId, locale, focusConcern: true, mathAssessment,
          declarationOwnedScope: true, maxCandidates: 48 });
        const bookletSource = cart.problem_contract?.identity_source?.sources?.prompt || {};
        const verifiedClaims = (mathAssessment.claims || [])
          .filter(claim => claim.assessment === 'validated'
            && !mathAssessment.observed_errors?.includes(claim.id))
        const verifiedFacts = verifiedClaims.map(claim =>
          `${claim.raw_span || 'claim expression unavailable'} [role=${claim.role || 'unspecified'}; provenance=${claim.provenance || 'unspecified'}; source=${claim.source_id || 'unspecified'}]`);
        const recordedProgress = [...new Set((session.analytics?.events || [])
          .filter(event => event?.type === 'concept_progress' && event.concept_id)
          .map(event => event.concept_id))];
        jointHelpContext = {
          active_step_id: jointActiveStepId || null,
          problem_id: cart.question_id || null,
          booklet_path: bookletSource.path || null,
          booklet_locator: bookletSource.locator || null,
          verified_claims: verifiedClaims.map(claim => ({ claim_id: claim.id, role: claim.role || null,
            provenance: claim.provenance || null, source_id: claim.source_id || null })),
          recorded_progress: recordedProgress,
        };
        ctx.authoredHelpDiagnostic = { request_id: turnRequestId, turn: currentTurn, context: jointHelpContext,
          selector_json: null, selection_id: null, no_support: false, protocol_failure: false, provider_failure: false };
        traceAuthoredHelp({ event: 'request', request_id: turnRequestId, turn: currentTurn, ...jointHelpContext });
        const selectorCatalog = [...jointCatalog, { id: NO_RELEVANT_AUTHORED_SUPPORT_ID,
          text: 'No authored response directly addresses the latest learner concern.',
          conceptId: null, kind: 'no_relevant_support', conceptDescription: null }];
        const selectionMessages = [
          { role: 'system', content: authoredTeachingSelectionPrompt(selectorCatalog, locale, {
            activeStep: jointHelpContext.active_step_id
              ? `${jointHelpContext.active_step_id}: ${pick(cart.concepts?.[jointHelpContext.active_step_id]?.description, locale).value || ''}` : '',
            problem: String(pick(cart.problem_text, locale).value || '').trim(), bookletPath: jointHelpContext.booklet_path,
            bookletLocator: jointHelpContext.booklet_locator, verifiedFacts, recordedProgress,
          }) },
          ...(session.history || []).slice(-8).map(({ role, content }) => ({ role, content })),
          { role: 'user', content: tutorPromptMessage },
        ];
        const selectorSchema = {
          type: 'object',
          properties: { selection_id: { type: 'string', enum: selectorCatalog.map(item => item.id) } },
          required: ['selection_id'], additionalProperties: false,
        };
        let selectedCompletion;
        try {
          selectedCompletion = await jointTutorClient.client.chat.completions.create(
            deps.buildCompletionOptions(jointTutorClient.provider, {
              model: jointTutorClient.model, messages: selectionMessages, temperature: 0.4, max_tokens: 360,
              response_format: { type: 'json_schema', json_schema: {
                name: 'authored_teaching_selection', strict: true, schema: selectorSchema,
              } },
            }), deps.llmRequestOptions(jointTutorClient.provider),
          );
        } catch (error) {
          jointHelpProviderFailure = true;
          throw error;
        }
        jointTurnUsage = deps.normalizeTokenUsage(selectedCompletion.usage, {
          provider: jointTutorClient.provider, model: jointTutorClient.model, source: 'maestro_authored_teaching_selection',
        });
        deps.recordProviderSuccess(jointTutorClient.provider);
        const selectionOutput = selectedCompletion.choices?.[0]?.message?.content;
        try {
          const parsed = JSON.parse(String(selectionOutput || ''));
          jointHelpSelectorJson = { parseable: true,
            selection_id: typeof parsed?.selection_id === 'string' ? parsed.selection_id : null,
            keys: parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? Object.keys(parsed) : [],
          };
        } catch { jointHelpSelectorJson = { parseable: false, selection_id: null, keys: [] }; }
        let renderedSelection;
        try { renderedSelection = renderAuthoredTeachingSelection(selectionOutput, selectorCatalog); }
        catch (error) { jointHelpProtocolFailure = true; throw error; }
        jointHelpSelectionId = renderedSelection.id;
        jointHelpNoSupport = renderedSelection.id === NO_RELEVANT_AUTHORED_SUPPORT_ID;
        traceAuthoredHelp({ event: 'selector_result', request_id: turnRequestId, turn: currentTurn,
          selector_json: jointHelpSelectorJson, selection_id: jointHelpSelectionId, no_support: jointHelpNoSupport,
          protocol_failure: false, provider_failure: false });
        Object.assign(ctx.authoredHelpDiagnostic, { selector_json: jointHelpSelectorJson,
          selection_id: jointHelpSelectionId, no_support: jointHelpNoSupport });
        const selectedSource = renderedSelection.id === NO_RELEVANT_AUTHORED_SUPPORT_ID
          ? null : renderedSelection;
        jointTurnTransaction = { inquiryScope: 'current_own', quote: message,
          binding: { turn: currentTurn, turnRequestId, messageSha256: createHash('sha256').update(message).digest('hex') },
          selectedSource };
      } catch (error) {
        jointTurnTransactionFailed = true;
        traceAuthoredHelp({ event: 'selector_failure', request_id: turnRequestId, turn: currentTurn,
          selector_json: jointHelpSelectorJson, selection_id: jointHelpSelectionId, no_support: jointHelpNoSupport,
          protocol_failure: jointHelpProtocolFailure, provider_failure: jointHelpProviderFailure,
          error_type: error?.code || error?.name || 'selection_failure' });
        if (ctx.authoredHelpDiagnostic) Object.assign(ctx.authoredHelpDiagnostic, { selector_json: jointHelpSelectorJson,
          selection_id: jointHelpSelectionId, no_support: jointHelpNoSupport,
          protocol_failure: jointHelpProtocolFailure, provider_failure: jointHelpProviderFailure });
        if (jointTutorClient?.provider) deps.recordProviderFailure(jointTutorClient.provider);
      }
    } else {
        jointTurnTransactionFailed = true;
        jointHelpProviderFailure = learnerAction === 'help';
        if (learnerAction === 'help') ctx.authoredHelpDiagnostic = { request_id: turnRequestId, turn: currentTurn,
          context: null, selector_json: null, selection_id: null, no_support: false,
          protocol_failure: false, provider_failure: true };
    }
  }
  if (cart?.problem_contract) {
    questionTurnDisposition = createRuntimeConcernDisposition(session, {
      turn: currentTurn, requestId: turnRequestId, message,
      interpretation: jointTurnTransaction || null, problemContract: true,
    });
  }
  const boundInquiryOpportunity = cart?.problem_contract
    ? jointTurnTransaction?.inquiryScope === 'current_own' || jointTurnTransaction?.inquiryScope === 'uncertain'
      || Boolean(uncertainTarget)
    : ['confirm', 'open_concern'].includes(earlyCompletionKind) || Boolean(uncertainTarget);
  // A concern already left open by the prior delivered tutor turn is a
  // continuation, not a fresh chance to rotate through the cartridge's broad
  // misconception catalog. Preserve exact source-grounded corrections below;
  // otherwise let the guarded tutor respond naturally using the conversation.
  const openConcernTutorAvailable = deps.isTutorLLMAvailable(req);
  const routeOpenConcern = boundInquiryOpportunity || shouldTutorHandleOpenConcern({
    kind: earlyCompletionKind,
    tutorAvailable: openConcernTutorAvailable,
  });
  const repeatedAuthoredConcern = !boundInquiryOpportunity && earlyCompletionKind === 'open_concern'
    ? previouslyDeliveredDirectConcern(cart, session, message, locale) : null;
  traceOpenConcernRoute('preflight', { kind: earlyCompletionKind, tutorAvailable: openConcernTutorAvailable,
    routeOpenConcern, verifiedClose: isLessonComplete(cart, session) || currentTurnSolutionVerified });
  if (routeOpenConcern) {
    const route = cart.solution_routes?.find(item => item.id === earlyCompletionReceipt?.route_id) || null;
    const verifiedClose = isLessonComplete(cart, session) || currentTurnSolutionVerified;
    completionConcern = buildOpenConcernRouteState({
      route,
      verifiedClose,
      priorSupport: repeatedAuthoredConcern,
      buildPlainClose: () => pick(route?.completion_explanation, locale).value
        || deps.buildLocalTutorReply(cart, session, message, locale),
    });
  }
  traceOpenConcernRoute('preflight_result', { routed: Boolean(completionConcern), activeConcern: completionConcern?.active === true });

  const [blockedStepId] = deps.getNextBlockedConcept(cart, session);
  const relevantAttempt = findRelevantStepAttempt(cart, session, message, locale, blockedStepId);
  const clarificationActiveId = relevantAttempt.conceptId || blockedStepId;
  const clarificationAttempt = relevantAttempt.attempt;
  const currentProofView = currentTurnSolutionVerified
    ? liveCurrentAlgebraicProofView(cart, session, message, currentTurn, locale) : null;
  const hasPendingQuestionOrUncertainty = session.questionThreads?.legacy_pending_unknown === true
    || session.openConcernPending === true
    || pendingLearnerQuestions(session).length > 0
    || (session.questionThreads?.inquiry_interpretations || []).some(item => item.scope === 'uncertain'
      && item.status === 'unassessed' && !item.resolved_by);
  const currentResultCloseText = currentProofView && !hasPendingQuestionOrUncertainty
    ? pick(cart.solution_routes?.find(item => item.id === currentProofView.receipt.route_id)?.completion_explanation, locale).value
    : '';
  const noCurrentResultCloseEligible = Boolean(currentProofView && currentResultCloseText);
  const explicitConcernResolution = session.openConcernPending === true
    && earlyCompletionKind !== 'open_concern'
    && !boundInquiryOpportunity
    && learnerConfirmsConcernResolved(message, locale);
  let currentTeachingView = null;
  if (explicitConcernResolution) {
    const staged = resolveLearnerQuestion(session, { turn: currentTurn, message, request_id: turnRequestId });
    if (staged === true) currentTeachingView = { stageResult: staged, turn: currentTurn,
      message: String(message || ''), requestId: turnRequestId };
  }
  // An explicit open concern owns the teaching turn, even when the step
  // evaluator also labels some submitted work as a misconception. Keep that
  // math judgment for evidence/reporting, but do not let the step correction
  // bypass the learner's separate question before the tutor can answer it.
  if (clarificationAttempt?.level === 'misconception' && !completionConcern) {
    markLegacyLearnerQuestionPending(session, true, questionTurnDisposition,
      { turn: currentTurn, requestId: turnRequestId, message });
  }
  const pendingQuestions = pendingLearnerQuestions(session, currentTeachingView);
  let teachingQuestion = boundInquiryOpportunity
    ? { turn: currentTurn, source_id: 'learner.current_inquiry_candidate', question: message }
    : (pendingQuestions[0] || null);
  const continuingOpenConcern = Boolean(teachingQuestion && Number(teachingQuestion.turn) < nextSessionTurn(session));
  if (teachingQuestion && !completionConcern) {
    completionConcern = buildOpenConcernRouteState({ route: null, verifiedClose: false });
  }
  projectLearnerQuestionPending(session);
  ctx.teachingQuestion = teachingQuestion;
  const clarificationRecovery = selectRepeatedAuthoredClarificationRecovery({
    cart,
    session,
    message,
    locale,
    activeStepId: clarificationActiveId,
    studentMove,
    attempt: clarificationAttempt,
    flags: orchFlags,
  });
  if (clarificationRecovery && !completionConcern) {
    return finalizeReply(clarificationRecovery.reply, 'clarification', {
      moveClass: 'clarification',
      pedagogy_source: 'clarification',
      coachedStepId: clarificationActiveId,
      authoredExplanationSelected: true,
      authoredClarificationKey: clarificationRecovery.key,
      authoredClarificationTopic: clarificationRecovery.topic,
      authoredClarificationDelivery: 'direct',
      attemptLevel: 'none',
      attemptKind: 'support_recovery',
    });
  }

  if (
    (studentMove.class === 'idle' || studentMove.class === 'guided_step' || studentMove.class === 'distress')
    && targetIdAtTurnStart
  ) {
    deps.bumpStuckCount(session, targetIdAtTurnStart);
    session._idleStuckCounted = true;
  }

  const guardrailMessage = locale === 'fr'
    ? "Restons concentrés sur le problème de mathématiques ! 😊 Sur quelle partie de la question veux-tu travailler ?"
    : "Let's stay focused on the math problem! 😊 What part of the question would you like to work on?";

  let preLlmScaffoldCandidate = null;
  const preAffectReply = clarificationAttempt?.level === 'misconception'
    ? null
    : selectPreLlmReply({
    cart,
    session,
    message,
    locale,
    studentMove,
    openConcernOwnsTurn: Boolean(completionConcern),
    flags: orchFlags,
    deps: {
       findBlockedGuidedStepMatch: deps.findBlockedGuidedStepMatch,
       recordScaffoldInsight: (_turnSession, conceptId, level) => {
         preLlmScaffoldCandidate = { conceptId, level };
       },
      useAffectRouting: flags.useAffectRouting,
      getNextBlockedConcept: deps.getNextBlockedConcept,
      buildQuitClose: deps.buildQuitClose,
      buildDistressReply: deps.buildDistressReply,
      buildDistressScaffoldReply: deps.buildDistressScaffoldReply,
      buildEpistemicRepairReply: deps.buildEpistemicRepairReply,
      findDirectClarificationReply: deps.findDirectClarificationReply,
      recordEngagementInsight: deps.recordEngagementInsight,
      recordMisconceptionInsight: deps.recordMisconceptionInsight,
      recordScaffoldInsight: deps.recordScaffoldInsight,
      isPromptInjection: deps.isPromptInjection,
      guardrailMessage,
    },
      });
  if (preAffectReply) {
    if (preAffectReply.moveClass === 'distress') orchFlags.distressStreak++;
    if (preAffectReply.moveClass === 'epistemic_challenge') orchFlags.epistemicHold = true;
    return finalizeReply(preAffectReply.reply, preAffectReply.mode, {
      recordHistory: preAffectReply.recordHistory !== false,
      moveClass: preAffectReply.moveClass,
      pedagogy_source: preAffectReply.pedagogy_source,
      coachedStepId: preAffectReply.coachedStepId,
    });
  }

  // A vague "I don't understand" during an unfinished lesson asks for help
  // with the current step; it is not yet a separate unresolved completion
  // concern. Give one source-bound operation so the learner can keep working,
  // and so the next numeric reply has a task the evidence engine can verify.
  const vagueInProgressSupport = completionConcern?.active === true
    && !isLessonComplete(cart, session)
    && !currentTurnSolutionVerified
    && !session.openConcernPending
    && studentMove.class === 'idle'
    && studentMove.meta?.support_request === true
    && !/[?？]/u.test(String(message || ''));
  if (vagueInProgressSupport) {
    const [supportStepId] = deps.getNextBlockedConcept(cart, session);
    const smallerOperation = supportStepId
      ? buildSmallerOperationReply(cart, session, supportStepId, locale) : '';
    const supportGate = smallerOperation
      ? gateDeterministicReply(session, supportStepId, smallerOperation) : null;
    if (supportGate?.allow) return finalizeReply(supportGate.reply, 'local-fallback', {
      pedagogy_source: 'cartridge', kind: 'intermediate_step_support',
      coachedStepId: supportStepId, moveClass: studentMove.class,
      attemptKind: 'support_request',
    });
  }

  const tutorClient = deps.getTutorClient(req);
  const tutorProvider = tutorClient.provider;

  const applyPreLlmAdvancement = () => {
    const [activeId] = deps.getNextBlockedConcept(cart, session);
    const result = applyOrchestratorAdvancement({
      cart,
      session,
      message,
      completedCalculation: cart?.problem_contract ? completedCalculation : null,
      mathAssessment,
      learnerAction,
      locale,
      studentMove,
      flags: orchFlags,
      activeStepId: activeId,
      questionTurnDisposition,
      turnRequestId,
    });
    if (result.solutionCompletion && !acceptedSolutionCompletion(cart, session)) {
      session.solutionCompletion = result.solutionCompletion;
    }
    turnGraphDelta.length = 0;
    turnGraphDelta.push(...(result.graphDelta || []));
    return result.anyChanged;
  };

  const runPostAdvanceInterceptors = () => deps.runPostAdvanceInterceptors({
    cart,
    session,
    message,
    locale,
    studentMove,
    finalizeReply,
  });

  const finalizeProportionReplies = () => deps.finalizeProportionReplies({
    cart,
    session,
    message,
    locale,
    studentMove,
    finalizeReply,
  });

  // Evaluate the learner's independent work once, before choosing teaching.
  // Correcting a separate misconception must not discard demonstrated work.
  const progressed = applyPreLlmAdvancement();
  const completionTurnKind = classifyCompletionTurn({ message, locale, studentMove });

  if (mathAssessment.observed_errors.length) {
    const correction = sourceGroundedConcernCandidate({ cart, session,
      activeStepId: clarificationActiveId, studentMessage: message, locale, mathAssessment });
    if (correction?.kind === 'evaluator_correction_rejected') {
      throw new Error(`evaluator_correction_guard_rejected:${guardFailureSummary(correction.guard)}`);
    }
    if (correction?.kind === 'alternative_route_expression_mismatch'
      || correction?.kind === 'observed_math_error_correction') {
      return finalizeReply(correction.text, 'clarification', {
        pedagogy_source: 'evaluator_correction', evaluatorCorrectionClaimId: correction.evaluatorCorrectionClaimId,
        coachedStepId: correction.conceptId || null, addressesClaimIds: [correction.assessmentClaimId],
      });
    }
  }

  // The relevant-step classifier may identify an explicitly wrong, named
  // quantity that the strict scalar parser leaves as "missing" because the
  // learner used an elliptical label (for example, "remaining is ... L").
  // Teach that source-owned prerequisite before a later answer is coached.
  if (clarificationAttempt?.kind === 'numeric_mismatch' && !completionConcern) {
    const ownedCorrection = sourceGroundedConcernCandidate({
      cart, session, activeStepId: clarificationActiveId,
      numericMismatchOwnerId: clarificationActiveId, studentMessage: message, locale,
    });
    if (ownedCorrection?.kind === 'numeric_correction'
      && ownedCorrection.conceptId === clarificationActiveId) {
      return finalizeReply(ownedCorrection.text, 'clarification', {
        pedagogy_source: 'authored_selection', authoredSourceId: ownedCorrection.id,
        authoredSupportConceptId: clarificationActiveId,
        authoredExplanationSelected: true, coachedStepId: clarificationActiveId,
        ...(completionTurnKind === 'open_concern' ? { openConcernTurn: true } : {}),
      });
    }
  }

  // A wrong answer to a bound intermediate calculation needs feedback about
  // that calculation, not the whole-step answer hidden in numeric_validation.
  // This keeps useful subtotals valid and prevents the final total leaking.
  if (clarificationAttempt?.kind === 'source_subtask_mismatch' && !completionConcern) {
    const correction = sourceSubtaskMismatchPrompt(clarificationAttempt, locale);
    if (correction) return finalizeReply(correction, 'clarification', {
      pedagogy_source: 'cartridge', coachedStepId: clarificationActiveId,
      attemptLevel: 'misconception', attemptKind: 'source_subtask_mismatch',
      moveClass: studentMove.class,
    });
  }

  // Correct an explicitly attempted, source-owned wrong quantity before a
  // downstream misconception interceptor can coach the wrong graph step. The
  // cartridge supplies both the owner and the explanation; this grants no
  // evidence or mastery credit and still passes the delivery guards.
  if (!completionConcern && (cart.concept_order || Object.keys(cart.concepts || {})).some(conceptId =>
    numericResultAssertionStatus(message, cart.concepts[conceptId], locale) === 'contradicted')) {
    const correction = sourceGroundedConcernCandidate({
      cart, session, activeStepId: clarificationActiveId, studentMessage: message, locale,
    });
    if (correction?.kind === 'numeric_correction') return finalizeReply(correction.text, 'clarification', {
      pedagogy_source: 'authored_selection', authoredSourceId: correction.id,
      authoredSupportConceptId: correction.conceptId,
      authoredExplanationSelected: true, coachedStepId: correction.conceptId || null,
      ...(completionTurnKind === 'open_concern' ? { openConcernTurn: true } : {}),
    });
  }

  // A source-validated misconception has priority over progress acknowledgements
  // and micro-gaps.  Otherwise a mixed turn (valid setup plus a wrong result)
  // can be treated as ordinary work and the learner is asked to repeat the
  // current step instead of receiving the correction already present in the
  // cartridge.
  if (clarificationAttempt?.level === 'misconception' && !completionConcern) {
    const misconceptionReply = runPostAdvanceInterceptors();
    if (misconceptionReply?.mode === 'misconception') {
      const coached = misconceptionReply.options?.coachedStepId || clarificationActiveId;
      const gate = gateDeterministicReply(session, coached, misconceptionReply.reply);
      if (gate.allow) {
        return finalizeReply(gate.reply, misconceptionReply.mode, {
          ...misconceptionReply.options,
          pedagogy_source: misconceptionReply.options?.pedagogy_source || 'misconception',
          coachedStepId: coached,
          ...(completionConcern ? { openConcernTurn: true } : {}),
        });
      }
    }
  }

    if (!acceptedSolutionCompletion(cart, session)) {
      const solutionCompletion = assessSolutionCompletion(cart, session, message, locale, {
        completedCalculation: cart?.problem_contract ? completedCalculation : null,
        selectedChoiceId: cart?.problem_contract ? selectedChoiceId : null,
      });
      if (solutionCompletion) session.solutionCompletion = solutionCompletion;
    }
    if (session.litCount === session.totalConcepts && completionTurnKind === 'open_concern') {
      markLegacyLearnerQuestionPending(session, true, questionTurnDisposition,
        { turn: currentTurn, requestId: turnRequestId, message });
    }
    deps.syncStuckCounters(session, studentMove, progressed, targetIdAtTurnStart);
  if (isLessonComplete(cart, session) && !boundInquiryOpportunity) {
    const receipt = acceptedSolutionCompletion(cart, session);
    const route = receipt && cart.solution_routes?.find(item => item.id === receipt.route_id);
    const plainClose = pick(route?.completion_explanation, locale).value || deps.buildLocalTutorReply(cart, session, message, locale);
    if (shouldTutorHandleOpenConcern({
      kind: completionTurnKind, tutorAvailable: deps.isTutorLLMAvailable(req),
    })) {
      // Completion verifies the submitted result, not every idea in a mixed
      // message. Let the configured tutor answer the remaining question while
      // keeping the solution receipt and graph entirely server-owned.
      completionConcern = { route, plainClose };
    } else {
      const closing = completionTurnKind === 'open_concern'
        ? buildCompletionClose({ kind: completionTurnKind, cart, session, message, locale, plainClose, studentMove,
          questionTurnDisposition, turnRequestId })
        : route ? buildCompletionClose({ kind: completionTurnKind, cart, session, message, locale, plainClose, studentMove,
          questionTurnDisposition, turnRequestId })
          : plainClose;
      return finalizeReply(closing, 'local-fallback', {
        pedagogy_source: 'cartridge',
        kind: acceptedSolutionCompletion(cart, session) ? 'solution_close' : 'mastery_close',
        ...(completionTurnKind === 'open_concern' ? { openConcernTurn: true } : {}),
      });
    }
  }

    // Use a source-authored route explanation once when it directly answers the
    // comparison. If the learner continues with a new or more specific question,
    // keep the declared route facts in the tutor prompt and let the configured
    // model answer naturally under the normal math, disclosure and repeat
    // guards. A static handoff here prevented the model from addressing the
    // student's evolving concern and repeated identically after support ran out.
    const routeConcern = continuingOpenConcern ? null : authoredSolutionRouteSupport(cart, message, locale);
    if (routeConcern) {
      const authoredRoute = sourceGroundedConcernCandidate({
        cart, session, activeStepId: clarificationActiveId,
        studentMessage: message, locale,
      });
      if (authoredRoute) return finalizeReply(authoredRoute.text, 'clarification', {
        pedagogy_source: 'authored_selection', authoredSourceId: authoredRoute.id,
        authoredSupportConceptId: authoredRoute.conceptId,
        authoredExplanationSelected: true, coachedStepId: authoredRoute.conceptId || null,
        ...completionConcernReplyOptions(completionConcern),
        openConcernTurn: true,
      });
      // Continue into ordinary model generation. solutionRouteTeachingContext
      // supplies the cartridge's bounded facts; the model does not own progress.
    }

    // A live concern with a matched, guard-safe source explanation gets that
    // answer once before a free model draft can improvise a false operation or
    // redirect to an unrelated graph step. Evidence has already been applied;
    // this does not award mastery and repeat screening prevents a template loop.
    if (completionConcern && !continuingOpenConcern && !cart.problem_contract) {
      const authoredConcern = sourceGroundedConcernCandidate({
        cart, session, activeStepId: clarificationActiveId,
        studentMessage: message, locale,
      });
      traceOpenConcernRoute('authored_concern', {
        activeStepId: clarificationActiveId,
        candidateId: authoredConcern?.id || null,
      });
      if (authoredConcern) return finalizeReply(authoredConcern.text, 'clarification', {
        pedagogy_source: 'authored_selection', authoredSourceId: authoredConcern.id,
        authoredSupportConceptId: authoredConcern.conceptId,
        authoredExplanationSelected: true, coachedStepId: authoredConcern.conceptId || null,
        ...completionConcernReplyOptions(completionConcern),
        openConcernTurn: true,
      });
    }

    // A proposed final choice is not permission to discard a verified method.
    // If prose prevents proof recognition, ask once for an unambiguous result
    // and label the limitation as tutor interpretation, not student failure.
    const priorRoute = !completionConcern && usesAuthoredTeachingSelection(cart)
      && studentMatchesFinalAnswer(cart, message, locale)
      ? solutionRouteTeachingContext(cart, session, '', locale) : null;
    if (priorRoute && orchFlags.verificationClarificationKey !== priorRoute.route_id) {
      const clarification = locale === 'fr'
        ? 'Je n’ai pas encore pu vérifier le développement final dans ton message. Peux-tu écrire seulement ton expression développée et ton choix de réponse sur une ligne? Tu n’as pas besoin de refaire ta méthode.'
        : 'I haven’t yet been able to verify the final expansion in your message. Could you put just your expanded expression and chosen option on one line? You do not need to redo your method.';
      return finalizeReply(clarification, 'interpretation_clarification', {
        pedagogy_source: 'interpretation_clarification', authoredExplanationSelected: true,
        verificationClarificationKey: priorRoute.route_id, attemptKind: 'tutor_uncertain', attemptLevel: 'none',
      });
    }

    const turnContext = buildTurnPedagogyContext(cart, session, message, locale, {
      litAtTurnStart,
      getNextBlockedConcept: deps.getNextBlockedConcept,
      graphDelta: turnGraphDelta,
    });
    const pedagogyRoute = completionConcern ? { route: 'tutor_llm', reason: 'completion_open_concern' } : resolvePedagogyRoute({
      studentMove,
      message,
      locale,
      req,
      session,
      turnContext,
    });

    // A continuing concern must not rotate through the broad misconception
    // catalog, but it still needs fresh, directly matched cartridge support
    // (for example, an authored follow-up after the first explanation).
    const authoredConcernCatalog = completionConcern
      ? buildAuthoredTeachingCatalog({ cart, session, activeStepId: turnContext.activeStepId,
        studentMessage: message, locale, focusConcern: true }) : null;
    const contextualProblemContractConcern = Boolean(completionConcern && cart.problem_contract);
    const authoredSelectionDelivery = cart?.problem_contract ? false
      : boundInquiryOpportunity ? false : contextualProblemContractConcern ? false
        : Boolean(completionConcern) || (usesAuthoredTeachingSelection(cart) && deps.isTutorLLMAvailable(req));
    traceOpenConcernRoute('delivery', { routed: Boolean(completionConcern), authoredSelectionDelivery,
      route: pedagogyRoute.route, reason: pedagogyRoute.reason || null });
    const recoveryStepId = turnContext.activeStepId || targetIdAtTurnStart;
    const graphStall = recordGraphStall(session, recoveryStepId, progressed, turnContext.attempt?.level);
    const recoveryScaffold = recoveryStepId
      ? deps.conceptRecoveryScaffold(cart.concepts?.[recoveryStepId], locale)
      : '';
    if (!authoredSelectionDelivery && !progressed && graphStall >= 3 && recoveryScaffold && !isLlmPrimaryDelivery(req)) {
      const recoveryReply = deps.buildLocalTutorReply(cart, session, message, locale, {
        progressed: false,
        scaffoldTier: 3,
      });
      const recoveryGate = gateDeterministicReply(session, recoveryStepId, recoveryReply);
      if (recoveryGate.allow) {
        return finalizeReply(recoveryGate.reply, 'local-fallback', {
          pedagogy_source: 'cartridge',
          kind: 'graph_stall_recovery',
          coachedStepId: recoveryStepId,
          moveClass: studentMove.class,
        });
      }
    }

    if (!authoredSelectionDelivery && pedagogyRoute.route === 'progress_ack') {
      const [advancedStepId] = deps.getNextBlockedConcept(cart, session);
      const progressReply = deps.buildLocalTutorReply(cart, session, message, locale, {
        progressed: true,
        scaffoldTier: 0,
      });
      return finalizeReply(progressReply, 'local-fallback', {
        pedagogy_source: 'cartridge',
        coachedStepId: advancedStepId,
        moveClass: studentMove.class,
      });
    }

    const llmPrimary = isLlmPrimaryDelivery(req);
    const skipCartridgeShortCircuit = (authoredSelectionDelivery && pedagogyRoute.route !== 'interceptor')
      || pedagogyRoute.route === 'tutor_llm'
      || (llmPrimary && ['numeric_mismatch', 'source_subtask_mismatch'].includes(turnContext.attempt?.kind))
      || (llmPrimary && !cartridgeFallbackAllowed(req, pedagogyRoute.reason));

    if (!skipCartridgeShortCircuit && pedagogyRoute.route === 'micro_gap') {
      const microReply = buildMicroGapReply(cart, turnContext.activeStepId, locale, {
        kind: turnContext.attempt?.kind,
      });
      const microGate = gateDeterministicReply(session, turnContext.activeStepId, microReply);
      if (microGate.allow) {
        return finalizeReply(microGate.reply, 'local-fallback', {
          pedagogy_source: 'cartridge',
          coachedStepId: turnContext.activeStepId,
          moveClass: studentMove.class,
          // A deterministic hint still needs to record validated learner work.
          // Otherwise a correct intermediate receives no evidence in Tutor View.
          attemptLevel: turnContext.attempt?.level || 'none',
          attemptKind: turnContext.attempt?.kind || null,
        });
      }
    }

    if (!skipCartridgeShortCircuit) {
      const postAdvance = runPostAdvanceInterceptors();
      if (postAdvance) {
        const rareMisconception = postAdvance.mode === 'misconception'
          // A source-validated misconception must be corrected even when the
          // authored-selection/LLM plane is active.  Otherwise the LLM path
          // can acknowledge the student's setup while silently dropping the
          // wrong quantity or concept that the cartridge already identified.
          && (cartridgeFallbackAllowed(req, 'misconception')
            || clarificationAttempt?.level === 'misconception');
        if (!llmPrimary || rareMisconception) {
          const coached = postAdvance.options?.coachedStepId || turnContext.activeStepId;
          const postGate = gateDeterministicReply(session, coached, postAdvance.reply);
          if (postGate.allow) {
            return finalizeReply(postAdvance.reply, postAdvance.mode, postAdvance.options);
          }
        }
      }
    }

    const [postActiveId] = deps.getNextBlockedConcept(cart, session);
    // Final-answer steps stay cartridge-owned even when affect routing would normally
    // select the LLM. This preserves exact source choices and deterministic wrong-pick
    // repair instead of letting a small model paraphrase or repeat the options.
    if (postActiveId && isAnswerConceptId(postActiveId)) {
      const attempt = classifyMcPolynomialAttempt(cart, message, locale);
      if (attempt === 'wrong' && cartridgeFallbackAllowed(req, 'mc_wrong_pick')) {
        return finalizeReply(
          deps.buildMcPickRepair(cart, locale, { wrongAttempt: true }),
          'local-fallback',
          { pedagogy_source: 'cartridge', coachedStepId: postActiveId },
        );
      }
      const answerReply = deps.buildLocalTutorReply(cart, session, message, locale, {
        progressed: session.litCount > litAtTurnStart,
        scaffoldTier: studentMove.class === 'idle' || studentMove.class === 'answer_pick' ? 1 : 0,
      });
      return finalizeReply(answerReply, 'local-fallback', {
        pedagogy_source: 'cartridge',
        kind: 'answer_step',
        coachedStepId: postActiveId,
        moveClass: studentMove.class,
        // Internal classification, set only here for the deterministic answer-step reply:
        // a confirmation or a named mismatch built from the learner's own evidence is a
        // complete reply and must not be rejected for lacking a question. Not client input.
        completeReply: true,
      });
    }

    if (!skipCartridgeShortCircuit && pedagogyRoute.route === 'cartridge_probe') {
      const probeStepId = turnContext.activeStepId || postActiveId || targetIdAtTurnStart;
      const probeReply = deps.buildLocalTutorReply(cart, session, message, locale, {
        progressed: session.litCount > litAtTurnStart,
        scaffoldTier: 0,
      });
      const probeGate = gateDeterministicReply(session, probeStepId, probeReply);
      if (probeGate.allow) {
        return finalizeReply(probeGate.reply, 'local-fallback', {
          pedagogy_source: 'cartridge',
          coachedStepId: probeStepId,
          moveClass: studentMove.class,
        });
      }
    }

    const [idleStepId] = deps.getNextBlockedConcept(cart, session);
    const coachedIdleStep = idleStepId || targetIdAtTurnStart;
    recordIdleMessageRepeat(session, coachedIdleStep, message);
    if (
      !authoredSelectionDelivery && pedagogyRoute.route === 'idle_scaffold'
      && shouldRouteToIdleScaffold(studentMove, message, locale)
      && !idleRouteLLMEnabled(req, session, coachedIdleStep, message)
    ) {
      let idleReply = deps.buildIdleAwareLocalFallback(
        cart, session, message, locale, coachedIdleStep, progressed,
      );
      if (isRepeatedTutorReply(session, idleReply) || wouldExceedTutorReplyRepeatLimit(session, idleReply)) {
        idleReply = deps.buildIdleAwareLocalFallback(
          cart, session, message, locale, coachedIdleStep, progressed,
          { forceTier: 3 },
        );
      }
      if (
        wouldExceedTutorReplyRepeatLimit(session, idleReply)
        || isRepeatedTutorReply(session, idleReply)
      ) {
        const streak = idleStreakForStep(session, coachedIdleStep);
        const microReply = buildMicroGapReply(cart, coachedIdleStep, locale, {
          kind: streak % 2 === 0 ? 'math_attempt' : 'partial',
        });
        if (microReply && !wouldExceedTutorReplyRepeatLimit(session, microReply)) {
          idleReply = microReply;
        }
      }
      if (
        !isRepeatedTutorReply(session, idleReply)
        && !wouldExceedTutorReplyRepeatLimit(session, idleReply)
      ) {
        return finalizeReply(idleReply, 'local-fallback', {
          moveClass: studentMove.class,
          pedagogy_source: 'cartridge',
          coachedStepId: coachedIdleStep,
        });
      }
    }

  if (!skipCartridgeShortCircuit) {
    const proportionReply = finalizeProportionReplies();
    if (proportionReply) return proportionReply;
  }

  if (cart?.problem_contract && !learnerAction) {
    return finalizeReply(jointUnavailableReply, 'clarification', {
      pedagogy_source: 'system_notice', studentDeliveryNotice: 'attribution_unassessed',
      moveClass: studentMove.class,
    });
  }

  if (cart?.problem_contract && learnerAction === 'help') {
    const selected = jointTurnTransaction?.selectedSource;
    if (selected) return finalizeReply(selected.text, 'clarification', {
      pedagogy_source: 'authored_selection', authoredSourceId: selected.id,
      studentDeliverySourceId: selected.studentCopyEntry?.source_id || selected.id,
      authoredSupportConceptId: selected.conceptId || null, authoredExplanationSelected: true,
      completionConcernSupport: true, openConcernTurn: true, moveClass: studentMove.class,
    });
    return finalizeReply(jointUnavailableReply, 'clarification', {
      pedagogy_source: 'system_notice', studentDeliveryNotice: 'source_unavailable',
      openConcernTurn: true, moveClass: studentMove.class,
    });
  }

  if (cart?.problem_contract && learnerAction === 'work') {
    workDisposition = currentWorkDisposition(cart, message, mathAssessment);
    if (workDisposition.kind === 'unknown_exact_span') {
      const reply = exactUnknownWorkClarification(message, workDisposition.claim, locale);
      return finalizeReply(reply, 'clarification', {
        pedagogy_source: 'clarification', unknownWorkClaimId: workDisposition.claim.id,
        moveClass: studentMove.class,
      });
    }
    if (workDisposition.kind === 'supported_source_claim') {
      const selected = selectCurrentWorkSource({ cart, session, message, locale,
        disposition: workDisposition });
      if (selected) return finalizeReply(selected.text, 'clarification', {
        pedagogy_source: 'authored_selection', authoredSourceId: selected.id,
        studentDeliverySourceId: selected.id, authoredSupportConceptId: selected.conceptId,
        authoredExplanationSelected: true, workSourceConceptId: workDisposition.conceptId,
        moveClass: studentMove.class,
      });
    }
    appendInsightEvent(session, { turn: nextSessionTurn(session),
      type: 'student_work_disposition_unavailable', request_id: turnRequestId,
      disposition: workDisposition.kind, source_owner: workDisposition.conceptId || null,
      assessed_claims: (mathAssessment.claims || []).map(claim => ({ id: claim.id,
        source_id: claim.source_id, syntax: claim.syntax, assessment: claim.assessment,
        provenance: claim.provenance, ownership: claim.ownership })) });
    return finalizeReply(jointUnavailableReply, 'clarification', {
      pedagogy_source: 'system_notice', studentDeliveryNotice: 'source_unavailable',
      moveClass: studentMove.class,
    });
  }

  if (!deps.isTutorLLMAvailable(req)) {
    const progressed = session.litCount > litAtTurnStart;
    const [postId] = deps.getNextBlockedConcept(cart, session);
    traceOpenConcernRoute('fallback', {
      kind: completionTurnKind,
      routed: Boolean(completionConcern),
      tutorAvailable: false,
      reason: 'tutor_unavailable',
      activeStepId: postId || targetIdAtTurnStart,
    });
    if (completionTurnKind === 'open_concern') {
      const unresolved = buildCompletionClose({
        kind: 'open_concern', cart, session, message, locale,
        plainClose: completionConcern?.plainClose || '', studentMove, questionTurnDisposition, turnRequestId,
      });
      return finalizeReply(unresolved, 'local-fallback', {
        pedagogy_source: 'cartridge',
        kind: 'completion_concern_unresolved',
        openConcernTurn: true,
      });
    }
    const reply = deps.buildIdleAwareLocalFallback(
      cart, session, message, locale, postId || targetIdAtTurnStart, progressed,
    );
    return finalizeReply(reply, 'local-fallback', {
      pedagogy_source: 'cartridge',
      coachedStepId: postId || targetIdAtTurnStart,
    });
  }

  // A rejected generated explanation has not exhausted the lesson's teaching
  // sources. Select once from unused, guarded sources while retaining the
  // unresolved inquiry. This is delivery recovery, never a second evaluation.
  let usage = null;
  let concernRecoveryAttempted = false;
  let concernRecoveryInterpretation = null;
  const recoverOpenConcern = async (diagnostics = {}) => {
    if (!completionConcern || cart?.problem_contract
      || concernRecoveryAttempted) return null;
    concernRecoveryAttempted = true;
    const [activeStepId] = deps.getNextBlockedConcept(cart, session);
    // Let the bound selector establish relevance from the actual conversation;
    // generic confusion need not repeat a topic name to see its explanation.
    const available = buildAuthoredTeachingCatalog({ cart, session, activeStepId,
      studentMessage: message, locale });
    // A restricted selector has already considered its own candidates. Recover
    // only from newly available sources, never retry the unchanged catalog.
    const considered = new Set((authoredConcernCatalog || []).map(candidate => candidate.id));
    const catalog = authoredSelectionDelivery
      ? available.filter(candidate => !considered.has(candidate.id)) : available;
    if (!catalog.length) {
      traceOpenConcernRoute('recovery_rejected', { reason: 'no_unused_guarded_source', activeStepId });
      return null;
    }
    const pendingContext = pendingQuestions.map(question => ({
      turn: question.turn, question: question.question,
    }));
    const recoveryPrompt = `${authoredTeachingSelectionPrompt(catalog, locale, {
      activeStep: activeStepId ? `${activeStepId}: ${pick(cart.concepts?.[activeStepId]?.description, locale).value || ''}` : '',
      problem: pick(cart.problem_text, locale).value || '',
    }, { includeOutputContract: false, finalRecovery: true })}\n\n${boundInquiryInterpretationPrompt(locale, uncertainTarget, catalog)}\n\n${locale === 'fr'
      ? 'Le brouillon précédent n’a pas pu être livré. Choisis une source pertinente et non encore livrée. Une demande de clarification sans nouveau sujet continue la question non résolue; ne remplace jamais une question explicite non résolue par le sujet de l’étape active. Si aucune source ne répond à cette question, sélectionne __no_relevant_authored_support__. Ne déclare pas la question résolue.'
      : 'The previous draft could not be delivered. Select relevant, unused teaching. A request for clarification without a new topic continues the unresolved question; never replace an explicit unresolved question with the active step topic. If no source answers that question, select __no_relevant_authored_support__. Do not claim the concern is resolved.'}\n${JSON.stringify(pendingContext)}\nCURRENT MESSAGE FOR BINDING (copy this exact message as learner_quote): ${JSON.stringify(message)}`;
    try {
      const completion = await tutorClient.client.chat.completions.create(
        deps.buildCompletionOptions(tutorProvider, {
          model: tutorClient.model,
          messages: [{ role: 'system', content: recoveryPrompt },
            ...session.history.slice(-8).map(({ role, content }) => ({ role, content })),
            { role: 'user', content: message }],
          temperature: 0, max_tokens: 160 + Buffer.byteLength(message, 'utf8'),
          response_format: { type: 'json_schema', json_schema: {
            name: 'open_concern_recovery', strict: true,
            schema: { type: 'object', properties: {
              inquiry_scope: { type: 'string', enum: ['current_own', 'reported_noncurrent', 'uncertain', 'no_current_inquiry'] },
              learner_quote: { type: 'string', enum: [message] },
              selection_id: { type: 'string', enum: [...catalog.map(candidate => candidate.id), NO_RELEVANT_AUTHORED_SUPPORT_ID] },
            }, required: ['inquiry_scope', 'learner_quote', 'selection_id'], additionalProperties: false },
          } },
        }), deps.llmRequestOptions(tutorProvider),
      );
      usage = addUsage(usage, deps.normalizeTokenUsage(completion.usage, {
        provider: tutorProvider, model: tutorClient.model, source: 'maestro_open_concern_recovery',
      }));
      deps.recordProviderSuccess(tutorProvider);
      const interpretation = validateBoundInquiryInterpretation(completion.choices[0]?.message?.content, {
        message, turn: currentTurn, turnRequestId, locale, uncertainTarget,
        allowedSelectionIds: [...catalog.map(candidate => candidate.id), NO_RELEVANT_AUTHORED_SUPPORT_ID],
      });
      // A verified message binding remains useful when no source is selected:
      // containment must retain the exact inquiry for the next help turn.
      if (interpretation.allow) concernRecoveryInterpretation = interpretation;
      if (!interpretation.allow || interpretation.inquiryScope !== 'current_own'
        || interpretation.selectionId === NO_RELEVANT_AUTHORED_SUPPORT_ID) {
        traceOpenConcernRoute('recovery_rejected', { reason: interpretation.reason || 'no_current_source',
          inquiryScope: interpretation.inquiryScope, selectionId: interpretation.selectionId,
          selectionPreview: guardReplyPreview(completion.choices[0]?.message?.content) });
        return null;
      }
      const selection = selectAuthoredTeachingCandidate({
        output: JSON.stringify({ selection_id: interpretation.selectionId }), catalog,
        cart, session, activeStepId, studentMessage: message, locale,
      });
      if (!selection.allowed) {
        traceOpenConcernRoute('recovery_rejected', { reason: selection.reason });
        return null;
      }
      const selected = selection.selected;
      return await finalizeReply(selected.text, tutorProvider, {
        ...diagnostics, usage, pedagogy_source: 'authored_selection',
        coachedStepId: selected.conceptId || activeStepId,
        authoredSourceId: selected.id, authoredSupportConceptId: selected.conceptId,
        authoredExplanationSelected: true, inquiryInterpretation: interpretation,
        moveClass: studentMove.class, ...completionConcernReplyOptions(completionConcern),
      });
    } catch (error) {
      // A source selection or final delivery can fail too. Contain once;
      // neither re-enter recovery nor mutate learner evidence here.
      if (!(error instanceof TutorReplyRejectedError)) deps.recordProviderFailure(tutorProvider);
      traceOpenConcernRoute('recovery_rejected', { reason: error.message });
      return null;
    }
  };

  try {
    let reply;
    let mode = tutorProvider;
    const llmGuardDiagnostics = {};

    const progressed = session.litCount > litAtTurnStart;
      const [activeStepId] = deps.getNextBlockedConcept(cart, session);
      const coachedStepId = activeStepId || targetIdAtTurnStart;
      const recoveryScaffold = activeStepId
        ? deps.conceptRecoveryScaffold(cart.concepts?.[activeStepId], locale)
        : '';
      const promptTurnContext = buildTurnPedagogyContext(cart, session, message, locale, {
        litAtTurnStart,
        getNextBlockedConcept: deps.getNextBlockedConcept,
        graphDelta: turnGraphDelta,
      });
      if (cart?.problem_contract) {
        return finalizeReply(jointTurnTransaction?.reply || jointUnavailableReply, 'clarification', {
          moveClass: studentMove.class,
          ...(jointTurnTransaction?.inquiryScope === 'current_own' ? { openConcernTurn: true } : {}),
          attemptLevel: 'none',
        });
      }
      if (authoredSelectionDelivery) {
        const catalog = authoredConcernCatalog
          || buildAuthoredTeachingCatalog({ cart, session, activeStepId, studentMessage: message,
            locale, graphProgressedThisTurn: progressed });
        if (!catalog.length) throw new TutorReplyRejectedError(activeStepId);
        const noRelevantSupport = { id: NO_RELEVANT_AUTHORED_SUPPORT_ID,
          text: 'No authored response directly addresses the latest learner concern.',
          conceptId: null, kind: 'no_relevant_support', conceptDescription: null };
        const selectionCatalog = [...catalog, noRelevantSupport];
        const selectionMessages = [
          { role: 'system', content: `${authoredTeachingSelectionPrompt(selectionCatalog, locale)}${teachingQuestion?.question
            ? `\nORIGINAL UNRESOLVED LEARNER QUESTION (turn ${teachingQuestion.turn}; answer this separately from the current message):\n${teachingQuestion.question}\n` : ''}` },
          ...session.history.slice(-8).map(({ role, content }) => ({ role, content })),
          { role: 'user', content: tutorPromptMessage },
        ];
        const singleAuthoredChoice = catalog.length === 1
          && (!completionConcern || hasAuthoredOpenConcernSupport(catalog));
        let selected = singleAuthoredChoice ? catalog[0] : null;
        for (let attempt = 0; attempt < 2 && !selected; attempt += 1) {
          const completion = await tutorClient.client.chat.completions.create(
            deps.buildCompletionOptions(tutorProvider, {
              model: tutorClient.model, messages: selectionMessages,
              temperature: 0.2, max_tokens: 96, response_format: { type: 'json_object' },
            }), deps.llmRequestOptions(tutorProvider),
          );
          usage = addUsage(usage, deps.normalizeTokenUsage(completion.usage, {
            provider: tutorProvider, model: tutorClient.model, source: 'maestro_authored_teaching_selection',
          }));
          deps.recordProviderSuccess(tutorProvider);
          try { selected = renderAuthoredTeachingSelection(completion.choices[0]?.message?.content, selectionCatalog); }
          catch {
            selectionMessages.push({ role: 'user', content: `Return only {"selection_id":"an exact catalog ID or ${NO_RELEVANT_AUTHORED_SUPPORT_ID}"}. No explanation or extra fields.` });
          }
        }
        if (!selected) throw new TutorReplyRejectedError(activeStepId);
        if (completionConcern && selected.id === NO_RELEVANT_AUTHORED_SUPPORT_ID) {
          const recovered = await recoverOpenConcern();
          if (recovered) return recovered;
          const unresolved = buildCompletionClose({
            kind: 'open_concern', cart, session, message, locale,
            plainClose: completionConcern.plainClose, studentMove, questionTurnDisposition, turnRequestId,
          });
          return finalizeReply(unresolved, 'local-fallback', {
            usage, coachedStepId: activeStepId, openConcernTurn: true,
            ...(concernRecoveryInterpretation ? { inquiryInterpretation: concernRecoveryInterpretation } : {}),
            pedagogy_source: 'cartridge', kind: 'completion_concern_unresolved',
          });
        }
        if (selected.id !== NO_RELEVANT_AUTHORED_SUPPORT_ID) {
          return finalizeReply(selected.text, singleAuthoredChoice ? 'clarification' : tutorProvider, {
            usage, pedagogy_source: 'authored_selection', coachedStepId: selected.conceptId || activeStepId,
            authoredSourceId: selected.id, authoredSupportConceptId: selected.conceptId,
            authoredExplanationSelected: true, moveClass: studentMove.class,
            ...completionConcernReplyOptions(completionConcern),
            attemptLevel: promptTurnContext.attempt?.level || 'none',
            attemptKind: promptTurnContext.attempt?.kind || null,
          });
        }
      }
      // Preserve useful teaching before judging the draft. Unsupported praise
      // is removed as a whole statement; the remaining mathematics still has
      // to pass every guard. An empty remainder must recover, never reappear.
      const mathReference = !boundInquiryOpportunity && verifiedMathEnabled() && expertPilotEnabled(cart)
        ? buildMathReference(cart, session, activeStepId, locale) : null;
      const workspace = !boundInquiryOpportunity && mathReference && process.env.MAESTRO_MATH_WORKSPACE === 'true'
        ? createRectangleWorkspace(cart, session, locale) : null;
      const selectedAuthoredClarification = !mathReference && !workspace
        ? authoredClarificationTeachingContext(cart, session, locale, activeStepId, {
          latestMessage: message, studentMove, attempt: promptTurnContext.attempt,
        }) : null;
      ctx.authoredExplanationSelected = Boolean(selectedAuthoredClarification);
      let mathEnvelopeFailure = null;
      let rejectedMathDraft = '';
      let boundInterpretation = null;
      let semanticFactAssistance = null;
      const cleanGeneratedReply = (content) => {
        mathEnvelopeFailure = null;
        rejectedMathDraft = '';
        semanticFactAssistance = null;
        if (boundInquiryOpportunity) {
          const validated = validateBoundInquiryInterpretation(content, {
            message, turn: currentTurn, turnRequestId, locale, uncertainTarget,
          });
          if (!validated.allow) {
            boundInterpretation = null;
            return '';
          }
          boundInterpretation = validated;
          content = validated.reply;
        }
        if (boundInterpretation?.inquiryScope === 'no_current_inquiry' && noCurrentResultCloseEligible) {
          content = currentResultCloseText;
          boundInterpretation.resultCloseAuthorized = true;
        }
        if (workspace) {
          // The model chooses responsive teaching, not a new mathematical rule.
          // Never let a second language pass rewrite checked calculations or
          // turn a correct rule into an incorrect verbal explanation.
          try { content = renderWorkspaceResponse(content, workspace); }
          catch (error) { mathEnvelopeFailure = error.message; rejectedMathDraft = String(content || ''); return ''; }
        } else if (mathReference) {
          const result = validateNaturalMath(content, mathReference, locale);
          if (!result.ok) { mathEnvelopeFailure = result.reason; rejectedMathDraft = String(content || ''); return ''; }
          content = result.reply;
        }
        let cleaned = neutralizeDesyncPraise(
        deps.stripConceptEval(deps.cleanLLMResponse(content || '')),
        promptTurnContext.litDelta,
        session.litCount === session.totalConcepts,
        ['partial', 'complete'].includes(promptTurnContext.attempt?.level),
        );
        if (boundInquiryOpportunity && boundInterpretation
          && boundInterpretation.resultCloseAuthorized !== true) {
          semanticFactAssistance = boundSemanticFactAssistance(cart, boundInterpretation, {
            message, turn: currentTurn, turnRequestId, contextualMathCandidates: mathAssessment.claims, locale,
          });
          if (semanticFactAssistance) cleaned = semanticFactAssistance.correction;
        }
        if (boundInquiryOpportunity && boundInterpretation) boundInterpretation.reply = cleaned;
        if (mathReference) ctx.verifiedMathCandidate = cleaned;
        return cleaned;
      };
      const systemPrompt = completionConcern
        ? (completionConcern.active || contextualProblemContractConcern
          ? buildTutorPrompt(cart, session, locale, activeStepId, {
            latestMessage: message,
            studentMove,
            stuckCount: deps.getStuckCount(session, activeStepId || targetIdAtTurnStart),
            recoveryScaffold,
            graphAdvanced: promptTurnContext.graphAdvanced,
            litDelta: promptTurnContext.litDelta,
            attempt: promptTurnContext.attempt,
            openConcern: true,
            teachingQuestion,
            mathAssessment,
            openConcernSupport: completionConcern.priorSupport?.explanations || [],
            solutionRouteSupport: solutionRouteTeachingSupport(completionConcern.route, locale),
            openConcernSourceOptions: authoredConcernCatalog?.slice(0, 3).map(item => ({
              id: item.id, text: item.text,
            })) || [],
          })
          : `${completionConcernPrompt(cart, locale, completionConcern.route, message)}${teachingQuestion?.question
            ? `\nORIGINAL UNRESOLVED LEARNER QUESTION (turn ${teachingQuestion.turn}; answer this separately from the current message):\n${teachingQuestion.question}\n` : ''}`)
        : workspace ? workspaceSelectionPrompt(workspace, locale) : buildTutorPrompt(cart, session, locale, activeStepId, {
        latestMessage: message,
        studentMove,
        stuckCount: deps.getStuckCount(session, activeStepId || targetIdAtTurnStart),
        recoveryScaffold,
        graphAdvanced: promptTurnContext.graphAdvanced,
        litDelta: promptTurnContext.litDelta,
        attempt: promptTurnContext.attempt,
        openConcern: Boolean(routeConcern),
        teachingQuestion,
        mathAssessment,
      }) + (mathReference ? verifiedMathPrompt(mathReference) : '');
      const boundPrompt = boundInquiryOpportunity ? `\n\n${boundInquiryInterpretationPrompt(locale, uncertainTarget)}` : '';
      const finalSystemPrompt = `${systemPrompt}${boundPrompt}`;
      const modelHistory = session.history.flatMap(entry => {
        const messages = [];
        if (typeof entry?.content === 'string' && entry.content) messages.push({ role: entry.role, content: entry.content });
        if (entry?.role === 'user' && cart?.problem_contract) {
          const submission = explicitCompletedCalculation(entry);
          if (submission) messages.push({ role: 'user', content: `${pick({
            en: 'Completed calculation submitted separately', fr: 'Calcul terminé soumis séparément',
          }, locale).value}:\n${submission.value}` });
        }
        return messages;
      });
      const messages = [
        { role: 'system', content: finalSystemPrompt },
        ...modelHistory,
        { role: 'user', content: tutorPromptMessage },
      ];

      const completion = await tutorClient.client.chat.completions.create(
        deps.buildCompletionOptions(tutorProvider, {
          model: tutorClient.model,
          messages,
          temperature: 0.4,
          max_tokens: 900,
          ...(boundInquiryOpportunity ? { response_format: { type: 'json_object' } }
            : workspace ? { response_format: workspaceResponseFormat(workspace) } : {}),
        }),
        deps.llmRequestOptions(tutorProvider),
      );
      usage = deps.normalizeTokenUsage(completion.usage, {
        provider: tutorProvider,
        model: tutorClient.model,
        source: 'maestro_tutor_chat',
      });
      deps.recordProviderSuccess(tutorProvider);
      reply = cleanGeneratedReply(completion.choices[0]?.message?.content);
      let repeatExhausted = false;

      if (isRepeatedTutorReply(session, reply) || wouldExceedTutorReplyRepeatLimit(session, reply)) {
        const repeatRepairMessages = [
          {
            role: 'system',
            content: buildTutorGuardRepairPrompt({
              contextPrompt: finalSystemPrompt, locale, activeStepId,
              openConcern: Boolean(completionConcern),
              failureCodes: ['repeated_ineffective_tutor_request'], rejectedReply: reply,
            }) + (workspace ? '\nReturn the same action/question JSON contract, selecting useful support for the latest request.' : mathReference ? verifiedMathPrompt(mathReference) : ''),
          },
          ...modelHistory,
          { role: 'user', content: tutorPromptMessage },
        ];
        const repeatRepairCompletion = await tutorClient.client.chat.completions.create(
          deps.buildCompletionOptions(tutorProvider, {
            model: tutorClient.model,
            messages: repeatRepairMessages,
            temperature: 0.2,
            max_tokens: 500,
            ...(boundInquiryOpportunity ? { response_format: { type: 'json_object' } }
              : workspace ? { response_format: workspaceResponseFormat(workspace) } : {}),
          }),
          deps.llmRequestOptions(tutorProvider),
        );
        const repeatRepairUsage = deps.normalizeTokenUsage(repeatRepairCompletion.usage, {
          provider: tutorProvider,
          model: tutorClient.model,
          source: 'maestro_tutor_repeat_repair',
        });
        usage = addUsage(usage, repeatRepairUsage);
        deps.recordProviderSuccess(tutorProvider);
        const repeatRepairReply = cleanGeneratedReply(repeatRepairCompletion.choices[0]?.message?.content);
        if (
          repeatRepairReply
          && !isRepeatedTutorReply(session, repeatRepairReply)
          && !wouldExceedTutorReplyRepeatLimit(session, repeatRepairReply)
        ) {
          reply = repeatRepairReply;
        }
        if (isRepeatedTutorReply(session, reply) || wouldExceedTutorReplyRepeatLimit(session, reply)) {
          if (expertPilotEnabled(cart) && !progressed) { repeatExhausted = true; reply = ''; }
          else {
            reply = safeFinalContractFallback(locale, false, deps.buildLocalTutorReply, cart, session, message, coachedStepId);
            mode = 'guardrail';
          }
        }
      }

      const requireActiveQuestion = tutorReplyRequiresActiveQuestion({
        lessonComplete: isLessonComplete(cart, session),
        authoredExplanationSelected: ctx.authoredExplanationSelected,
        openConcernTurn: Boolean(completionConcern),
      });
      let mathGuard = evaluateTutorReply(reply, { cart, activeStepId,
        session: boundInterpretation?.resultCloseAuthorized ? currentProofView?.session || session : session,
        studentMessage: message, requireActiveQuestion, locale });
      if (mathEnvelopeFailure) mathGuard.failures.push({ code: 'unverified_math_delivery', severity: 'critical', reason: mathEnvelopeFailure });
      if (!mathGuard.allow && !repeatExhausted && mode !== 'local-fallback' && mode !== 'guardrail') {
        appendGuardDiagnostics(llmGuardDiagnostics, 'llm_draft', mathGuard, rejectedMathDraft || reply);
        const failureCodes = guardFailureCodes(mathGuard);
        const repairMessages = [
          {
            role: 'system',
            content: buildTutorGuardRepairPrompt({
              contextPrompt: finalSystemPrompt,
              locale,
              activeStepId,
              openConcern: Boolean(completionConcern),
              failureCodes,
              failureDetails: mathGuard.failures,
              rejectedReply: rejectedMathDraft || reply,
              focusTermGroups: cart?.concepts?.[activeStepId]?.prompt_boundary?.required_term_groups?.[locale]
                || cart?.concepts?.[activeStepId]?.prompt_boundary?.required_term_groups?.en
                || [],
            }) + (workspace ? `\nReturn the same action/question JSON contract. Repair reason: ${mathEnvelopeFailure || 'Select a useful action and relevant next question.'}` : mathReference ? verifiedMathPrompt(mathReference) + `\nRepair reason: ${mathEnvelopeFailure || 'Keep the mathematics verified and satisfy the teaching guard.'}` : ''),
          },
          ...modelHistory,
          { role: 'user', content: tutorPromptMessage },
        ];
        const repairCompletion = await tutorClient.client.chat.completions.create(
          deps.buildCompletionOptions(tutorProvider, {
            model: tutorClient.model,
            messages: repairMessages,
            temperature: 0,
            max_tokens: 300,
            ...(boundInquiryOpportunity ? { response_format: { type: 'json_object' } }
              : workspace ? { response_format: workspaceResponseFormat(workspace) } : {}),
          }),
          deps.llmRequestOptions(tutorProvider),
        );
        const repairUsage = deps.normalizeTokenUsage(repairCompletion.usage, {
          provider: tutorProvider,
          model: tutorClient.model,
          source: 'maestro_tutor_guard_repair',
        });
        usage = addUsage(usage, repairUsage);
        deps.recordProviderSuccess(tutorProvider);
        const repairedReply = cleanGeneratedReply(repairCompletion.choices[0]?.message?.content);
        const repairedGuard = evaluateTutorReply(repairedReply, { cart, activeStepId,
          session: boundInterpretation?.resultCloseAuthorized ? currentProofView?.session || session : session,
          studentMessage: message, requireActiveQuestion, locale });
        if (!repairedGuard.allow) appendGuardDiagnostics(llmGuardDiagnostics, 'llm_repair', repairedGuard, repairedReply);
        // A guard-legal repair can still be a verbatim repeat of the previous
        // tutor turn: the math guard does not look at history. Without this
        // check the repeat protection applied to the first draft above is lost,
        // and the learner sees the same reply twice (FC-03).
        const repairRepeats = isRepeatedTutorReply(session, repairedReply)
          || wouldExceedTutorReplyRepeatLimit(session, repairedReply);
        if (repairRepeats) {
          appendGuardDiagnostics(
            llmGuardDiagnostics,
            'llm_repair',
            { allow: false, failures: [{ code: 'repeated_ineffective_tutor_request', severity: 'critical' }] },
            repairedReply,
          );
        }
        if (repairedGuard.allow && !repairRepeats) {
          reply = repairedReply;
          mathGuard = repairedGuard;
        }
      }

      if (!mathGuard.allow || deps.isUnusableTutorReply(reply, {
        provider: tutorProvider,
        completionTokens: usage.completion_tokens,
        maxTokens: deps.localMaxTokens(),
        onUnusableReason: (reason) => {
          if (process.env.MAESTRO_TRACE_TUTOR_GUARD !== 'true') return;
          const initialChoice = completion?.choices?.[0] || {};
          const initialContent = initialChoice?.message?.content;
          console.info(`MAESTRO_TUTOR_USABILITY_REJECT ${JSON.stringify({
            reason,
            cleaned_reply_preview: String(reply || '').replace(/\s+/g, ' ').trim().slice(0, 360),
            initial_visible_provider_content_preview: String(initialContent || '').replace(/\s+/g, ' ').trim().slice(0, 360),
            finish_reason: initialChoice.finish_reason ?? 'missing',
            done_reason: initialChoice.done_reason ?? completion?.done_reason ?? 'missing',
          })}`);
        },
      })) {
        if (!mathGuard.allow) appendGuardDiagnostics(llmGuardDiagnostics, 'llm_final', mathGuard, reply);
        if (completionConcern) {
          const recovered = await recoverOpenConcern(llmGuardDiagnostics);
          if (recovered) return recovered;
          const unresolved = buildCompletionClose({
            kind: 'open_concern', cart, session, message, locale,
            plainClose: completionConcern.plainClose, studentMove, questionTurnDisposition, turnRequestId,
          });
          return finalizeReply(unresolved, 'local-fallback', {
            ...llmGuardDiagnostics, usage, coachedStepId,
            ...(concernRecoveryInterpretation ? { inquiryInterpretation: concernRecoveryInterpretation } : {}),
            openConcernTurn: true,
            pedagogy_source: 'cartridge', kind: 'completion_concern_unresolved',
          });
        }
        if (expertPilotEnabled(cart) && !progressed) {
          return finalizeReply(reply, mode, {
            ...llmGuardDiagnostics, usage, coachedStepId, deliveryFailure: true,
          });
        }
        reply = safeFinalContractFallback(locale, false, deps.buildLocalTutorReply, cart, session, message, coachedStepId);
        mode = 'guardrail';
      }
    return finalizeReply(reply, boundInterpretation?.resultCloseAuthorized === true ? 'local-fallback' : mode, {
        ...llmGuardDiagnostics,
        usage,
        pedagogy_source: boundInterpretation?.resultCloseAuthorized === true ? 'cartridge'
          : mode === 'guardrail' ? 'contract_guard'
          : semanticFactAssistance ? 'authored_selection' : workspace ? 'math_workspace' : 'validated_llm',
        ...(semanticFactAssistance && mode !== 'guardrail' ? {
          authoredSourceId: `problem_contract.transformations.${semanticFactAssistance.transformationId}`,
          authoredSupportConceptId: activeStepId || null,
          authoredExplanationSelected: true,
          sourceRelationshipId: semanticFactAssistance.relationId,
          sourceFactSha256: semanticFactAssistance.mathematicalFactSha256,
          sourceDisplayReferenceStatus: semanticFactAssistance.displayStatus,
          sourceDisplayReference: semanticFactAssistance.displayReference,
        } : {}),
        ...(completionConcern && mode !== 'guardrail' && boundInterpretation?.resultCloseAuthorized !== true ? {
          completionConcernSupport: true,
          completionConcernRouteId: completionConcern.route?.id || null,
          kind: 'completion_concern',
        } : {}),
        ...(boundInquiryOpportunity && boundInterpretation
          ? { inquiryInterpretation: boundInterpretation } : {}),
        ...(completionConcern && boundInterpretation?.resultCloseAuthorized !== true ? { openConcernTurn: true } : {}),
        coachedStepId,
        moveClass: studentMove.class,
        attemptLevel: promptTurnContext.attempt?.level || 'none',
        attemptKind: promptTurnContext.attempt?.kind || null,
        ...(selectedAuthoredClarification ? {
          authoredClarificationKey: authoredClarificationKey(selectedAuthoredClarification),
          authoredClarificationTopic: selectedAuthoredClarification.topic,
          authoredClarificationDelivery: 'llm',
        } : {}),
    });
  } catch (err) {
    if (completionConcern) {
      if (err instanceof TutorReplyRejectedError) {
        const recovered = await recoverOpenConcern(err.diagnostics || {});
        if (recovered) return recovered;
      }
      if (!(err instanceof TutorReplyRejectedError)) {
        console.error(`${tutorProvider} API error:`, err.message);
        deps.recordProviderFailure(tutorProvider);
      }
      const unresolved = buildCompletionClose({
        kind: 'open_concern', cart, session, message, locale,
        plainClose: completionConcern.plainClose, studentMove, questionTurnDisposition, turnRequestId,
      });
      return finalizeReply(unresolved, 'local-fallback', {
        usage,
        ...(concernRecoveryInterpretation ? { inquiryInterpretation: concernRecoveryInterpretation } : {}),
        openConcernTurn: true,
        pedagogy_source: 'cartridge', kind: 'completion_concern_unresolved',
      });
    }
    // A local delivery rejection is not an Ollama/network error. In
    // particular, do not count it against a provider or advance evidence again.
    if (err instanceof TutorReplyRejectedError && expertPilotEnabled(cart) && session.litCount === litAtTurnStart) {
      return finalizeReply('', tutorProvider, { ...err.diagnostics, deliveryFailure: true });
    }
    if (!(err instanceof TutorReplyRejectedError)) {
      console.error(`${tutorProvider} API error:`, err.message);
      deps.recordProviderFailure(tutorProvider);
    }
    const progressed = session.litCount > litAtTurnStart;
    const reply = deps.buildIdleAwareLocalFallback(
      cart, session, message, locale, targetIdAtTurnStart, progressed,
    );
    return finalizeReply(reply, 'local-fallback', {
      coachedStepId: targetIdAtTurnStart,
      // A provider outage changes who delivers the hint, not what work the
      // server already verified from this learner turn.
      attemptLevel: clarificationAttempt?.level || 'none',
      attemptKind: clarificationAttempt?.kind || null,
      allowRecovery: false,
    });
  }
}
