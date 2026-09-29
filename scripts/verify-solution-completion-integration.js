import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildInitialSession, buildSessionAtBlockedConcept } from '../lib/session-fixture.js';
import { assessSolutionCompletion, acceptedSolutionCompletion } from '../lib/solution-completion.js';
import { getNextBlockedConcept, studentProgressLabel, defaultInputAffordances } from '../lib/session-progress.js';
import { buildTurnBundle } from '../lib/turn-bundle.js';
import { buildSessionAnalytics, buildSessionInsightSnapshot } from '../lib/session-analytics.js';
import { shapeStudentTurnResponse } from '../lib/student-api.js';
import { compileCartridge } from '../lib/cartridge-compiler.js';
import { buildTutorPrompt } from '../lib/tutor-prompt.js';
import { evaluateTutorReply } from '../lib/tutor-math-guard.js';
import { applyOrchestratorAdvancement } from '../lib/concept-evaluator.js';
import { equationEvidenceHasEvaluatedNumericPowers } from '../lib/algebraic-equivalence.js';

const cart = JSON.parse(readFileSync('data/cartridges/sec3/s3q02_polynomial_expansion.json', 'utf8'));
const waterTank = JSON.parse(readFileSync('data/cartridges/sec3/s3q15_water_tank.json', 'utf8'));
const cosineLaw = JSON.parse(readFileSync('data/cartridges/sec4/s4q11_cosine_law.json', 'utf8'));
const coneSphere = JSON.parse(readFileSync('data/cartridges/sec3/s3q07_cone_sphere_volume.json', 'utf8'));
const pythagorean = JSON.parse(readFileSync('data/cartridges/sec4/s4q10_pythagorean_theorem.json', 'utf8'));
const message = '(4x-1)(3x-2) = 12x^2-11x+2. (12x^2-11x+2)^2 = 144x^4-264x^3+169x^2-44x+4. My answer is B.';
const session = buildInitialSession(cart);
session.history = [{ role: 'assistant', content: 'What would you work out first?' }];
const graphBefore = JSON.stringify(session.conceptStates);
session.solutionCompletion = assessSolutionCompletion(cart, session, message, 'en');
assert.ok(session.solutionCompletion, 'source-valid full route must produce a receipt');
assert.ok(acceptedSolutionCompletion(cart, session), 'receipt must work before the current turn is appended');
assert.equal(JSON.stringify(session.conceptStates), graphBefore, 'solution acceptance must not confer method mastery');
assert.deepEqual(getNextBlockedConcept(cart, session), [null, null]);
assert.match(studentProgressLabel(cart, session, 'en'), /Solved/);
assert.deepEqual(defaultInputAffordances('en', cart, session), []);

const analytics = (state, source) => buildSessionAnalytics(state, {
  cart: source, litCount: state.litCount, totalConcepts: state.totalConcepts,
  activeConcept: { id: 'stale_method', description: 'Unperformed method' }, pendingEvidenceCount: 4,
});
const payload = buildTurnBundle({
  cart, session, locale: 'en', visibleReply: cart.solution_routes[0].completion_explanation.en,
  mode: 'local-fallback', getNextBlockedConcept, buildTutorMeta: () => ({}),
  buildSessionAnalytics: analytics,
});
assert.equal(payload.session_complete, true);
assert.equal(payload.all_lit, false);
assert.equal(payload.solution_route_id, 'product_then_square');
assert.equal(payload.solution_completion.schema, 'maestro.solution-completion.snapshot.v1');
assert.equal(payload.solution_completion.route_id, 'product_then_square');
assert.equal(payload.solution_completion.requirements.length, 2);
assert.equal(payload.active_step_id, null);
assert.equal(payload._bundle.newlyMastered, false);
assert.equal(payload.coherence.reply_step_aligned, true);
assert.equal(payload.analytics.mastery.completed, false);
assert.equal(payload.analytics.mastery.active_concept_id, null, 'completed route must suppress stale method focus');
assert.equal(payload.analytics.mastery.pending_evidence_count, 0);
assert.equal(payload.analytics.solution.completed, true);
assert.deepEqual(payload.analytics.tutor_debrief.solution_completion, {
  status: 'verified',
  route_id: 'product_then_square',
  route_label: 'Multiply the binomials, then square',
  evidence_type: 'algebraic_equivalence',
  requirement_count: 2,
});
assert.equal(payload.analytics.solution.unassessed_concepts.length, cart.concept_order.length);
const studentPayload = shapeStudentTurnResponse(payload);
assert.equal(studentPayload.session_complete, true);
assert.equal(studentPayload.all_lit, false);
assert.equal(studentPayload.solutionCompletion, undefined);
assert.equal(studentPayload.analytics, undefined);

