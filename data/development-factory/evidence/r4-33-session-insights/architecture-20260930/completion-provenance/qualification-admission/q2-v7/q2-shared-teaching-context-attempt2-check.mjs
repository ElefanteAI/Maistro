import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { recoverPendingConcernFocus } from '../../../../../../../../lib/session-orchestrator.js';
import { buildTurnPedagogyContext } from '../../../../../../../../lib/pedagogy-contract.js';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const snap = JSON.parse(await readFile(new URL('./q2-persistence-private-before.json', import.meta.url), 'utf8'));
const cart = JSON.parse(await readFile(new URL('../../../../../../../../data/cartridges/sec3/s3q02_polynomial_expansion.json', import.meta.url), 'utf8'));
const session = { ...snap.resume_state, openConcernPending: snap.open_concern_pending,
  analytics: { turns: snap.analytics.turns.student, events: snap.events },
  conceptStates: snap.concept_states,
  litCount: Object.values(snap.concept_states).filter(status => status === 'LIT').length,
  totalConcepts: Object.keys(snap.concept_states).length };
const focus = recoverPendingConcernFocus(session, 'I will try the next line.', 'plain');
assert.equal(focus.turn, 1);
assert.equal(focus.source_id, 'completion.open_concern.tutor');
assert.match(focus.message, /Isn’t my way valid too/);
const current = { value: 'expands_first_square' };
const getNextBlockedConcept = () => [current.value];
const context = buildTurnPedagogyContext(cart, session, 'I will try the next line.', 'en', {
  litAtTurnStart: 0, getNextBlockedConcept, graphDelta: [], openConcernFocus: focus,
});
assert.equal(context.openConcernFocus, focus);
assert.equal(context.activeStepId, 'expands_first_square');
session.litCount = 1;
current.value = 'expands_second_square';
const refreshed = buildTurnPedagogyContext(cart, session, 'I will try the next line.', 'en', {
  litAtTurnStart: 0, getNextBlockedConcept, graphDelta: [{ concept_id: 'expands_first_square', to: 'LIT' }], openConcernFocus: focus,
});
Object.assign(context, refreshed);
assert.equal(context.openConcernFocus, focus);
assert.equal(context.graphAdvanced, true);
assert.equal(context.activeStepId, 'expands_second_square');
assert.deepEqual(context.advancedStepIds, ['expands_first_square']);
const resolved = structuredClone(session);
resolved.analytics.events.push({ turn: 2, type: 'concern_resolution', source_id: 'learner.confirmed_concern_resolution' });
assert.equal(recoverPendingConcernFocus(resolved, 'That answers my question.', 'plain'), null);
const newer = structuredClone(session);
newer.analytics.events.push({ turn: 2, type: 'teaching_support', source_id: 'completion.open_concern.tutor' });
newer.history = [...newer.history, { role: 'user', content: 'Why does the second square work?' }];
newer.analytics.turns = 2;
const newFocus = recoverPendingConcernFocus(newer, 'I see.', 'plain');
assert.equal(newFocus.turn, 2);
assert.equal(newFocus.message, 'Why does the second square work?');
console.log(JSON.stringify({ retained_turn: focus.turn, retained_source: focus.source_id,
  advancement_refreshed: context.graphAdvanced, active_step_after: context.activeStepId,
  explicit_resolution_cleared: true, new_question_turn: newFocus.turn }));
