import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import { validateBoundInquiryInterpretation } from '../../../../../../../../lib/interpretation-clarification.js';
import { buildTutorDebrief, commitQuestionThreadTurn, createSessionAnalytics,
  pendingLearnerQuestions, restoreQuestionThreads } from '../../../../../../../../lib/session-analytics.js';
import { isLessonComplete } from '../../../../../../../../lib/solution-completion.js';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '../../../../../../../..');
const cases = [];
const message = 'How do the negative cross-products determine the middle term?';
const requestId = 'q2-bound-positive-1';
const valid = JSON.stringify({ inquiry_scope: 'current_own', learner_quote: 'How do the negative cross-products determine the middle term?', reply: 'Multiply each term by each term. The two cross-products are negative, so the middle term is negative. Which two products do you see?' });
const accepted = validateBoundInquiryInterpretation(valid, { message, turn: 1, turnRequestId: requestId, locale: 'en' });
assert.equal(accepted.allow, true);
assert.equal(accepted.binding.turn, 1);
cases.push({ id: 'valid_current_own_exact_binding', pass: true });

for (const [id, raw, override] of [
  ['quoted_or_reported_scope_is_unassessed', JSON.stringify({ inquiry_scope: 'reported_noncurrent', learner_quote: 'How do the negative cross-products determine the middle term?', reply: 'The example asks about multiplying each term.' }), {}],
  ['uncertain_scope_is_unassessed', JSON.stringify({ inquiry_scope: 'uncertain', learner_quote: 'How do the negative cross-products determine the middle term?', reply: 'I can show one multiplication at a time.' }), {}],
  ['unknown_scope_rejected', JSON.stringify({ inquiry_scope: 'mastery', learner_quote: message, reply: 'Correct.' }), {}],
  ['out_of_message_quote_rejected', JSON.stringify({ inquiry_scope: 'current_own', learner_quote: 'How do the signs work?', reply: 'Check the products.' }), {}],
  ['extra_model_identity_field_rejected', JSON.stringify({ inquiry_scope: 'current_own', learner_quote: message, reply: 'Check the products.', turn: 1 }), {}],
  ['stale_turn_identity_rejected', valid, { turn: 0 }],
  ['missing_request_identity_rejected', valid, { turnRequestId: '' }],
  ['malformed_json_rejected', '{', {}],
]) {
  const result = validateBoundInquiryInterpretation(raw, { message, turn: 1, turnRequestId: requestId, ...override });
  const shouldAccept = id.startsWith('quoted_or_reported') || id.startsWith('uncertain');
  assert.equal(result.allow, shouldAccept, id);
  cases.push({ id, pass: true, allow: result.allow, interpretation_scope: result.inquiryScope || null });
}

function newSession() { return { analytics: createSessionAnalytics(), openConcernPending: false }; }
function commit(session, interpretation, { turn = 1, id = requestId, deliveryFailure = false } = {}) {
  commitQuestionThreadTurn(session, { turn, message, turnRequestId: id, visibleReply: interpretation.reply,
    options: { completionConcernSupport: true, pedagogy_source: 'validated_llm', deliveryFailure,
      inquiryInterpretation: interpretation } });
}
const current = newSession();
commit(current, accepted);
assert.equal(pendingLearnerQuestions(current).length, 1);
assert.equal(current.questionThreads.threads[0].deliveries.length, 1);
assert.equal(current.questionThreads.inquiry_interpretations[0].status, 'unverified_model_interpretation');
const tutor = buildTutorDebrief(current, { concepts: {} }, 'en');
assert.equal(tutor.inquiry_interpretations[0].scope, 'current_own');
assert.equal(tutor.inquiry_interpretations[0].status, 'unverified_model_interpretation');
const restored = newSession();
restoreQuestionThreads(restored, structuredClone(current.questionThreads));
assert.equal(buildTutorDebrief(restored, { concepts: {} }, 'en').inquiry_interpretations[0].quote, accepted.quote);
cases.push({ id: 'accepted_current_own_persists_and_projects_unverified_origin_and_help', pass: true });
for (const [id, mutate] of [
  ['restore_rejects_out_of_origin_quote_and_bad_origin_hash', candidate => {
    candidate.threads[0].origin.interpretation.quote = 'not in the source message';
    candidate.threads[0].origin.interpretation.message_sha256 = '0'.repeat(64);
  }],
  ['restore_rejects_tampered_interpretation_message_hash', candidate => {
    candidate.inquiry_interpretations[0].message = 'a different source message';
  }],
]) {
  const candidate = structuredClone(current.questionThreads); mutate(candidate);
  const session = newSession();
  restoreQuestionThreads(session, candidate);
  assert.equal(session.questionThreads.legacy_source_status, 'uncertified');
  assert.equal(session.questionThreads.legacy_pending_unknown, true);
  assert.equal(pendingLearnerQuestions(session).length, 0);
  cases.push({ id, pass: true, invalid_state_retained_as_uncertified_pending: true });
}

