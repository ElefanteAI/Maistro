import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildInitialSession } from '../lib/session-fixture.js';
import { assessSolutionCompletion, acceptedSolutionCompletion } from '../lib/solution-completion.js';
import { getNextBlockedConcept, studentProgressLabel, defaultInputAffordances } from '../lib/session-progress.js';
import { buildTurnBundle } from '../lib/turn-bundle.js';
import { buildSessionAnalytics, buildSessionInsightSnapshot } from '../lib/session-analytics.js';
import { shapeStudentTurnResponse } from '../lib/student-api.js';
import { compileCartridge } from '../lib/cartridge-compiler.js';
import { buildTutorPrompt } from '../lib/tutor-prompt.js';
import { evaluateTutorReply } from '../lib/tutor-math-guard.js';

const cart = JSON.parse(readFileSync('data/cartridges/sec3/s3q02_polynomial_expansion.json', 'utf8'));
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
const restored = buildInitialSession(cart);
restored.history = [];
restored.solutionCompletion = JSON.parse(JSON.stringify(snapshot.solution_completion));
assert.ok(acceptedSolutionCompletion(cart, restored), 'disk resume must not force a solved route to restart');
assert.equal(JSON.stringify(restored.conceptStates), graphBefore);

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
assert.ok(supportedPrompt.includes(`CURRENT TASK: ${cart.solution_routes[0].evidence_requirements[1].teaching_prompt.en}`));
assert.ok(supportedPrompt.length < 1700, 'verified route uses one compact task, not the competing full prompt');
assert.doesNotMatch(supportedPrompt, /SOURCE-BACKED OPERATIONS|CLARIFY YOUR OWN QUESTION/);
assert.ok(!supportedPrompt.includes(cart.concepts.expands_second_square.formula_explanation.en), 'canonical hint must not compete with verified route teaching');
const unsupportedPrompt = buildTutorPrompt(cart, routeSession, 'en', 'expands_second_square', {
  latestMessage: 'I have (12x²-10x+2)².',
});
assert.doesNotMatch(unsupportedPrompt, /VERIFIED ROUTE WORK/);
console.log('SOLUTION COMPLETION INTEGRATION: GREEN (pre-emit, commit, API, analytics, export/resume, changed source, default compatibility)');
