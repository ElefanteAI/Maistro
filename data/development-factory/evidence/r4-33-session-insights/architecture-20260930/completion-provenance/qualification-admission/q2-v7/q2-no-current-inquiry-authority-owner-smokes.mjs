import fs from 'node:fs';
import crypto from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { validateBoundInquiryInterpretation } from '../../../../../../../../lib/interpretation-clarification.js';
import { boundInquiryInterpretationPrompt } from '../../../../../../../../lib/tutor-prompt.js';
import {
  commitQuestionThreadTurn,
  ensureQuestionThreads,
  pendingLearnerQuestions,
  restoreQuestionThreads,
} from '../../../../../../../../lib/session-analytics.js';

const evidenceDir = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(evidenceDir, '../../../../../../../..');
const files = [
  'lib/interpretation-clarification.js', 'lib/tutor-prompt.js', 'lib/session-analytics.js',
  'lib/session-orchestrator.js', 'lib/leakage-redaction.js',
];
const sha = value => crypto.createHash('sha256').update(value).digest('hex');
const sourceHashes = Object.fromEntries(files.map(file => [file,
  crypto.createHash('sha256').update(fs.readFileSync(path.join(root, file))).digest('hex')]));
const checks = [];
const check = (id, fn) => {
  try {
    const detail = fn();
    checks.push({ id, pass: Boolean(detail.pass), ...detail });
  } catch (error) {
    checks.push({ id, pass: false, error: String(error.stack || error) });
  }
};
const bound = (message, scope = 'no_current_inquiry', extras = {}) => validateBoundInquiryInterpretation(
  JSON.stringify({ inquiry_scope: scope, learner_quote: message, reply: 'I have recorded your current work.', ...extras }),
  { message, turn: 4, turnRequestId: 'owner-request-4', locale: 'en', ...extras.uncertainTarget ? { uncertainTarget: extras.uncertainTarget } : {} },
);
const freshSession = () => {
  const session = { history: [], analytics: { events: [] }, openConcernPending: false };
  ensureQuestionThreads(session);
  return session;
};
const commit = (session, message, interpretation, options = {}) => commitQuestionThreadTurn(session, {
  turn: interpretation?.binding?.turn ?? 4,
  message,
  turnRequestId: interpretation?.binding?.turnRequestId ?? 'owner-request-4',
  visibleReply: options.visibleReply || 'A source-grounded reply was emitted.',
  options: { pedagogy_source: 'cartridge', ...options, inquiryInterpretation: interpretation },
});

check('validator accepts exactly bound no-current meaning', () => {
  const message = 'I have written the completed expression.';
  const result = bound(message);
  return { pass: result.allow && result.inquiryScope === 'no_current_inquiry'
    && result.binding.turn === 4 && result.binding.turnRequestId === 'owner-request-4'
    && result.binding.messageSha256 === sha(message), validation: result };
});
check('prompt carries distinct no-current scope without math inference', () => {
  const en = boundInquiryInterpretationPrompt('en');
  const fr = boundInquiryInterpretationPrompt('fr');
  return { pass: en.includes('no_current_inquiry') && fr.includes('no_current_inquiry')
    && en.includes('Do not infer scope from mathematics alone')
    && fr.includes('Ne déduis pas la portée à partir des mathématiques seules.') };
});
for (const [id, payload, options] of [
  ['missing-scope-stays-invalid', { learner_quote: 'Completed.', reply: 'Noted.' }, {}],
  ['invalid-scope-stays-invalid', { inquiry_scope: 'correct_math', learner_quote: 'Completed.', reply: 'Noted.' }, {}],
  ['wrong-quote-stays-invalid', { inquiry_scope: 'no_current_inquiry', learner_quote: 'another turn', reply: 'Noted.' }, {}],
  ['invalid-current-turn-stays-invalid', { inquiry_scope: 'no_current_inquiry', learner_quote: 'Completed.', reply: 'Noted.' }, { turn: 0 }],
]) check(id, () => {
  const message = 'Completed.';
  const result = validateBoundInquiryInterpretation(JSON.stringify(payload), {
    message, turn: options.turn ?? 4, turnRequestId: 'owner-request-4', locale: 'en',
  });
  return { pass: result.allow === false && result.inquiryScope !== 'no_current_inquiry', validation: result };
});

check('accepted-no-current-commit-creates-no-question-or-credit', () => {
  const session = freshSession();
  const message = 'I have written the completed expression.';
  const interpretation = bound(message);
  commit(session, message, interpretation);
  const store = session.questionThreads;
  const item = store.inquiry_interpretations[0];
  return { pass: store.inquiry_interpretations.length === 1 && item.scope === 'no_current_inquiry'
    && item.status === 'unassessed' && store.threads.length === 0
    && store.unbound_deliveries.length === 0 && pendingLearnerQuestions(session).length === 0
    && session.openConcernPending === false,
  recordedScope: item?.scope, status: item?.status, threadCount: store.threads.length,
  deliveryCount: store.unbound_deliveries.length, pending: pendingLearnerQuestions(session).length };
});