session.history.push({ role: 'user', content: message });
assert.ok(acceptedSolutionCompletion(cart, session), 'the committed turn must preserve the same result');
const snapshot = buildSessionInsightSnapshot(session, {
  sessionId: 'solution-integration', cartridgeId: cart.question_id, cart,
});
assert.equal(snapshot.session_complete, true);
assert.equal(snapshot.mastery_summary.completed, false);
assert.ok(snapshot.solution_completion);
assert.ok(!JSON.stringify(snapshot).includes(message), 'counter-only export must not retain learner proof text');
assert.ok(!JSON.stringify(snapshot.solution_completion).includes('prior_assistant_messages'));
session.openConcernPending = true;
const concernHeldPayload = buildTurnBundle({
  cart, session, locale: 'en', visibleReply: 'Your earlier question still needs attention.',
  mode: 'local-fallback', getNextBlockedConcept, buildTutorMeta: () => ({}),
  buildSessionAnalytics: analytics,
});
assert.equal(concernHeldPayload.session_complete, false,
  'a verified route cannot close the Student experience over an unanswered concern');
const heldSnapshot = buildSessionInsightSnapshot(session, {
  sessionId: 'solution-integration-pending-concern', cartridgeId: cart.question_id, cart,
});
assert.equal(heldSnapshot.session_complete, false,
  'Tutor export completion must use the same unresolved-concern gate as the Student session');
assert.equal(heldSnapshot.completed_at, null);
assert.ok(heldSnapshot.solution_completion,
  'keep the independently verified solution while withholding the overall completion claim');
session.openConcernPending = false;
const restored = buildInitialSession(cart);
restored.history = [];
restored.solutionCompletion = JSON.parse(JSON.stringify(snapshot.solution_completion));
assert.ok(acceptedSolutionCompletion(cart, restored), 'disk resume must not force a solved route to restart');
assert.equal(JSON.stringify(restored.conceptStates), graphBefore);

// Completing a source-validated alternative solution must not bypass the
// separate concept-evidence pass. Correct work can be recorded as pending
// behind prerequisites without being promoted to mastery by route completion.
const mixedWaterWork = '15000 - 10×6 = 15000 - 60 = 14940 L left after 6 hours, then 14940 ÷ 10 = 1494 hours more. But is 1500 ÷ 6 = 250 a valid way to find the remaining time?';
const mixedWaterSession = buildInitialSession(waterTank);
const mixedWaterResult = applyOrchestratorAdvancement({
  cart: waterTank,
  session: mixedWaterSession,
  message: mixedWaterWork,
  locale: 'en',
  studentMove: { class: 'productive' },
  activeStepId: 'understands_situation',
});
assert.equal(mixedWaterResult.solutionCompletion?.route_id, 'remaining_water_arithmetic');
assert.ok(mixedWaterResult.graphDelta.some(delta => delta.concept_id === 'finds_water_at_6h' && delta.to === 'PENDING'),
  'route acceptance must not suppress independently recognized intermediate work');
assert.ok(mixedWaterResult.graphDelta.some(delta => delta.concept_id === 'states_answer' && delta.to === 'PENDING'),
  'route acceptance must not suppress independently recognized final work');
assert.equal(mixedWaterSession.conceptStates.understands_situation, 'BLOCKED',
  'a verified route must not fabricate mastery of the modeling concept');
assert.equal(mixedWaterSession.conceptStates.finds_water_at_6h, 'UNLIT',
  'pending evidence behind an unmet prerequisite is not mastery');

