import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { assessLearnerMathTurn } from '../lib/learner-math-assessment.js';

const cart = JSON.parse(await readFile(new URL('../data/cartridges/sec3/s3q02_polynomial_expansion.json', import.meta.url), 'utf8'));
const productRoute = cart.solution_routes.find(item => item.id === 'product_then_square');
const routeDecl = (route = productRoute) => ({ id: route.id, source_id: `solution_routes.${route.id}.source_expression`,
  source_expression: route.source_expression, variables: route.variables, requirements: route.evidence_requirements });
const history = [{ role: 'assistant', content: 'Problem: find (4x−1)²(3x−2)².' }];
const evaluate = (message, declarations = [routeDecl()], options = {}) => assessLearnerMathTurn({ message,
  history: options.history ?? history, turn: options.turn ?? 1, locale: options.locale ?? 'en', declarations });
const errors = result => result.claims.filter(claim => result.observed_errors.includes(claim.id));
const onlyError = result => { assert.equal(errors(result).length, 1); return errors(result)[0]; };
const noErrors = (name, result) => assert.equal(result.observed_errors.length, 0, `${name} must not be a learner error`);
const freezeTree = value => { assert.ok(Object.isFrozen(value)); if (value && typeof value === 'object') Object.values(value).forEach(freezeTree); };

// Exact retained transcript from the R4 evidence record.
const retained = 'I used U²V² = (UV)² here. (4x−1)(3x−2) = 12x²−11x+2, so the given expression is (12x²−11x+2)². Squaring it gives 144x⁴−264x³+169x²+44x+4; I get +44x for the x term. Is that right?';
const retainedCopy = retained;
const exact = evaluate(retained);
const exactError = onlyError(exact);
assert.equal(retained, retainedCopy, 'assessment must not mutate raw message');
assert.equal(exactError.raw_span, '144x⁴−264x³+169x²+44x+4');
assert.equal(retained.slice(exactError.raw_start, exactError.raw_end), exactError.raw_span, 'offsets address exact raw payload');
assert.equal(exactError.ownership, 'whole_result');
assert.equal(exactError.provenance, 'independent');
assert.equal(exactError.syntax, 'supported');
assert.equal(exactError.assessment, 'contradicted');
assert.deepEqual(exactError.witness, { variable_values: { x: 1 }, claimed_value: 97, source_value: 9 });
assert.equal(exactError.antecedent_claim_ids.length, 1, 'operation must link to unique verified product antecedent');
assert.ok(exact.claims.some(claim => claim.assessment === 'validated' && claim.ownership === 'whole_result'), 'given-expression assignment should retain positive source-equivalent evidence');
assert.ok(exact.claims.some(claim => claim.ownership === 'component' && claim.assessment === 'unknown'), 'x-term restatement remains component-only');
freezeTree(exact);

const falseEquality = evaluate('(4x−1)²(3x−2)² = 144x⁴−264x³+169x²+44x+4.');
assert.equal(onlyError(falseEquality).raw_span, '144x⁴−264x³+169x²+44x+4', 'source-owned false equality must be assessed despite equation being false');
const reversed = evaluate('144x⁴−264x³+169x²+44x+4 = (4x−1)²(3x−2)².');
assert.equal(onlyError(reversed).raw_span, '144x⁴−264x³+169x²+44x+4', 'reversed equality assesses its non-source side');
noErrors('correct direct result', evaluate('(4x−1)²(3x−2)² = 144x⁴−264x³+169x²−44x+4.'));
noErrors('correct equalities and valid intermediate', evaluate('(4x−1)(3x−2)=12x²−11x+2.'));
noErrors('component only', evaluate('I get +44x for the x term.'));
noErrors('different but correct route notation', evaluate('((4*x-1)*(3*x-2))^2 = 144*x^4-264*x^3+169*x^2-44*x+4.'));

// Held-out different givens: verify both equality truth outcomes, not just error counts.
const heldoutRoute = { id: 'heldout_y', source_expression: '(2y+3)^2*(y-4)^2', variables: ['y'],
  evidence_requirements: [{ required_form: 'expanded' }] };
