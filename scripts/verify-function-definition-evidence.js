import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { compileCartridge } from '../lib/cartridge-compiler.js';
import { conceptHasEvidence } from '../lib/concept-evidence.js';
import { independentEvidenceText } from '../lib/evidence-provenance.js';

const sourceCart = JSON.parse(readFileSync('data/cartridges/sec3/s3q15_water_tank.json', 'utf8'));
const cart = structuredClone(sourceCart);
const node = cart.concepts.writes_linear_rule;
const expressionSpec = node.evidence_validations.find(spec => spec.type === 'expression_equivalence');
expressionSpec.function_binding = { name: 'V', argument: 't' };

let checks = 0;
function check(name, run) {
  run();
  checks += 1;
  console.log(`  ok  ${name}`);
}

console.log('1. DECLARED FUNCTION DEFINITION');
check('compiler accepts an explicit function binding', () => {
  assert.doesNotThrow(() => compileCartridge(cart, { source: 'fixture:function-binding', strict: true }));
});
check('declared function definition supplies the existing expression evidence', () => {
  assert.equal(conceptHasEvidence(node, 'V(t) = 15000 - 10t', 'en'), true);
});
check('existing bare expression evidence remains accepted', () => {
  assert.equal(conceptHasEvidence(node, '15000 - 10t', 'en'), true);
});

console.log('\n2. OWNERSHIP AND MATHEMATICAL NEGATIVES');
for (const [name, message] of [
  ['wrong coefficient', 'V(t) = 15000 - 9t'],
  ['extra variable', 'V(t) = 15000 - 10t + x'],
  ['false equality chain', 'V(t) = 15000 - 10t = 15000 - 9t'],
  ['wrong function name', 'W(t) = 15000 - 10t'],
  ['wrong function argument', 'V(x) = 15000 - 10x'],
]) {
  check(name, () => assert.equal(conceptHasEvidence(node, message, 'en'), false));
}
check('an undeclared function wrapper is not stripped', () => {
  const unbound = structuredClone(node);
  delete unbound.evidence_validations.find(spec => spec.type === 'expression_equivalence').function_binding;
  assert.equal(conceptHasEvidence(unbound, 'V(t) = 15000 - 10t', 'en'), false);
});

console.log('\n3. PROVENANCE BOUNDARY');
check('quoted, unadopted function work is not learner evidence', () => {
  const history = [{ role: 'assistant', content: 'Work independently and state your own rule.' }];
  const message = 'The note says "V(t) = 15000 - 10t". Is that the target?';
  const independent = independentEvidenceText(node, message, history, 'en', { learnerCandidate: true });
  assert.equal(conceptHasEvidence(node, independent, 'en'), false);
});
check('copied tutor function work remains unavailable', () => {
  const supplied = 'V(t) = 15000 - 10t';
  const history = [{ role: 'assistant', content: `The rule is ${supplied}.` }];
  const independent = independentEvidenceText(node, supplied, history, 'en', { learnerCandidate: true });
  assert.equal(conceptHasEvidence(node, independent, 'en'), false);
});

console.log('\n4. TRANSFER AND COMPILE-TIME REJECTION');
check('arbitrary declared function and variable transfer', () => {
  const transfer = {
    evidence_validations: [{
      type: 'expression_equivalence',
      expected: '3 + 4s',
      variables: ['s'],
      function_binding: { name: 'height', argument: 's' },
    }],
  };
  assert.equal(conceptHasEvidence(transfer, 'height(s) = 4s + 3', 'en'), true);
  assert.equal(conceptHasEvidence(transfer, 'depth(s) = 4s + 3', 'en'), false);
});
for (const [name, mutate, pattern] of [
  ['missing argument', binding => { delete binding.argument; }, /exactly name and argument/],
  ['foreign argument', binding => { binding.argument = 'x'; }, /argument must name one/],
  ['invalid function name', binding => { binding.name = 'V(t)'; }, /algebraic identifiers/],
  ['extra field', binding => { binding.alias = 'volume'; }, /exactly name and argument/],
]) {
  check(`compiler rejects ${name}`, () => {
    const invalid = structuredClone(cart);
    const binding = invalid.concepts.writes_linear_rule.evidence_validations
      .find(spec => spec.type === 'expression_equivalence').function_binding;
    mutate(binding);
    for (const strict of [false, true]) {
      assert.throws(() => compileCartridge(invalid, { source: `fixture:${name}`, strict }), pattern);
    }
  });
}
check('compiler rejects function binding on another validator type', () => {
  const invalid = structuredClone(cart);
  invalid.concepts.writes_linear_rule.evidence_validations[0].function_binding = { name: 'V', argument: 'x' };
  for (const strict of [false, true]) {
    assert.throws(() => compileCartridge(invalid, { source: 'fixture:wrong-validator', strict }), /only for expression_equivalence/);
  }
});

console.log(`\nFUNCTION DEFINITION EVIDENCE: GREEN (${checks} checks)`);
