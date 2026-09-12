import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildInitialSession } from '../lib/session-fixture.js';
import { assessSolutionCompletion, acceptedSolutionCompletion } from '../lib/solution-completion.js';
import { getNextBlockedConcept, studentProgressLabel, defaultInputAffordances } from '../lib/session-progress.js';
import { buildTurnBundle } from '../lib/turn-bundle.js';
import { buildSessionAnalytics, buildSessionInsightSnapshot } from '../lib/session-analytics.js';
import { shapeStudentTurnResponse } from '../lib/student-api.js';
import { compileCartridge } from '../lib/cartridge-compiler.js';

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
});
const payload = buildTurnBundle({
  cart, session, locale: 'en', visibleReply: cart.solution_routes[0].completion_explanation.en,
  mode: 'local-fallback', getNextBlockedConcept, buildTutorMeta: () => ({}),
  buildSessionAnalytics: analytics,
});
assert.equal(payload.session_complete, true);
assert.equal(payload.all_lit, false);
assert.equal(payload.active_step_id, null);
assert.equal(payload._bundle.newlyMastered, false);
assert.equal(payload.coherence.reply_step_aligned, true);
assert.equal(payload.analytics.mastery.completed, false);
assert.equal(payload.analytics.solution.completed, true);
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
console.log('SOLUTION COMPLETION INTEGRATION: GREEN (pre-emit, commit, API, analytics, export/resume, changed source, default compatibility)');
