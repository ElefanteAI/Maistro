import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { restoreLearnerQuestionLifecycle, resolveLearnerQuestion } from '../../../../../../../../lib/session-analytics.js';

const evidence = dirname(fileURLToPath(import.meta.url));
const response = 'The accepted response addresses the origin question.';
const sha = createHash('sha256').update(response).digest('hex');
const receiptId = 'learner.open_concern:1:delivery:1';
const make = hash => ({ openConcernPending: true, history: [
  { role: 'user', content: 'I have a question.' }, { role: 'assistant', content: response },
], analytics: { turns: 1, events: [{ turn: 1, type: 'teaching_support',
  source_id: 'completion.open_concern.tutor', origin_turn: 1, receipt_id: receiptId, response_sha256: hash }] } });
const lifecycle = { schema: 'maestro.learner-question-lifecycle.v1', legacyPendingUnknown: false,
  origins: [{ turn: 1, source_id: 'learner.open_concern', origin_id: 'learner.open_concern:1', question: 'I have a question.' }],
  supportReceipts: [{ receipt_id: receiptId, origin_turn: 1, source_id: 'learner.open_concern',
    delivery_turn: 1, support_source_id: 'completion.open_concern.tutor', response_sha256: sha }],
  resolutions: [], awaitingConfirmation: { receipt_id: receiptId, origin_turn: 1, delivery_turn: 1 } };
const valid = make(sha); assert.equal(restoreLearnerQuestionLifecycle(valid, structuredClone(lifecycle)), true);
assert.equal(resolveLearnerQuestion(valid, { turn: 2 }), true); assert.equal(valid.openConcernPending, false);
const tampered = make('0'.repeat(64)); assert.equal(restoreLearnerQuestionLifecycle(tampered, structuredClone(lifecycle)), false);
assert.equal(tampered.openConcernPending, true); assert.equal(tampered.learnerQuestionLifecycle.awaitingConfirmation, null);
const result = { requirement_id: 'R4-Q2-CONCERN-IDENTITY', attempt: 2, direct_restore_resolve: 'PASS',
  emitted_response_hash_mismatch: 'REJECTED_FAIL_CLOSED', families_executed: 2,
  remaining_families: 7, actual_server_orchestrator_matrix: 'NOT_RUN', provider_calls: 0 };
await writeFile(join(evidence, 'q2-concern-bound-lifecycle-attempt2-check-result.json'), JSON.stringify(result, null, 2) + '\n');
console.log(JSON.stringify(result));
