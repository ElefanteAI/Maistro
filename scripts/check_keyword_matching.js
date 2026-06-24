#!/usr/bin/env node
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  keywordMatch,
  leakagePhraseMatch,
  leakagePhraseRegExp,
  normalizeUnicode,
  numericValueMatch,
  stripInternalTrackerLanguage,
} from '../lib/matching.js';
import {
  conceptHasEvidence,
  downstreamImplicationParentIds,
  findNumericMismatchFeedback,
} from '../lib/concept-evidence.js';
import { sineLawPairingEvidence, trigRatioEvidence } from '../lib/proportion-evidence.js';

const cases = [
  ['unicode exponent matches caret exponent', keywordMatch('2x² + 3x − 2 > 0', '2x^2 + 3x - 2 > 0'), true],
  ['compact spacing matches math expression', keywordMatch('2x²+3x−2>0', '2x^2 + 3x - 2 > 0'), true],
  ['degree symbol is optional in compact trig setup', keywordMatch('sin(55°) = BC / 86', 'sin(55) = BC / 86'), true],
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
  ['unsigned fraction does not match negative fraction', keywordMatch('slope is -1/2', '1/2'), false],
  ['unsigned fraction does not match spaced negative fraction', keywordMatch('slope is - 1/2', '1/2'), false],
  ['signed fraction still matches signed fraction', keywordMatch('slope is -1/2', '-1/2'), true],
  ['unsigned fraction still matches positive fraction', keywordMatch('slope is 1/2', '1/2'), true],
  ['unsigned integer does not match negative integer', keywordMatch('x = -2', '2'), false],
  ['unsigned integer does not match spaced negative integer', keywordMatch('x = - 2', '2'), false],
  ['signed integer still matches signed integer', keywordMatch('x = -2', '-2'), true],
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
  ['word plus/equals math matches symbolic equation', keywordMatch('3y plus 6g equals 24', '3y + 6g = 24'), true],
  ['word minus math matches symbolic equation', keywordMatch('40 minus 2g equals 64', '40 - 2g = 64'), true],
  ['word times math matches implicit multiplication equation', keywordMatch('5 times (8 minus 2g) plus 8g equals 64', '5(8 - 2g) + 8g = 64'), true],
  ['variable is value matches symbolic equation', keywordMatch('y is 32', 'y = 32'), true],
  ['word equals negative value matches symbolic equation', keywordMatch('g equals -12', 'g = -12'), true],
  ['unrelated subject is value does not match variable equation', keywordMatch('this is 32', 'y = 32'), false],
  ['longer negative value does not match shorter symbolic equation', keywordMatch('green is -120', 'green = -12'), false],
  ['leakage phrase does not match coefficient equation', leakagePhraseMatch('3y + 5x = 21', 'x = 2'), false],
  ['leakage phrase does not match negative unsigned fraction', leakagePhraseMatch('slope is -1/2', '1/2'), false],
  ['leakage phrase does not match spaced negative unsigned fraction', leakagePhraseMatch('slope is - 1/2', '1/2'), false],
  ['leakage phrase does not match decimal prefix', leakagePhraseMatch('x = 2.4', 'x = 2'), false],
  ['leakage phrase matches exact solved value', leakagePhraseMatch('so x = 2, then continue', 'x = 2'), true],
  ['leakage regex matches unicode minus and superscript', leakagePhraseRegExp('(x - 5)^2').test('(x − 5)²'), true],
  ['leakage regex matches caret from superscript pattern', leakagePhraseRegExp('(x - 5)²').test('(x - 5)^2'), true],
  ['s4q18 equivalent JNP area expression matches compact math', keywordMatch('area = 1/2 * 64 * (64/sin70) * sin20', '1/2 * 64 * (64/sin70) * sin20'), true],
  ['s4q18 tangent-equivalent JNP area expression matches compact math', keywordMatch('4096 * tan20 / 2', '4096 * tan20 / 2'), true],
  ['s4q18 compact exact JNP area matches tangent form', keywordMatch('area JNP = 2048*tan20', '2048*tan20'), true],
  ['s4q18 group one exact expression matches compact math', keywordMatch('Group 1 = 2048*tan(20°) + 1012.5√3', '2048*tan(20°) + 1012.5√3'), true],
  ['s4q18 group one exact radical expression matches compact math', keywordMatch('Group 1 = 2048*tan20 + (2025√3)/2', '2048*tan20 + (2025√3)/2'), true],
  ['s4q18 JPV included-angle realization matches ordinary phrase', keywordMatch('JP and PV meet at point P, so the included angle is angle JPV', 'jp and pv meet at point p'), true],
  ['s4q18 PV misconception catches VS length transfer', keywordMatch('For triangle JPV, I know side PV is 90 cm', 'pv is 90'), true],
  ['s4q18 tangent-equivalent VTS expression matches compact math', keywordMatch('area = (2025√3)/2', '(2025√3)/2'), true],
  ['s4q18 wrong VTS angle does not match correct sine expression', keywordMatch('area VTS = 1/2 * 45 * 90 * sin30', '1/2 * 45 * 90 * sin60'), false],
  ['s4q18 implicit JPV sin96 misconception matches compact math', keywordMatch('(68.1)(48.1)sin96', '(68.1)(48.1)sin96'), true],
  ['s4q18 valid JNP height cosine does not trigger wrong JP cosine setup', keywordMatch('height JN = cos70 * JP', 'jp = 64/cos70'), false],
  ['s4q18 wrong JP cosine setup still triggers specific misconception', keywordMatch('so JP = 64/cos70', 'jp = 64/cos70'), true],
  ['s4q18 JPV included-angle formula matches concept evidence', keywordMatch('I used 1/2 * JP * PV * sin(angle JPV)', '1/2 * jp * pv * sin(angle jpv)'), true],
  ['s4q18 JPV numeric included-angle sine matches concept evidence', keywordMatch('area = 0.5 * 68.1 * 48.1 * sin39.37', 'sin39.37'), true],
  ['s4q18 valid VTS side-finding sin30 does not trigger area misconception', keywordMatch('VS = 45/sin30 = 90', '45 * 90 * sin30'), false],
  ['s4q18 wrong VTS area sin30 triggers specific misconception', keywordMatch('area VTS = 1/2 * 45 * 90 * sin30', '1/2 * 45 * 90 * sin30'), true],
  ['s4q18 rounded JPV area matches evidence', keywordMatch('area JPV is about 1039.65 cm²', '1039.65'), true],
  ['s4q18 rounded final comparison matches evidence', keywordMatch('Group 2 is 2708.84 > 2498.95, so it is bigger', '2708.84 > 2498.95'), true],
  ['numeric evidence accepts natural ish approximation', keywordMatch('the area is 745ish', '745'), true],
  ['numeric evidence accepts larger natural ish approximation', keywordMatch('the total is 1754ish cm²', '1754'), true],
  ['numeric evidence still rejects longer numbers before ish', keywordMatch('the area is 7450ish', '745'), false],
  ['numeric evidence still rejects variable suffix', keywordMatch('the expression is 745x', '745'), false],
  ['numeric validation accepts rough group-one total within tolerance', numericValueMatch('737 + 1755 = 2492', 2499.14, 12), true],
  ['numeric validation rejects wrong remembered group-one total', numericValueMatch('2010 + 1754 = 3764', 2499.14, 12), false],
  ['numeric validation accepts current S4Q18 full-gate group-one total', numericValueMatch('Group 1 sum = 745.8 + 1753.65 = 2499.45 cm².', 2499.14, 12), true],
  ['numeric validation accepts current S4Q17 sine-law intermediate', numericValueMatch('So sin(D) is around 0.4785, right?', 0.4778, 0.005), true],
  ['numeric validation accepts rounded S4Q17 BD from rounded angle D', numericValueMatch('BD is about 30.1 cm from my rounded angle.', 29.25, 1), true],
  ['numeric validation accepts French comma and space formatting', numericValueMatch('le total est 2 499,1 cm²', 2499.14, 0.1), true],
  ['numeric validation preserves negative sign', numericValueMatch('r = -0.75', -0.75, 0.1), true],
  ['s4q22 no-space combined factors match natural dimension statement', keywordMatch('so the dimensions are 12x+7 and 5x+3', '12x+7 and 5x+3'), true],
  ['trig compact sinD matches sin(D) proportion', keywordMatch('AB/sinD = 73/sin135', 'AB/sin(D) = 73/sin(135)'), true],
  ['trig compact sin d matches sin(D) proportion', keywordMatch('sin(135)/73 = sin d/49.33', 'sin(135)/73 = sin(D)/49.33'), true],
  ['sine-law parser accepts compact reciprocal setup', sineLawPairingEvidence('AB/sinD = 73/sin135', [
    { sides: ['AB', '49.33', '49.3'], angles: ['D', 'd'] },
    { sides: ['73', 'AD'], angles: ['135'] },
  ]), true],
  ['sine-law parser accepts natural-language inverted setup', sineLawPairingEvidence('sin(135) over 73 equals sin D over 49.32', [
    { sides: ['AB', '49.33', '49.3', '49.32'], angles: ['D', 'd'] },
    { sides: ['73', 'AD'], angles: ['135'] },
  ]), true],
  ['sine-law parser rejects unrelated ratio', sineLawPairingEvidence('BC/sin(55) = 86/sin(90)', [
    { sides: ['AB', '49.33'], angles: ['D'] },
    { sides: ['73'], angles: ['135'] },
  ]), false],
  ['internal concept id is stripped from tutor reply', stripInternalTrackerLanguage('You successfully lit up the concept of finding point F (finds_point_f)!'), 'worked on finding point F!'],
  ['tracker states are stripped from tutor reply', stripInternalTrackerLanguage('This concept is LIT, but the next one is BLOCKED.'), 'This step is complete, but the next one is not ready yet.'],
  ['trig angle notation is preserved in tutor reply cleanup', stripInternalTrackerLanguage('Compute sin(D) from the proportion for angle D.'), 'Compute sin(D) from the proportion for angle D.'],
  ['concept ids with underscores are still stripped', stripInternalTrackerLanguage('You lit finds_angle_d (finds_angle_d) already.'), 'You lit finds_angle_d already.'],
];

