/**
 * Phase orchestrator — single turn owner (spec: session-orchestrator-spec.md).
 * classify → evaluate → apply → target → route → validate → emit
 */

import { emitTurnBundle } from './turn-bundle.js';
import { appendInsightEvent, nextSessionTurn } from './session-analytics.js';
import { assessSolutionCompletion, acceptedSolutionCompletion, isLessonComplete, solutionRouteTeachingContext } from './solution-completion.js';
import { pick } from './i18n.js';
import { evaluateTutorReply } from './tutor-math-guard.js';
import { tutorTeachesListedMisconception } from './tutor-claim-guard.js';
import { neutralizeDesyncPraise } from './session-metrics.js';
import { stripInternalTrackerLanguage } from './matching.js';
import { classifyLearnerIntent, classifyStudentMove, studentMoveNeedsSupport } from './student-move-classifier.js';
import { findRelevantStepAttempt } from './step-attempt.js';
import { selectPreLlmReply } from './reply-selector.js';
import { applyOrchestratorAdvancement } from './concept-evaluator.js';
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
import {
  isAnswerConceptId,
  classifyMcPolynomialAttempt,
  studentMatchesFinalAnswer,
} from './concept-evidence.js';
import { cartridgeFallbackAllowed, isLlmPrimaryDelivery } from './llm-primary-policy.js';
import { authoredClarificationTeachingContext, buildTutorGuardRepairPrompt, buildTutorPrompt } from './tutor-prompt.js';
import { humanizeConceptId } from './session-progress.js';
import { answerTaskReceipt, buildSmallerOperationReply, sourceSubtaskAttempt } from './recovery-action.js';
import { isSingleRecoveryDirective } from './recovery-directive.js';
import { classifyStepAttempt } from './step-attempt.js';
import { expertPilotEnabled, clarificationMessages, validateInterpretationClarification } from './interpretation-clarification.js';
import { verifiedMathEnabled, buildMathReference, verifiedMathPrompt, validateNaturalMath } from './verified-math.js';
import { createRectangleWorkspace, workspaceSelectionPrompt, workspaceResponseFormat, renderWorkspaceResponse } from './rectangle-math-workspace.js';
import { buildAuthoredTeachingCatalog, authoredTeachingSelectionPrompt, renderAuthoredTeachingSelection, usesAuthoredTeachingSelection } from './authored-teaching-selection.js';
import { classifyCompletionTurn } from './completion-close.js';

function guardFailureSummary(mathGuard) {
  const failures = Array.isArray(mathGuard?.failures) ? mathGuard.failures : [];
  return failures
    .map((failure) => failure?.code || failure?.reason || 'guard_reject')
    .filter(Boolean)
    .join(', ') || 'guard_reject';
}

function guardFailureCodes(mathGuard) {
  return guardFailureSummary(mathGuard).split(/,\s*/).filter(Boolean);
}