for (const scope of ['reported_noncurrent', 'uncertain']) {
  const session = newSession();
  const id = `q2-${scope}`;
  const interpretation = { ...accepted, inquiryScope: scope, binding: { ...accepted.binding, turnRequestId: id } };
  commit(session, interpretation, { id });
  assert.equal(pendingLearnerQuestions(session).length, 0);
  assert.equal(session.questionThreads.threads.length, 0);
  assert.equal(session.questionThreads.inquiry_interpretations[0].status, 'unassessed');
  assert.equal(session.openConcernPending, scope === 'uncertain');
  assert.equal(isLessonComplete({}, session), false);
  assert.equal(buildTutorDebrief(session, { concepts: {} }, 'en').inquiry_interpretations[0].scope, scope);
  if (scope === 'uncertain') {
    const resumed = newSession();
    restoreQuestionThreads(resumed, structuredClone(session.questionThreads));
    assert.equal(resumed.openConcernPending, true);
    assert.equal(isLessonComplete({}, resumed), false);
  }
  cases.push({ id: `${scope}_remains_unassessed_without_origin_or_false_link`, pass: true });
}

const stale = newSession();
commit(stale, accepted, { turn: 2 });
assert.equal(stale.questionThreads.inquiry_interpretations.length, 0);
assert.equal(stale.questionThreads.threads.length, 0);
cases.push({ id: 'stale_turn_binding_cannot_commit', pass: true });
const failed = newSession();
commit(failed, accepted, { deliveryFailure: true });
assert.equal(failed.questionThreads.inquiry_interpretations.length, 0);
assert.equal(failed.questionThreads.threads.length, 0);
cases.push({ id: 'rejected_delivery_cannot_commit_origin_or_support', pass: true });

const uncertainSession = newSession();
const uncertainId = 'uncertain-origin';
const uncertain = validateBoundInquiryInterpretation(JSON.stringify({ inquiry_scope: 'uncertain', learner_quote: message,
  reply: 'I can help with the current step while keeping that earlier scope unassessed.' }),
{ message, turn: 1, turnRequestId: uncertainId });
commit(uncertainSession, uncertain, { id: uncertainId });
const target = uncertainSession.questionThreads.inquiry_interpretations[0];
const clarificationMessage = 'I meant my own earlier question when I asked about the signs.';
const clarificationId = 'clarify-target-2';
const clarification = validateBoundInquiryInterpretation(JSON.stringify({ inquiry_scope: 'reported_noncurrent',
  learner_quote: 'my own earlier question', reply: 'Thanks for clarifying; that question was yours.', clarifies_target: true }),
{ message: clarificationMessage, turn: 2, turnRequestId: clarificationId, uncertainTarget: target });
assert.equal(clarification.allow, true);
commitQuestionThreadTurn(uncertainSession, { turn: 2, message: clarificationMessage, turnRequestId: clarificationId,
  visibleReply: clarification.reply, options: { completionConcernSupport: true, pedagogy_source: 'validated_llm',
    inquiryInterpretation: clarification } });
assert.equal(uncertainSession.openConcernPending, false);
assert.equal(target.resolved_by.turn, 2);
assert.equal(uncertainSession.questionThreads.threads.length, 0);
const resolvedTutor = buildTutorDebrief(uncertainSession, { concepts: {} }, 'en');
assert.equal(resolvedTutor.inquiry_interpretations[0].clarified_on_turn, 2);
const resumedUncertainty = newSession(); restoreQuestionThreads(resumedUncertainty, structuredClone(uncertainSession.questionThreads));
assert.equal(resumedUncertainty.openConcernPending, false);
cases.push({ id: 'only_accepted_explicit_current_message_clarification_retires_exact_uncertainty', pass: true });

