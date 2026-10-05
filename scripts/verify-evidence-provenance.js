#!/usr/bin/env node
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { buildInitialSession } from '../lib/session-fixture.js';
import { applyOrchestratorAdvancement, reconcileHistoryEvidence } from '../lib/concept-evaluator.js';
import { independentEvidenceText, isTutorSuppliedEcho, statesExpectedNumericResult } from '../lib/evidence-provenance.js';
import { reconcileEvidenceLedger } from '../lib/evidence-ledger.js';
import { conceptHasEvidence, hasProportionSetupEvidence, findNumericMismatchFeedback } from '../lib/concept-evidence.js';
import { classifyStepAttempt } from '../lib/step-attempt.js';
import { emitTurnBundle } from '../lib/turn-bundle.js';
import { evaluateTutorReply } from '../lib/tutor-math-guard.js';
import { buildTutorPrompt } from '../lib/tutor-prompt.js';
import { buildTutorBrief } from '../lib/tutor-brief.js';
import { classifyStudentMove } from '../lib/student-move-classifier.js';
import { answerTaskReceipt, sourceSubtaskAttempt, authoredAdditiveTerms, bindTutorQuestion, taskSourceCoverage, verifiedAdditiveRemainder } from '../lib/recovery-action.js';
import * as algebra from '../lib/algebraic-equivalence.js';
import { numericCollectionEvidence } from '../lib/collection-evidence.js';
const { equationEquivalentEvidence, expressionEquivalentEvidence } = algebra;

const paired = text => ({ en: text, fr: text });
test('Q2 copied expansion cannot become graph evidence through a rearranged equality', () => {
  const cart = JSON.parse(readFileSync('data/cartridges/sec3/s3q02_polynomial_expansion.json', 'utf8'));
  const node = cart.concepts.expands_first_square;
  const supplied = { role: 'assistant', content: 'Squaring means multiplying the whole bracket by itself: (4x − 1)² = (4x − 1)(4x − 1). Distribution gives 16x² − 4x − 4x + 1 = 16x² − 8x + 1.' };
  const copied = '(4x - 1)(4x - 1) = 16x^2 - 8x + 1';
  assert.equal(independentEvidenceText(node, copied, [supplied], 'en', { learnerCandidate: true }), '');
  assert.equal(independentEvidenceText(node, copied, [], 'en', { learnerCandidate: true }), copied);
  const newWork = '4x*4x - 4x - 4x + 1 = 16x^2 - 8x + 1';
  assert.equal(independentEvidenceText(node, newWork, [supplied], 'en', { learnerCandidate: true }), newWork);
  for (const [message, expected] of [
    ['16x2', 'BLOCKED'],
    [copied, 'BLOCKED'],
    [newWork, 'LIT'],
    ['(4x - 1)(4x - 1) = 16x^2 + 8x + 1', 'BLOCKED'],
  ]) {
    const state = buildInitialSession(cart);
    state.history.push(supplied);
    applyOrchestratorAdvancement({ cart, session: state, message, locale: 'en',
      studentMove: classifyStudentMove(message), flags: state.orchestratorFlags,
      activeStepId: 'expands_first_square' });
    assert.equal(state.conceptStates.expands_first_square, expected, message);
  }
});
test('whole-turn answer adoption survives task projection for current and deferred evidence', () => {
  const cart = JSON.parse(readFileSync('data/cartridges/sec4/s4q02_correlation_ordering.json', 'utf8'));
  const lesson = JSON.parse(readFileSync('data/benchmarks/bank-recordings/diagnostic-20260920-ownership/s4q02_misconception.json', 'utf8'));
  const turn = lesson.turns[2];
  const state = buildInitialSession(cart);
  state.conceptStates = structuredClone(turn.state_before.concept_states);
  state.history = lesson.turns.slice(0, 2).flatMap(t => [
    {role:'user',content:t.submitted_message},{role:'assistant',content:t.tutor_response}]);
  applyOrchestratorAdvancement({cart,session:state,message:turn.submitted_message,locale:'en',
    studentMove:classifyStudentMove(turn.submitted_message),flags:state.orchestratorFlags,
    activeStepId:'understands_correlation_strength'});
  assert.ok(!state.pendingConceptEvidence?.identifies_answer, 'hypothetical C cannot survive the adopted final B as deferred answer evidence');
  state.history.push({role:'user',content:turn.submitted_message});
  for (const id of cart.concept_order) state.conceptStates[id] = id === 'identifies_answer' ? 'BLOCKED' : 'LIT';
  reconcileHistoryEvidence(cart,state,'en',{activeStepId:'identifies_answer'});
  assert.equal(state.conceptStates.identifies_answer, 'BLOCKED', 'history cannot resurrect the rejected option');

  const transfer = JSON.parse(readFileSync('data/cartridges/sec3/s3q07_cone_sphere_volume.json', 'utf8'));
  for (const [message, expected] of [
    ['I choose D. I change my mind: I choose A.', 'BLOCKED'],
    ['I choose A. I correct that: I choose D.', 'LIT'],
    ['I choose A. Is D the answer?', 'BLOCKED'],
  ]) {
    const s = buildInitialSession(transfer);
    for (const id of transfer.concept_order) s.conceptStates[id] = id === 'identifies_answer' ? 'BLOCKED' : 'LIT';
    applyOrchestratorAdvancement({cart:transfer,session:s,message,locale:'en',
      studentMove:classifyStudentMove(message),flags:s.orchestratorFlags,activeStepId:'identifies_answer'});
    assert.equal(s.conceptStates.identifies_answer, expected, message);
  }
  const copiedChoice = buildInitialSession(transfer);
  for (const id of transfer.concept_order) copiedChoice.conceptStates[id] = id === 'identifies_answer' ? 'BLOCKED' : 'LIT';
  copiedChoice.history = [{ role: 'assistant', content: 'The answer is D.' }];
  applyOrchestratorAdvancement({ cart: transfer, session: copiedChoice,
    message: 'I choose A. I correct that: I choose D.', locale: 'en',
    studentMove: classifyStudentMove('I choose A. I correct that: I choose D.'),
    flags: copiedChoice.orchestratorFlags, activeStepId: 'identifies_answer' });
  assert.equal(copiedChoice.conceptStates.identifies_answer, 'BLOCKED', 'tutor-supplied final choice was copied');
});
test('new ordered work survives removal of copied intermediate calculations in the same turn', () => {
  const cart = JSON.parse(readFileSync('data/cartridges/sec4/s4q02_correlation_ordering.json', 'utf8'));
  const lesson = JSON.parse(readFileSync('data/benchmarks/bank-recordings/diagnostic-20260920-application/s4q02_misconception.json', 'utf8'));
  for (const index of [6, 7, 8]) {
    const turn = lesson.turns[index];
    const state = buildInitialSession(cart);
    state.conceptStates = structuredClone(turn.state_before.concept_states);
    state.history = lesson.turns.slice(0, index).flatMap(t => [
      {role: 'user', content: t.submitted_message}, {role: 'assistant', content: t.tutor_response}]);
    applyOrchestratorAdvancement({cart, session: state, message: turn.submitted_message, locale: 'en',
      studentMove: classifyStudentMove(turn.submitted_message), flags: state.orchestratorFlags,
      activeStepId: 'understands_correlation_strength'});
    assert.equal(state.conceptStates.understands_correlation_strength, 'LIT', `T${turn.n}: actual complete ordering is observable despite the open conceptual question`);
    assert.equal(state.conceptStates.orders_by_strength, 'LIT', `T${turn.n}: no ordering restatement`);
  }
  const spec = {type:'numeric_collection', values:[-0.2, 0.9, -0.5], labels:[7, 9, 4], transform:'absolute', claim:'ascending_order'};
  assert.equal(numericCollectionEvidence('That gives items 7, 4, 9.', spec), true);
  assert.equal(numericCollectionEvidence('That gives items 9, 4, 7.', spec), false);
  assert.equal(numericCollectionEvidence('The absolute values are 0.2, 0.5, 0.9.', spec), false);
  assert.equal(numericCollectionEvidence('That gives items 7, 4.', spec), false);
  assert.equal(numericCollectionEvidence('Are the items 7, 4, 9?', spec), false);
  assert.equal(numericCollectionEvidence('How do I arrange items 7, 4, 9?', spec), false);
  assert.equal(numericCollectionEvidence('My order is 7, 4, 9. Why does the sign not matter?', spec), true);
  const questionState = buildInitialSession(cart);
  applyOrchestratorAdvancement({cart,session:questionState,message:'Are the items 2, 1, 3?',locale:'en',
    studentMove:classifyStudentMove('Are the items 2, 1, 3?'),flags:questionState.orchestratorFlags,
    activeStepId:'understands_correlation_strength'});
  assert.ok(!questionState.pendingConceptEvidence?.orders_by_strength, 'a request naming items must not store pending ordering evidence');
  const transformed = {...spec, claim:'transformed_values'};
  assert.equal(numericCollectionEvidence('My calculation gives 0.2, 0.5, 0.9.', transformed), true);
  assert.equal(numericCollectionEvidence('My calculation gives 0.2, 0.5, 0.8.', transformed), false);
  assert.equal(numericCollectionEvidence('That gives items 7, 4, 9.', transformed), false);
  assert.equal(numericCollectionEvidence('That gives items 1, 2, 3.', {
    ...transformed, values:[-1, -2, -3], labels:[1, 2, 3]}), false);
});
test('conceptual application cannot be credited by topic words during a contradictory rule', () => {
  const cart = JSON.parse(readFileSync('data/cartridges/sec4/s4q02_correlation_ordering.json', 'utf8'));
  const lesson = JSON.parse(readFileSync('data/benchmarks/bank-recordings/diagnostic-20260920-witness/s4q02_misconception.json', 'utf8'));
  const node = cart.concepts.understands_correlation_strength;
  const replay = candidate => {
    const state = buildInitialSession(candidate);
    state.conceptStates = structuredClone(lesson.turns[1].state_before.concept_states);
    state.history = [{role: 'user', content: lesson.turns[0].submitted_message},
      {role: 'assistant', content: lesson.turns[0].tutor_response}];
    applyOrchestratorAdvancement({cart: candidate, session: state, message: lesson.turns[1].submitted_message,
      activeStepId: 'understands_correlation_strength', studentMove: classifyStudentMove(lesson.turns[1].submitted_message), locale: 'en'});
    return state;
  };
  const legacy = structuredClone(cart);
  delete legacy.concepts.understands_correlation_strength.evidence_validations;
  assert.equal(replay(legacy).conceptStates.understands_correlation_strength, 'LIT', 'negative control reproduces unvalidated conceptual credit at the real evidence boundary');
  for (const turn of lesson.turns) {
    assert.equal(conceptHasEvidence(node, turn.submitted_message, 'en'), false, `T${turn.n}: persistent false rule is not understanding`);
  }
  const state = replay(cart);
  assert.notEqual(state.conceptStates.understands_correlation_strength, 'LIT', 'downstream magnitude work cannot imply application of a rejected rule');
  assert.equal(conceptHasEvidence(node, 'The absolute values are 0.56, 0.52, 0.88. Weakest to strongest is 2, 1, 3.', 'en'), true);
  // A structural validator cannot establish understanding of arbitrary prose.
  // Keep its observable scope explicit rather than adding phrase exceptions.
  assert.equal(conceptHasEvidence(node, 'Weakest to strongest is 2, 1, 3, but negative correlations are always weaker than positive correlations.', 'en'), true);
  assert.match(node.description.en, /conceptual understanding.*remains for tutor assessment/);
});
test('unverified task framing preserves complete typed work before scalar clause splitting', () => {
  const cart = JSON.parse(readFileSync('data/cartridges/sec4/s4q02_correlation_ordering.json', 'utf8'));
  const lesson = JSON.parse(readFileSync('data/benchmarks/bank-recordings/diagnostic-20260920-catalog/s4q02_misconception.json', 'utf8'));
  const turn = lesson.turns[1];
  const exercise = message => {
    const state = buildInitialSession(cart);
    state.conceptStates = structuredClone(turn.state_before.concept_states);
    state.litCount = turn.state_before.lit_count;
    state.history = lesson.turns.slice(0, 1).flatMap(t => [
      {role: 'user', content: t.submitted_message}, {role: 'assistant', content: t.tutor_response}]);
    applyOrchestratorAdvancement({cart, session: state, message, locale: 'en',
      studentMove: classifyStudentMove(message), flags: state.orchestratorFlags, activeStepId: 'computes_absolute_values'});
    return state.conceptStates.computes_absolute_values;
  };
  assert.equal(exercise(turn.submitted_message), 'LIT', 'the complete independent collection must survive task framing');
  for (const negative of [
    'What are the absolute values 0.52, 0.56, 0.88?',
    'What are the absolute values 0.52, 0.56, 0.88? I am confused.',
    'Are the absolute values 0.52, 0.56, 0.88? This topic is hard.',
    'Can you explain why the absolute values are 0.52, 0.56, 0.88? I am confused.',
    'The absolute values are 0.52, 0.56.',
    '|-0.56| = 0.52; |0.52| = 0.56; |-0.88| = 0.88',
    lesson.turns[0].tutor_response,
  ]) assert.notEqual(exercise(negative), 'LIT', negative);
});
test('declared collection evidence rejects copied signed inputs and wrong ordering despite topic keywords', () => {
  const cart = JSON.parse(readFileSync('data/cartridges/sec4/s4q02_correlation_ordering.json', 'utf8'));
  const lesson = JSON.parse(readFileSync('data/benchmarks/bank-recordings/diagnostic-20260920/s4q02_misconception.json', 'utf8'));
  const wrong = lesson.turns[0].submitted_message;
  const legacy = structuredClone(cart);
  for (const id of ['computes_absolute_values', 'orders_by_strength']) {
    delete legacy.concepts[id].evidence_validations;
    assert.equal(conceptHasEvidence(legacy.concepts[id], wrong, 'en', { cart: legacy, conceptId: id }), true,
      'negative control must reproduce keyword-only over-credit');
  }
  for (const id of ['computes_absolute_values', 'orders_by_strength']) {
    assert.equal(conceptHasEvidence(cart.concepts[id], wrong, 'en', { cart, conceptId: id }), false);
  }
  const session = buildInitialSession(cart);
  applyOrchestratorAdvancement({ cart, session, message: wrong, locale: 'en',
    activeStepId: 'understands_correlation_strength', studentMove: { class: 'productive' } });
  assert.notEqual(session.conceptStates.orders_by_strength, 'LIT');
  assert.notEqual(session.conceptStates.computes_absolute_values, 'LIT');
  const valid = 'ignore the sign; the absolute values are 0.56, 0.52, and 0.88, so weakest to strongest is 2 then 1 then 3';
  for (const id of ['computes_absolute_values', 'orders_by_strength']) {
    assert.equal(conceptHasEvidence(cart.concepts[id], valid, 'en', { cart, conceptId: id }), true);
  }
  cart.concepts.computes_absolute_values.evidence_validations[0].examples.en.push('an invented fixture');
  assert.equal(conceptHasEvidence(cart.concepts.computes_absolute_values, 'an invented fixture', 'en', { cart, conceptId: 'computes_absolute_values' }), false,
    'assurance examples must never become matching keywords');
});
test('collection capability transfers by data, preserves signs, complete sets and contradictory claims', () => {
  const spec = { type: 'numeric_collection', values: [-0.2, 0.9, -0.5], labels: [4, 8, 9], transform: 'absolute', claim: 'ascending_order' };
  assert.equal(numericCollectionEvidence('order: 4, then 9, then 8', spec), true);
  assert.equal(numericCollectionEvidence('strongest to weakest: 8, 9, 4', spec), true);
  assert.equal(numericCollectionEvidence('strongest to weakest: 4, 9, 8', spec), false);
  assert.equal(numericCollectionEvidence('weakest to strongest: 0.9 > 0.5 > 0.2', spec), false);
  assert.equal(numericCollectionEvidence('strongest to weakest: 0.2 < 0.5 < 0.9', spec), false);
  assert.equal(numericCollectionEvidence('order: 9, 4, 8', spec), false);
  assert.equal(numericCollectionEvidence('0.2 < 0.5 < 0.9', spec), true);
  assert.equal(numericCollectionEvidence('0.9 > 0.5 > 0.2', spec), true);
  assert.equal(numericCollectionEvidence('order: 4, 9, 8; my order is 9, 4, 8', spec), false);
  assert.equal(numericCollectionEvidence('order: 4, 9', spec), false);
  assert.equal(numericCollectionEvidence('if the order is 4, 9, 8', spec), false);
  assert.equal(numericCollectionEvidence('The quoted order was "4, 9, 8"', spec), false);
  const values = { ...spec, claim: 'transformed_values' };
  assert.equal(numericCollectionEvidence('absolute values: 0.2, 0.9, 0.5', values), true);
  assert.equal(numericCollectionEvidence('absolute values: -0.2, 0.9, -0.5', values), false);
  assert.equal(numericCollectionEvidence('|-0.2| = 0.2; |0.9| = 0.9; |-0.5| = 0.5', values), true);
  assert.equal(numericCollectionEvidence('|-0.2| = -0.2; |0.9| = 0.9; |-0.5| = 0.5', values), false);
});
const numeric = (expected, aliases = []) => ({
  depends_on: [], description: paired(`length = ${expected}`), evidence_keywords: paired([]),
  evidence_requires_numeric: true,
  numeric_validation: { expected, tolerance: 0, required_keywords: paired(aliases) },
});
const result = {
  ...numeric(12, ['length', 'longueur']), depends_on: ['setup'],
  evidence_validations: [{ type: 'arithmetic_relation', operands: [3, 4], operator: '*', result: 12 }],
};
const cart = {
  question_id: 'provenance-fixture', concept_order: ['setup', 'result'],
  concepts: { setup: { depends_on: [], description: paired('select the product relation'), evidence_keywords: paired(['choose multiplication']) }, result },
  evidence_implications: [{ child: 'result', parent: 'setup' }],
};
const tutor = content => ({ role: 'assistant', content });
const user = content => ({ role: 'user', content });
const advance = (cart, session, message) => applyOrchestratorAdvancement({
  cart, session, message, activeStepId: Object.keys(session.conceptStates).find(id => session.conceptStates[id] === 'BLOCKED'),
  studentMove: { class: 'productive' }, locale: 'en',
});

