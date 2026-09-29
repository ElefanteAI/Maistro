import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { conceptHasEvidence } from '../lib/concept-evidence.js';
import { applyOrchestratorAdvancement } from '../lib/concept-evaluator.js';
import { independentEvidenceText } from '../lib/evidence-provenance.js';
import {
  assertionClauses,
  assertionClausesWithNumericContinuations,
  numericValueIsResult,
  statesExpectedNumericResult,
} from '../lib/numeric-result-evidence.js';
import { sineLawSetupEvidence } from '../lib/proportion-evidence.js';
import { answerTaskReceipt, bindTutorQuestion, sourceSubtaskAttempt } from '../lib/recovery-action.js';
import { classifyStudentMove } from '../lib/student-move-classifier.js';
import { buildInitialSession } from '../lib/session-fixture.js';
import { getNextBlockedConcept } from '../lib/session-progress.js';

const q17 = JSON.parse(readFileSync('data/cartridges/sec4/s4q17_trapezoid_area.json', 'utf8'));
const q6 = JSON.parse(readFileSync('data/cartridges/sec4/s4q06_sine_law.json', 'utf8'));
const q11 = JSON.parse(readFileSync('data/cartridges/sec4/s4q11_cosine_law.json', 'utf8'));
const regressionFixture = JSON.parse(readFileSync(
  'scripts/fixtures/multiline-quantity-evidence.json', 'utf8',
));
const q11Lesson = { turns: [{ submitted_message: regressionFixture.q11FirstMessage }] };
const lesson = {
  start: { attempt: { json: { response: regressionFixture.q17StartReply } } },
  turns: regressionFixture.q17Turns.map(turn => ({
    submitted_message: turn.submitted_message,
    tutor_response: turn.tutor_response,
    chat_attempts: [{ json: { coherence: { coached_step_id: turn.coached_step_id } } }],
  })),
};
const replay = { results: [{ source_turn: 3, message: regressionFixture.q17ReplayT3 }] };
const exact = replay.results.find(result => result.source_turn === 3).message;
let checks = 0;
function check(name, run) { run(); checks += 1; console.log(`  ok  ${name}`); }
function evidence(cart, id, message, locale = 'en') {
  return conceptHasEvidence(cart.concepts[id], message, locale, { cart, conceptId: id });
}
function commit(cart, session, turn) {
  const [activeStepId] = getNextBlockedConcept(cart, session);
  const attempt = sourceSubtaskAttempt(cart, session, activeStepId, turn.submitted_message, 'en');
  const receipt = answerTaskReceipt(attempt, activeStepId, turn.submitted_message, session.history, 'en');
  const result = applyOrchestratorAdvancement({
    cart, session, message: turn.submitted_message, locale: 'en',
    studentMove: classifyStudentMove(turn.submitted_message, 'en'),
    flags: session.orchestratorFlags || {},
    activeStepId,
  });
  session.history.push({ role: 'user', content: turn.submitted_message, ...(receipt ? { answerTask: receipt } : {}) });
  const coached = turn.chat_attempts.at(-1).json.coherence.coached_step_id;
  const task = bindTutorQuestion(cart, session, coached, turn.tutor_response, 'en');
  session.history.push({ role: 'assistant', content: turn.tutor_response,
    ...(task ? { teachingTask: { conceptId: coached, ...task } } : {}) });
  return result;
}

console.log('1. RECORDED RED/GREEN BOUNDARY');

