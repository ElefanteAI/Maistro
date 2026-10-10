#!/usr/bin/env node
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { evaluateTutorReply } from '../lib/tutor-math-guard.js';

const cart = JSON.parse(readFileSync(
  new URL('../data/cartridges/sec3/s3q01_statistics_distribution.json', import.meta.url), 'utf8',
));
const context = { cart, activeStepId: null, locale: 'en' };
// A tutor may restate a source-owned result only once the learner has earned
// that concept (see verify-future-result-disclosure.js: "already-earned result
// is not blocked"). Model that earned state instead of the no-session context,
// which applies maximal future-step reveal protection.
const earnedSession = (...conceptIds) => ({
  conceptStates: Object.fromEntries(conceptIds.map(conceptId => [conceptId, 'LIT'])),
});
const cases = [
  {
    name: 'rejects an internally correct calculation that substitutes a number outside the source dataset',
    text: 'The range is the difference between the maximum and minimum values in the set, which is 1010 - 10 = 1000. Therefore, the range is not 10.',
    accepted: false,
    code: 'wrong_source_numeric_claim',
    activeStepId: 'checks_mean_median',
  },
  {
    name: 'preserves the source-correct range explanation',
    text: 'Range = maximum − minimum = 20 − 10 = 10. Statement D says range is 10. That is true.',
    accepted: true,
    session: earnedSession('checks_range'),
  },
  {
    name: 'rejects correct range result computed from the wrong source operands',
    text: 'The range is 18 - 8 = 10.',
    accepted: false,
    code: 'wrong_source_numeric_claim',
  },
  {
    name: 'preserves a valid smaller interquartile-range calculation',
    text: 'For the interquartile range, 18 - 14 = 4.',
    accepted: true,
  },
  {
    name: 'preserves the complete source explanation for the mean-median comparison',
    text: 'Mean = sum ÷ count = 234 ÷ 15 = 15.6. The ordered list has 15 values, so its middle (8th) value is 15. Since 15.6 ≠ 15, statement B is false.',
    accepted: true,
    activeStepId: 'checks_mean_median',
  },
  {
    name: 'rejects a false asserted relation between correctly named source quantities',
    text: 'The mean is 15.6 and the median is 15. They are equal.',
    accepted: false,
    code: 'wrong_source_numeric_claim',
    activeStepId: 'checks_mean_median',
  },
  {
    name: 'preserves the correct asserted relation between source quantities',
    text: 'The mean is 15.6 and the median is 15. They are different.',
    accepted: true,
    activeStepId: 'checks_mean_median',
    session: earnedSession('checks_mean_median'),
  },
  {
    name: 'preserves a valid mean calculation in the same dataset context',
    text: 'The mean is 234 divided by 15, which equals 15.6.',
    accepted: true,
    session: earnedSession('computes_mean_sum'),
  },
  {
    name: 'preserves neutral quotation of the incorrect learner calculation',
    text: 'You wrote, “The range is 1010 - 10 = 1000.” Let’s compare it with the largest and smallest values in the data set.',
    accepted: true,
  },
  {
    name: 'preserves unquoted neutral attribution of the learner calculation',
    text: 'You wrote that the range was 1010 - 10 = 1000. Let’s compare it with the source values.',
    accepted: true,
  },
  {
    name: 'does not let positive tutor endorsement hide inside learner attribution',
    text: 'You wrote that the range was 1010 - 10 = 1000, and that is correct.',
    accepted: false,
    code: 'wrong_source_numeric_claim',
  },
];

for (const item of cases) {
  const result = evaluateTutorReply(item.text, {
    ...context,
    activeStepId: item.activeStepId ?? null,
    session: item.session,
  });
  if (item.accepted) {
    assert.equal(result.allow, true, `${item.name}; failures: ${JSON.stringify(result.failures)}`);
  } else {
    assert.equal(result.allow, false, `${item.name}; guard unexpectedly allowed it`);
    assert.ok(result.failures.some(failure => failure.code === item.code),
      `${item.name}; missing ${item.code}: ${JSON.stringify(result.failures)}`);
  }
  console.log(`PASS ${item.name}`);
}

const transferredCart = {
  question_type: 'practice',
  concepts: {
    arbitrary_spread_task: {
      evidence_validations: [{ type: 'arithmetic_relation', operator: 'subtract',
        operands: [20, 10], result: 10, context_aliases: ['spread'] }],
    },
    arbitrary_comparison_task: {
      evidence_validations: [{ type: 'quantity_comparison',
        left: { aliases: ['mean'], expected: 15.6 },
        right: { aliases: ['median'], expected: 15 }, relation: 'not_equal' }],
    },
  },
};
const transferCases = [
  { name: 'applies the typed arithmetic declaration to an arbitrary concept id',
    text: 'The spread is 1010 - 10 = 1000.', accepted: false },
  { name: 'accepts the typed source operation on an arbitrary concept id',
    text: 'The spread is 20 - 10 = 10.', accepted: true },
  { name: 'applies the typed quantity comparison to an arbitrary concept id',
    text: 'The mean is 15.6 and the median is 15; they are the same.', accepted: false },
  { name: 'accepts the typed quantity comparison on an arbitrary concept id',
    text: 'The mean is 15.6 and the median is 15; they are different.', accepted: true },
];
for (const item of transferCases) {
  const result = evaluateTutorReply(item.text, { cart: transferredCart, locale: 'en' });
  assert.equal(result.allow, item.accepted,
    `${item.name}; failures: ${JSON.stringify(result.failures)}`);
  console.log(`PASS ${item.name}`);
}

console.log(`Typed source claim guard: ${cases.length + transferCases.length} cases PASS`);