const ambiguousRetirement = newSession();
const ambiguousId = 'uncertain-still-uncertain';
const ambiguousOrigin = validateBoundInquiryInterpretation(JSON.stringify({ inquiry_scope: 'uncertain', learner_quote: message,
  reply: 'I cannot yet tell whether that earlier question was yours.' }), { message, turn: 1, turnRequestId: ambiguousId });
commit(ambiguousRetirement, ambiguousOrigin, { id: ambiguousId });
const unresolvedTarget = ambiguousRetirement.questionThreads.inquiry_interpretations[0];
const unresolvedMessage = 'It may have been my own earlier question.';
const unresolvedId = 'uncertain-follow-up';
const unresolvedInterpretation = validateBoundInquiryInterpretation(JSON.stringify({ inquiry_scope: 'uncertain',
  learner_quote: unresolvedMessage, reply: 'I will keep that attribution uncertain.', clarifies_target: true }),
{ message: unresolvedMessage, turn: 2, turnRequestId: unresolvedId, uncertainTarget: unresolvedTarget });
commitQuestionThreadTurn(ambiguousRetirement, { turn: 2, message: unresolvedMessage, turnRequestId: unresolvedId,
  visibleReply: unresolvedInterpretation.reply, options: { completionConcernSupport: true, pedagogy_source: 'validated_llm',
    inquiryInterpretation: unresolvedInterpretation } });
assert.equal(ambiguousRetirement.openConcernPending, true);
assert.equal(unresolvedTarget.resolved_by, undefined);
const ambiguousRestored = newSession();
restoreQuestionThreads(ambiguousRestored, structuredClone(ambiguousRetirement.questionThreads));
assert.equal(ambiguousRestored.openConcernPending, true);
cases.push({ id: 'uncertain_scope_cannot_retire_an_outstanding_uncertainty_even_if_flagged', pass: true });

const ownClarification = newSession();
const ownStart = validateBoundInquiryInterpretation(JSON.stringify({ inquiry_scope: 'uncertain', learner_quote: message,
  reply: 'I will keep that question unassessed until its source is clearer.' }), { message, turn: 1, turnRequestId: 'own-clarification-start' });
commit(ownClarification, ownStart, { id: 'own-clarification-start' });
const ownFollowup = 'My earlier question about the signs is mine; please help me continue with it.';
const ownReply = validateBoundInquiryInterpretation(JSON.stringify({ inquiry_scope: 'current_own', learner_quote: 'My earlier question about the signs is mine',
  reply: 'The two cross-products determine the sign of the middle term. Which products do you see?' , clarifies_target: true }),
{ message: ownFollowup, turn: 2, turnRequestId: 'own-clarification-followup', uncertainTarget: ownClarification.questionThreads.inquiry_interpretations[0] });
commitQuestionThreadTurn(ownClarification, { turn: 2, message: ownFollowup, turnRequestId: 'own-clarification-followup',
  visibleReply: ownReply.reply, options: { completionConcernSupport: true, pedagogy_source: 'validated_llm', inquiryInterpretation: ownReply } });
assert.equal(ownClarification.questionThreads.inquiry_interpretations[0].resolved_by.scope, 'current_own');
assert.ok(ownClarification.questionThreads.inquiry_interpretations.some(item => item.turn === 2 && item.scope === 'current_own'));
assert.ok(ownClarification.questionThreads.threads.some(thread => thread.origin.turn === 2 && thread.deliveries.some(delivery => delivery.turn === 2)));
assert.equal(ownClarification.openConcernPending, true);
assert.equal(pendingLearnerQuestions(ownClarification).length, 1);
cases.push({ id: 'current_own_attribution_clarification_opens_own_pending_origin_and_help', pass: true });

