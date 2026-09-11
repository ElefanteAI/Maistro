/**
 * Regression gate: recovery must not re-demand work the learner already did.
 *
 * SOURCE OF TRUTH — live Hermes lesson
 * data/benchmarks/lessons/s4q17_steady_2026-09-11T22-13-59-108Z.json
 * The learner answered "90 − 70.45 = 19.55" at turn 8 and was asked the SAME
 * subtraction again at turns 9, 10 and 11 in four different wordings. Because
 * each wording was new text, the text-similarity repeat guard never fired.
 *
 * The signal must therefore be MATHEMATICAL (did the learner produce the result?)
 * rather than textual (did we phrase it differently?).
 *
 * Includes a valid counterexample: while the learner has NOT answered, re-asking
 * with a new framing is correct teaching and must stay legal.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { studentAnsweredOperation, buildSmallerOperationReply } from '../lib/recovery-action.js';

let checks = 0;
function check(name, fn) {
  fn();
  checks += 1;
  console.log(`  ok  ${name}`);
}

console.log('1. DEVELOPMENT (s4q17) — the recorded live failure');

const LESSON = 'data/benchmarks/lessons/s4q17_steady_2026-09-11T22-13-59-108Z.json';

check('the recorded lesson really does re-ask one operation after it was answered', () => {
  const lesson = JSON.parse(readFileSync(LESSON, 'utf8'));
  const asks = lesson.turns.filter(t => /90\s*[−-]\s*70\.45/.test(t.tutor || ''));
  assert.ok(asks.length >= 3, `expected the repeated demand in the artifact, saw ${asks.length}`);
  const answeredAt = lesson.turns.find(t => /19\.55/.test(t.learner || ''));
  assert.ok(answeredAt, 'the learner did answer 19.55 in the artifact');
  const laterAsks = asks.filter(t => t.n > answeredAt.n);
  assert.ok(laterAsks.length >= 2, `the defect is asks AFTER the answer; saw ${laterAsks.length}`);
});

check('studentAnsweredOperation detects the answered subtraction', () => {
  const session = { history: [
    { role: 'assistant', content: 'What do you get for **90 − 70.45**?' },
    { role: 'user', content: '90 − 70.45 = 19.55 cm.' },
  ] };
  assert.equal(studentAnsweredOperation(session, '90 − 70.45'), true);
  assert.equal(studentAnsweredOperation(session, '**90 - 70.45**'), true);
});

check('NEGATIVE CONTROL: an unanswered operation is still open', () => {
  const session = { history: [
    { role: 'assistant', content: 'What do you get for **90 − 70.45**?' },
    { role: 'user', content: "I don't know where to start." },
  ] };
  assert.equal(studentAnsweredOperation(session, '90 − 70.45'), false,
    're-asking is legitimate while the learner has not produced the result');
});

check('restating only the operands is not an answer', () => {
  const session = { history: [{ role: 'user', content: 'You mean 90 and 70.45?' }] };
  assert.equal(studentAnsweredOperation(session, '90 − 70.45'), false,
    'echoing the operands must not be credited as doing the work');
});

check('a wrong result is not treated as answered', () => {
  const session = { history: [{ role: 'user', content: '90 − 70.45 = 30.55' }] };
  assert.equal(studentAnsweredOperation(session, '90 − 70.45'), false,
    'an incorrect result must remain open for teaching');
});

console.log('\n2. Operator coverage (boundary)');

check('addition, multiplication and division are covered', () => {
  const add = { history: [{ role: 'user', content: 'that gives 160.45' }] };
  assert.equal(studentAnsweredOperation(add, '70.45 + 90'), true);
  const mul = { history: [{ role: 'user', content: 'I get 1745' }] };
  assert.equal(studentAnsweredOperation(mul, '80.225 × 21.75'), true);
  const div = { history: [{ role: 'user', content: 'so it is 0.478' }] };
  assert.equal(studentAnsweredOperation(div, '34.89 / 73'), true);
});

check('a value outside tolerance stays open', () => {
  const rounded = { history: [{ role: 'user', content: '19.5' }] };
  assert.equal(studentAnsweredOperation(rounded, '90 - 70.45'), false,
    '19.5 is outside tolerance for 19.55 and stays open');
});

console.log('\n3. TRANSFER — independently prepared inputs on other questions');

check('s4q06 (sine law): an answered operation is not re-demanded', () => {
  // Independently written: different question, different operands, same contract.
  const cart = JSON.parse(readFileSync('data/cartridges/sec4/s4q06_sine_law.json', 'utf8'));
  const first = Object.keys(cart.concepts)[0];
  const session = {
    conceptStates: Object.fromEntries(Object.keys(cart.concepts).map((k, i) => [k, i === 0 ? 'BLOCKED' : 'UNLIT'])),
    history: [
      { role: 'assistant', content: 'What do you get for **120 × 0.809**?' },
      { role: 'user', content: '120 × 0.809 = 97.08' },
    ],
  };
  assert.equal(studentAnsweredOperation(session, '120 × 0.809'), true);
  const reply = buildSmallerOperationReply(cart, session, first, 'en');
  assert.ok(!/120\s*[×*]\s*0\.809/.test(reply),
    `s4q06 recovery re-demanded an answered operation: ${reply.slice(0, 160)}`);
});

check('s3q02 (polynomial): an answered sum is not re-demanded', () => {
  const cart = JSON.parse(readFileSync('data/cartridges/sec3/s3q02_polynomial_expansion.json', 'utf8'));
  const first = Object.keys(cart.concepts)[0];
  const session = {
    conceptStates: Object.fromEntries(Object.keys(cart.concepts).map((k, i) => [k, i === 0 ? 'BLOCKED' : 'UNLIT'])),
    history: [
      { role: 'assistant', content: 'What do you get for **-192 + -72**?' },
      { role: 'user', content: '-192 + -72 = -264' },
    ],
  };
  assert.equal(studentAnsweredOperation(session, '-192 + -72'), true);
  const reply = buildSmallerOperationReply(cart, session, first, 'en');
  assert.ok(!/-192\s*\+\s*-72/.test(reply),
    `s3q02 recovery re-demanded an answered operation: ${reply.slice(0, 160)}`);
});

check('FR parity: the rule is locale-independent', () => {
  const session = { history: [{ role: 'user', content: '90 − 70,45 = 19,55' }] };
  assert.equal(studentAnsweredOperation(session, '90 − 70.45'), true,
    'French decimal commas must be recognised');
});

console.log(`\nREPEATED DEMAND GUARD: GREEN (${checks} checks; developed on s4q17, transferred to s4q06 + s3q02 + FR)`);

