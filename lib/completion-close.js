/**
 * Completion close selection (Fix 2).
 *
 * The lesson-complete branch used to return one canned sentence for every lesson,
 * ignoring the learner's final turn. In the frozen transfer batch that produced 16
 * closes, every one of them over a learner turn that still carried a question (15) or a
 * stated lingering doubt (1):
 *   data/benchmarks/bank-recordings/unified-transfer-20260913-run2/
 *     s4q17_challenger_1789338067672.json     T12 "I'm still waiting on the decomposition"
 *     s4q06_challenger_1789337342272.json     T6  "here's what still bugs me"
 *     s4q02_misconception_1789336246640.json  T6  "my instinct keeps telling me"
 *     s4q06_low_engagement_1789337219809.json T7  "that's choice A, right?"
 *
 * This module only decides which close is honest for the learner's final turn. It reuses
 * the existing student-move classifier and reuses the existing answer-ownership check in
 * the caller; it introduces no state, no graph, and no question-specific branch.
 *
 * Kind contract:
 *   'confirm'      — the learner asks us to confirm the result they already reached.
 *   'open_concern' — the learner's final turn still carries a doubt, help request or an
 *                    answer that contradicts the source key. Do not close silently.
 *   'plain'        — a completed final turn with nothing outstanding; close as before.
 */
import { pick, DEFAULT_LOCALE } from './i18n.js';
import { CONFIRM_SEEK, classifyLearnerIntent, classifyStudentMove, studentMoveNeedsSupport } from './student-move-classifier.js';
import { appendInsightEvent, nextSessionTurn, markLegacyLearnerQuestionPending,
  ownsRuntimeConcernDisposition, runtimeConcernDispositionScope } from './session-analytics.js';
import { authoredClarificationTeachingContext } from './tutor-prompt.js';
import { learnerAsksExpansionCheck, learnerAsksMethodComparison } from './authored-teaching-selection.js';
import {
  authoredSolutionRouteSupport,
  learnerRequestsRouteComparison,
  solutionRouteTeachingContext,
} from './solution-completion.js';

