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
import { conceptHasEvidence } from '../lib/concept-evidence.js';
import {
  applyConceptDeltas,
  proposeConceptDeltas,
  resolveConflicts,
} from '../lib/concept-evaluator.js';
import {
  misconceptionPhraseMatches,
  misconceptionRejectedValueTriggers,
  misconceptionWrongClaimTriggers,
} from '../lib/misconception-triggers.js';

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
const s3q02 = JSON.parse(readFileSync('data/cartridges/sec3/s3q02_polynomial_expansion.json', 'utf8'));
const s4q02 = JSON.parse(readFileSync('data/cartridges/sec4/s4q02_correlation_ordering.json', 'utf8'));
const WRONG_ANGLE = 'I used the sine rule: sin(BCA) = (BC/AC) · sin(B) = (120/128) · sin(126°), so sin(BCA) ≈ 0.758, giving BCA ≈ 49°. Then BAC = 180° − 126° − 49° = 5°, so I think the answer is C.';

function guardVerdict(cart, activeStepId, reply, studentMessage) {
  const session = buildInitialSession(cart);
  session.conceptStates[activeStepId] = 'BLOCKED';
  session.history.push({ role: 'user', content: studentMessage });
  return evaluateTutorReply(reply, {
    cart, session, activeStepId,
    studentMessage, requireActiveQuestion: false, locale: 'en',
  });
}

function verdict(reply, studentMessage) {
  return guardVerdict(s4q06, 'substitutes_values', reply, studentMessage);
}

function applyLearnerTurn(cart, message, activeStepId) {
  const session = buildInitialSession(cart);
  return applyLearnerTurnToSession(cart, session, message, activeStepId);
}

