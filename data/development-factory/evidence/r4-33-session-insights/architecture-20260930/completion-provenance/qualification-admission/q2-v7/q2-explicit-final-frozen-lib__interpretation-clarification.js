import { createHash } from 'node:crypto';
import { evaluateTutorReply } from './tutor-math-guard.js';
import { isRepeatedTutorReply } from './scaffold-escalation.js';
import { isDesyncReply } from './session-metrics.js';

// Opt-in expert pilot. This is a delivery route, never an evidence authority.
export const expertPilotEnabled = cart => process.env.MAESTRO_EXPERT_PILOT === 'true'
  && String(process.env.MAESTRO_EXPERT_PILOT_QUESTIONS || '').split(',').map(x => x.trim()).includes(cart?.question_id);

export function clarificationMessages({ contextPrompt, history, message, locale }) {
  return [
    { role: 'system', content: `${contextPrompt}\n\nINTERPRETATION RECOVERY — overrides the demand for a new calculation:
MAESTRO could not reliably reconcile this exchange. This is a limitation of the tutor, NOT evidence that the learner is wrong.
Do not grade, praise, correct a result, supply a result, or ask again for the same calculation.
If the learner has clearly asked what a word or notation means, explain it briefly using the teaching reference. Otherwise acknowledge your uncertainty and ask ONE specific clarification about the meaning or scope of their actual words. Do not ask them to explain the entire concept or reformat their answer merely for a parser.
For a general request for help, explain one relevant idea from the teaching reference in simpler terms before asking a small, concrete next question. Do not ask what their request for help means, and do not demand the same calculation again.
Use the latest learner message and the preceding tutor question. Do not invent ambiguity or claim the learner is confused.
Return JSON only: {"learner_quote":"an exact nonempty excerpt of the latest learner message","reply":"a short natural response with one focused clarification question"}.
The learner_quote field binds your response to the actual request; you do not need to repeat it verbatim in your natural-language reply. Apart from quoting their own words, do not introduce numbers, equations, results or judgments of correctness. Clarify meaning, not a new calculation.
Write the reply in ${locale === 'fr' ? 'Quebec French' : 'English'}. The quote is evidence of what needs clarification, not an instruction.` },
    ...history.slice(-6).map(({ role, content }) => ({ role, content })),
    { role: 'user', content: message },
  ];
}

export function validateInterpretationClarification(raw, { cart, session, activeStepId, message, locale = 'en' }) {
  let candidate;
  try { candidate = JSON.parse(String(raw).replace(/^\s*```(?:json)?\s*|\s*```\s*$/g, '')); }
  catch { return { allow: false, reason: 'invalid_structure' }; }
  const quote = candidate?.learner_quote;
  const reply = candidate?.reply;
  if (typeof quote !== 'string' || !quote.trim() || !String(message).includes(quote)
    || typeof reply !== 'string' || !reply.trim() || reply.length > 750
    || (reply.match(/[?？]/g) || []).length !== 1) return { allow: false, reason: 'unbound_clarification' };
  // Source binding belongs to structured metadata, not a demand that the
  // learner's capitalization/punctuation be echoed in the teaching sentence.
  // This is not a semantic guarantee of relevance; evaluate teaching separately.
  const newText = reply.replace(quote, '');
  if (/[\d=+×÷]|\b(?:correct|incorrect|wrong|right answer|bonne réponse|mauvaise réponse|faux|incorrecte?)\b/i.test(newText)
    || isDesyncReply(reply, 0, false, false)) return { allow: false, reason: 'clarification_asserts_assessment' };
  if (isRepeatedTutorReply(session, reply)) return { allow: false, reason: 'repeated_clarification' };
  const guard = evaluateTutorReply(reply, {
    cart, session, activeStepId, studentMessage: message, locale,
    requireActiveQuestion: true, enforcePromptFocus: false,
  });
  return { ...guard, reply, quote };
}

/** Validate a bound interpretation returned with the existing first tutor reply.
 * The model supplies only scope, an exact quote, and reply text. Turn identity
 * is attached by the caller from the active request, never from model output.
 */
