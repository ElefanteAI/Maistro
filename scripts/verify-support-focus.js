#!/usr/bin/env node
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { evaluateTutorReply } from '../lib/tutor-math-guard.js';
import { buildSessionAtBlockedConcept } from '../lib/session-fixture.js';
import { findDirectClarificationReply } from '../lib/clarification-routing.js';
import { bindTutorQuestion, explicitValueLists } from '../lib/recovery-action.js';

const cart = JSON.parse(readFileSync(new URL('../data/cartridges/sec3/s3q01_statistics_distribution.json', import.meta.url)));
const activeStepId = 'computes_mean_sum';
const context = (overrides = {}) => ({
  cart, activeStepId, locale: 'en', studentMessage: 'WHAT?',
  session: { ...buildSessionAtBlockedConcept(cart, activeStepId), history: [] },
  ...overrides,
});

test('numeric support rejects a detour hidden behind generic data vocabulary', () => {
  const result = evaluateTutorReply('What is the difference between the highest and lowest values?', context());
  assert.equal(result.allow, false, JSON.stringify(result));
});

test('a grounded subtask cannot launder a conflicting positive current goal', () => {
  for (const text of [
    'We are finding the range. What is 10 + 12?',
    'Our goal is the range. What is 10 + 12?',
    'We are not finding the mean; our goal is the range. What is 10 + 12?',
  ]) assert.equal(evaluateTutorReply(text, context()).allow, false, text);
});

test('the selected calculation stays teachable with useful explanation and purpose', () => {
  for (const text of [
    'Adding means combining the amounts. What is 10 + 12?',
    'Use the listed values. What is 10 + 12?',
    'To find the mean, first add the data. What is 10 + 12?',
    'The mode is 15. Adding means combining the amounts. What is 10 + 12?',
    'We are not finding the range. What is 10 + 12?',
    'We will find the range later. What is 10 + 12?',
  ]) {
    const result = evaluateTutorReply(text, context());
    assert.equal(result.allow, true, `${text}: ${JSON.stringify(result.failures)}`);
  }
});

test('authored goal orientation stays separate from the actual grounded learner task', () => {
  const reply = "You've correctly counted the frequency of the values. Now, let's work on the mean. To find the mean, we need to add up all the values. What total do you get when you add 10 + 12?";
  const request = context({ studentMessage: '15 appears four times; the mode is 15.', requireActiveQuestion: true });
  const before = JSON.stringify(request.session);
  assert.equal(evaluateTutorReply(reply, request).allow, true, JSON.stringify(evaluateTutorReply(reply, request).failures));
  assert.equal(bindTutorQuestion(cart, request.session, activeStepId, reply)?.scope, 'source_subtask');
  assert.equal(JSON.stringify(request.session), before);
  for (const bad of [
    reply.replace('work on the mean', 'work on the range'),
    reply.replace('work on the mean', 'calculate the mean'),
    reply.replace('work on the mean', 'work on the mean and the median'),
    reply.replace('What total do you get when you add 10 + 12?', 'What is the mean?'),
  ]) assert.equal(evaluateTutorReply(bad, request).allow, false, bad);
});

test('grammatical result assertions cannot affirm a wrong active numeric result', () => {
  const observed = 'You are absolutely right! Adding all the values together gives us 246. Now that we have the sum, what is the total number of values in the data set?';
  const observedResult = evaluateTutorReply(observed, context({
    studentMessage: 'I added them and got 246. Is that right?',
  }));
  assert.equal(observedResult.allow, false, JSON.stringify(observedResult));
  assert.ok(observedResult.failures.some(failure => (
    failure.code === 'wrong_numeric_affirmation' && failure.affirmed === 246
  )), JSON.stringify(observedResult.failures));

  for (const [locale, reply, affirmed] of [
    ['en', 'Adding every value gives me 245. What should we do next?', 245],
    ['en', 'Combining the data gives you 250. What should we do next?', 250],
    ['fr', 'Additionner toutes les valeurs nous donne 246. Que faisons-nous ensuite?', 246],
    ['fr', 'La somme de ces valeurs donne 245. Que faisons-nous ensuite?', 245],
  ]) {
    const result = evaluateTutorReply(reply, context({ locale }));
    assert.ok(result.failures.some(failure => (
      failure.code === 'wrong_numeric_affirmation' && failure.affirmed === affirmed
    )), `${reply}: ${JSON.stringify(result.failures)}`);
  }
});

test('wrong-result grammar preserves non-assertions and valid source-backed arithmetic', () => {
  for (const reply of [
    'Adding all the values does not give us 246. Check the sum again.',
    'You said "adding all the values gives us 246." Let us verify that.',
    "The phrase 'adding all the values gives us 246' is the learner's claim.",
    'Your answer gives us 246; let us check the addition.',
    'Does adding all the values give us 246? Let us calculate it.',
    '10 + 12 gives us 22. What is 14 + 14?',
    'Adding all the values gives us 234. What should we do next?',
  ]) {
    const result = evaluateTutorReply(reply, context());
    assert.equal(result.failures.some(failure => failure.code === 'wrong_numeric_affirmation'), false,
      `${reply}: ${JSON.stringify(result.failures)}`);
  }
  for (const reply of [
    'Additionner toutes les valeurs ne nous donne pas 246. Vérifions la somme.',
    'Tu as dit « la somme nous donne 246 ». Vérifions ce calcul.',
    'Est-ce que la somme nous donne 246? Calculons-la.',
    '10 + 12 nous donne 22. Combien font 14 + 14?',
  ]) {
    const result = evaluateTutorReply(reply, context({ locale: 'fr' }));
    assert.equal(result.failures.some(failure => failure.code === 'wrong_numeric_affirmation'), false,
      `${reply}: ${JSON.stringify(result.failures)}`);
  }
});

test('a true subcalculation or quoted attempt cannot launder an endorsed wrong whole result', () => {
  for (const reply of [
    'The total is 22 because 10 + 12 = 22. What should we do next?',
    'La somme est 22 parce que 10 + 12 = 22. Que faisons-nous ensuite?',
    '"The sum is 246" is correct. What should we do next?',
    'You said "the sum is 246," and that is correct. What should we do next?',
    'Your answer gives us 246, which is correct. What should we do next?',
    'You correctly said the sum is 246. What should we do next?',
    'Tu as dit « la somme est 246 », et c’est correct. Que faisons-nous ensuite?',
  ]) {
    const result = evaluateTutorReply(reply, context({ locale: /(?:Tu as dit|La somme)/.test(reply) ? 'fr' : 'en' }));
    assert.ok(result.failures.some(failure => failure.code === 'wrong_numeric_affirmation'),
      `${reply}: ${JSON.stringify(result.failures)}`);
  }
});

test('wrong-result assertions use the declared decimal tolerance without a hidden unit margin', () => {
  const decimalCart = {
    question_id: 'decimal-assertion-fixture',
    problem_text: { en: 'Use 15 and 4.' },
    concepts: { computes_rate: {
      numeric_validation: { expected: 3.75, tolerance: 0.01, required_keywords: { en: ['rate'] } },
      formula_explanation: { en: '15 / 4 = 3.75' },
    } },
  };
  const decimalContext = {
    cart: decimalCart, activeStepId: 'computes_rate', locale: 'en', studentMessage: 'I need help.',
    session: { conceptStates: { computes_rate: 'BLOCKED' }, history: [] },
  };
  const outside = evaluateTutorReply('The result is 3.77. What should we check?', decimalContext);
  assert.ok(outside.failures.some(failure => (
    failure.code === 'wrong_numeric_affirmation' && failure.affirmed === 3.77
  )), JSON.stringify(outside.failures));
  const inside = evaluateTutorReply('The result is approximately 3.755. What should we check?', decimalContext);
  assert.equal(inside.failures.some(failure => failure.code === 'wrong_numeric_affirmation'), false,
    JSON.stringify(inside.failures));
});

