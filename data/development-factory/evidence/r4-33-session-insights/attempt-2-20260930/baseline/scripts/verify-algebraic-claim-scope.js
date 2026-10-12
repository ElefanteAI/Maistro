import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { expressionEquivalentEvidence, hasFalseNumericEquality } from '../lib/algebraic-equivalence.js';
import { conceptHasEvidence } from '../lib/concept-evidence.js';
import { independentEvidenceText, isTutorSuppliedEcho } from '../lib/evidence-provenance.js';
import { evaluateTutorClaims } from '../lib/tutor-claim-guard.js';

const cart = JSON.parse(readFileSync('data/cartridges/sec3/s3q02_polynomial_expansion.json', 'utf8'));
const lesson = JSON.parse(readFileSync(
  'data/benchmarks/lessons/s3q02_challenger_2026-09-12T19-56-23-394Z.json',
  'utf8',
));
const firstSquare = cart.concepts.expands_first_square;

let checks = 0;
function check(name, run) {
  run();
  checks += 1;
  console.log(`  ok  ${name}`);
}

function expressionNode(expected, variable) {
  return {
    evidence_validations: [{
      type: 'expression_equivalence', expected, variables: [variable], required_form: 'expanded',
    }],
  };
}

console.log('1. OBSERVED MIXED-CLAIM FAILURE');

check('saved T1 retains its independently correct first-square assertion', () => {
  const message = lesson.turns[0].submitted_message;
  const history = [{ role: 'assistant', content: lesson.start.attempt.json.response }];
  const independent = independentEvidenceText(firstSquare, message, history, 'en', { learnerCandidate: true });
  assert.equal(conceptHasEvidence(firstSquare, independent, 'en', {
    cart, conceptId: 'expands_first_square',
  }), true);
});

console.log('\n2. TRANSFER AND NOTATION');

for (const [name, node, message] of [
  [
    'held-out English coefficients and variables',
    expressionNode('10*y^2-7*y+1', 'y'),
    '(5y - 1)(2y - 1) = 10y² - 7y + 1. Since [u²v²] = (uv)², can I group the original factors first?',
  ],
  [
    'held-out French coefficients and variables',
    expressionNode('12*z^2-16*z-3', 'z'),
    '(6z + 1)(2z - 3) = 12z² - 16z - 3. Puisque [p²q²] = (pq)², est-ce que cette route est valide?',
  ],
  [
    'square brackets remain ordinary algebraic grouping',
    expressionNode('10*y^2-7*y+1', 'y'),
    '[(5y - 1)(2y - 1)] = [10y² - 7y + 1].',
  ],
]) {
  check(name, () => assert.equal(conceptHasEvidence(node, message, 'en'), true));
}

console.log('\n3. FALSE AND UNKNOWN CLAIMS');

const yNode = expressionNode('10*y^2-7*y+1', 'y');
for (const [name, message] of [
  [
    'a separate false target assertion still vetoes a correct one',
    '(5y - 1)(2y - 1) = 10y² - 7y + 1; y² = y² + 1.',
  ],
  [
    'a false target equality chain cannot keep its correct prefix',
    '(5y - 1)(2y - 1) = 10y² - 7y + 1 = 10y² - 6y + 1.',
  ],
  [
    'unsupported target syntax cannot be truncated to a correct prefix',
    '(5y - 1)(2y - 1) = 10y² - 7y + 1; y = 3 + unknownTerm.',
  ],
]) {
  check(name, () => assert.equal(conceptHasEvidence(yNode, message, 'en'), false));
}

check('unsupported foreign-only notation is not evidence', () => {
  assert.equal(expressionEquivalentEvidence('[u²v²] = (uv)²', yNode.evidence_validations[0]), false);
});

console.log('\n4. PROVENANCE CONTROLS');

