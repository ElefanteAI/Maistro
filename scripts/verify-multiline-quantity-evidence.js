import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { conceptHasEvidence } from '../lib/concept-evidence.js';
import { applyOrchestratorAdvancement } from '../lib/concept-evaluator.js';
import { independentEvidenceText } from '../lib/evidence-provenance.js';
import { assertionClauses, assertionClausesWithNumericContinuations } from '../lib/numeric-result-evidence.js';
import { sineLawSetupEvidence } from '../lib/proportion-evidence.js';
import { answerTaskReceipt, bindTutorQuestion, sourceSubtaskAttempt } from '../lib/recovery-action.js';
import { classifyStudentMove } from '../lib/student-move-classifier.js';
import { buildInitialSession } from '../lib/session-fixture.js';
import { getNextBlockedConcept } from '../lib/session-progress.js';

const q17 = JSON.parse(readFileSync('data/cartridges/sec4/s4q17_trapezoid_area.json', 'utf8'));
const q6 = JSON.parse(readFileSync('data/cartridges/sec4/s4q06_sine_law.json', 'utf8'));
const lesson = JSON.parse(readFileSync(
  'data/benchmarks/lessons/s4q17_normal_2026-09-12T21-34-21-582Z.json', 'utf8',
));
const replay = JSON.parse(readFileSync(
  'data/benchmarks/q17-multiline-student-replay-20260912.json', 'utf8',
));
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
check('the prior finite-name declaration cannot recognize the exact saved target names', () => {
  const baseline = structuredClone(q17);
  baseline.concepts.sets_angle_d_sine_law.proportion_validation.pairs[0].angles = ['D', 'd'];
  baseline.concepts.sets_angle_d_sine_law.proportion_validation.pairs[1].angles = ['135'];
  baseline.concepts.computes_sin_d.numeric_validation.required_keywords = { en: ['sin(D)', 'sin D'], fr: ['sin(D)', 'sin D'] };
  baseline.concepts.finds_angle_d.numeric_validation.required_keywords = { en: ['D', 'angle D'], fr: ['D', 'angle D'] };
  assert.equal(evidence(baseline, 'computes_sin_d', exact), false);
  assert.equal(evidence(baseline, 'finds_angle_d', exact), false);
});
check('the exact replay T3 validates every demonstrated numeric result', () => {
  assert.equal(evidence(q17, 'sets_angle_d_sine_law', exact), true);
  assert.equal(evidence(q17, 'computes_sin_d', exact), true);
  assert.equal(evidence(q17, 'finds_angle_d', exact), true);
  assert.equal(evidence(q17, 'finds_bd', exact), true);
  assert.equal(evidence(q17, 'finds_height', exact), true);
  assert.equal(evidence(q17, 'computes_area', exact), true);
});
check('exact saved history retains all corrected downstream work', () => {
  const session = buildInitialSession(q17);
  session.history.push({ role: 'assistant', content: lesson.start.attempt.json.response });
  for (const turn of lesson.turns.slice(0, 3)) commit(q17, session, turn);
  for (const id of ['computes_sin_d', 'finds_angle_d', 'finds_bd', 'finds_height', 'computes_area']) {
    assert.equal(session.conceptStates[id], 'LIT', id);
  }
  assert.equal(Object.values(session.conceptStates).every(state => state === 'LIT'), true);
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
  commit(q17, session, wrong);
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
