#!/usr/bin/env node
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { quantityClaimsEvidence, quantityClaimSequence } from '../lib/quantity-claim-evidence.js';
import { conceptHasEvidence } from '../lib/concept-evidence.js';
import { buildInitialSession } from '../lib/session-fixture.js';
import { evaluateTutorReply } from '../lib/tutor-math-guard.js';
import { normalizeNumberWords, UNPARSED_NUMBER } from '../lib/number-words.js';
import {
  independentEvidenceText,
  isTutorSuppliedEcho,
  statesExpectedNumericResult,
} from '../lib/evidence-provenance.js';

const cart = file => JSON.parse(readFileSync(new URL(`../data/cartridges/${file}`, import.meta.url)));
const node = (aliases, expected) => ({ evidence_validations: [{ type: 'quantity_claims', claims: [{ aliases, expected }] }] });
const matches = (source, message) => quantityClaimsEvidence(message, source.evidence_validations[0], { node: source });

test('declared relationships preserve implicit operand roles without redundant labels', () => {
  for (const [operator, left, right, result, symbol] of [
    ['subtract', 23, 8, 15, '-'], ['add', 2.5, 7.25, 9.75, '+'],
    ['multiply', -3, 4, -12, '*'], ['divide', -7, 2, -3.5, '/'],
  ]) {
    const spec = { type: 'quantity_claims', claims: [
      { aliases: ['first reading', 'premier repère'], expected: left },
      { aliases: ['second reading', 'second repère'], expected: right },
      { aliases: ['derived reading', 'repère calculé'], expected: result },
    ], relations: [{ operator, operands: [0, 1], result: 2 }] };
    for (const alias of ['derived reading', 'repère calculé']) {
      for (const message of [`${alias} = ${left} ${symbol} ${right} = ${result}`,
        `${alias} = ${result} = ${left} ${symbol} ${right}`]) {
        assert.equal(quantityClaimsEvidence(message, spec), true, message);
        assert.deepEqual(quantityClaimSequence([message], spec), ['verified', 'verified', 'verified']);
      }
      for (const message of [
        `${alias} = ${result}`,
        `${alias} = ${left} ${symbol} ${right}`,
        `${alias} = ${left} ${symbol} ${right} = ${result + 1}`,
        `${alias} = ${left} ${symbol} ${right} = ${result} = ${result + 1}`,
        `${alias} = ${left} ${symbol} ${right} = ${result} + 1`,
        `${alias} = ${left} ${symbol} ${right} = ${result}x`,
        `${alias} = ${left} ${symbol} ${right} = ${result}?`,
        `"${alias} = ${left} ${symbol} ${right} = ${result}"`,
        `If ${alias} = ${left} ${symbol} ${right} = ${result}, then we are done.`,
        `Si ${alias} = ${left} ${symbol} ${right} = ${result}, nous avons fini.`,
        `${alias} is not ${left} ${symbol} ${right} = ${result}`,
        `I don't think ${alias} = ${left} ${symbol} ${right} = ${result}`,
        `${alias} = ${result}. Another quantity = ${left} ${symbol} ${right} = ${result}`,
        `${alias} = ${left} ${symbol} ${right} + 0 = ${result}`,
        `${alias} = ${left} ${symbol} ${right} = ${result}. The first reading is ${left + 1}.`,
      ]) assert.equal(quantityClaimsEvidence(message, spec), false, message);
    }
    const reversed = `derived reading = ${right} ${symbol} ${left} = ${result}`;
    assert.equal(quantityClaimsEvidence(reversed, spec), ['add', 'multiply'].includes(operator), reversed);
    const wrongRoles = structuredClone(spec);
    wrongRoles.relations[0].operands.reverse();
    assert.equal(quantityClaimsEvidence(`derived reading = ${left} ${symbol} ${right} = ${result}`, wrongRoles),
      ['add', 'multiply'].includes(operator));
    const source = { evidence_validations: [spec] };
    const proof = `derived reading = ${left} ${symbol} ${right} = ${result}`;
    const independent = independentEvidenceText(source, proof, [{ role: 'assistant', content: proof }]);
    assert.equal(quantityClaimsEvidence(independent, spec), false, 'copied relation must not establish operand roles');
    assert.deepEqual(quantityClaimSequence([proof, `first reading is ${left + 1}`], spec), ['conflicted', 'verified', 'verified']);
  }
});

