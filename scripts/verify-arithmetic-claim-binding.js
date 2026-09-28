import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { arithmeticRelationEvidence } from '../lib/arithmetic-relation-evidence.js';
import { numericResultAssertionStatus } from '../lib/numeric-result-evidence.js';
import { conceptHasEvidence } from '../lib/concept-evidence.js';
import { assessSolutionCompletion } from '../lib/solution-completion.js';
import { buildInitialSession } from '../lib/session-fixture.js';
import { compileCartridge } from '../lib/cartridge-compiler.js';
import { findRelevantStepAttempt } from '../lib/step-attempt.js';
import { redactPreMasteryLeakage } from '../lib/leakage-redaction.js';
import { evaluateTutorReply } from '../lib/tutor-math-guard.js';

const read = file => JSON.parse(readFileSync(file, 'utf8'));
const cart = read('data/cartridges/sec3/s3q15_water_tank.json');
const cosineCart = read('data/cartridges/sec4/s4q11_cosine_law.json');
const fixtures = read('scripts/fixtures/arithmetic-claim-binding.json');
const original = fixtures.original;
const geometry = read('data/cartridges/sec4/s4q17_trapezoid_area.json');
const geometryWork = fixtures.geometryConcern;
const triangle = read('data/cartridges/sec4/s4q11_cosine_law.json');
const triangleReplay = read('data/benchmarks/bank-recordings/expert-preview-local-gemma4-20260925-b3-live/s4q11_challenger.json');
const mixedGeometryWork = 'AB = 86 cos 55° ≈ 49.328, AF = BF = 34.879, FD = sqrt(5329 - 1216.5) ≈ 64.129, so BD = 64.129 - 34.879 = 29.250. Then h = 29.250 sin 45° ≈ 20.683, BC = 86 sin 55° ≈ 70.447, and area = ½(90 + 70.447)(20.683) ≈ ½(160.447)(20.683) ≈ 1659 cm².';
const spec = cart.concepts.finds_water_at_6h.evidence_validations[0];
let checks = 0;
const check = (name, fn) => { fn(); checks++; console.log(`ok ${name}`); };
check('complete named-side cosine-law work is credited as a valid direct route, while a wrong denominator is not', () => {
  const replay = read('data/benchmarks/bank-recordings/expert-preview-local-gemma4-20260925-b5-live/s4q11_challenger.json');
  const work = replay.turns[0].submitted_message;
  for (const id of ['writes_cosine_law', 'substitutes_values', 'isolates_cos_a']) {
    assert.equal(conceptHasEvidence(cosineCart.concepts[id], work, 'en', { cart: cosineCart, conceptId: id }), true, `${id} should recognize the learner's complete valid solution`);
  }
  assert.equal(conceptHasEvidence(cosineCart.concepts.applies_inverse_cosine, work, 'en', { cart: cosineCart, conceptId: 'applies_inverse_cosine' }), false,
    'mentioning inverse cosine without evaluating it must not count as completed calculation');
  assert.equal(conceptHasEvidence(cosineCart.concepts.rounds_answer, work, 'en', { cart: cosineCart, conceptId: 'rounds_answer' }), false,
    'a rounding instruction without a rounded result must not count as a completed answer');
  const wrong = work.replace('(2·AB·AC)', '(2·AB·BC)').replace('(2·7·15)', '(2·7·9)');
  assert.equal(conceptHasEvidence(cosineCart.concepts.writes_cosine_law, wrong, 'en', { cart: cosineCart, conceptId: 'writes_cosine_law' }), false,
    'a denominator using the wrong side must not earn direct-route evidence');
});
check('live mixed answer-plus-question keeps the learner\'s mathematically complete work available for Tutor evidence', () => {
  const replay = read('data/benchmarks/bank-recordings/expert-preview-local-gemma4-20260925-b8-live/s4q11_challenger.json');
  const work = replay.turns[0].submitted_message;
  for (const id of ['understands_goal', 'writes_cosine_law', 'substitutes_values', 'isolates_cos_a',
    'applies_inverse_cosine', 'rounds_answer']) {
    assert.equal(conceptHasEvidence(cosineCart.concepts[id], work, 'en', { cart: cosineCart, conceptId: id }), true,
      `${id} should recognize the independently demonstrated part of the mixed turn`);
  }
  assert.equal(conceptHasEvidence(cosineCart.concepts.writes_cosine_law,
    work.replace('(2 · 7 · 15)', '(2 · 7 · 9)'), 'en', { cart: cosineCart, conceptId: 'writes_cosine_law' }), false,
  'the parallel wrong-side substitution must not gain credit from the correct symbolic formula');
});
check('standard LaTeX angle notation in a correct cosine-law setup is recognized without claiming the result', () => {
  const replay = read('data/benchmarks/bank-recordings/expert-preview-local-gemma4-20260925-b6-live/s4q11_challenger.json');
  const work = replay.turns[1].submitted_message;
  assert.equal(conceptHasEvidence(cosineCart.concepts.writes_cosine_law, work, 'en', { cart: cosineCart, conceptId: 'writes_cosine_law' }), true);
  assert.equal(conceptHasEvidence(cosineCart.concepts.substitutes_values, work, 'en', { cart: cosineCart, conceptId: 'substitutes_values' }), true);
  assert.equal(conceptHasEvidence(cosineCart.concepts.isolates_cos_a, work, 'en', { cart: cosineCart, conceptId: 'isolates_cos_a' }), false,
    'a correct setup without an isolated cosine value must not count as the next calculation');
});
check('final answer contradiction outranks a correct intermediate in the same student turn', () => {
  const lesson = read('data/benchmarks/lessons/s3q15_misconception_2026-09-25T02-28-12-290Z.json');
  const message = lesson.turns[1].submitted_message;
  assert.equal(numericResultAssertionStatus(message, cart.concepts.finds_water_at_6h, 'en'), 'verified');
  assert.equal(numericResultAssertionStatus(message, cart.concepts.finds_total_time, 'en'), 'verified');
  assert.equal(numericResultAssertionStatus(message, cart.concepts.solves_remaining_time, 'en'), 'contradicted');
  assert.equal(numericResultAssertionStatus(message, cart.concepts.states_answer, 'en'), 'contradicted');
  assert.equal(numericResultAssertionStatus('So the answer is 1494 hours.', cart.concepts.states_answer, 'en'), 'verified');
  assert.equal(numericResultAssertionStatus('The printed choice says the answer is 1500 hours.', cart.concepts.states_answer, 'en'), 'missing');
});
check('S4Q11 mixed route question preserves the learner\'s independently checked cosine-law work', () => {
  const message = triangleReplay.turns[5].submitted_message;
  assert.equal(conceptHasEvidence(triangle.concepts.writes_cosine_law, message, 'en', {
    cart: triangle, conceptId: 'writes_cosine_law',
  }), true, 'the direct, source-correct cosine(A) substitution is a valid equivalent form of the law');
  assert.equal(conceptHasEvidence(triangle.concepts.substitutes_values, message, 'en', {
    cart: triangle, conceptId: 'substitutes_values',
  }), true, 'the same derivation binds the given sides to the target angle');
  assert.equal(conceptHasEvidence(triangle.concepts.isolates_cos_a, message, 'en', {
    cart: triangle, conceptId: 'isolates_cos_a',
  }), true, 'the cartridge accepts its exact ratio witness despite surrounding route questions');
});
check('S4Q11 keeps formula, substitution and arithmetic evidence separate', () => {
  const wrongSide = 'The cosine law gives cos(A) = (7² + 15² + 9²)/(2·7·15) = 193/210.';
  assert.equal(conceptHasEvidence(triangle.concepts.writes_cosine_law, wrongSide, 'en', {
    cart: triangle, conceptId: 'writes_cosine_law',
  }), false, 'an incorrect sign is not a valid law setup');
  assert.equal(conceptHasEvidence(triangle.concepts.substitutes_values, wrongSide, 'en', {
    cart: triangle, conceptId: 'substitutes_values',
  }), false, 'correct operands do not excuse the wrong operation');
  const wrongArithmetic = 'cos(A) = (7² + 15² − 9²)/(2·7·15) = 193/211.';
  assert.equal(numericResultAssertionStatus(wrongArithmetic, triangle.concepts.isolates_cos_a, 'en'), 'missing',
    'an incorrect quotient is not independent success');
  assert.equal(conceptHasEvidence(triangle.concepts.isolates_cos_a, wrongArithmetic, 'en', {
    cart: triangle, conceptId: 'isolates_cos_a',
  }), false);
});
const tankReplay = read('data/benchmarks/bank-recordings/expert-preview-local-gemma4-20260924-a10/s3q15_packaged_replay.json');
check('saved tutor false total-time interpretation is a declared contradiction', () => {
  const reply = tankReplay.turns[9].tutor;
  assert.equal(numericResultAssertionStatus(reply, cart.concepts.finds_total_time, 'en'), 'contradicted');
  const guard = evaluateTutorReply(reply, { cart, activeStepId: 'solves_remaining_time',
    session: { conceptStates: {} }, studentMessage: tankReplay.turns[9].student, locale: 'en' });
  assert.ok(guard.failures.some(failure => failure.code === 'wrong_numeric_affirmation'));
});
check('reverse result phrasing admits a correct value but not quotes or questions', () => {
  const node = { numeric_validation: { expected: 42, tolerance: 0,
    required_keywords: { en: ['total distance'], fr: ['distance totale'] } } };
  assert.equal(numericResultAssertionStatus('The calculation of 42 km represents the total distance.', node, 'en'), 'verified');
  assert.equal(numericResultAssertionStatus('The calculation of 43 km represents the total distance.', node, 'en'), 'contradicted');
  assert.equal(numericResultAssertionStatus('The learner wrote "The calculation of 43 km represents the total distance".', node, 'en'), 'missing');
  assert.equal(numericResultAssertionStatus('Does the calculation of 43 km represent the total distance?', node, 'en'), 'missing');
  assert.equal(numericResultAssertionStatus('The calculation of 43 km does not represent the total distance.', node, 'en'), 'missing');
});
check('saved natural work proves water without authored noun alias', () => assert.equal(conceptHasEvidence(cart.concepts.finds_water_at_6h, original), true));
check('a topic word does not prove introductory mathematics', () => assert.equal(conceptHasEvidence(cart.concepts.understands_situation, 'rate'), false));
check('a source-linked rate calculation does prove introductory mathematics', () => assert.equal(conceptHasEvidence(cart.concepts.understands_situation, original), true));
check('saved full work admits route while retaining separate question text', () => {
  assert.equal(assessSolutionCompletion(cart, buildInitialSession(cart), original, 'en')?.route_id, 'remaining_water_arithmetic');
  assert.ok(original.includes('Did I set this up right'));
});
for (const message of ['15000 - 60 = 14940', '15,000 L minus 60 L = 14,940 L', '14 940 litres = 15 000 litres - 60 litres', 'I got 15000 - 60 = 14940, right?', 'volume = 15000 - 60 = 14940']) {
  check(`complete candidate: ${message}`, () => assert.equal(arithmeticRelationEvidence(message, spec), true));
}
check('ordinary "which is" wording preserves the complete quantity witness', () => {
  const message = 'The tank still has 15,000 minus 60, which is 14,940 liters left.';
  assert.equal(arithmeticRelationEvidence(message, spec), true);
  assert.equal(numericResultAssertionStatus(message, cart.concepts.finds_water_at_6h, 'en'), 'verified');
});
check('Unicode thousands separators preserve an otherwise correct mixed answer', () => {
  const message = '15\u202f000 − 60 = 14\u202f940 L left. Then 14\u202f940 ÷ 10 = 1\u202f494 hours. Is that right, or is 10 L/h meant differently?';
  assert.equal(arithmeticRelationEvidence(message, spec), true);
  assert.equal(numericResultAssertionStatus(message, cart.concepts.finds_water_at_6h, 'en'), 'verified');
  assert.equal(assessSolutionCompletion(cart, buildInitialSession(cart), message, 'en')?.route_id, 'remaining_water_arithmetic');
});
for (const message of ['15000 - 60 = 14940 = 4', '15000 - 60 = 14940 + 1', '2 * 15000 - 60 = 14940', '15000 - 60 = 14940x', 'The tutor wrote "15000 - 60 = 14940"', 'It is not true that 15000 - 60 = 14940', 'Why does 15000 - 60 = 14940?', 'If the capacity changed, 15000 - 60 = 14940', '15000 h - 60 h = 14940 h', '15000 - 10 = 14940']) {
  check(`not a complete owned witness: ${message}`, () => assert.equal(arithmeticRelationEvidence(message, spec), false));
}
check('different-domain declaration, not a question branch', () => {
  const node = { numeric_validation: { expected: 14, tolerance: 0, required_keywords: { en: ['unmatched authored label'] } }, evidence_validations: [{ type: 'arithmetic_relation', operator: 'subtract', operands: [20, 6], result: 14, operand_units: ['cm', 'cm'], result_unit: 'cm' }] };
  assert.equal(conceptHasEvidence(node, 'The leftover piece: 20 cm minus 6 cm = 14 cm. Is that right?'), true);
  assert.equal(conceptHasEvidence(node, '20 cm minus 6 cm = 14 cm = 12 cm'), false);
});
check('source-linked time division with rate units', () => assert.equal(conceptHasEvidence(cart.concepts.solves_remaining_time, '14,940 L divided by 10 L/hour = 1,494 hours.'), true));
check('declarations compile', () => assert.ok(compileCartridge(cart, { strict: true })));
check('compiler rejects incorrect authored arithmetic', () => {
  const bad = structuredClone(cart); bad.concepts.finds_water_at_6h.evidence_validations[0].operands[1] = 10;
  assert.throws(() => compileCartridge(bad, { strict: true }), /incorrect arithmetic/);
});
check('compiler rejects incomplete units', () => {
  const bad = structuredClone(cart); delete bad.concepts.finds_water_at_6h.evidence_validations[0].result_unit;
  assert.throws(() => compileCartridge(bad, { strict: true }), /operand_units/);
});
check('computed operand keeps mathematical precedence', () => {
  assert.equal(arithmeticRelationEvidence('15000 minus 10 times 6 = 14940?', spec), true);
  assert.equal(arithmeticRelationEvidence('15000 - 10 + 50 = 14940', spec), false);
});
check('low-engagement saved work is not an invented other-quantity misconception', () => {
  for (const message of fixtures.lowEngagementMessages) {
    const attempt = findRelevantStepAttempt(cart, buildInitialSession(cart), message, 'en', 'understands_situation');
    assert.notEqual(attempt.attempt.level, 'misconception', message);
  }
});
check('asking about a valid arithmetic route is not a numeric misconception', () => {
  const result = findRelevantStepAttempt(cart, buildInitialSession(cart), 'idk cant you just tell me. do i divide 15000 by 10 first', 'en', 'understands_situation');
  assert.notEqual(result.attempt.level, 'misconception');
});
check('verified route results survive redaction without fabricating graph mastery', () => {
  const session = buildInitialSession(cart);
  session.solutionCompletion = assessSolutionCompletion(cart, session, original, 'en');
  const reply = 'Still open: "1494 hours?"';
  assert.equal(redactPreMasteryLeakage(reply, cart, session, 'en'), reply);
  assert.equal(session.litCount, 0);
  const changed = structuredClone(cart);
  changed.concepts.states_answer.evidence_validations[0].operand_units[0] = 'cm';
  assert.notEqual(redactPreMasteryLeakage(reply, changed, session, 'en'), reply, 'changed evidence declaration invalidates the receipt and its redaction permission');
});
check('ambiguous operands do not become an invented wrong result', () => {
  const message = "1494 hours?? that still seems insane. so u're saying 14940 divided by 10 is right and thats the answer? cant you just confirm if im right or not instead of making me do more?";
  const result = findRelevantStepAttempt(cart, buildInitialSession(cart), message, 'en', 'solves_remaining_time');
  assert.notEqual(result.attempt.level, 'misconception');
});
check('R35 multi-quantity geometry work survives accumulated rounding', () => {
  for (const id of ['finds_bc_and_ab', 'finds_height', 'computes_area']) {
    assert.equal(numericResultAssertionStatus(geometryWork, geometry.concepts[id], 'en', {
      diagnosticConditionalConclusion: true,
    }), 'verified', `${id} should be checked against its own declared result`);
  }
  const attempt = findRelevantStepAttempt(geometry, buildInitialSession(geometry), geometryWork, 'en', 'finds_bc_and_ab');
  assert.notEqual(attempt.attempt.level, 'misconception', 'a correct multi-quantity solution must not be routed as a math error');
});
check('R35 mathematical mutation remains a contradiction after rounding is allowed', () => {
  const wrong = 'Area = (70.45 + 90) / 2 * 20.69 = 80.225 + 20.69 ≈ 1659.8 cm²';
  assert.equal(numericResultAssertionStatus(wrong, geometry.concepts.computes_area, 'en'), 'contradicted');
});
check('R36 comma-separated quantities bind independently in one student message', () => {
  for (const id of ['finds_ab', 'finds_bc_and_ab', 'finds_height', 'computes_area']) {
    assert.equal(numericResultAssertionStatus(mixedGeometryWork, geometry.concepts[id], 'en'), 'verified', `${id} must not inherit a sibling quantity's numbers`);
  }
});
check('a symbolic quadratic constant does not contradict a separate correct BD result', () => {
  const message = 'BD² + 49.3√2·BD − 2898.51 ≈ 0 gives BD ≈ 29.3 cm, then h ≈ 20.7 cm.';
  assert.equal(numericResultAssertionStatus(message, geometry.concepts.finds_bd, 'en'), 'verified');
  assert.equal(numericResultAssertionStatus(message.replace('BD ≈ 29.3', 'BD ≈ 40'), geometry.concepts.finds_bd, 'en'), 'contradicted');
});
check('R36 one wrong named result is caught without invalidating correct sibling results', () => {
  const wrong = mixedGeometryWork.replace('≈ 1659 cm²', '≈ 1648 cm²');
  assert.equal(numericResultAssertionStatus(wrong, geometry.concepts.computes_area, 'en'), 'contradicted');
  for (const id of ['finds_ab', 'finds_bc_and_ab', 'finds_height']) {
    assert.equal(numericResultAssertionStatus(wrong, geometry.concepts[id], 'en'), 'verified', `${id} remains independently correct`);
  }
});
const r37ApproximateArea = 'area ≈ (86 sin 55° + 90)/2 × 20.7 ≈ (70.4 + 90)/2 × 20.7 ≈ 1658 cm²';
check('R37 approximate scalar within the cartridge tolerance remains eligible', () => {
  assert.equal(numericResultAssertionStatus('area ≈ 1658 cm²', geometry.concepts.computes_area, 'en'), 'verified');
});
check('R37 area≈ formula chain exposes incorrect displayed arithmetic despite an in-tolerance final scalar', () => {
  assert.equal(numericResultAssertionStatus(r37ApproximateArea, geometry.concepts.computes_area, 'en'), 'contradicted');
  assert.equal(numericResultAssertionStatus(r37ApproximateArea.replace('≈ 1658 cm²', '≈ 1648 cm²'), geometry.concepts.computes_area, 'en'), 'contradicted');
});
console.log(`Arithmetic claim binding: ${checks} checks GREEN`);
