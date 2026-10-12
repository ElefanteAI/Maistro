#!/usr/bin/env node
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { buildSessionAtBlockedConcept } from '../lib/session-fixture.js';
import { buildTutorGuardRepairPrompt, buildTutorPrompt } from '../lib/tutor-prompt.js';
import { evaluateTutorReply } from '../lib/tutor-math-guard.js';
import { applyOrchestratorAdvancement } from '../lib/concept-evaluator.js';
import { safeFinalContractFallback } from '../lib/session-orchestrator.js';

const cart = JSON.parse(readFileSync(new URL('../data/cartridges/sec3/s3q01_statistics_distribution.json', import.meta.url)));
const sum = 'computes_mean_sum';
const matcherArray = '[234 by 15 / 234 ÷ 15]';

test('prompt construction removes raw matcher alternatives from all interpolated context', () => {
  const contaminated = structuredClone(cart);
  contaminated.problem_text.en += ` ${matcherArray}`;
  contaminated.concepts[sum].prompt_boundary.required_term_groups.en = [[matcherArray]];
  const prompt = buildTutorPrompt(contaminated, buildSessionAtBlockedConcept(cart, sum), 'en', sum);
  const repair = buildTutorGuardRepairPrompt({
    activeStepId: sum,
    contextPrompt: `Context ${matcherArray}`,
    rejectedReply: `Draft ${matcherArray}`,
    focusTermGroups: [[matcherArray]],
  });

  assert.doesNotMatch(prompt, /\[234 by 15 \/ 234 ÷ 15\]/);
  assert.doesNotMatch(repair, /\[234 by 15 \/ 234 ÷ 15\]/);
});

test('a source-grounded partial addition stays inside the active sum step', () => {
  const result = evaluateTutorReply(
    'To find the mean, we need the sum first. Add 10 + 12 + 14 + 14 + 14. What is that sum?',
    {
      cart,
      activeStepId: sum,
      session: buildSessionAtBlockedConcept(cart, sum),
      studentMessage: 'Could we add the first five numbers first?',
      locale: 'en',
    },
  );

  assert.equal(result.allow, true, JSON.stringify(result, null, 2));
  assert.ok(!result.failures.some(failure => failure.code === 'premature_downstream_prompt'));
});

test('echoing the tutor-supplied total does not advance the concept graph', () => {
  const session = buildSessionAtBlockedConcept(cart, sum);
  session.history ||= [];
  session.history.push({ role: 'assistant', content: 'The total of the 15 values is 234. What result did you get?' });
  session.history.push({ role: 'user', content: 'What does total mean?' });
  session.history.push({ role: 'assistant', content: 'A total is the result of combining the values.' });
  session.history.push({ role: 'user', content: 'So I add the data values?' });
  session.history.push({ role: 'assistant', content: 'Yes, addition combines the data values into a total.' });
  const before = structuredClone(session.conceptStates);

  applyOrchestratorAdvancement({
    cart,
    session,
    message: '234',
    activeStepId: sum,
    studentMove: { class: 'productive' },
    locale: 'en',
  });

  assert.equal(session.conceptStates[sum], 'BLOCKED');
  assert.deepEqual(session.conceptStates, before);
});

test('a thrown local fallback becomes a supportive student prompt', () => {
  const emptyCart = { concept_order: [], concepts: {} };
  const session = { conceptStates: {}, history: [] };
  const reply = safeFinalContractFallback(
    'en',
    true,
    () => { throw new Error('private fallback exception'); },
    emptyCart,
    session,
    'I need help',
  );

  assert.match(reply, /can't verify a reply right now/i);
  assert.match(reply, /what part of this calculation/i);
  assert.doesNotMatch(reply, /private fallback exception|stack|error/i);

  const frenchReply = safeFinalContractFallback(
    'fr', true, () => { throw new Error('private fallback exception'); }, emptyCart, session, 'J’ai besoin d’aide',
  );
  assert.match(frenchReply, /Quelle partie du calcul/i);
});