test('spoken arithmetic claims evaluate complete EN/FR chains with arbitrary values', () => {
  for (const fixture of [
    { alias: 'rate', fr: 'taux', expected: 4, en: 'The rate: 28 divided by 7 is indeed 4.', frText: 'Le taux : 28 divisé par 7 est bien 4.' },
    { alias: 'change', fr: 'variation', expected: -3.5, en: 'The change: -7 divided by 2 equals -3.5.', frText: 'La variation : moins 7 divisé par 2 égale -3,5.' },
    { alias: 'total', fr: 'total', expected: 18.75, en: 'The total: 12.5 plus 6.25 is 18.75.', frText: 'Le total : 12,5 plus 6,25 est 18,75.' },
    { alias: 'product', fr: 'produit', expected: -12, en: 'The product: -3 times 4 is -12.', frText: 'Le produit : moins 3 fois 4 est -12.' },
    { alias: 'quotient', fr: 'quotient', expected: 0.25, en: 'The quotient: 1 / 4 = 0.25.', frText: 'Le quotient : 1 sur 4 = 0,25.' },
  ]) {
    assert.equal(matches(node([fixture.alias], fixture.expected), fixture.en), true, fixture.en);
    assert.equal(matches(node([fixture.fr], fixture.expected), fixture.frText), true, fixture.frText);
  }
});

test('spoken arithmetic rejects wrong final results, broken chains and unsupported trailing operands', () => {
  const source = node(['rate', 'taux'], 4);
  for (const message of [
    'The rate: 28 divided by 7 is indeed 5.',
    'The rate: 28 divided by 7 is 5.',
    'The rate: 28 divided by 7 is 4 + 1.',
    'The rate: 28 divided by 7 is indeed 4 / 2.',
    'The rate: 28 divided by 7 is not 4.',
    'The rate: "28 divided by 7 is indeed 4."',
    'Le taux : 28 divisé par 7 est bien 5.',
    'Le taux : 28 divisé par 7 est 5.',
    'Le taux : 28 divisé par 7 est 4 + 1.',
  ]) assert.equal(matches(source, message), false, message);
});

test('verbal result relations share named ownership across evidence, copy exclusion and disclosure', () => {
  for (const [locale, alias, verbs] of [
    ['en', 'subtotal', ['makes', 'totals', 'adds up to', 'sums to']],
    ['fr', 'sous-total', ['donne', 'totalise']],
  ]) for (const verb of verbs) {
    const source = node([alias], 17);
    const numeric = { numeric_validation: { expected: 17, tolerance: 0,
      required_keywords: { en: [alias], fr: [alias] } } };
    const statement = `${alias} ${verb} 17.`;
    assert.equal(matches(source, statement), true, statement);
    assert.equal(statesExpectedNumericResult(statement, numeric, locale), true, statement);
    assert.equal(independentEvidenceText(numeric, `${alias} = 17`, [{ role: 'assistant', content: statement }], locale), '', statement);
    for (const invalid of [statement.replace('17', '18'), `${statement.slice(0, -1)}?`, `"${statement}"`,
      statement.replace('17', '17 * 2'), statement.replace('17', '17 times 2'),
      `${statement} ${alias} is not 17.`]) assert.equal(matches(source, invalid), false, invalid);
    assert.ok(independentEvidenceText(numeric, `${alias} = 17`,
      [{ role: 'assistant', content: `another quantity ${verb} 17.` }], locale).trim(), 'different named quantity does not own this answer');
  }
});

