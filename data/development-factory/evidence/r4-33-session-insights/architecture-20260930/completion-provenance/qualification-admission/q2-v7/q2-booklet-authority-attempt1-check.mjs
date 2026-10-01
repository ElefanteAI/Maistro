import assert from 'node:assert/strict';
import fs from 'node:fs';
import { getNextBlockedConcept } from '../../../../../../../../lib/session-progress.js';
import { buildTutorPrompt } from '../../../../../../../../lib/tutor-prompt.js';

const cart = JSON.parse(fs.readFileSync(
  '../../../../../../../../data/cartridges/sec3/s3q02_polynomial_expansion.json', 'utf8',
));
const states = Object.fromEntries(cart.concept_order.map(id => [id, 'BLOCKED']));
states.expands_first_square = 'LIT';
states.expands_second_square = 'LIT';
const session = { conceptStates: states, history: [], litCount: 2, totalConcepts: 5 };

assert.equal(getNextBlockedConcept(cart, session)[0], 'collects_like_terms');
assert.equal(session.conceptStates.multiplies_binomials, 'BLOCKED');

const renamed = {
  problem_contract: {},
  concept_order: ['renamed_a', 'renamed_b', 'unbound_c'],
  concepts: { renamed_a: {}, renamed_b: {}, unbound_c: {} },
  solution_path_bindings: { renamed_a: [0], renamed_b: [1] },
};
const renamedState = {
  conceptStates: { renamed_a: 'LIT', renamed_b: 'BLOCKED', unbound_c: 'BLOCKED' },
};
assert.equal(getNextBlockedConcept(renamed, renamedState)[0], 'renamed_b');
assert.equal(renamedState.conceptStates.unbound_c, 'BLOCKED');

const emptyBindings = {
  concept_order: ['old_a', 'old_ext'],
  concepts: { old_a: {}, old_ext: {} },
  solution_path_bindings: {},
};
assert.equal(getNextBlockedConcept(emptyBindings, {
  conceptStates: { old_a: 'LIT', old_ext: 'BLOCKED' },
})[0], 'old_ext');

const legacy = structuredClone(cart);
delete legacy.solution_path_bindings;
const legacyPrompt = buildTutorPrompt(legacy, session, 'en', 'expands_first_square', {
  latestMessage: 'Can I multiply the binomials first?', openConcern: true,
});
assert.match(legacyPrompt, /Follow the learner's valid route instead of requiring the canonical method/);
assert.doesNotMatch(legacyPrompt, /For this source-bound booklet task/);

const prompt = buildTutorPrompt(cart, session, 'en', 'collects_like_terms', {
  latestMessage: 'Can I multiply the binomials first?',
  openConcern: true,
  mathAssessment: { claims: [] },
});
assert.match(prompt, /teach through the bound source steps/);
assert.match(prompt, /The booklet writes each squared bracket as a repeated product/);
assert.match(prompt, /Unknown or hypothetical work is neither an error nor demonstrated work/);
assert.doesNotMatch(prompt, /If you multiply the original binomials first/);
assert.doesNotMatch(prompt, /what are both cross-products/);

console.log(JSON.stringify({
  result: 'PASS',
  checks: [
    'source selector',
    'extension evidence state retained',
    'renamed IDs',
    'empty binding legacy selector',
    'legacy wording',
    'bound source support',
    'unknown/hypothetical policy',
    'extension teaching invitation omitted',
  ],
  nextStep: getNextBlockedConcept(cart, session)[0],
  promptChars: prompt.length,
}, null, 2));
