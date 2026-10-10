import assert from 'node:assert/strict';
import fs from 'node:fs';
import { compileCartridge } from '../lib/cartridge-compiler.js';
import { conceptHasEvidence } from '../lib/concept-evidence.js';
import { quantityComparisonEvidence, quantityComparisonSpecError } from '../lib/quantity-comparison-evidence.js';

const q1 = JSON.parse(fs.readFileSync(new URL('../data/cartridges/sec3/s3q01_statistics_distribution.json', import.meta.url)));
compileCartridge(q1, { source: 'verify:quantity-comparison-q1', strict: true });

const q1Node = q1.concepts.checks_mean_median;
const q1Spec = q1Node.evidence_validations[0];
const q1Cases = [
  ['mean=15.6; median=15; they are different', true],
  ['Mean is 15.6 and median is 15. They are not equal.', true],
  ['Mean and median are not the same: mean=15.6, median=15', true],
  ['Median=15, mean=15.6; these two differ.', true],
  ['15.6 ≠ 15; mean=15.6; median=15', true],
  ['15.6 = 15; mean=15.6; median=15', false],
  ['mean=15.6; median=15; they are the same', false],
  ['mean=15.6; median=15; they are different and equal', false],
  ['mean=16; median=15; they are different', false],
  ['mean=15.6; median=14; they are different', false],
  ['mean=15.6; median=15', false],
  ['mean and median are different', false],
  ['If mean=15.6 and median=15, they are different', false],
  ['“mean=15.6; median=15; they are different”', false],
  ['The mean is 15.6 and median is 15; the mode is different.', false],
  ['the averages are separated by 0.6', false],
  ['La moyenne est 15,6 et la médiane est 15; elles sont différentes.', true],
  ['La moyenne est 15,6 et la médiane est 15; elles sont égales.', false],
];
for (const [message, expected] of q1Cases) {
  assert.equal(
    conceptHasEvidence(q1Node, message, 'en', { cart: q1, conceptId: 'checks_mean_median' }),
    expected,
    `Q1 comparison: ${message}`,
  );
}

const q1CoreCases = [
  ['checks_mode', 'The mode is 15.', true],
  ['checks_mode', 'The mode is 14.', false],
  ['checks_mode', 'The mode is the value that appears most often.', false],
  ['computes_mean_sum', 'The sum of all 15 values is 234.', true],
  ['computes_mean_sum', 'The sum is 244.', false],
  ['checks_iqr', 'Q1 = 14, Q3 = 18, so IQR = 18 - 14 = 4.', true],
  ['checks_iqr', 'Q1 = 18, Q3 = 14, so IQR = 18 - 14 = 4.', false],
  ['checks_iqr', 'C is false.', false],
  ['checks_range', 'Range = 20 - 10 = 10.', true],
  ['checks_range', 'Range = 20 - 10 = 9.', false],
  ['checks_range', 'The range is 10.', false],
  ['identifies_answer', 'The answer is D.', true],
  ['identifies_answer', 'The answer is C.', false],
];
for (const [conceptId, message, expected] of q1CoreCases) {
  const node = q1.concepts[conceptId];
  assert.equal(conceptHasEvidence(node, message, 'en', { cart: q1, conceptId }), expected, `Q1 ${conceptId}: ${message}`);
}

const heldOut = {
  type: 'quantity_comparison',
  left: { aliases: ['score A', 'note A'], expected: 12 },
  right: { aliases: ['score B', 'note B'], expected: 5 },
  relation: 'greater_than',
};
assert.equal(quantityComparisonSpecError(heldOut), null);
for (const [message, expected] of [
  ['score A = 12 and score B = 5; score A is greater than score B', true],
  ['score B = 5 and score A = 12; 12 > 5', true],
  ['12 is greater than 5; score A=12; score B=5', true],
  ['score A = 12 and score B = 5; score A is less than score B', false],
  ['score A = 12 and score B = 4; A is greater than B', false],
  ['score A = 12 and score B = 5', false],
  ['score A and score B seem different', false],
  ['If score A were 12 and score B were 5, score A would be greater', false],
  ['“score A = 12 and score B = 5; score A is greater than score B”', false],
  ['score A = 12, score B = 5; score C is greater than both', false],
]) {
  assert.equal(quantityComparisonEvidence(message, heldOut), expected, `held-out comparison: ${message}`);
}

assert.match(quantityComparisonSpecError({ ...heldOut, relation: 'equal' }), /contradicts its expected values/);
assert.match(quantityComparisonSpecError({ ...heldOut, extra: true }), /unknown field/);
assert.match(quantityComparisonSpecError({
  ...heldOut,
  right: { aliases: ['score A'], expected: 5 },
}), /aliases must be distinct/);

const invalidQ1 = structuredClone(q1);
invalidQ1.concepts.checks_mean_median.evidence_validations[0].relation = 'equal';
assert.throws(() => compileCartridge(invalidQ1, { source: 'verify:invalid-quantity-comparison-q1', strict: true }), /contradicts its expected values/);

assert.deepEqual(q1.concept_order, [
  'checks_mode', 'computes_mean_sum', 'checks_mean_median', 'checks_iqr', 'checks_range', 'identifies_answer',
]);
assert.deepEqual(q1.concepts.checks_iqr.depends_on, []);
assert.deepEqual(q1.concepts.checks_range.depends_on, []);
assert.equal(q1.concepts.checks_mean_median.depends_on.includes('computes_mean_sum'), true);
assert.deepEqual(q1.concepts.identifies_answer.depends_on, [
  'checks_mode', 'checks_mean_median', 'checks_iqr', 'checks_range',
]);
assert.equal(q1.conversation_anchors.clarification_responses.mean.fr,
  'La moyenne est la somme de toutes les valeurs divisée par leur nombre.');
assert.equal(Object.hasOwn(q1.concepts.identifies_answer, 'auto_celebrate'), false);
// The cartridge restored the typed answer-choice declaration; compilation
// must preserve it for the tutor claim guard's answer validation.
assert.equal(q1.concepts.identifies_answer.validation_pattern, '\\b[Dd]\\b');

console.log(`QUANTITY COMPARISON: GREEN (${q1Cases.length + q1CoreCases.length + 10} positive/negative and held-out controls; Q1 ${q1.cartridge_version})`);