test('complete number representations agree across learner evidence, copies and tutor disclosure', () => {
  for (const [expected, en, fr] of [
    [14, 'fourteen', 'quatorze'], [60, 'sixty', 'soixante'], [15.6, 'fifteen point six', 'quinze virgule six'],
    [234, 'two hundred and thirty-four', 'deux cent trente-quatre'],
    [1619.43, 'one thousand six hundred nineteen point four three', 'mille six cent dix-neuf virgule quatre trois'],
    [-0.5, 'minus zero point five', 'moins zéro virgule cinq'],
    [0.05, 'zero point zero five', 'zéro virgule zéro cinq'],
    [7, 'fourteen over two', 'quatorze sur deux'],
  ]) for (const [locale, words, alias, verb] of [['en', en, 'length', 'is'], ['fr', fr, 'longueur', 'est']]) {
    const source = { ...node([alias], expected), depends_on: [], evidence_keywords: { en: [], fr: [] } };
    const own = { concept_order: ['measurement'], concepts: { measurement: source } };
    const session = buildInitialSession(own);
    const statement = `${alias} ${verb} ${words}.`;
    const digits = `${alias} = ${expected}`;
    assert.equal(conceptHasEvidence(source, independentEvidenceText(source, statement, [], locale), locale), true, statement);
    assert.equal(conceptHasEvidence(source, independentEvidenceText(source, digits, [{ role: 'assistant', content: statement }], locale), locale), false, 'worded answer copied: ' + statement);
    const denied = evaluateTutorReply(statement, { cart: own, session, activeStepId: 'measurement', locale });
    assert.ok(denied.failures.some(f => /answer_reveal|premature_numeric/.test(f.code)), 'worded disclosure: ' + statement);
    const earned = evaluateTutorReply(statement, { cart: own, session, activeStepId: 'measurement', studentMessage: digits, locale });
    assert.equal(earned.failures.some(f => /answer_reveal|wrong_numeric|premature_numeric/.test(f.code)), false, 'earned assertion: ' + statement);
  }
});

test('number normalization checks full spans and represents wrong values rather than expected prefixes', () => {
  const cases = [
    ['en', 'fourteen hundred', '1400'], ['en', 'one hundred and fourteen', '114'],
    ['fr', 'quatre-vingt-onze', '91'], ['fr', 'soixante et onze', '71'],
    ['en', 'two million three thousand four', '2003004'], ['fr', 'deux millions trois mille quatre', '2003004'],
    ['en', 'point five', '0.5'], ['en', 'negative fourteen', '-14'],
  ];
  for (const [locale, words, expected] of cases) assert.equal(normalizeNumberWords(words, locale), expected, words);
  for (const words of ['fourteen and a half', 'one thousand million', '14 quadrillion', 'fourteen plus one']) {
    assert.equal(normalizeNumberWords(words, 'en'), UNPARSED_NUMBER, words);
  }
  const source = { ...node(['length'], 14), depends_on: [], evidence_keywords: { en: [], fr: [] } };
  const own = { concept_order: ['m'], concepts: { m: source } };
  for (const text of ['length is fourteen hundred', 'length is fifteen point six']) {
    const result = evaluateTutorReply(text, { cart: own, session: buildInitialSession(own), activeStepId: 'm', locale: 'en' });
    assert.ok(result.failures.some(f => f.code === 'wrong_numeric_affirmation'), text);
  }
  const unsupported = evaluateTutorReply('length is fourteen and a half', { cart: own, session: buildInitialSession(own), activeStepId: 'm', locale: 'en' });
  assert.ok(unsupported.failures.some(f => f.code === 'unsupported_numeric_notation'));
  assert.equal(normalizeNumberWords('one of the values', 'en'), 'one of the values');
  assert.equal(normalizeNumberWords('7, 9 and 14', 'en'), '7, 9 and 14');
});

