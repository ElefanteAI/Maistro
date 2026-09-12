import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { evaluateTutorReply } from '../lib/tutor-math-guard.js';
import { buildSessionAtBlockedConcept } from '../lib/session-fixture.js';

const q17 = JSON.parse(readFileSync('data/cartridges/sec4/s4q17_trapezoid_area.json', 'utf8'));
const q6 = JSON.parse(readFileSync('data/cartridges/sec4/s4q06_sine_law.json', 'utf8'));
let checks = 0;
function check(name, run) { run(); checks++; console.log(`ok ${name}`); }
function futureFailure(text, cart = q17, locale = 'en', state = null, active = 'sets_angle_d_sine_law') {
  const session = state || buildSessionAtBlockedConcept(cart, active);
  return evaluateTutorReply(text, { cart, session, activeStepId: active, locale,
    studentMessage: '', requireActiveQuestion: false }).failures
    .filter(item => item.code === 'blocked_future_step_answer_reveal');
}
check('source-owned future result is protected without an affirmation phrase', () => {
  assert.equal(futureFailure('The height is 20.68 cm. Use it in the area formula.')[0]?.concept_id, 'finds_height');
  assert.equal(futureFailure('La hauteur est 20,68 cm.', q17, 'fr')[0]?.concept_id, 'finds_height');
});
check('removing quantity ownership reproduces the original gap', () => {
  const before = structuredClone(q17);
  delete before.concepts.finds_height.numeric_validation.required_keywords;
  assert.equal(futureFailure('The height is 20.68 cm. Use it in the area formula.', before).length, 0);
});
check('already-earned result is not blocked', () => {
  const session = buildSessionAtBlockedConcept(q17, 'sets_angle_d_sine_law');
  session.conceptStates.finds_height = 'LIT';
  assert.equal(futureFailure('The height is 20.68 cm.', q17, 'en', session).length, 0);
});
check('the trapezoid numeric declarations supply owners throughout the question', () => {
  for (const cart of [q17]) {
    for (const [id, node] of Object.entries(cart.concepts)) {
      if (node.numeric_validation) assert.ok(node.numeric_validation.required_keywords?.en?.length, id);
    }
  }
  assert.equal(futureFailure('The area of trapezoid BCED is 1659.15 cm².')[0]?.concept_id, 'computes_area');
  assert.equal(futureFailure('BC = 70.45 cm.', q17, 'en', null, 'understands_goal')[0]?.concept_id, 'finds_bc_and_ab');
  assert.equal(futureFailure('AB = 49.33 cm.', q17, 'en', null, 'understands_goal')[0]?.concept_id, 'finds_ab');
});
assert.equal(futureFailure('sin(A) = 0.7585.', q6, 'en', null, 'recalls_sine_law').length, 0);
console.log('KNOWN FAILURE: Q6 future sine result has no safe ownership migration yet; not covered by the passing height/area controls.');
check('partial arithmetic, given data, unknown tasks and non-adopted numbers are not a blacklist', () => {
  for (const text of ['29.25 × sin(45°) = 20.68.', '20.68', 'What is BD × sin(45°)?',
    'The height is not 20.68 cm.', 'The learner wrote "height = 20.68".', 'The height is 19 cm.']) {
    assert.equal(futureFailure(text).length, 0, text);
  }
  assert.equal(futureFailure('AC = 128 cm is given.', q6, 'en', null, 'recalls_sine_law').length, 0);
});
check('declared ownership transfers to another quantity and arbitrary graph names', () => {
  const cart = { question_id: 'transfer', concept_order: ['setup', 'distance'], concepts: {
    setup: { description: 'Set up the relationship' },
    distance: { numeric_validation: { expected: 37, tolerance: 0.01,
      required_keywords: { en: ['distance'], fr: ['distance'] } } },
  } };
  assert.equal(futureFailure('The distance is 37.', cart, 'en', null, 'setup')[0]?.concept_id, 'distance');
  assert.equal(futureFailure('30 + 7 = 37.', cart, 'en', null, 'setup').length, 0);
});
console.log(`FUTURE RESULT DISCLOSURE: GREEN (${checks} checks). Wrong future claims require their separate mathematics guard.`);