test('support continues the selected operation from the actual prior question', () => {
  const session = { ...context().session, history: [] };
  const content = 'What is 15 + 15?';
  session.history.push({ role: 'assistant', content, teachingTask: bindTutorQuestion(cart, session, activeStepId, content) });
  for (const studentMessage of ['WHAT?', 'I got 40, but I do not understand how to add these.']) {
    const wrong = evaluateTutorReply('Adding means combining amounts. What is 10 + 12?', context({ session, studentMessage }));
    assert.equal(wrong.allow, false, 'a different grounded calculation replaced the confusing operation');
    const right = evaluateTutorReply('Adding means combining these equal groups. What is 15 + 15?', context({ session, studentMessage }));
    assert.equal(right.allow, true, JSON.stringify(right.failures));
  }
});

test('math-bearing uncertainty cannot bypass the ineffective-repeat guard', () => {
  for (const [locale, studentMessage, repeated, explanation] of [
    ['en', "I wrote 10 + 12, but I don't understand the operation.",
      'Try again. What is 10 + 12?',
      'Adding means combining these amounts. What is 10 + 12?'],
    ['fr', "J'ai écrit 10 + 12, mais je ne comprends pas l'opération.",
      'Essaie encore. Quel est le résultat de 10 + 12?',
      'Additionner signifie réunir ces quantités. Quel est le résultat de 10 + 12?'],
  ]) {
    const request = context({ locale, studentMessage,
      session: { ...context().session, history: [{ role: 'assistant', content: '10 + 12?' }] } });
    const blocked = evaluateTutorReply(repeated, request);
    assert.ok(blocked.failures.some(failure => failure.code === 'repeated_ineffective_tutor_request'),
      `${locale}: mixed support did not trigger repeat protection: ${JSON.stringify(blocked)}`);
    const allowed = evaluateTutorReply(explanation, request);
    assert.equal(allowed.allow, true, `${locale}: ${JSON.stringify(allowed.failures)}`);
  }
});

test('a requested representation can change the small task without changing the learning goal', () => {
  const request = context({
    studentMessage: 'Could we group the repeated numbers together?',
    session: { ...context().session, history: [{ role: 'assistant', content: 'What is 10 + 12?' }] },
  });
  const grouped = evaluateTutorReply('Group equal values together. What is the sum of the values that appear three times?', request);
  assert.equal(grouped.allow, true, JSON.stringify(grouped.failures));
  for (const unsafe of [
    'We are finding the range. What is 10 + 12?',
    'The total sum is 234. What can you do next?',
    '14 + 14 + 14 = 44. What do you add next?',
  ]) assert.equal(evaluateTutorReply(unsafe, request).allow, false, unsafe);

  const generic = {
    question_id: 'independent-support-fixture',
    problem_text: { en: 'The listed values are 4, 4, and 6.' },
    concepts: { phase_amber: {
      numeric_validation: { expected: 14, tolerance: 0 },
      formula_explanation: { en: '4+4+6 = 14' },
      prompt_boundary: { required_term_groups: { en: [['sum', 'total'], ['values', 'numbers']] }, blocked_terms: { en: ['difference', 'product'] } },
    } },
  };
  const alternate = evaluateTutorReply('Group equal numbers. What is the sum of the repeated values?', {
    cart: generic, activeStepId: 'phase_amber', locale: 'en',
    studentMessage: 'Could we organize the numbers differently?',
    session: { conceptStates: { phase_amber: 'BLOCKED' }, history: [{ role: 'assistant', content: 'What is 4 + 4?' }] },
  });
  assert.equal(alternate.allow, true, JSON.stringify(alternate.failures));
});

test('explicit authored vocabulary clarification remains allowed without a calculation', () => {
  const studentMessage = 'What is mode?';
  const authored = findDirectClarificationReply(cart, studentMessage, 'en');
  assert.ok(authored);
  const result = evaluateTutorReply(authored.reply, context({ studentMessage }));
  assert.equal(result.allow, true, JSON.stringify(result.failures));
  const mixed = evaluateTutorReply(`We are finding the range. ${authored.reply}`, context({ studentMessage }));
  assert.equal(mixed.allow, false, 'an authorized definition hid a separate wrong current goal');
  assert.equal(evaluateTutorReply(`${authored.reply} What is the difference between the highest and lowest values?`, context({ studentMessage })).allow, false, 'a definition cannot authorize an extra unrelated task');
  const rangeQuestion = 'What is range?';
  const rangeDefinition = findDirectClarificationReply(cart, rangeQuestion, 'en');
  assert.equal(evaluateTutorReply(rangeDefinition.reply, context({ studentMessage: rangeQuestion })).allow, true, 'the explicitly requested authored definition is not a request to calculate it');
});

test('a relevant authored method question is teaching, not a downstream result request', () => {
  const session = { ...buildSessionAtBlockedConcept(cart, activeStepId), history: [] };
  const before = JSON.stringify(session.conceptStates);
  for (const reply of [
    'Do you remember how to find the mean?',
    "Now, to move forward, can you think about how to calculate the **mean** of this data set? What's the first step you would take?",
    "Now that you understand what **mode** means, can you explain how to calculate the **mean** of this data set? What's the first step you would take?",
    'Let us discuss how to determine the mean. How do you find the mean?',
    "Excellent! You've correctly identified the **mode** as 15. Now, let's think about how to calculate the **mean** of this data.\n\nDo you remember how to find the **mean**?",
    "Excellent! You've correctly identified the **mode** as 15. Now, let's think about the **mean**. What is the sum of all the values in the data set?",
    "Excellent! You've correctly identified the **mode** as the value that appears most frequently. Now, let's think about the **mean**.\n\nHow would you calculate the **mean** of this data set?",
    'The mean is found by adding all the values and dividing by the number of values. What sum do you get?',
  ]) {
    const result = evaluateTutorReply(reply, context({ studentMessage: 'the mode is 15', session }));
    assert.equal(result.allow, true, `${reply}: ${JSON.stringify(result.failures)}`);
  }
  assert.equal(JSON.stringify(session.conceptStates), before, 'teaching permission must not award mastery');
  for (const reply of [
    'Do you remember how to find the mean, and what mean do you get?',
    'Now calculate the mean. What value do you get?',
    'How do you find the range?',
    'The mean is found by calculating the range.',
    'The mean is found by adding the values, and then find the median.',
    'Let us calculate the range and discuss how to find the mean.',
    'Let us discuss how to find the mean, then calculate the median.',
    "Now, let's think about the mean. What is the sum of all the values? What mean do you get?",
  ]) {
    const result = evaluateTutorReply(reply, context({ studentMessage: 'the mode is 15', session }));
    assert.equal(result.allow, false, reply);
    assert.ok(result.failures.some(failure => failure.code === 'premature_downstream_prompt'), `${reply}: ${JSON.stringify(result.failures)}`);
  }
});