check('equivalent arithmetic expressions verify the named cosine-law result without a phrase patch', () => {
  const message = 'cos A = (7² + 15² − 9²)/(2·7·15) = 193/210';
  assert.equal(evidence(q11, 'isolates_cos_a', message), true);
  assert.equal(statesExpectedNumericResult(message, q11.concepts.isolates_cos_a, 'en'), true);
});
check('standard three-letter angle notation binds to its middle-vertex result symbol', () => {
  const message = 'cos(∠BAC) = (7² + 15² − 9²)/(2·7·15) = 193/210';
  assert.equal(evidence(q11, 'isolates_cos_a', message), true);
});
check('the same valid arithmetic cannot prove a different triangle angle', () => {
  const message = 'cos(∠ABC) = (7² + 15² − 9²)/(2·7·15) = 193/210';
  assert.equal(evidence(q11, 'isolates_cos_a', message), false);
});
check('a correct expression prefix followed by a contradictory value is not credited', () => {
  const message = 'cos A = (7² + 15² − 9²)/(2·7·15) = 193/210 = 0.93';
  assert.equal(evidence(q11, 'isolates_cos_a', message), false);
  assert.equal(numericValueIsResult(message, q11.concepts.isolates_cos_a, 'en'), false);
});
check('the saved answer-plus-question turn advances the demonstrated math while leaving teaching concern available', () => {
  const message = q11Lesson.turns[0].submitted_message;
  const session = buildInitialSession(q11);
  const result = applyOrchestratorAdvancement({
    cart: q11,
    session,
    message,
    locale: 'en',
    studentMove: { class: 'productive' },
    activeStepId: 'understands_goal',
  });
  assert.equal(session.conceptStates.isolates_cos_a, 'LIT');
  assert.equal(result.graphDelta.some(delta => delta.concept_id === 'isolates_cos_a'), true);
  assert.equal(message.includes('what\'s the reason'), true);
});
check('the exact saved replay proves each numeric result using its declared source angles', () => {
  assert.equal(evidence(q17, 'computes_sin_d', 'sin(∠ADB) = 49.33 × sin(135°) / 73 ≈ 0.478'), true);
  assert.equal(evidence(q17, 'computes_sin_d', 'sin(∠BDA) = 49.33 × sin(135°) / 73 ≈ 0.478'), true);
  assert.equal(evidence(q17, 'finds_angle_d', '∠ADB ≈ 28.5°'), true);
  assert.equal(evidence(q17, 'finds_angle_d', '∠BDA ≈ 28.5°'), true);
  assert.equal(evidence(q17, 'computes_sin_d', exact), true);
  assert.equal(evidence(q17, 'finds_angle_d', exact), true);
});
check('a different named angle at D cannot borrow the sine or angle result', () => {
  assert.equal(evidence(q17, 'computes_sin_d', 'sin(∠CDB) = 49.33 × sin(135°) / 73 ≈ 0.478'), false);
  assert.equal(evidence(q17, 'finds_angle_d', '∠CDB ≈ 28.5°'), false);
});
check('the exact replay T3 validates every demonstrated numeric result', () => {
  assert.equal(evidence(q17, 'sets_angle_d_sine_law', exact), true);
  assert.equal(evidence(q17, 'computes_sin_d', exact), true);
  assert.equal(evidence(q17, 'finds_angle_d', exact), true);
  assert.equal(evidence(q17, 'finds_bd', exact), true);
  assert.equal(evidence(q17, 'finds_height', exact), true);
  assert.equal(evidence(q17, 'computes_area', exact), true);
});
check('route receipt does not add graph mastery beyond independent concept evidence', () => {
  const session = buildInitialSession(q17);
  session.history.push({ role: 'assistant', content: lesson.start.attempt.json.response });
  let result;
  for (const turn of lesson.turns.slice(0, 3)) result = commit(q17, session, turn);
  assert.equal(result.solutionCompletion?.route_id, 'source_owned_numeric_solution');
  // The same learner work, source text, graph, and tutor history without a
  // solution-route declaration must earn the same concept evidence. A route
  // receipt may finish the lesson, but must not add a LIT transition of its own.
  const withoutRoutes = structuredClone(q17);
  delete withoutRoutes.solution_routes;
  const conceptOnlySession = buildInitialSession(withoutRoutes);
  conceptOnlySession.history.push({ role: 'assistant', content: lesson.start.attempt.json.response });
  let conceptOnlyResult;
  for (const turn of lesson.turns.slice(0, 3)) {
    conceptOnlyResult = commit(withoutRoutes, conceptOnlySession, turn);
  }
  assert.equal(conceptOnlyResult.solutionCompletion, undefined);
  assert.deepEqual(result.graphDelta, conceptOnlyResult.graphDelta,
    'the route receipt must not introduce an additional concept transition');
  assert.deepEqual(session.conceptStates, conceptOnlySession.conceptStates,
    'route completion must not convert its receipt into concept mastery');
});
check('exact history cannot flatten a wrong divisor into trusted downstream evidence', () => {
  const session = buildInitialSession(q17);
  session.history.push({ role: 'assistant', content: lesson.start.attempt.json.response });
  for (const turn of lesson.turns.slice(0, 2)) commit(q17, session, turn);
  const wrong = structuredClone(lesson.turns[2]);
  wrong.submitted_message = wrong.submitted_message.replace(
    'sin(∠ADB) = 49.33 × sin(135°) / 73',
    'sin(∠ADB) = 49.33 × sin(135°) / 72',
  );
  const result = commit(q17, session, wrong);
  assert.equal(result.solutionCompletion, undefined);
  assert.notEqual(session.conceptStates.computes_sin_d, 'LIT');
});