test('a solved quantity accepts complete equivalent fraction and approximation chains', () => {
  const source = node(['x'], 16 / 9);
  source.evidence_validations[0].claims[0].tolerance = 0.005;
  for (const message of [
    'x = 32/18 = 16/9 ≈ 1.78',
    'x = 32/18 ≈ 1.78',
    'x ≈ 16/9',
  ]) assert.equal(matches(source, message), true, message);

  for (const message of [
    'x = 32/18 = 16/9 ≈ 1.7',
    'x = 32/18 = 32',
    'x = 32/18 + 1',
  ]) assert.equal(matches(source, message), false, message);
});

test('a contradictory assertion of the same quantity invalidates an earlier correct claim', () => {
  const source = node(['x'], 16 / 9);
  source.evidence_validations[0].claims[0].tolerance = 0.005;
  for (const message of [
    'x = 16/9, but x = 2',
    'x = 16/9; x = 32',
    'x = 16/9 and x ≈ 1.7',
  ]) assert.equal(matches(source, message), false, message);
  for (const message of ['x = 16/9 and y = 2', 'x = 16/9; y = 999']) {
    assert.equal(matches(source, message), true, message);
  }
});

test('an equation containing the variable is not a solved quantity claim', () => {
  const source = node(['x'], 16 / 9);
  source.evidence_validations[0].claims[0].tolerance = 0.005;
  for (const message of [
    '18x = 32',
    '32 = 18x',
    '18 * x = 32',
    'x + 18 = 32',
  ]) assert.equal(matches(source, message), false, message);

  const y = node(['y'], 16);
  for (const message of ['60 - y = 44', '44 = 60 - y']) assert.equal(matches(y, message), false, message);
});

test('a bare fraction is evidence only for the active declared quantity', () => {
  const source = node(['x'], 16 / 9);
  source.evidence_validations[0].claims[0].tolerance = 0.005;
  assert.equal(conceptHasEvidence(source, '16/9', 'en'), false);
  assert.equal(conceptHasEvidence(source, '16/9', 'en', { allowBareActiveNumeric: true }), true);
  assert.equal(conceptHasEvidence(source, '32/18', 'en', { allowBareActiveNumeric: true }), true);
  assert.equal(conceptHasEvidence(source, '16/9 + 1', 'en', { allowBareActiveNumeric: true }), false);
  assert.equal(conceptHasEvidence(source, '18/9', 'en', { allowBareActiveNumeric: true }), false);
});

test('a labelled fraction is evaluated completely, never credited from its first operand', () => {
  const source = node(['slope', 'pente'], -0.5);
  for (const message of ['slope = -1/2', 'pente est −4/8', '-1/2 is the slope', 'slope = 1 / -2']) {
    assert.equal(matches(source, message), true, message);
  }
  for (const message of ['slope = -0.5 + 1', 'slope = -0.5 / 2', 'slope = -0.5 * 2', 'slope = -1/3', 'slope = -0.5x', 'Is slope -0.5?', 'slope is not -0.5']) {
    assert.equal(matches(source, message), false, message);
  }
});

test('a quantity assertion accepts ordinary relational wording without losing its label', () => {
  const mark = cart('sec3/s3q13_weighted_average.json').concepts.states_answer;
  for (const locale of ['en', 'fr']) assert.equal(conceptHasEvidence(mark, mark.formula_explanation[locale], locale), true, locale);
  const height = node(['height', 'hauteur'], 10);
  for (const message of ['height of 10', 'hauteur de 10', '10 cm for the height', '10 cm pour la hauteur']) assert.equal(matches(height, message), true, message);
  for (const message of ['10 cm for the width', 'height of 100', 'height2 = 10', '10 is not the height', 'height = 10 + 2']) assert.equal(matches(height, message), false, message);
});