test('a relevant authored definition question is orientation, not a compulsory result checkpoint', () => {
  const session = { ...buildSessionAtBlockedConcept(cart, activeStepId), history: [] };
  const before = JSON.stringify(session.conceptStates);
  const observed = "That's an excellent observation! You correctly identified that the number **15** appears the most times in the data set.\n\nNow, let's think about how to calculate the **mean** of this data. Do you remember what the mean is defined as?";

  const own = {
    concept_order: ['step_north'],
    concepts: { step_north: {
      depends_on: [],
      description: { en: 'uses the slope relationship with rise and run', fr: 'utilise la relation de pente avec la montée et la course' },
      formula_explanation: { en: 'Slope = rise / run.', fr: 'Pente = montée / course.' },
      prompt_boundary: {
        blocked_terms: { en: ['slope', 'intercept'], fr: ['pente', 'ordonnée à l’origine'] },
        required_term_groups: { en: [['rise'], ['run']], fr: [['montée'], ['course']] },
      },
    } },
    conversation_anchors: { clarification_responses: {
      slope: { en: 'Slope is the rate of vertical change compared with horizontal change.', fr: 'La pente est le taux de variation verticale par rapport à la variation horizontale.' },
    } },
  };
  const ownSession = { ...buildSessionAtBlockedConcept(own, 'step_north'), history: [] };
  for (const [locale, reply] of [
    ['en', 'Do you remember what slope is defined as?'],
    ['fr', 'Te souviens-tu de la définition de la pente?'],
    ['fr', 'Sais-tu comment la pente est définie?'],
  ]) {
    const result = evaluateTutorReply(reply, { cart: own, activeStepId: 'step_north', locale, studentMessage: locale === 'fr' ? 'J’ai besoin d’aide' : 'I need help', session: ownSession });
    assert.equal(result.allow, true, `${reply}: ${JSON.stringify(result.failures)}`);
  }
  assert.equal(JSON.stringify(ownSession.conceptStates), JSON.stringify(buildSessionAtBlockedConcept(own, 'step_north').conceptStates));

  for (const reply of [
    'Do you remember what the mean is defined as, and then calculate the median?',
    'Do you remember what the mean is defined as? What mean do you get?',
    'Do you remember what the mean is defined as for 10, 12, and 15?',
  ]) {
    const result = evaluateTutorReply(reply, context({ studentMessage: 'the mode is 15', session }));
    assert.equal(result.allow, false, reply);
    assert.ok(result.failures.some(f => f.code === 'premature_downstream_prompt'), `${reply}: ${JSON.stringify(result.failures)}`);
  }
  const extra = evaluateTutorReply('Do you remember what slope is defined as, and then calculate the intercept?', {
    cart: own, activeStepId: 'step_north', locale: 'en', studentMessage: 'I need help', session: ownSession,
  });
  assert.equal(extra.allow, false);
  assert.ok(extra.failures.some(f => f.code === 'premature_downstream_prompt'));

  const result = evaluateTutorReply(observed, context({ studentMessage: 'the mode is 15', session }));
  assert.equal(result.allow, true, JSON.stringify(result.failures));
  assert.equal(JSON.stringify(session.conceptStates), before, 'definition orientation must not award mastery');
});

test('a requested grouping preserves source coverage without requiring a whole-result question', () => {
  const studentMessage = 'Could we group the repeated numbers together?';
  const request = context({ studentMessage });
  const observed = "Absolutely! That's a smart way to organize the data. Let's group the repeated numbers to make the calculation easier.\n\nWe have:\n* 14 appears 3 times\n* 15 appears 4 times\n* 16 appears 1 time\n* 18 appears 2 times\n* 19 appears 2 times\n* 20 appears 1 time\n\nIf we add these up, what do we get?";
  const blocked = evaluateTutorReply(observed, request);
  assert.ok(blocked.failures.some(f => f.code === 'incomplete_source_grouping'), JSON.stringify(blocked.failures));
  assert.ok(!blocked.failures.some(f => f.code === 'premature_downstream_prompt'), 'formatting misidentified factual frequencies as a later-step question');
  const complete = observed.replace('* 14 appears', '* 10 appears 1 time\n* 12 appears 1 time\n* 14 appears');
  const allowed = evaluateTutorReply(complete, request);
  assert.equal(allowed.allow, true, JSON.stringify(allowed.failures));
  for (const reply of [
    'Start with just one group: 14 appears 3 times. What is 3 × 14?',
    'We can group equal values. Start with the four 15s. What is 4 × 15?',
  ]) assert.equal(evaluateTutorReply(reply, request).allow, true, reply);
  for (const reply of [
    'Start with one group: 14 appears 4 times. What is 3 × 14?',
    '17 appears 1 time. What is 14 + 14?',
    complete.replace('* 20 appears 1 time', '* 14 appears 3 times\n* 20 appears 1 time'),
  ]) assert.ok(evaluateTutorReply(reply, request).failures.some(f => f.code === 'incorrect_source_grouping'), reply);

  const own = {
    concepts: { phase_amber: {
      numeric_validation: { expected: 14, tolerance: 0 },
      formula_explanation: { en: '4+4+6 = 14', fr: '4+4+6 = 14' },
      evidence_requires_numeric: true,
    } },
    problem_text: { en: 'The values are 4, 4 and 6.', fr: 'Les valeurs sont 4, 4 et 6.' },
  };
  const ownContext = { cart: own, activeStepId: 'phase_amber', studentMessage, session: { history: [], conceptStates: { phase_amber: 'BLOCKED' } } };
  const missing = evaluateTutorReply('4 appears 2 times. What sum do these groups make?', ownContext);
  assert.ok(missing.failures.some(f => f.code === 'incomplete_source_grouping'));
  const all = evaluateTutorReply('6 apparaît 1 fois.\n4 apparaît 2 fois.\nQuelle somme donnent ces groupes?', { ...ownContext, locale: 'fr' });
  assert.equal(all.allow, true, JSON.stringify(all.failures));
});

test('remaining-value claims preserve the collection after verified partial work', () => {
  const session = context().session;
  const question = 'So we are adding 14+14+14+15+15+15+15. What’s the sum of those values?';
  session.history.push({ role: 'assistant', content: question, teachingTask: bindTutorQuestion(cart, session, activeStepId, question) });
  const request = context({ session, studentMessage: '102' });
  const missing = "Now, let's add the remaining values to that sum. We have 10, 12, 18, 18, 19, 19, and 20.\n\nWhat is the sum of those values?";
  const blocked = evaluateTutorReply(missing, request);
  assert.ok(blocked.failures.some(f => f.code === 'incomplete_source_grouping' && f.missing_values.includes(16)), JSON.stringify(blocked.failures));
  for (const reply of [
    missing.replace('12, 18', '12, 16, 18'),
    'Les valeurs restantes sont 10, 12, 16, 18, 18, 19, 19, 20. Quelle est la somme de ces valeurs?',
  ]) {
    const result = evaluateTutorReply(reply, { ...request, locale: reply.startsWith('Les') ? 'fr' : 'en' });
    assert.equal(result.allow, true, JSON.stringify(result.failures));
  }
  const extra = evaluateTutorReply(missing.replace('12, 18', '12, 14, 16, 18'), request);
  assert.ok(extra.failures.some(f => f.code === 'incorrect_source_grouping'));
  const repeated = evaluateTutorReply(missing.replace('12, 18', '12, 16, 16, 18'), request);
  assert.ok(repeated.failures.some(f => f.code === 'incorrect_source_grouping'));
  const unsupported = evaluateTutorReply(missing, context({ studentMessage: '102' }));
  assert.ok(unsupported.failures.some(f => f.code === 'unverified_source_remainder'));
});

