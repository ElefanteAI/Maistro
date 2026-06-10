#!/usr/bin/env node
import assert from 'node:assert/strict';
import { keywordMatch, normalizeUnicode } from '../lib/matching.js';

const cases = [
  ['unicode exponent matches caret exponent', keywordMatch('2x² + 3x − 2 > 0', '2x^2 + 3x - 2 > 0'), true],
  ['compact spacing matches math expression', keywordMatch('2x²+3x−2>0', '2x^2 + 3x - 2 > 0'), true],
  ['unicode <= matches ascii <=', keywordMatch('2x² + 3x − 2 ≤ 0', '2x^2 + 3x - 2 <= 0'), true],
  ['unicode >= matches ascii >=', keywordMatch('2x² + 3x − 2 ≥ 0', '2x^2 + 3x - 2 >= 0'), true],
  ['braces are ignored for math matching', keywordMatch('{2x^2} + 3x >= 0', '2x²+3x≥0'), true],
  ['ordered pair spacing matches', keywordMatch('the point is (0,6)', '(0, 6)'), true],
  ['division spacing matches', keywordMatch('16a10b7/c5', '16a10b7 / c5'), true],
  ['misconception key matches spaced student math', keywordMatch('I wrote x ( x - 3 ) > 2', 'x(x-3)>2'), true],
  ['different misconception sign does not match', keywordMatch('I wrote x ( x + 3 ) > 2', 'x(x-3)>2'), false],
  ['short number does not match longer number', keywordMatch('160 students', '16'), false],
  ['short number still matches coefficient text', keywordMatch('16a10b7', '16'), true],
  ['short letters keep word boundary', keywordMatch('abcd is named', 'bd'), false],
  ['ordinary language is not compacted', keywordMatch('addliketerms', 'add like terms'), false],
];

for (const [label, actual, expected] of cases) {
  assert.equal(actual, expected, label);
}

assert.equal(normalizeUnicode('x² ≤ 4'), 'x2 <= 4');
console.log(`Keyword matching probe passed (${cases.length} cases).`);