// Real A32 regression: the learner supplied a complete, source-valid solution
// and then asked about one method. The opening question owns the graph cursor,
// but must not make the independently verified quantities disappear.
const mixedWaterQuestion = 'So first I found the water left after 6 hours: 15000 − (10 × 6) = 15000 − 60 = 14940 L remaining. Then 14940 ÷ 10 = 1494 hours to empty the rest. But I also tried working it out a different way: the total time to empty a full tank is 15000 ÷ 10 = 1500 hours. If I divide that total by the 6 hours that already passed, I get 1500 ÷ 6 = 250. Is dividing the total duration by the elapsed interval a valid way to find the remaining time? It gives a different answer from the water-left method.';
const mixedQuestionSession = buildInitialSession(waterTank);
mixedQuestionSession.history = [{ role: 'assistant', content: 'What would you work out first?' }];
const mixedQuestionResult = applyOrchestratorAdvancement({
  cart: waterTank,
  session: mixedQuestionSession,
  message: mixedWaterQuestion,
  locale: 'en',
  studentMove: { class: 'productive' },
  activeStepId: 'understands_situation',
});
assert.equal(mixedQuestionResult.solutionCompletion?.route_id, 'remaining_water_arithmetic',
  'an explicit method question must not erase the valid solution in the same turn');
assert.ok(mixedQuestionResult.graphDelta.some(delta => delta.concept_id === 'finds_water_at_6h' && delta.to === 'PENDING'),
  'the correct intermediate derivation remains available to Tutor evidence despite the open question');
assert.ok(mixedQuestionResult.graphDelta.some(delta => delta.concept_id === 'states_answer' && delta.to === 'PENDING'),
  'the correct final quantity remains available to Tutor evidence despite the open question');

const questionOnlySession = buildInitialSession(waterTank);
questionOnlySession.history = [{ role: 'assistant', content: 'What would you work out first?' }];
applyOrchestratorAdvancement({
  cart: waterTank,
  session: questionOnlySession,
  message: 'Is dividing the total duration by the elapsed interval a valid way to find the remaining time?',
  locale: 'en',
  studentMove: { class: 'productive' },
  activeStepId: 'understands_situation',
});
assert.equal(questionOnlySession.pendingConceptEvidence?.states_answer, undefined,
  'a conceptual question without submitted calculations cannot create answer evidence');

// A34 live regression: complete cosine-law work and a genuine method question
// in one turn must validate the learner's algebra, recognize the fractional
// cosine value, and resolve the authored direct route without asking for the
// same calculation again.
const mixedCosineWork = '∠BAC is the angle at vertex A, and the side opposite it is BC = 9 m. But honestly, looking at this — we have all three sides and want one angle. Why can’t I plug straight into the cosine law? a² = b² + c² − 2bc cos(A); 9² = 15² + 7² − 2(15)(7) cos(A); 81 = 225 + 49 − 210 cos(A); 210 cos(A) = 193; cos(A) = 193/210; A = arccos(193/210) ≈ 23°. So the answer rounds to 23°. Is there a reason to go step by step? The cosine law works for SSS, doesn’t it?';
const mixedCosineSession = buildInitialSession(cosineLaw);
mixedCosineSession.history = [{ role: 'assistant', content: 'Which side is opposite angle BAC?' }];
const mixedCosineResult = applyOrchestratorAdvancement({
  cart: cosineLaw,
  session: mixedCosineSession,
  message: mixedCosineWork,
  locale: 'en',
  studentMove: { class: 'productive' },
  activeStepId: 'understands_goal',
});
assert.equal(mixedCosineResult.solutionCompletion?.route_id, 'cosine_law_from_three_sides',
  'the authored direct cosine-law route must accept a valid full solution plus an open question');
assert.equal(mixedCosineSession.conceptStates.substitutes_values, 'LIT',
  'the equation validator accepts equivalent grouping of the substituted side squares');
assert.equal(mixedCosineSession.conceptStates.isolates_cos_a, 'LIT',
  'the numeric owner evaluates a fraction only when it is asserted as cos(A)');