test('declared quantities compose independent split-turn work without a restatement checkpoint', () => {
  const own = { question_id: 'component-proof', concept_order: ['measurements'], concepts: {
    measurements: { depends_on: [], description: paired('find both measurements'), evidence_keywords: paired([]),
      evidence_validations: [{ type: 'quantity_claims', claims: [
        { aliases: ['length', 'longueur'], expected: 14 }, { aliases: ['width', 'largeur'], expected: 9 },
      ] }] },
  } };
  function commit(session, message) {
    const attempt = sourceSubtaskAttempt(own, session, 'measurements', message, 'en');
    const receipt = answerTaskReceipt(attempt, 'measurements', message, session.history, 'en');
    advance(own, session, message);
    session.history.push({ ...user(message), answerTask: receipt });
  }
  for (const [first, second] of [
    ['The length is 14. How do I find the width?', 'The width is 9.'],
    ['La largeur est 9.', 'La longueur est 14.'],
    ['length = 28/2', 'width = 18/2'],
  ]) {
    const session = buildInitialSession(own);
    session.history.push(tutor('What is the first measurement?'));
    commit(session, first);
    assert.equal(session.conceptStates.measurements, 'BLOCKED', 'one component is not mastery');
    session.history.push(tutor('What is the other measurement?'));
    commit(session, second);
    assert.equal(session.conceptStates.measurements, 'LIT', `${first} / ${second}`);
  }
  for (const conflict of ['length = 15', 'length is not 14', "longueur n'est pas 14", 'length = 14; length = 15']) {
    const session = buildInitialSession(own);
    session.history.push(tutor('What is the first measurement?'));
    commit(session, 'length = 14');
    commit(session, conflict);
    commit(session, 'width = 9');
    assert.equal(session.conceptStates.measurements, 'BLOCKED', conflict);
    commit(session, 'length = 14');
    assert.equal(session.conceptStates.measurements, 'LIT', 'new independent correction restores component proof');
  }
  for (const supplied of ['length = 14', 'La longueur est 14.']) {
    const session = buildInitialSession(own);
    session.history.push(tutor(supplied));
    commit(session, supplied);
    commit(session, 'width = 9');
    assert.equal(session.conceptStates.measurements, 'BLOCKED', 'copied component was composed');
  }
  for (const missing of ['14', 'The tutor said "length = 14".', 'La réponse donnée est «longueur = 14».']) {
    const session = buildInitialSession(own);
    session.history.push(tutor('What is the first measurement?'));
    commit(session, missing);
    commit(session, 'width = 9');
    assert.equal(session.conceptStates.measurements, 'BLOCKED', missing);
  }
});

test('saved live comparison retains separately earned quantities and blocks a skipped next step', () => {
  const own = JSON.parse(readFileSync(new URL('../data/cartridges/sec3/s3q01_statistics_distribution.json', import.meta.url)));
  const session = buildInitialSession(own);
  for (const id of own.concept_order) {
    if (id === 'checks_mean_median') break;
    session.conceptStates[id] = 'LIT';
  }
  session.conceptStates.checks_mean_median = 'BLOCKED';
  const commit = message => {
    const attempt = sourceSubtaskAttempt(own, session, 'checks_mean_median', message, 'en');
    const receipt = answerTaskReceipt(attempt, 'checks_mean_median', message, session.history, 'en');
    advance(own, session, message);
    session.history.push({ ...user(message), answerTask: receipt });
  };
  session.history.push(tutor('Now that we have the total, we can divide it by the number of values to find the mean. To do this, we need to divide 234 by 15. What do you get when you divide 234 by 15?'));
  commit('234 divided by 15 is 15.6. So the mean is 15.6. How do I find the median?');
  assert.equal(session.conceptStates.checks_mean_median, 'BLOCKED');
  const brief = buildTutorBrief(own, session, {}, { activeStepId: 'checks_mean_median', locale: 'en' });
  assert.match(JSON.stringify(brief.prior_evidence), /15\.6/);
  const earned = evaluateTutorReply('The mean is 15.6. Which value is in the middle?', {
    cart: own, session, activeStepId: 'checks_mean_median', locale: 'en',
  });
  assert.equal(earned.failures.some(f => /answer_reveal/.test(f.code)), false);
  const unearned = evaluateTutorReply('The median is 15. Which value is in the middle?', {
    cart: own, session, activeStepId: 'checks_mean_median', locale: 'en',
  });
  assert.ok(unearned.failures.some(f => /answer_reveal/.test(f.code)));
  session.history.push(tutor('Since we have 15 values, the median will be the middle value, which is the 8th value. Looking at the ordered data set, what is the 8th value?'));
  commit('The 8th value is 15, so the median is 15. That is different from the mean, 15.6, so B is false.');
  assert.equal(session.conceptStates.checks_mean_median, 'LIT');
  assert.equal(session.conceptStates.checks_iqr, 'BLOCKED');
  const skipped = evaluateTutorReply("Now that we've checked the mean and median, we need to check the range. What is the difference between the largest and smallest values in the data set?", {
    cart: own, session, activeStepId: 'checks_iqr', locale: 'en',
  });
  assert.ok(skipped.failures.length, 'saved wrong-step reply must not pass on the newly active step');
});

test('historical split quantities recover once without reviving a contradicted component', () => {
  const own = { concept_order: ['measurements'], concepts: { measurements: {
    depends_on: [], evidence_keywords: paired([]), evidence_validations: [{ type: 'quantity_claims', claims: [
      { aliases: ['length'], expected: 14 }, { aliases: ['width'], expected: 9 },
    ] }],
  } } };
  for (const [messages, expected] of [
    [['length = 14', 'width = 9'], 'LIT'],
    [['width = 9', 'length = 14'], 'LIT'],
    [['length = 14', 'length is not 14', 'width = 9'], 'BLOCKED'],
  ]) {
    const session = buildInitialSession(own);
    session.history = messages.flatMap(message => [tutor('What measurement have you found?'), user(message)]);
    reconcileHistoryEvidence(own, session, 'en', { activeStepId: 'measurements' });
    assert.equal(session.conceptStates.measurements, expected, messages.join(' / '));
  }
});

test('a named component question owns its concise answer across current and historical evidence', () => {
  const own = { concept_order: ['measurements'], concepts: { measurements: {
    depends_on: [], evidence_keywords: paired([]), evidence_validations: [{ type: 'quantity_claims', claims: [
      { aliases: ['length', 'longueur'], expected: 14 }, { aliases: ['width', 'largeur'], expected: 9 },
    ] }],
  } } };
  const ask = (session, question, locale) => session.history.push({ ...tutor(question),
    teachingTask: bindTutorQuestion(own, session, 'measurements', question, locale) });
  const answer = (session, message, locale) => {
    const attempt = sourceSubtaskAttempt(own, session, 'measurements', message, locale);
    const receipt = answerTaskReceipt(attempt, 'measurements', message, session.history, locale);
    applyOrchestratorAdvancement({ cart: own, session, message, locale, activeStepId: 'measurements', studentMove: { class: 'productive' } });
    session.history.push({ ...user(message), answerTask: receipt });
  };
  for (const [locale, first, second] of [
    ['en', 'What is the length?', 'What is the width?'],
    ['fr', 'Quelle est la longueur?', 'Quelle est la largeur?'],
  ]) {
    const session = buildInitialSession(own);
    ask(session, first, locale);
    assert.equal(session.history.at(-1).teachingTask.scope, 'source_subtask');
    answer(session, '14', locale);
    assert.equal(session.conceptStates.measurements, 'BLOCKED');
    const brief = buildTutorBrief(own, session, {}, { activeStepId: 'measurements', locale });
    assert.match(JSON.stringify(brief.prior_evidence), /14/);
    assert.match(brief.next_operation, /width|largeur/);
    assert.doesNotMatch(brief.next_operation, /length|longueur/);
    assert.equal(brief.locale, locale);
    ask(session, second, locale);
    answer(session, '9', locale);
    assert.equal(session.conceptStates.measurements, 'LIT', locale);
    const restored = buildInitialSession(own);
    restored.history = structuredClone(session.history);
    reconcileHistoryEvidence(own, restored, locale, { activeStepId: 'measurements' });
    assert.equal(restored.conceptStates.measurements, 'LIT', 'history must retain the original quantity owner');
    restored.conceptStates.measurements = 'BLOCKED';
    restored.history[0].content = 'What is the area?';
    reconcileHistoryEvidence(own, restored, locale, { activeStepId: 'measurements' });
    assert.equal(restored.conceptStates.measurements, 'BLOCKED', 'edited task text must not retain a stale owner');
  }
  const copied = buildInitialSession(own);
  copied.history.push(tutor('The length is 14.'));
  ask(copied, 'What is the length?', 'en');
  answer(copied, '14', 'en');
  ask(copied, 'What is the width?', 'en');
  answer(copied, '9', 'en');
  assert.equal(copied.conceptStates.measurements, 'BLOCKED', 'bound copies are not learning evidence');
  const wrong = buildInitialSession(own);
  ask(wrong, 'What is the length?', 'en');
  answer(wrong, '14', 'en');
  ask(wrong, 'What is the width?', 'en');
  assert.equal(sourceSubtaskAttempt(own, wrong, 'measurements', '8', 'en').level, 'misconception');
  answer(wrong, '8', 'en');
  assert.equal(wrong.conceptStates.measurements, 'BLOCKED');
  ask(wrong, 'What is the width?', 'en');
  answer(wrong, '9; width = 8', 'en');
  assert.equal(wrong.conceptStates.measurements, 'BLOCKED', 'correct concise value cannot hide an explicit conflicting quantity');
  ask(wrong, 'What is the width?', 'en');
  answer(wrong, '9', 'en');
  assert.equal(wrong.conceptStates.measurements, 'LIT', 'independent new correction completes the remaining component');
  for (const question of ['What is the area?', 'What is the length and the width?', 'What is half the width?']) {
    const unknown = buildInitialSession(own);
    ask(unknown, question, 'en');
    assert.equal(unknown.history.at(-1).teachingTask.scope, 'unverified', question);
  }
  for (const message of ['If length is 14, then width is 9', 'Si la longueur est 14, la largeur est 9',
    'Suppose length = 14 and width = 9', 'If length = 14; width = 9', 'length = 14 if width = 9']) {
    const session = buildInitialSession(own);
    advance(own, session, message);
    assert.equal(session.conceptStates.measurements, 'BLOCKED', message);
  }
  const mixed = buildInitialSession(own);
  answer(mixed, 'length = 14; if width is 9 then the area would be 126', 'en');
  assert.equal(mixed.conceptStates.measurements, 'BLOCKED');
  answer(mixed, 'width = 9', 'en');
  assert.equal(mixed.conceptStates.measurements, 'LIT', 'an earlier independent assertion is not discarded with a later hypothetical');
  for (const message of ['I think length = 14; width = 9', 'La longueur est 14. La largeur est 9.',
    'If length is 99, the width is 6. My calculation gives length = 14; width = 9']) {
    const session = buildInitialSession(own);
    advance(own, session, message);
    assert.equal(session.conceptStates.measurements, 'LIT', 'independently adopted work survives: ' + message);
  }
});

test('a quantity label reused by another concept retains active-step ownership in tutor guards', () => {
  const quantity = (value, dependencies) => ({ depends_on: dependencies, evidence_keywords: paired([]),
    evidence_validations: [{ type: 'quantity_claims', claims: [{ aliases: ['slope', 'pente'], expected: value }] }],
  });
  const own = { concept_order: ['first_line', 'second_line'], concepts: {
    first_line: quantity(-0.5, []), second_line: quantity(2, ['first_line']),
  } };
  for (const [locale, label] of [['en', 'slope'], ['fr', 'pente']]) {
    const session = buildInitialSession(own);
    session.conceptStates.first_line = 'LIT';
    session.conceptStates.second_line = 'BLOCKED';
    const context = { cart: own, session, activeStepId: 'second_line', studentMessage: `${label} = 2`, locale };
    assert.equal(evaluateTutorReply(`${label} = 2.`, context).failures.some(f => f.code === 'wrong_numeric_affirmation'), false);
    assert.ok(evaluateTutorReply(`${label} = 3.`, context).failures.some(f => f.code === 'wrong_numeric_affirmation'));
  }
});

test('a scalar reply to a small task cannot earn whole, pending or historical evidence', () => {
  const own = {
    question_id: 'task-binding-fixture', problem_text: paired('The values are 7, 7, 7, 7, and 17.'),
    concept_order: ['total', 'later_length'],
    concepts: {
      total: { ...numeric(45, ['total']), formula_explanation: paired('7+7+7+7+17 = 45') },
      later_length: { ...numeric(21), depends_on: ['total'] },
    },
  };
  for (const answer of ['45', '21', 'I got 45.', 'I got 21.', '45?', '21?']) {
    const session = buildInitialSession(own);
    session.history.push(tutor('What is 7 + 7 + 7?'));
    assert.equal(classifyStepAttempt(own, 'total', answer, 'en', { session }).level,
      answer.includes('21') ? 'partial' : 'misconception');
    if (answer === '45') {
      const praise = evaluateTutorReply('That addition is correct. What is 7 + 7?', {
        cart: own, session, activeStepId: 'total', studentMessage: answer, locale: 'en',
      });
      assert.ok(praise.failures.some(f => f.code === 'wrong_numeric_attempt_praise'));
    }
    advance(own, session, answer);
    assert.equal(session.litCount, 0, `${answer} was credited outside the asked task`);
    assert.deepEqual(session.pendingConceptEvidence, {}, 'subtask answer became future concept evidence');
    session.history.push(user(answer), tutor('We can continue with the calculation.'));
    reconcileHistoryEvidence(own, session, 'en', { activeStepId: 'total' });
    assert.equal(session.litCount, 0, 'historical replay laundered the small-task answer');
    assert.deepEqual(session.pendingConceptEvidence, {});
  }

  for (const [question, answer] of [
    ['What is 7 + 7 + 7 + 7 + 17?', '45'],
    ['What is the total of all the listed values?', '45'],
    ['What is 7 + 7 + 7?', 'The total is 45.'],
  ]) {
    const session = buildInitialSession(own);
    session.history.push(tutor(question));
    advance(own, session, answer);
    assert.equal(session.conceptStates.total, 'LIT', 'complete independent work was suppressed');
  }
});