test('a complete source-faithful response may resume omitted values without a mean-result demand', () => {
  const session = context().session;
  session.history.push({ role: 'assistant', content: 'Now, to find the mean, we divide the total sum by the number of values. How many values are in the data set?' });
  const request = context({ session, studentMessage: "But we've only added the 14s and 15s. What about the other numbers?" });
  const reply = 'We need to include all the values in the data set to find the mean.\n\nLet’s break down the calculation. We already know the sum of the 14s and the 15s is 102.\n\nThe other numbers are 10, 12, 16, 18, 18, 19, 19, 20.\n\nWhat is the sum of those numbers?';
  const result = evaluateTutorReply(reply, request);
  assert.ok(!result.failures.some(f => f.code === 'premature_downstream_prompt'), JSON.stringify(result.failures));
  const french = 'Nous devons inclure toutes les valeurs de la série pour trouver la moyenne.\n\nLes autres nombres sont 10, 12, 16, 18, 18, 19, 19, 20.\n\nQuelle est la somme de ces nombres?';
  const frenchResult = evaluateTutorReply(french, { ...request, locale: 'fr' });
  assert.ok(!frenchResult.failures.some(f => f.code === 'premature_downstream_prompt'), JSON.stringify(frenchResult.failures));

  for (const downstream of [
    'We need to include all the values in the data set to find the mean. What mean do you get?',
    'We need to include all the values in the data set to find the mean. What is the median?',
    'We need to include all values to find the mean and then calculate the median. What is 10 + 12?',
  ]) assert.ok(evaluateTutorReply(downstream, request).failures.some(f => f.code === 'premature_downstream_prompt'), downstream);
  const frenchDownstream = 'Nous devons inclure toutes les valeurs pour trouver la moyenne et ensuite calculer la médiane. Combien font 10 + 12?';
  assert.ok(evaluateTutorReply(frenchDownstream, { ...request, locale: 'fr' }).failures.some(f => f.code === 'premature_downstream_prompt'), frenchDownstream);

  const wrong = evaluateTutorReply(`${reply}\n\n14 appears 4 times.`, request);
  assert.equal(wrong.allow, false, 'purpose framing must not excuse wrong mathematics');
});

test('remaining-entry coverage is invariant between enumeration and arithmetic representation', () => {
  const paired = value => ({ en: value, fr: value });
  const own = {
    question_id: 'remaining-representation-fixture', concept_order: ['total'],
    problem_text: paired('The values are 4, 4, 6, 8, and 10.'),
    concepts: { total: { depends_on: [], description: paired('Add the source values'), evidence_keywords: paired([]),
      numeric_validation: { expected: 32, tolerance: 0, required_keywords: paired(['total', 'sum']) },
      formula_explanation: paired('4+4+6+8+10 = 32') } },
  };
  const session = { ...buildSessionAtBlockedConcept(own, 'total'), history: [] };
  const question = 'What is 4+4?';
  session.history.push({ role: 'assistant', content: question, teachingTask: bindTutorQuestion(own, session, 'total', question) });
  const request = { cart: own, session, activeStepId: 'total', studentMessage: '8', locale: 'en' };
  for (const entries of ['6,\n8', '6 +\n8']) {
    const reply = `Now, let's add the remaining values:\n**${entries}**.\nWhat is the sum of those values?`;
    const result = evaluateTutorReply(reply, request);
    assert.ok(result.failures.some(f => f.code === 'incomplete_source_grouping' && f.missing_values.includes(10)), `${entries}: ${JSON.stringify(result.failures)}`);
  }
  for (const entries of ['6,\n8,\nand 10', '6 +\n8 + 10']) {
    const result = evaluateTutorReply(`Now, let's add the remaining values:\n**${entries}**.\nWhat is the sum of those values?`, request);
    assert.equal(result.allow, true, `${entries}: ${JSON.stringify(result.failures)}`);
  }
  for (const entries of ['6, 8, 8, and 10', '6 + 8 + 8 + 10']) {
    const result = evaluateTutorReply(`The remaining values are **${entries}**. What is their sum?`, request);
    assert.ok(result.failures.some(f => f.code === 'incorrect_source_grouping'), `${entries}: ${JSON.stringify(result.failures)}`);
  }
  for (const entries of ['6,\n8 et 10', '6 +\n8 + 10']) {
    const reply = `Ajoutons les valeurs restantes :\n**${entries}**.\nQuelle est la somme de ces valeurs?`;
    const result = evaluateTutorReply(reply, { ...request, locale: 'fr' });
    assert.equal(result.allow, true, `${entries}: ${JSON.stringify(result.failures)}`);
  }
  for (const entries of ['6, 8', '6 + 8']) {
    const reply = `Les valeurs restantes sont **${entries}**. Quelle est leur somme?`;
    const result = evaluateTutorReply(reply, { ...request, locale: 'fr' });
    assert.ok(result.failures.some(f => f.code === 'incomplete_source_grouping' && f.missing_values.includes(10)), `${entries}: ${JSON.stringify(result.failures)}`);
  }

  for (const reply of [
    'Do not use the remaining values: 6 + 8 + 10. What is the sum of those values?',
    'The learner wrote, “The remaining values are 6 + 8 + 10.” What is the sum of those values?',
  ]) assert.equal(bindTutorQuestion(own, session, 'total', reply)?.scope, 'unverified', reply);

  const single = {
    question_id: 'single-remaining-fixture', concept_order: ['total'],
    problem_text: paired('The values are 4, 4, and 6.'),
    concepts: { total: { depends_on: [], description: paired('Add the source values'), evidence_keywords: paired([]),
      numeric_validation: { expected: 14, tolerance: 0, required_keywords: paired(['total', 'sum']) },
      formula_explanation: paired('4+4+6 = 14') } },
  };
  const singleSession = { ...buildSessionAtBlockedConcept(single, 'total'), history: [] };
  singleSession.history.push({ role: 'assistant', content: question, teachingTask: bindTutorQuestion(single, singleSession, 'total', question) });
  const singleRequest = { cart: single, session: singleSession, activeStepId: 'total', studentMessage: '8', locale: 'en' };
  assert.equal(evaluateTutorReply('The remaining value is **6**. What should we add to the subtotal?', singleRequest).allow, true);
  assert.ok(evaluateTutorReply('The remaining value is **4**. What should we add to the subtotal?', singleRequest)
    .failures.some(f => f.code === 'incorrect_source_grouping'));
});

test('collection normalization preserves decimal signs and rejects incomplete arithmetic prefixes', () => {
  for (const representation of ['-2, -2, 1.5, 1.5, and 6', '-2 - 2 + 1.5 + 1.5 + 6', '-2; -2; 1,5; 1,5 et 6']) {
    assert.deepEqual(explicitValueLists(`The values are **${representation}**. What is their sum?`)[0]?.values, [-2, -2, 1.5, 1.5, 6]);
  }
  for (const expression of ['6 + 8 * 10', '6 + 8\n* 10', '6 + 8 = 14', '6 +\n8 +', '6,\n8,\n10 * 2']) {
    assert.deepEqual(explicitValueLists(`The values are ${expression}. What is their sum?`), [], expression);
  }
});

test('observed named-group continuation retains learner work and rejects the omitted source entry', () => {
  const session = context().session;
  const record = (question, answer) => {
    session.history.push({ role: 'assistant', content: question, teachingTask: bindTutorQuestion(cart, session, activeStepId, question) });
    if (answer) session.history.push({ role: 'user', content: answer });
  };
  record('Now, to calculate the mean, we need to find the sum of all the values in the data set. Can you help me with that calculation?', 'I added them and got 246. Is that right?');
  record('Absolutely! Grouping the repeated numbers makes the calculation much easier.\nLet’s group the 14s and the 15s first.\n14 appears 3 times, and 15 appears 4 times.\nWhat is the sum of the **14**s?', '42');
  record('The sum of the **14**s is 42.\nWhat is the sum of the **15**s?');
  const request = context({ session, studentMessage: '60' });
  const omitted = 'Great! The sum of the **15**s is 60.\nNow, let’s add the remaining values: **10 + 12 + 18 + 18 + 19 + 19 + 20**\nWhat is the sum of those values?';
  assert.ok(evaluateTutorReply(omitted, request).failures.some(f => f.code === 'incomplete_source_grouping' && f.missing_values.includes(16)));
  const repaired = omitted.replace('10 + 12 + 18', '10 + 12 + 16 + 18');
  assert.equal(evaluateTutorReply(repaired, request).allow, true, JSON.stringify(evaluateTutorReply(repaired, request).failures));
});