const unrelatedSession = newSession();
const unrelatedId = 'unrelated-origin';
const unrelatedOrigin = validateBoundInquiryInterpretation(JSON.stringify({ inquiry_scope: 'uncertain', learner_quote: message,
  reply: 'I will keep that scope unassessed.' }), { message, turn: 1, turnRequestId: unrelatedId });
commit(unrelatedSession, unrelatedOrigin, { id: unrelatedId });
const unrelatedMessage = 'That was a reported question from another time.';
const unrelatedInterpretation = validateBoundInquiryInterpretation(JSON.stringify({ inquiry_scope: 'reported_noncurrent',
  learner_quote: unrelatedMessage, reply: 'Understood.' }),
{ message: unrelatedMessage, turn: 2, turnRequestId: 'unrelated-follow-up' , uncertainTarget: unrelatedSession.questionThreads.inquiry_interpretations[0] });
commitQuestionThreadTurn(unrelatedSession, { turn: 2, message: unrelatedMessage, turnRequestId: 'unrelated-follow-up',
  visibleReply: unrelatedInterpretation.reply, options: { completionConcernSupport: true,
    pedagogy_source: 'validated_llm', inquiryInterpretation: unrelatedInterpretation } });
assert.equal(unrelatedSession.openConcernPending, true);
assert.equal(unrelatedSession.questionThreads.inquiry_interpretations[0].resolved_by, undefined);
cases.push({ id: 'unrelated_reported_followup_cannot_clear_prior_uncertainty_by_order', pass: true });

const compacted = newSession();
compacted.questionThreads = { schema: 'maestro.question-threads.v1', threads: [], confirmation_target_thread_id: null,
  legacy_pending_unknown: false, unbound_deliveries: [], inquiry_interpretations: Array.from({ length: 200 }, (_, index) => ({
    turn: index + 1, request_id: `reported-${index + 1}`, scope: 'reported_noncurrent', quote: 'reported text',
    message: 'reported text', message_sha256: createHash('sha256').update('reported text').digest('hex'), status: 'unassessed' })) };
const pendingItem = { turn: 300, request_id: 'still-pending', scope: 'uncertain', quote: message, message,
  message_sha256: createHash('sha256').update(message).digest('hex'), status: 'unassessed' };
compacted.questionThreads.inquiry_interpretations.push(pendingItem);
const nextMessage = 'A reported example asks this question.';
const nextId = 'reported-after-compaction';
const nextInterpretation = validateBoundInquiryInterpretation(JSON.stringify({ inquiry_scope: 'reported_noncurrent',
  learner_quote: nextMessage, reply: 'That quoted example is reported.' }), { message: nextMessage, turn: 301, turnRequestId: nextId,
    uncertainTarget: pendingItem });
commitQuestionThreadTurn(compacted, { turn: 301, message: nextMessage, turnRequestId: nextId, visibleReply: nextInterpretation.reply,
  options: { completionConcernSupport: true, pedagogy_source: 'validated_llm', inquiryInterpretation: nextInterpretation } });
assert.ok(compacted.questionThreads.inquiry_interpretations.some(item => item.request_id === 'still-pending'));
assert.equal(compacted.openConcernPending, true);
cases.push({ id: 'compaction_bounds_nonpending_history_but_preserves_open_uncertainty', pass: true });

const files = ['lib/session-orchestrator.js','lib/interpretation-clarification.js','lib/tutor-prompt.js','lib/session-analytics.js','lib/turn-bundle.js'];
const source = {};
for (const file of files) source[file] = createHash('sha256').update(await readFile(resolve(root, file))).digest('hex');
const result = { schema: 'maestro.q2-bound-inquiry-first-reply-controls.v1', task_id: 'R4-Q2-BOUND-INQUIRY-FIRST-REPLY',
  scope: 'Validator and production lifecycle/persistence/Tutor-debrief APIs; no actual model semantic claim.',
  source_sha256: source, cases, passed: cases.length, failed: 0, model_calls: 0, external_calls: 0, cost_usd: 0 };
const output = resolve(here, 'q2-bound-inquiry-first-reply-controls-result.json');
await writeFile(output, JSON.stringify(result, null, 2) + '\n');
console.log(JSON.stringify({ output, passed: result.passed, failed: result.failed, source_sha256: source }, null, 2));