check('explicit-current-request-still-records-unverified-origin', () => {
  const session = freshSession();
  const message = 'Can you check the sign in my expansion?';
  const interpretation = bound(message, 'current_own');
  commit(session, message, interpretation);
  const origin = session.questionThreads.threads[0]?.origin;
  return { pass: session.questionThreads.threads.length === 1
    && origin?.question === message && origin.interpretation?.status === 'unverified_model_interpretation'
    && pendingLearnerQuestions(session).length === 1,
  originScope: origin?.interpretation?.scope, pending: pendingLearnerQuestions(session).length };
});

check('no-current-plus-target-clarification-does-not-retire-older-uncertainty', () => {
  const session = freshSession();
  const earlier = 'I am unsure whether the earlier question was mine.';
  const earlierHash = sha(earlier);
  session.questionThreads.inquiry_interpretations.push({ turn: 1, request_id: 'prior-1',
    scope: 'uncertain', quote: earlier, message: earlier, message_sha256: earlierHash, status: 'unassessed' });
  const message = 'I am only noting the completed work now.';
  const target = { turn: 1, request_id: 'prior-1', message: earlier, message_sha256: earlierHash };
  const interpretation = validateBoundInquiryInterpretation(JSON.stringify({ inquiry_scope: 'no_current_inquiry',
    learner_quote: message, reply: 'Noted.', clarifies_target: true }), {
    message, turn: 4, turnRequestId: 'owner-request-4', locale: 'en', uncertainTarget: target,
  });
  commit(session, message, interpretation);
  const retained = session.questionThreads.inquiry_interpretations.find(item => item.turn === 1);
  return { pass: interpretation.allow && retained?.resolved_by == null
    && pendingLearnerQuestions(session).length === 0,
  oldResolution: retained?.resolved_by ?? null, uncertaintyRecordRetained: Boolean(retained),
  note: 'Uncertainty interpretation is separately retained; it is not counted as a question-thread origin by pendingLearnerQuestions.' };
});

check('no-current-does-not-invent-help-but-real-support-metadata-survives', () => {
  const session = freshSession();
  const message = 'I have finished this part.';
  const interpretation = bound(message);
  commit(session, message, interpretation, { pedagogy_source: 'validated_llm', completionConcernSupport: true });
  return { pass: session.questionThreads.threads.length === 0
    && session.questionThreads.unbound_deliveries.length === 1
    && session.questionThreads.unbound_deliveries[0].relation_status === 'unbound_unknown',
  threadCount: session.questionThreads.threads.length,
  recordedEmittedDelivery: session.questionThreads.unbound_deliveries.length === 1,
  note: 'This is explicit existing delivery metadata, not credit inferred from no_current_inquiry.' };
});

check('result-close-no-current-omits-concern-help-credit', () => {
  const session = freshSession();
  const message = 'The supported result is now recorded.';
  const interpretation = { ...bound(message), resultCloseAuthorized: true };
  commit(session, message, interpretation, { pedagogy_source: 'cartridge', completionConcernSupport: true });
  return { pass: session.questionThreads.threads.length === 0
    && session.questionThreads.unbound_deliveries.length === 0
    && session.questionThreads.inquiry_interpretations[0]?.scope === 'no_current_inquiry',
  threadCount: session.questionThreads.threads.length,
  deliveryCount: session.questionThreads.unbound_deliveries.length };
});

check('restore-preserves-no-current-unassessed-without-pending', () => {
  const message = 'I have recorded the completed result.';
  const candidate = { schema: 'maestro.question-threads.v1', threads: [], confirmation_target_thread_id: null,
    legacy_pending_unknown: false, unbound_deliveries: [], inquiry_interpretations: [{
      turn: 4, request_id: 'owner-request-4', scope: 'no_current_inquiry', quote: message,
      message, message_sha256: sha(message), status: 'unassessed',
    }] };
  const session = freshSession();
  const restored = restoreQuestionThreads(session, candidate, null);
  return { pass: restored && session.questionThreads.inquiry_interpretations[0]?.scope === 'no_current_inquiry'
    && session.questionThreads.inquiry_interpretations[0]?.status === 'unassessed'
    && session.openConcernPending === false && pendingLearnerQuestions(session).length === 0,
  restored, scope: session.questionThreads.inquiry_interpretations[0]?.scope,
  pending: pendingLearnerQuestions(session).length };
});

const result = {
  schema_version: 1,
  requirement_id: 'R4',
  task_id: 'R4-Q2-NO-CURRENT-INQUIRY-AUTHORITY',
  sources: sourceHashes,
  results: checks,
  counts: { executed: checks.length, passed: checks.filter(item => item.pass).length,
    failed: checks.filter(item => !item.pass).length },
  resources: { owner_local_mock_calls: 0, real_provider_calls: 0, external_calls: 0, cost_usd: 0 },
  limits: ['API contract and commit/restore smokes only; not model classification or native lesson qualification.',
    'No-source-close/no-pending gate and final guards require production-consumer review separately.'],
};
fs.writeFileSync(path.join(evidenceDir, 'q2-no-current-inquiry-authority-owner-smokes-result.json'),
  `${JSON.stringify(result, null, 2)}\n`);
console.log(JSON.stringify({ counts: result.counts, failures: checks.filter(item => !item.pass) }, null, 2));
