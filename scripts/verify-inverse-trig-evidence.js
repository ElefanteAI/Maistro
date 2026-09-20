import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { conceptHasEvidence } from '../lib/concept-evidence.js';
import { applyOrchestratorAdvancement } from '../lib/concept-evaluator.js';
import { independentEvidenceText } from '../lib/evidence-provenance.js';
import { numericResultAssertionStatus } from '../lib/numeric-result-evidence.js';
import { buildInitialSession } from '../lib/session-fixture.js';

const q06 = JSON.parse(readFileSync('data/cartridges/sec4/s4q06_sine_law.json', 'utf8'));
const q17 = JSON.parse(readFileSync('data/cartridges/sec4/s4q17_trapezoid_area.json', 'utf8'));
const q01 = JSON.parse(readFileSync('data/cartridges/sec3/s3q01_statistics_distribution.json', 'utf8'));
const lesson = JSON.parse(readFileSync(
  'data/benchmarks/bank-recordings/preview-20260920-resume-b1/s4q06_lazy.json',
  'utf8',
));
const finalLesson = JSON.parse(readFileSync(
  'data/benchmarks/bank-recordings/preview-20260920-final-a1/s4q06_lazy.json',
  'utf8',
));

let checks = 0;
function check(name, run) {
  run();
  checks += 1;
  console.log(`  ok  ${name}`);
}

function sessionBeforeSavedTurn(cart, savedLesson, turnIndex) {
  const turn = savedLesson.turns[turnIndex];
  const session = buildInitialSession(cart);
  session.conceptStates = structuredClone(turn.state_before.concept_states);
  session.litCount = turn.state_before.lit_count;
  const messageIndex = savedLesson.messages.findIndex(entry => (
    entry.role === 'learner' && entry.content === turn.submitted_message
  ));
  session.history = savedLesson.messages.slice(0, messageIndex).map(entry => ({
    role: entry.role === 'tutor' ? 'assistant' : 'user',
    content: entry.content,
  }));
  return session;
}

function learnerNumericEvidence(node, message, history = []) {
  const independent = independentEvidenceText(node, message, history, 'en', { learnerCandidate: true });
  return conceptHasEvidence(node, independent, 'en');
}

function sessionAt(cart, activeId) {
  const session = buildInitialSession(cart);
  const activeIndex = cart.concept_order.indexOf(activeId);
  for (const [index, id] of cart.concept_order.entries()) {
    session.conceptStates[id] = index < activeIndex ? 'LIT' : index === activeIndex ? 'BLOCKED' : 'UNLIT';
  }
  session.litCount = activeIndex;
  return session;
}

console.log('1. SAVED T4 REPLAY');

check('saved T4 retains both the sine value and inverse-sine result', () => {
  const turn = lesson.turns[3];
  const session = sessionBeforeSavedTurn(q06, lesson, 3);
  const result = applyOrchestratorAdvancement({
    cart: q06,
    session,
    message: turn.submitted_message,
    locale: 'en',
    studentMove: { class: 'productive' },
    activeStepId: turn.state_before.active_step_id,
  });
  assert.deepEqual(result.graphDelta.map(delta => [delta.concept_id, delta.to]), [
    ['solves_for_sin_a', 'LIT'],
    ['applies_inverse_sine', 'PENDING'],
    ['applies_inverse_sine', 'LIT'],
  ]);
  assert.equal(session.conceptStates.applies_inverse_sine, 'LIT');
  assert.equal(session.conceptStates.identifies_answer, 'BLOCKED',
    'a request to confirm option A is not itself an independently selected answer');
});

check('tentative learner candidate does not become a strict tutor assertion', () => {
  assert.equal(numericResultAssertionStatus(
    lesson.turns[3].submitted_message,
    q06.concepts.applies_inverse_sine,
  ), 'missing');
});

console.log('\n2. SAVED T5 NUMERIC-CANDIDATE REPLAY');

check('saved final T5 retains the learner-owned tentative sin(A) result', () => {
  const turn = finalLesson.turns[4];
  const session = sessionBeforeSavedTurn(q06, finalLesson, 4);
  const result = applyOrchestratorAdvancement({
    cart: q06,
    session,
    message: turn.submitted_message,
    locale: 'en',
    studentMove: { class: 'productive' },
    activeStepId: turn.state_before.active_step_id,
  });
  assert.deepEqual(result.graphDelta.map(delta => [delta.concept_id, delta.to]), [
    ['solves_for_sin_a', 'LIT'],
  ]);
  assert.equal(session.conceptStates.solves_for_sin_a, 'LIT');
  assert.equal(session.conceptStates.applies_inverse_sine, 'BLOCKED');
});

check('saved final T5 remains missing under strict tutor assertion parsing', () => {
  assert.equal(numericResultAssertionStatus(
    finalLesson.turns[4].submitted_message,
    q06.concepts.solves_for_sin_a,
  ), 'missing');
});

