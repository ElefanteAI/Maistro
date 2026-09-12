/** Recorded relation regression after independent original-source correction.
 * Reuses the preserved s4q17 misconception turn, not another model run.
 * The old "valid" premise was disproven: DE - BC is not licensed as BD's
 * horizontal projection because the source marks no perpendicular at CE.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildInitialSession } from '../lib/session-fixture.js';
import { evaluateTutorReply } from '../lib/tutor-math-guard.js';

const cart = JSON.parse(readFileSync('data/cartridges/sec4/s4q17_trapezoid_area.json', 'utf8'));
const lesson = JSON.parse(readFileSync('data/benchmarks/lessons/s4q17_misconception_2026-09-11T23-07-32-318Z.json', 'utf8'));
const previous = lesson.turns.slice(0, 13);
const failing = lesson.turns[13];
assert.equal(failing.n, 14);
assert.ok(failing.tutor.includes('h² = BD² - (BD - 70.45)²'));

function evaluate(reply) {
  const session = buildInitialSession(cart);
  session.conceptStates = { ...previous.at(-1).concept_states };
  session.history = previous.flatMap(turn => [
    { role: 'user', content: turn.learner },
    { role: 'assistant', content: turn.tutor },
  ]);
  session.history.push({ role: 'user', content: failing.learner });
  return evaluateTutorReply(reply, {
    cart, session, activeStepId: 'finds_height',
    studentMessage: failing.learner, requireActiveQuestion: false, locale: 'en',
  });
}

const valid = evaluate('Because AB is perpendicular to BC and BC is parallel to DE, the 135° angle makes BD 45° to the bases. So sin(45°) = h/BD and h = BD sin(45°).');
assert.equal(valid.allow, true, `the marked-geometry relation must be teachable: ${JSON.stringify(valid.failures)}`);
console.log('PASS: marked-geometry height relation remains teachable');

const disprovenAnswerKeyPremise = evaluate('The horizontal offset is DE − BC, so h² = BD² − (90 − BC)².');
assert.equal(disprovenAnswerKeyPremise.allow, false,
  'the original answer-key premise assumes an unmarked CE perpendicularity');
console.log('PASS: disproven answer-key offset relation rejected');

const invalid = evaluate(failing.tutor);
assert.equal(invalid.allow, false,
  'recorded tutor substitutes BD for DE in the horizontal offset; same numbers do not establish the same relation');
console.log('PASS: recorded wrong-operand relation rejected');
