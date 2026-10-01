import fs from 'node:fs';
import {
  assessSolutionCompletion,
  acceptedSolutionCompletion,
  snapshotSolutionCompletion,
  isLessonComplete,
} from '../../../../../../../../lib/solution-completion.js';

const cart = JSON.parse(fs.readFileSync('data/cartridges/sec3/s3q02_polynomial_expansion.json', 'utf8'));
const legacyRouted = [
  'data/cartridges/sec3/s3q15_water_tank.json',
  'data/cartridges/sec4/s4q11_cosine_law.json',
  'data/cartridges/sec4/s4q17_trapezoid_area.json',
].map(path => JSON.parse(fs.readFileSync(path, 'utf8')));
const full = '144x⁴ − 264x³ + 169x² − 44x + 4';
const square = '(12x² − 11x + 2)²';
const prompt = 'Now state the fully expanded result and your choice.';
const correct = `${full}, so I choose option B.`;
const wrong = 'The final result is 144x⁴ − 263x³ + 169x² − 44x + 4; option B.';
const unknown = 'The final result is mystery(x), option B.';
const makeReceipt = history => assessSolutionCompletion(cart, { history }, correct, 'en');
const noIntermediate = [{ role: 'assistant', content: prompt }];
const receipt = makeReceipt(noIntermediate);
const currentHistory = [...noIntermediate, { role: 'user', content: correct }];
const snapshot = receipt && snapshotSolutionCompletion(cart, { history: currentHistory, solutionCompletion: receipt });
const correctionPrefix = [
  { role: 'user', content: wrong },
  { role: 'assistant', content: 'Check and revise your final result.' },
];
const correctedReceipt = makeReceipt(correctionPrefix);
const correctedHistory = [...correctionPrefix, { role: 'user', content: correct }];
const separateSquares = makeReceipt([
  { role: 'user', content: '(4x−1)² = 16x² − 8x + 1; (3x−2)² = 9x² − 12x + 4.' },
  { role: 'assistant', content: prompt },
]);
const productThenSquare = makeReceipt([
  { role: 'user', content: `${square}.` },
  { role: 'assistant', content: prompt },
]);
const result = {
  contract: { route_count: cart.solution_routes?.length ?? null, valid: Array.isArray(cart.solution_routes) && cart.solution_routes.length > 0 },
  cases: {
    correct_final_omitted_intermediates: {
      receipt: Boolean(receipt),
      accepted: Boolean(receipt && acceptedSolutionCompletion(cart, { history: currentHistory, solutionCompletion: receipt })),
      complete: Boolean(receipt && isLessonComplete(cart, { history: currentHistory, solutionCompletion: receipt })),
    },
    pending_concern: Boolean(receipt && isLessonComplete(cart, { history: currentHistory, solutionCompletion: receipt, openConcernPending: true })),
    answer_only_no_graph: isLessonComplete(cart, { history: [{ role: 'user', content: 'Option B.' }], litCount: 0, totalConcepts: 5 }),
    answer_only_all_lit: isLessonComplete(cart, { history: [{ role: 'user', content: 'Option B.' }], litCount: 5, totalConcepts: 5 }),
    correct_then_wrong_then_B: {
      accepted_receipt: Boolean(receipt && acceptedSolutionCompletion(cart, { history: [...currentHistory, { role: 'user', content: wrong }], solutionCompletion: receipt })),
      all_lit_complete: Boolean(receipt && isLessonComplete(cart, { history: [...currentHistory, { role: 'user', content: wrong }], solutionCompletion: receipt, litCount: 5, totalConcepts: 5 })),
    },
    wrong_then_correct: {
      receipt: Boolean(correctedReceipt),
      accepted: Boolean(correctedReceipt && acceptedSolutionCompletion(cart, { history: correctedHistory, solutionCompletion: correctedReceipt })),
      complete: Boolean(correctedReceipt && isLessonComplete(cart, { history: correctedHistory, solutionCompletion: correctedReceipt })),
    },
    unknown_current_syntax: {
      receipt_for_unknown: Boolean(assessSolutionCompletion(cart, { history: currentHistory }, unknown, 'en')),
      stale_receipt_complete_all_lit: Boolean(receipt && isLessonComplete(cart, { history: [...currentHistory, { role: 'user', content: unknown }], solutionCompletion: receipt, litCount: 5, totalConcepts: 5 })),
      no_receipt_complete_all_lit: isLessonComplete(cart, { history: [{ role: 'user', content: unknown }], litCount: 5, totalConcepts: 5 }),
    },
    complete_receipt: Boolean(receipt && acceptedSolutionCompletion(cart, { history: currentHistory, solutionCompletion: receipt })),
    snapshot_reopen: Boolean(snapshot && isLessonComplete(cart, { history: [], solutionCompletion: snapshot })),
    methods: { separate_squares: Boolean(separateSquares), product_then_square: Boolean(productThenSquare) },
  },
  unrelated_legacy_graph_only: isLessonComplete({ question_id: 'ordinary' }, { litCount: 9, totalConcepts: 9 }),
  legacy_route_only_controls: legacyRouted.map(legacy => ({
    question_id: legacy.question_id,
    has_problem_contract: Object.hasOwn(legacy, 'problem_contract'),
    has_solution_routes: Array.isArray(legacy.solution_routes) && legacy.solution_routes.length > 0,
    all_lit_complete: isLessonComplete(legacy, {
      litCount: Object.keys(legacy.concepts || {}).length,
      totalConcepts: Object.keys(legacy.concepts || {}).length,
    }),
  })),
};
console.log(JSON.stringify(result, null, 2));