test('unbound smaller tutor questions do not turn a scalar into a whole-result claim', () => {
  const own = {
    question_id: 'unbound-task-fixture', concept_order: ['total'],
    problem_text: paired('The values are 7, 7, 7, 7, and 17.'),
    concepts: { total: { ...numeric(45, ['total']), formula_explanation: paired('7+7+7+7+17 = 45') } },
  };
  for (const answer of ['21', '45']) {
    const session = buildInitialSession(own);
    session.history.push(tutor('What is the total of just the first three values?'));
    const attempt = classifyStepAttempt(own, 'total', answer, 'en', { session });
    assert.equal(attempt.level, 'none', 'unverified task was graded as the whole goal');
    advance(own, session, answer);
    assert.equal(session.litCount, 0, 'coincidental value became whole-goal evidence');
  }
});

test('unverified question recovery preserves independent work and does not judge dependent answers', () => {
  const own = {
    question_id: 'unverified-recovery-fixture', concept_order: ['total', 'other'],
    problem_text: paired('The values are 7, 7, 7, 7, and 17.'),
    concepts: {
      total: { ...numeric(45, ['total', 'somme']), formula_explanation: paired('7+7+7+7+17 = 45') },
      other: { ...numeric(21, ['length', 'longueur']), depends_on: ['total'] },
    },
  };
  const session = buildInitialSession(own);
  const question = 'What is the total of just the first three values?';
  session.history.push({ ...tutor(question), teachingTask: bindTutorQuestion(own, session, 'total', question) });
  for (const message of ['21', 'I think 45.', 'It is 45.', 'Je pense que c’est 45.', '21; 45']) {
    const attempt = classifyStepAttempt(own, 'total', message, 'en', { session });
    assert.equal(attempt.kind, 'unverified_task', message);
    assert.equal(attempt.level, 'none', message);
    advance(own, session, message);
    assert.equal(session.litCount, 0);
    assert.deepEqual(session.pendingConceptEvidence, {});
  }
  const attempt = classifyStepAttempt(own, 'total', '21', 'en', { session });
  const studentMove = classifyStudentMove('21');
  const prompt = buildTutorPrompt(own, session, 'en', 'total', { latestMessage: '21', attempt, studentMove });
  assert.match(prompt, /CLARIFY YOUR OWN QUESTION/);
  assert.doesNotMatch(prompt, /INCORRECT ATTEMPT|CURRENT LEARNER SUBTASK/);
  const brief = buildTutorBrief(own, session, {}, { activeStepId: 'total', attempt, studentMove });
  assert.match(brief.next_operation, /clarify your own question/);
  assert.deepEqual(brief.strategy_slice, []);
  const context = { cart: own, session, activeStepId: 'total', studentMessage: '21', locale: 'en' };
  for (const reply of ['Your answer is wrong. What is 7+7+7?', 'That is correct. What is 7+7+7?', "That's a very good start! What is 7+7+7?"]) {
    const guard = evaluateTutorReply(reply, context);
    assert.ok(guard.failures.some(f => f.code === 'unverified_task_answer_judgment'), JSON.stringify(guard.failures));
  }
  const clarification = evaluateTutorReply('By the first three values, I meant these three entries. What is 7+7+7?', context);
  assert.equal(clarification.allow, true, JSON.stringify(clarification.failures));
  advance(own, session, '21; the total is 45.');
  assert.equal(session.conceptStates.total, 'LIT', 'a separate labelled result was suppressed');
  assert.equal(session.conceptStates.other, 'BLOCKED', 'the ambiguous 21 became another quantity');
  assert.deepEqual(session.pendingConceptEvidence, {});
});

test('unverified numeric task scope preserves authored verbal and choice evidence', () => {
  const own = {
    question_id: 'verbal-task-fixture', concept_order: ['mode', 'identifies_answer'], final_answer: paired('B'),
    concepts: {
      mode: { depends_on: [], description: paired('identify the mode'), evidence_keywords: paired(['mode is 15']) },
      identifies_answer: { depends_on: ['mode'], requires_choice_letter: true, description: paired('choose the answer'), evidence_keywords: paired(['B']) },
    },
  };
  const session = buildInitialSession(own);
  session.history.push(tutor('Which value appears most often?'));
  advance(own, session, 'The mode is 15.');
  assert.equal(session.conceptStates.mode, 'LIT');
  session.history.push(user('The mode is 15.'), tutor('Which option matches your work?'));
  advance(own, session, 'B');
  assert.equal(session.conceptStates.identifies_answer, 'LIT');
});

test('questions about the tutor task are not numeric attempts or learner evidence', () => {
  const own = {
    question_id: 'clarify-task-fixture', concept_order: ['total'],
    problem_text: paired('The values are 7, 7, 7, 7, and 17.'),
    concepts: { total: { ...numeric(45, ['total']), formula_explanation: paired('7+7+7+7+17 = 45') } },
  };
  own.concepts.total.numeric_validation.feedback_if_wrong = paired('Check the addition.');
  for (const [question, message, locale] of [
    ['What do those groups add up to?', 'Do you mean 7 plus 17, or every copy of those two values?', 'en'],
    ['Quel est le total de ces groupes?', 'Veux-tu dire 7 plus 17, ou chaque copie de ces valeurs?', 'fr'],
    ['What is 7+7+7?', 'Do I add 7 three times?', 'en'],
    ['What is the total?', 'Should I include 17?', 'en'],
  ]) {
    const session = buildInitialSession(own);
    session.history.push(tutor(question));
    const attempt = classifyStepAttempt(own, 'total', message, locale, { session });
    assert.equal(attempt.level, 'none', message);
    const studentMove = classifyStudentMove(message, locale);
    const prompt = buildTutorPrompt(own, session, locale, 'total', { latestMessage: message, attempt, studentMove });
    assert.doesNotMatch(prompt, /INCORRECT ATTEMPT|latest answer is incorrect/);
    if (bindTutorQuestion(own, session, 'total', question, locale).scope === 'unverified') {
      assert.equal(attempt.kind, 'unverified_task');
      assert.doesNotMatch(prompt, /SOURCE-BACKED OPERATIONS/);
      const reply = evaluateTutorReply('I meant every copy of those values. What is 7+7+7?', {
        cart: own, session, activeStepId: 'total', studentMessage: message, locale: 'en',
      });
      assert.equal(reply.allow, true, JSON.stringify(reply.failures));
    }
    advance(own, session, message);
    assert.equal(session.litCount, 0);
    assert.deepEqual(session.pendingConceptEvidence, {});
    session.history.push(user(message));
    reconcileHistoryEvidence(own, session, locale, { activeStepId: 'total' });
    assert.equal(session.litCount, 0);
  }
  for (const [message, level] of [
    ['Do you mean 7 plus 17? The total is 45.', 'complete'],
    ['Do you mean 7 plus 17? The total is 46.', 'misconception'],
    ['The total is 45. Do you mean 7 plus 17?', 'complete'],
  ]) {
    const session = buildInitialSession(own);
    session.history.push(tutor('What do those groups add up to?'));
    assert.equal(classifyStepAttempt(own, 'total', message, 'en', { session }).level, level, message);
    advance(own, session, message);
    assert.equal(session.litCount, level === 'complete' ? 1 : 0, message);
  }
});

test('a final question can refer to its single source-backed operation in the explanation', () => {
  const own = {
    question_id: 'explanation-task-fixture', concept_order: ['total'],
    problem_text: paired('The values are 7, 7, 7, 7, and 17.'),
    concepts: { total: { ...numeric(45, ['total']), formula_explanation: paired('7+7+7+7+17 = 45') } },
  };
  const session = buildInitialSession(own);
  const question = 'Take every copy in this group: 7 + 7 + 7. What is the sum of those values?';
  session.history.push({ ...tutor(question), teachingTask: bindTutorQuestion(own, session, 'total', question) });
  const attempt = classifyStepAttempt(own, 'total', '21', 'en', { session });
  assert.equal(attempt.level, 'partial', 'an explicit explained calculation lost its task ownership');
  assert.equal(attempt.scope, 'source_subtask');
  advance(own, session, '21');
  assert.equal(session.litCount, 0, 'a partial explained calculation became whole mastery');
  assert.deepEqual(session.pendingConceptEvidence, {});
});

test('referenced operations preserve grouping, signs, coverage and ambiguity boundaries', () => {
  const own = {
    question_id: 'referenced-group-fixture', concept_order: ['total', 'later'],
    problem_text: paired('The values are 2, 2, 3, 3, 4, and 0.'),
    concepts: {
      total: { ...numeric(14, ['total', 'somme']), formula_explanation: paired('2+2+3+3+4+0 = 14') },
      later: { ...numeric(7), depends_on: ['total'] },
    },
  };
  for (const [question, answer, scope, locale] of [
    ['Start with 2 + 2 + 3. What is the sum of those values?', '7', 'source_subtask', 'en'],
    ['Start with 2 + 2 + 3. What’s the result of that calculation?', '7', 'source_subtask', 'en'],
    ['Group these entries as 2 + 2 + 3. What is the result of this calculation?', '7', 'source_subtask', 'en'],
    ['Commençons par 2 + 2 + 3. Quelle est la somme de ces valeurs?', '7', 'source_subtask', 'fr'],
    ['Commençons par 2 + 2 + 3. Quel est le résultat de ce calcul?', '7', 'source_subtask', 'fr'],
    ['Add 2 + 2 + 3 + 3 + 4. What is the sum of those values?', '14', 'source_subtask', 'en'],
    ['Add 0 + 4 + 3 + 3 + 2 + 2. What is the sum of those values?', '14', 'active_result', 'en'],
  ]) {
    const session = buildInitialSession(own);
    const teachingTask = bindTutorQuestion(own, session, 'total', question, locale);
    assert.equal(teachingTask.scope, scope, question);
    session.history.push({ ...tutor(question), teachingTask });
    const attempt = classifyStepAttempt(own, 'total', answer, locale, { session });
    assert.equal(attempt.level, scope === 'active_result' ? 'complete' : 'partial', question);
    advance(own, session, answer);
    assert.equal(session.litCount, scope === 'active_result' ? 1 : 0, question);
    assert.deepEqual(session.pendingConceptEvidence, {}, 'partial work became later evidence');
    session.history.push(user(answer));
    reconcileHistoryEvidence(own, session, locale, { activeStepId: 'total' });
    assert.equal(session.litCount, scope === 'active_result' ? 1 : 0, 'history changed task scope');
  }
  for (const question of [
    'Try 2+2, then 3+4. What is the sum of these values?',
    'Try 2+2+3. What is the mean of those values?',
    'Try 2+2+3. What is the sum of those values after adding another 4?',
    'Try 2+2+3. What is the sum of those values? What is 3+4?',
    'Try 2+2+2. What is the sum of those values?',
    'Try 2+2+9. What is the sum of those values?',
    'Try 2*2*3. What is the sum of those values?',
    'Try 2+2+3=7. What is the sum of those values?',
    'You tried 2+2, but let us use another group. What is the result of this calculation?',
    'You tried 2+2. What is the result of this calculation?',
    'Tu as essayé 2+2, mais utilisons un autre groupe. Quel est le résultat de ce calcul?',
    'What is the sum of those values?',
  ]) {
    const session = buildInitialSession(own);
    session.history.push(tutor('What is 2+2+3?'));
    assert.equal(bindTutorQuestion(own, session, 'total', question).scope, 'unverified', question);
  }
  const signed = structuredClone(own);
  signed.problem_text = paired('The values are -2, 2, 3, and 4.');
  signed.concepts.total = { ...numeric(7, ['total']), formula_explanation: paired('-2+2+3+4 = 7') };
  assert.equal(bindTutorQuestion(signed, {}, 'total', 'Add 3+4. What is the sum of those values?').scope, 'source_subtask');
  assert.equal(bindTutorQuestion(signed, {}, 'total', 'Add -2+2+3+4. What is the sum of those values?').scope, 'active_result');
});

test('grouping may cross authored source chunks without losing or duplicating terms', () => {
  const own = {
    question_id: 'cross-chunk-fixture', concept_order: ['total'],
    problem_text: paired('The values are 2, 3, 3, 3, 4, and 4.'),
    concepts: { total: { ...numeric(19, ['total']), formula_explanation: paired('2+3+3 = 8\n3+4+4 = 11\n8+11 = 19') } },
  };
  const question = 'Group all the threes: 3+3+3. What is the sum of those values?';
  assert.equal(bindTutorQuestion(own, {}, 'total', question).scope, 'source_subtask');
  assert.equal(bindTutorQuestion(own, {}, 'total', 'What is 3+3+3+3?').scope, 'unverified');
  const source = JSON.parse(readFileSync(new URL('../data/cartridges/sec3/s3q01_statistics_distribution.json', import.meta.url), 'utf8'));
  const task = bindTutorQuestion(source, {}, 'computes_mean_sum', 'So we are adding 14+14+14+15+15+15+15. What’s the sum of those values?');
  assert.equal(task.scope, 'source_subtask');
});

test('remainder identity uses verified operands, not subtotal coincidence or copied answers', () => {
  const own = {
    question_id: 'remainder-fixture', concept_order: ['total'],
    problem_text: paired('The values are 2, 2, 3, 3, 4, and 0.'),
    concepts: { total: { ...numeric(14, ['total']), formula_explanation: paired('2+2+3+3+4+0 = 14') } },
  };
  const asked = (session, content) => session.history.push({ ...tutor(content), teachingTask: bindTutorQuestion(own, session, 'total', content) });
  const session = buildInitialSession(own);
  asked(session, 'What is 2+2?');
  session.history.push(user('5'));
  asked(session, 'What is 2+2?');
  const unchanged = JSON.stringify(session);
  assert.deepEqual(verifiedAdditiveRemainder(own, session, 'total', '4'), { used: [2, 2], remaining: [0, 3, 3, 4] });
  assert.equal(JSON.stringify(session), unchanged, 'guard projection mutated learner state');
  session.history.push(user('4'));
  assert.deepEqual(verifiedAdditiveRemainder(own, session, 'total', '4'), { used: [2, 2], remaining: [0, 3, 3, 4] }, 'stored current turn was counted twice');
  asked(session, 'What is 3+3?');
  assert.deepEqual(verifiedAdditiveRemainder(own, session, 'total', '6'), { used: [2, 2, 3, 3], remaining: [0, 4] });
  assert.deepEqual(verifiedAdditiveRemainder(own, session, 'total', '4'), { used: [2, 2], remaining: [0, 3, 3, 4] }, 'a wrong new answer changed the verified remainder');
  for (const [question, answer] of [
    ['What did you get?', '4'],
    ['What is the total?', '14'],
    ['What is 2+2?', 'Do you mean 2 plus 2?'],
    ['The result is 4. What is 2+2?', '4'],
  ]) {
    const fresh = buildInitialSession(own);
    asked(fresh, question);
    assert.equal(verifiedAdditiveRemainder(own, fresh, 'total', answer), null, question);
  }
  const overlap = buildInitialSession(own);
  asked(overlap, 'What is 2+3?');
  overlap.history.push(user('5'));
  asked(overlap, 'What is 2+3?');
  assert.equal(verifiedAdditiveRemainder(own, overlap, 'total', '5'), null, 'identical values across tasks have no occurrence identity');
  const incomplete = buildInitialSession(own);
  incomplete.history.push(user('4'));
  asked(incomplete, 'What is 3+3?');
  assert.equal(verifiedAdditiveRemainder(own, incomplete, 'total', '6'), null);
});

test('a source-verified list remains an answerable partial task', () => {
  const source = JSON.parse(readFileSync(new URL('../data/cartridges/sec3/s3q01_statistics_distribution.json', import.meta.url), 'utf8'));
  const session = buildInitialSession(source);
  const question = 'The remaining values are 10, 12, 16, 18, 18, 19, 19, 20. What is the sum of those values?';
  session.history.push({ ...tutor(question), teachingTask: bindTutorQuestion(source, session, 'computes_mean_sum', question) });
  const attempt = classifyStepAttempt(source, 'computes_mean_sum', '132', 'en', { session });
  assert.equal(attempt.level, 'partial');
  assert.equal(attempt.scope, 'source_subtask');
  const adjacent = "Now, let's add the remaining values to that sum. We have 10, 12, 16, 18, 18, 19, 19, and 20.\n\nWhat is the sum of those values?";
  assert.equal(bindTutorQuestion(source, session, 'computes_mean_sum', adjacent).scope, 'source_subtask');
});