test('an authored keyword prefix cannot overrule a rejected complete quantity assertion', () => {
  const slope = cart('sec4/s4q25_perpendicular_distance.json').concepts.slope_of_bc;
  for (const message of ['slope = -0.5 + 1', 'slope = -0.5 / 2', 'slope = -0.5 is not correct', 'Is slope = -0.5 correct?']) {
    assert.equal(conceptHasEvidence(slope, message), false, message);
  }
});

test('natural phrasing and numbers inside quantity labels do not disguise a supplied answer', () => {
  const source = cart('sec3/s3q13_weighted_average.json').concepts.states_answer;
  for (const supplied of ['Test 4 = 81.2.', 'The student obtained a mark of 81.2 on test 4.']) {
    const history = [{ role: 'assistant', content: supplied }];
    for (const answer of ['81.2 on test 4', 'Test 4 = 81.2', '81,2 à l’examen 4']) {
      assert.equal(isTutorSuppliedEcho(source, answer, history), true, `${supplied} -> ${answer}`);
    }
    assert.equal(isTutorSuppliedEcho(source, 'Test 4 = 20.3 / 0.25', history), false, 'a new independent calculation remains evidence');
  }
});

test('two quantities need both complete labelled counts, including natural count nouns', () => {
  const source = cart('sec3/s3q19_statistical_choices.json').concepts.applies_both_criteria;
  for (const message of ['5 from Group 1 and 3 from Group 2', '5 students from Group 1 and 3 students from Group 2', '5 élèves du groupe 1 et 3 élèves du groupe 2']) {
    assert.equal(conceptHasEvidence(source, message), true, message);
  }
  for (const message of ['5 and 3', '5 from Group 1', '5 from Group 1 and 4 from Group 2', '5 not from Group 1 and 3 from Group 2']) assert.equal(matches(source, message), false, message);
});

test('complete parenthesized and pi-based authored calculations remain independently verifiable', () => {
  const birdhouse = cart('sec3/s3q16_birdhouse.json');
  for (const step of ['computes_pyramid_area', 'subtracts_opening']) {
    const source = birdhouse.concepts[step];
    for (const locale of ['en', 'fr']) assert.equal(conceptHasEvidence(source, source.formula_explanation[locale], locale), true, `${step} ${locale}`);
  }
  const area = birdhouse.concepts.computes_pyramid_area;
  assert.equal(matches(area, '(48 × 10)/2 = 240 cm²'), true);
  assert.equal(matches(area, '(48 × 10)/3 = 240 cm²'), false, 'an incorrect equality is not evidence');
  assert.equal(matches(area, 'pyramid lateral area = 240 / 2'), false, 'a correct operand is not the claimed result');
});

test('an isolated later quantity claim is found without treating a compound left side as that quantity', () => {
  const source = node(['y'], 16);
  for (const message of [
    'so 2(30) - y = 44, which gives y = 16',
    'donc 2(30) - y = 44, ce qui donne y = 16',
    '2(30) - y = 44; y = 2(30) - 44',
  ]) assert.equal(matches(source, message), true, message);
  for (const message of [
    '2(30) - y = 16', '2 * y = 16', '(2 - y) = 16', 'x + y = 16',
    '2(30) - y = 44, which gives y = 16 + 1',
    '2(30) - y = 44, ce qui donne y = 16 / 2',
    '2(30) - y = 44, is y = 16?', '16 = y + 1',
  ]) assert.equal(matches(source, message), false, message);
  const other = node(['z'], 9);
  assert.equal(matches(other, '7 - z = -2, therefore z = 9'), true);
  assert.equal(matches(other, '7 - z = 9'), false);
});