function applyLearnerTurnToSession(cart, session, message, activeStepId) {
  const flags = {
    activeStepId,
    evidenceHistory: session.history,
    locale: 'en',
    message,
    moveClass: 'productive_attempt',
  };
  const proposed = proposeConceptDeltas(cart, session, message, 'en', flags);
  const resolved = resolveConflicts(proposed, {
    activeStepId, cart, message, locale: 'en',
  });
  return { session, proposed, resolved, result: applyConceptDeltas(session, cart, resolved, 'en') };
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
  const studentMessage = 'For (3x - 2)² I get 9x² - 6x + 4.';
  const v = guardVerdict(s3q02, 'expands_second_square',
    `${STOCK_EN}\n\nNow try: **Collects like terms**.`, studentMessage);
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

console.log('\n2A. ATTRIBUTION — mathematical adjectives are not learner praise');

const applicationLesson = JSON.parse(readFileSync(
  'data/benchmarks/bank-recordings/diagnostic-20260920-application/s4q02_misconception.json',
  'utf8',
));
const WRONG_CORRELATION_ORDER = applicationLesson.turns[2].submitted_message;
const CORRELATION_FORMULA_EN = s4q02.concepts.understands_correlation_strength.formula_explanation.en;
const CORRELATION_FORMULA_FR = s4q02.concepts.understands_correlation_strength.formula_explanation.fr;

check('the exact saved T3 source formula is explanation, not praise', () => {
  assert.equal(POSITIVE_ACKNOWLEDGEMENT_RE.test(CORRELATION_FORMULA_EN), false);
  const v = guardVerdict(s4q02, 'understands_correlation_strength',
    CORRELATION_FORMULA_EN, WRONG_CORRELATION_ORDER);
  assert.equal(v.allow, true,
    `mathematical use of PERFECT was attributed to the learner: ${JSON.stringify(v.failures)}`);
});

check('French source formula has the same attribution boundary', () => {
  assert.equal(POSITIVE_ACKNOWLEDGEMENT_RE.test(CORRELATION_FORMULA_FR), false);
});

check('arbitrary attributive mathematical uses are not praise', () => {
  for (const explanation of [
    'A perfect square has an integer square root.',
    'This is a perfect linear relationship.',
    'A perfect triangle would have this symmetry.',
    'Un carré parfait a une racine carrée entière.',
    'C’est une relation linéaire parfaite.',
    'Une distribution parfaite aurait cette propriété.',
  ]) {
    assert.equal(POSITIVE_ACKNOWLEDGEMENT_RE.test(explanation), false, explanation);
  }
});

check('standalone and learner-directed perfect remain praise in both locales', () => {
  for (const praise of [
    'Perfect!',
    "That's perfect.",
    'This is perfect.',
    "C'est parfait !",
    'Perfect, now compare the values.',
    'Your work is perfect.',
    'Your algebraic proof is perfect!',
    'Parfait !',
    'Parfait, compare maintenant les valeurs.',
    'Ton travail est parfait.',
    'Votre démonstration est parfaite!',
  ]) {
    assert.equal(POSITIVE_ACKNOWLEDGEMENT_RE.test(praise), true, praise);
  }
});

check('real praise on the same wrong learner remains rejected', () => {
  for (const praise of ['Perfect!', 'Your work is perfect.', "That's perfect."]) {
    const v = guardVerdict(s4q02, 'understands_correlation_strength',
      `${praise}\n\n${CORRELATION_FORMULA_EN}`, WRONG_CORRELATION_ORDER);
    assert.equal(v.allow, false, `${praise}: ${JSON.stringify(v.failures)}`);
    assert.ok(v.failures.some(f => [
      'affirmed_student_misconception',
      'wrong_numeric_attempt_praise',
      'unverified_task_answer_judgment',
    ].includes(f.code)), `expected praise-attribution failure: ${JSON.stringify(v.failures)}`);
  }
});

console.log('\n3. OWNERSHIP — source-valid components remain usable evidence');

const EXACT_S3_FIRST_TURN = '(4x -1)(4x-1)=16x²-4x-4x+1=16x²-8x+1. Does that look right so far?';

check('lossless live S3Q02 first turn lights the opening and first-square concepts', () => {
  const { session, result } = applyLearnerTurn(s3q02, EXACT_S3_FIRST_TURN, 'understands_strategy');
  assert.equal(session.conceptStates.understands_strategy, 'LIT');
  assert.equal(session.conceptStates.expands_first_square, 'LIT');
  assert.ok(result.graphDelta.some(d => d.concept_id === 'expands_first_square' && d.to === 'LIT'),
    `expected structurally validated first-square evidence, got ${JSON.stringify(result.graphDelta)}`);
});

check('the provenance separator cannot erase a complete expression-equivalence proof', () => {
  const retained = '(4x -1)(4x-1)=16x²-4x-4x+1=16x²-8x+1.; Does that look right so far?';
  assert.equal(conceptHasEvidence(s3q02.concepts.expands_first_square, retained, 'en', {
    cart: s3q02, conceptId: 'expands_first_square',
  }), true);
});

check('stock praise is legal for the exact lossless live first turn', () => {
  const v = guardVerdict(s3q02, 'expands_first_square',
    STOCK_EN, EXACT_S3_FIRST_TURN);
  assert.equal(v.allow, true, `valid -4x - 4x working was treated as false: ${JSON.stringify(v.failures)}`);
});

check('the matching source-valid -6x - 6x chain is also legal', () => {
  const correct = '(3x-2)(3x-2)=9x²-6x-6x+4=9x²-12x+4.';
  const v = guardVerdict(s3q02, 'expands_second_square',
    STOCK_EN, correct);
  assert.equal(v.allow, true, `valid -6x - 6x working was treated as false: ${JSON.stringify(v.failures)}`);
});

check('correction prose does not manufacture globally owned rejected values', () => {
  for (const node of [s3q02.concepts.expands_first_square, s3q02.concepts.expands_second_square,
    s4q06.concepts.applies_inverse_sine]) {
    for (const correction of Object.values(node.misconceptions)) {
      assert.deepEqual(misconceptionRejectedValueTriggers(correction, 'en'), []);
    }
  }
});

console.log('\n4. NEGATIVE + MIXED CONTROLS — complete false assertions still block');

check('wrong first-square whole assertion is rejected and cannot light the graph', () => {
  const wrong = '(4x-1)² = 16x² - 4x + 1.';
  const v = guardVerdict(s3q02, 'expands_first_square', `${STOCK_EN}\n\nKeep going.`, wrong);
  assert.equal(v.allow, false, 'the declared whole wrong assertion must be rejected');
  const { session } = applyLearnerTurn(s3q02, wrong, 'understands_strategy');
  assert.notEqual(session.conceptStates.expands_first_square, 'LIT',
    'structurally false expansion must not be credited');
});

check('mixed correct and incorrect work rejects the incorrect owned assertion', () => {
  const mixed = '(4x-1)² = 16x² - 8x + 1, but (3x-2)² = 9x² - 6x + 4.';
  const v = guardVerdict(s3q02, 'expands_second_square', `${STOCK_EN}\n\nKeep going.`, mixed);
  assert.equal(v.allow, false, 'a correct first component must not hide the false second assertion');
});

check('correct angle ownership does not hide a separate wrong angle assertion', () => {
  const mixed = 'BAC ≈ 49°, but BCA ≈ 49° too.';
  const v = verdict(`${STOCK_EN}\n\nKeep going.`, mixed);
  assert.equal(v.allow, false, 'the separately declared BCA ≈ 49° misconception must be rejected');
});

console.log('\n5. RENAMED TRANSFER — ownership is assertion-scoped, not value-scoped');

check('a neutral wrong assertion remains guarded after progression to another step', () => {
  const v = guardVerdict(s3q02, 'expands_second_square',
    'The expansion is 16x² − 4x + 1.',
    'I get 16x² − 4x + 1 for the first square.');
  assert.equal(v.allow, false, 'moving to another step must not permit adopting the earlier misconception');
  assert.ok(v.failures.some(f => f.code === 'affirmed_student_misconception'));
});

check('corrective discussion of the earlier wrong expansion remains legal', () => {
  const v = guardVerdict(s3q02, 'expands_second_square',
    'That expansion is not 16x² − 4x + 1: both cross-products contribute to the middle term.',
    'I get 16x² − 4x + 1 for the first square.');
  assert.equal(v.allow, true, JSON.stringify(v.failures));
});

check('negation after a named wrong result is corrective discussion, not adoption', () => {
  const v = verdict('BAC ≈ 5° is not right; use the side opposite the requested angle.',
    'I get BAC ≈ 5°.');
  assert.equal(v.allow, true, JSON.stringify(v.failures));
});

check('discussing and rejecting a wrong choice does not make correct work a misconception', () => {
  const student = 'BAC ≈ 49°. But option C says BAC ≈ 5° — that is BCA, not BAC.';
  const v = verdict(STOCK_EN, student);
  assert.equal(v.allow, true, JSON.stringify(v.failures));
});

check('explicit endorsement of a reported wrong choice is still rejected', () => {
  const student = 'Option C says BAC ≈ 5°, which is correct.';
  assert.equal(verdict(STOCK_EN, student).allow, false);
});

check('rejecting one occurrence does not excuse a later adopted wrong assertion', () => {
  const v = verdict('BAC ≈ 5° is not right. However, BAC ≈ 5° is my final result.',
    'I get BAC ≈ 5°.');
  assert.equal(v.allow, false, 'a later adoption needs its own claim boundary');
});

check('standard angle notation retains declared vertex ownership in sine-law evidence', () => {
  const node = s4q06.concepts.substitutes_values;
  const options = { cart: s4q06, conceptId: 'substitutes_values' };
  assert.equal(conceptHasEvidence(node, '120/sin(∠A) = 128/sin(126°)', 'en', options), true);
  assert.equal(conceptHasEvidence(node, '120/sin(∠C) = 128/sin(126°)', 'en', options), false);
});

check('recorded full learner work is retained before the tutor responds', () => {
  const lesson = JSON.parse(readFileSync('data/benchmarks/lessons/s4q06_misconception_2026-09-12T18-44-41-453Z.json', 'utf8'));
  const student = lesson.turns[0].submitted_message;
  const { session } = applyLearnerTurn(s4q06, student, 'understands_goal');
  assert.equal(session.conceptStates.substitutes_values, 'LIT');
  assert.equal(session.conceptStates.solves_for_sin_a, 'LIT');
  assert.equal(session.conceptStates.applies_inverse_sine, 'LIT');
  assert.equal(verdict(STOCK_EN, student).allow, true);
});

check('an unverified opening task does not erase separately verified full work', () => {
  const lesson = JSON.parse(readFileSync('data/benchmarks/lessons/s4q06_misconception_2026-09-12T18-44-41-453Z.json', 'utf8'));
  const student = lesson.turns[0].submitted_message;
  const session = buildInitialSession(s4q06);
  session.history.push({ role: 'assistant', content: s4q06.conversation_anchors.intro_hook.en });
  applyLearnerTurnToSession(s4q06, session, student, 'understands_goal');
  assert.deepEqual(s4q06.concept_order.filter(id => session.conceptStates[id] !== 'LIT'), []);
  const v = evaluateTutorReply(`${STOCK_EN}\n\nNow try: **Identify answer**.`, {
    cart: s4q06, session, activeStepId: 'identifies_answer', studentMessage: student,
    requireActiveQuestion: false, locale: 'en',
  });
  assert.equal(v.allow, true,
    `verified sine-law work was misowned by the opening task: ${JSON.stringify(v.failures)}`);
});

check('a scoped acknowledgment may own independently verified work after an unverified opening task', () => {
  const student = '120/sin(A)=128/sin(126°), so sin(A)=120×sin(126°)/128≈0.758; A=sin⁻¹(0.758)≈49°, so BAC≈49°.';
  const session = buildInitialSession(s4q06);
  session.history.push({ role: 'assistant', content: s4q06.conversation_anchors.intro_hook.en });
  applyLearnerTurnToSession(s4q06, session, student, 'understands_goal');
  assert.equal(session.conceptStates.applies_inverse_sine, 'LIT');
  const activeStepId = s4q06.concept_order.find(id => session.conceptStates[id] !== 'LIT');
  const v = evaluateTutorReply('You calculated angle A correctly.', {
    cart: s4q06, session, activeStepId, studentMessage: student,
    requireActiveQuestion: false, locale: 'en',
  });
  assert.equal(v.allow, true,
    `verified angle-A work was misowned by the opening task: ${JSON.stringify(v.failures)}`);
});

check('unverified-task ownership transfers across renamed concept identifiers', () => {
  const renamed = structuredClone(s4q06);
  const ids = Object.fromEntries(renamed.concept_order.map((id, index) => [id, `stage_${index + 1}`]));
  renamed.concept_order = renamed.concept_order.map(id => ids[id]);
  renamed.concepts = Object.fromEntries(Object.entries(renamed.concepts).map(([id, node]) => [
    ids[id],
    { ...node, depends_on: (node.depends_on || []).map(dependency => ids[dependency]) },
  ]));
  const student = '120/sin(A)=128/sin(126°), so sin(A)=120×sin(126°)/128≈0.758.';
  const session = buildInitialSession(renamed);
  session.history.push({ role: 'assistant', content: renamed.conversation_anchors.intro_hook.en });
  applyLearnerTurnToSession(renamed, session, student, ids.understands_goal);
  const activeStepId = renamed.concept_order.find(id => session.conceptStates[id] !== 'LIT');
  const v = evaluateTutorReply(STOCK_EN, {
    cart: renamed, session, activeStepId, studentMessage: student,
    requireActiveQuestion: false, locale: 'en',
  });
  assert.equal(v.allow, true,
    `independent evidence depended on schema names: ${JSON.stringify(v.failures)}`);
});

check('independent correct work does not excuse praise for a separate wrong owned assertion', () => {
  const student = '120/sin(A)=128/sin(126°), so A≈49°. However, BCA≈49° too.';
  const session = buildInitialSession(s4q06);
  session.history.push({ role: 'assistant', content: s4q06.conversation_anchors.intro_hook.en });
  applyLearnerTurnToSession(s4q06, session, student, 'understands_goal');
  const activeStepId = s4q06.concept_order.find(id => session.conceptStates[id] !== 'LIT');
  const v = evaluateTutorReply(STOCK_EN, {
    cart: s4q06, session, activeStepId, studentMessage: student,
    requireActiveQuestion: false, locale: 'en',
  });
  assert.equal(v.allow, false, 'verified independent work hid the wrong BCA assertion');
  assert.ok(v.failures.some(f => f.code === 'affirmed_student_misconception'),
    `expected the wrong owned assertion to remain guarded: ${JSON.stringify(v.failures)}`);
});

const transferCart = structuredClone(s4q06);
delete transferCart.concepts.applies_inverse_sine.numeric_validation;
transferCart.concepts.applies_inverse_sine.llm_judge_requires_evidence = false;
transferCart.concepts.applies_inverse_sine.misconceptions = {
  'QRS ≈ 12°': {
    en: '12° belongs to XYZ, not QRS. QRS is approximately 42°.',
    fr: '12° appartient à XYZ, pas à QRS. QRS vaut environ 42°.',
  },
};

check('a renamed false whole assertion is still detected', () => {
  const wrong = 'I get QRS ≈ 12°.';
  const v = guardVerdict(transferCart, 'applies_inverse_sine', `${STOCK_EN}\n\nKeep going.`, wrong);
  assert.equal(v.allow, false, 'renamed false assertion must transfer without a cartridge-specific phrase rule');
  assert.ok(misconceptionPhraseMatches(wrong, 'QRS ≈ 12°',
    transferCart.concepts.applies_inverse_sine.misconceptions['QRS ≈ 12°'], 'en'));
});

check('the same scalar under a different owner is not globally suppressed', () => {
  const correct = '12° belongs to XYZ, not QRS; QRS ≈ 42°.';
  const v = guardVerdict(transferCart, 'applies_inverse_sine', `${STOCK_EN}\n\nKeep going.`, correct);
  assert.equal(v.allow, true, `renamed correct ownership was suppressed: ${JSON.stringify(v.failures)}`);
  assert.deepEqual(misconceptionWrongClaimTriggers('12°'), [], 'a bare scalar must have no global owner');
});

console.log(`\nSTOCK PRAISE GUARD: GREEN (${checks} checks; source ownership + S3/S4/FR transfer)`);