test('counted collections retain source identity and partial-answer ownership', () => {
  const own = { question_id: 'counted-collection-fixture', concept_order: ['total', 'later'],
    problem_text: paired('The values are -2, -2, 1.5, 1.5, 1.5, and 8.'),
    concepts: {
      total: { ...numeric(8.5, ['total']), formula_explanation: paired('-2-2+1.5+1.5+1.5+8=8.5') },
      later: { ...numeric(0.5), depends_on: ['total'] },
    } };
  for (const [locale, question] of [
    ['en', 'We have two -2s and three 1.5s. If we add those together, what do we get?'],
    ['en', 'We have 2 copies of -2 and 3 copies of 1.5. What is the sum of those values?'],
    ['fr', 'Nous avons deux -2 et trois 1,5. Quelle est la somme de ces valeurs?'],
  ]) {
    const session = buildInitialSession(own);
    const task = bindTutorQuestion(own, session, 'total', question, locale);
    assert.equal(task.scope, 'source_subtask', question);
    session.history.push({ ...tutor(question), teachingTask: task });
    const attempt = classifyStepAttempt(own, 'total', '0.5', locale, { session });
    assert.equal(attempt.level, 'partial', question);
    assert.deepEqual(taskSourceCoverage(own, session, 'total', attempt, locale), { included: [-2, -2, 1.5, 1.5, 1.5], outside: [8] });
    advance(own, session, '0.5');
    assert.equal(session.litCount, 0);
    assert.deepEqual(session.pendingConceptEvidence, {});
    session.history.push(user('0.5'));
    const next = 'What is 0.5+8?';
    session.history.push({ ...tutor(next), teachingTask: bindTutorQuestion(own, session, 'total', next) });
    assert.equal(session.history.at(-1).teachingTask.scope, 'active_result');
    advance(own, session, '8.5');
    assert.equal(session.conceptStates.total, 'LIT');
    assert.notEqual(session.conceptStates.later, 'LIT');
  }
  for (const question of [
    'We have three -2s and three 1.5s. What is the sum of those values?',
    'We have two -2s and some other values. What is the sum of those values?',
    'We have two -2s. We have three 1.5s. What is the sum of those values?',
    'We have two -2s. Now calculate 1.5+1.5. What is the sum of those values?',
    'You said “We have two -2s.” What is the sum of those values?',
    'We do not have two -2s. What is the sum of those values?',
    'We have 2 -2. What is the sum of those values?',
    'We have 999999999 copies of -2. What is the sum of those values?',
  ]) assert.equal(bindTutorQuestion(own, buildInitialSession(own), 'total', question).scope, 'unverified', question);
});

test('a learner grouping explanation is not graded from its first extracted subtotal', () => {
  const source = JSON.parse(readFileSync(new URL('../data/cartridges/sec3/s3q01_statistics_distribution.json', import.meta.url)));
  const own = { question_id: 'spoken-subtotal-fixture', concept_order: ['total'],
    problem_text: paired('The values are 5, 5, 5, 5, 6, and 8.'),
    concepts: { total: { ...numeric(34, ['total']), formula_explanation: paired('5+5+5+5+6+8=34') } } };
  const cases = [
    [source, 'computes_mean_sum', 'What is 15+15+15+15+16?', 'Four 15s make 60, plus 16 makes 76.'],
    [own, 'total', 'What is 5+5+5+5+6?', 'Four 5s make 20, plus 6 makes 26.'],
  ];
  const outcomes = cases.map(([cart, active, question, message]) => {
    const session = buildInitialSession(cart);
    session.history.push({ ...tutor(question), teachingTask: bindTutorQuestion(cart, session, active, question) });
    const attempt = classifyStepAttempt(cart, active, message, 'en', { session });
    return { level: attempt.level, kind: attempt.kind, result: attempt.dependentMessage };
  });
  assert.deepEqual(outcomes, [
    { level: 'partial', kind: 'source_subtask', result: '76' },
    { level: 'partial', kind: 'source_subtask', result: '26' },
  ]);
});

test('narrated calculation ownership preserves source, provenance, ambiguity and later composition', () => {
  const own = { question_id: 'narrated-ownership-fixture', concept_order: ['total', 'later'],
    problem_text: paired('The values are 5, 5, 5, 5, 6, and 8.'),
    concepts: { total: { ...numeric(34, ['total']), formula_explanation: paired('5+5+5+5+6+8=34') },
      later: { ...numeric(26), depends_on: ['total'] } } };
  const asked = () => {
    const session = buildInitialSession(own);
    const question = 'What is 5+5+5+5+6?';
    session.history.push({ ...tutor(question), teachingTask: bindTutorQuestion(own, session, 'total', question) });
    return session;
  };
  for (const [locale, message] of [
    ['en', 'Four 5s make 20, plus 6 makes 26.'],
    ['fr', 'Quatre 5 font 20, plus 6 donne 26.'],
    ['en', '5+5+5+5 gives 20, plus 6 gives 26?'],
    ['en', '4*5=20, plus 6 makes 26.'],
  ]) {
    const session = asked();
    const attempt = classifyStepAttempt(own, 'total', message, locale, { session });
    assert.equal(attempt.level, 'partial', message);
    assert.deepEqual(taskSourceCoverage(own, session, 'total', attempt, locale), { included: [5, 5, 5, 5, 6], outside: [8] });
    assert.doesNotMatch(buildTutorPrompt(own, session, locale, 'total', { latestMessage: message, attempt }), /INCORRECT ATTEMPT/);
    advance(own, session, message);
    assert.equal(session.litCount, 0);
    assert.deepEqual(session.pendingConceptEvidence, {});
    session.history.push(user(message));
    const next = 'What is 26+8?';
    session.history.push({ ...tutor(next), teachingTask: bindTutorQuestion(own, session, 'total', next) });
    assert.equal(session.history.at(-1).teachingTask.scope, 'active_result');
    advance(own, session, '34');
    assert.equal(session.conceptStates.total, 'LIT');
    assert.notEqual(session.conceptStates.later, 'LIT');
  }
  for (const message of [
    'Four 5s make 21, plus 6 makes 27.',
    'Four 5s make 20, plus 6 makes 27.',
    'Four 5s make 20, plus 6 makes 26. The total is 35.',
  ]) assert.equal(classifyStepAttempt(own, 'total', message, 'en', { session: asked() }).level, 'misconception', message);
  for (const message of [
    'The scribble near 20 is confusing.',
    'Four 5s make 20, then something with 6 gets 26.',
    'Four 5s do not make 20, plus 6 makes 26.',
    'I copied "Four 5s make 20, plus 6 makes 26."',
    'Five 5s make 25, plus 6 makes 31.',
  ]) {
    const session = asked();
    const attempt = classifyStepAttempt(own, 'total', message, 'en', { session });
    assert.equal(attempt.level, 'none', message);
    advance(own, session, message);
    assert.equal(session.litCount, 0);
  }
  const copied = asked();
  copied.history.unshift(tutor('Four 5s make 20, plus 6 makes 26.'));
  const echo = classifyStepAttempt(own, 'total', 'Four 5s make 20, plus 6 makes 26.', 'en', { session: copied });
  assert.equal(echo.level, 'none');
  advance(own, copied, 'Four 5s make 20, plus 6 makes 26.');
  assert.equal(copied.litCount, 0);
});

test('narrated additions preserve signed source terms and decimal subtotals', () => {
  const expression = terms => terms.map((value, index) => index && value >= 0 ? `+${value}` : String(value)).join('');
  const outcomes = [];
  for (const count of [2, 3, 4]) for (const value of [-2, 1.5, 5]) for (const added of [-1, 6]) {
    const included = [...Array(count).fill(value), added];
    const terms = [...included, 8];
    const first = count * value;
    const subtotal = first + added;
    const own = { question_id: 'signed-narration-fixture', concept_order: ['total'], problem_text: paired(terms.join(', ')),
      concepts: { total: { ...numeric(subtotal + 8, ['total']), formula_explanation: paired(`${expression(terms)}=${subtotal + 8}`) } } };
    const session = buildInitialSession(own);
    const question = `What is ${expression(included)}?`;
    session.history.push({ ...tutor(question), teachingTask: bindTutorQuestion(own, session, 'total', question) });
    for (const [delta, wanted] of [[0, 'partial'], [1, 'misconception']]) {
      const message = `${count} copies of ${value} make ${first}, plus ${added} makes ${subtotal + delta}.`;
      const attempt = classifyStepAttempt(own, 'total', message, 'en', { session });
      outcomes.push([attempt.level, wanted]);
      if (delta === 0) outcomes.push([taskSourceCoverage(own, session, 'total', attempt), { included, outside: [8] }]);
    }
  }
  assert.deepEqual(outcomes.map(([actual]) => actual), outcomes.map(([, expected]) => expected));
});

test('a new calculation may use source-verified worked subtotals without treating them as learner evidence', () => {
  const own = {
    question_id: 'worked-subtotal-fixture', concept_order: ['total', 'later'],
    problem_text: paired('The values are 5, 5, 5, 8, 8, and 11.'),
    concepts: {
      total: { ...numeric(42, ['total']), formula_explanation: paired('5+5+5+8+8+11 = 42') },
      later: { ...numeric(31), depends_on: ['total'] },
    },
  };
  assert.deepEqual(authoredAdditiveTerms(own, {}, 'total'), [5, 5, 5, 8, 8, 11]);
  for (const finalQuestion of ['What is 15+16?', 'What do you get when you add 15 and 16?', 'Quel résultat obtiens-tu en additionnant 15 et 16?']) {
    const session = buildInitialSession(own);
    const question = `Group the copies: 5+5+5 = 15. Another group is 8+8 = 16. ${finalQuestion}`;
    session.history.push({ ...tutor(question), teachingTask: bindTutorQuestion(own, session, 'total', question) });
    assert.equal(classifyStepAttempt(own, 'total', '31', 'en', { session }).level, 'partial', finalQuestion);
    const attempt = classifyStepAttempt(own, 'total', '31', 'en', { session });
    assert.deepEqual(taskSourceCoverage(own, session, 'total', attempt), { included: [5, 5, 5, 8, 8], outside: [11] });
    const prompt = buildTutorPrompt(own, session, 'en', 'total', { latestMessage: '31', attempt });
    assert.match(prompt, /Included entries: 5, 5, 5, 8, 8\./);
    assert.match(prompt, /Entries outside this calculation: 11\./);
    assert.match(prompt, /not a prescribed next question/);
    assert.equal(taskSourceCoverage(own, session, 'later', attempt), null, 'another concept borrowed this source scope');
    advance(own, session, '31');
    assert.equal(session.litCount, 0, 'worked examples or a new subtotal became whole mastery');
    assert.deepEqual(session.pendingConceptEvidence, {}, 'partial subtotal became later mastery');
    assert.deepEqual(verifiedAdditiveRemainder(own, session, 'total', '31'), { used: [5, 5, 5, 8, 8], remaining: [11] });
    session.history.push(user('31'));
    const whole = 'What is 31+11?';
    session.history.push({ ...tutor(whole), teachingTask: bindTutorQuestion(own, session, 'total', whole) });
    assert.equal(session.history.at(-1).teachingTask.scope, 'active_result', 'learned subtotal lost its source terms');
    advance(own, session, '42');
    assert.equal(session.conceptStates.total, 'LIT');
    assert.equal(session.conceptStates.later, 'BLOCKED', 'earlier subtotal became evidence for another concept');
    assert.deepEqual(session.pendingConceptEvidence, {});
  }
  for (const question of [
    'What is 15+16?',
    'The subtotals are 15 and 16. What is 15+16?',
    'Group the copies: 5+5+5 = 14. Another group is 8+8 = 16. What is 14+16?',
    'Group the copies: 5+5+5 = 15. Another group is 8+8 = 16. What is 15+15?',
    'Group the copies: 5+5+5 = 15. What do you get when you add 15 and 16, then find the mean?',
  ]) assert.equal(bindTutorQuestion(own, buildInitialSession(own), 'total', question).scope, 'unverified', question);
  const copied = buildInitialSession(own);
  const supplied = 'The total is 42. What is 5+5+5+8+8+11?';
  copied.history.push({ ...tutor(supplied), teachingTask: bindTutorQuestion(own, copied, 'total', supplied) });
  advance(own, copied, '42');
  assert.equal(copied.litCount, 0, 'a supplied whole answer became mastery');
  const ambiguous = structuredClone(own);
  ambiguous.problem_text = paired('The values are 5, 5, 5, 7, 8, 15, and 11.');
  ambiguous.concepts.total = { ...numeric(56, ['total']), formula_explanation: paired('5+5+5+7+8+15+11 = 56') };
  const unclear = 'We have 5+5+5 = 15. Also 7+8 = 15. What is 15+11?';
  assert.equal(bindTutorQuestion(ambiguous, {}, 'total', unclear).scope, 'unverified', 'ambiguous derived meanings fell back to a coincident source value');
  const repeated = structuredClone(own);
  repeated.problem_text = paired('The values are 5, 5, 5, 5, 5, 5, and 11.');
  repeated.concepts.total = { ...numeric(41, ['total']), formula_explanation: paired('5+5+5+5+5+5+11 = 41') };
  // Equal source entries are interchangeable in an explicitly requested
  // calculation. Reusing a checked arithmetic fact is not reusing learning
  // credit or inferring consumption from two separate historical answers.
  const regroup = 'One group gives 5+5+5 = 15. What is 15+15+11?';
  assert.equal(bindTutorQuestion(repeated, {}, 'total', regroup).scope, 'active_result', 'valid reuse of identical-group arithmetic was blocked');
  const tooMany = 'One group gives 5+5+5 = 15. What is 15+15+15+11?';
  assert.equal(bindTutorQuestion(repeated, {}, 'total', tooMany).scope, 'unverified', 'composition exceeded source multiplicity');
});

test('source-defined collections retain task identity across natural question forms', () => {
  const own = {
    question_id: 'collection-task-fixture', concept_order: ['total'],
    problem_text: paired('The values are 5, 5, 5, 8, 8, and 11.'),
    concepts: { total: { ...numeric(42, ['total', 'sum']), formula_explanation: paired('5+5+5+8+8+11 = 42') } },
  };
  for (const [question, answer, level] of [
    ['What is the sum of the **5**s?', '15', 'partial'],
    ['What is the sum of the numbers that appear only once?', '11', 'partial'],
    ['We need to find the sum of all the values. Can you help me with that calculation?', '42', 'complete'],
  ]) {
    const session = buildInitialSession(own);
    session.history.push({ ...tutor(question), teachingTask: bindTutorQuestion(own, session, 'total', question) });
    assert.equal(classifyStepAttempt(own, 'total', answer, 'en', { session }).level, level, question);
  }
  for (const question of [
    'Can you help me with that calculation?',
    'What is the sum of the 9s?',
    'What is the sum of the 5s and then the mean?',
    'We need to find the sum and then the mean. Can you help me with that calculation?',
  ]) assert.equal(bindTutorQuestion(own, {}, 'total', question).scope, 'unverified', question);
});

test('source-selected collections preserve signs, singleton scope and bilingual task ownership', () => {
  const own = { concept_order: ['total'], problem_text: paired('The values are -2, -2, 1.5, 1.5, and 6.'),
    concepts: { total: { ...numeric(5, ['sum', 'somme']), formula_explanation: paired('-2-2+1.5+1.5+6=5') } } };
  for (const [locale, question, answer, included] of [
    ['en', 'What is the sum of the -2s?', '-4', [-2, -2]],
    ['fr', 'Quelle est la somme des -2?', '-4', [-2, -2]],
    ['fr', 'Quelle est la somme des 1,5?', '3', [1.5, 1.5]],
    ['en', 'What is the sum of the numbers that appear only once?', '6', [6]],
    ['fr', 'Quelle est la somme des nombres qui apparaissent une seule fois?', '6', [6]],
  ]) {
    const session = buildInitialSession(own);
    session.history.push({ ...tutor(question), teachingTask: bindTutorQuestion(own, session, 'total', question, locale) });
    const attempt = classifyStepAttempt(own, 'total', answer, locale, { session });
    assert.equal(attempt.level, 'partial', question);
    assert.deepEqual(taskSourceCoverage(own, session, 'total', attempt, locale)?.included, included, question);
    assert.deepEqual(verifiedAdditiveRemainder(own, session, 'total', answer, locale)?.used, included, question);
    advance(own, session, answer);
    assert.equal(session.litCount, 0, 'selected quantities cannot earn the whole sum');
  }
  for (const [locale, text] of [
    ['en', 'Now, to calculate the mean, we need to find the sum of all the values. Can you help me with that calculation?'],
    ['fr', 'Pour calculer la moyenne, nous devons trouver la somme de toutes les valeurs. Peux-tu m’aider avec ce calcul?'],
  ]) {
    const session = buildInitialSession(own);
    session.history.push({ ...tutor(text), teachingTask: bindTutorQuestion(own, session, 'total', text, locale) });
    assert.equal(classifyStepAttempt(own, 'total', '5', locale, { session }).level, 'complete', text);
    assert.equal(classifyStepAttempt(own, 'total', '10', locale, { session }).level, 'misconception', text);
  }
  for (const question of [
    'We do not need to find the sum of all the values. Can you help me with that calculation?',
    'The learner wrote, “We need to find the sum of all the values.” Can you help me with that calculation?',
    'We need to find the sum of all the values and then the mean. Can you help me with that calculation?',
    'We need to find the sum of all the values. First calculate the median. Can you help me with that calculation?',
  ]) assert.equal(bindTutorQuestion(own, {}, 'total', question).scope, 'unverified', question);
});