assert.equal(mixedCosineSession.conceptStates.applies_inverse_cosine, 'LIT');
assert.equal(mixedCosineSession.conceptStates.rounds_answer, 'LIT');
assert.equal(mixedCosineSession.litCount, cosineLaw.concept_order.length,
  'the independent evidence cascade may recognize all demonstrated concepts in a single mixed turn');

// Natural diagram notation from the frozen A35 Hermes lesson: multi-letter
// side names and ∠BAC must be recognized as the same declared cosine-law
// relationships, not treated as a new question-specific answer vocabulary.
const labelledCosineWork = '∠BAC has its vertex at A — the middle letter — so the side opposite it is BC (9 m). BC² = AB² + AC² − 2(AB)(AC)cos(BAC); 9² = 7² + 15² − 2(7)(15)cos(BAC); 81 = 49 + 225 − 210cos(BAC); cos(BAC) = 193/210, then arccos it, about 23°. Why do we need to work step by step?';
const labelledCosineSession = buildInitialSession(cosineLaw);
labelledCosineSession.history = [{ role: 'assistant', content: 'Which side is opposite angle BAC?' }];
const labelledCosineResult = applyOrchestratorAdvancement({
  cart: cosineLaw,
  session: labelledCosineSession,
  message: labelledCosineWork,
  locale: 'en',
  studentMove: { class: 'productive' },
  activeStepId: 'understands_goal',
});
assert.equal(labelledCosineSession.litCount, cosineLaw.concept_order.length,
  'equivalent named-side equations, a multi-letter angle name, inverse cosine and rounding are all recognized');
assert.equal(labelledCosineSession.conceptStates.substitutes_values, 'LIT');
assert.equal(labelledCosineSession.conceptStates.isolates_cos_a, 'LIT');
for (const [invalid, reason] of [
  [labelledCosineWork.replace('81 = 49 + 225 − 210cos(BAC)', '81 = 49 + 225 + 210cos(BAC)'),
    'a false downstream equality cannot rescue the symbolic law'],
  [labelledCosineWork.replaceAll('cos(BAC)', 'cos(BCA)'),
    'a different triangle angle cannot inherit the named-side law'],
  [labelledCosineWork.replace('BC² = AB² + AC²', 'AB² = BC² + AC²'),
    'a different opposite side cannot inherit the named-side law'],
  ['Is BC² = AB² + AC² − 2(AB)(AC)cos(BAC)?',
    'a question about the law is not an asserted learner equation'],
]) {
  const session = buildInitialSession(cosineLaw);
  session.history = [{ role: 'assistant', content: 'Which side is opposite angle BAC?' }];
  applyOrchestratorAdvancement({ cart: cosineLaw, session, message: invalid, locale: 'en',
    studentMove: { class: 'productive' }, activeStepId: 'understands_goal' });
  assert.notEqual(session.conceptStates.writes_cosine_law, 'LIT', reason);
}
const copiedNamedSideSession = buildInitialSession(cosineLaw);
copiedNamedSideSession.history = [{ role: 'assistant', content: 'BC² = AB² + AC² − 2(AB)(AC)cos(BAC)' }];
applyOrchestratorAdvancement({ cart: cosineLaw, session: copiedNamedSideSession,
  message: labelledCosineWork, locale: 'en', studentMove: { class: 'productive' },
  activeStepId: 'understands_goal' });
assert.notEqual(copiedNamedSideSession.conceptStates.writes_cosine_law, 'LIT',
  'a tutor-supplied symbolic law cannot be copied into mastery');

const observedHermesCosineWork = '∠BAC is at vertex A, and the side opposite it is BC = 9 m. All three sides are labelled 7, 9, 15; why not use the cosine rule directly? cos(A) = (AB² + AC² − BC²) / (2·AB·AC) = (49 + 225 − 81) / (2·7·15) = 193/210, then A = arccos(193/210) ≈ 23°. What does the step-by-step route add?';
const evaluatedPowersSpec = cosineLaw.concepts.substitutes_values.evidence_validations
  .find(spec => spec.required_form === 'evaluated_numeric_powers');
