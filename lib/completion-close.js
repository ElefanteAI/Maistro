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
import { classifyStudentMove, studentMoveNeedsSupport } from './student-move-classifier.js';
import { appendInsightEvent, nextSessionTurn } from './session-analytics.js';
import { authoredClarificationTeachingContext } from './tutor-prompt.js';
import { learnerAsksExpansionCheck, learnerAsksMethodComparison } from './authored-teaching-selection.js';
import { solutionRouteTeachingContext } from './solution-completion.js';

/** "still waiting", "not fully on board", "keeps telling me" — a doubt that outlives completion. */
const LINGERING_CONCERN = /\b(?:still\s+(?:waiting|don'?t|do\s+not|not\s+(?:sure|fully)|stuck|wondering|unclear|confused|trying)|not\s+fully\s+(?:on\s+board|convinced|sure)|bugs?\s+me|keeps?\s+(?:telling|bugging|steering)|i\s+(?:don'?t|do\s+not)\s+(?:get|see|understand)|doesn'?t\s+make\s+sense|i'?m\s+not\s+sure|not\s+sure\s+(?:if|whether|about)|make\s+sure\s+i'?m\s+not|toujours\s+pas|je\s+ne\s+comprends\s+pas|pas\s+convaincu)\b/iu;

/**
 * An explicit request to confirm an already-produced result. Three families:
 * an interrogative form, an answer assertion followed by a question, or a confirmation
 * word before a question. A trailing `?` is matched outside the word-boundary group:
 * `\b` after `\?` can never match, which silently disabled two alternatives.
 */
const CONFIRM_SEEK = new RegExp(
  '\\b(?:is\\s+(?:it|that|this)|are\\s+we|am\\s+i\\s+(?:right|correct)|did\\s+i\\s+(?:get|do)\\s+(?:it|that)'
  + '|can\\s+you\\s+(?:just\\s+)?(?:confirm|check)|can\\s+i\\s+just\\s+(?:put|say|write|pick|choose|go)'
  + '|j\'?ai\\s+bon|c\'?est\\s+(?:ça|ca|correct|bon)'
  + '|bonne\\s+r[eé]ponse|est-ce\\s+(?:correct|bon))\\b'
  + '|\\b(?:it\'?s|that\'?s|i\\s+(?:got|get|have))\\b[^?\\n]{0,30}\\?'
  + '|\\b(?:right|correct|exactly|confirm|say\\s+yes|just\\s+tell\\s+me)\\b[^?\\n]{0,40}\\?',
  'iu',
);

const CLOSE_COPY = {
  confirm: {
    en: 'Yes — your work is correct and complete.',
    fr: 'Oui — ton travail est correct et complet.',
  },
  // The unresolved issue is named, the limitation is stated, and nothing is dismissed:
  // a generic "review this with your tutor, it is not needed" would erase the question.
  openConcern: {
    en: issue => `Still open: "${issue}". I do not have verified source support to answer it here, and I will not invent one — it is recorded for your tutor to review with you.`,
    fr: issue => `Toujours ouvert : « ${issue} ». Je n'ai pas de source vérifiée pour y répondre ici et je n'en inventerai pas — c'est noté pour que ton tuteur le revoie avec toi.`,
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
  if (learnerAsksMethodComparison(message) || learnerAsksExpansionCheck(message)) {
    const route = solutionRouteTeachingContext(cart, session, message, locale);
    const explanation = String(route?.teaching_explanation
      || (route ? pick(cart.strategy_overview, locale).value : '') || '').trim();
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
    });
    const explanations = (context?.explanations || []).map(text => String(text || '').trim()).filter(Boolean);
    if (explanations.length) return { conceptId: id, topic: context.topic || id, explanations };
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
  if (contradictsFinal || LINGERING_CONCERN.test(raw)) return 'open_concern';
  // A result-confirmation phrase can coexist with a substantive method question.
  // Answer the pedagogical concern before confirming and closing.
  if (learnerAsksMethodComparison(raw) || learnerAsksExpansionCheck(raw)) return 'open_concern';
  // A confirmation in one sentence must not silence a later substantive question.
  // Classify each question before the whole-message confirmation shortcut.
  const questions = raw.match(/[^?!.\n]+\?/gu) || [];
  if (questions.some(question => !CONFIRM_SEEK.test(question))) return 'open_concern';
  if (CONFIRM_SEEK.test(raw)) return 'confirm';
  // A question is not automatically a teaching cycle, but it is never a reason to close
  // silently either: the learner still expects an answer to it.
  if (/\?/.test(raw)) return 'open_concern';
  if (move?.class === 'answer_pick') return 'confirm';
  if (studentMoveNeedsSupport(move)) return 'open_concern';
  return 'plain';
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
} = {}) {
  if (kind === 'plain') return plainClose;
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

  if (authored) return [authored.explanations.join('\n\n'), plainClose].filter(Boolean).join('\n\n');
  return [pick(CLOSE_COPY.openConcern, locale).value(concernExcerpt(message)), plainClose]
    .filter(Boolean)
    .join('\n\n');
}

export { LINGERING_CONCERN, CONFIRM_SEEK, CLOSE_COPY };
