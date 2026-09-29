import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { evaluateTutorReply } from '../lib/tutor-math-guard.js';
import { buildSessionAtBlockedConcept } from '../lib/session-fixture.js';
import { conceptHasEvidence } from '../lib/concept-evidence.js';

const q17 = JSON.parse(readFileSync('data/cartridges/sec4/s4q17_trapezoid_area.json', 'utf8'));
const q6 = JSON.parse(readFileSync('data/cartridges/sec4/s4q06_sine_law.json', 'utf8'));
const q7 = JSON.parse(readFileSync('data/cartridges/sec4/s4q07_quadratic_inequality.json', 'utf8'));
const q3 = JSON.parse(readFileSync('data/cartridges/sec3/s3q03_exponent_simplification.json', 'utf8'));
let checks = 0;
function check(name, run) { run(); checks++; console.log(`ok ${name}`); }
function futureFailure(text, cart = q17, locale = 'en', state = null, active = 'sets_angle_d_sine_law', studentMessage = '') {
  const session = state || buildSessionAtBlockedConcept(cart, active);
  return evaluateTutorReply(text, { cart, session, activeStepId: active, locale,
    studentMessage, requireActiveQuestion: false }).failures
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
check('Q6 future sine result transfers to its named owner in both locales', () => {
  for (const [text, locale] of [
    ['sin(A) = 0.7585.', 'en'], ['sin A = 0.7585.', 'en'],
    ['The sine of A is 0.7585.', 'en'], ['The sine of angle A is 0.7585.', 'en'],
    ['sin(A) = 0,7585.', 'fr'], ['sin A = 0,7585.', 'fr'], ['Le sinus A vaut 0,7585.', 'fr'],
    ['Le sinus de A vaut 0,7585.', 'fr'], ["Le sinus de l'angle A vaut 0,7585.", 'fr'],
    ['Le sinus de l’angle A vaut 0,7585.', 'fr'],
  ]) {
    assert.equal(futureFailure(text, q6, locale, null, 'recalls_sine_law')[0]?.concept_id, 'solves_for_sin_a');
  }
});
check('Q6 sine result is allowed once independently earned', () => {
  const session = buildSessionAtBlockedConcept(q6, 'recalls_sine_law');
  session.conceptStates.solves_for_sin_a = 'LIT';
  assert.equal(futureFailure('The sine of angle A is 0.7585.', q6, 'en', session, 'recalls_sine_law').length, 0);
  assert.equal(futureFailure('Le sinus de A vaut 0,7585.', q6, 'fr', session, 'recalls_sine_law').length, 0);
});
check('Q6 given, intermediate, incidental, false, quoted and questioned values stay unblocked', () => {
  for (const [text, locale] of [
    ['sin(126°) = 0.8090.', 'en'], ['97.08 / 128 = 0.7585.', 'en'],
    ['The number 0.7585 appears here.', 'en'], ['sin(A) = 0.8.', 'en'],
    ['The learner wrote "sin(A) = 0.7585".', 'en'], ['Is sin(A) = 0.7585?', 'en'],
    ['sin(126°) = 0,8090.', 'fr'], ['97,08 / 128 = 0,7585.', 'fr'],
    ['Le nombre 0,7585 apparaît ici.', 'fr'], ['sin(A) = 0,8.', 'fr'],
    ['L’élève a écrit « le sinus de A vaut 0,7585 ».', 'fr'], ['Est-ce que le sinus de A vaut 0,7585?', 'fr'],
  ]) assert.equal(futureFailure(text, q6, locale, null, 'recalls_sine_law').length, 0, text);
});
check('Q6 inverse-sine result keeps its distinct angle owner', () => {
  assert.equal(futureFailure('A = sin⁻¹(0.7585) ≈ 49°; ∠BAC is 49°.', q6, 'en', null, 'recalls_sine_law')[0]?.concept_id, 'applies_inverse_sine');
  assert.equal(futureFailure('A = sin⁻¹(0,7585) ≈ 49°; ∠BAC vaut 49°.', q6, 'fr', null, 'recalls_sine_law')[0]?.concept_id, 'applies_inverse_sine');
});
check('Q6 owner aliases preserve learner derivations and reject copied or incidental values as evidence', () => {
  const node = q6.concepts.solves_for_sin_a;
  const context = { cart: q6, conceptId: 'solves_for_sin_a' };
  const derivation = 'sin(A) = 120 × sin(126°) / 128 = 0.7585';
  const preR421Cart = structuredClone(q6);
  preR421Cart.concepts.solves_for_sin_a.numeric_validation.required_keywords = { en: ['sin(A)'], fr: ['sin(A)'] };
  const preR421 = preR421Cart.concepts.solves_for_sin_a;
  const preR421Context = { cart: preR421Cart, conceptId: 'solves_for_sin_a' };
  assert.equal(conceptHasEvidence(node, derivation, 'en', context), true);
  assert.equal(conceptHasEvidence(node, derivation, 'fr', context), true);
  assert.equal(conceptHasEvidence(node, 'The tutor wrote: "The sine of angle A is 0.7585."', 'en', context), false);
  assert.equal(conceptHasEvidence(node, 'The number 0.7585 appears in the prompt.', 'en', context), false);
  const commaDerivation = 'sin(A) = 120 × sin(126°) / 128 = 0,7585';
  assert.equal(conceptHasEvidence(preR421, commaDerivation, 'fr', preR421Context), false);
  assert.equal(conceptHasEvidence(node, commaDerivation, 'fr', context), false,
    'French comma-decimal evidence is already unsupported before the new prose aliases');
});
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
check('S3Q03 complete authored power result is blocked at active and future boundaries', () => {
  assert.equal(q3.concepts.expands_power.numeric_validation, undefined);
  const result = 'The power expands as (2ab^8)^4 = 2^4 × a^4 × b^32 = 16a^4b^32.';
  const future = futureFailure(result, q3, 'en', null, 'simplifies_root',
    'The square root simplifies to ab^3c^2.');
  assert.equal(future[0]?.concept_id, 'expands_power');
  const active = evaluateTutorReply(result, { cart: q3,
    session: buildSessionAtBlockedConcept(q3, 'expands_power'), activeStepId: 'expands_power',
    locale: 'en', studentMessage: '', requireActiveQuestion: false });
  assert.ok(active.failures.some(item => item.code === 'blocked_active_step_answer_reveal'));
  assert.equal(futureFailure(result, q3, 'en', null, 'simplifies_root', result).length, 0);
});
check('future method explanation and partial test-point scaffold remain available', () => {
  const scaffold = 'Use x = 0 in 2x^2 + 3x - 2 >= 0. Is it true or false, and what does that tell us about the interval?';
  assert.equal(futureFailure(scaffold, q7, 'en', null, 'simplifies_inequality').length, 0);
  assert.equal(futureFailure('Raising a power to a power means multiplying the exponents.', q3,
    'en', null, 'simplifies_root').length, 0);
});
console.log(`FUTURE RESULT DISCLOSURE: GREEN (${checks} checks). Wrong future claims require their separate mathematics guard.`);