assert.ok(evaluatedPowersSpec, 'the source-backed cosine substitution declares its required form');
assert.equal(equationEvidenceHasEvaluatedNumericPowers(
  '9² = 7² + 15² − 2·7·15·u', evaluatedPowersSpec,
), false, 'the unevaluated numeric squares alone do not satisfy the substituted-work requirement');
assert.equal(equationEvidenceHasEvaluatedNumericPowers(
  '81 = 49 + 225 − 210·u', evaluatedPowersSpec,
), true, 'an explicitly evaluated equality satisfies the substituted-work requirement');
const evaluatedRatioSpec = { type: 'equation_equivalence', expected: 'u=(49+225-81)/(2*7*15)', variables: ['u'] };
assert.equal(equationEvidenceHasEvaluatedNumericPowers(
  'u=(7²+15²−9²)/(2·7·15)', evaluatedRatioSpec,
), false, 'a mathematically equivalent ratio with unevaluated numeric powers remains incomplete');
assert.equal(equationEvidenceHasEvaluatedNumericPowers(
  'u=(7²+15²−9²)/(2·7·15)=(49+225−81)/(2·7·15)', evaluatedRatioSpec,
), true, 'an equality chain earns the numeric-power form after showing their evaluated values');
const observedCosineSession = buildInitialSession(cosineLaw);
observedCosineSession.history = [{ role: 'assistant', content: 'Which side is opposite angle BAC?' }];
const observedCosineResult = applyOrchestratorAdvancement({
  cart: cosineLaw,
  session: observedCosineSession,
  message: observedHermesCosineWork,
  locale: 'en',
  studentMove: { class: 'productive' },
  activeStepId: 'understands_goal',
});
assert.equal(observedCosineSession.litCount, cosineLaw.concept_order.length,
  'the rearranged cosine-law solution in the real Hermes notation receives complete concept evidence');
assert.equal(observedCosineResult.solutionCompletion?.route_id, 'cosine_law_from_three_sides',
  'the valid, adopted rearranged solution plus its question completes the shared route');

const wrongLabelledCosineWork = 'BC² = AB² + AC² + 2(AB)(AC)cos(BAC); 9² = 7² + 15² + 2(7)(15)cos(BAC); 81 = 49 + 225 + 210cos(BAC)';
const wrongLabelledCosineSession = buildInitialSession(cosineLaw);
applyOrchestratorAdvancement({
  cart: cosineLaw,
  session: wrongLabelledCosineSession,
  message: wrongLabelledCosineWork,
  locale: 'en',
  studentMove: { class: 'productive' },
  activeStepId: 'understands_goal',
});
assert.notEqual(wrongLabelledCosineSession.conceptStates.substitutes_values, 'LIT',
  'the shared alias contract must still reject a wrong cosine-law sign');

const wrongRearrangedCosineSession = buildInitialSession(cosineLaw);
applyOrchestratorAdvancement({
  cart: cosineLaw,
  session: wrongRearrangedCosineSession,
  message: 'cos(A) = (AB² + AC² + BC²) / (2·AB·AC) = (49 + 225 + 81) / (2·7·15)',
  locale: 'en',
  studentMove: { class: 'productive' },
  activeStepId: 'understands_goal',
});
assert.notEqual(wrongRearrangedCosineSession.conceptStates.writes_cosine_law, 'LIT',
  'the alternate algebraic form must reject an incorrect numerator sign');

const wrongCosineWork = mixedCosineWork
  .replace('210 cos(A) = 193', '210 cos(A) = -193')
  .replace('cos(A) = 193/210', 'cos(A) = -193/210');
const wrongCosineSession = buildInitialSession(cosineLaw);
const wrongCosineResult = applyOrchestratorAdvancement({
  cart: cosineLaw,
  session: wrongCosineSession,
  message: wrongCosineWork,
  locale: 'en',
  studentMove: { class: 'productive' },
  activeStepId: 'understands_goal',
});
assert.equal(wrongCosineResult.solutionCompletion, undefined,
  'the positive route result cannot hide a sign error in the cosine ratio');
