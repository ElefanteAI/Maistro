#!/usr/bin/env node
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { neutralizeDesyncPraise } from '../lib/session-metrics.js';

const clean = reply => neutralizeDesyncPraise(reply, 0, false, false);

test('degree modifiers do not disguise unsupported correctness praise', () => {
  for (const claim of ['You are absolutely right!', 'You are entirely correct!', 'That is completely right!']) {
    assert.equal(clean(`${claim} Adding combines quantities. What is 8 + 9?`),
      'Adding combines quantities. What is 8 + 9?');
  }
  assert.equal(clean('Tu as tout à fait raison! Additionner réunit les quantités. Quel est le total?'),
    'Additionner réunit les quantités. Quel est le total?');
  assert.equal(clean('You are not quite right. What is 8 + 9?'), 'You are not quite right. What is 8 + 9?');
  assert.equal(clean("That's a very good start! You've correctly calculated the sum of the values. To find the mean, divide the sum by the count. How many values are there?"),
    'To find the mean, divide the sum by the count. How many values are there?');
  assert.equal(clean('C’est un très bon début! Additionner réunit les quantités. Quel est le total?'),
    'Additionner réunit les quantités. Quel est le total?');
  assert.equal(clean('Good question! Which entries do you mean?'), 'Good question! Which entries do you mean?');
});

test('unsupported praise does not erase the explanation and smaller task', () => {
  assert.equal(
    clean('Great work! The mean is the total divided by the count. Try a smaller group first. What is 10 + 12?'),
    'The mean is the total divided by the count. Try a smaller group first. What is 10 + 12?',
  );
});

test('decimal points in explanations and questions are not sentence boundaries', () => {
  assert.equal(
    clean('Perfect! Subtract 0.25 from both sides. What is 10 - 0.25?'),
    'Subtract 0.25 from both sides. What is 10 - 0.25?',
  );
  assert.equal(clean('Parfait! Multiplie 0,25 par la note. Que signifie 0,25x?'), 'Multiplie 0,25 par la note. Que signifie 0,25x?');
  assert.equal(clean('Perfect! .25 means one quarter. What is 10 - .25?'), '.25 means one quarter. What is 10 - .25?');
});

test('a false mathematical progress statement is removed whole, never rewritten as accepted work', () => {
  const output = clean('You correctly found 246. Add the first two data values. What is 10 + 12?');
  assert.equal(output, 'Add the first two data values. What is 10 + 12?');
  assert.doesNotMatch(output, /246|you found/i);
  assert.equal(clean('Exactly, the sum is 246. Check the first group. What is 10 + 12?'), 'Check the first group. What is 10 + 12?');
  assert.equal(clean('You correctly found\n246. Check the first group. What is 10 + 12?'), 'Check the first group. What is 10 + 12?');
});

test('a separate supporting clause survives after an unsupported claim', () => {
  assert.equal(clean('You correctly found 246; add the first two values. What is 10 + 12?'), 'add the first two values. What is 10 + 12?');
  assert.equal(clean('Great work, what is 10 - 0.25?'), 'what is 10 - 0.25?');
});

test('markup around praise does not leave broken markup on retained explanation', () => {
  assert.equal(clean('**Excellent work!** Divide the total by the count. What is 234 ÷ 15?'), 'Divide the total by the count. What is 234 ÷ 15?');
});

test('neutral mathematical language and diagnostic checks remain intact', () => {
  const explanation = 'There are exactly 15 values. A perfect square has an integer square root. You correctly checked whether the candidate fits. What exactly does the count represent?';
  assert.equal(clean(`Great work! ${explanation}`), explanation);
});

test('previous false-progress regressions remain neutralized', () => {
  assert.equal(clean("You've correctly combined the x² terms: 160x².\n\nWhat comes next?"), 'What comes next?');
  assert.equal(clean("You've correctly distributed the constant term. Now combine the terms: What is the sum?"), 'Now combine the terms: What is the sum?');
  assert.equal(clean("You're being careful! You've added the x² terms correctly. Now, did we miss another term?"), 'Now, did we miss another term?');
  assert.equal(clean("Parfait! Quelle est l'étape suivante?"), "Quelle est l'étape suivante?");
});

test('French unsupported mathematical claim does not lose the following explanation', () => {
  assert.equal(clean('Tu as raison, la somme est 246. Additionne les deux premières valeurs. Combien font 10 + 12?'), 'Additionne les deux premières valeurs. Combien font 10 + 12?');
});

test('praise alone returns no usable reply instead of restoring the false claim', () => {
  assert.equal(clean('Perfect!'), '');
  assert.equal(clean('You correctly found 246.'), '');
});

test('validated partial evidence, graph advancement and completion preserve original text', () => {
  const reply = 'You correctly found 16.4. What is the next weighted term?';
  assert.equal(neutralizeDesyncPraise(reply, 0, false, true), reply);
  assert.equal(neutralizeDesyncPraise(reply, 1, false, false), reply);
  assert.equal(neutralizeDesyncPraise(reply, 0, true, false), reply);
});
