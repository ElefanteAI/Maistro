/**
 * Regression gate: MAESTRO's own progress phrase counts as affirmation.
 *
 * SOURCE OF TRUTH — live Hermes lesson
 * data/benchmarks/lessons/s4q06_misconception_2026-09-11T23-04-57-414Z.json turn 1.
 * The learner made the exact error the cartridge declares
 * (`applies_inverse_sine / BCA`: "You found ≈ 49° but assigned it to ∠BCA"),
 * concluded ∠BAC = 5° and chose option C. The tutor replied
 *   "Yes, that moves the reasoning forward."
 * and the graph advanced.
 *
 * The misconception WAS detected. The affirmation guard simply did not recognise
 * the runtime's own stock progress phrase as praise, so
 * `affirmed_student_misconception` never fired. A guard that knows every human way
 * of saying "correct" but not the product's own wording is the easiest kind of
 * false negative to ship.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { POSITIVE_ACKNOWLEDGEMENT_RE } from '../lib/session-metrics.js';
import { evaluateTutorReply } from '../lib/tutor-math-guard.js';
import { buildInitialSession } from '../lib/session-fixture.js';

let checks = 0;
function check(name, fn) { fn(); checks += 1; console.log(`  ok  ${name}`); }

console.log('1. DEVELOPMENT (s4q06) — the recorded false praise');

const STOCK_EN = 'Yes, that moves the reasoning forward.';
const STOCK_FR = 'Oui, ça fait avancer le raisonnement.';

check('the stock progress phrase still exists in the runtime', () => {
  const server = readFileSync('server.js', 'utf8');
  assert.ok(server.includes('moves the reasoning forward'),
    'if this phrase is renamed, update the affirmation rule with it');
  assert.ok(server.includes('fait avancer le raisonnement'), 'French counterpart must exist');
});

check('both stock phrases are recognised as affirmation', () => {
  assert.ok(POSITIVE_ACKNOWLEDGEMENT_RE.test(STOCK_EN), 'EN progress phrase must count as praise');
  assert.ok(POSITIVE_ACKNOWLEDGEMENT_RE.test(STOCK_FR), 'FR progress phrase must count as praise');
});

const s4q06 = JSON.parse(readFileSync('data/cartridges/sec4/s4q06_sine_law.json', 'utf8'));
const WRONG_ANGLE = 'I used the sine rule: sin(BCA) = (BC/AC) · sin(B) = (120/128) · sin(126°), so sin(BCA) ≈ 0.758, giving BCA ≈ 49°. Then BAC = 180° − 126° − 49° = 5°, so I think the answer is C.';

function verdict(reply, studentMessage) {
  const session = buildInitialSession(s4q06);
  session.conceptStates.substitutes_values = 'BLOCKED';
  session.history.push({ role: 'user', content: studentMessage });
  return evaluateTutorReply(reply, {
    cart: s4q06, session, activeStepId: 'substitutes_values',
    studentMessage, requireActiveQuestion: false, locale: 'en',
  });
}

check('affirming this wrong side/angle assignment is REJECTED', () => {
  const v = verdict(`${STOCK_EN}\n\nNow try: **Substitutes values**.`, WRONG_ANGLE);
  assert.equal(v.allow, false, 'the recorded false praise must not be emittable');
  assert.ok(v.failures.some(f => f.code === 'affirmed_student_misconception'),
    `expected affirmed_student_misconception, got ${JSON.stringify(v.failures)}`);
});

check('NEGATIVE CONTROL: the same phrase on CORRECT work stays legal', () => {
  // The fix must not make every progress message illegal. Correct work, praised
  // with the identical stock phrase, must still be allowed.
  const correct = 'Using the sine law, 120/sin(A) = 128/sin(126°), so sin(A) = 120 × sin(126°)/128 ≈ 0.7585 and A ≈ 49°, which is option A.';
  const v = verdict(`${STOCK_EN}\n\nNow try: **Applies inverse sine**.`, correct);
  assert.equal(v.allow, true,
    `praising correct work must remain legal: ${JSON.stringify(v.failures)}`);
});

check('correcting the misconception is legal even with the wrong claim quoted', () => {
  const teaching = 'Careful: 0.758 is sin(A), not sin(BCA). Side BC = 120 is opposite angle A, so which angle does 49° belong to?';
  const v = verdict(teaching, WRONG_ANGLE);
  assert.equal(v.allow, true,
    `explicit correction must not be blocked: ${JSON.stringify(v.failures)}`);
});

console.log('\n2. TRANSFER — same rule on the other demo questions');

check('s3q02: affirming a declared misconception is rejected', () => {
  const cart = JSON.parse(readFileSync('data/cartridges/sec3/s3q02_polynomial_expansion.json', 'utf8'));
  const studentMessage = 'For (3x - 2)² I get 9x² - 6x + 4.';
  const session = buildInitialSession(cart);
  session.conceptStates.expands_second_square = 'BLOCKED';
  session.history.push({ role: 'user', content: studentMessage });
  const v = evaluateTutorReply(`${STOCK_EN}\n\nNow try: **Collects like terms**.`, {
    cart, session, activeStepId: 'expands_second_square',
    studentMessage, requireActiveQuestion: false, locale: 'en',
  });
  assert.equal(v.allow, false, 'the -6x middle-term misconception must not be affirmed');
});

check('FR parity: the French stock phrase is equally constrained', () => {
  const v = verdict(`${STOCK_FR}\n\nMaintenant, essaie : **Substitutes values**.`, WRONG_ANGLE);
  assert.equal(v.allow, false, 'French praise of a declared misconception must also be rejected');
});

check('valid correction mentioning 5 degrees must not be mistaken for the misconception', () => {
  const correct = '5° belongs to BCA, not BAC; BAC ≈ 49°, option A.';
  const v = verdict(`${STOCK_EN}\n\nNow try: **Applies inverse sine**.`, correct);
  assert.equal(v.allow, true,
    `a number alone cannot establish a wrong angle assignment: ${JSON.stringify(v.failures)}`);
});

console.log(`\nSTOCK PRAISE GUARD: GREEN (${checks} checks; developed on s4q06, transferred to s3q02 + FR)`);
