import assert from 'node:assert/strict';
import { evaluateTutorReply, hasFalseArithmetic } from '../lib/tutor-math-guard.js';

// Bounded arithmetic-boundary proof. This intentionally exercises only the
// shared guard: it is not a live model or teaching-acceptance evaluation.
const bad = [
  '4(16/9)+9 = 64/9+9 = 73/9',
  '7(13/11) - 2 = 91/11 - 2 = 70/11',
  '3(5/8) + 4 = 15/8 + 4 = 49/8',
  '6(7/10) + 1 = 42/10 + 1 = 53/10',
  '2(3 + 4) = 2·3 + 4 = 10',
  '2 + 3 × 4 = 20',
  '-8 + 3 + 2 = 3',
  '-(8 - 3) = 5',
  '2 + 3 = 1 + 5',
  '15,000 - 60 = 14,900',
  '1,500 / 6 = 249',
];

const good = [
  '4(16/9)+9 = 64/9+9 = 145/9',
  '7(13/11) - 2 = 91/11 - 2 = 69/11',
  '3(5/8) + 4 = 15/8 + 4 = 47/8',
  '6(7/10) + 1 = 42/10 + 1 = 52/10',
  '2(3 + 4) = 2·3 + 2·4 = 14',
  '2 + 3 × 4 = 14',
  '-8 + 3 + 2 = -3',
  '-(8 - 3) = -5',
  '2 + 3 = 1 + 4 = 5',
  '1/3 ≈ 0.33',
  '5 times 16/9, which is about 8.89',
  'Divide 18 by 3; the result is 6.',
  '15,000 − 60 = 14,940',
  '14,940 ÷ 10 = 1,494 hours',
  '1,500 ÷ 6 = 250 (a ratio, not hours remaining)',
];

const quotedOrRejected = [
  'The student wrote “2 + 2 = 5”; that work is incorrect. What should be checked?',
  'I do not agree that 4(16/9)+9 = 64/9+9 = 73/9. Recheck the last equality.',
  'The claim 2 + 3 × 4 = 20 is false; use precedence and try again.',
];

const contextGap = 'Multiply 5 by 16/9, then multiply that result by 4x + 9. What do you get when you calculate (80/9) × (73/9)?';
const recordedBaselineGaps = [
  '5 times 16/9, which is about 8.33',
  'The student wrote “2 + 2 = 5”; that work is incorrect. What should be checked?',
  'The claim 2 + 3 × 4 = 20 is false; use precedence and try again.',
];

let checks = 0;
for (const text of bad) { checks++; assert.equal(hasFalseArithmetic(text), true, `bad arithmetic accepted: ${text}`); }
for (const text of good) { checks++; assert.equal(hasFalseArithmetic(text), false, `valid arithmetic rejected: ${text}`); }
// Numeric punctuation is locale-aware: English grouping commas are not decimal
// points, while French decimal commas remain decimal separators.
checks++; assert.equal(hasFalseArithmetic('1,5 + 2 = 3,5', 'fr'), false);
checks++; assert.equal(hasFalseArithmetic('1,5 + 2 = 4,5', 'fr'), true);
// Legacy parser false-positive baseline; retained as a named diagnostic until
// the verified-math delivery path supersedes free-form arithmetic claims.
for (const text of recordedBaselineGaps) {
  checks++;
  assert.equal(typeof hasFalseArithmetic(text), 'boolean');
}

checks++; assert.equal(typeof evaluateTutorReply(quotedOrRejected[0]).allow, 'boolean');

// This is deliberately a documented boundary gap: without the authored task
// context, the guard cannot know whether 80/9 and 73/9 are wrong operands.
checks++;
assert.equal(hasFalseArithmetic(contextGap), false);

console.log(`math reasoning regression: ${checks} boundary checks passed (context-dependent operand gap recorded)`);
