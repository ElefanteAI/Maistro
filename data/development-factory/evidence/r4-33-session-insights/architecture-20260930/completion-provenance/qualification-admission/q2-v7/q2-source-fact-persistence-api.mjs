import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import {
  appendInsightEvent, buildSessionInsightSnapshot, buildTutorDebrief,
  commitQuestionThreadTurn, createSessionAnalytics, recordLearnerQuestionOrigin,
  restoreQuestionThreads,
} from '../../../../../../../../lib/session-analytics.js';

const evidenceDir = new URL('.', import.meta.url);
const result = {
  requirement_id: 'R4-Q2-SOURCE-FACT-PERSISTENCE',
  source_sha256: {}, mock_calls: 0, real_provider_calls: 0, external_calls: 0, cost_usd: 0,
  controls: [],
};
const values = {
  source_relationship_id: 'second_square',
  source_fact_sha256: 'a'.repeat(64),
  source_display_reference_status: 'rejected_unassessed',
  source_display_reference: 'corrupt display retained for review',
};
const optionValues = {
  sourceRelationshipId: values.source_relationship_id,
  sourceFactSha256: values.source_fact_sha256,
  sourceDisplayReferenceStatus: values.source_display_reference_status,
  sourceDisplayReference: values.source_display_reference,
};
const opts = {
  completionConcernSupport: true, pedagogy_source: 'authored_selection',
  authoredSourceId: 'problem_contract.transformations.second_square', ...optionValues,
};
const message = 'Please check the second square.';
const visibleReply = 'The source fact says the cross-products are negative.';
const digest = text => createHash('sha256').update(text).digest('hex');
const fieldsEqual = record => Object.fromEntries(Object.keys(values)
  .filter(key => Object.hasOwn(record || {}, key)).map(key => [key, record[key]]));
function check(name, fn) { fn(); result.controls.push({ name, pass: true }); }

const base = { litCount: 0, totalConcepts: 1, conceptStates: {}, history: [] };
const session = { ...base, analytics: createSessionAnalytics(), openConcernPending: true };
recordLearnerQuestionOrigin(session, { turn: 3, question: message });
appendInsightEvent(session, { turn: 3, type: 'teaching_support', source_id: 'completion.concern.authored_selection',
  authored_source_id: opts.authoredSourceId, ...values });
commitQuestionThreadTurn(session, { turn: 3, message, turnRequestId: 'req-3', visibleReply, options: opts });
const canonical = session.questionThreads.threads[0].deliveries[0];
const support = session.analytics.events.find(event => event.type === 'teaching_support' && event.turn === 3);

check('accepted_support_copies_exact_fields_to_canonical_and_event', () => {
  assert.deepEqual(fieldsEqual(canonical), values);
  assert.deepEqual(fieldsEqual(support), values);
  assert.equal(canonical.authored_source_id, opts.authoredSourceId);
  assert.equal(canonical.content_sha256, digest(visibleReply));
  assert.equal(canonical.turn, 3);
});

const snapshot = buildSessionInsightSnapshot(session, { sessionId: 'q2-source-fact-persist', cartridgeId: 's3q02', source: 'test' });
const snapshotSupport = snapshot.events.find(event => event.type === 'teaching_support' && event.turn === 3);
check('snapshot_sanitizer_preserves_reference_status_and_value', () => {
  assert.deepEqual(fieldsEqual(snapshotSupport), values);
  assert.equal(snapshotSupport.source_display_reference_status, 'rejected_unassessed');
});

const restored = { ...base, analytics: createSessionAnalytics(), openConcernPending: snapshot.open_concern_pending };
restored.analytics.events = snapshot.events;
assert.equal(restoreQuestionThreads(restored, structuredClone(session.questionThreads), null), true);
const tutor = buildTutorDebrief(restored, { concepts: { expands_second_square: { description: { en: 'Expand the second square' } } } }, 'en');
const tutorSupport = tutor.support.find(event => event.turn === 3 && event.authored_source_id === opts.authoredSourceId);
check('restore_and_tutor_projection_preserve_exact_source_fact', () => {
  assert.deepEqual(fieldsEqual(restored.questionThreads.threads[0].deliveries[0]), values);
  assert.deepEqual(fieldsEqual(tutorSupport), values);
  assert.equal(tutorSupport.source_display_reference_status, 'rejected_unassessed');
});

const legacy = { ...base, analytics: createSessionAnalytics(), openConcernPending: true };
recordLearnerQuestionOrigin(legacy, { turn: 2, question: 'Legacy concern.' });
commitQuestionThreadTurn(legacy, { turn: 2, message: 'Legacy concern.', turnRequestId: 'legacy-req',
  visibleReply: 'Legacy reply.', options: { completionConcernSupport: true, pedagogy_source: 'authored_selection' } });
check('legacy_absent_fields_stay_absent_through_snapshot_restore', () => {
  const delivery = legacy.questionThreads.threads[0].deliveries[0];
  assert.deepEqual(fieldsEqual(delivery), {});
  const legacySnapshot = buildSessionInsightSnapshot(legacy, { sessionId: 'q2-source-fact-legacy', cartridgeId: 's3q02' });
  const legacySupport = legacySnapshot.events.find(event => event.type === 'teaching_support' && event.turn === 2);
  assert.deepEqual(fieldsEqual(legacySupport), {});
  const legacyRestored = { ...base, analytics: createSessionAnalytics(), openConcernPending: true };
  restoreQuestionThreads(legacyRestored, structuredClone(legacy.questionThreads), null);
  assert.deepEqual(fieldsEqual(legacyRestored.questionThreads.threads[0].deliveries[0]), {});
});

const rejected = { ...base, analytics: createSessionAnalytics(), openConcernPending: true };
recordLearnerQuestionOrigin(rejected, { turn: 4, question: 'Rejected concern.' });
commitQuestionThreadTurn(rejected, { turn: 4, message: 'Rejected concern.', turnRequestId: 'req-4',
  visibleReply: 'This must not commit.', options: { ...opts, deliveryFailure: true } });
check('rejected_emission_does_not_commit_fact_fields_or_delivery', () => {
  assert.equal(rejected.questionThreads.threads[0].deliveries.length, 0);
  assert.equal(rejected.analytics.events.some(event => event.turn === 4 && event.type === 'teaching_support'
    && Object.keys(values).some(key => Object.hasOwn(event, key))), false);
});

const sourcePath = new URL('../../../../../../../../lib/session-analytics.js', import.meta.url);
const source = await readFile(sourcePath);
result.source_sha256['lib/session-analytics.js'] = digest(source);
result.source_sha256['lib/tutor-claim-guard.js'] = digest(await readFile(new URL('../../../../../../../../lib/tutor-claim-guard.js', import.meta.url)));
result.source_sha256['lib/session-orchestrator.js'] = digest(await readFile(new URL('../../../../../../../../lib/session-orchestrator.js', import.meta.url)));
result.final_observation = { fields: values, snapshot_support: snapshotSupport, tutor_support: tutorSupport,
  rejected_delivery_count: rejected.questionThreads.threads[0].deliveries.length, legacy_fields: {} };
await writeFile(new URL('q2-source-fact-persistence-api-result.json', evidenceDir), JSON.stringify(result, null, 2) + '\n');
console.log(JSON.stringify(result, null, 2));