console.log('\n2. FINITE SOURCE ANGLE IDENTITIES');
const pairs = q17.concepts.sets_angle_d_sine_law.proportion_validation.pairs;
check('both ray orders for each source angle preserve the source pairing', () => {
  assert.equal(sineLawSetupEvidence('sin(ADB)/AB = sin(ABD)/AD', pairs), true);
  assert.equal(sineLawSetupEvidence('sin(BDA)/AB = sin(DBA)/AD', pairs), true);
});
check('a different ray at D and reversed sides remain distinct', () => {
  assert.equal(sineLawSetupEvidence('sin(CDB)/AB = sin(ABD)/AD', pairs), false);
  assert.equal(sineLawSetupEvidence('sin(ADB)/AD = sin(ABD)/AB', pairs), false);
  assert.equal(evidence(q17, 'finds_angle_d', '∠CDB ≈ 28.5°'), false);
  assert.equal(evidence(q17, 'finds_angle_d', '∠ABD ≈ 28.5°'), false);
});
check('Q6 accepts both source ray orders at A, not the angle at C', () => {
  assert.equal(evidence(q6, 'applies_inverse_sine', '∠BAC ≈ 49°'), true);
  assert.equal(evidence(q6, 'applies_inverse_sine', '∠CAB ≈ 49°'), true);
  assert.equal(evidence(q6, 'applies_inverse_sine', '∠BCA ≈ 49°'), false);
});
check('Q6 sine-law pairs transfer through both ray orders without swapping sides', () => {
  const q6Pairs = q6.concepts.substitutes_values.proportion_validation.pairs;
  assert.equal(sineLawSetupEvidence('120/sin(CAB)=128/sin(CBA)', q6Pairs), true);
  assert.equal(sineLawSetupEvidence('120/sin(BCA)=128/sin(CBA)', q6Pairs), false);
});

