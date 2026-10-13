#!/usr/bin/env node
/**
 * Shared turn-ownership gate. No provider or network: it proves that a
 * source-validated downstream numeric contradiction is kept unresolved, while
 * function setup and correct work remain ordinary evidence.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildInitialSession, buildSessionAtBlockedConcept } from '../lib/session-fixture.js';
import { findRelevantStepAttempt } from '../lib/step-attempt.js';
import { applyOrchestratorAdvancement } from '../lib/concept-evaluator.js';
import { classifyStudentMove } from '../lib/student-move-classifier.js';
import { conceptHasEvidence, findNumericMismatchFeedback } from '../lib/concept-evidence.js';
import { numericResultAssertionStatus } from '../lib/numeric-result-evidence.js';
import { requiredNumericContextMatches } from '../lib/numeric-mismatch-policy.js';
import { hasFalseNumericEquality } from '../lib/algebraic-equivalence.js';
import { evaluateTutorReply } from '../lib/tutor-math-guard.js';

const load = file => JSON.parse(readFileSync(file, 'utf8'));
const tank = load('data/cartridges/sec3/s3q15_water_tank.json');
const geometry = load('data/cartridges/sec4/s4q17_trapezoid_area.json');
const algebra = load('data/cartridges/sec3/s3q02_polynomial_expansion.json');
const statistics = load('data/cartridges/sec3/s3q01_statistics_distribution.json');
let checks = 0;
const check = (name, fn) => { fn(); checks += 1; console.log(`  ok  ${name}`); };

const initialTank = buildInitialSession(tank);

check('elliptical remaining-water claim is owned before its derived time answer', () => {
  const mixed = 'In 6 hours just 10 liters is gone. So remaining is 15,000 − 10 = 14,990 liters. Then 14,990 ÷ 10 = 1,499 more hours.';
  assert.equal(findRelevantStepAttempt(tank, initialTank, mixed, 'en', 'understands_situation').conceptId,
    'finds_water_at_6h');
  assert.equal(findRelevantStepAttempt(tank, initialTank, 'The remaining time is 1,499 hours.', 'en',
    'understands_situation').conceptId, 'solves_remaining_time',
  'a time-only claim must not inherit the shorter water-quantity phrase');
});
check('already-demonstrated strategy does not own a later wrong expansion', () => {
  const session = buildSessionAtBlockedConcept(algebra, 'expands_first_square');
  const message = '(4x - 1)^2 = 16x^2 - 1; (3x - 2)^2 = 9x^2 - 4. None of the choices match my expansion. Where did the x^3 and x terms go?';
  const result = findRelevantStepAttempt(algebra, session, message, 'en', 'expands_first_square');
  assert.equal(result.conceptId, 'expands_first_square');
  assert.notEqual(result.attempt.level, 'complete',
    'an unrelated complete keyword match cannot certify the incorrect active expansion');
});
check('natural wrong liters claim belongs to its numeric owner', () => {
  const result = findRelevantStepAttempt(tank, initialTank, '60 liters are left', 'en', 'understands_situation');
  assert.equal(result.conceptId, 'finds_water_at_6h');
  assert.equal(result.attempt.level, 'misconception');
});

check('wrong arithmetic claim also belongs to its numeric owner', () => {
  const result = findRelevantStepAttempt(tank, initialTank, '15000 × 10 = 150000', 'en', 'understands_situation');
  assert.equal(result.conceptId, 'finds_water_at_6h');
  assert.equal(result.attempt.kind, 'numeric_mismatch');
});

check('opening tutor prompt cannot hide a downstream numeric mismatch', () => {
  const session = buildInitialSession(tank);
  session.history.push({
    role: 'assistant',
    content: 'Welcome! Let us start: What type of function models a constant rate of decrease?',
  });
  const result = findRelevantStepAttempt(
    tank, session, 'The tank takes 1500 hours total, so after 6 hours there are 4 hours left.',
    'en', 'understands_situation',
  );
  assert.ok(['finds_water_at_6h', 'solves_remaining_time'].includes(result.conceptId));
  assert.equal(result.attempt.level, 'misconception');
});

check('opening tutor prompt cannot hide an authored conceptual misconception', () => {
  const session = buildInitialSession(tank);
  session.history.push({
    role: 'assistant',
    content: 'Welcome! What type of function models a constant rate of decrease?',
  });
  const result = findRelevantStepAttempt(
    tank, session,
    'An exponential function, because a constant rate of decrease removes the same proportion each hour.',
    'en', 'understands_situation',
  );
  assert.equal(result.conceptId, 'understands_situation');
  assert.equal(result.attempt.level, 'misconception');
});

check('function notation remains setup, not a false numeric error', () => {
  const result = findRelevantStepAttempt(tank, initialTank, 'V(t) = 15000 - 10t', 'en', 'understands_situation');
  assert.equal(result.conceptId, 'understands_situation');
  assert.notEqual(result.attempt.level, 'misconception');
});

check('wrong work cannot light the active concept or close the lesson', () => {
  const session = buildInitialSession(tank);
  const result = applyOrchestratorAdvancement({
    cart: tank, session, message: '60 liters are left', locale: 'en',
    studentMove: classifyStudentMove('60 liters are left', 'en'),
    flags: session.orchestratorFlags, activeStepId: 'understands_situation',
  });
  assert.equal(session.openConcernPending, true);
  assert.equal(session.conceptStates.understands_situation, 'BLOCKED');
  assert.equal(result.graphDelta.length, 0);
});
check('correct prior-step work cannot leave a false next-step concern pending', () => {
  const session = buildInitialSession(statistics);
  const message = 'The mode tells us to count how many times each value appears and pick the most frequent value. Here 14 appears 3 times, but 15 appears 4 times, so A is false.';
  const attempt = findRelevantStepAttempt(statistics, session, message, 'en', 'checks_mode');
  assert.equal(attempt.conceptId, 'computes_mean_sum',
    'the generic attempt classifier may inspect the newly active concept');
  assert.equal(conceptHasEvidence(statistics.concepts.checks_mode, message, 'en', {
    cart: statistics, conceptId: 'checks_mode',
  }), true, 'the submitted work does demonstrate the original step');
  applyOrchestratorAdvancement({
    cart: statistics, session, message, locale: 'en',
    studentMove: classifyStudentMove(message, 'en'),
    flags: session.orchestratorFlags, activeStepId: 'checks_mode',
  });
  assert.equal(session.conceptStates.checks_mode, 'LIT');
  assert.equal(Boolean(session.openConcernPending), false,
    'a mismatch owned by a different post-advancement concept is not a learner dialogue concern');
});

check('correct active-step evidence cannot hide an explicitly wrong downstream numeric claim', () => {
  const session = buildInitialSession(statistics);
  const message = 'The mode tells us to count how many times each value appears and pick the most frequent value. Here 14 appears 3 times, but 15 appears 4 times, so A is false. The total sum is 999.';
  const attempt = findRelevantStepAttempt(statistics, session, message, 'en', 'checks_mode');
  assert.equal(attempt.conceptId, 'computes_mean_sum');
  assert.equal(attempt.attempt.kind, 'numeric_mismatch');
  assert.equal(requiredNumericContextMatches(attempt.node, message), true,
    'the wrong claim names the source-declared sum quantity');
  applyOrchestratorAdvancement({
    cart: statistics, session, message, locale: 'en',
    studentMove: classifyStudentMove(message, 'en'),
    flags: session.orchestratorFlags, activeStepId: 'checks_mode',
  });
  assert.equal(session.conceptStates.checks_mode, 'LIT');
  assert.equal(session.conceptStates.computes_mean_sum, 'BLOCKED');
  assert.equal(Boolean(session.openConcernPending), true,
    'correct mode evidence must not suppress a separate, explicitly wrong sum claim');
});

check('the same owner transfer works on an independent geometry cartridge', () => {
  const session = buildSessionAtBlockedConcept(geometry, 'finds_height');
  const result = findRelevantStepAttempt(
    geometry, session, '4(16/9) + 9 = 73/9', 'en', 'finds_height',
  );
  assert.equal(result.conceptId, 'finds_height');
  assert.equal(result.attempt.level, 'misconception');
});

check('a named correct result cannot hide a false arithmetic line in the same worked answer', () => {
  const message = '10 × 6 = 50. Water remaining = 15000 - 60 = 14940 L.';
  const node = tank.concepts.finds_water_at_6h;
  assert.equal(numericResultAssertionStatus(message, node, 'en'), 'contradicted');
  assert.equal(conceptHasEvidence(node, message, 'en', { cart: tank, conceptId: 'finds_water_at_6h' }), false);
  assert.equal(findRelevantStepAttempt(tank, initialTank, message, 'en', 'finds_water_at_6h').attempt.kind, 'numeric_mismatch');
});

check('a downstream arithmetic error does not revoke separately correct upstream work', () => {
  const message = 'BC ≈ 70.45 cm. DP = sqrt(5329 - 1217) ≈ 63.60 cm. BD = 63.60 - 34.89 ≈ 28.71 cm.';
  assert.equal(conceptHasEvidence(geometry.concepts.finds_bc_and_ab, message, 'en', {
    cart: geometry, conceptId: 'finds_bc_and_ab',
  }), true);
  assert.equal(conceptHasEvidence(geometry.concepts.finds_bd, message, 'en', {
    cart: geometry, conceptId: 'finds_bd',
  }), false);
});

const routeChallenge = 'So if I go my route, I get AB = 86 cos 55° ≈ 49.5 cm, then BD² = 49.5² + 73² − 2·49.5·73·cos 135° which gives BD ≈ 118.8 cm. Height h = 118.8 sin 45° ≈ 84.0 cm, and area ≈ 7,710 cm². Is that roughly right, or is there a trap in my Law of Cosines setup?';
check('a conditional route result is screened for contradiction without becoming mastery evidence', () => {
  const node = geometry.concepts.finds_bd;
  assert.equal(numericResultAssertionStatus(routeChallenge, node, 'en'), 'missing');
  assert.equal(numericResultAssertionStatus(routeChallenge, node, 'en', { diagnosticConditionalConclusion: true }), 'contradicted');
  assert.equal(conceptHasEvidence(node, routeChallenge, 'en', { cart: geometry, conceptId: 'finds_bd' }), false);
  assert.equal(numericResultAssertionStatus('If I used that route, I get BD ≈ 118.8 cm?', node, 'en', { diagnosticConditionalConclusion: true }), 'missing',
    'a value merely posed as a hypothetical is not a contradiction');
  assert.equal(numericResultAssertionStatus('If I go that route, I get "BD ≈ 118.8 cm".', node, 'en', { diagnosticConditionalConclusion: true }), 'missing',
    'quoted math is not adopted as the learner claim');
});

check('a wrong downstream result outranks a partial answer to the tutor previous prompt', () => {
  const session = buildInitialSession(geometry);
  session.history.push({ role: 'assistant', content: 'What would you like to compute first: AB, then BD, then h and the area?' });
  const result = findRelevantStepAttempt(geometry, session, routeChallenge, 'en', 'finds_bc_and_ab');
  assert.equal(result.conceptId, 'finds_bd');
  assert.equal(result.attempt.level, 'misconception');
  assert.equal(result.attempt.kind, 'numeric_mismatch');
  assert.ok(findNumericMismatchFeedback(geometry.concepts.finds_bd, routeChallenge, 'en', {
    cart: geometry, targetId: 'finds_bd',
  }));
});

const mixedMathAndQuestion = String.raw`So if I run the numbers: \(BC = 86 \sin 55^\circ \approx 70.4\) and \(AB = 86 \cos 55^\circ \approx 49.3\). In \(\triangle ABD\) with the Law of Cosines, \(73^2 = 49.3^2 + BD^2 - 2(49.3)(BD)\cos 135^\circ\) gives \(BD^2 + 69.7 BD - 2895 = 0\), so \(BD \approx 31.2\) and \(h = 31.2 \sin 45^\circ \approx 22.1\). Then area \(\approx \frac{90 + 70.4}{2} \cdot 22.1 \approx 1882\).

My question stands: you keep saying my path is sound but you also keep cautioning me about the height. Is there a reason the Law of Cosines could give a wrong BD here?`;
check('mixed LaTeX work after a conversational calculation preface keeps each owned result visible', () => {
  assert.equal(conceptHasEvidence(geometry.concepts.finds_bc_and_ab, mixedMathAndQuestion, 'en', {
    cart: geometry, conceptId: 'finds_bc_and_ab',
  }), true, 'correct BC work remains recognizable');
  assert.equal(conceptHasEvidence(geometry.concepts.finds_ab, mixedMathAndQuestion, 'en', {
    cart: geometry, conceptId: 'finds_ab',
  }), true, 'correct AB work remains recognizable');
  assert.equal(numericResultAssertionStatus(mixedMathAndQuestion, geometry.concepts.finds_bd, 'en'), 'contradicted',
    'the explicitly stated BD result is wrong even though the turn also asks a question');
  assert.equal(numericResultAssertionStatus(mixedMathAndQuestion, geometry.concepts.computes_area, 'en'), 'contradicted',
    'the named downstream area remains separately assessable');
  const result = findRelevantStepAttempt(geometry, buildInitialSession(geometry), mixedMathAndQuestion, 'en', 'finds_bc_and_ab');
  assert.equal(result.conceptId, 'finds_bd');
  assert.equal(result.attempt.kind, 'numeric_mismatch');
});

check('calculation framing transfers to the water-tank cartridge without treating a hypothetical as adopted work', () => {
  const node = tank.concepts.finds_water_at_6h;
  assert.equal(numericResultAssertionStatus(
    'If I run the numbers: water remaining = 14990 L. Six hours into draining.', node, 'en',
  ), 'contradicted');
  assert.equal(numericResultAssertionStatus(
    'If the water remaining is 14990 L after six hours, would that be right?', node, 'en',
  ), 'missing');
});

check('authored included-angle misconception is selected before the model can endorse it', () => {
  const session = buildInitialSession(geometry);
  const claim = 'I know AD = 73 and angle ABD = 135°. The Law of Cosines on triangle ABD with sides AB and AD and included angle 135° gives BD directly.';
  const result = findRelevantStepAttempt(geometry, session, claim, 'en', 'understands_goal');
  assert.equal(result.conceptId, 'finds_bd');
  assert.equal(result.attempt.level, 'misconception');
  assert.equal(result.attempt.kind, 'misconception');
  const correction = geometry.concepts.finds_bd.misconceptions['BD^2 = AB^2 + AD^2'].en;
  assert.equal(evaluateTutorReply(correction, {
    cart: geometry, activeStepId: 'finds_bd', session, studentMessage: claim,
    locale: 'en', requireActiveQuestion: false,
  }).allow, true, 'the cartridge correction must pass the same delivery guard');
});

check('a correct angle-side relationship does not activate the declared misconception', () => {
  const claim = 'The 135° angle is between AB and BD, so AD is opposite it; I will not pair AB and AD with that included angle.';
  const result = findRelevantStepAttempt(geometry, buildInitialSession(geometry), claim, 'en', 'understands_goal');
  assert.notEqual(result.conceptId, 'finds_bd');
  assert.notEqual(result.attempt.kind, 'misconception');
});

check('a correct conditional route remains uncredited until independently established', () => {
  const message = 'If I use the sine law, I get BD ≈ 29.25 cm. Is that right?';
  const result = findRelevantStepAttempt(geometry, buildInitialSession(geometry), message, 'en', 'understands_goal');
  assert.equal(conceptHasEvidence(geometry.concepts.finds_bd, message, 'en', { cart: geometry, conceptId: 'finds_bd' }), false);
  assert.notEqual(result.conceptId, 'finds_bd');
});

check('R33 valid coordinate work is discussable but is neither a BC error nor BC mastery', () => {
  const message = 'Can we solve 2h^2 + 2(86 cos 55°)h + (86 cos 55°)^2 - 73^2 = 0 for the positive h root? Why is the cosine-law route presented as standard?';
  const node = geometry.concepts.finds_bc_and_ab;
  assert.equal(findNumericMismatchFeedback(node, message, 'en', { cart: geometry, targetId: 'finds_bc_and_ab' }), null);
  assert.equal(conceptHasEvidence(node, message, 'en', { cart: geometry, conceptId: 'finds_bc_and_ab' }), false);
  const attempt = findRelevantStepAttempt(geometry, buildInitialSession(geometry), message, 'en', 'finds_bc_and_ab');
  assert.notEqual(attempt.attempt.kind, 'misconception');
});

const perpendicularRouteSlip = 'AB = 49.33 cm. DP = sqrt(73^2 - 34.89^2) ≈ sqrt(5329 - 1217) ≈ 63.60 cm. BD = 63.60 - 34.89 ≈ 28.71 cm.';
check('a wrong intermediate square-root equality blocks near-tolerance result credit', () => {
  const node = geometry.concepts.finds_bd;
  assert.equal(hasFalseNumericEquality('sqrt(5329 - 1217) ≈ 63.60'), true);
  assert.equal(numericResultAssertionStatus(perpendicularRouteSlip, node, 'en'), 'contradicted');
  assert.equal(conceptHasEvidence(node, perpendicularRouteSlip, 'en', { cart: geometry, conceptId: 'finds_bd' }), false);
  const attempt = findRelevantStepAttempt(geometry, buildInitialSession(geometry), perpendicularRouteSlip, 'en', 'finds_bd');
  assert.equal(attempt.attempt.kind, 'numeric_mismatch');
  assert.equal(findRelevantStepAttempt(
    geometry, buildSessionAtBlockedConcept(geometry, 'sets_angle_d_sine_law'),
    perpendicularRouteSlip, 'en', 'sets_angle_d_sine_law',
  ).conceptId, 'finds_bd', 'the downstream arithmetic correction must survive an earlier active step');
  assert.ok(findNumericMismatchFeedback(node, perpendicularRouteSlip, 'en', {
    cart: geometry, targetId: 'finds_bd',
  }), 'the detected arithmetic contradiction must reach a correction owner');
});

check('correctly rounded square-root work remains eligible for the declared result tolerance', () => {
  const node = geometry.concepts.finds_bd;
  const correct = 'DP = sqrt(5329 - 1217.3) ≈ 64.12 cm. BD = 64.12 - 34.89 ≈ 29.23 cm.';
  assert.equal(hasFalseNumericEquality('sqrt(5329 - 1217.3) ≈ 64.12'), false);
  assert.equal(numericResultAssertionStatus(correct, node, 'en'), 'verified');
  assert.equal(conceptHasEvidence(node, correct, 'en', { cart: geometry, conceptId: 'finds_bd' }), true);
});

check('a merely posed wrong square-root result is not an adopted calculation error', () => {
  assert.equal(hasFalseNumericEquality('If sqrt(4112) were 63.60, BD might be 28.71?'), false);
});

check('correct total remains evidence while wrong remaining duration is corrected', () => {
  const message = 'The tank takes 1500 hours total, so after 6 hours there are 4 hours left.';
  assert.equal(conceptHasEvidence(tank.concepts.finds_total_time, message, 'en'), true);
  assert.equal(findRelevantStepAttempt(tank, initialTank, message, 'en', 'understands_situation').conceptId, 'solves_remaining_time');
  assert.equal(findNumericMismatchFeedback(tank.concepts.solves_remaining_time, 'The tank takes 1500 hours total.', 'en', {
    cart: tank, targetId: 'solves_remaining_time',
  }), null);
});

check('explicit duration ownership outranks a broad water mismatch, even when water is active', () => {
  const message = 'The tank empties in 10 hours total, so after 6 hours it takes 4 more hours.';
  for (const active of ['understands_situation', 'finds_water_at_6h']) {
    const result = findRelevantStepAttempt(tank, initialTank, message, 'en', active);
    assert.equal(result.conceptId, 'solves_remaining_time');
    assert.equal(result.attempt.kind, 'numeric_mismatch');
  }
});

check('a downstream result never immunizes a separately named quantity in another domain', () => {
  // Synthetic geometry contract: change quantities without changing engine rules.
  const cart = { concept_order: ['height', 'area'], concepts: {
    height: { numeric_validation: { expected: 10, tolerance: 0, required_keywords: ['height'], feedback_if_wrong: 'Check the height.' } },
    area: { numeric_validation: { expected: 50, tolerance: 0, required_keywords: ['area'] } },
  } };
  const feedback = message => findNumericMismatchFeedback(cart.concepts.height, message, 'en', { cart, targetId: 'height' });
  assert.equal(feedback('The area is 50; the height is 4.'), 'Check the height.');
  assert.equal(feedback('The height is 4; the area is 50.'), 'Check the height.');
  assert.equal(feedback('The area is 50.'), null);
  assert.equal(feedback('The height is 10; the area is 50.'), null);
});

check('student mathematics alone cannot clear an unanswered tutor-question hold', () => {
  const pending = buildInitialSession(tank);
  pending.openConcernPending = true;
  const message = 'After 6 hours, 14940 L remains and 14940 / 10 = 1494 more hours.';
  assert.equal(findRelevantStepAttempt(tank, pending, message, 'en', 'finds_water_at_6h').attempt.level, 'complete');
  applyOrchestratorAdvancement({ cart: tank, session: pending, message, locale: 'en',
    activeStepId: 'finds_water_at_6h' });
  assert.equal(pending.openConcernPending, true,
    'proof of mathematics is not evidence that an earlier tutor question was answered');
});

console.log(`RELEVANT ATTEMPT CONTRACT: GREEN (${checks} checks)`);