test('a verified source-group result is not mislabelled as the whole active total', () => {
  const observedSession = context().session;
  const record = (question, answer) => {
    observedSession.history.push({ role: 'assistant', content: question, teachingTask: bindTutorQuestion(cart, observedSession, activeStepId, question) });
    if (answer) observedSession.history.push({ role: 'user', content: answer });
  };
  record('What is the sum of the **14**s?', '3 times. 3 * 14 = 42.');
  record('Correct, the 14s sum to 42. What is the sum of the **15**s?');
  const observedRequest = context({ session: observedSession, studentMessage: '4 times. 4 * 15 = 60.' });
  const observed = "Correct! The **15**s appear 4 times, and their sum is 60. Now, let's add the remaining numbers: 10, 12, 16, 18, 18, 19, 19, 20. What is the sum of those numbers?";
  assert.equal(evaluateTutorReply(observed, observedRequest).allow, true, JSON.stringify(evaluateTutorReply(observed, observedRequest).failures));

  const paired = value => ({ en: value, fr: value });
  const own = {
    question_id: 'source-group-result-fixture', concept_order: ['total'],
    problem_text: paired('The values are 3, 3, 3, 5, 5, and 7.'),
    concepts: { total: { depends_on: [], description: paired('Add the source values'), evidence_keywords: paired([]),
      numeric_validation: { expected: 26, tolerance: 0, required_keywords: paired(['total', 'sum']) },
      formula_explanation: paired('3+3+3+5+5+7 = 26') } },
  };
  const groupRequest = (locale = 'en') => {
    const session = { ...buildSessionAtBlockedConcept(own, 'total'), history: [] };
    const question = locale === 'fr' ? 'Quelle est la somme des 5?' : 'What is the sum of the 5s?';
    session.history.push({ role: 'assistant', content: question, teachingTask: bindTutorQuestion(own, session, 'total', question, locale) });
    return { cart: own, session, activeStepId: 'total', locale,
      studentMessage: locale === 'fr' ? '2 fois. 2 * 5 = 10.' : '2 times. 2 * 5 = 10.' };
  };
  for (const [locale, reply] of [
    ['en', 'Correct, the 5s appear twice and their sum is 10. What is 3 + 3?'],
    ['en', 'The sum of the 5s is 10. What is 3 + 3?'],
    ['fr', 'Correct, les 5 apparaissent 2 fois et leur somme est 10. Combien font 3 + 3?'],
    ['fr', 'La somme des 5 est 10. Combien font 3 + 3?'],
  ]) assert.equal(evaluateTutorReply(reply, groupRequest(locale)).allow, true, reply);

  for (const reply of [
    'The 5s appear twice and their sum is 11. What is 3 + 3?',
    'The 5s appear twice and their sum is 10. The total is 10. What is 3 + 3?',
    'The 3s and the 5s are here, and their sum is 10. What is 3 + 3?',
  ]) {
    const result = evaluateTutorReply(reply, groupRequest());
    assert.equal(result.allow, false, reply);
    assert.ok(result.failures.some(f => f.code === 'wrong_numeric_affirmation'), `${reply}: ${JSON.stringify(result.failures)}`);
  }
  const frequency = evaluateTutorReply('The 5s appear 3 times and their sum is 10. What is 3 + 3?', groupRequest());
  assert.equal(frequency.allow, false);
  assert.ok(frequency.failures.some(f => f.code === 'incorrect_source_grouping'));
});

test('counted source-group wording cannot change the authored frequency', () => {
  const paired = value => ({ en: value, fr: value });
  const own = { concept_order: ['total'], problem_text: paired('The values are 3, 3, 3, 5, 5, and 7.'),
    concepts: { total: { depends_on: [], description: paired('Add the source values'), evidence_keywords: paired([]),
      numeric_validation: { expected: 26, tolerance: 0, required_keywords: paired(['sum', 'total']) },
      formula_explanation: paired('3+3+3+5+5+7=26') } } };
  const generic = { cart: own, session: { ...buildSessionAtBlockedConcept(own, 'total'), history: [] },
    activeStepId: 'total', studentMessage: 'Could we group the repeated numbers together?', locale: 'en' };
  const cases = [
    ['We have three 5s. What is 3+3?', generic],
    ['5 appears three times. What is 3+3?', generic],
    ['Nous avons trois 5. Combien font 3+3?', { ...generic, locale: 'fr' }],
    ['5 apparaît trois fois. Combien font 3+3?', { ...generic, locale: 'fr' }],
    ['We have 3 copies of 5. What is 3+3?', generic],
    ['Start with twenty 5s. What is 3+3?', generic],
    ["Absolutely! That's a smart approach. We can group the repeated numbers to make the calculation easier.\n\nWe have three 14s, four 15s, and three 18s.\n\nIf we add those together, what do we get?", context({ studentMessage: 'Could we group the repeated numbers together?' })],
  ];
  assert.deepEqual(cases.map(([reply, request]) => evaluateTutorReply(reply, request).failures.some(f => f.code === 'incorrect_source_grouping')), cases.map(() => true));
  for (const [reply, locale] of [
    ['We have three 3s and two 5s. If we add those together, what do we get?', 'en'],
    ['Nous avons trois 3 et deux 5. Quelle est la somme de ces valeurs?', 'fr'],
    ['Start with two 3s. What is 3+3?', 'en'],
    ['5 appears twice. What is 3+3?', 'en'],
    ['The two 5s appear twice. What is 3+3?', 'en'],
  ]) assert.equal(evaluateTutorReply(reply, { ...generic, locale }).allow, true, reply);
});

test('a valid repair can build on a learner narrated subtotal without false correction', () => {
  const session = context().session;
  const addQuestion = content => session.history.push({ role: 'assistant', content,
    teachingTask: bindTutorQuestion(cart, session, activeStepId, content) });
  addQuestion('What is 14+14+14?');
  session.history.push({ role: 'user', content: '14+14+14=42.' });
  addQuestion("Excellent! You've correctly calculated the sum of the 14s. Now, let's add the other numbers.\n\nWhat is 15 + 15 + 15 + 15 + 16?");
  const request = context({ session, studentMessage: 'Four 15s make 60, plus 16 makes 76.' });
  const repair = 'You are absolutely right! 60 + 16 = 76.\n\nNow, add that to the sum of the 14s. What is 42 + 76?';
  const result = evaluateTutorReply(repair, request);
  assert.equal(result.allow, true, JSON.stringify(result.failures));
  const wrong = evaluateTutorReply('You are absolutely right! 60 + 16 = 76.\n\nSo, the sum of all the values is 42 + 76 = 118.\n\nNow, to find the mean, we divide the total sum by the number of values in the data set. How many values are there in the list?', request);
  assert.equal(wrong.allow, false, 'a valid narrated subtotal cannot excuse a wrong whole-source claim');
});

