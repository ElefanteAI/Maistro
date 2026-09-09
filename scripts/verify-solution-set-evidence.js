import assert from 'node:assert/strict';
import { solutionSetEvidence } from '../lib/solution-set-evidence.js';

const base = {
  type: 'solution_set',
  variables: ['x', 'y'],
  solutions: [[2, 3], [4, 5]],
  tolerance: 0,
};

const checks = [
  ['ordered coordinate header', '(x, y) = (2, 3) or (4, 5)', base, true],
  ['unordered tuple list', '(x,y) = (4,5) ou (2,3)', base, true],
  ['reversed coordinate header order', '(y, x) = (5, 4) et (3, 2)', base, true],
  ['paired labels', 'x=2, y=3; x=4, y=5', base, true],
  ['reversed labels and pair order', 'y=5, x=4; y=3, x=2', base, true],
  ['French labeled relationship', 'Je pense que y vaut 3 et x vaut 2; y est 5 et x est 4', base, true],
  ['tentative assertion', 'Maybe x=2, y=3; x=4, y=5', base, true],
  ['fractions and constant arithmetic', '(x,y) = (1+1, 9/3) or (8/2, 10/2)', base, true],
  ['arbitrary variable labels', 'width=7/2, height=5; width=9/2, height=6', {
    type: 'solution_set', variables: ['width', 'height'], solutions: [[3.5, 5], [4.5, 6]], tolerances: [0, 0],
  }, true],
  ['semicolon coordinates permit decimal commas', '(x;y)=(2,5;3,5) ou (4,5;5,5)', {
    type: 'solution_set', variables: ['x', 'y'], solutions: [[2.5, 3.5], [4.5, 5.5]], tolerance: 0,
  }, true],
  ['labeled clauses permit decimal commas', 'x=2,5, y=3,5; x=4,5, y=5,5', {
    type: 'solution_set', variables: ['x', 'y'], solutions: [[2.5, 3.5], [4.5, 5.5]], tolerance: 0,
  }, true],
  ['tolerance boundary', 'u=10.5, v=19.75; u=30.5, v=40.25', {
    type: 'solution_set', variables: ['u', 'v'], solutions: [[10, 20], [30, 40]], tolerances: [0.5, 0.25],
  }, true],
  ['injective non-greedy matching', 'x=0.1, y=0; x=-0.1, y=0', {
    type: 'solution_set', variables: ['x', 'y'], solutions: [[0, 0], [0.2, 0]], tolerances: [0.11, 0],
  }, true],
  ['correct but incomplete', '(x,y)=(2,3)', base, false],
  ['extra tuple', '(x,y)=(2,3) or (4,5) or (6,7)', base, false],
  ['Unicode arithmetic suffix is not part of a completed tuple claim', '(x,y)=(2,3) or (4,5)−1', base, false],
  ['a trailing relation is not a completed tuple assertion', '(x,y)=(2,3) or (4,5) != 0', base, false],
  ['malformed tuple', '(x,y)=(2,3) or (4)', base, false],
  ['unlabelled tuples have no authority', '(2,3) or (4,5)', base, false],
  ['comma tuple rejects ambiguous decimal commas', '(x,y)=(2,5,3,5) or (4,5,5,5)', {
    type: 'solution_set', variables: ['x', 'y'], solutions: [[2.5, 3.5], [4.5, 5.5]], tolerance: 0,
  }, false],
  ['swapped pair associations', 'x=2, y=5; x=4, y=3', base, false],
  ['duplicate cannot substitute for missing tuple', 'x=2, y=3; x=1+1, y=6/2', base, false],
  ['greedy-looking duplicate remains invalid', 'x=0.1, y=0; x=0.1, y=0', {
    type: 'solution_set', variables: ['x', 'y'], solutions: [[0, 0], [0.2, 0]], tolerances: [0.11, 0],
  }, false],
  ['contradictory extra assignment', '(x,y)=(2,3) or (4,5). x=9', base, false],
  ['incomplete labeled leftover', 'x=2, y=3; x=4', base, false],
  ['quoted answer is not evidence', 'The tutor said "(x,y)=(2,3) or (4,5)".', base, false],
  ['single-quoted answer is not evidence', "They wrote 'x=2, y=3; x=4, y=5'.", base, false],
  ['code-quoted answer is not evidence', 'The tuple set `(x,y)=(2,3) or (4,5)` was shown.', base, false],
  ['French guillemet quotation is not evidence', 'Le tuteur a écrit «(x,y)=(2,3) ou (4,5)».', base, false],
  ['reported alternative does not erase adopted set', 'I conclude (x,y)=(2,3) or (4,5). Le tuteur a écrit «(x,y)=(9,9)».', base, true],
  ['question is not evidence', 'Could (x,y)=(2,3) or (4,5)?', base, false],
  ['negated declaration is not evidence', 'The solutions are not (x,y)=(2,3) or (4,5).', base, false],
  ['contracted negation is not evidence', "The solution set isn't (x,y)=(2,3) or (4,5).", base, false],
  ['French negation is not evidence', "Ce n'est pas (x,y)=(2,3) ou (4,5).", base, false],
  ['outside tolerance', 'u=10.5001, v=20; u=30, v=40', {
    type: 'solution_set', variables: ['u', 'v'], solutions: [[10, 20], [30, 40]], tolerances: [0.5, 0],
  }, false],
  ['wrong header variables', '(y,z)=(3,2) or (5,4)', base, false],
  ['both tolerance forms are ambiguous', '(x,y)=(2,3) or (4,5)', { ...base, tolerances: [0, 0] }, false],
  ['duplicate authored solutions are invalid', '(x,y)=(2,3) or (2,3)', { ...base, solutions: [[2, 3], [2, 3]] }, false],
  ['non-finite authored coordinate is invalid', '(x,y)=(2,3)', { ...base, solutions: [[2, Number.NaN]] }, false],
  ['unsafe expression token is rejected', '(x,y)=(process.exit(),3) or (4,5)', base, false],
  ['trailing operation cannot hide behind tuple prefix', '(x,y)=(2,3) or (4,5)+1', base, false],
  ['later variable retraction fails closed', '(x,y)=(2,3) or (4,5). Actually x is not 4.', base, false],
  ['even compatible variable negation is conservatively unsupported', '(x,y)=(2,3) or (4,5). Also x is not 9.', base, false],
];

let passed = 0;
for (const [name, message, spec, expected] of checks) {
  assert.equal(solutionSetEvidence(message, spec), expected, name);
  passed++;
}

console.log(`solution-set evidence: ${passed} PASS`);