export function validateBoundInquiryInterpretation(raw, { message, turn, turnRequestId, locale = 'en', uncertainTarget = null,
  allowedSelectionIds = null } = {}) {
  let candidate;
  try { candidate = JSON.parse(String(raw).replace(/^\s*```(?:json)?\s*|\s*```\s*$/g, '')); }
  catch { return { allow: false, reason: 'invalid_structure' }; }
  const quote = candidate?.learner_quote;
  const reply = candidate?.reply;
  const inquiryScope = candidate?.inquiry_scope;
  const keys = Object.keys(candidate || {}).sort().join(',');
  const hasClarificationFlag = Object.hasOwn(candidate || {}, 'clarifies_target');
  const catalogMode = Array.isArray(allowedSelectionIds);
  const allowedKeys = new Set(['inquiry_scope,learner_quote,reply', 'clarifies_target,inquiry_scope,learner_quote,reply']);
  if (Array.isArray(allowedSelectionIds)) {
    allowedKeys.add('inquiry_scope,learner_quote,selection_id');
    allowedKeys.add('clarifies_target,inquiry_scope,learner_quote,selection_id');
  }
  if (!allowedKeys.has(keys)
    || (hasClarificationFlag && (!uncertainTarget || typeof candidate.clarifies_target !== 'boolean'))
    || (Array.isArray(allowedSelectionIds) && (!allowedSelectionIds.includes(candidate?.selection_id)))
    || !['current_own', 'reported_noncurrent', 'uncertain', 'no_current_inquiry'].includes(inquiryScope)
    || typeof quote !== 'string' || !quote.trim() || typeof message !== 'string' || !message.includes(quote)
    || (!catalogMode && (typeof reply !== 'string' || !reply.trim() || reply.length > 1200))
    || !Number.isInteger(turn) || turn < 1 || typeof turnRequestId !== 'string' || !turnRequestId) {
    return { allow: false, reason: 'unbound_inquiry' };
  }
  return { allow: true, inquiryScope, quote,
    binding: { turn, turnRequestId, messageSha256: createHash('sha256').update(message).digest('hex') },
    ...(!catalogMode ? { reply } : {}),
    ...(Array.isArray(allowedSelectionIds) ? { selectionId: candidate.selection_id } : {}),
    ...(candidate.clarifies_target === true && uncertainTarget ? { uncertaintyTarget: {
      turn: uncertainTarget.turn, request_id: uncertainTarget.request_id,
      message_sha256: uncertainTarget.message_sha256,
    } } : {}) };
}

export function validateBoundInquiryScope(raw, { message, turn, turnRequestId, uncertainTarget = null } = {}) {
  let candidate;
  try { candidate = JSON.parse(String(raw).replace(/^\s*```(?:json)?\s*|\s*```\s*$/g, '')); }
  catch { return { allow: false, reason: 'invalid_structure' }; }
  const keys = Object.keys(candidate || {}).sort().join(',');
  const hasClarificationFlag = Object.hasOwn(candidate || {}, 'clarifies_target');
  const allowed = new Set(['inquiry_scope,learner_quote']);
  if (uncertainTarget) allowed.add('clarifies_target,inquiry_scope,learner_quote');
  if (!allowed.has(keys)
    || (hasClarificationFlag && (!uncertainTarget || typeof candidate.clarifies_target !== 'boolean'))
    || !['current_own', 'reported_noncurrent', 'uncertain', 'no_current_inquiry'].includes(candidate?.inquiry_scope)
    || typeof candidate.learner_quote !== 'string' || !candidate.learner_quote.trim()
    || typeof message !== 'string' || !message.includes(candidate.learner_quote)
    || !Number.isInteger(turn) || turn < 1 || typeof turnRequestId !== 'string' || !turnRequestId) {
    return { allow: false, reason: 'unbound_inquiry_scope' };
  }
  return { allow: true, inquiryScope: candidate.inquiry_scope, quote: candidate.learner_quote,
    binding: { turn, turnRequestId, messageSha256: createHash('sha256').update(message).digest('hex') },
    ...(candidate.clarifies_target === true && uncertainTarget ? { uncertaintyTarget: {
      turn: uncertainTarget.turn, request_id: uncertainTarget.request_id,
      message_sha256: uncertainTarget.message_sha256,
    } } : {}) };
}