test('authored method permission is declarative, relevant, and concept-name agnostic', () => {
  const makeShape = clarifications => ({
    concept_order: ['step_aurora'],
    concepts: {
      step_aurora: {
        description: { en: 'uses the rectangle area relationship to reason about width', fr: 'utilise la relation d’aire du rectangle pour raisonner sur la largeur' },
        formula_explanation: { en: 'Area = length × width.', fr: 'Aire = longueur × largeur.' },
        depends_on: [],
        prompt_boundary: { blocked_terms: { en: ['area', 'perimeter'], fr: ['aire', 'périmètre'] } },
      },
    },
    conversation_anchors: { clarification_responses: clarifications },
  });
  const authored = makeShape({ area: { en: 'Area measures the surface inside a shape.', fr: 'L’aire mesure la surface intérieure d’une figure.' } });
  authored.concepts.step_aurora.prompt_boundary.required_term_groups = {
    en: [['width'], ['rectangle']], fr: [['largeur'], ['rectangle']],
  };
  const session = { ...buildSessionAtBlockedConcept(authored, 'step_aurora'), history: [] };
  const before = JSON.stringify(session.conceptStates);
  assert.equal(evaluateTutorReply('How is area found?', { cart: authored, activeStepId: 'step_aurora', locale: 'en', studentMessage: 'I need help', session }).allow, true);
  for (const [locale, reply] of [
    ['en', 'With that in mind, could you describe how to find the area of this rectangle? What would you do first?'],
    ['fr', 'Pour avancer, peux-tu expliquer comment calculer l’aire de ce rectangle ? Quelle est la première étape ?'],
    ['en', 'How do you find area? What is the first step?'],
  ]) assert.equal(evaluateTutorReply(reply, { cart: authored, activeStepId: 'step_aurora', locale, studentMessage: 'I need help', session }).allow, true, reply);
  for (const [locale, reply] of [
    ['en', 'Calculate the perimeter, then could you describe how to find the area of this rectangle? What would you do first?'],
    ['en', 'What is the perimeter, and can you explain how to find area?'],
    ['en', 'Can you explain how to find the area and then calculate its value?'],
    ['en', 'How do you find the area? What is the first step to calculate the perimeter?'],
    ['en', 'How do you find the area? What area do you get?'],
    ['en', 'What is the first step?'],
    ['en', 'Perimeter first; could you explain how to calculate the area of this rectangle?'],
    ['en', 'Area is found by solving for the perimeter.'],
    ['fr', 'Peux-tu expliquer comment calculer l’aire de ce rectangle ? Fais ensuite le périmètre.'],
    ['fr', 'L’aire se calcule en déterminant le périmètre.'],
    ['fr', 'Calcule le périmètre, puis peux-tu expliquer comment calculer l’aire de ce rectangle ?'],
    ['fr', 'Comment calcule-t-on l’aire ? Quelle est la première étape pour calculer le périmètre ?'],
  ]) assert.equal(evaluateTutorReply(reply, { cart: authored, activeStepId: 'step_aurora', locale, studentMessage: 'I need help', session }).allow, false, reply);
  assert.equal(evaluateTutorReply('Comment calcule-t-on l’aire?', { cart: authored, activeStepId: 'step_aurora', locale: 'fr', studentMessage: 'J’ai besoin d’aide', session }).allow, true);
  assert.equal(evaluateTutorReply('Nous allons voir comment calculer l’aire. Comment calcule-t-on l’aire?', { cart: authored, activeStepId: 'step_aurora', locale: 'fr', studentMessage: 'J’ai besoin d’aide', session }).allow, true);
  assert.equal(evaluateTutorReply("Now, let's think about area. What is the rectangle width?", { cart: authored, activeStepId: 'step_aurora', locale: 'en', studentMessage: 'I need help', session }).allow, true);
  for (const [locale, text] of [
    ['en', "Now, let's work on the area. What is the rectangle width?"],
    ['en', "Let's focus on area. What is the rectangle width?"],
    ['fr', 'Maintenant, travaillons sur l’aire. Quelle est la largeur du rectangle ?'],
    ['fr', 'Nous allons travailler sur l’aire. Quelle est la largeur du rectangle ?'],
    ['fr', 'Passons à l’aire. Quelle est la largeur du rectangle ?'],
    ['fr', 'Maintenant, nous allons passer à l’aire. Quelle est la largeur du rectangle ?'],
    ['en', "Let's move on to the area. What is the rectangle width?"],
  ]) {
    const options = { cart: authored, activeStepId: 'step_aurora', locale, studentMessage: locale === 'fr' ? 'Aide-moi' : 'Help me', session };
    assert.equal(evaluateTutorReply(text, options).allow, true, text);
    assert.equal(evaluateTutorReply(text.replace(/area/g, 'perimeter').replace(/l’aire/g, 'le périmètre'), options).allow, false, `unrelated goal remains blocked: ${text}`);
  }
  assert.equal(evaluateTutorReply('Maintenant, réfléchissons à l’aire. Quelle est la largeur du rectangle?', { cart: authored, activeStepId: 'step_aurora', locale: 'fr', studentMessage: 'J’ai besoin d’aide', session }).allow, true);
  assert.equal(evaluateTutorReply('We need the rectangle width to find the area. What is the rectangle width?', { cart: authored, activeStepId: 'step_aurora', locale: 'en', studentMessage: 'I need help', session }).allow, true);
  assert.equal(evaluateTutorReply('Nous avons besoin de la largeur du rectangle pour calculer l’aire. Quelle est la largeur du rectangle?', { cart: authored, activeStepId: 'step_aurora', locale: 'fr', studentMessage: 'J’ai besoin d’aide', session }).allow, true);
  assert.equal(evaluateTutorReply('We need the rectangle width to find the perimeter. What is the rectangle width?', { cart: authored, activeStepId: 'step_aurora', locale: 'en', studentMessage: 'I need help', session }).allow, false);
  for (const [locale, goal, dependency, question] of [
    ['en', "Let's move on to calculating the area.", 'To do that, we need to find the rectangle width.', 'What is the rectangle width?'],
    ['en', 'We will determine the area.', 'For that, we must find the width.', 'What is the rectangle width?'],
    ['en', "Let us go on to finding area.", 'To do that, first find the width.', 'What is the rectangle width?'],
    ['fr', 'Nous allons calculer l’aire.', 'Pour cela, nous devons trouver la largeur.', 'Quelle est la largeur du rectangle ?'],
    ['fr', 'On va déterminer l’aire.', 'Pour ce faire, il faut trouver la largeur.', 'Quelle est la largeur du rectangle ?'],
  ]) {
    const options = { cart: authored, activeStepId: 'step_aurora', locale, studentMessage: 'Help me', session };
    const reply = `${goal} ${dependency} ${question}`;
    assert.equal(evaluateTutorReply(reply, options).allow, true, reply);
    assert.equal(evaluateTutorReply(reply.replace(/area/g, '**area**').replace(/l’aire/g, 'l’**aire**'), options).allow, true, 'ordinary emphasis preserves goal meaning');
    assert.equal(evaluateTutorReply(`${goal} ${question}`, options).allow, /(?:move|go) on to/u.test(goal),
      'a closed transition is orientation; an otherwise direct assignment needs its explicit prerequisite');
    assert.equal(evaluateTutorReply(reply.replace(/area/g, 'perimeter').replace(/l’aire/g, 'le périmètre'), options).allow, false, 'the goal must be relevant and authored');
    assert.equal(evaluateTutorReply(`${reply} ${locale === 'fr' ? 'Quelle est l’aire ?' : 'What is the area?'}`, options).allow, false, 'additional result request remains visible');
    assert.equal(evaluateTutorReply(reply.replace(dependency, locale === 'fr' ? 'Pour cela, il faut trouver le périmètre.' : 'To do that, we need to find the perimeter.'), options).allow, false, 'the prerequisite itself must stay within the active task');
  }
  assert.equal(evaluateTutorReply("Let's move on. What is the rectangle width?", { cart: authored, activeStepId: 'step_aurora', locale: 'en', session }).allow, true, 'framing does not make an otherwise focused reply empty');
  assert.equal(evaluateTutorReply("Let's move on.", { cart: authored, activeStepId: 'step_aurora', locale: 'en', session }).allow, false, 'a stock phrase alone is still not teaching');
  assert.equal(JSON.stringify(session.conceptStates), before, 'method teaching must not mutate graph state');
  assert.equal(evaluateTutorReply('Calculate the area. What value do you get?', { cart: authored, activeStepId: 'step_aurora', locale: 'en', studentMessage: 'I need help', session }).allow, false);
  const undeclared = makeShape({ perimeter: { en: 'Perimeter is distance around a shape.', fr: 'Le périmètre est la distance autour d’une figure.' } });
  assert.equal(evaluateTutorReply('How is area found?', { cart: undeclared, activeStepId: 'step_aurora', locale: 'en', studentMessage: 'I need help', session: { ...buildSessionAtBlockedConcept(undeclared, 'step_aurora'), history: [] } }).allow, false, 'context alone cannot authorize an undeclared teaching topic');
  const competing = makeShape({
    area: { en: 'Area measures the surface inside a shape.', fr: 'L’aire mesure la surface intérieure d’une figure.' },
    perimeter: { en: 'Perimeter is distance around a shape.', fr: 'Le périmètre est la distance autour d’une figure.' },
  });
  competing.concepts.step_aurora.prompt_boundary.required_term_groups = {
    en: [['width'], ['rectangle']], fr: [['largeur'], ['rectangle']],
  };
  competing.concepts.step_aurora.prompt_boundary.blocked_terms = {
    en: ['area', 'perimeter'], fr: ['aire', 'périmètre'],
  };
  const competingSession = { ...buildSessionAtBlockedConcept(competing, 'step_aurora'), history: [] };
  assert.equal(evaluateTutorReply("Now, let's think about perimeter. What is the rectangle width?", { cart: competing, activeStepId: 'step_aurora', locale: 'en', studentMessage: 'I need help', session: competingSession }).allow, false, 'an unrelated authored topic cannot borrow the active purpose waiver');
});