function guardReplyPreview(reply) {
  return String(reply || '').replace(/\s+/g, ' ').trim().slice(0, 360);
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
    locale,
    litAtTurnStart,
    targetIdAtTurnStart,
    wasAllLitAtTurnStart,
    deps,
  } = ctx;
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
  const requireActiveQuestion = !lessonComplete
    && !ctx.authoredExplanationSelected
    // A sanctioned complete reply — a confirmation, a named mismatch, or source-authored
    // explanatory support — is legitimate without a question. Requiring one forced
    // confirmations to end in a redundant ask and blocked complete misconceptions support.
    && !options.completeReply
    && !options.authoredExplanationSelected;
  const newlyCompleted = !wasAllLitAtTurnStart && lessonComplete;
  let replyMode = mode;
  let emitOptions = { ...options };
  const completionReply = newlyCompleted && replyMode !== 'local-fallback'
    ? buildLocalTutorReply(cart, session, message, locale)
    : reply;
  let boundedReply = lessonComplete ? completionReply : enforcePreMasteryCompletionBoundary(completionReply, cart, session, locale);

  const [guardStepId] = getNextBlockedConcept(cart, session);
  const guardActiveId = emitOptions.coachedStepId || guardStepId || targetIdAtTurnStart;
  const fallbackAfterRejection = (stage, guard, rejectedReply) => {
    appendGuardDiagnostics(emitOptions, stage, guard, rejectedReply);
    if (ctx.allowContractFallback === false) throw new TutorReplyRejectedError(guardActiveId, emitOptions);
    try {
      return finalContractFallback(locale, lessonComplete, buildLocalTutorReply, cart, session, message, guardActiveId);
    } catch (error) {
      if (error instanceof TutorReplyRejectedError) error.diagnostics = emitOptions;
      throw error;
    }
  };
  const enforcePromptFocus = replyMode !== 'misconception'
    && replyMode !== 'clarification'
    && replyMode !== 'interpretation_clarification'
    && !['misconception', 'clarification'].includes(emitOptions.pedagogy_source);
  if (!['guardrail', 'engagement'].includes(replyMode)) {
    const mathGuard = evaluateTutorReply(boundedReply, {
      cart,
      activeStepId: guardActiveId,
      session,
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
      emitOptions.coachedStepId = guardActiveId;
    }
  }

  const conceptDelta = Math.max(0, session.litCount - litAtTurnStart);
  const acknowledgementSupported = conceptDelta > 0
    || ['partial', 'complete'].includes(emitOptions.attemptLevel);
  const skipPraiseNeutralize = ['engagement', 'misconception', 'guardrail'].includes(replyMode);
  const praiseNeutralized = skipPraiseNeutralize
    ? boundedReply
    : neutralizeDesyncPraise(boundedReply, conceptDelta, lessonComplete, acknowledgementSupported);
  let visibleReply = redactPreMasteryLeakage(stripInternalTrackerLanguage(praiseNeutralized), cart, session, locale);
  const finalGuard = evaluateTutorReply(visibleReply, {
    cart,
    activeStepId: guardActiveId,
    session,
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
    depthChanged: Boolean(emitOptions.scaffoldDepthChanged),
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
    try {
      alternative = finalContractFallback(locale, lessonComplete, buildLocalTutorReply, cart, session, message, guardActiveId);
    } catch {
      // Every laddered candidate was itself a repeat. Fall through to rephrasing.
      alternative = '';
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
    if (!replacement) {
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
      const limitation = buildExhaustedSupportReply(cart, session, guardActiveId, locale);
      const handoffs = [
        buildSupportExhaustedHandoff(guardActiveId, locale, 1),
        buildSupportExhaustedHandoff(guardActiveId, locale, 2),
      ];
      const candidates = [unusedSupport, limitation, ...handoffs];
      const chosen = candidates.find(candidate => candidate && !stillRepeats(candidate) && guardAllows(candidate));
      // If none is legal, the handoff is still delivered in place of the rejected
      // paragraph: retaining it silently is the defect this branch exists to remove.
      visibleReply = chosen || handoffs.find(Boolean) || limitation;
      replyMode = 'guardrail';
      emitOptions.pedagogy_source = chosen && chosen === unusedSupport ? 'authored_support' : 'contract_guard';
      emitOptions.coachedStepId = guardActiveId;
      appendInsightEvent(session, {
        turn: nextSessionTurn(session),
        type: 'teaching_support',
        concept_id: guardActiveId || null,
        source_id: chosen && chosen === unusedSupport ? 'recovery.unused_support' : 'recovery.support_exhausted',
      });
      emitOptions.unresolvedRepeat = true;
      emitOptions.supportExhausted = true;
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
    const { visibleReply, replyMode, emitOptions, leakageRedacted } = await prepareReplyWithRecovery(reply, mode, options, ctx);
    const tutorClient = deps.getTutorClient(req);
    if (emitOptions.pedagogy_source === 'authored_selection' && emitOptions.authoredSourceId) {
      appendInsightEvent(session, { turn: nextSessionTurn(session), type: 'teaching_support',
        concept_id: emitOptions.authoredSupportConceptId || null, source_id: emitOptions.authoredSourceId });
    }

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
      visibleReply,
      mode: replyMode,
      options: {
        ...emitOptions,
        leakageRedacted,
        moveClass: emitOptions.moveClass || session.orchestratorFlags?.lastMoveClass || null,
        student_intent: classifyLearnerIntent(message, locale, classifyStudentMove(message, locale)),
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
    locale,
    litAtTurnStart,
    targetIdAtTurnStart,
    turnGraphDelta,
    flags,
    deps,
  } = ctx;

  const finalizeReply = createFinalizeReply(ctx);
  const orchFlags = deps.ensureOrchestratorFlags(session);
  const studentMove = classifyStudentMove(message, locale);
  orchFlags.lastMoveClass = studentMove.class;

  const [blockedStepId] = deps.getNextBlockedConcept(cart, session);
  const relevantAttempt = findRelevantStepAttempt(cart, session, message, locale, blockedStepId);
  const clarificationActiveId = relevantAttempt.conceptId || blockedStepId;
  const clarificationAttempt = relevantAttempt.attempt;
  if (clarificationAttempt?.level === 'misconception') {
    session.openConcernPending = true;
  } else if (clarificationAttempt?.level === 'complete' && session.openConcernPending) {
    session.openConcernPending = false;
  }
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
  if (clarificationRecovery) {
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

  const preAffectReply = clarificationAttempt?.level === 'misconception'
    ? null
    : selectPreLlmReply({
    cart,
    session,
    message,
    locale,
    studentMove,
    flags: orchFlags,
    deps: {
      useAffectRouting: flags.useAffectRouting,
      getNextBlockedConcept: deps.getNextBlockedConcept,
      buildQuitClose: deps.buildQuitClose,
      buildDistressReply: deps.buildDistressReply,
      buildDistressScaffoldReply: deps.buildDistressScaffoldReply,
      buildEpistemicRepairReply: deps.buildEpistemicRepairReply,
      findDirectClarificationReply: deps.findDirectClarificationReply,
      recordEngagementInsight: deps.recordEngagementInsight,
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

  const tutorClient = deps.getTutorClient(req);
  const tutorProvider = tutorClient.provider;

  const applyPreLlmAdvancement = () => {
    const [activeId] = deps.getNextBlockedConcept(cart, session);
    const result = applyOrchestratorAdvancement({
      cart,
      session,
      message,
      locale,
      studentMove,
      flags: orchFlags,
      activeStepId: activeId,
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

  // A source-validated misconception has priority over progress acknowledgements
  // and micro-gaps.  Otherwise a mixed turn (valid setup plus a wrong result)
  // can be treated as ordinary work and the learner is asked to repeat the
  // current step instead of receiving the correction already present in the
  // cartridge.
  if (clarificationAttempt?.level === 'misconception') {
    const misconceptionReply = runPostAdvanceInterceptors();
    if (misconceptionReply?.mode === 'misconception') {
      const coached = misconceptionReply.options?.coachedStepId || clarificationActiveId;
      const gate = gateDeterministicReply(session, coached, misconceptionReply.reply);
      if (gate.allow) {
        return finalizeReply(gate.reply, misconceptionReply.mode, {
          ...misconceptionReply.options,
          pedagogy_source: misconceptionReply.options?.pedagogy_source || 'misconception',
          coachedStepId: coached,
        });
      }
    }
  }

  const progressed = applyPreLlmAdvancement();
    if (!acceptedSolutionCompletion(cart, session)) {
      const solutionCompletion = assessSolutionCompletion(cart, session, message, locale);
      if (solutionCompletion) session.solutionCompletion = solutionCompletion;
    }
    const completionTurnKind = classifyCompletionTurn({ message, locale, studentMove });
    if (session.openConcernPending && clarificationAttempt?.level !== 'misconception'
      && completionTurnKind !== 'open_concern' && !/[?？]/.test(String(message || ''))) {
      session.openConcernPending = false;
    }
    if (session.litCount === session.totalConcepts && completionTurnKind === 'open_concern') {
      session.openConcernPending = true;
    }
    deps.syncStuckCounters(session, studentMove, progressed, targetIdAtTurnStart);
    if (isLessonComplete(cart, session)) {
      const receipt = acceptedSolutionCompletion(cart, session);
      const route = receipt && cart.solution_routes?.find(item => item.id === receipt.route_id);
      const closing = pick(route?.completion_explanation, locale).value || deps.buildLocalTutorReply(cart, session, message, locale);
      return finalizeReply(closing, 'local-fallback', {
        pedagogy_source: 'cartridge',
        kind: acceptedSolutionCompletion(cart, session) ? 'solution_close' : 'mastery_close',
      });
    }

    // A proposed final choice is not permission to discard a verified method.
    // If prose prevents proof recognition, ask once for an unambiguous result
    // and label the limitation as tutor interpretation, not student failure.
    const priorRoute = usesAuthoredTeachingSelection(cart)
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
    const pedagogyRoute = resolvePedagogyRoute({
      studentMove,
      message,
      locale,
      req,
      session,
      turnContext,
    });

    const authoredSelectionDelivery = usesAuthoredTeachingSelection(cart) && deps.isTutorLLMAvailable(req);
    const recoveryStepId = turnContext.activeStepId || targetIdAtTurnStart;
    const graphStall = recordGraphStall(session, recoveryStepId, progressed);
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

  if (!deps.isTutorLLMAvailable(req)) {
    const progressed = session.litCount > litAtTurnStart;
    const [postId] = deps.getNextBlockedConcept(cart, session);
    const reply = deps.buildIdleAwareLocalFallback(
      cart, session, message, locale, postId || targetIdAtTurnStart, progressed,
    );
    return finalizeReply(reply, 'local-fallback', {
      pedagogy_source: 'cartridge',
      coachedStepId: postId || targetIdAtTurnStart,
    });
  }

  try {
    let reply;
    let usage = null;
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
      if (usesAuthoredTeachingSelection(cart)) {
        const catalog = buildAuthoredTeachingCatalog({ cart, session, activeStepId, studentMessage: message, locale });
        if (!catalog.length) throw new TutorReplyRejectedError(activeStepId);
        const selectionMessages = [
          { role: 'system', content: authoredTeachingSelectionPrompt(catalog, locale) },
          ...session.history.slice(-8).map(({ role, content }) => ({ role, content })),
          { role: 'user', content: message },
        ];
        const singleAuthoredChoice = catalog.length === 1;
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
          try { selected = renderAuthoredTeachingSelection(completion.choices[0]?.message?.content, catalog); }
          catch {
            selectionMessages.push({ role: 'user', content: 'Return only {"selection_id":"an exact catalog ID"}. No explanation or extra fields.' });
          }
        }
        if (!selected) throw new TutorReplyRejectedError(activeStepId);
        return finalizeReply(selected.text, singleAuthoredChoice ? 'clarification' : tutorProvider, {
          usage, pedagogy_source: 'authored_selection', coachedStepId: selected.conceptId || activeStepId,
          authoredSourceId: selected.id, authoredSupportConceptId: selected.conceptId,
          authoredExplanationSelected: true, moveClass: studentMove.class,
          attemptLevel: promptTurnContext.attempt?.level || 'none',
          attemptKind: promptTurnContext.attempt?.kind || null,
        });
      }
      // Preserve useful teaching before judging the draft. Unsupported praise
      // is removed as a whole statement; the remaining mathematics still has
      // to pass every guard. An empty remainder must recover, never reappear.
      const mathReference = verifiedMathEnabled() && expertPilotEnabled(cart)
        ? buildMathReference(cart, session, activeStepId, locale) : null;
      const workspace = mathReference && process.env.MAESTRO_MATH_WORKSPACE === 'true'
        ? createRectangleWorkspace(cart, session, locale) : null;
      const selectedAuthoredClarification = !mathReference && !workspace
        ? authoredClarificationTeachingContext(cart, session, locale, activeStepId, {
          latestMessage: message, studentMove, attempt: promptTurnContext.attempt,
        }) : null;
      ctx.authoredExplanationSelected = Boolean(selectedAuthoredClarification);
      let mathEnvelopeFailure = null;
      let rejectedMathDraft = '';
      const cleanGeneratedReply = (content) => {
        mathEnvelopeFailure = null;
        rejectedMathDraft = '';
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
        const cleaned = neutralizeDesyncPraise(
        deps.stripConceptEval(deps.cleanLLMResponse(content || '')),
        promptTurnContext.litDelta,
        session.litCount === session.totalConcepts,
        ['partial', 'complete'].includes(promptTurnContext.attempt?.level),
        );
        if (mathReference) ctx.verifiedMathCandidate = cleaned;
        return cleaned;
      };
      const systemPrompt = workspace ? workspaceSelectionPrompt(workspace, locale) : buildTutorPrompt(cart, session, locale, activeStepId, {
        latestMessage: message,
        studentMove,
        stuckCount: deps.getStuckCount(session, activeStepId || targetIdAtTurnStart),
        recoveryScaffold,
        graphAdvanced: promptTurnContext.graphAdvanced,
        litDelta: promptTurnContext.litDelta,
        attempt: promptTurnContext.attempt,
      }) + (mathReference ? verifiedMathPrompt(mathReference) : '');
      const modelHistory = session.history.map(({ role, content }) => ({ role, content }));
      const messages = [
        { role: 'system', content: systemPrompt },
        ...modelHistory,
        { role: 'user', content: message },
      ];

      const completion = await tutorClient.client.chat.completions.create(
        deps.buildCompletionOptions(tutorProvider, {
          model: tutorClient.model,
          messages,
          temperature: 0.4,
          max_tokens: 900,
          ...(workspace ? { response_format: workspaceResponseFormat(workspace) } : {}),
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
              contextPrompt: systemPrompt, locale, activeStepId,
              failureCodes: ['repeated_ineffective_tutor_request'], rejectedReply: reply,
            }) + (workspace ? '\nReturn the same action/question JSON contract, selecting useful support for the latest request.' : mathReference ? verifiedMathPrompt(mathReference) : ''),
          },
          ...modelHistory,
          { role: 'user', content: message },
        ];
        const repeatRepairCompletion = await tutorClient.client.chat.completions.create(
          deps.buildCompletionOptions(tutorProvider, {
            model: tutorClient.model,
            messages: repeatRepairMessages,
            temperature: 0.2,
            max_tokens: 500,
            ...(workspace ? { response_format: workspaceResponseFormat(workspace) } : {}),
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
            reply = finalContractFallback(locale, false, deps.buildLocalTutorReply, cart, session, message, coachedStepId);
            mode = 'guardrail';
          }
        }
      }

      let mathGuard = evaluateTutorReply(reply, { cart, activeStepId, session, studentMessage: message, requireActiveQuestion: !ctx.authoredExplanationSelected, locale });
      if (mathEnvelopeFailure) mathGuard.failures.push({ code: 'unverified_math_delivery', severity: 'critical', reason: mathEnvelopeFailure });
      if (!mathGuard.allow && !repeatExhausted && mode !== 'local-fallback' && mode !== 'guardrail') {
        appendGuardDiagnostics(llmGuardDiagnostics, 'llm_draft', mathGuard, rejectedMathDraft || reply);
        const failureCodes = guardFailureCodes(mathGuard);
        const repairMessages = [
          {
            role: 'system',
            content: buildTutorGuardRepairPrompt({
              contextPrompt: systemPrompt,
              locale,
              activeStepId,
              failureCodes,
              failureDetails: mathGuard.failures,
              rejectedReply: rejectedMathDraft || reply,
              focusTermGroups: cart?.concepts?.[activeStepId]?.prompt_boundary?.required_term_groups?.[locale]
                || cart?.concepts?.[activeStepId]?.prompt_boundary?.required_term_groups?.en
                || [],
            }) + (workspace ? `\nReturn the same action/question JSON contract. Repair reason: ${mathEnvelopeFailure || 'Select a useful action and relevant next question.'}` : mathReference ? verifiedMathPrompt(mathReference) + `\nRepair reason: ${mathEnvelopeFailure || 'Keep the mathematics verified and satisfy the teaching guard.'}` : ''),
          },
          ...modelHistory,
          { role: 'user', content: message },
        ];
        const repairCompletion = await tutorClient.client.chat.completions.create(
          deps.buildCompletionOptions(tutorProvider, {
            model: tutorClient.model,
            messages: repairMessages,
            temperature: 0,
            max_tokens: 300,
            ...(workspace ? { response_format: workspaceResponseFormat(workspace) } : {}),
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
        const repairedGuard = evaluateTutorReply(repairedReply, { cart, activeStepId, session, studentMessage: message, requireActiveQuestion: !ctx.authoredExplanationSelected, locale });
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
      })) {
        if (!mathGuard.allow) appendGuardDiagnostics(llmGuardDiagnostics, 'llm_final', mathGuard, reply);
        if (expertPilotEnabled(cart) && !progressed) {
          return finalizeReply(reply, mode, {
            ...llmGuardDiagnostics, usage, coachedStepId, deliveryFailure: true,
          });
        }
        reply = finalContractFallback(locale, false, deps.buildLocalTutorReply, cart, session, message, coachedStepId);
        mode = 'guardrail';
      }
    return finalizeReply(reply, mode, {
        ...llmGuardDiagnostics,
        usage,
        pedagogy_source: mode === 'guardrail' ? 'contract_guard' : workspace ? 'math_workspace' : 'validated_llm',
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
      allowRecovery: false,
    });
  }
}
