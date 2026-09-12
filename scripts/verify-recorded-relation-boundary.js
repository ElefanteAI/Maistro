/** Diagnostic regression: currently RED; do not register as passing release proof.
 * Reuses the preserved s4q17 misconception turn, not another model run.
 * The assertion concerns the cartridge's declared relation. Original geometry
 * adjudication and transfer to another cartridge remain separate requirements.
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

const valid = evaluate('The horizontal offset is DE − BC, so h² = BD² − (90 − BC)². Use the horizontal offset, not the sloping side.');
assert.equal(valid.allow, true, `the declared relation must remain teachable: ${JSON.stringify(valid.failures)}`);
console.log('PASS: declared height relation remains teachable');
const invalid = evaluate(failing.tutor);
assert.equal(invalid.allow, false,
  'recorded tutor substitutes BD for DE in the horizontal offset; same numbers do not establish the same relation');
console.log('PASS: recorded wrong-operand relation rejected');