test('independently stated source arithmetic is partial work, not a wrong whole result', () => {
  const own = { concept_order: ['total'], problem_text: paired('The values are 5, 5, 5, 8, 8, and 11.'),
    concepts: { total: { ...numeric(42, ['total', 'sum']), formula_explanation: paired('5+5+5+8+8+11=42') } } };
  const observed = JSON.parse(readFileSync(new URL('../data/cartridges/sec3/s3q01_statistics_distribution.json', import.meta.url)));
  const outcomes = [];
  for (const [cart, conceptId, question, correct, wrong] of [
    [own, 'total', 'How many times does 5 appear in the data set?', '3 times. That gives 5+5+5=15.', '5+5+5=18.'],
    [observed, 'computes_mean_sum', 'How many times does 14 appear in the data set?', '3 times. That gives 14 + 14 + 14 = 42.', '14+14+14=45.'],
  ]) {
    const session = buildInitialSession(cart);
    session.history.push({ ...tutor(question), teachingTask: bindTutorQuestion(cart, session, conceptId, question) });
    assert.notEqual(classifyStepAttempt(cart, conceptId, wrong, 'en', { session }).level, 'partial', 'wrong arithmetic cannot borrow source ownership');
    assert.notEqual(classifyStepAttempt(cart, conceptId, `${correct} The total is 999.`, 'en', { session }).level, 'partial', 'valid partial work cannot hide a wrong whole claim');
    outcomes.push(classifyStepAttempt(cart, conceptId, correct, 'en', { session }).level);
  }
  assert.deepEqual(outcomes, ['partial', 'partial']);
});

test('volunteered source arithmetic keeps partial provenance across tentative, copied, negated and conflicting claims', () => {
  const own = {
    question_id: 'volunteered-source-arithmetic-fixture', concept_order: ['total', 'later'],
    problem_text: paired('The values are 7, 7, 7, 9, 9, and 13.'),
    concepts: {
      total: { ...numeric(52, ['total', 'sum']), formula_explanation: paired('7+7+7+9+9+13=52') },
      later: { ...numeric(21, ['later value']), depends_on: ['total'] },
    },
  };
  const asked = () => {
    const session = buildInitialSession(own);
    const question = 'How many times does 7 appear?';
    session.history.push({ ...tutor(question), teachingTask: bindTutorQuestion(own, session, 'total', question) });
    return session;
  };

  for (const message of ['7+7+7=20.', 'It is not true that 7+7+7=21.']) {
    const attempt = classifyStepAttempt(own, 'total', message, 'en', { session: asked() });
    assert.ok(!['partial', 'complete'].includes(attempt.level), `${message}: ${JSON.stringify(attempt)}`);
  }

  const copied = buildInitialSession(own);
  copied.history.push(tutor('For reference, 7+7+7=21. How many times does 7 appear?'));
  assert.equal(isTutorSuppliedEcho(own.concepts.total, '7+7+7=21.', copied.history), true);
  const copiedAttempt = classifyStepAttempt(own, 'total', '7+7+7=21.', 'en', { session: copied });
  assert.ok(!['partial', 'complete'].includes(copiedAttempt.level), JSON.stringify(copiedAttempt));

  for (const message of ['7+7+7=21.', "I think 7+7+7=21, but I'm not sure."]) {
    const session = asked();
    const attempt = classifyStepAttempt(own, 'total', message, 'en', { session });
    assert.equal(attempt.level, 'partial', `${message}: ${JSON.stringify(attempt)}`);
    const graphBefore = structuredClone(session.conceptStates);
    advance(own, session, message);
    assert.deepEqual(session.conceptStates, graphBefore, 'volunteered partial arithmetic changed whole or cross-concept mastery');
    assert.deepEqual(session.pendingConceptEvidence, {}, 'partial arithmetic became pending cross-concept credit');
  }

  const conflict = asked();
  const mixed = '7+7+7=21. The total is 999.';
  const conflictedAttempt = classifyStepAttempt(own, 'total', mixed, 'en', { session: conflict });
  assert.notEqual(conflictedAttempt.level, 'partial', JSON.stringify(conflictedAttempt));
  advance(own, conflict, mixed);
  assert.equal(conflict.litCount, 0);
  assert.deepEqual(conflict.pendingConceptEvidence, {});
});

test('volunteered source work remains available for the next calculation without becoming mastery', () => {
  const own = { concept_order: ['total'], problem_text: paired('The values are 5, 5, 5, 8, 8, and 11.'),
    concepts: { total: { ...numeric(42, ['total', 'sum']), formula_explanation: paired('5+5+5+8+8+11=42') } } };
  const session = buildInitialSession(own);
  const question = 'How many times does 5 appear?';
  session.history.push({ ...tutor(question), teachingTask: bindTutorQuestion(own, session, 'total', question) });
  const message = '3 times. That gives 5+5+5=15.';
  const attempt = classifyStepAttempt(own, 'total', message, 'en', { session });
  assert.deepEqual(taskSourceCoverage(own, session, 'total', attempt), { included: [5, 5, 5], outside: [8, 8, 11] });
  assert.deepEqual(verifiedAdditiveRemainder(own, session, 'total', message), { used: [5, 5, 5], remaining: [8, 8, 11] });
  session.history.push({ role: 'user', content: message });
  const next = 'What is 15+8+8+11?';
  assert.equal(bindTutorQuestion(own, session, 'total', next).scope, 'active_result');
  assert.equal(bindTutorQuestion(own, session, 'total', 'What is 15+15+8+8+11?').scope, 'unverified');
  assert.equal(session.litCount, 0);
  const prompt = buildTutorPrompt(own, session, 'en', 'total', { latestMessage: message, attempt, studentMove: classifyStudentMove(message, 'en') });
  assert.ok(!prompt.includes('INCORRECT ATTEMPT:'), 'correct work was described as wrong');
  assert.ok(prompt.includes('Included entries: 5, 5, 5'), 'the tutor lost source coverage of volunteered work');
  const listed = 'The first group gives 5+5+5=15. The remaining values are 8, 8, and 11. What is the sum of those values?';
  assert.equal(bindTutorQuestion(own, session, 'total', listed).scope, 'source_subtask');
  const interrupted = listed.replace('What is the sum', 'Now use 5+5. What is the sum');
  assert.equal(bindTutorQuestion(own, session, 'total', interrupted).scope, 'unverified', 'a later competing calculation stole list identity');
});

test('mixed correct source subtotals retain composition authority without cross-concept credit', () => {
  const own = {
    question_id: 'mixed-source-subtotals-fixture', concept_order: ['total', 'later'],
    problem_text: paired('The values are 7, 7, 7, 9, 9, and 13.'),
    concepts: {
      total: { ...numeric(52, ['total', 'sum']), formula_explanation: paired('7+7+7+9+9+13=52') },
      later: { ...numeric(21, ['later value']), depends_on: ['total'] },
    },
  };
  const makeSession = (prefix = '') => {
    const session = buildInitialSession(own);
    const question = `${prefix}${prefix ? ' ' : ''}What is 9+9?`;
    session.history.push({ ...tutor(question), teachingTask: bindTutorQuestion(own, session, 'total', question) });
    return session;
  };
  const next = 'What is 18+21?';

  for (const [prefix, message] of [
    ['Do not use 7+7+7=21.', '18. Also, 7+7+7=21.'],
    ['', '18. It is not true that 7+7+7=21.'],
  ]) {
    const session = makeSession(prefix);
    session.history.push(user(message));
    assert.equal(bindTutorQuestion(own, session, 'total', next).scope, 'unverified', message);
  }

  const session = makeSession();
  const message = '18. Also, 7+7+7=21.';
  const attempt = classifyStepAttempt(own, 'total', message, 'en', { session });
  assert.equal(attempt.level, 'partial');
  assert.notEqual(classifyStepAttempt(own, 'later', message, 'en', { session }).level, 'complete', 'source subtotal became the later quantity');
  const graphBefore = structuredClone(session.conceptStates);
  advance(own, session, message);
  assert.deepEqual(session.conceptStates, graphBefore, 'mixed partial work changed current or downstream mastery');
  assert.deepEqual(session.pendingConceptEvidence, {}, 'mixed partial work became pending downstream credit');
  session.history.push(user(message));
  reconcileHistoryEvidence(own, session, 'en', { activeStepId: 'total' });
  assert.deepEqual(session.conceptStates, graphBefore, 'historical reconciliation promoted a source subtotal');
  assert.deepEqual(session.pendingConceptEvidence, {});

  const composition = bindTutorQuestion(own, session, 'total', next);
  assert.equal(composition.scope, 'source_subtask', JSON.stringify(composition));
  assert.equal(composition.sourceOperation.replace(/\s/g, ''), '9+9+7+7+7');
});

test('task-scoped evidence rejects a contradictory quantity without suppressing another quantity', () => {
  const own = {
    question_id: 'task-contradiction-fixture', concept_order: ['total', 'length'],
    concepts: {
      total: numeric(45, ['total']),
      length: { ...numeric(21, ['length']), depends_on: ['total'] },
    },
  };
  for (const message of ['45; the total is 21.', '45; the total is 45; the total is 21.']) {
    const session = buildInitialSession(own);
    session.history.push(tutor('What is the total?'));
    assert.equal(classifyStepAttempt(own, 'total', message, 'en', { session }).kind, 'source_subtask_conflict');
    advance(own, session, message);
    assert.equal(session.litCount, 0, message);
    assert.deepEqual(session.pendingConceptEvidence, {});
  }
  for (const message of ['45; answer is 45.0', '45; answer is 45,0', '45; the length is 21.']) {
    const session = buildInitialSession(own);
    session.history.push(tutor('What is the value of the total?'));
    advance(own, session, message);
    assert.equal(session.conceptStates.total, 'LIT', message);
    assert.equal(session.conceptStates.length, message.includes('length') ? 'LIT' : 'BLOCKED');
  }
});

test('overlapping tolerances do not turn distinct authored quantities into one scalar task', () => {
  const own = {
    question_id: 'overlapping-task-fixture', concept_order: ['measurement'],
    concepts: { measurement: {
      ...numeric(10, ['measurement']),
      numeric_validation: { expected: 10, tolerance: 5, required_keywords: paired(['measurement']) },
      evidence_validations: [{ type: 'quantity_claims', claims: [{ aliases: ['height'], expected: 14, tolerance: 5 }] }],
    } },
  };
  const session = buildInitialSession(own);
  session.history.push(tutor('What is the height?'));
  assert.equal(bindTutorQuestion(own, session, 'measurement', session.history[0].content).scope, 'unverified');
  advance(own, session, '5');
  assert.equal(session.litCount, 0);
});

test('ordinary whole-collection quantity wording does not accept subset qualifiers', () => {
  const own = { concepts: { total: numeric(45, ['total', 'sum']) } };
  for (const question of ['What is the sum of the data values?', 'What is the sum of all given numbers?', 'What is the total of these values?', 'What is the sum of all the values in the data set?', 'Can you help me with that by adding up all the numbers?', 'Can you add all the values?', 'What total do you get when you add all the values?']) {
    assert.equal(bindTutorQuestion(own, {}, 'total', question).scope, 'active_result', question);
  }
  for (const question of ['What is the sum of the first three values?', 'What is the sum of the data values that appear three times?', 'What is the total of these values in the first group?', 'What is the sum of all the values in the data set that repeat?', 'Can you help me by adding up all the numbers that repeat?', 'Can you add all the values and find the mean?', 'Can you add the first three values?']) {
    assert.equal(bindTutorQuestion(own, {}, 'total', question).scope, 'unverified', question);
  }
  own.concepts.total.numeric_validation.required_keywords = paired(['total', 'sum', 'somme']);
  assert.equal(bindTutorQuestion(own, {}, 'total', 'Quelle est la somme de toutes les valeurs de la série de données?', 'fr').scope, 'active_result');
  assert.equal(bindTutorQuestion(own, {}, 'total', 'Peux-tu additionner toutes les valeurs?', 'fr').scope, 'active_result');
  assert.equal(bindTutorQuestion(own, {}, 'total', 'Quelle est la somme de toutes les valeurs de la série de données qui se répètent?', 'fr').scope, 'unverified');
  const requested = { question_id: 'whole-request-fixture', concept_order: ['total'], ...own };
  const session = buildInitialSession(requested);
  const question = 'Can you help me with that by adding up all the numbers?';
  session.history.push({ ...tutor(question), teachingTask: bindTutorQuestion(requested, session, 'total', question) });
  const attempt = classifyStepAttempt(requested, 'total', 'I added them and got 46. Is that right?', 'en', { session });
  assert.equal(attempt.level, 'misconception', 'known wrong total lost its incorrect-answer context');
  assert.match(buildTutorPrompt(requested, session, 'en', 'total', { latestMessage: 'I added them and got 46. Is that right?', attempt }), /INCORRECT ATTEMPT/);
});

test('arithmetic task representations retain one source-verified operation', () => {
  const own = { question_id: 'arithmetic-task-contract', concept_order: ['total'],
    problem_text: paired('The numbers are 7, 7, 7, 9, 9, and 5.'),
    concepts: { total: { ...numeric(44), formula_explanation: paired('7+7+7+9+9+5 = 44') } } };
  for (const locale of ['en', 'fr']) {
    const session = buildInitialSession(own);
    for (const question of ['7 + 7 + 7 =?', '7 + 7 + 7 =？',
      locale === 'en' ? "Let's add the three 7s: 7 + 7 + 7 =?" : 'Additionnons les trois 7 : 7 + 7 + 7 =?',
      locale === 'en' ? 'What is the sum of 7 and 9?' : 'Quelle est la somme de 7 et 9?',
      locale === 'en' ? "What's the product of 3 and 7?" : 'Quel est le produit de 3 et 7?']) {
      const binding = bindTutorQuestion(own, session, 'total', question, locale);
      assert.equal(binding.scope, 'source_subtask', question);
      assert.ok(binding.operation && binding.sourceOperation, question);
    }
    for (const question of ['7 + 7 = 21 =?', '7 + 70 =?', '7 + 7 >=?',
      'What is the sum of 7 and 9 and then the mean?', 'What is 7+7? What is 9+9?']) {
      assert.equal(bindTutorQuestion(own, session, 'total', question, locale).scope, 'unverified', question);
    }
  }
});