console.log('\n3. CONTINUATION SCOPE AND TRUTH');
const sinNode = q17.concepts.computes_sin_d;
check('default assertion splitting remains unchanged', () => {
  assert.deepEqual(assertionClauses('temperature = 6 * 7\n= 42'), ['temperature = 6 * 7', '= 42']);
});
check('the shared seam groups only an immediately contiguous owned continuation', () => {
  assert.deepEqual(assertionClausesWithNumericContinuations(
    'temperature = 6 * 7\n= 42', ['temperature'],
  ), ['temperature = 6 * 7 = 42']);
  assert.deepEqual(assertionClausesWithNumericContinuations(
    'temperature = 6 * 7\n\n= 42', ['temperature'],
  ), ['temperature = 6 * 7', '= 42']);
});
check('a supported terminal quantity-unit suffix stays attached to its owned chain', () => {
  assert.deepEqual(assertionClausesWithNumericContinuations(
    'BD = 73 * sin(16.5) / 0.7071\n≈ 29.3 cm', ['BD'],
  ), ['BD = 73 * sin(16.5) / 0.7071 ≈ 29.3 cm']);
  assert.deepEqual(assertionClausesWithNumericContinuations(
    'area = 80.2 * 20.7\n≈ 1660 cm²', ['area'],
  ), ['area = 80.2 * 20.7 ≈ 1660 cm²']);
  assert.deepEqual(assertionClausesWithNumericContinuations(
    'BD = 73 * sin(16.5) / 0.7071\n≈ 29.3 bananas', ['BD'],
  ), ['BD = 73 * sin(16.5) / 0.7071', '≈ 29.3 bananas']);
});
check('a literal-degree trig continuation keeps the established math grammar', () => {
  const node = { llm_judge_requires_evidence: true, numeric_validation: {
    expected: 0.5, tolerance: 0.001, required_keywords: { en: ['ratio'], fr: ['rapport'] },
  } };
  assert.deepEqual(assertionClausesWithNumericContinuations(
    'ratio = 1 / 2\n= sin(30°)\n= 0.5', ['ratio'],
  ), ['ratio = 1 / 2 = sin(30°) = 0.5']);
  assert.equal(conceptHasEvidence(node, 'ratio = 1 / 2\n= sin(30°)\n= 0.5', 'en'), true);
});
check('unit-labelled chains still validate every supported operation', () => {
  assert.equal(evidence(q17, 'finds_bd',
    'BD=73*sin(16.5°)/0.7071\n≈73*0.2840/0.7071\n≈29.3 cm'), true);
  assert.equal(evidence(q17, 'finds_bd',
    'BD=73*sin(16.5°)/0.8\n≈73*0.2840/0.7071\n≈29.3 cm'), false);
  assert.equal(evidence(q17, 'finds_bd',
    'BD=73*sin(16.5°)/0.7071\n≈29.3 bananas'), false);
});
check('wrong source divisor and false trig substitution cannot borrow a true terminal', () => {
  assert.equal(evidence(q17, 'computes_sin_d',
    'sin(∠ADB)=49.33*sin(135°)/72\n=49.33*0.7071/73\n≈0.478'), false);
  assert.equal(evidence(q17, 'computes_sin_d',
    'sin(∠ADB)=sin(30°)\n=0.9\n≈0.478'), false);
});
check('a wrong intermediate or final result cannot close the chain', () => {
  assert.equal(evidence(q17, 'computes_sin_d',
    'sin(∠ADB)=49.33*sin(135°)/73\n=49.33*0.819/73\n≈0.478'), false);
  assert.equal(evidence(q17, 'computes_sin_d',
    'sin(∠ADB)=49.33*sin(135°)/73\n=49.33*0.7071/73\n≈0.553'), false);
});
check('prose, questions and blank rows do not continue an owned assertion', () => {
  for (const message of [
    'sin(∠ADB)=49.33*sin(135°)/73\n\n≈0.478',
    'sin(∠ADB)=49.33*sin(135°)/73\nTherefore ≈0.478',
    'sin(∠ADB)=49.33*sin(135°)/73\n≈0.478?',
  ]) assert.equal(evidence(q17, 'computes_sin_d', message), false, message);
});
check('quoted, negated and hypothetical chains are not adopted proof', () => {
  assert.equal(evidence(q17, 'computes_sin_d', 'The tutor wrote "sin(∠ADB)=49.33*0.7071/73\n≈0.478".'), false);
  assert.equal(evidence(q17, 'computes_sin_d', 'sin(∠ADB) is not 0.478.'), false);
  assert.equal(evidence(q17, 'computes_sin_d', 'If sin(∠ADB)=49.33*0.7071/73, then it is 0.478.'), false);
});
check('an exact tutor copy remains excluded under history provenance', () => {
  const independent = independentEvidenceText(sinNode, exact, [{ role: 'assistant', content: exact }], 'en', { learnerCandidate: true });
  assert.equal(conceptHasEvidence(sinNode, independent, 'en', { cart: q17, conceptId: 'computes_sin_d' }), false);
});
check('a renamed non-geometric numeric quantity uses the same bounded seam', () => {
  const node = { llm_judge_requires_evidence: true, numeric_validation: {
    expected: 42, tolerance: 0, required_keywords: { en: ['temperature'], fr: ['température'] },
  } };
  assert.equal(conceptHasEvidence(node, 'temperature = 6 * 7\n= 42', 'en'), true);
  assert.equal(conceptHasEvidence(node, 'temperature = 6 * 7\n= 42 m', 'en'), true);
  assert.equal(conceptHasEvidence(node, 'temperature = 6 * 7\n= 42 widgets', 'en'), false);
  assert.equal(conceptHasEvidence(node, 'temperature = 6 * 8\n= 42', 'en'), false);
  assert.equal(conceptHasEvidence(node, 'other = 6 * 7\n= 42', 'en'), false);
  assert.equal(conceptHasEvidence(node, '42', 'en', { allowBareActiveNumeric: true }), true);
});

console.log(`\nMULTILINE QUANTITY EVIDENCE: GREEN (${checks} checks)`);