const heldout = routeDecl(heldoutRoute);
const heldoutCorrect = evaluate('(2y+3)^2*(y-4)^2 = 4y^4-20y^3-23y^2+120y+144.', [heldout]);
noErrors('held-out correct', heldoutCorrect);
assert.ok(heldoutCorrect.claims.some(claim => claim.assessment === 'validated' && claim.ownership === 'whole_result'));
const heldoutWrong = evaluate('(2y+3)^2*(y-4)^2 = 4y^4+20y^3-23y^2+120y+144.', [heldout]);
assert.deepEqual(onlyError(heldoutWrong).witness, { variable_values: { y: 1 }, claimed_value: 265, source_value: 225 });

// A valid intermediate is not whole-result ownership merely because it is a polynomial.
noErrors('intermediate equality', evaluate('(4x−1)(3x−2) = 12x²−11x+2.'));
noErrors('quoted false statement', evaluate('“(4x−1)²(3x−2)² = 144x⁴−264x³+169x²+44x+4.”'));
noErrors('hypothetical false statement', evaluate('If (4x−1)²(3x−2)² = 144x⁴−264x³+169x²+44x+4, what follows?'));
noErrors('question only', evaluate('Is (4x−1)²(3x−2)² = 144x⁴−264x³+169x²+44x+4?'));

// Unequal exponent: the route's actual source form is distinct from (UV)^2.
const unequal = { id: 'unequal', source_expression: '(4x-1)^2*(3x-2)^3', variables: ['x'], evidence_requirements: [{ required_form: 'expanded' }] };
const unequalSourceEq = evaluate('(4x-1)^2*(3x-2)^3 = (12x^2-11x+2)^2.', [routeDecl(unequal)]);
assert.equal(onlyError(unequalSourceEq).ownership, 'whole_result');
noErrors('ambiguous operation frame is unowned', evaluate('The product is 12x^2-11x+2. The other product is (4x-1)(3x-2). Squaring it gives 144x^4-264x^3+169x^2+44x+4.'));
noErrors('reversed antecedent is unowned', evaluate('Squaring it gives 144x^4-264x^3+169x^2+44x+4. The product is 12x^2-11x+2.'));

for (const text of [
  'foobar(x) + 3 = 8.',
  '(4x−1)²(3x−2)² = 144x⁴+foobar(x)+4.',
  'The given expression is mystery(x) + 2.',
  'There is prose before parentheses (4x−1), with unsupportedTail(x) after it.',
]) {
  const result = evaluate(text);
  noErrors('unsupported whole payload', result);
  assert.ok(result.claims.some(claim => claim.syntax === 'unsupported' && claim.raw_span.includes('(')), `unsupported syntax must remain visible: ${text}`);
}

const sourceCopied = evaluate('(4x−1)²(3x−2)² = 144x⁴−264x³+169x²+44x+4.', [routeDecl()], {
  history: [...history, { role: 'assistant', content: '(4x−1)²(3x−2)²' }],
});
assert.ok(errors(sourceCopied).length === 1, 'copied problem source can bind a learner result');
noErrors('tutor-copied result', evaluate('(4x−1)²(3x−2)² = 144x⁴−264x³+169x²+44x+4.', [routeDecl()], {
  history: [...history, { role: 'assistant', content: '144x⁴−264x³+169x²+44x+4' }],
}));

const otherTurn = evaluate('(4x−1)²(3x−2)² = 144x⁴−264x³+169x²+44x+4.', [routeDecl()], { turn: 2 });
assert.notEqual(onlyError(otherTurn).id, onlyError(falseEquality).id, 'claim identity binds turn and span');
const changedSource = routeDecl({ ...productRoute, source_expression: '(4x-1)^2*(3x-2)^2+1' });
const changed = evaluate('(4x-1)^2*(3x-2)^2 = 144x^4-264x^3+169x^2+44x+4.', [changedSource]);
assert.notEqual(onlyError(changed).source_sha256, onlyError(falseEquality).source_sha256, 'source identity hash changes with declaration');

console.log(JSON.stringify({ verifier: 'learner-math-assessment-revision-b', cases: 24, status: 'PASS' }));
