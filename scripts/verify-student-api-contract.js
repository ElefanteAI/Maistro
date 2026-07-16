#!/usr/bin/env node
import assert from 'node:assert/strict';

import {
  shapeStudentCartridgeResponse,
  shapeStudentTestInsightsResponse,
  shapeStudentTurnResponse,
} from '../lib/student-api.js';

const turnPayload = {
  response: 'Nice work. What is the next small step?',
  progress_label: '2/5',
  active_step_id: 'internal_step',
  input_affordances: { can_type: true },
  move_class: 'productive',
  pedagogy_source: 'validated_llm',
  kind: 'chat',
  concept_states: { internal_step: 'BLOCKED' },
  lit_count: 2,
  total_concepts: 5,
  all_lit: false,
  session_complete: false,
  mode: 'ollama',
  meta: { provider: 'ollama' },
  coherence: { post_active_step_id: 'internal_step' },
  graph_delta: [{ concept_id: 'internal_step' }],
  guard_failures: ['BAD_MATH'],
  guard_stage: 'final',
  guard_reply_preview: 'Rejected draft preview.',
  guard_reply_previews: ['Rejected draft preview.'],
  analytics: { mastery: { lit: 2 } },
  usage: { provider: 'ollama', model: 'gemma3n:e2b', source: 'maestro_tutor_chat' },
};

const studentTurn = shapeStudentTurnResponse(turnPayload);
for (const key of ['active_step_id', 'move_class', 'pedagogy_source', 'kind', 'concept_states', 'mode', 'meta', 'coherence', 'graph_delta', 'guard_failures', 'guard_stage', 'guard_reply_preview', 'guard_reply_previews', 'analytics', 'usage']) {
  assert.equal(Object.hasOwn(studentTurn, key), false, `student turn leaked ${key}`);
}
assert.equal(studentTurn.response, turnPayload.response);
assert.equal(studentTurn.lit_count, 2);
assert.equal(studentTurn.total_concepts, 5);

const insightsTurn = shapeStudentTestInsightsResponse(turnPayload);
for (const key of ['active_step_id', 'move_class', 'pedagogy_source', 'concept_states', 'analytics', 'coherence']) {
  assert.equal(Object.hasOwn(insightsTurn, key), true, `test insights missing ${key}`);
}
assert.deepEqual(insightsTurn.guard_failures, ['BAD_MATH']);
assert.equal(insightsTurn.guard_stage, 'final');
assert.equal(insightsTurn.guard_reply_preview, 'Rejected draft preview.');
assert.deepEqual(insightsTurn.guard_reply_previews, ['Rejected draft preview.']);

const cartridge = shapeStudentCartridgeResponse({
  question_id: 's3q05',
  question_title: 'Surface Area',
  question_type: 'geometry',
  level: 'sec3',
  problem_text: 'Find the surface area.',
  concept_order: ['internal_step'],
  meta: { locale_fallback: false },
});
assert.equal(Object.hasOwn(cartridge, 'concept_order'), false, 'student cartridge leaked concept_order');

const diagnosticCartridge = shapeStudentCartridgeResponse({
  question_id: 's3q05',
  question_title: 'Surface Area',
  question_type: 'geometry',
  level: 'sec3',
  problem_text: 'Find the surface area.',
  concept_order: ['internal_step'],
  meta: { locale_fallback: false },
}, { includeDiagnostics: true });
assert.deepEqual(diagnosticCartridge.concept_order, ['internal_step']);

console.log('STUDENT API CONTRACT: GREEN');