for (const [label, actual, expected] of cases) {
  assert.equal(actual, expected, label);
}

assert.equal(normalizeUnicode('x² ≤ 4'), 'x2 <= 4');

const s4q18 = JSON.parse(
  fs.readFileSync(new URL('../data/cartridges/sec4/s4q18_triangle_areas.json', import.meta.url), 'utf8')
);
const s4q17 = JSON.parse(
  fs.readFileSync(new URL('../data/cartridges/sec4/s4q17_trapezoid_area.json', import.meta.url), 'utf8')
);
const s4q19 = JSON.parse(
  fs.readFileSync(new URL('../data/cartridges/sec4/s4q19_series_quadratics.json', import.meta.url), 'utf8')
);
const s4q24 = JSON.parse(
  fs.readFileSync(new URL('../data/cartridges/sec4/s4q24_rational_equation.json', import.meta.url), 'utf8')
);
const s4q26 = JSON.parse(
  fs.readFileSync(new URL('../data/cartridges/sec4/s4q26_parallelogram_proof.json', import.meta.url), 'utf8')
);
const s4q12 = JSON.parse(
  fs.readFileSync(new URL('../data/cartridges/sec4/s4q12_correlation_estimation.json', import.meta.url), 'utf8')
);
const s4q07 = JSON.parse(
  fs.readFileSync(new URL('../data/cartridges/sec4/s4q07_quadratic_inequality.json', import.meta.url), 'utf8')
);
const s4q22 = JSON.parse(
  fs.readFileSync(new URL('../data/cartridges/sec4/s4q22_factoring_perimeter.json', import.meta.url), 'utf8')
);
const s4q08 = JSON.parse(
  fs.readFileSync(new URL('../data/cartridges/sec4/s4q08_scatter_plot.json', import.meta.url), 'utf8')
);
const s4q23 = JSON.parse(
  fs.readFileSync(new URL('../data/cartridges/sec4/s4q23_game_of_chance.json', import.meta.url), 'utf8')
);
const s4q03 = JSON.parse(
  fs.readFileSync(new URL('../data/cartridges/sec4/s4q03_binomial_square.json', import.meta.url), 'utf8')
);
const s4q23GoalEn = s4q23.concepts.understands_goal.evidence_keywords.en;
const s4q23SetupEn = s4q23.concepts.sets_up_system.evidence_keywords.en;
const s4q23SolveEn = s4q23.concepts.solves_system.evidence_keywords.en;
const s4q23InterpretEn = s4q23.concepts.interprets_values.evidence_keywords.en;
const s4q23FinalEn = s4q23.concepts.solves_for_ismael.evidence_keywords.en;
const s4q23FinalMisconceptions = Object.keys(s4q23.concepts.solves_for_ismael.misconceptions || {});
const s4q07SolveEn = s4q07.concepts.solves_quadratic_equation.evidence_keywords.en;
const s4q12DirectionMisconceptions = Object.keys(s4q12.concepts.identifies_direction.misconceptions || {});
const s4q05CancelsEn = JSON.parse(
  fs.readFileSync(new URL('../data/cartridges/sec4/s4q05_rational_expression.json', import.meta.url), 'utf8')
).concepts.cancels_common_factors.evidence_keywords.en;
const s4q17AngleDMisconceptions = Object.keys(s4q17.concepts.finds_angle_d.misconceptions || {});
const s4q17HeightEn = s4q17.concepts.finds_height.evidence_keywords.en;
const s4q17HeightMisconceptions = Object.keys(s4q17.concepts.finds_height.misconceptions || {});
const s4q17AreaEn = s4q17.concepts.computes_area.evidence_keywords.en;
const s4q19PointCEn = s4q19.concepts.finds_point_c.evidence_keywords.en;
const s4q19PointCMisconceptions = Object.keys(s4q19.concepts.finds_point_c.misconceptions || {});
const s4q19PointFEn = s4q19.concepts.finds_point_f.evidence_keywords.en;
const s4q19PointFMisconceptions = Object.keys(s4q19.concepts.finds_point_f.misconceptions || {});
const s4q26BeMisconceptions = Object.keys(s4q26.concepts.computes_be.misconceptions || {});
const s4q26CeMisconceptions = Object.keys(s4q26.concepts.computes_ce_sine_law.misconceptions || {});
const s4q24SimplifiesAEn = s4q24.concepts.simplifies_a.evidence_keywords.en;
const s4q24FactorsBDenominatorEn = s4q24.concepts.factors_b_denominator.evidence_keywords.en;
const s4q24SimplifiesBEn = s4q24.concepts.simplifies_b.evidence_keywords.en;
const s4q24MultipliesEn = s4q24.concepts.multiplies_and_cancels.evidence_keywords.en;
const s4q18JnpSetupEn = s4q18.concepts.sets_up_jnp_sine_ratio.evidence_keywords.en;
const s4q18AreaJnpEn = s4q18.concepts.area_JNP.evidence_keywords.en;
const s4q18AreaJnpMisconceptions = Object.keys(s4q18.concepts.area_JNP.misconceptions || {});
const s4q18AreaVtsEn = s4q18.concepts.area_VTS.evidence_keywords.en;
const s4q18AreaVtsMisconceptions = Object.keys(s4q18.concepts.area_VTS.misconceptions || {});
const s4q18SumGroup1En = s4q18.concepts.sum_group_1.evidence_keywords.en;
const s4q18JpvPathEn = s4q18.concepts.sets_up_jpv_path.evidence_keywords.en;
const s4q18JpvIncludedEn = s4q18.concepts.identifies_jpv_included_angle.evidence_keywords.en;
const s4q18JpvIncludedMisconceptions = Object.keys(s4q18.concepts.identifies_jpv_included_angle.misconceptions || {});
const s4q18AreaJpvEn = s4q18.concepts.area_JPV.evidence_keywords.en;
const s4q18AreaJpvMisconceptions = Object.keys(s4q18.concepts.area_JPV.misconceptions || {});
const s4q18CompareEn = s4q18.concepts.compares_totals.evidence_keywords.en;
const s4q18RecoveryScaffoldConcepts = [
  'sets_up_jnp_sine_ratio',
  'area_JNP',
  'area_VTS',
  'sum_group_1',
  'area_VPS',
  'sets_up_jpv_path',
  'identifies_jpv_included_angle',
  'area_JPV',
  'compares_totals',
];
const newlyAddedBareNumericMisconceptions = [
  ...Object.keys(s4q17.concepts.computes_sin_d.misconceptions || {}),
  ...Object.keys(s4q17.concepts.finds_angle_d.misconceptions || {}),
  ...Object.keys(s4q17.concepts.finds_bd.misconceptions || {}),
  ...Object.keys(s4q17.concepts.computes_area.misconceptions || {}),
  ...Object.keys(s4q18.concepts.area_VTS.misconceptions || {}),
  ...Object.keys(s4q18.concepts.area_JPV.misconceptions || {}),
].filter((keyword) => [
  '0.009', '0.55', '0,55', '113.4', '1724', '21.5', '21,5', '585', '1012.5', '1012,5', '396.2',
].includes(keyword));
assert.equal(
  s4q23.concepts.solves_system.llm_judge_requires_evidence,
  true,
  's4q23 solve concept should require deterministic algebra evidence'
);
assert.equal(
  s4q23.concepts.interprets_values.llm_judge_requires_evidence,
  true,
  's4q23 value interpretation should require deterministic value evidence'
);
assert.ok(
  s4q23GoalEn.some((keyword) => keyword === '4 red + 3 yellow + 6 green = 72' && keywordMatch('4 red plus 3 yellow plus 6 green equals 72', keyword)),
  's4q23 opener should accept natural Trey row equation wording'
);
assert.ok(
  s4q23SetupEn.some((keyword) => keyword === '3y + 6g = 24' && keywordMatch('3y plus 6g equals 24', keyword)),
  's4q23 setup should accept natural reduced equation wording'
);
assert.ok(
  s4q23SolveEn.some((keyword) => keyword === '5(8 - 2g) + 8g = 64' && keywordMatch('5 times (8 minus 2g) plus 8g equals 64', keyword)),
  's4q23 solving should accept natural substitution wording'
);
assert.ok(
  s4q23SolveEn.some((keyword) => keyword === '5(8 - 2g) + 8g = 64' && keywordMatch("so 5 times (8 - 2G) plus 8G equals 64?", keyword)),
  's4q23 solving should accept mid-sentence substitution wording'
);
assert.equal(
  s4q23SolveEn.some((keyword) => keywordMatch('15y + 30g = 120', keyword)),
  false,
  's4q23 solving must not credit one scaled equation as solving the system'
);
assert.ok(
  s4q23SolveEn.some((keyword) => keyword === '6g = -72' && keywordMatch('so subtracting gives 6g = -72', keyword)),
  's4q23 solving should accept elimination result evidence'
);
assert.ok(
  s4q23SolveEn.some((keyword) => keyword === '40 - 2z = 64' && keywordMatch('40 minus 2z equals 64', keyword)),
  's4q23 solving should accept common z variable alias for green'
);
assert.ok(
  s4q23InterpretEn.some((keyword) => keyword === 'yellow = 32' && keywordMatch('yellow is 32 points', keyword)),
  's4q23 interpretation should accept natural yellow-value wording'
);
assert.equal(
  s4q23.concepts.solves_for_ismael.llm_judge_requires_evidence,
  true,
  's4q23 final concept should require deterministic final evidence'
);
assert.equal(
  s4q23FinalEn.some((keyword) => keywordMatch('yellow marbles are worth 32 points and green is -12', keyword)),
  false,
  's4q23 final concept must not credit value interpretation as Ismael answer'
);
assert.ok(
  s4q23FinalEn.some((keyword) => keywordMatch('Ismael selected 9 green marbles', keyword)),
  's4q23 final concept should accept explicit Ismael answer'
);
assert.ok(
  s4q23FinalMisconceptions.some((keyword) => keywordMatch('4 times 12 plus 2 times 32 gives 112 points from red and yellow', keyword)),
  's4q23 final concept should correct swapped Ismael red/yellow row work'
);
assert.ok(
  s4q07SolveEn.some((keyword) => keywordMatch('sqrt 25 is 5. so x = (-3 ± 5) / 4', keyword)),
  's4q07 solve concept should accept natural quadratic-formula arithmetic'
);
assert.ok(
  s4q12DirectionMisconceptions.some((keyword) => keywordMatch('the points are rising from left to right, so the correlation is positive', keyword)),
  's4q12 direction concept should correct upward/positive trend misread'
);
assert.ok(
  s4q05CancelsEn.some((keyword) => keywordMatch('I can cancel those, so I am left with (5x+4) over (3x+1)', keyword)),
  's4q05 cancellation should accept compact over-form final expression from normal full-gate transcript'
);
assert.equal(
  conceptHasEvidence(
    s4q17.concepts.sets_angle_d_sine_law,
    'AB/sinD = 73/sin135',
    'en'
  ),
  true,
  's4q17 sine-law setup should credit canonical proportion setup without numeric sin(D)'
);
assert.equal(
  conceptHasEvidence(
    s4q17.concepts.sets_angle_d_sine_law,
    'sinD over 49.32 equals sin135 over 73',
    'en'
  ),
  true,
  's4q17 sine-law setup should credit natural-language proportion via parser'
);
assert.equal(
  findNumericMismatchFeedback(
    s4q17.concepts.computes_sin_d,
    'sin(D) is like 0.73',
    'en'
  ) != null,
  true,
  's4q17 sin(D) compute should correct wrong 0.73 band via reject_bands'
);
assert.equal(
  conceptHasEvidence(
    s4q17.concepts.finds_bc_and_ab,
    'BC = 86 * sin(55)',
    'en'
  ),
  false,
  's4q17 BC step should require numeric BC when evidence_requires_numeric is set'
);
assert.equal(
  conceptHasEvidence(
    s4q17.concepts.finds_bc_and_ab,
    'sine? so like sin55 = BC / 86?',
    'en'
  ),
  true,
  's4q17 BC step should credit canonical sin proportion setup via trig_ratio parser'
);
assert.equal(
  findNumericMismatchFeedback(
    s4q17.concepts.finds_bc_and_ab,
    'sine? so like sin55 = BC / 86?',
    'en'
  ),
  null,
  's4q17 BC step should not treat angle/hypotenuse literals as wrong BC on proportion setup'
);
assert.equal(
  findNumericMismatchFeedback(
    s4q17.concepts.finds_bc_and_ab,
    'oh wait thats not that hard. so then AB would be cosine? cos55 = AB / 86?',
    'en',
    { skipForDownstreamProportion: true },
  ),
  null,
  's4q17 BC step should not mismatch when student gives downstream cos proportion setup'
);
assert.equal(
  trigRatioEvidence(
    'cos55 = AB / 86?',
    s4q17.concepts.finds_ab.proportion_validation,
  ),
  true,
  's4q17 AB step should parse cos proportion setup'
);
assert.equal(
  conceptHasEvidence(
    s4q17.concepts.finds_ab,
    'cos55 = AB / 86?',
    'en'
  ),
  true,
  's4q17 AB step should credit cos proportion setup via trig_ratio parser'
);
assert.equal(
  conceptHasEvidence(
    s4q17.concepts.finds_bc_and_ab,
    'BC = 70, h = 21.34',
    'en'
  ),
  false,
  's4q17 BC step should reject lazy integer rounding via reject_bands'
);
assert.equal(
  conceptHasEvidence(
    s4q17.concepts.finds_bc_and_ab,
    'BC = 70.4',
    'en'
  ),
  true,
  's4q17 BC step should still accept valid 70.4 rounding'
);
assert.ok(
  findNumericMismatchFeedback(
    s4q17.concepts.finds_bc_and_ab,
    'BC is 70',
    'en'
  ) != null,
  's4q17 BC step should correct lazy BC=70 via reject_bands even inside tolerance'
);
assert.equal(
  conceptHasEvidence(
    s4q17.concepts.finds_ab,
    'AB = 86 cos(55)',
    'en'
  ),
  false,
  's4q17 AB step should require numeric AB when evidence_requires_numeric is set'
);
assert.deepEqual(
  downstreamImplicationParentIds(
    s4q17,
    {
      conceptStates: {
        sets_angle_d_sine_law: 'BLOCKED',
        computes_sin_d: 'UNLIT',
      },
    },
    'sin(D) is about 0.478',
    'en'
  ),
  ['sets_angle_d_sine_law'],
  's4q17 skip-ahead sin(D) should credit setup via cartridge evidence_implications'
);
assert.equal(
  conceptHasEvidence(
    s4q17.concepts.computes_sin_d,
    'AB/sinD = 73/sin135',
    'en'
  ),
  false,
  's4q17 sin(D) compute must not credit proportion-only work'
);
assert.equal(
  conceptHasEvidence(
    s4q17.concepts.computes_sin_d,
    'So sin(D) is around 0.4785, right?',
    'en'
  ),
  true,
  's4q17 sin(D) compute should require numeric sin(D) evidence'
);
assert.equal(
  conceptHasEvidence(
    s4q17.concepts.computes_sin_d,
    'sin(D) = 49.33 * 0.819 / 73 = 0.553',
    'en'
  ),
  false,
  's4q17 sin(D) compute must not credit wrong sin(135) arithmetic'
);
assert.ok(
  keywordMatch('AB/sinD = 73/sin135', 'AB/sin(D) = 73/sin(135)'),
  'matcher should canonicalize compact trig proportions for future setup concepts'
);
assert.ok(
  Object.keys(s4q17.concepts.computes_sin_d.misconceptions).some(
    (keyword) => keyword === 'sin(135) = 0.819' && keywordMatch('sin(135) = 0.819', keyword)
  ),
  's4q17 sin(D) compute should correct sin(55) value used for sin(135)'
);
assert.ok(
  s4q17AngleDMisconceptions.some((keyword) => keywordMatch('d = 33.6 degrees', keyword)),
  's4q17 angle D should correct the wrong 33.6 degree route from bad sin(135)'
);