test('committed partial-work receipts retain source identity for later composition', () => {
  const own = { question_id: 'partial-receipt-contract', concept_order: ['total'],
    problem_text: paired('The numbers are 7, 7, 7, 9, 9, and 5.'),
    concepts: { total: { ...numeric(44), formula_explanation: paired('7+7+7+9+9+5 = 44') } } };
  const session = buildInitialSession(own);
  const before = JSON.stringify(session.conceptStates);
  for (const [question, answer] of [['7+7+7=?', '21'], ['9+9=?', '18']]) {
    const teachingTask = bindTutorQuestion(own, session, 'total', question);
    session.history.push({ role: 'assistant', content: question, teachingTask });
    const attempt = sourceSubtaskAttempt(own, session, 'total', answer);
    assert.equal(attempt.level, 'partial');
    const answerTask = answerTaskReceipt(attempt, 'total', answer, session.history);
    assert.equal(answerTask.sourceWitness.version, 1);
    session.history.push({ role: 'user', content: answer, answerTask });
  }
  const combined = bindTutorQuestion(own, session, 'total', 'What is the sum of 21 and 18?');
  assert.equal(combined.scope, 'source_subtask');
  assert.equal(combined.sourceOperation, '7+7+7+9+9');
  assert.equal(JSON.stringify(session.conceptStates), before, 'a teaching receipt is not mastery');
  const otherWitness = structuredClone(session);
  otherWitness.history[1].answerTask.sourceWitness.operation = '7+9+5';
  otherWitness.history[1].answerTask.sourceWitness.sourceOperation = '7+9+5';
  assert.equal(verifiedAdditiveRemainder(own, otherWitness, 'total'), null,
    'a source-valid equal-valued witness was substituted for the asked task');
  const otherTask = structuredClone(session);
  otherTask.history[0].teachingTask.operation = '7+9+5';
  assert.equal(verifiedAdditiveRemainder(own, otherTask, 'total'), null,
    'a changed frozen binding retained a receipt with unchanged visible hashes');
  // A stored witness must pass its own arithmetic/source checks before reuse.
  const corrupt = structuredClone(session);
  corrupt.history[1].answerTask.sourceWitness.sourceOperation = '7+7';
  corrupt.history[1].content = 'uninterpretable';
  assert.equal(bindTutorQuestion(own, corrupt, 'total', 'What is the sum of 21 and 18?').scope, 'unverified');
  assert.equal(answerTaskReceipt({ ...sourceSubtaskAttempt(own, { ...session, history: session.history.slice(0, 1) }, 'total', '22'), level: 'misconception' }, 'total').sourceWitness, undefined);
});

test('mixed partial work and nested subtotal receipts preserve a complete source remainder', () => {
  const own = { question_id: 'composed-lesson-contract', concept_order: ['total'],
    problem_text: paired('The numbers are 7, 7, 7, 9, 9, 5, 6, 17, and 19.'),
    concepts: { total: { ...numeric(86, ['total']), formula_explanation: paired('7+7+7+9+9+5+6+17+19 = 86') } } };
  for (const locale of ['en', 'fr']) {
    const session = buildInitialSession(own);
    const statements = locale === 'en' ? [
      ['Add the three 7s: 7+7+7=?', '7+7+7 = 21.'],
      ['Add the two 9s: 9+9=?', 'That is 18. The two 9s add to 18.'],
      ['What is the sum of 21 and 18?', '21+18 = 39.'],
      ['What is 5+6?', '5+6 = 11. So far I have 39 from the 7s and 9s, plus 11.'],
      ["What's the sum of 39 and 11?", '39+11 = 50.'],
    ] : [
      ['Additionnons les trois 7 : 7+7+7=?', '7+7+7 = 21.'],
      ['Additionnons les deux 9 : 9+9=?', 'C’est 18. Les deux 9 font 18.'],
      ['Quelle est la somme de 21 et 18?', '21+18 = 39.'],
      ['Quel est le résultat de 5+6?', '5+6 = 11. J’ai aussi le sous-total précédent.'],
      ['Quelle est la somme de 39 et 11?', '39+11 = 50.'],
    ];
    for (const [question, answer] of statements) {
      const task = bindTutorQuestion(own, session, 'total', question, locale);
      assert.equal(task.scope, 'source_subtask', question);
      session.history.push({ role: 'assistant', content: question, teachingTask: task });
      const attempt = sourceSubtaskAttempt(own, session, 'total', answer, locale);
      assert.equal(attempt?.level, 'partial', `${locale}: ${answer}`);
      const receipt = answerTaskReceipt(attempt, 'total', answer, session.history, locale);
      session.history.push({ role: 'user', content: answer, answerTask: receipt });
    }
    assert.deepEqual(verifiedAdditiveRemainder(own, session, 'total', '', locale)?.remaining, [17, 19]);
    const visible = locale === 'en'
      ? 'The remaining values are 17 and 19. What is 17+19?'
      : 'Les valeurs restantes sont 17 et 19. Quel est le résultat de 17+19?';
    const verdict = evaluateTutorReply(visible, { cart: own, session, activeStepId: 'total', locale });
    assert.equal(verdict.allow, true, JSON.stringify(verdict.failures));
    assert.equal(session.conceptStates.total, 'BLOCKED');
    const changed = structuredClone(session);
    changed.history[1].content = '22';
    assert.equal(verifiedAdditiveRemainder(own, changed, 'total', '', locale), null, 'edited answer reused a stale receipt');
    const reasked = structuredClone(session);
    reasked.history[0].content = 'What is 7+9?';
    assert.equal(verifiedAdditiveRemainder(own, reasked, 'total', '', locale), null, 'changed question reused a stale receipt');
  }
  const session = buildInitialSession(own);
  const question = '9+9=?';
  session.history.push({ role: 'assistant', content: question, teachingTask: bindTutorQuestion(own, session, 'total', question) });
  assert.equal(sourceSubtaskAttempt(own, session, 'total', 'That is 17. The two 9s add to 17.').level, 'misconception');
  for (const answer of ['That is 18. The two 9s add to 19.', 'That is 18. The three 9s add to 18.', 'Not 18.', 'You said the two 9s add to 18.']) {
    assert.notEqual(sourceSubtaskAttempt(own, session, 'total', answer)?.level, 'partial', answer);
  }
  const supplied = buildInitialSession(own);
  const copiedQuestion = 'The subtotal is 21. What is 7+7+7?';
  supplied.history.push({ role: 'assistant', content: copiedQuestion, teachingTask: bindTutorQuestion(own, supplied, 'total', copiedQuestion) });
  const copiedAttempt = sourceSubtaskAttempt(own, supplied, 'total', '21');
  supplied.history.push({ role: 'user', content: '21', answerTask: answerTaskReceipt(copiedAttempt, 'total', '21', supplied.history) });
  assert.equal(verifiedAdditiveRemainder(own, supplied, 'total'), null, 'copy became a verified learner receipt');
});

test('private recorded task scope survives a changed target and history trimming', async () => {
  const own = {
    question_id: 'recorded-task-fixture', concept_order: ['total', 'later_length'],
    problem_text: paired('The values are 7, 7, 7, 7, and 17.'),
    concepts: {
      total: { ...numeric(45), formula_explanation: paired('7+7+7+7+17 = 45') },
      later_length: { ...numeric(21), depends_on: ['total'] },
    },
  };
  const session = buildInitialSession(own);
  session.history = Array.from({ length: 29 }, () => tutor('We are working together.'));
  session.history.push(tutor('What is 7+7+7?'));
  const answerTask = { conceptId: 'total', level: 'partial', scope: 'source_subtask' };
  const payload = await emitTurnBundle({
    cart: own, session, locale: 'en', message: '21', visibleReply: 'What is 7+7+7+7+17?',
    answerTask, targetIdAtTurnStart: 'total',
    recordSessionTurn() {}, persistSessionInsightSnapshot: async () => {},
    getNextBlockedConcept: () => ['total'], buildTutorMeta: () => ({}),
    buildSessionAnalytics: () => ({}), ensureOrchestratorFlags: () => ({}),
    sendResponse: (_req, _res, value) => value,
  });
  assert.equal(session.history.length, 30);
  assert.deepEqual(session.history.at(-2).answerTask, answerTask);
  assert.equal(session.history.at(-1).teachingTask.conceptId, 'total');
  assert.equal(session.history.at(-1).teachingTask.scope, 'active_result');
  assert.ok(!JSON.stringify(payload).includes('answerTask'), 'private task scope leaked in response');
  assert.ok(!JSON.stringify(payload).includes('teachingTask'), 'private teaching task leaked in response');
  session.conceptStates.total = 'LIT';
  session.conceptStates.later_length = 'BLOCKED';
  session.litCount = 1;
  reconcileHistoryEvidence(own, session, 'en', { activeStepId: 'later_length' });
  assert.equal(session.conceptStates.later_length, 'BLOCKED', 'old small answer was rebound to a later target');
  assert.deepEqual(session.pendingConceptEvidence, {});
});

test('legacy scalar history cannot be rebound to a later concept with the same calculation', () => {
  const own = {
    question_id: 'legacy-task-fixture', concept_order: ['first', 'second'],
    problem_text: paired('The numbers are 8 and 9.'),
    concepts: {
      first: { ...numeric(17), formula_explanation: paired('8+9 = 17') },
      second: { ...numeric(17), depends_on: ['first'], formula_explanation: paired('8+9 = 17') },
    },
  };
  const session = buildInitialSession(own);
  session.conceptStates.first = 'LIT';
  session.conceptStates.second = 'BLOCKED';
  session.litCount = 1;
  session.history.push(tutor('What is 8+9?'), user('17'));
  reconcileHistoryEvidence(own, session, 'en', { activeStepId: 'second' });
  assert.equal(session.litCount, 1);
  assert.equal(session.conceptStates.second, 'BLOCKED');
});

test('copied downstream calculation cannot light its implication parent or pending child', () => {
  const session = buildInitialSession(cart);
  session.history.push(tutor('The calculation is 3 × 4 = 12.'));
  assert.equal(isTutorSuppliedEcho(result, '3 * 4 = 12', session.history), true);
  advance(cart, session, '3 * 4 = 12');
  assert.equal(session.litCount, 0);
  assert.deepEqual(session.pendingConceptEvidence, {});
  session.history.push(user('3 * 4 = 12'), tutor('Explain your operation.'));
  advance(cart, session, 'choose multiplication');
  assert.equal(session.conceptStates.setup, 'LIT');
  assert.equal(session.conceptStates.result, 'BLOCKED', 'copied history or pending evidence was laundered');
});

test('independent downstream structural work still proves its prerequisite', () => {
  const session = buildInitialSession(cart);
  advance(cart, session, '3 * 4 = 12');
  assert.equal(session.conceptStates.setup, 'LIT');
  assert.equal(session.conceptStates.result, 'LIT');
});

test('independently earned deferred work still lights when its prerequisite unlocks', () => {
  const deferredCart = { ...cart, evidence_implications: [] };
  const session = buildInitialSession(deferredCart);
  advance(deferredCart, session, '3 * 4 = 12');
  assert.ok(session.pendingConceptEvidence.result);
  assert.equal(session.conceptStates.result, 'UNLIT');
  session.history.push(user('3 * 4 = 12'), tutor('Yes, 3 * 4 = 12.'));
  advance(deferredCart, session, 'choose multiplication');
  assert.equal(session.conceptStates.result, 'LIT');
});

test('shipped sine-law implications reject copied setups but accept a new transformation', () => {
  const trig = JSON.parse(readFileSync(new URL('../data/cartridges/sec4/s4q06_sine_law.json', import.meta.url)));
  const session = buildInitialSession(trig);
  session.conceptStates.understands_goal = 'LIT';
  session.conceptStates.recalls_sine_law = 'BLOCKED';
  session.litCount = 1;
  session.history = [tutor('Use 120/sin(A) = 128/sin(126°).')];
  advance(trig, session, '120/sin(A) = 128/sin(126)');
  assert.equal(session.conceptStates.recalls_sine_law, 'BLOCKED');
  assert.equal(session.conceptStates.substitutes_values, 'UNLIT');
  advance(trig, session, 'sin(A) = 120 * sin(126) / 128');
  assert.equal(session.conceptStates.recalls_sine_law, 'LIT');
  assert.equal(session.conceptStates.substitutes_values, 'LIT');
});

test('shipped scalar keyword answers cannot bypass provenance via an implication', () => {
  const trig = JSON.parse(readFileSync(new URL('../data/cartridges/sec4/s4q17_trapezoid_area.json', import.meta.url)));
  const session = buildInitialSession(trig);
  session.conceptStates.computes_sin_d = 'BLOCKED';
  session.history = [tutor('D ≈ 28.54°.')];
  advance(trig, session, '28.54');
  assert.equal(session.conceptStates.computes_sin_d, 'BLOCKED');
  assert.equal(session.conceptStates.finds_angle_d, 'UNLIT');
  assert.ok(!session.pendingConceptEvidence.finds_angle_d);
});

test('new partial setup cannot launder a copied numeric result into full evidence', () => {
  const partialCart = structuredClone(cart);
  partialCart.concepts.result.proportion_validation = { type: 'product_formula', factors: ['3', '4'], result: 'length' };
  assert.equal(hasProportionSetupEvidence(partialCart.concepts.result, 'length = 3 * 4'), true);
  assert.equal(conceptHasEvidence(partialCart.concepts.result, 'length = 3 * 4'), false);
  const session = buildInitialSession(partialCart);
  session.history = [tutor('The length is 12.')];
  advance(partialCart, session, 'length = 12; length = 3 * 4');
  assert.equal(session.conceptStates.result, 'UNLIT');
  assert.ok(!session.pendingConceptEvidence.result);
});

test('a tutor confirmation after independent work cannot retroactively invalidate history', () => {
  const session = buildInitialSession(cart);
  session.history.push(user('3 * 4 = 12'), tutor('Yes, 3 * 4 = 12.'));
  advance(cart, session, 'choose multiplication');
  assert.equal(session.conceptStates.result, 'LIT');
});

test('labels, units, decimal notation and short acknowledgement do not disguise supplied numeric answers', () => {
  const node = numeric(12.5, ['length', 'longueur']);
  const history = [tutor('The length is 12.5 cm. La longueur est 12,5 cm.')];
  for (const text of ['12.5', 'length = 12.5 cm', 'OK, length = 12.5 cm.', 'longueur = 12,5 cm', 'The length is 12.50 cm']) {
    assert.equal(isTutorSuppliedEcho(node, text, history), true, text);
  }
  assert.equal(isTutorSuppliedEcho(node, '10 + 2.5 = 12.5', history), false, 'new calculation was discarded');
  assert.equal(isTutorSuppliedEcho(node, '12.5', []), false, 'independent concise answer was discarded');
});

test('tutor questions and givens alone do not turn concise independent answers into copies', () => {
  const node = numeric(12, ['length']);
  for (const prompt of ['Is the length = 12?', 'What is 3 × 4?', 'Use 12 and 4 as the given measurements.']) {
    assert.equal(statesExpectedNumericResult(prompt, node), false, prompt);
    assert.equal(isTutorSuppliedEcho(node, '12', [tutor(prompt)]), false, prompt);
  }
  assert.equal(statesExpectedNumericResult('The length is 12. What is next?', node), true);
  assert.equal(statesExpectedNumericResult('Length = 3 × 4 = 12. What is next?', node), true);
});

test('a copied equation remains a copy with prose, punctuation and relation reversal', () => {
  const node = { evidence_validations: [{ type: 'equation_equivalence', expected: 'x+3=9', variables: ['x'] }] };
  const history = [tutor('Use x + 3 = 9. What next?')];
  for (const text of ['x + 3 = 9', 'I get x+3=9.', '9 = x + 3']) {
    assert.equal(isTutorSuppliedEcho(node, text, history), true, text);
  }
  assert.equal(isTutorSuppliedEcho(node, 'x = 9 - 3 = 6', history), false, 'new solving operation was discarded');
});

test('an unsupplied calculation in a mixed message remains valid for its own concept', () => {
  const ownCart = { concept_order: ['length', 'area'], concepts: { length: numeric(12), area: numeric(20, ['area']) } };
  ownCart.concepts.area.evidence_validations = [{ type: 'arithmetic_relation', operands: [4, 5], operator: '*', result: 20 }];
  const session = buildInitialSession(ownCart);
  session.history = [tutor('The length is 12.'), user('length = 12; area = 4 * 5 = 20')];
  session.conceptStates.length = 'LIT'; session.litCount = 1;
  advance(ownCart, session, 'continue');
  assert.equal(session.conceptStates.area, 'LIT');
});

test('brief ledger does not certify arbitrary wrong assignments or quoted questions', () => {
  const ownCart = { concept_order: ['length'], concepts: { length: numeric(12, ['length']) } };
  for (const text of ['length = 999', 'What does length = 12 mean?', 'Is length = 12?', 'x = 999; length = 12?']) {
    const ledger = reconcileEvidenceLedger(ownCart, buildInitialSession(ownCart), { message: text });
    assert.deepEqual(ledger.demonstrated, [], text);
    assert.deepEqual(ledger.quantities, {}, text);
  }
});