console.log('\n4a. TUTOR-SUPPLIED FACTOR CLAIMS');
const savedReplay = JSON.parse(readFileSync(
  'data/benchmarks/bank-recordings/expert-preview-local-gemma4-20260924-a8/s3q02_saved_replay.json', 'utf8',
));
const claimCodes = (reply, sourceCart = cart) => evaluateTutorClaims(reply, {
  cart: sourceCart, activeStepId: 'expands_first_square', session: { conceptStates: {} },
  studentMessage: 'Where do the middle terms come from?', locale: 'en',
}).failures.map(failure => failure.code);
check('saved packaged T4 false factor is rejected before delivery', () => {
  assert.ok(claimCodes(savedReplay.turns[3].tutor).includes('unsupported_algebraic_factor_claim'));
});
check('valid alternative route remains available', () => {
  assert.ok(!claimCodes('When you multiply (12x² - 11x + 2) by (12x² - 11x + 2), which terms yield x³?')
    .includes('unsupported_algebraic_factor_claim'));
});
check('an independent lower-degree teaching example is not misread as the original problem', () => {
  assert.ok(!claimCodes('For a separate example, when you multiply (x - 3) by (x - 3), the two cross products are both -3x.')
    .includes('unsupported_algebraic_factor_claim'));
  assert.ok(claimCodes('For the original expression, multiply (x - 3) by (x - 3) to get its factors.')
    .includes('unsupported_algebraic_factor_claim'));
});
check('quoting a learner error to correct it is not a tutor claim', () => {
  assert.ok(!claimCodes('Your earlier line "When you multiply (16x² - 8x + 1) by (9x² - 4x - 6x + 8)" is incorrect.')
    .includes('unsupported_algebraic_factor_claim'));
});
check('the contract transfers to a different variable and source expression', () => {
  const transfer = { ...cart, solution_routes: [{ source_expression: '(2*y+1)^2*(y-3)^2', variables: ['y'] }] };
  assert.ok(claimCodes('When you multiply (4y² + 4y + 1) by (y² - 6y + 8), combine like terms.', transfer)
    .includes('unsupported_algebraic_factor_claim'));
  assert.ok(!claimCodes('When you multiply (4y² + 4y + 1) by (y² - 6y + 9), combine like terms.', transfer)
    .includes('unsupported_algebraic_factor_claim'));
});

const valid = '(5y - 1)(2y - 1) = 10y² - 7y + 1';
check('quoted work is not learner evidence', () => {
  const history = [{ role: 'assistant', content: 'Work independently and explain your result.' }];
  const independent = independentEvidenceText(yNode, `The note says "${valid}". Is that the target?`, history, 'en', {
    learnerCandidate: true,
  });
  assert.equal(conceptHasEvidence(yNode, independent, 'en'), false);
});

check('a quoted wrong claim does not erase an independently stated correction', () => {
  const history = [{ role: 'assistant', content: 'Check the expansion and explain your correction.' }];
  const message = `The note says "(5y - 1)(2y - 1) = 10y² - 6y + 1". My correction is ${valid}. Does that resolve it?`;
  const independent = independentEvidenceText(yNode, message, history, 'en', { learnerCandidate: true });
  assert.equal(conceptHasEvidence(yNode, independent, 'en'), true);
});

check('negated work is not learner evidence', () => {
  assert.equal(conceptHasEvidence(yNode, `${valid} is not correct.`, 'en'), false);
});

check('copied tutor work remains unavailable as learner evidence', () => {
  const history = [{ role: 'assistant', content: `The expansion is ${valid}.` }];
  const independent = independentEvidenceText(yNode, valid, history, 'en', { learnerCandidate: true });
  assert.equal(conceptHasEvidence(yNode, independent, 'en'), false);
  assert.equal(isTutorSuppliedEcho(yNode, valid, history, 'en'), true);
});

for (const [name, message] of [
  ['inline-code false arithmetic remains visible to tutor guards', 'Check `64/9 + 9 = 73/9`.'],
  ['quoted false arithmetic remains visible to tutor guards', 'Check "64/9 + 9 = 73/9".'],
]) {
  check(name, () => assert.equal(hasFalseNumericEquality(message), true));
}

check('correct inline-code arithmetic remains legal', () => {
  assert.equal(hasFalseNumericEquality('Check `64/9 + 9 = 145/9`.'), false);
});

check('explicit square-root arithmetic is checked even after a named quantity', () => {
  assert.equal(hasFalseNumericEquality('DP = sqrt(5329 - 1217) ≈ 63.60 cm.'), true);
  assert.equal(hasFalseNumericEquality('DP = sqrt(5329 - 1217.3) ≈ 64.12 cm.'), false);
});

check('unknown trigonometric functions stay outside numeric-only equality checking', () => {
  assert.equal(hasFalseNumericEquality('BD = 2AB cos(45°).'), false);
});

console.log(`\nALGEBRAIC CLAIM SCOPE: GREEN (${checks} checks)`);
for (const prefix of ["That's", 'That’s', 'The student’s result is']) {
  check('prose apostrophe remains inside its word, not a foreign variable', () => {
    assert.equal(conceptHasEvidence(expressionNode('4*y^2-12*y+9', 'y'), `${prefix} 4y²−12y+9.`, 'en'), true);
    assert.equal(conceptHasEvidence(expressionNode('4*y^2-12*y+9', 'y'), `${prefix} s + 4y²−12y+9.`, 'en'), false);
  });
}