test('verbal arithmetic can ground help without spelling the full expression', () => {
  for (const text of [
    'Adding means combining amounts. Start at 10 and count on 12. Where do you land?',
    'Add 10 to the next amount. What does adding mean here?',
  ]) assert.equal(evaluateTutorReply(text, context()).allow, true, text);
  for (const text of [
    'Subtract 12 from 10. What does this tell us about the values?',
    'Multiply 10 by 12. What does this tell us about the values?',
    'Adding means combining amounts. What is 18 + 18?',
  ]) assert.equal(evaluateTutorReply(text, context()).allow, false, text);

  const weighted = JSON.parse(readFileSync(new URL('../data/cartridges/sec3/s3q13_weighted_average.json', import.meta.url)));
  const weightedContext = context({ cart: weighted, activeStepId: 'solves_for_unknown', session: { ...buildSessionAtBlockedConcept(weighted, 'solves_for_unknown'), history: [] } });
  const useful = 'In 53.7 + 0.25x = 74, we need the unknown term alone. What operation removes 53.7 from the left side?';
  assert.equal(evaluateTutorReply(useful, weightedContext).allow, true, useful);
  assert.equal(evaluateTutorReply('Multiply 53.7 by 74. What does that do to the equation?', weightedContext).allow, false);
  assert.equal(evaluateTutorReply('Add 10 to the next value. What does the mean mean?', context()).allow, true, 'a relevant method question is not a request for the downstream value');
  assert.equal(evaluateTutorReply('Add 10 to the next value. What is the numerical mean?', context()).allow, false, 'an actual downstream-value request remains protected');
});

test('an explicit request naming the selected expression may receive an operator explanation', () => {
  const comparison = 'checks_mean_median';
  const session = { ...buildSessionAtBlockedConcept(cart, comparison), history: [] };
  const request = context({ activeStepId: comparison, session, studentMessage: 'What does 234 / 15 mean?' });
  const text = 'Division means sharing a total into equal groups. What do those groups represent?';
  assert.equal(evaluateTutorReply(text, request).allow, true);
  assert.equal(evaluateTutorReply(text, { ...request, studentMessage: 'WHAT?' }).allow, false, 'generic help is not an explicit expression request');
  assert.equal(evaluateTutorReply('Subtraction means taking away. What do those values represent?', request).allow, false);
});

test('French support preserves verbal grounding, definitions, and negative or deferred references', () => {
  const french = context({ locale: 'fr', studentMessage: 'Je ne comprends pas' });
  for (const text of [
    'Additionner signifie réunir les quantités. Ajoute 10 au nombre suivant. Que fais-tu?',
    'Nous ne cherchons pas l’étendue. Additionner signifie réunir les quantités. Combien font 10 + 12?',
    'Nous trouverons l’étendue plus tard. Combien font 10 + 12?',
  ]) assert.equal(evaluateTutorReply(text, french).allow, true, text);
  for (const text of [
    'Nous cherchons l’étendue. Combien font 10 + 12?',
    'Notre objectif est l’étendue. Combien font 10 + 12?',
    'Soustrais 12 de 10. Que donnent ces valeurs?',
  ]) assert.equal(evaluateTutorReply(text, french).allow, false, text);
  const studentMessage = 'Explique le mode';
  assert.equal(evaluateTutorReply(findDirectClarificationReply(cart, studentMessage, 'fr').reply, { ...french, studentMessage }).allow, true);
});

test('normal progression rejects the observed range topic-setting reply', () => {
  const reply = "Excellent! You've correctly identified the **mode** as 15. Now, let's think about the **range** of the data. What is the difference between the largest and smallest values in the set?";
  const result = evaluateTutorReply(reply, context({ studentMessage: 'The mode is 15.', requireActiveQuestion: true }));
  assert.equal(result.allow, false, JSON.stringify(result));
  assert.ok(result.failures.some(failure => failure.code === 'premature_downstream_prompt'));
});

test('normal progression rejects the observed IQR topic-setting reply after valid alternative work', () => {
  const reply = "That's a very good observation! Now, let's consider the **interquartile range (IQR)**. What are the first and third quartiles of this data set?";
  const result = evaluateTutorReply(reply, context({ studentMessage: 'The range is 20 minus 10 = 10.', requireActiveQuestion: true }));
  assert.equal(result.allow, false, JSON.stringify(result));
  assert.ok(result.failures.some(failure => failure.code === 'premature_downstream_prompt'));
});

test('English collective directives announce a blocked topic regardless of their verb', () => {
  const normal = context({ studentMessage: 'The mode is 15.' });
  for (const directive of [
    "Let's think about the range.",
    'Let’s consider the interquartile range.',
    'Let us examine the range.',
    'Now, let us explore the median.',
    'Let us briefly discuss the quartile.',
  ]) {
    const result = evaluateTutorReply(`${directive} What does the data tell us?`, normal);
    assert.equal(result.allow, false, `${directive}: ${JSON.stringify(result)}`);
    assert.ok(result.failures.some(failure => failure.code === 'premature_downstream_prompt'));
  }
});

test('French collective directives announce a blocked topic across explicit grammatical forms', () => {
  const normal = context({ studentMessage: 'Le mode est 15.', locale: 'fr' });
  for (const directive of [
    'Nous allons examiner l’étendue.',
    'Nous pouvons réfléchir à la médiane.',
    'Nous devons discuter du quartile.',
    'On va explorer l’étendue.',
    'On peut examiner l’écart interquartile.',
    'On doit réfléchir à la moyenne.',
    'Allons examiner l’étendue.',
  ]) {
    const result = evaluateTutorReply(`${directive} Que disent les données?`, normal);
    assert.equal(result.allow, false, `${directive}: ${JSON.stringify(result)}`);
    assert.ok(result.failures.some(failure => failure.code === 'premature_downstream_prompt'));
  }
});