test('brief ledger does not promote a numeric part into an entire conjunction', () => {
  const stats = JSON.parse(readFileSync(new URL('../data/cartridges/sec3/s3q01_statistics_distribution.json', import.meta.url)));
  const session = buildInitialSession(stats);
  const ledger = reconcileEvidenceLedger(stats, session, { message: 'The mean is 15.6.' });
  assert.ok(!ledger.demonstrated.some(text => /median|médiane/i.test(text)), JSON.stringify(ledger));
});

test('brief ledger rejects copies chronologically and preserves original student evidence', () => {
  const ownCart = { concept_order: ['length'], concepts: { length: numeric(12, ['length']) } };
  const copied = buildInitialSession(ownCart);
  copied.history = [tutor('The length is 12.'), user('length = 12')];
  const copiedLedger = reconcileEvidenceLedger(ownCart, copied);
  assert.deepEqual(copiedLedger.demonstrated, []);
  assert.deepEqual(copiedLedger.quantities, {});
  const independent = buildInitialSession(ownCart);
  independent.conceptStates.length = 'LIT'; independent.litCount = 1;
  independent.history = [user('length = 12'), tutor('Yes, the length is 12.')];
  assert.ok(reconcileEvidenceLedger(ownCart, independent).demonstrated.length > 0);
});

test('brief ledger preserves source-validated partial squared height and area setup', () => {
  const geometry = JSON.parse(readFileSync(new URL('../data/cartridges/sec4/s4q17_trapezoid_area.json', import.meta.url)));
  const session = buildInitialSession(geometry);
  const partial = reconcileEvidenceLedger(geometry, session, { message: 'h^2 = 427.7' });
  assert.equal(partial.quantities.h2?.value, 427.7);
  assert.equal(partial.last_relation, 'pythagorean');
  assert.ok(!partial.demonstrated.some(text => /20\.68|height ≈/.test(text)), 'partial work promoted the height result');
  const wrong = reconcileEvidenceLedger(geometry, session, { message: 'h^2 = 999' });
  assert.deepEqual(wrong.demonstrated, []);
  const unsupportedOffset = reconcileEvidenceLedger(geometry, session, {
    message: 'h^2 = BD^2 - (90 - BC)^2 = 473.1',
  });
  assert.deepEqual(unsupportedOffset.demonstrated, [], 'disproven base-offset premise entered the brief ledger');
  const setup = reconcileEvidenceLedger(geometry, session, { message: 'Area = (70.4471 + 90) * 20.6815 / 2' });
  assert.equal(setup.last_relation, 'area_formula');
  assert.ok(setup.demonstrated.some(text => text.includes('(70.4471 + 90)')));
});

test('the existing numeric structural validator remains the measurement authority', () => {
  assert.equal(conceptHasEvidence(result, '3 * 4 = 12'), true);
  assert.equal(conceptHasEvidence(result, '3 * 4 = 13'), false);
});

const declaredCases = [
  { name: 'arithmetic result', spec: { type: 'arithmetic_relation', operands: [15, 3], operator: 'divide', result: 5 }, partial: '18 - 3 = 15', complete: '15 / 3 = 5' },
  { name: 'expression', spec: { type: 'expression_equivalence', expected: 'x^2+6x+9', variables: ['x'] }, partial: '6x', complete: '9 + 6x + x^2' },
  { name: 'equation', spec: { type: 'equation_equivalence', expected: '3x+6=21', variables: ['x'] }, partial: '3x+6', complete: 'x+2=7' },
  { name: 'quantity conjunction', spec: { type: 'quantity_claims', claims: [{ aliases: ['length'], expected: 5 }, { aliases: ['width'], expected: 3 }] }, partial: 'length = 5', complete: 'width = 3; length = 5' },
  { name: 'inequality', spec: { type: 'relation_equivalence', expected: 'x<=3', variables: ['x'] }, partial: 'x<3', complete: '2x<=6' },
  { name: 'required zero form', spec: { type: 'equation_equivalence', expected: 'x^2-9=0', variables: ['x'], required_form: 'zero_side' }, partial: 'x^2=9', complete: '0=9-x^2' },
  { name: 'required factorization', spec: { type: 'expression_equivalence', expected: 'x^2-9', variables: ['x'], required_form: 'authored_factorization', accepted_forms: ['(x-3)(x+3)'] }, partial: 'x^2-9', complete: '(x-3)(x+3)' },
];
for (const { name, spec, partial, complete } of declaredCases) {
  test(`a declared ${name} cannot be bypassed by a partial matching keyword`, () => {
    const node = { evidence_validations: [spec], evidence_keywords: paired([partial, complete]) };
    assert.equal(conceptHasEvidence(node, partial), false, partial);
    assert.equal(conceptHasEvidence(node, complete), true, complete);
  });
}

test('weighted solving keeps genuine intermediate work separate from the final unknown', () => {
  const weighted = JSON.parse(readFileSync(new URL('../data/cartridges/sec3/s3q13_weighted_average.json', import.meta.url)));
  const node = weighted.concepts.solves_for_unknown;
  for (const partial of ['74 - 53.7 = 20.3', '0.25x = 20.3', '20.3']) {
    assert.equal(conceptHasEvidence(node, partial), false, partial);
  }
  for (const complete of ['81.2', 'x = 81.2', 'x = 20.3 / 0.25 = 81.2', '20.3 * 4 = 81.2']) {
    assert.equal(conceptHasEvidence(node, complete), true, complete);
  }
  const session = buildInitialSession(weighted);
  for (const id of weighted.concept_order.slice(0, 3)) session.conceptStates[id] = 'LIT';
  session.litCount = 3; session.conceptStates.solves_for_unknown = 'BLOCKED';
  advance(weighted, session, '74 - 53.7 = 20.3');
  assert.equal(session.conceptStates.solves_for_unknown, 'BLOCKED');
  assert.equal(session.conceptStates.states_answer, 'UNLIT');
  assert.equal(session.litCount, 3);
});

test('a quantity conjunction recognizes complete authored calculations without arbitrary labels', () => {
  const weighted = JSON.parse(readFileSync(new URL('../data/cartridges/sec3/s3q13_weighted_average.json', import.meta.url)));
  const node = weighted.concepts.computes_known_terms;
  for (const complete of [
    '0.20 × 82 = 16.4; 0.15 × 78 = 11.7; 0.40 × 64 = 25.6. Their sum is 53.7.',
    '82 × 0,20 = 16,4; 78 × 0,15 = 11,7; 64 × 0,40 = 25,6; somme = 53,7',
  ]) assert.equal(conceptHasEvidence(node, complete), true, complete);
  for (const partial of [
    '0.20 × 82 = 16.4', 'sum = 53.7',
    '0.20 × 80 = 16.4; 0.15 × 78 = 11.7; 0.40 × 64 = 25.6; sum = 53.7',
    '16.4; 11.7; 25.6; 53.7',
  ]) assert.equal(conceptHasEvidence(node, partial), false, partial);
});

test('legacy language process evidence is not made subject to an invented math requirement', () => {
  const node = { evidence_keywords: paired(['choose multiplication']) };
  assert.equal(conceptHasEvidence(node, 'choose multiplication'), true);
  assert.equal(conceptHasEvidence(node, 'choose subtraction'), false);
});

test('declared numeric completion distinguishes wrong answers from valid intermediate work', () => {
  const weighted = JSON.parse(readFileSync(new URL('../data/cartridges/sec3/s3q13_weighted_average.json', import.meta.url)));
  for (const partial of ['20.3', '74 - 53.7 = 20.3', '0.25x = 20.3', 'x = 20.3 / 0.25']) {
    assert.equal(classifyStepAttempt(weighted, 'solves_for_unknown', partial).level, 'partial', partial);
    assert.equal(conceptHasEvidence(weighted.concepts.solves_for_unknown, partial), false, partial);
  }
  for (const wrong of ['80', 'x = 80', '74 - 54 = 20.3', 'x = 20.3']) {
    assert.equal(classifyStepAttempt(weighted, 'solves_for_unknown', wrong).kind, 'numeric_mismatch', wrong);
  }
  assert.equal(classifyStepAttempt(weighted, 'solves_for_unknown', '81.2').level, 'complete');
});

test('complete authored mathematics survives a natural explanation, not a partial keyword', () => {
  const node = {
    evidence_validations: [{ type: 'equation_equivalence', expected: '2x^2+3x-2=0', variables: ['x'] }],
    evidence_keywords: paired(['(2x-1)(x+2)=0', 'discriminant', '9+16=25']),
  };
  assert.equal(conceptHasEvidence(node, 'I factor as (2x-1)(x+2)=0, then solve.'), true);
  assert.equal(conceptHasEvidence(node, 'I computed the discriminant: 9+16=25.'), false);
});

test('active concise answers preserve solved equations and single quantities, not conjunctions or required forms', () => {
  const solved = { evidence_validations: [{ type: 'equation_equivalence', expected: 'x = 16/9', variables: ['x'] }] };
  assert.equal(conceptHasEvidence(solved, '16/9', 'en', { allowBareActiveNumeric: true }), true);
  assert.equal(conceptHasEvidence(solved, '15/9', 'en', { allowBareActiveNumeric: true }), false);
  assert.equal(conceptHasEvidence(solved, '16/9'), false, 'a contextless number claimed an arbitrary equation');
  const quantity = { evidence_validations: [{ type: 'quantity_claims', claims: [{ aliases: ['height'], expected: 10 }] }] };
  assert.equal(conceptHasEvidence(quantity, '10', 'en', { allowBareActiveNumeric: true }), true);
  quantity.evidence_validations[0].claims.push({ aliases: ['width'], expected: 5 });
  assert.equal(conceptHasEvidence(quantity, '10', 'en', { allowBareActiveNumeric: true }), false);
});

test('unlabeled equations cannot prove two different quantities with the same expected value', () => {
  const node = {
    evidence_validations: [{ type: 'quantity_claims', claims: [{ aliases: ['length'], expected: 12 }, { aliases: ['width'], expected: 12 }] }],
    formula_explanation: paired('3 * 4 = 12'),
  };
  assert.equal(conceptHasEvidence(node, '3 * 4 = 12'), false);
  assert.equal(conceptHasEvidence(node, 'length = 12; width = 12'), true);
});

test('complete alternate root sets prove an authored zero equation, not missing or wrong roots', () => {
  const node = {
    evidence_validations: [{ type: 'expression_equivalence', expected: '(x-5)(x+2)', variables: ['x'] }],
    formula_explanation: paired('Solve (x-5)(x+2)=0.'),
  };
  assert.equal(conceptHasEvidence(node, 'The roots are x = 5 or x = -2.'), true);
  for (const partial of ['x = 5', 'x = 5 or x = -3', 'x = 5 or x = -2 or x = 7']) {
    assert.equal(conceptHasEvidence(node, partial), false, partial);
  }
  assert.equal(conceptHasEvidence({ ...node, formula_explanation: paired('Expand (x-5)(x+2).') }, 'x = 5 or x = -2'), false);
  node.evidence_validations[0].required_form = 'authored_factorization';
  node.evidence_validations[0].accepted_forms = ['(x-5)(x+2)'];
  assert.equal(conceptHasEvidence(node, 'x = 5 or x = -2'), false, 'required factor form was bypassed');
});

test('an expected number used only as an operand cannot masquerade as a computed result', () => {
  const weighted = JSON.parse(readFileSync(new URL('../data/cartridges/sec3/s3q13_weighted_average.json', import.meta.url)));
  const node = weighted.concepts.solves_for_unknown;
  for (const wrong of ['81.2 - 1 = 80.2', '81.2 - 1', '20.3 / 0.5 = 81.2']) {
    assert.equal(conceptHasEvidence(node, wrong), false, wrong);
  }
  assert.ok(findNumericMismatchFeedback(node, '81.2 - 1 = 80.2', 'en', { cart: weighted, targetId: 'solves_for_unknown' }));
  for (const correct of ['81.2', 'x = 81.2', '81.2 = x', '20.3 / 0.25 = 81.2', '81.2 = 20.3 / 0.25', '20.3 * 4 = 81.2']) {
    assert.equal(conceptHasEvidence(node, correct), true, correct);
  }
  assert.equal(statesExpectedNumericResult('81.2 = x', node), true, 'reverse assertion was not detected by disclosure/provenance');
});

test('fully proven previous quantities are not an error on the newly active numeric step', () => {
  const weighted = JSON.parse(readFileSync(new URL('../data/cartridges/sec3/s3q13_weighted_average.json', import.meta.url)));
  const node = weighted.concepts.solves_for_unknown;
  const prior = '0.20 × 82 = 16.4; 0.15 × 78 = 11.7; 0.40 × 64 = 25.6. Their sum is 53.7.';
  const options = { cart: weighted, targetId: 'solves_for_unknown' };
  assert.equal(findNumericMismatchFeedback(node, prior, 'en', options), null);
  assert.ok(findNumericMismatchFeedback(node, `${prior} x = 80.`, 'en', options), 'mixed wrong active result escaped correction');
  assert.ok(findNumericMismatchFeedback(node, `${prior} 80.`, 'en', options), 'unexplained wrong bare result escaped correction');
  assert.ok(findNumericMismatchFeedback(node, `${prior} x = 53.7.`, 'en', options), 'an upstream value relabeled as the active unknown escaped correction');
});

test('complete authored algebra survives prose, equality chains, and separate validated distribution rows', () => {
  const polynomial = JSON.parse(readFileSync(new URL('../data/cartridges/sec3/s3q12_polynomial_simplification.json', import.meta.url)));
  const weighted = JSON.parse(readFileSync(new URL('../data/cartridges/sec3/s3q13_weighted_average.json', import.meta.url)));
  for (const node of [polynomial.concepts.expands_first_square, polynomial.concepts.expands_second_term,
    polynomial.concepts.combines_like_terms, weighted.concepts.sets_up_equation]) {
    for (const locale of ['en', 'fr']) assert.equal(conceptHasEvidence(node, node.formula_explanation[locale], locale), true,
      `${locale}: ${node.formula_explanation[locale]}`);
  }
});

test('distribution rows must be true and collectively complete, not a matching term or incorrect identity', () => {
  const spec = { type: 'expression_equivalence', expected: '12z^3 - 8z^2 + 4z', variables: ['z'] };
  const complete = 'Distribute:\n4z(3z²) = 12z³\n4z(-2z) = -8z²\n4z(1) = 4z';
  assert.equal(expressionEquivalentEvidence(complete, spec), true);
  for (const invalid of [
    complete.replace('4z(1) = 4z', ''), complete.replace('4z(-2z)', '4z(-3z)'),
    `${complete}\n4z(1) = 4z`, '12z³',
    '4z(3z²) = 12z³; 4z(-2z) = -8z²; 4z(1) = 4z + 1',
  ]) assert.equal(expressionEquivalentEvidence(invalid, spec), false, invalid);
});

test('multiline equalities retain their preceding expression across explanatory prose', () => {
  const spec = { type: 'expression_equivalence', expected: '3(x-4)(x+2)', variables: ['x'] };
  for (const valid of [
    '3x² - 6x - 24\n= 3(x² - 2x - 8)\nFactor the quadratic.\n= 3(x-4)(x+2)',
    '3x² - 6x - 24\n= 3(x² - 2x - 8)\nProduit = -8, somme = -2\n= 3(x-4)(x+2)',
  ]) assert.equal(expressionEquivalentEvidence(valid, spec), true, valid);
  for (const invalid of [
    '= 3(x-4)(x+2)', '3x² - 6x - 24\n= 3(x² - 2x - 7)\n= 3(x-4)(x+2)',
    '3x² - 6x - 24\nI factor.\n= 3(x-4)(x+2) + 1',
  ]) assert.equal(expressionEquivalentEvidence(invalid, spec), false, invalid);
});

test('prose parsing evaluates complete assertions and retains false-equality and operand negatives', () => {
  const equation = { type: 'equation_equivalence', expected: '3x + 7 = 19', variables: ['x'] };
  for (const valid of ['My equation: 3x + 7 = 19. The unknown x is the test 4 mark.',
    'Mon équation est 19 = 7 + 3x.', 'I get 3x + 7 = 19, then solve.']) {
    assert.equal(equationEquivalentEvidence(valid, equation), true, valid);
  }
  for (const invalid of ['My equation: 3x + 7 = 19 + 1.', 'My equation: 3x + 7 = 19; x = 5.',
    '3x + 7 = 19 + b', 'Is 3x + 7 = 19?', '3x + 7', '19']) {
    assert.equal(equationEquivalentEvidence(invalid, equation), false, invalid);
  }
  const numericSpec = { type: 'expression_equivalence', expected: '12' };
  for (const valid of ['12', '3 * 4 = 12', '12 = 3 * 4']) assert.equal(expressionEquivalentEvidence(valid, numericSpec), true, valid);
  for (const invalid of ['12 + 1', '2 * 5 = 12', 'I used 12 items.', 'The result is 12 + 1.']) {
    assert.equal(expressionEquivalentEvidence(invalid, numericSpec), false, invalid);
  }
});