test('worded tutor results and digit learner copies share provenance in English and French', () => {
  const dimensions = {
    evidence_validations: [{
      type: 'quantity_claims',
      claims: [
        { aliases: ['length', 'longueur'], expected: 14 },
        { aliases: ['width', 'largeur'], expected: 9 },
      ],
    }],
  };
  for (const fixture of [
    { locale: 'en', tutor: 'Length is fourteen.', learner: 'length = 14; width = 9' },
    { locale: 'fr', tutor: 'La longueur est quatorze.', learner: 'longueur = 14; largeur = 9' },
    { locale: 'en', tutor: 'Length is 14.', learner: 'length is fourteen; width is nine' },
    { locale: 'fr', tutor: 'La longueur est 14.', learner: 'longueur est quatorze; largeur est neuf' },
  ]) {
    const history = [{ role: 'assistant', content: fixture.tutor }];
    const independent = independentEvidenceText(dimensions, fixture.learner, history, fixture.locale);
    assert.equal(conceptHasEvidence(dimensions, independent, fixture.locale), false, fixture.tutor);
    assert.equal(isTutorSuppliedEcho(dimensions, fixture.learner, history, fixture.locale), true, fixture.tutor);
  }
});

test('equal-valued labels retain distinct provenance ownership', () => {
  const square = {
    evidence_validations: [{
      type: 'quantity_claims',
      claims: [
        { aliases: ['length', 'longueur'], expected: 14 },
        { aliases: ['width', 'largeur'], expected: 14 },
      ],
    }],
  };
  for (const fixture of [
    { locale: 'en', tutor: 'Length is fourteen.', learner: 'width = 14', combined: 'length = 14; width = 14' },
    { locale: 'fr', tutor: 'La longueur est quatorze.', learner: 'largeur = 14', combined: 'longueur = 14; largeur = 14' },
  ]) {
    const history = [{ role: 'assistant', content: fixture.tutor }];
    assert.equal(independentEvidenceText(square, fixture.learner, history, fixture.locale), fixture.learner);
    assert.equal(isTutorSuppliedEcho(square, fixture.learner, history, fixture.locale), false);
    const independent = independentEvidenceText(square, fixture.combined, history, fixture.locale);
    assert.match(independent, fixture.locale === 'fr' ? /largeur\s*=\s*14/u : /width\s*=\s*14/u);
    assert.doesNotMatch(independent, fixture.locale === 'fr' ? /longueur/u : /length/u);
    assert.equal(conceptHasEvidence(square, independent, fixture.locale), false);
  }
});

test('worded assertions are bounded source-value evidence and new transformations remain independent', () => {
  const dimensions = {
    evidence_validations: [{
      type: 'quantity_claims',
      claims: [
        { aliases: ['length', 'longueur'], expected: 14 },
        { aliases: ['width', 'largeur'], expected: 9 },
      ],
    }],
  };
  for (const fixture of [
    { locale: 'en', assertion: 'length is fourteen; width is nine', transformed: 'length = 7 * 2; width = 3 * 3', tutor: 'Length is fourteen.' },
    { locale: 'fr', assertion: 'longueur est quatorze; largeur est neuf', transformed: 'longueur = 7 * 2; largeur = 3 * 3', tutor: 'La longueur est quatorze.' },
  ]) {
    const normalized = independentEvidenceText(dimensions, fixture.assertion, [], fixture.locale);
    assert.equal(conceptHasEvidence(dimensions, normalized, fixture.locale), true, fixture.assertion);
    const history = [{ role: 'assistant', content: fixture.tutor }];
    const independent = independentEvidenceText(dimensions, fixture.transformed, history, fixture.locale);
    assert.equal(conceptHasEvidence(dimensions, independent, fixture.locale), true, fixture.transformed);
    assert.equal(isTutorSuppliedEcho(dimensions, fixture.transformed, history, fixture.locale), false, fixture.transformed);
  }
});

