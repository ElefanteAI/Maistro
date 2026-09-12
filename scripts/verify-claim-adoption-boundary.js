import assert from 'node:assert/strict';
import { numericValueNegatedNear } from '../lib/numeric-result-evidence.js';
import { sineLawSetupEvidence } from '../lib/proportion-evidence.js';
import { readFileSync } from 'node:fs';
import { buildTutorPrompt } from '../lib/tutor-prompt.js';
import { buildInitialSession } from '../lib/session-fixture.js';

const spec = [{ sides: ['120'], angles: ['A', 'BAC'] }, { sides: ['128'], angles: ['126'] }];
const correct = '120/sin(∠A)=128/sin(126°)';
const wrong = '120/sin(∠C)=128/sin(126°)';
const cart = JSON.parse(readFileSync('data/cartridges/sec4/s4q06_sine_law.json', 'utf8'));
const lesson = JSON.parse(readFileSync('data/benchmarks/lessons/s4q06_misconception_2026-09-12T18-58-13-212Z.json', 'utf8'));
const tests = [
  ['neutral reported option', () => assert.equal(numericValueNegatedNear('Option C says BAC ≈ 5°.', 14), true)],
  ['contracted endorsement is adopted', () => assert.equal(numericValueNegatedNear('Option C says BAC ≈ 5°; it’s right.', 14), false)],
  ['agreement is adopted', () => assert.equal(numericValueNegatedNear('Option C says BAC ≈ 5°; I agree.', 14), false)],
  ['disagreement remains reported', () => assert.equal(numericValueNegatedNear('Option C says BAC ≈ 5°; I do not agree.', 14), true)],
  ['valid sine pairs', () => assert.equal(sineLawSetupEvidence(correct, spec), true)],
  ['valid solved form', () => assert.equal(sineLawSetupEvidence('sin(A)=120*sin(126)/128', spec), true)],
  ['contradictory solved forms', () => assert.equal(sineLawSetupEvidence('sin(A)=120*sin(126)/128; sin(C)=120*sin(126)/128', spec), false)],
  ['mixed ratio and wrong solved form', () => assert.equal(sineLawSetupEvidence(`${correct}; sin(C)=120*sin(126)/128`, spec), false)],
  ['quoted solved form grants no evidence', () => assert.equal(sineLawSetupEvidence('"sin(A)=120*sin(126)/128" is the earlier claim.', spec), false)],
  ['negated solved form grants no evidence', () => assert.equal(sineLawSetupEvidence('sin(A)=120*sin(126)/128 is incorrect.', spec), false)],
  ['wrong sine pairs', () => assert.equal(sineLawSetupEvidence(wrong, spec), false)],
  ['mixed adopted contradiction', () => assert.equal(sineLawSetupEvidence(`${correct}; ${wrong}`, spec), false)],
  ['discussed rejected relation', () => assert.equal(sineLawSetupEvidence(`${correct}; ${wrong} is incorrect`, spec), true)],
  ['quoted rejected relation', () => assert.equal(sineLawSetupEvidence(`${correct}; "${wrong}" is the earlier claim`, spec), true)],
  ['independent third pair', () => assert.equal(sineLawSetupEvidence(`${correct}=130/sin(D)`, spec), true)],
  ['renamed transfer', () => assert.equal(sineLawSetupEvidence('7/sin(P)=11/sin(Q); 7/sin(R)=11/sin(Q)', [{ sides: ['7'], angles: ['P'] }, { sides: ['11'], angles: ['Q'] }]), false)],
  ['saved misconception reaches teaching before its graph step', () => {
    const session = buildInitialSession(cart);
    const before = JSON.stringify(session);
    const prompt = buildTutorPrompt(cart, session, 'en', 'substitutes_values', { latestMessage: lesson.turns[0].submitted_message, attempt: {kind: 'unverified_task', level: 'none'} });
    assert.ok(prompt.includes(cart.concepts.applies_inverse_sine.misconceptions['BCA ≈ 49°'].en));
    assert.ok(!prompt.includes('CLARIFY YOUR OWN QUESTION:'), 'an independently identified misconception must not be reframed as unknown task scope');
    assert.ok(prompt.includes('THIS TURN\'S PRIORITY:'));
    assert.equal(JSON.stringify(session), before, 'teaching references grant no evidence');
  }],
  ['rejected wrong option does not create misconception context', () => {
    const prompt = buildTutorPrompt(cart, buildInitialSession(cart), 'en', 'substitutes_values', { latestMessage: 'BCA ≈ 49° is wrong. BAC ≈ 49°.' });
    assert.ok(!prompt.includes('INCORRECT ATTEMPT:'));
  }],
  ['cross-topic authored correction, arbitrary IDs, both locales', () => {
    const other = { problem_text: { en: 'Expand.', fr: 'Développe.' }, concepts: {
      next: {}, later: { misconceptions: { 'x² + x² = x⁴': { en: 'Add coefficients; multiplying powers is different.', fr: 'Additionne les coefficients; multiplier des puissances est différent.' } } },
    } };
    for (const locale of ['en', 'fr']) {
      const prompt = buildTutorPrompt(other, { conceptStates: {}, litCount: 0, totalConcepts: 2 }, locale, 'next', { latestMessage: 'x² + x² = x⁴' });
      assert.ok(prompt.includes(other.concepts.later.misconceptions['x² + x² = x⁴'][locale]));
    }
  }],
];
let failures = 0;
for (const [name, run] of tests) {
  try { run(); console.log(`PASS ${name}`); }
  catch (error) { failures++; console.error(`FAIL ${name}: ${error.message}`); }
}
if (failures) process.exitCode = 1;
