import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildInitialSession, buildSessionAtBlockedConcept } from '../lib/session-fixture.js';
import { getNextBlockedConcept } from '../lib/session-progress.js';
import { applyOrchestratorAdvancement } from '../lib/concept-evaluator.js';
import { classifyStudentMove } from '../lib/student-move-classifier.js';
import { answerTaskReceipt, bindTutorQuestion, sourceSubtaskAttempt } from '../lib/recovery-action.js';

const cart = JSON.parse(readFileSync('data/cartridges/sec4/s4q06_sine_law.json', 'utf8'));
const lesson = JSON.parse(readFileSync(
  'data/benchmarks/lessons/s4q06_misconception_2026-09-12T19-32-50-066Z.json',
  'utf8',
));

let checks = 0;
function check(name, run) {
  run();
  checks += 1;
  console.log(`  ok  ${name}`);
}

function applyMessage(testCart, session, message, locale = 'en') {
  const [activeStepId] = getNextBlockedConcept(testCart, session);
  return applyOrchestratorAdvancement({
    cart: testCart,
    session,
    message,
    locale,
    studentMove: classifyStudentMove(message, locale),
    flags: session.orchestratorFlags || {},
    activeStepId,
  });
}

function commitRecordedTurn(testCart, session, turn, { advance = true } = {}) {
  const [activeStepId] = getNextBlockedConcept(testCart, session);
  const attempt = sourceSubtaskAttempt(testCart, session, activeStepId, turn.submitted_message, 'en');
  const receipt = answerTaskReceipt(attempt, activeStepId, turn.submitted_message, session.history, 'en');
  const result = advance ? applyMessage(testCart, session, turn.submitted_message) : { graphDelta: [] };
  session.history.push({
    role: 'user',
    content: turn.submitted_message,
    ...(receipt ? { answerTask: receipt } : {}),
  });
  const coachedStepId = turn.chat_attempts.at(-1).json.coherence.coached_step_id;
  const task = bindTutorQuestion(testCart, session, coachedStepId, turn.tutor_response, 'en');
  session.history.push({
    role: 'assistant',
    content: turn.tutor_response,
    ...(task ? { teachingTask: { conceptId: coachedStepId, ...task } } : {}),
  });
  return result;
}

function sessionThroughTurn(count) {
  const session = buildInitialSession(cart);
  session.history.push({ role: 'assistant', content: lesson.start.attempt.json.response });
  for (let index = 0; index < count; index += 1) commitRecordedTurn(cart, session, lesson.turns[index]);
  return session;
}

console.log('1. EXACT SAVED HISTORY');

check('mixed turn 2 keeps its adopted BCA/B claim negative without erasing unrelated work', () => {
  const session = sessionThroughTurn(1);
  const result = commitRecordedTurn(cart, session, lesson.turns[1]);
  assert.equal(session.conceptStates.substitutes_values, 'LIT');
  assert.equal(session.conceptStates.solves_for_sin_a, 'LIT');
  assert.equal(session.conceptStates.applies_inverse_sine, 'BLOCKED');
  assert.ok(!result.graphDelta.some(delta => delta.concept_id === 'applies_inverse_sine'),
    JSON.stringify(result.graphDelta));
});

check('corrected turn 3 lights inverse sine and its answer choice without redoing arithmetic', () => {
  const session = sessionThroughTurn(2);
  const result = commitRecordedTurn(cart, session, lesson.turns[2]);
  assert.equal(session.conceptStates.applies_inverse_sine, 'LIT');
  assert.equal(session.conceptStates.identifies_answer, 'LIT');
  assert.ok(result.graphDelta.some(delta => delta.concept_id === 'applies_inverse_sine' && delta.to === 'LIT'));
});

check('corrected turn 4 also lights inverse sine with its exact prior dialogue', () => {
  const session = sessionThroughTurn(2);
  commitRecordedTurn(cart, session, lesson.turns[2], { advance: false });
  const result = commitRecordedTurn(cart, session, lesson.turns[3]);
  assert.equal(session.conceptStates.applies_inverse_sine, 'LIT');
  assert.ok(result.graphDelta.some(delta => delta.concept_id === 'applies_inverse_sine' && delta.to === 'LIT'));
});

console.log('\n2. DECLARED QUANTITY OWNERSHIP');

for (const message of ['∠A ≈ 49°.', 'm∠BAC is about 49 degrees.']) {
  check(`named alternative remains evidence: ${message}`, () => {
    const session = buildSessionAtBlockedConcept(cart, 'applies_inverse_sine');
    session.history = [{ role: 'assistant', content: 'Which angle did you calculate?' }];
    applyMessage(cart, session, message);
    assert.equal(session.conceptStates.applies_inverse_sine, 'LIT');
  });
}

check('a bare correct number remains valid when the tutor explicitly asks for A', () => {
  const session = buildSessionAtBlockedConcept(cart, 'applies_inverse_sine');
  session.history = [];
  const question = 'What is A?';
  const task = bindTutorQuestion(cart, session, 'applies_inverse_sine', question, 'en');
  assert.equal(task?.scope, 'active_result');
  session.history.push({ role: 'assistant', content: question, teachingTask: {
    conceptId: 'applies_inverse_sine', ...task,
  } });
  applyMessage(cart, session, '49');
  assert.equal(session.conceptStates.applies_inverse_sine, 'LIT');
});

for (const [locale, message] of [
  ['en', 'My earlier claim BCA ≈ 49° was wrong; BAC ≈ 49°.'],
  ['fr', 'Mon ancien résultat BCA ≈ 49° était faux; BAC ≈ 49°.'],
]) {
  check(`${locale} correction rejects the old claim but retains the corrected owner`, () => {
    const session = buildSessionAtBlockedConcept(cart, 'applies_inverse_sine');
    applyMessage(cart, session, message, locale);
    assert.equal(session.conceptStates.applies_inverse_sine, 'LIT');
  });
}

check('a corrected occurrence cannot hide a later adopted wrong occurrence', () => {
  const session = buildSessionAtBlockedConcept(cart, 'applies_inverse_sine');
  applyMessage(cart, session,
    'BCA ≈ 49° is wrong; however BCA≈49° is my final result. BAC ≈ 49°.');
  assert.equal(session.conceptStates.applies_inverse_sine, 'BLOCKED');
});

console.log('\n3. ARBITRARY-ID TRANSFER');

check('declared ownership survives a renamed concept identifier', () => {
  const renamed = structuredClone(cart);
  const oldId = 'applies_inverse_sine';
  const newId = 'checks_target_measure';
  renamed.concepts[newId] = renamed.concepts[oldId];
  delete renamed.concepts[oldId];
  renamed.concept_order = renamed.concept_order.map(id => id === oldId ? newId : id);
  for (const node of Object.values(renamed.concepts)) {
    node.depends_on = (node.depends_on || []).map(id => id === oldId ? newId : id);
  }
  const session = buildSessionAtBlockedConcept(renamed, newId);
  session.history = [{ role: 'assistant', content: 'Which angle did you calculate?' }];
  applyMessage(renamed, session, '∠BAC ≈ 49°.');
  assert.equal(session.conceptStates[newId], 'LIT');
});

console.log(`\nCORRECTED WORK PROGRESSION: GREEN (${checks} checks)`);
