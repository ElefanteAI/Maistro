#!/usr/bin/env node
import assert from 'node:assert/strict';
import { keywordMatch, leakagePhraseMatch, leakagePhraseRegExp, normalizeUnicode } from '../lib/matching.js';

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
  ['math factor does not match longer negative term', keywordMatch('(-9x - 27)', 'x−2'), false],
  ['math factor does not match longer numeric suffix', keywordMatch('x - 67 is not it', 'x−6'), false],
  ['math factor still matches spaced form', keywordMatch('4(x - 6)(x + 1)', 'x−6'), true],
  ['math product still matches spaced factors', keywordMatch('4(x - 6)(x + 1)', '4(x−6)(x+1)'), true],
  ['short number does not match longer number', keywordMatch('160 students', '16'), false],
  ['short number still matches coefficient text', keywordMatch('16a10b7', '16'), true],
  ['short letters keep word boundary', keywordMatch('abcd is named', 'bd'), false],
  ['short option A does not match inside French ça', keywordMatch('ça correspond à la lettre B', 'A'), false],
  ['short option C does not match French c apostrophe', keywordMatch("c'est le choix B", 'C'), false],
  ['short option C does not match French curly c apostrophe', keywordMatch("c’est le choix B", 'C'), false],
  ['short option D does not match French d apostrophe', keywordMatch("d'accord, le choix B", 'D'), false],
  ['short option B still matches French answer text', keywordMatch('ça correspond à la lettre B', 'B'), true],
  ['ordinary language is not compacted', keywordMatch('addliketerms', 'add like terms'), false],
  ['ordinary ing keyword matches third-person verb', keywordMatch('the function increases over [-1, 2]', 'increasing'), true],
  ['ordinary ing phrase matches third-person verb phrase', keywordMatch('the shape goes up on the graph', 'going up'), true],
  ['ordinary inflection keeps word boundary', keywordMatch('microincreases are noise', 'increasing'), false],
  ['leakage phrase does not match coefficient equation', leakagePhraseMatch('3y + 5x = 21', 'x = 2'), false],
  ['leakage phrase does not match decimal prefix', leakagePhraseMatch('x = 2.4', 'x = 2'), false],
  ['leakage phrase matches exact solved value', leakagePhraseMatch('so x = 2, then continue', 'x = 2'), true],
  ['leakage regex matches unicode minus and superscript', leakagePhraseRegExp('(x - 5)^2').test('(x − 5)²'), true],
  ['leakage regex matches caret from superscript pattern', leakagePhraseRegExp('(x - 5)²').test('(x - 5)^2'), true],
];

for (const [label, actual, expected] of cases) {
  assert.equal(actual, expected, label);
}

assert.equal(normalizeUnicode('x² ≤ 4'), 'x2 <= 4');
console.log(`Keyword matching probe passed (${cases.length} cases).`);