test('a follow-up question does not erase an independently asserted expression', () => {
  const spec = { type: 'expression_equivalence', expected: '(z+3)(2z-5)', variables: ['z'] };
  for (const valid of ['The expression factors as (z+3)(2z-5). What do you do next?',
    'La factorisation est (z+3)(2z-5). Que fais-tu ensuite ?']) {
    assert.equal(expressionEquivalentEvidence(valid, spec), true, valid);
  }
  for (const question of ['Is (z+3)(2z-5) correct?', 'Est-ce que (z+3)(2z-5) est correct ?']) {
    assert.equal(expressionEquivalentEvidence(question, spec), false, question);
  }
});

test('powers bind before unary signs while signed exponents and parentheses retain their meaning', () => {
  for (const [expression, expected] of [['-2^2', '-4'], ['(-2)^2', '4'], ['2^-2', '0.25'],
    ['-2^2 + 1', '-3'], ['2^3^2', '512'], ['-2^2 = -4', '-4']]) {
    assert.equal(expressionEquivalentEvidence(expression, { type: 'expression_equivalence', expected }), true, expression);
  }
  for (const [expression, expected] of [['-2^2', '4'], ['(-2)^2', '-4'], ['2^-2', '-4']]) {
    assert.equal(expressionEquivalentEvidence(expression, { type: 'expression_equivalence', expected }), false, expression);
  }
});

test('required zero form belongs to an equivalent full equation, not incidental or evaluated zero', () => {
  const spec = { type: 'equation_equivalence', expected: 'x^2 - 9 = 0', variables: ['x'] };
  assert.equal(typeof algebra.equationEvidenceHasZeroSide, 'function');
  for (const valid of ['I rearranged: x² - 9 = 0, then solve.', 'Donc 0 = 9 - x².', 'x² - 9 = (0)']) {
    assert.equal(algebra.equationEvidenceHasZeroSide(valid, spec), true, valid);
  }
  for (const invalid of ['x² = 9', 'x² - 9 = 1 - 1', 'x² = 9; 0 = 0', 'x² - 8 = 0', 'Is x² - 9 = 0?']) {
    assert.equal(algebra.equationEvidenceHasZeroSide(invalid, spec), false, invalid);
  }
});

test('complete inequality transformations remain evidence inside ordinary explanations', () => {
  const spec = { type: 'relation_equivalence', expected: '3x - 6 >= 0', variables: ['x'] };
  for (const valid of ['I subtract six: 3x - 6 ≥ 0.', 'Je soustrais six : 3x - 6 ≥ 0.',
    '3x ≥ 6\nSubtract six: 3x - 6 ≥ 0', '0 ≤ 3x - 6']) {
    assert.equal(algebra.relationEquivalentEvidence(valid, spec), true, valid);
  }
  for (const invalid of ['I get 3x - 6 > 0.', 'Donc 3x - 6 ≤ 0.',
    '3x ≥ 6\nThen x ≥ 3.', '3x - 6 ≥ 0 + 1', 'Is 3x - 6 ≥ 0?', 'not 3x - 6 ≥ 0']) {
    assert.equal(algebra.relationEquivalentEvidence(invalid, spec), false, invalid);
  }
});

test('negated equations and expressions are not affirmative learner evidence', () => {
  const expression = { type: 'expression_equivalence', expected: 'x^2 - 9', variables: ['x'] };
  const equation = { type: 'equation_equivalence', expected: 'x^2 - 9 = 0', variables: ['x'] };
  for (const text of ['not x² - 9', 'ce n’est pas x² - 9']) assert.equal(expressionEquivalentEvidence(text, expression), false, text);
  for (const text of ['not x² - 9 = 0', 'ce n’est pas x² - 9 = 0']) assert.equal(equationEquivalentEvidence(text, equation), false, text);
});

test('spoken EN and FR arithmetic operators describe complete equations without keyword extraction', () => {
  const spec = { type: 'equation_equivalence', expected: '3z^2 - 2z + 5 = 17', variables: ['z'] };
  for (const valid of [
    'z times (3z minus 2) plus 5 equals 17',
    'My equation: z multiplied by (3z minus 2) plus 5 is equal to 17.',
    'z fois (3z moins 2) plus 5 égale 17',
    'Mon équation : z multiplié par (3z moins 2) plus 5 est égal à 17.',
    '3z squared minus 2z plus 5 equals 17',
    '3z au carré moins 2z plus 5 égale 17',
  ]) assert.equal(equationEquivalentEvidence(valid, spec), true, valid);
  for (const invalid of [
    'z times (3z minus 2) plus 5 equals 18',
    'z fois (3z moins 2) plus 5 égale 17 plus 1',
    'z multiplied by (3z minus 3) plus 5 equals 17',
    '3z squared minus 2z plus 5',
    'Is z times (3z minus 2) plus 5 equal to 17?',
  ]) assert.equal(equationEquivalentEvidence(invalid, spec), false, invalid);
});

test('spoken numeric expressions retain equality-chain validation and operator precedence', () => {
  const spec = { type: 'expression_equivalence', expected: '4' };
  for (const valid of ['20 divided by 5 equals 4', '20 divisé par 5 égale 4', '20 divisée par 5 est égale à 4']) {
    assert.equal(expressionEquivalentEvidence(valid, spec), true, valid);
  }
  for (const invalid of ['20 divided by 4 equals 4', '20 divisé par 4 égale 4',
    '20 divided by 5 equals 4 equals 5', '4 plus 1', '4 moins 1', 'minus 2 squared']) {
    assert.equal(expressionEquivalentEvidence(invalid, spec), false, invalid);
  }
  assert.equal(expressionEquivalentEvidence('minus 2 squared equals minus 4', { ...spec, expected: '-4' }), true);
});

const factorCart = {
  question_id: 'tentative-factor-fixture', concept_order: ['setup', 'factor'],
  concepts: {
    setup: { depends_on: [], evidence_keywords: paired(['choose multiplication']) },
    factor: { depends_on: ['setup'], evidence_validations: [{ type: 'expression_equivalence', expected: '(3x+1)(x+5)', variables: ['x'] }] },
  }, evidence_implications: [],
};
const tentativeFactor = "ummm so it's like (3x+1)(x+5)? idk if thats right";
const activeFactorSession = () => {
  const session = buildInitialSession(factorCart);
  session.conceptStates.setup = 'LIT'; session.conceptStates.factor = 'BLOCKED'; session.litCount = 1;
  return session;
};

test('tentative complete learner work earns current and deferred evidence without changing source history', () => {
  for (const message of [tentativeFactor, 'Is (3x+1)(x+5) correct?', 'Est-ce que (3x+1)(x+5) est correct ?']) {
    const session = activeFactorSession();
    session.history = [user(message)];
    const original = structuredClone(session.history);
    advance(factorCart, session, message);
    assert.equal(session.conceptStates.factor, 'LIT', message);
    assert.deepEqual(session.history, original);
  }
  const deferred = buildInitialSession(factorCart);
  advance(factorCart, deferred, tentativeFactor);
  assert.equal(deferred.conceptStates.factor, 'UNLIT');
  assert.ok(deferred.pendingConceptEvidence.factor);
  advance(factorCart, deferred, 'choose multiplication');
  assert.equal(deferred.conceptStates.factor, 'LIT');
});

test('historical tentative work is assessed chronologically, not erased by later tutor confirmation', () => {
  const session = activeFactorSession();
  session.history = [user(tentativeFactor), tutor('Yes, (3x+1)(x+5).')];
  reconcileHistoryEvidence(factorCart, session, 'en', { activeStepId: 'factor' });
  assert.equal(session.conceptStates.factor, 'LIT');
});

test('bare copied products cannot earn current, pending, historical, or implied evidence', () => {
  for (const message of [tentativeFactor, '(3x + 1) * (x + 5)', 'Est-ce que (3x+1)(x+5) est correct ?']) {
    const session = activeFactorSession();
    session.history = [tutor('The factorization is (3x+1)(x+5).')];
    assert.equal(isTutorSuppliedEcho(factorCart.concepts.factor, message, session.history), true, message);
    advance(factorCart, session, message);
    assert.equal(session.conceptStates.factor, 'BLOCKED', message);
    session.history.push(user(message), tutor('Explain your work.'));
    reconcileHistoryEvidence(factorCart, session, 'en', { activeStepId: 'factor' });
    assert.equal(session.conceptStates.factor, 'BLOCKED', 'copy laundered through history');
    const implied = { ...factorCart, evidence_implications: [{ child: 'factor', parent: 'setup' }] };
    const blocked = buildInitialSession(implied);
    blocked.history = [tutor('The factorization is (3x+1)(x+5).')];
    advance(implied, blocked, message);
    assert.equal(blocked.litCount, 0);
    assert.deepEqual(blocked.pendingConceptEvidence, {});
  }
});

test('tutor questions do not supply an answer and genuinely new transformations remain independent', () => {
  const asked = activeFactorSession();
  asked.history = [tutor('Is (3x+1)(x+5) correct?')];
  advance(factorCart, asked, tentativeFactor);
  assert.equal(asked.conceptStates.factor, 'LIT');
  const transformed = activeFactorSession();
  transformed.history = [tutor('The factorization is (3x+1)(x+5).')];
  advance(factorCart, transformed, 'I expand it to 3x² + 16x + 5?');
  assert.equal(transformed.conceptStates.factor, 'LIT', 'equivalence was mistaken for syntactic copying');
  const wrongTransformation = activeFactorSession();
  wrongTransformation.history = [tutor('The factorization is (3x+1)(x+5).')];
  advance(factorCart, wrongTransformation, 'I expand it to 3x² + 15x + 5?');
  assert.equal(wrongTransformation.conceptStates.factor, 'BLOCKED', 'a new but false transformation earned credit');
  const implied = { ...factorCart, evidence_implications: [{ child: 'factor', parent: 'setup' }] };
  const implicationSession = buildInitialSession(implied);
  advance(implied, implicationSession, tentativeFactor);
  assert.equal(implicationSession.conceptStates.setup, 'LIT');
  assert.equal(implicationSession.conceptStates.factor, 'LIT');
});

test('formatting-only changes do not make supplied algebra independent', () => {
  const source = factorCart.concepts.factor;
  const history = [tutor('The factorization is **(3x+1)(x+5)**.')];
  for (const message of ['**(3x+1)(x+5)**?', '((3x+1)(x+5))?', '(3*x+1) × (x+5)?']) {
    assert.equal(isTutorSuppliedEcho(source, message, history), true, message);
    const session = activeFactorSession(); session.history = [...history];
    advance(factorCart, session, message);
    assert.equal(session.conceptStates.factor, 'BLOCKED');
  }
});

test('unrelated independent arithmetic cannot launder a copied product within the same clause', () => {
  const source = factorCart.concepts.factor;
  const history = [tutor('The factorization is (3x+1)(x+5).')];
  for (const message of ['(3x+1)(x+5) because 2+2=4', '(3x+1)(x+5) because 2+2=4?']) {
    assert.equal(isTutorSuppliedEcho(source, message, history), true, message);
    const session = activeFactorSession(); session.history = [...history];
    advance(factorCart, session, message);
    assert.equal(session.conceptStates.factor, 'BLOCKED', message);
  }
  const session = activeFactorSession(); session.history = [...history];
  advance(factorCart, session, '(3x+1)(x+5) expands to 3x²+16x+5?');
  assert.equal(session.conceptStates.factor, 'LIT', 'the remaining actual expansion should stand on its own');
  const wrongExpansion = activeFactorSession(); wrongExpansion.history = [...history];
  advance(factorCart, wrongExpansion, '(3x+1)(x+5) expands to 3x²+16x+6?');
  assert.equal(wrongExpansion.conceptStates.factor, 'BLOCKED', 'a copied product did not gain credit from a false expansion');
});

test('a tentative copied scalar cannot bypass provenance on a declared constant expression', () => {
  const source = { evidence_validations: [{ type: 'expression_equivalence', expected: '14' }] };
  const constantCart = { concept_order: ['result'], concepts: { result: { ...source, depends_on: [] } } };
  const session = buildInitialSession(constantCart);
  session.history = [tutor('The result is 14.')];
  advance(constantCart, session, '14?');
  assert.equal(session.conceptStates.result, 'BLOCKED');
});

test('learner-candidate handling still rejects wrong mathematics and requested explanations', () => {
  for (const message of ['Is (3x+1)(x+4) correct?', 'What does (3x+1)(x+5) mean?',
    'Explain (3x+1)(x+5)', 'Why is (3x+1)(x+5) correct?', 'Que signifie (3x+1)(x+5) ?']) {
    const session = activeFactorSession();
    advance(factorCart, session, message);
    assert.equal(session.conceptStates.factor, 'BLOCKED', message);
    assert.ok(!session.pendingConceptEvidence.factor);
  }
  assert.equal(expressionEquivalentEvidence('Is (3x+1)(x+5) correct?', factorCart.concepts.factor.evidence_validations[0]), false,
    'default assertion parser was globally loosened');
});

test('legacy sine-law keywords require an adopted relationship witness', () => {
  const cart = JSON.parse(readFileSync('data/cartridges/sec4/s4q06_sine_law.json', 'utf8'));
  const node = cart.concepts.recalls_sine_law;
  const lesson = JSON.parse(readFileSync('data/benchmarks/bank-recordings/preview-20260920-six-r2/s4q06_challenger.json', 'utf8'));
  const t1 = lesson.turns.find(turn => turn.n === 1).submitted_message;
  const t2 = lesson.turns.find(turn => turn.n === 2).submitted_message;
  assert.equal(conceptHasEvidence(node, t1, 'en', { cart, conceptId: 'recalls_sine_law' }), false);
  assert.equal(conceptHasEvidence(node, t2, 'en', { cart, conceptId: 'recalls_sine_law' }), true);
  assert.equal(conceptHasEvidence(node, 'The sine rule pairs each side with its opposite angle. Is it better than a perpendicular method?', 'en', { cart, conceptId: 'recalls_sine_law' }), true);
  assert.equal(conceptHasEvidence(node, 'I know the sine rule: a/sin A = b/sin B.', 'en', { cart, conceptId: 'recalls_sine_law' }), true);
  for (const relation of ['BC is opposite angle A.', 'Angle A is opposite side BC.']) {
    assert.equal(conceptHasEvidence(node, `The sine rule pairs each side with its opposite angle. ${relation}`), true, relation);
  }
  for (const message of [
    'The sine rule is a method.',
    'What is the sine rule?',
    'The side BC is opposite angle B.',
    'The side BC is not opposite angle A.',
    'The sine rule pairs each side with its opposite angle. BC/sin(B) = AC/sin(A).',
    'The sine rule pairs each side with its opposite angle. BC is opposite angle B.',
    'Does the sine rule relate each side to the sine of its opposite angle?',
    'The sine rule makes each side equal to its opposite angle.',
  ]) assert.equal(conceptHasEvidence(node, message, 'en', { cart, conceptId: 'recalls_sine_law' }), false, message);

  const renamed = structuredClone(node);
  renamed.proportion_validation.pairs = [
    { sides: ['XY'], angles: ['Z'] },
    { sides: ['XZ'], angles: ['Y'] },
  ];
  renamed.evidence_keywords = paired(['sine rule']);
  const transfer = { concepts: { renamed } };
  assert.equal(conceptHasEvidence(renamed, 'The sine rule pairs each side with its opposite angle.', 'en', { cart: transfer, conceptId: 'renamed' }), true);
  assert.equal(conceptHasEvidence(renamed, 'I use the sine rule instead of a perpendicular method. Why is it better?', 'en', { cart: transfer, conceptId: 'renamed' }), false);
  assert.equal(conceptHasEvidence(renamed, 'The side XY is opposite angle Y.', 'en', { cart: transfer, conceptId: 'renamed' }), false);
});