test('normal collective teaching preserves earned acknowledgements, purpose, negation, and deferral', () => {
  const normal = context({ studentMessage: 'The mode is 15.' });
  for (const reply of [
    "Excellent! You've correctly identified the mode as 15. Let us work on the sum. What is the sum of the values?",
    "To find the mean, let's first add the values. What sum do you get?",
    "Let's not examine the range. What is the sum of the values?",
    'Let us examine the range later. What is the sum of the values?',
  ]) assert.equal(evaluateTutorReply(reply, normal).allow, true, reply);
  const french = { ...normal, studentMessage: 'Le mode est 15.', locale: 'fr' };
  for (const reply of [
    'Tu as correctement identifié le mode. Nous allons établir la somme. Quelle est la somme des valeurs?',
    'Pour calculer la moyenne, nous allons établir la somme. Quelle est la somme des valeurs?',
    'Nous n’allons pas examiner l’étendue. Quelle est la somme des valeurs?',
    'Nous allons examiner l’étendue plus tard. Quelle est la somme des valeurs?',
  ]) assert.equal(evaluateTutorReply(reply, french).allow, true, reply);
  for (const [locale, studentMessage] of [['en', 'What is range?'], ['fr', 'Explique le mode']]) {
    const authored = findDirectClarificationReply(cart, studentMessage, locale);
    assert.equal(evaluateTutorReply(authored.reply, context({ studentMessage, locale })).allow, true);
  }
});

// Known unresolved boundary: a standalone extrema question with no authored
// blocked-topic term can still pass normal focus through generic data vocabulary.
// These directive regressions do not qualify general semantic task recognition.

const rational = JSON.parse(readFileSync(new URL('../data/cartridges/sec4/s4q05_rational_expression.json', import.meta.url)));
const cosine = JSON.parse(readFileSync(new URL('../data/cartridges/sec4/s4q11_cosine_law.json', import.meta.url)));
const rationalEquation = JSON.parse(readFileSync(new URL('../data/cartridges/sec4/s4q24_rational_equation.json', import.meta.url)));
const at = (cart, activeStepId, studentMessage) => context({
  cart, activeStepId, studentMessage, requireActiveQuestion: true,
  session: { ...buildSessionAtBlockedConcept(cart, activeStepId), history: [] },
});

test('authored factoring operations and the complete factorization are both legitimate normal teaching', () => {
  const id = 'factors_second_denominator';
  assert.match(rational.concepts[id].formula_explanation.en, /find two numbers that multiply to 5×\(-8\) = -40 and add to 6/);
  const request = at(rational, id, 'The leading coefficient is 5.');
  const before = JSON.stringify(request.session.conceptStates);
  for (const reply of [
    'For 5x² + 6x - 8, which two numbers multiply to -40 and add to 6?',
    'What is the complete factored form of 5x² + 6x - 8?',
  ]) assert.equal(evaluateTutorReply(reply, request).allow, true, reply);
  assert.equal(JSON.stringify(request.session.conceptStates), before, 'teaching permission must not award mastery');
});

test('authored cosine isolation permits a useful operation or a complete result question', () => {
  assert.match(cosine.concepts.isolates_cos_a.formula_explanation.en, /81 − 274 = −193/);
  const request = at(cosine, 'isolates_cos_a', '81 = 274 - 210cos(A)');
  for (const reply of [
    'What operation can you use to isolate cos(A) in 81 = 274 - 210cos(A)?',
    'What value do you obtain for cos(A) from 81 = 274 - 210cos(A)?',
  ]) assert.equal(evaluateTutorReply(reply, request).allow, true, reply);
});

test('authored cancellation permits identifying factors before demanding the remaining expression', () => {
  assert.match(rational.concepts.cancels_common_factors.formula_explanation.en, /Look for matching binomials/);
  const request = at(rational, 'cancels_common_factors', 'The denominator factors as (x+2)(5x-4).');
  for (const reply of [
    'Which common factors can be canceled from the numerator and denominator?',
    'Can you identify a common factor in the numerator and denominator?',
    'Which common factors cancel, and what remaining fraction is left?',
  ]) assert.equal(evaluateTutorReply(reply, request).allow, true, reply);
});

test('authored cosine side assignments are useful before the substituted equation is demonstrated', () => {
  assert.match(cosine.concepts.writes_cosine_law.formula_explanation.en, /b\/c order does not matter/);
  assert.match(cosine.concepts.substitutes_values.formula_explanation.en, /Use a = 9 m and the other sides 7 m and 15 m/);
  for (const id of ['writes_cosine_law', 'substitutes_values']) {
    const request = at(cosine, id, 'The target angle is BAC.');
    const result = evaluateTutorReply('For angle BAC, what are the values of sides b and c?', request);
    assert.equal(result.allow, true, `${id}: ${JSON.stringify(result.failures)}`);
  }
});

test('authored rational simplification permits the cancellation operation without a full-fraction demand', () => {
  assert.match(rationalEquation.concepts.simplifies_b.formula_explanation.en, /cancel one x/);
  const request = at(rationalEquation, 'simplifies_b', 'The denominator is x²(3x+4).');
  for (const reply of [
    'What common factor can you cancel from the numerator and denominator of B?',
    'What is B as one simplified factored fraction?',
  ]) assert.equal(evaluateTutorReply(reply, request).allow, true, reply);
});

test('flexible granularity retains earned-work, wrong-math, downstream, and disclosure protections', () => {
  const cases = [
    [at(cosine, 'isolates_cos_a', '81 = 274 - 210cos(A)'), 'In the cosine law equation, which side length should be squared and used as a²?', 'completed_cosine_setup_prompt'],
    [at(cosine, 'isolates_cos_a', '81 = 274 - 210cos(A)'), '274 - 81 = 200. What value do you obtain for cos(A)?', 'student_contract_bad_arithmetic'],
    [at(rational, 'factors_second_denominator', 'The leading coefficient is 5.'), 'The expression factors as (x+2)(5x-4). What do you do next?', 'blocked_active_step_answer_reveal'],
    [at(rational, 'factors_second_denominator', 'The leading coefficient is 5.'), 'Which common factors cancel?', 'premature_cancellation_prompt'],
    [at(rational, 'cancels_common_factors', 'The denominator factors as (x+2)(5x-4).'), 'Is that really a factorization of 5x² + 6x - 8?', 'completed_factoring_prompt'],
    [at(rational, 'cancels_common_factors', 'The denominator factors as (x+2)(5x-4).'), 'The simplified expression is indeed 1/(3x+1). What do you do next?', 'tutor_teaches_misconception'],
    [at(rationalEquation, 'simplifies_b', 'The denominator is x²(3x+4).'), 'What is the product A × B?', 'premature_downstream_rational_prompt'],
  ];
  for (const [request, reply, expectedCode] of cases) {
    const result = evaluateTutorReply(reply, request);
    assert.equal(result.allow, false, reply);
    assert.ok(result.failures.some(failure => failure.code === expectedCode), `${reply}: ${JSON.stringify(result.failures)}`);
  }
});

test('inverse cosine still protects its earned input while allowing the new angle operation', () => {
  assert.deepEqual(cosine.concepts.applies_inverse_cosine.depends_on, ['isolates_cos_a']);
  assert.match(cosine.concepts.isolates_cos_a.formula_explanation.en, /193\/210 ≈ 0.919/);
  const request = at(cosine, 'applies_inverse_cosine', 'cos(A) = 193/210');
  const repeated = evaluateTutorReply('What is 193 divided by 210?', request);
  assert.ok(repeated.failures.some(failure => failure.code === 'inverse_cosine_microstep_prompt'));
  assert.equal(evaluateTutorReply('Apply inverse cosine to the known value of cos(A). What angle A do you obtain?', request).allow, true);
});