test('supported cardinals abstain inside unsupported number spans', () => {
  const fixtures = [
    { locale: 'en', alias: 'length', expected: 14, messages: [
      'length is fourteen hundred', 'length is one hundred and fourteen',
      'length is fourteen point five', 'length is fourteen and a half',
      'length is fourteen over two', 'length is fourteen plus one', 'length is negative fourteen',
    ] },
    { locale: 'fr', alias: 'longueur', expected: 14, messages: [
      'longueur est quatorze cents', 'longueur est cent quatorze',
      'longueur est quatorze virgule cinq', 'longueur est quatorze et demi',
      'longueur est quatorze sur deux', 'longueur est quatorze plus un', 'longueur est moins quatorze',
    ] },
    { locale: 'en', alias: 'length', expected: 20, messages: ['length is twenty-one', 'length is twenty one'] },
    { locale: 'fr', alias: 'longueur', expected: 20, messages: ['longueur est vingt-et-un', 'longueur est vingt et un'] },
    { locale: 'en', alias: 'length', expected: 5, messages: ['length is fourteen point five'] },
    { locale: 'en', alias: 'length', expected: 2, messages: ['length is fourteen over two'] },
    { locale: 'en', alias: 'length', expected: 1, messages: ['length is fourteen plus one'] },
    { locale: 'fr', alias: 'longueur', expected: 5, messages: ['longueur est quatorze virgule cinq'] },
    { locale: 'fr', alias: 'longueur', expected: 2, messages: ['longueur est quatorze sur deux'] },
    { locale: 'fr', alias: 'longueur', expected: 1, messages: ['longueur est quatorze plus un'] },
  ];
  for (const fixture of fixtures) {
    const source = node([fixture.alias], fixture.expected);
    for (const message of fixture.messages) {
      const normalized = independentEvidenceText(source, message, [], fixture.locale);
      assert.equal(conceptHasEvidence(source, normalized, fixture.locale), false, message);
    }
  }
});

test('questions, hypothetical premises, quotations and negated worded values are not tutor disclosures', () => {
  const length = { numeric_validation: { expected: 14, required_keywords: { en: ['length'], fr: ['longueur'] } } };
  const width = { numeric_validation: { expected: 9, required_keywords: { en: ['width'], fr: ['largeur'] } } };
  const fixtures = [
    { locale: 'en', text: 'Is the length fourteen?' },
    { locale: 'en', text: 'If the length is fourteen, then the width is nine.' },
    { locale: 'en', text: 'The claim “length is fourteen” needs checking.' },
    { locale: 'en', text: 'The length is not fourteen.' },
    { locale: 'fr', text: 'Est-ce que la longueur est quatorze?' },
    { locale: 'fr', text: 'Si la longueur est quatorze, alors la largeur est neuf.' },
    { locale: 'fr', text: 'L’affirmation « la longueur est quatorze » reste à vérifier.' },
    { locale: 'fr', text: 'La longueur n’est pas quatorze.' },
  ];
  for (const fixture of fixtures) {
    assert.equal(statesExpectedNumericResult(fixture.text, length, fixture.locale), false, fixture.text);
    assert.equal(statesExpectedNumericResult(fixture.text, width, fixture.locale), false, fixture.text);
    const learner = fixture.locale === 'fr' ? 'longueur = 14; largeur = 9' : 'length = 14; width = 9';
    const dimensions = { evidence_validations: [{ type: 'quantity_claims', claims: [
      { aliases: fixture.locale === 'fr' ? ['longueur'] : ['length'], expected: 14 },
      { aliases: fixture.locale === 'fr' ? ['largeur'] : ['width'], expected: 9 },
    ] }] };
    assert.equal(isTutorSuppliedEcho(dimensions, learner, [{ role: 'assistant', content: fixture.text }], fixture.locale), false, fixture.text);
  }
  assert.equal(statesExpectedNumericResult('Suppose the length is fourteen. The width is nine.', length, 'en'), false);
  assert.equal(statesExpectedNumericResult('Suppose the length is fourteen. The width is nine.', width, 'en'), true);
});
