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
const q17Cart = JSON.parse(readFileSync('data/cartridges/sec4/s4q17_trapezoid_area.json', 'utf8'));
const q17Lesson = JSON.parse(readFileSync(
  'data/benchmarks/lessons/s4q17_normal_2026-09-12T20-57-59-413Z.json',
  'utf8',
));

let checks = 0;
function check(name, run) {
  run();
  checks += 1;
  console.log(`  ok  ${name}`);
}

function knownFailure(name, observed) {
  console.log(`  KNOWN FAILURE  ${name}: ${observed ? 'OBSERVED' : 'not reproduced'}`);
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

function sessionThroughRecordedTurn(testCart, recordedLesson, count) {
  const session = buildInitialSession(testCart);
  session.history.push({ role: 'assistant', content: recordedLesson.start.attempt.json.response });
  for (let index = 0; index < count; index += 1) {
    commitRecordedTurn(testCart, session, recordedLesson.turns[index]);
  }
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

console.log('\n4. Q17 EXACT-HISTORY QUANTITY OWNERSHIP');

check('recorded pre-fix cartridge boundary drops the valid D result from turn 2', () => {
  const baseline = structuredClone(q17Cart);
  delete baseline.concepts.finds_angle_d.numeric_validation;
  const session = sessionThroughRecordedTurn(baseline, q17Lesson, 2);
  assert.equal(session.conceptStates.computes_sin_d, 'LIT');
  assert.equal(session.conceptStates.finds_angle_d, 'BLOCKED');
});

check('declared D ownership retains recorded turn 2 through its exact history', () => {
  const session = sessionThroughRecordedTurn(q17Cart, q17Lesson, 2);
  assert.equal(session.conceptStates.computes_sin_d, 'LIT');
  assert.equal(session.conceptStates.finds_angle_d, 'LIT');
});

check('recorded turn 3 can advance its valid downstream work after D is retained', () => {
  const session = sessionThroughRecordedTurn(q17Cart, q17Lesson, 2);
  const result = commitRecordedTurn(q17Cart, session, q17Lesson.turns[2]);
  assert.equal(session.conceptStates.finds_angle_d, 'LIT');
  assert.equal(session.conceptStates.finds_bd, 'LIT');
  assert.equal(session.conceptStates.finds_height, 'LIT');
  assert.equal(session.conceptStates.computes_area, 'LIT');
  assert.ok(result.graphDelta.some(delta => delta.concept_id === 'computes_area' && delta.to === 'LIT'));
});

check('a correct D result cannot hide a later adopted wrong D result', () => {
  const session = buildSessionAtBlockedConcept(q17Cart, 'finds_angle_d');
  applyMessage(q17Cart, session, 'D ≈ 28.5°, but my final value is D = 33.6°.');
  assert.equal(session.conceptStates.finds_angle_d, 'BLOCKED');
});

for (const message of [
  'The tutor wrote "D ≈ 28.5°."',
  'The worked solution says "angle D ≈ 28.5°."',
]) {
  check(`quoted or attributed D is not learner evidence: ${message}`, () => {
    const session = buildSessionAtBlockedConcept(q17Cart, 'finds_angle_d');
    applyMessage(q17Cart, session, message);
    assert.equal(session.conceptStates.finds_angle_d, 'BLOCKED');
  });
}

check('copied D from the immediately preceding tutor response is not learner evidence', () => {
  const session = buildSessionAtBlockedConcept(q17Cart, 'finds_angle_d');
  session.history = [{ role: 'assistant', content: 'Using inverse sine gives D ≈ 28.5°.' }];
  applyMessage(q17Cart, session, 'D ≈ 28.5°.');
  assert.equal(session.conceptStates.finds_angle_d, 'BLOCKED');
});

check('a bare correct number remains valid for an explicitly bound angle-D task', () => {
  const session = buildSessionAtBlockedConcept(q17Cart, 'finds_angle_d');
  session.history = [];
  const question = 'What is angle D?';
  const task = bindTutorQuestion(q17Cart, session, 'finds_angle_d', question, 'en');
  assert.equal(task?.scope, 'active_result');
  session.history.push({ role: 'assistant', content: question, teachingTask: {
    conceptId: 'finds_angle_d', ...task,
  } });
  applyMessage(q17Cart, session, '28.5');
  assert.equal(session.conceptStates.finds_angle_d, 'LIT');
});

check('declared D ownership survives a renamed concept identifier', () => {
  const renamed = structuredClone(q17Cart);
  const oldId = 'finds_angle_d';
  const newId = 'determines_target_angle';
  renamed.concepts[newId] = renamed.concepts[oldId];
  delete renamed.concepts[oldId];
  renamed.concept_order = renamed.concept_order.map(id => id === oldId ? newId : id);
  for (const node of Object.values(renamed.concepts)) {
    node.depends_on = (node.depends_on || []).map(id => id === oldId ? newId : id);
  }
  const session = buildSessionAtBlockedConcept(renamed, newId);
  applyMessage(renamed, session, 'angle D ≈ 28.5°.');
  assert.equal(session.conceptStates[newId], 'LIT');
});

const unquotedAttributionSession = buildSessionAtBlockedConcept(q17Cart, 'finds_angle_d');
applyMessage(
  q17Cart,
  unquotedAttributionSession,
  'The worked solution says D ≈ 28.5°; I have not calculated it myself.',
);
knownFailure(
  'unquoted attribution is still accepted outside this cartridge-only repair',
  unquotedAttributionSession.conceptStates.finds_angle_d === 'LIT',
);

console.log(`\nCORRECTED WORK PROGRESSION: GREEN (${checks} checks)`);