assert.ok(
  Object.keys(s4q17.concepts.finds_bc_and_ab.misconceptions).some(
    (keyword) => keywordMatch('tan(55) = AB/86', keyword)
  ),
  's4q17 BC step should correct tangent route on AB'
);
assert.equal(
  s4q17.concepts.computes_sin_d.numeric_validation.expected,
  0.4778,
  's4q17 sin(D) compute should have numeric validation for the source intermediate sin(D)'
);
assert.equal(
  s4q17.concepts.finds_bd.numeric_validation.tolerance,
  1,
  's4q17 BD validation should allow source-valid rounded angle paths'
);
assert.equal(
  numericValueMatch(
    'D = sin^-1(0.478), so D is about 28.5 degrees',
    s4q17.concepts.finds_bd.numeric_validation.expected,
    s4q17.concepts.finds_bd.numeric_validation.tolerance,
    { required_keywords: s4q17.concepts.finds_bd.numeric_validation.required_keywords.en }
  ),
  false,
  's4q17 BD numeric validation should not credit angle D as side BD'
);
assert.equal(
  numericValueMatch(
    'BD is about 30.1 cm from my rounded angle.',
    s4q17.concepts.finds_bd.numeric_validation.expected,
    s4q17.concepts.finds_bd.numeric_validation.tolerance,
    { required_keywords: s4q17.concepts.finds_bd.numeric_validation.required_keywords.en }
  ),
  true,
  's4q17 BD numeric validation should credit rounded BD only with BD context'
);
assert.ok(
  s4q17AngleDMisconceptions.some((keyword) => keywordMatch('AB / sin(D) = AD / sin(A), so A = 45° - D', keyword)),
  's4q17 angle D should correct the wrong two-unknown angle route'
);
assert.ok(
  s4q17HeightEn.some((keyword) => keywordMatch('h = sqrt(29.3² - 19.55²) ≈ 21.82 cm', keyword)),
  's4q17 height concept should accept formula-level height evidence'
);
assert.ok(
  s4q17HeightEn.some((keyword) => keywordMatch('height = sqrt(BD² - offset²) = sqrt(29.22² - 19.55²) ≈ 21.72 cm', keyword)),
  's4q17 height concept should accept valid rounded 29.22/21.72 height evidence'
);
assert.ok(
  s4q17AreaEn.some((keyword) => keywordMatch('area = (70.45 + 90)/2 * 21.72 ≈ 1742.5 cm²', keyword)),
  's4q17 area concept should accept valid rounded 1742.5 area evidence'
);
assert.ok(
  s4q17HeightMisconceptions.some((keyword) => keywordMatch('the vertical component of BD is BD * sin(45°) = 20.73 cm', keyword)),
  's4q17 height concept should correct the 45-degree component route'
);
assert.ok(
  s4q17HeightMisconceptions.some((keyword) => keywordMatch('BD was like 49.33 from earlier, right?', keyword)),
  's4q17 height concept should correct confusing AB for BD'
);
assert.equal(
  numericValueMatch(
    'Height = sqrt(29.25² - 20²) = sqrt455.56 = 21.34 cm',
    s4q17.concepts.finds_height.numeric_validation.expected,
    s4q17.concepts.finds_height.numeric_validation.tolerance
  ),
  false,
  's4q17 height numeric validation should not accept over-rounded 21.34 as mastery'
);
assert.ok(
  s4q17HeightMisconceptions.some((keyword) => keywordMatch('Height = sqrt(29.25² - 20²) = sqrt455.56 = 21.34 cm', keyword)),
  's4q17 height concept should correct the over-rounded BC=70 path'
);
assert.ok(
  s4q19PointCEn.some((keyword) => keywordMatch('ok so if i set f(x) = 0, i get 0 = -0.25(x-1)² + 2.25 and x = 4', keyword)),
  's4q19 point C should accept source-valid f(x)=0 zero route'
);
assert.ok(
  s4q19PointCMisconceptions.some((keyword) => keywordMatch('find where the first parabola has a y-coordinate of 5', keyword)),
  's4q19 point C should correct the y=5 connection misconception'
);
assert.ok(
  s4q19PointCMisconceptions.some((keyword) => keywordMatch('derivatives should be equal at the connection point', keyword)),
  's4q19 point C should correct the derivative-connection misconception'
);
assert.ok(
  s4q19.concepts.finds_point_c.recovery_scaffold?.en?.includes('Checkpoint:'),
  's4q19 point C should define English checkpoint recovery'
);
assert.ok(
  s4q19PointCMisconceptions.some((keyword) => keywordMatch('point C would be at (2, 2)', keyword)),
  's4q19 point C should correct the symmetry (2,2) misconception'
);
assert.equal(
  findNumericMismatchFeedback(
    s4q19.concepts.finds_point_c,
    'the x-coordinate of point C is 2',
    'en'
  ) != null,
  true,
  's4q19 point C should reject x=2 via reject_bands'
);
assert.equal(
  conceptHasEvidence(
    s4q19.concepts.finds_point_c,
    'plug in x = 6 and compare to y = 5',
    'en'
  ),
  false,
  's4q19 point C must not credit the wrong x=6/y=5 connection route'
);
assert.ok(
  s4q19PointFEn.some((keyword) => keywordMatch('Set g(x) = 3, so 3 = -0.5(x - 7.5)^2 + 6.125 and x = 10.', keyword)),
  's4q19 point F should accept source-valid y=3 setup'
);
assert.ok(
  s4q19PointFMisconceptions.some((keyword) => keywordMatch('I set it equal to 0 and got F=(11,0)', keyword)),
  's4q19 point F should correct the zero-route misconception'
);
assert.ok(
  s4q24SimplifiesBEn.some((keyword) => keywordMatch('B = (2x-1)(x-5)/(x(3x+4))', keyword)),
  's4q24 simplifies_b should accept the correct simplified B form'
);
assert.ok(
  s4q24SimplifiesBEn.some((keyword) => keywordMatch(`it's (2x-1)(x-5) / (x(3x+4))`, keyword)),
  's4q24 simplifies_b should accept the correct B form with parenthesized denominator'
);
assert.equal(
  Object.keys(s4q24.concepts.simplifies_b.misconceptions).some((keyword) => keywordMatch('B = (2x-1)(x-5) / x(3x+4)', keyword)),
  false,
  's4q24 simplifies_b misconception must not fire as a substring inside the correct B form'
);
assert.ok(
  Object.keys(s4q24.concepts.simplifies_b.misconceptions).some((keyword) => keywordMatch('B = (x-5)/x(3x+4)', keyword)),
  's4q24 simplifies_b misconception should still catch dropping the required (2x-1) factor when stated as B'
);
assert.ok(
  s4q24SimplifiesAEn.some((keyword) => keywordMatch('A = 2(6x + 8)/(2x - 1)', keyword)),
  's4q24 simplifies_a should accept equivalent 2(6x+8)/(2x-1) form from lazy full-gate transcript'
);
assert.ok(
  s4q24SimplifiesAEn.some((keyword) => keywordMatch('the (3x - 4) cancels', keyword)),
  's4q24 simplifies_a should accept natural cancellation wording from lazy full-gate transcript'
);
assert.ok(
  s4q24FactorsBDenominatorEn.some((keyword) => keywordMatch(`the x cancels with one of the x's in the denominator, so B = (2x-1)(x-5)/[x(3x+4)]`, keyword)),
  's4q24 factors_b_denominator should accept implicit denominator evidence from lazy targeted transcript'
);
assert.equal(
  s4q24SimplifiesBEn.some((keyword) => keywordMatch(`leaves (x-5) over x(3x+4)`, keyword)),
  false,
  's4q24 simplifies_b must not credit dropping the required (2x-1) factor'
);
assert.equal(
  s4q24MultipliesEn.some((keyword) => keywordMatch(`then it's 4(x-5) over x(2x-1)`, keyword)),
  false,
  's4q24 product concept must not credit the wrong x(2x-1) denominator'
);
assert.ok(
  s4q24MultipliesEn.some((keyword) => keywordMatch('cancel the (3x-4) and (3x+4). left with 4(x-5) / x', keyword)),
  's4q24 product concept should accept dual-cancel narration to 4(x-5)/x'
);
assert.equal(
  s4q24MultipliesEn.some((keyword) => keywordMatch('A × B = (12x+16)(x-5) / x(3x+4)', keyword)),
  false,
  's4q24 product concept must not credit unsimplified challenger partial product'
);
assert.ok(
  Object.keys(s4q24.concepts.multiplies_and_cancels.misconceptions).some(
    (keyword) => keywordMatch('A × B = (12x+16)(x-5) / x(3x+4)', keyword)
  ),
  's4q24 product concept should correct unsimplified challenger partial product'
);
assert.ok(
  s4q24.concepts.multiplies_and_cancels.recovery_scaffold?.en?.includes('Checkpoint:'),
  's4q24 product concept should define English checkpoint recovery'
);
assert.equal(
  conceptHasEvidence(
    s4q24.concepts.factors_a_numerator,
    'uhh is it like a difference of squares or something',
    'en'
  ),
  false,
  's4q24 factors_a_numerator must not credit bare difference-of-squares pattern language'
);
assert.ok(
  Object.keys(s4q24.concepts.factors_a_numerator.misconceptions).some(
    (keyword) => keywordMatch('(6x - 8)(6x + 8)', keyword)
  ),
  's4q24 factors_a_numerator should correct the (6x±8) alternate form'
);
assert.ok(
  s4q24.concepts.simplifies_a.recovery_scaffold?.en?.includes('Checkpoint:'),
  's4q24 simplifies_a should define English checkpoint recovery'
);
assert.ok(
  Object.keys(s4q24.concepts.simplifies_a.misconceptions).some(
    (keyword) => keywordMatch('no cancelling', keyword)
  ),
  's4q24 simplifies_a should correct the no-cancelling stall'
);
assert.ok(
  Object.keys(s4q24.concepts.multiplies_and_cancels.misconceptions).some(
    (keyword) => keywordMatch('A × B = 4(x-5)(2x-1) / [x(2x+1)]', keyword)
  ),
  's4q24 product concept should correct partial dual-cancel product'
);
assert.ok(
  s4q24.concepts.factors_b_denominator.recovery_scaffold?.en?.includes('Checkpoint:'),
  's4q24 factors_b_denominator should define English checkpoint recovery'
);
assert.ok(
  conceptHasEvidence(
    s4q24.concepts.simplifies_b,
    'B = (x-5)(2x-1) / x(3x+4)',
    'en'
  ),
  's4q24 simplifies_b rational_form_validation should accept commutative factor order'
);
assert.equal(
  conceptHasEvidence(
    s4q24.concepts.simplifies_b,
    'B = (x-5)/x(3x+4)',
    'en'
  ),
  false,
  's4q24 simplifies_b rational_form_validation must not credit dropping (2x-1)'
);
assert.ok(
  s4q26BeMisconceptions.some((keyword) => keywordMatch('BC / sin(15°) = CE / sin(131°)', keyword)),
  's4q26 BE step should correct BC-over-sin wrong-route setup'
);
assert.ok(
  s4q26BeMisconceptions.some((keyword) => keywordMatch('BC is about 3.65', keyword)),
  's4q26 BE step should correct using rounded BC before distance-formula BE'
);
assert.ok(
  s4q26.concepts.computes_be.recovery_scaffold?.en?.includes('Checkpoint:'),
  's4q26 BE step should define English checkpoint recovery'
);
assert.deepEqual(
  s4q26.concepts.computes_be.depends_on,
  ['shows_bc_eq_de'],
  's4q26 BE step should require first opposite-side pair before distance-formula BE'
);
assert.equal(
  conceptHasEvidence(
    s4q26.concepts.shows_bc_eq_de,
    "DE is about 3.6. That's pretty close to BC",
    'en'
  ),
  true,
  's4q26 shows_bc_eq_de should credit lazy rounded DE≈BC comparison'
);
assert.equal(
  conceptHasEvidence(
    s4q26.concepts.computes_be,
    'BE is about 10.8',
    'en'
  ),
  true,
  's4q26 computes_be should credit lazy rounded BE from sqrt(116)'
);
assert.equal(
  findNumericMismatchFeedback(
    s4q26.concepts.computes_ce_sine_law,
    'CE would be 14.09 times 0.755... that gives about 10.64',
    'en'
  ) != null,
  true,
  's4q26 CE step should correct wrong BC-route CE via reject_bands'
);
assert.ok(
  s4q26CeMisconceptions.some((keyword) => keywordMatch('3.65 divided by 0.259', keyword)),
  's4q26 CE step should correct BC-over-sin(15) arithmetic route'
);
assert.equal(
  s4q24.concepts.simplifies_b.llm_judge_requires_evidence,
  true,
  's4q24 simplifies_b should require deterministic evidence after false-positive targeted proof'
);
assert.equal(
  s4q24.concepts.multiplies_and_cancels.llm_judge_requires_evidence,
  true,
  's4q24 product concept should require deterministic evidence after false-positive targeted proof'
);
assert.equal(
  s4q24.concepts.solves_equation.llm_judge_requires_evidence,
  true,
  's4q24 final solve should require deterministic evidence after false-positive targeted proof'
);
assert.equal(
  numericValueMatch(
    'A × B = [2(6x + 8)/(2x - 1)] × [(2x - 1)(x - 5)/x(3x + 4)]',
    s4q24.concepts.solves_equation.numeric_validation.expected,
    s4q24.concepts.solves_equation.numeric_validation.tolerance,
    { required_keyword_groups: s4q24.concepts.solves_equation.numeric_validation.required_keyword_groups }
  ),
  false,
  's4q24 solves_equation numeric validation must not complete from a bare 4 in product setup'
);
assert.equal(
  numericValueMatch(
    'x = 4 is fine, so the answer is just x = 4',
    s4q24.concepts.solves_equation.numeric_validation.expected,
    s4q24.concepts.solves_equation.numeric_validation.tolerance,
    { required_keyword_groups: s4q24.concepts.solves_equation.numeric_validation.required_keyword_groups }
  ),
  true,
  's4q24 solves_equation numeric validation should still accept explicit x = 4 solving context'
);
assert.ok(
  s4q18AreaVtsEn.some((keyword) => keywordMatch('area VTS is 0.5 * 45 * 90 * sin60', keyword)),
  's4q18 Area(VTS) should accept decimal-half included-angle formula'
);
for (const conceptId of ['area_JNP', 'area_VTS', 'area_VPS', 'area_JPV']) {
  assert.equal(
    s4q18.concepts[conceptId].llm_judge_requires_evidence,
    true,
    `s4q18 ${conceptId} should require deterministic numeric evidence`
  );
}
for (const conceptId of s4q18RecoveryScaffoldConcepts) {
  assert.ok(
    s4q18.concepts[conceptId].recovery_scaffold?.en?.includes('Checkpoint:'),
    `s4q18 ${conceptId} should define English checkpoint recovery`
  );
  assert.ok(
    s4q18.concepts[conceptId].recovery_scaffold?.fr?.includes('Point de contrôle'),
    `s4q18 ${conceptId} should define French checkpoint recovery`
  );
}
assert.ok(
  s4q18AreaVtsEn.some((keyword) => keywordMatch('area of VTS is (45 * 77.9) / 2 = 1752.75', keyword)),
  's4q18 Area(VTS) should accept equivalent right-triangle leg-area formula'
);
assert.equal(
  s4q18AreaVtsEn.some((keyword) => keywordMatch('TS = 45 * tan30 = 26, so area VTS = 1/2 * 45 * 26 = 585', keyword)),
  false,
  's4q18 Area(VTS) must not credit the wrong tangent-multiplication area'
);
assert.ok(
  s4q18AreaVtsMisconceptions.some((keyword) => keywordMatch('TS = 45 * tan30 = 26, so area VTS = 1/2 * 45 * 26 = 585', keyword)),
  's4q18 Area(VTS) should correct the wrong tangent-multiplication area'
);
assert.ok(
  s4q18SumGroup1En.some((keyword) => keywordMatch('740.5 + 1754 = 2494.5, so group 1 is about 2495', keyword)),
  's4q18 Group 1 should accept rough rounded sum'
);
assert.equal(
  s4q18AreaJnpEn.some((keyword) => keywordMatch('is it base times height divided by 2? but i dont have the height...', keyword)),
  false,
  's4q18 Area(JNP) must not accept a generic area-formula question as evidence'
);
assert.equal(
  s4q18.concepts.sum_group_1.llm_judge_requires_evidence,
  true,
  's4q18 Group 1 should require deterministic numeric evidence'
);
assert.ok(
  Object.keys(s4q18.concepts.sum_group_1.misconceptions || {}).some((keyword) => keywordMatch('area JNP + area VTS = 2265.6', keyword)),
  's4q18 Group 1 should correct the repeated wrong 2265.6 sum path'
);
assert.ok(
  s4q18AreaJnpMisconceptions.some((keyword) => keywordMatch('area JNP is like 2141.something', keyword)),
  's4q18 Area(JNP) should correct the wrong 2141 remembered area'
);
assert.ok(
  Object.keys(s4q18.concepts.sum_group_1.misconceptions || {}).some((keyword) => keywordMatch('sum group 1 = area JNP + area VTS = 2141.1 + 1753.7 = 3894.8 cm²', keyword)),
  's4q18 Group 1 should correct the wrong 3894.8 total from the bad JNP area'
);
assert.equal(
  s4q18SumGroup1En.includes('jnp + vts') || s4q18SumGroup1En.includes('jnp and vts'),
  false,
  's4q18 Group 1 must not credit group labels without a sum'
);
assert.equal(
  s4q18SumGroup1En.some((keyword) => keywordMatch('JNP was 2010 and VTS was 1754, so 2010 + 1754 = 3764', keyword)),
  false,
  's4q18 Group 1 must not credit wrong remembered totals'
);
assert.ok(
  s4q18JpvPathEn.some((keyword) => keywordMatch('PV squared = 90^2 + 70^2 - 2(90)(70)cos32, so PV is about 47.9', keyword)),
  's4q18 JPV path should accept rounded PV cosine-law setup'
);
assert.ok(
  s4q18JpvPathEn.some((keyword) => keywordMatch('sin96/68.1 = sinJ/47.8, so angle J is like 44.3', keyword)),
  's4q18 JPV path should accept rounded sine-law angle-J setup'
);
assert.ok(
  s4q18JpvIncludedEn.some((keyword) => keywordMatch('last angle at P is 180 - 96 - 44.3 = 39.7; that is the angle we need for area', keyword)),
  's4q18 JPV included-angle concept should accept rounded angle-P derivation'
);
assert.ok(
  s4q18JpvIncludedEn.some((keyword) => keywordMatch('angle JPV is 39.4 degrees', keyword)),
  's4q18 JPV included-angle concept should accept common rounded angle-JPV wording'
);
assert.ok(
  s4q18JpvIncludedMisconceptions.some((keyword) => keywordMatch('we use JP and PV, and the angle between them is at V, which is 96', keyword)),
  's4q18 JPV included-angle concept should correct using angle V as the included angle'
);
assert.equal(
  s4q18JpvIncludedEn.some((keyword) => keywordMatch('the angle between JP and PV is 96 at V', keyword)),
  false,
  's4q18 JPV included-angle evidence should not credit the wrong 96-at-V included angle'
);
assert.ok(
  s4q18AreaJpvEn.some((keyword) => keywordMatch('area of JPV = 1/2 * JP * PV * sin(39.7°)', keyword)),
  's4q18 Area(JPV) should accept rounded included-angle area setup'
);
assert.equal(
  s4q18AreaJpvEn.some((keyword) => keywordMatch('angle JPV is about 39.4 degrees', keyword)),
  false,
  's4q18 Area(JPV) must not credit angle identification alone'
);
assert.equal(
  s4q18AreaJpvEn.some((keyword) => keywordMatch('half of JP times PV is about 1638.2', keyword)),
  false,
  's4q18 Area(JPV) must not credit half-product work before the included-angle sine is used'
);
assert.ok(
  s4q18AreaJpvMisconceptions.some((keyword) => keywordMatch('if J, P, and S are collinear then angle JPV = 62.45 and area JPV ≈ 1451.1', keyword)),
  's4q18 Area(JPV) should correct the collinear angle route'
);
assert.ok(
  s4q18AreaJpvMisconceptions.some((keyword) => keyword === '0.5 * jp * pv * sin(96' && keywordMatch('area JPV = 0.5 * JP * PV * sin(96°)', keyword)),
  's4q18 Area(JPV) should correct variable-form sin96 area setup'
);
assert.equal(
  s4q18AreaJnpMisconceptions.includes('2047') || s4q18AreaJnpMisconceptions.includes('2048'),
  false,
  's4q18 Area(JNP) misconceptions should not use bare numeric wrong-answer triggers'
);
assert.deepEqual(
  newlyAddedBareNumericMisconceptions,
  [],
  'new geometry misconception fixes should use contextual triggers, not newly added bare numbers'
);
assert.ok(
  s4q18AreaJnpMisconceptions.some((keyword) => keyword === 'area is 2048' && keywordMatch('area is 2048', keyword)),
  's4q18 Area(JNP) should still catch contextual 2048 wrong-area wording'
);
assert.equal(
  s4q18AreaJnpMisconceptions.some((keyword) => keywordMatch('Area JNP = 2048*tan20', keyword)),
  false,
  's4q18 Area(JNP) misconceptions must not block the exact tangent-equivalent area form'
);
assert.ok(
  s4q18AreaJnpMisconceptions.some((keyword) => keyword === '1/2 * 68.11 * 64 * sin(70' && keywordMatch('I used 1/2 * 68.11 * 64 * sin(70°)', keyword)),
  's4q18 Area(JNP) should correct the reversed-side wrong 70-degree area setup'
);
assert.ok(
  s4q18AreaJnpEn.some((keyword) => keyword === '2048*tan20' && keywordMatch('Area JNP = 2048*tan20', keyword)),
  's4q18 Area(JNP) should accept the exact tangent-equivalent area form'
);
assert.ok(
  s4q18SumGroup1En.some((keyword) => keyword === '2048*tan(20°) + 1012.5√3' && keywordMatch('Group 1 = 2048*tan(20°) + 1012.5√3', keyword)),
  's4q18 Group 1 should accept exact symbolic sum with tangent and radical forms'
);
assert.ok(
  s4q18SumGroup1En.some((keyword) => keyword === '2048*tan20 + (2025√3)/2' && keywordMatch('Group 1 = 2048*tan20 + (2025√3)/2', keyword)),
  's4q18 Group 1 should accept exact symbolic sum with VTS half-radical form'
);
assert.ok(
  s4q18CompareEn.some((keyword) => keyword === '2709.25 > 2499.14' && keywordMatch('Group 2 = 2709.25 > 2499.14, so group 2 has the larger area', keyword)),
  's4q18 final comparison should accept rounded JPV-to-1040 totals and natural larger-area wording'
);
assert.ok(
  Object.keys(s4q17.concepts.computes_sin_d.misconceptions).some((keyword) => keyword === 'sin(D) = 0.55' && keywordMatch('sin(D) = 0.55', keyword)),
  's4q17 should still catch contextual wrong sin(D) value'
);
assert.ok(
  Object.keys(s4q17.concepts.computes_area.misconceptions).some((keyword) => keyword === 'height = 21.5' && keywordMatch('height is 21.5 cm', keyword)),
  's4q17 should still catch contextual wrong-height wording'
);
assert.equal(
  s4q18AreaJnpMisconceptions.some((keyword) => keywordMatch('not 2048; I need the included angle at P', keyword)),
  false,
  's4q18 Area(JNP) should not fire the 2048 misconception from a negated bare mention'
);
const s4q03PerfectSquareEn = s4q03.concepts.understands_perfect_square.evidence_keywords.en;
const s4q03ConditionEn = s4q03.concepts.knows_test_condition.evidence_keywords.en;
assert.ok(
  s4q03PerfectSquareEn.some((keyword) => keywordMatch('it can factor into something squared', keyword)),
  's4q03 opener should accept natural binomial-square reasoning'
);
assert.ok(
  s4q03ConditionEn.some((keyword) => keywordMatch('25 is 5²', keyword)),
  's4q03 condition should accept source-valid square constant evidence'
);
assert.ok(
  s4q03ConditionEn.some((keyword) => keywordMatch('negative times negative = positive', keyword)),
  's4q03 condition should accept source-valid positive-constant reasoning'
);
const s4q08GoalEn = s4q08.concepts.understands_goal.evidence_keywords.en;
assert.ok(
  s4q08GoalEn.some((keyword) => keywordMatch('looks like it goes up i guess', keyword)),
  's4q08 opener should accept natural upward-trend observations'
);
assert.ok(
  s4q08GoalEn.some((keyword) => keywordMatch('the values are pretty spread out', keyword)),
  's4q08 opener should accept source-valid spread observations'
);
const areaVtsEn = s4q18.concepts.area_VTS.evidence_keywords.en;
const areaVtsFr = s4q18.concepts.area_VTS.evidence_keywords.fr;
const jnpMisconceptions = s4q18.concepts.sets_up_jnp_sine_ratio.misconceptions;
assert.equal(
  s4q18.concepts.sets_up_jnp_sine_ratio.llm_judge_requires_evidence,
  true,
  's4q18 JNP setup should require deterministic sine-ratio evidence'
);
assert.equal(
  s4q18JnpSetupEn.some((keyword) => keywordMatch('maybe the one with the 70 degree angle', keyword)),
  false,
  's4q18 JNP setup must not credit vague JNP/70-degree orientation'
);
assert.equal(
  numericValueMatch('maybe the one with the 70 degree angle', 68.11, s4q18.concepts.sets_up_jnp_sine_ratio.numeric_validation.tolerance),
  false,
  's4q18 JNP setup numeric tolerance must not confuse the 70-degree angle for JP length'
);
assert.equal(
  numericValueMatch('JP is about 68 cm', 68.11, s4q18.concepts.sets_up_jnp_sine_ratio.numeric_validation.tolerance),
  true,
  's4q18 JNP setup numeric tolerance should still accept a rounded JP length'
);
assert.equal(
  s4q18JnpSetupEn.includes('64 is opposite') || s4q18JnpSetupEn.includes('jp is the hypotenuse') || s4q18JnpSetupEn.includes('opposite over hypotenuse'),
  false,
  's4q18 JNP setup must not credit single broad ratio/orientation phrases'
);
assert.ok(
  s4q18JnpSetupEn.some((keyword) => keywordMatch('sin70 = 64/jp, so jp = 64/sin70', keyword)),
  's4q18 JNP setup should still accept explicit sine-ratio setup'
);
assert.equal(Object.hasOwn(jnpMisconceptions, 'cos70'), false, 's4q18 JNP must not block every cosine use');
assert.equal(Object.hasOwn(jnpMisconceptions, 'cos(70'), false, 's4q18 JNP must not block every cosine use');
assert.ok(jnpMisconceptions['jp = 64/cos70'], 's4q18 JNP should still catch wrong JP cosine setup');
assert.ok(
  s4q18AreaJnpMisconceptions.some((keyword) => keywordMatch('JP = 64/cos70, so JP is 187.1', keyword)),
  's4q18 Area(JNP) should catch inherited wrong JP cosine setup'
);
assert.equal(areaVtsEn.includes('45 * 90'), false, 's4q18 Area(VTS) must not credit side-only English product');
assert.equal(areaVtsFr.includes('45 * 90'), false, 's4q18 Area(VTS) must not credit side-only French product');
assert.equal(areaVtsEn.includes('area vts'), false, 's4q18 Area(VTS) must not credit label-only English phrase');
assert.equal(areaVtsFr.includes('aire vts'), false, 's4q18 Area(VTS) must not credit label-only French phrase');
assert.equal(areaVtsEn.includes('(2025√3)/2'), true, 's4q18 Area(VTS) should accept tangent-equivalent exact form');
assert.equal(Object.hasOwn(s4q18.concepts.area_VTS.misconceptions, 'sin30'), false, 's4q18 Area(VTS) must not block valid side-finding with sin30');
assert.ok(s4q18.concepts.area_VTS.misconceptions['1/2 * 45 * 90 * sin30'], 's4q18 Area(VTS) should correct wrong sin30 area setup');
assert.ok(s4q18.concepts.area_JPV.misconceptions['(68.1)(48.1)sin96'], 's4q18 Area(JPV) should correct implicit sin96 area setup');
assert.ok(
  s4q18.concepts.identifies_jpv_included_angle.evidence_keywords.en.includes('1/2 * jp * pv * sin(angle jpv)'),
  's4q18 included-angle concept should accept formula-level evidence'
);
assert.ok(
  s4q18.concepts.area_VPS.formula_explanation.en.includes('angle VSP'),
  's4q18 Area(VPS) scaffold should label the 32° angle at S'
);
assert.ok(
  s4q18.concepts.area_JPV.evidence_keywords.en.includes('1039.65'),
  's4q18 Area(JPV) should accept common rounded value 1039.65'
);
assert.ok(
  s4q18.concepts.compares_totals.evidence_keywords.en.includes('2708.84 > 2498.95'),
  's4q18 final comparison should accept common rounded totals'
);
assert.equal(
  s4q18.concepts.compares_totals.llm_judge_requires_evidence,
  true,
  's4q18 final comparison should require deterministic final evidence'
);
assert.ok(
  s4q22.concepts.factors_quadratic.evidence_keywords.en.includes('12x+7 and 5x+3'),
  's4q22 factor concept should accept no-space combined factor statements'
);
console.log(`Keyword matching probe passed (${cases.length} cases).`);