/** "still waiting", "not fully on board", "keeps telling me" — a doubt that outlives completion. */
const LINGERING_CONCERN = /\b(?:still\s+(?:waiting|don'?t|do\s+not|not\s+(?:\d+(?:\.\d+)?\s*%\s*)?(?:sure|fully)|stuck|wondering|unclear|confused|trying|missing)|not\s+fully\s+(?:on\s+board|convinced|sure)|not\s+(?:\d+(?:\.\d+)?\s*%\s*)?sure\s+(?:if|whether|about)|bugs?\s+me|keeps?\s+(?:telling|bugging|steering)|i\s+(?:don'?t|do\s+not)\s+(?:get|see|understand)|doesn'?t\s+make\s+sense|i'?m\s+not\s+(?:\d+(?:\.\d+)?\s*%\s*)?sure|make\s+sure\s+i'?m\s+not|toujours\s+pas|je\s+ne\s+comprends\s+pas|pas\s+convaincu|pas\s+s[uû]r[e]?\s+à\s+\d+\s*%)\b/iu;

const CONCERN_RESOLVED = {
  en: /\b(?:i(?:'m| am)\s+(?:now\s+)?(?:satisfied|clear|sure)|i\s+understand\s+(?:now|it\s+now|that\s+now)|that\s+(?:makes\s+sense|answers\s+my\s+question|clears\s+it\s+up)|got\s+it\s+now)\b/iu,
  fr: /\b(?:je\s+(?:suis|me\s+suis)\s+(?:maintenant\s+)?(?:satisfait[e]?|au\s+clair|s[uû]r[e]?)|je\s+comprends\s+(?:maintenant|ça\s+maintenant)|c['’]est\s+clair\s+maintenant|ça\s+r[eé]pond\s+à\s+ma\s+question|j['’]ai\s+compris)\b/iu,
};

function quotedRanges(text) {
  const pairs = new Map([['"', '"'], ['“', '”'], ['‘', '’'], ['«', '»']]);
  const ranges = [];
  let opener = null; let start = -1;
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (opener !== null) {
      if (ch === opener.close) { ranges.push([start, i + 1]); opener = null; start = -1; }
      continue;
    }
    let close = pairs.get(ch);
    if (!close && ch === "'" && (i === 0 || /[\s([{-]/u.test(text[i - 1]))) close = "'";
    if (close) { opener = { close }; start = i; }
  }
  if (opener !== null) ranges.push([start, text.length]);
  return ranges;
}

/** Explicit learner confirmation closes a pending concern, but never a new question or doubt. */
export function learnerConfirmsConcernResolved(message, locale = DEFAULT_LOCALE) {
  const raw = String(message || '').trim();
  if (!raw || /[?？]/u.test(raw) || LINGERING_CONCERN.test(raw)) return false;
  const ranges = quotedRanges(raw);
  const pattern = locale === 'fr' ? CONCERN_RESOLVED.fr : CONCERN_RESOLVED.en;
  const matcher = new RegExp(pattern.source, `${pattern.flags}g`);
  const suffixBlock = /\b(?:but|however|although|still|not\s+sure|unsure|confused|why\s+(?:is|are|does|do|did|can|should|would|not)\b|how\s+(?:is|are|does|do|did|can|should|would)\b|what\s+(?:if|is|are|does|do|did)\b|mais|pourtant|toujours|pas\s+s[uû]r[e]?|pourquoi\s+(?:est|sont|fait|faire|peut|pour)\b|comment\s+(?:est|sont|faire|peut|pour)\b|quoi\s+si\b)/iu;
  let cue;
  while ((cue = matcher.exec(raw))) {
    if (ranges.some(([start, end]) => cue.index >= start && cue.index < end)) continue;
    const prefix = raw.slice(0, cue.index);
    const boundary = Math.max(prefix.lastIndexOf('.'), prefix.lastIndexOf('!'), prefix.lastIndexOf('?'), prefix.lastIndexOf('。'), prefix.lastIndexOf('！'), prefix.lastIndexOf('？'));
    const between = prefix.slice(boundary + 1);
    if (!/^[\s"'”’»)]*$/u.test(between)) continue;
    if (!suffixBlock.test(raw.slice(cue.index + cue[0].length))) return true;
  }
  return false;
}

const CLOSE_COPY = {
  confirm: {
    en: 'Yes — your work is correct and complete.',
    fr: 'Oui — ton travail est correct et complet.',
  },
  // The unresolved issue is named, the limitation is stated, and nothing is dismissed:
  // a generic "review this with your tutor, it is not needed" would erase the question.
  openConcern: {
    en: issue => `Your question is still open: "${issue}". I have recorded it in the tutor notes because I cannot yet give a supported explanation for that point. This does not undo your verified work.`,
    fr: issue => `Ta question reste ouverte : « ${issue} ». Je l'ai notée pour ton tuteur, car je ne peux pas encore donner une explication vérifiée sur ce point. Cela ne remet pas en cause ton travail vérifié.`,
  },
};

/** Compact, learner-derived description of what they actually asked about. */
function concernExcerpt(message) {
  const text = String(message || '').replace(/\s+/g, ' ').trim();
  const sentences = text.split(/(?<=[?.!])\s+/).map(part => part.trim()).filter(Boolean);
  const asking = [...sentences].reverse().find(part => part.includes('?'))
    || sentences[sentences.length - 1]
    || text;
  const clipped = asking.length > 120 ? `${asking.slice(0, 117).trim()}…` : asking;
  return clipped.replace(/[.\s]+$/, '') || text;
}

/**
 * First authored clarification that covers the learner's concern. The authored owner
 * already restricts itself to a topic the learner named, so a match is source teaching for
 * that topic rather than a generic explanation. Returns null when no authored support
 * exists for the concern.
 */
function findAuthoredConcern(cart, session, locale, message, studentMove) {
  if (!cart || !session) return null;
  // A learner can correct the mathematics and then ask whether their earlier
  // idea was the error. Bind that reference to a *recorded* misconception,
  // never to a guessed topic or a coincident keyword in the latest work.
  const retrospectiveErrorQuestion = (String(message || '').match(/[^?？]+[?？]/gu) || []).some(question =>
    /\b(?:original|earlier|previous|initial|before|au\s+d[ée]but|avant|pr[ée]c[ée]dent)\b/iu.test(question)
    && /\b(?:rule|idea|method|approach|assumption|reasoning|answer|r[èe]gle|id[ée]e|m[ée]thode|raisonnement|r[ée]ponse)\b/iu.test(question)
    && /\b(?:wrong|incorrect|mistake|error|faux|fausse|erreur|incorrecte?)\b/iu.test(question));
  if (retrospectiveErrorQuestion) {
    const prior = [...new Map((session.analytics?.events || [])
      .filter(event => event.type === 'misconception' && event.concept_id && event.misconception_key)
      .map(event => [`${event.concept_id}.${event.misconception_key}`, event])).values()];
    if (prior.length === 1) {
      const event = prior[0];
      const correction = String(pick(cart.concepts?.[event.concept_id]?.misconceptions?.[event.misconception_key], locale).value || '').trim();
      if (correction) return {
        conceptId: event.concept_id,
        topic: `concepts.${event.concept_id}.misconceptions.${event.misconception_key}`,
        explanations: [locale === 'fr' ? `Oui — cette id\u00e9e pr\u00e9c\u00e9dente \u00e9tait l'erreur. ${correction}`
          : `Yes — that earlier idea was the error. ${correction}`],
      };
    }
  }
  if (learnerRequestsRouteComparison(message, locale)) {
    const authoredRoute = authoredSolutionRouteSupport(cart, message, locale);
    const explanation = String(authoredRoute?.teaching_explanation || '').trim();
    if (authoredRoute && explanation) {
      return {
        conceptId: null,
        topic: `solution_route.${authoredRoute.route_id}`,
        explanations: [explanation],
      };
    }
  }
  if (learnerAsksExpansionCheck(message)) {
    const route = solutionRouteTeachingContext(cart, session, message, locale);
    const explanation = String(route?.teaching_explanation || '').trim();
    if (route && explanation) {
      return {
        conceptId: null,
        topic: route ? `solution_route.${route.route_id}` : 'strategy_overview',
        explanations: [explanation],
      };
    }
  }
  const lower = String(message || '').toLocaleLowerCase();
  const clarificationAnchors = cart.conversation_anchors?.clarification_responses || {};
  const squareAnchor = clarificationAnchors.square_binomial;
  const asksSquareMiddleTerm = /[?？]/u.test(lower)
    && /\b(?:why|where)\b[^?\n]{0,120}\b(?:middle\s+term|-?8x|-?12x|cross[- ]products?)\b|\b(?:middle\s+term|-?8x|-?12x|cross[- ]products?)\b[^?\n]{0,120}\b(?:come\s+from|there|appear|missing)\b/iu.test(lower);
  if (asksSquareMiddleTerm && squareAnchor) {
    const explanation = String(pick(squareAnchor, locale).value || '').trim();
    if (explanation) return { conceptId: null, topic: 'square_binomial', explanations: [explanation] };
  }
  const signAnchor = clarificationAnchors.sign_errors;
  const asksSignCheck = /[?？]/u.test(lower)
    && /\b(?:signs?|negative\s+(?:times|multiplied\s+by)\s+negative|did\s+i\s+(?:handle|get|do).*sign|double-check.*(?:negative|sign)|signe|n[ée]gatif)\b/iu.test(lower);
  if (asksSignCheck && signAnchor) {
    const explanation = String(pick(signAnchor, locale).value || '').trim();
    if (explanation) return { conceptId: null, topic: 'sign_errors', explanations: [explanation] };
  }
  for (const id of cart.concept_order || Object.keys(cart.concepts || {})) {
    const context = authoredClarificationTeachingContext(cart, session, locale, id, {
      latestMessage: message,
      studentMove,
      openConcern: true,
    });
    const explanations = (context?.explanations || []).map(text => String(text || '').trim()).filter(Boolean);
    if (explanations.length) return { conceptId: context.conceptId || id, topic: context.topic || id, explanations };
  }
  return null;
}

/**
 * @param {{ message: string, locale?: string, contradictsFinal?: boolean }} input
 * @returns {'confirm' | 'open_concern' | 'plain'}
 */
export function classifyCompletionTurn({ message, locale = DEFAULT_LOCALE, contradictsFinal = false } = {}) {
  const raw = String(message || '').trim();
  const move = classifyStudentMove(raw, locale);
  const intent = classifyLearnerIntent(raw, locale, move);
  if (contradictsFinal || LINGERING_CONCERN.test(raw)) return 'open_concern';
  // A result-confirmation phrase can coexist with a substantive method question.
  // Answer the pedagogical concern before confirming and closing.
  if (learnerAsksMethodComparison(raw) || learnerAsksExpansionCheck(raw)) return 'open_concern';
  // A confirmation in one sentence must not silence a later substantive question.
  // Classify each question before the whole-message confirmation shortcut.
  if (intent.unresolved_concern) return 'open_concern';
  if (intent.question_kind === 'confirmation') return 'confirm';
  if (CONFIRM_SEEK.test(raw)) return 'confirm';
  // A question is not automatically a teaching cycle, but it is never a reason to close
  // silently either: the learner still expects an answer to it.
  if (/\?/.test(raw)) return 'open_concern';
  if (move?.class === 'answer_pick') return 'confirm';
  if (studentMoveNeedsSupport(move)) return 'open_concern';
  return 'plain';
}

/** Keep ordinary completion deterministic; delegate only a real unanswered concern. */
export function shouldTutorHandleOpenConcern({
  kind = 'plain',
  tutorAvailable = false,
} = {}) {
  // Student questions are a turn-level intent, not a completion-only feature.
  // The tutor may explain; evidence and graph transitions remain code-owned.
  return kind === 'open_concern' && tutorAvailable === true;
}

/**
 * Keep completion-only close generation lazy. Building a local reply can emit
 * scaffold evidence, so it must not run for an in-progress open concern whose
 * learner-facing response will be generated separately.
 */
export function buildOpenConcernRouteState({
  route = null,
  verifiedClose = false,
  buildPlainClose = null,
  priorSupport = null,
} = {}) {
  if (!verifiedClose) return { route: null, plainClose: '', active: true, priorSupport };
  const plainClose = typeof buildPlainClose === 'function' ? buildPlainClose() : '';
  return { route, plainClose: String(plainClose || '') };
}

/** A non-repeating, honest recovery when an open concern has exhausted its reply. */
export function buildOpenConcernRepeatHandoff(locale = DEFAULT_LOCALE) {
  return locale === 'fr'
    ? 'Ta question reste ouverte et je l’ai notée pour ton tuteur. Ton travail est enregistré; tu peux continuer à partir d’ici ou revenir sur ce point avec lui.'
    : 'Your question is still open, and I’ve recorded it for your tutor. Your work is saved; you can continue from here or return to this point with your tutor.';
}

/**
 * Close for a completion turn.
 *  - 'plain' keeps the caller's existing canned sentence.
 *  - 'confirm' confirms the learner's own result and finishes.
 *  - 'open_concern' answers the actual concern from the cartridge's existing authored
 *    support when that support exists. When it does not, the specific unresolved issue is
 *    named, the limitation is stated without inventing an answer or dismissing the
 *    question, and the unresolved support is recorded so Tutor reporting carries it.
 */
export function buildCompletionClose({
  kind,
  cart = null,
  session = null,
  message = '',
  locale = DEFAULT_LOCALE,
  plainClose = '',
  studentMove = null,
  questionTurnDisposition = null,
  turnRequestId = null,
} = {}) {
  if (kind === 'plain') return plainClose;
  const ownsDisposition = ownsRuntimeConcernDisposition(session, questionTurnDisposition);
  const dispositionScope = ownsDisposition ? runtimeConcernDispositionScope(session, questionTurnDisposition,
    { turn: nextSessionTurn(session), requestId: turnRequestId, message }) : null;
  if (ownsDisposition && dispositionScope === null) return plainClose;
  if (ownsDisposition && ['reported_noncurrent', 'no_current_inquiry'].includes(dispositionScope)) return plainClose;
  if (kind === 'confirm') {
    const authored = findAuthoredConcern(cart, session, locale, message, studentMove || classifyStudentMove(message, locale));
    return authored
      ? [authored.explanations.join('\n\n'), pick(CLOSE_COPY.confirm, locale).value].filter(Boolean).join('\n\n')
      : pick(CLOSE_COPY.confirm, locale).value;
  }

  const authored = findAuthoredConcern(cart, session, locale, message, studentMove || classifyStudentMove(message, locale));
  const recorded = {
    type: 'teaching_support',
    concept_id: authored?.conceptId || null,
    source_id: authored
      ? `completion.concern.${authored.topic}`
      : 'completion.open_concern.unresolved',
    turn: session ? nextSessionTurn(session) : null,
  };
  if (session) appendInsightEvent(session, recorded);
  // If no supported explanation can be delivered, the question is still open.
  // This must block a pre-existing solution receipt from closing the Student UI.
  if (session && !authored) markLegacyLearnerQuestionPending(session, true, questionTurnDisposition,
    { turn: nextSessionTurn(session), requestId: turnRequestId, message });

  // An open concern is not a completion turn. Do not append the ordinary close:
  // it can repeat a numeric result after a question, imply that the question is
  // settled, or contradict an otherwise-safe authored explanation. The verified
  // solution remains in the session receipt; the learner needs the concern answered.
  if (authored) return authored.explanations.join('\n\n');
  return pick(CLOSE_COPY.openConcern, locale).value(concernExcerpt(message));
}

export { LINGERING_CONCERN, CONFIRM_SEEK, CLOSE_COPY };