assert.notEqual(wrongCosineSession.conceptStates.isolates_cos_a, 'LIT',
  'a wrong adopted cosine ratio must remain visible as unverified');

const questionOnlyCosineSession = buildInitialSession(cosineLaw);
applyOrchestratorAdvancement({
  cart: cosineLaw,
  session: questionOnlyCosineSession,
  message: 'The cosine law works for SSS, doesn’t it?',
  locale: 'en',
  studentMove: { class: 'productive' },
  activeStepId: 'understands_goal',
});
assert.equal(questionOnlyCosineSession.conceptStates.substitutes_values, 'UNLIT',
  'the open method question alone must not manufacture the substituted equation');

const wrongWaterWork = mixedWaterWork.replace('14940 L', '14941 L');
const wrongWaterSession = buildInitialSession(waterTank);
const wrongWaterResult = applyOrchestratorAdvancement({
  cart: waterTank,
  session: wrongWaterSession,
  message: wrongWaterWork,
  locale: 'en',
  studentMove: { class: 'productive' },
  activeStepId: 'understands_situation',
});
assert.equal(wrongWaterResult.solutionCompletion, undefined,
  'a wrong intermediate quantity must not complete the otherwise plausible route');
assert.equal(wrongWaterSession.conceptStates.states_answer, 'UNLIT',
  'the incorrect final work must not be retained as pending answer evidence');

const changed = structuredClone(cart);
changed.problem_text.en += '\nThe source has changed.';
assert.equal(acceptedSolutionCompletion(changed, restored), null);
const unsupported = structuredClone(cart);
unsupported.solution_routes[0].evidence_requirements[0].required_form = 'trust_the_model';
assert.throws(() => compileCartridge(unsupported, { strict: false }), /unsupported/);

const legacy = structuredClone(cart);
delete legacy.solution_routes;
const legacySession = buildInitialSession(legacy);
assert.equal(acceptedSolutionCompletion(legacy, legacySession), null);
assert.equal(getNextBlockedConcept(legacy, legacySession)[0], legacy.concept_order[0]);
assert.ok(defaultInputAffordances('en', legacy, legacySession).length);
const prompt = buildTutorPrompt(cart, buildInitialSession(cart), 'en', 'expands_second_square');
const routeContext = prompt.split('DECLARED SOLUTION ROUTES (')[1].split('END DECLARED SOLUTION ROUTES')[0];
assert.match(routeContext, /Multiply the binomials, then square/);
assert.match(routeContext, /Follow the learner/);
assert.match(routeContext, /allowed method, not proof that this learner's particular derivation is valid/,
  'route availability must not be confused with validation of this learner\'s work');
assert.match(routeContext, /matching final value does not verify unlisted intermediate equations/,
  'a correct endpoint must not validate unlisted derivation steps');
assert.ok(!routeContext.includes(cart.solution_routes[0].evidence_requirements[0].expected), 'route context must not add expected answers');
assert.doesNotMatch(routeContext, /option B|144/);
const legacyPrompt = buildTutorPrompt(legacy, legacySession, 'en', 'expands_second_square');
assert.doesNotMatch(legacyPrompt, /DECLARED SOLUTION ROUTES/);
assert.match(legacyPrompt, /Stay on the CURRENT STEP only/);
const routeReply = 'That product-then-square route is valid. What quadratic do you get inside the outer square?';
const routeGuard = evaluateTutorReply(routeReply, {
  cart, session: buildInitialSession(cart), activeStepId: 'expands_second_square',
  studentMessage: 'Can I multiply the binomials first and then square?', locale: 'en', requireActiveQuestion: true,
});
assert.equal(routeGuard.allow, true, JSON.stringify(routeGuard.failures));
const routeSession = buildInitialSession(cart);
const supportedPrompt = buildTutorPrompt(cart, routeSession, 'en', 'expands_second_square', {
  latestMessage: 'Could I use [(4x-1)(3x-2)]² = (12x²-11x+2)² instead? Why is the other method better?',
});
assert.match(supportedPrompt, /VERIFIED ROUTE WORK/);
assert.match(supportedPrompt, /VERIFIED ROUTE WORK:.*12x/);
assert.match(supportedPrompt, /only the declared requirements that were checked/,
  'verified route requirements must not imply the whole derivation was checked');