console.log('\n3. OWNERSHIP AND CONTRADICTION BOUNDARIES');

for (const [name, message] of [
  ['mere request', 'What is angle A?'],
  ['wrong inverse input', "A = sin⁻¹(0.6)... that's about 49°?"],
  ['wrong stated result question', "A = sin⁻¹(0.758)... that's about 80°?"],
  ['wrong stated result assertion', 'A = sin⁻¹(0.758) = 80°.'],
  ['wrong stated result prose', "A = sin⁻¹(0.758)... that's about 80°."],
  ['contradictory alternative', 'A = sin⁻¹(0.758), or is it maybe 80°?'],
  ['alternate quantity', "C = sin⁻¹(0.758)... that's about 49°?"],
  ['quoted tutor result', 'The tutor wrote "A = sin⁻¹(0.758)... that\'s about 49°?"'],
  ['reported tutor candidate', "The tutor says A = sin⁻¹(0.758)... that's about 49°?"],
  ['rejected result', "A = sin⁻¹(0.758) is wrong, so that's not 49°."],
  ['trailing rejected candidate', "A = sin⁻¹(0.758)... that's about 49°? but that is wrong."],
  ['hypothetical result', "What if A = sin⁻¹(0.758)... that's about 49°?"],
]) {
  check(`rejects ${name}`, () => {
    assert.equal(conceptHasEvidence(
      q06.concepts.applies_inverse_sine,
      message,
      'en',
      { cart: q06, conceptId: 'applies_inverse_sine' },
    ), false);
  });
}

check('copied inverse-sine work remains non-evidence', () => {
  const session = sessionAt(q06, 'applies_inverse_sine');
  session.history = [{ role: 'assistant', content: 'A = sin⁻¹(0.758) ≈ 49°.' }];
  const result = applyOrchestratorAdvancement({
    cart: q06,
    session,
    message: "A = sin⁻¹(0.758)... that's about 49°?",
    locale: 'en',
    studentMove: { class: 'productive' },
    activeStepId: 'applies_inverse_sine',
  });
  assert.equal(result.graphDelta.some(delta => delta.concept_id === 'applies_inverse_sine'), false);
  assert.equal(session.conceptStates.applies_inverse_sine, 'BLOCKED');
});

for (const [name, message, history] of [
  ['bare correct number', '0.758?', []],
  ['pure confirmation question', 'Is sin(A) approximately 0.758?', []],
  ['topic question', 'Is the topic sin(A)?', []],
  ['alternate quantity', 'x ≈ 0.758?', []],
  ['quoted result', 'The notes say "sin(A) ≈ 0.758?"', []],
  ['reported tutor result', 'The tutor says sin(A) ≈ 0.758?', []],
  ['rejected result', 'sin(A) ≈ 0.758? but that is wrong.', []],
  ['wrong calculation chain', 'sin(A) = 120 × 0.5 / 128 ≈ 0.758?', []],
  ['copied result', 'so sin(A) ≈ 0.758?', [{ role: 'assistant', content: 'sin(A) ≈ 0.758.' }]],
]) {
  check(`numeric candidate rejects ${name}`, () => {
    assert.equal(learnerNumericEvidence(q06.concepts.solves_for_sin_a, message, history), false);
  });
}

console.log('\n4. DIFFERENT-QUESTION TRANSFER');

check('S4Q17 retains a different owned inverse-sine result', () => {
  const session = sessionAt(q17, 'computes_sin_d');
  const result = applyOrchestratorAdvancement({
    cart: q17,
    session,
    message: "sin(D) = 0.478. Then D = arcsin(0.478)... that's about 28.54°?",
    locale: 'en',
    studentMove: { class: 'productive' },
    activeStepId: 'computes_sin_d',
  });
  assert.ok(result.graphDelta.some(delta => (
    delta.concept_id === 'finds_angle_d' && delta.to === 'LIT'
  )));
  assert.equal(session.conceptStates.finds_angle_d, 'LIT');
});

check('S4Q17 does not transfer D evidence from angle A', () => {
  assert.equal(conceptHasEvidence(
    q17.concepts.finds_angle_d,
    "A = arcsin(0.478)... that's about 28.54°?",
    'en',
    { cart: q17, conceptId: 'finds_angle_d' },
  ), false);
});

check('statistics sum retains an owned tentative numeric result', () => {
  const session = sessionAt(q01, 'computes_mean_sum');
  const result = applyOrchestratorAdvancement({
    cart: q01,
    session,
    message: 'I get sum = 234?',
    locale: 'en',
    studentMove: { class: 'productive' },
    activeStepId: 'computes_mean_sum',
  });
  assert.ok(result.graphDelta.some(delta => (
    delta.concept_id === 'computes_mean_sum' && delta.to === 'LIT'
  )));
});

console.log(`\n${checks}/${checks} tentative numeric evidence checks passed.`);