assert.ok(supportedPrompt.includes(`CURRENT TASK: ${cart.solution_routes[0].evidence_requirements[1].teaching_prompt.en}`));
assert.ok(supportedPrompt.length < 1700, 'verified route uses one compact task, not the competing full prompt');
assert.doesNotMatch(supportedPrompt, /SOURCE-BACKED OPERATIONS|CLARIFY YOUR OWN QUESTION/);
assert.ok(!supportedPrompt.includes(cart.concepts.expands_second_square.formula_explanation.en), 'canonical hint must not compete with verified route teaching');
const unsupportedPrompt = buildTutorPrompt(cart, routeSession, 'en', 'expands_second_square', {
  latestMessage: 'I have (12x²-10x+2)².',
});
assert.doesNotMatch(unsupportedPrompt, /VERIFIED ROUTE WORK/);

// Contract-guard recovery can safely name the next step after valid work has
// advanced the graph. Its emitted tutoring metadata must advance with it.
for (const [sourceCart, nextStepId, nextStepLabel] of [
  [coneSphere, 'writes_sphere_volume', 'Write sphere volume'],
  [pythagorean, 'identifies_hypotenuse', 'Identify hypotenuse'],
]) {
  const previousStepId = sourceCart.concept_order[sourceCart.concept_order.indexOf(nextStepId) - 1];
  const advancedSession = buildSessionAtBlockedConcept(sourceCart, nextStepId);
  const fallbackReply = `Good thinking. Let's keep going with: **${nextStepLabel}**.\n\nUse what you have so far to work out the next step.\n\nWhat is the next value, equation, or relationship you can identify?`;
  const fallbackBundle = buildTurnBundle({
    cart: sourceCart,
    session: advancedSession,
    locale: 'en',
    visibleReply: fallbackReply,
    mode: 'guardrail',
    options: { coachedStepId: previousStepId, pedagogy_source: 'contract_guard' },
    litAtTurnStart: advancedSession.litCount - 1,
    targetIdAtTurnStart: previousStepId,
    getNextBlockedConcept,
    buildTutorMeta: () => ({}),
    buildSessionAnalytics: () => ({}),
  });
  assert.equal(fallbackBundle.active_step_id, nextStepId);
  assert.equal(fallbackBundle.coherence.coached_step_id, nextStepId,
    `${sourceCart.question_id} contract fallback must record the step it actually presents`);
  assert.equal(fallbackBundle.coherence.reply_step_aligned, true,
    `${sourceCart.question_id} contract fallback must stay aligned after valid graph advancement`);
}
const exactR402Turn = 'I multiplied the two original binomials first: (4x - 1)(3x - 2) = 12x² - 11x + 2. Can I square that product instead of expanding each square separately?';
const prefixPrompt = buildTutorPrompt(cart, buildInitialSession(cart), 'en', 'expands_second_square', {
  latestMessage: exactR402Turn,
});
assert.match(prefixPrompt, /CHOSEN METHOD: Multiply the binomials, then square/);
assert.match(prefixPrompt, /VERIFIED ROUTE PREFIX:.*12x/,
  'the prompt must carry forward the checked product prefix');
assert.match(prefixPrompt, /square and final answer remain unverified/,
  'the prompt must preserve the evidence boundary');
assert.match(prefixPrompt, /U²V² = \(UV\)²/,
  'the exact R4-02 turn must receive affirmative route guidance');
assert.match(prefixPrompt, /Can you now square the whole trinomial\?/,
  'the route prompt must ask for the whole trinomial square');
assert.doesNotMatch(prefixPrompt, /144x\^4|264x\^3|option B/,
  'route selection must not reveal the unproved square or final answer');
console.log('SOLUTION COMPLETION INTEGRATION: GREEN (pre-emit, commit, API, analytics, export/resume, route/concept separation, wrong-work control, changed source, default compatibility)');
