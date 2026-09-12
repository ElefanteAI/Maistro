import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { prepareVisibleReply } from '../lib/session-orchestrator.js';
import { authoredClarificationTeachingContext } from '../lib/tutor-prompt.js';
import { buildSessionAtBlockedConcept } from '../lib/session-fixture.js';
import { getNextBlockedConcept } from '../lib/session-progress.js';
import { classifyStudentMove } from '../lib/student-move-classifier.js';
import { evaluateTutorReply } from '../lib/tutor-math-guard.js';

const cart = JSON.parse(readFileSync('data/cartridges/sec4/s4q17_trapezoid_area.json', 'utf8'));
const activeStepId = 'sets_angle_d_sine_law';
const message = 'Can you explain the height? Why BD rather than AD?';
const explanation = 'The height is the perpendicular distance between the parallel bases. BD has an acute angle of 45° with the base line, so its perpendicular component is BD × sin(45°). AD spans a different vertical distance.';
const fallback = 'Which side is opposite angle D in triangle ABD?';
let checks = 0;
function check(name, run) { run(); checks++; console.log(`ok ${name}`); }
function emit(reply, selected = true, stepId = activeStepId) {
  const session = buildSessionAtBlockedConcept(cart, stepId);
  const before = JSON.stringify(session);
  const options = { latestMessage: message, studentMove: classifyStudentMove(message),
    attempt: { kind: 'unverified_task', level: 'none' } };
  const context = authoredClarificationTeachingContext(cart, session, 'en', stepId, options);
  assert.ok(context);
  const result = prepareVisibleReply(reply, 'ollama', { coachedStepId: stepId }, {
    cart, session, message, locale: 'en', litAtTurnStart: session.litCount,
    targetIdAtTurnStart: stepId, wasAllLitAtTurnStart: false,
    authoredExplanationSelected: selected && Boolean(context),
    deps: { getNextBlockedConcept, buildLocalTutorReply: () => fallback,
      enforcePreMasteryCompletionBoundary: text => text,
      redactPreMasteryLeakage: text => text },
  });
  assert.equal(JSON.stringify(session), before, 'explanation cannot grant or mutate mastery');
  return result;
}
check('recorded contract conflict is red before selecting explanation delivery', () => {
  const guard = evaluateTutorReply(explanation, { cart, activeStepId,
    session: buildSessionAtBlockedConcept(cart, activeStepId), studentMessage: message,
    requireActiveQuestion: true });
  assert.ok(guard.failures.some(item => item.code === 'premastery_reply_without_question'));
  assert.notEqual(emit(explanation, false).visibleReply, explanation);
});
check('source-backed explanation survives draft and final guards without forced question', () => {
  const result = emit(explanation);
  assert.equal(result.visibleReply, explanation);
  assert.equal(result.replyMode, 'ollama');
});
check('false fraction arithmetic is still rejected on explanation delivery', () => {
  const result = emit('4(16/9)+9 = 64/9+9 = 73/9. This is how fractions combine.');
  assert.notEqual(result.visibleReply, '4(16/9)+9 = 64/9+9 = 73/9. This is how fractions combine.');
  assert.ok(result.emitOptions.guard_failures.includes('student_contract_bad_arithmetic'));
});
check('unearned active numerical height disclosure is still rejected', () => {
  const reply = 'The height is 20.68 cm. Use it in the area formula.';
  assert.notEqual(emit(reply, true, 'finds_height').visibleReply, reply);
});
check('empty replies remain invalid even without a question requirement', () => {
  assert.equal(evaluateTutorReply('', { requireActiveQuestion: false }).allow, false);
  assert.notEqual(emit('   ').visibleReply.trim(), '');
});
console.log(`CLARIFICATION DELIVERY: GREEN (${checks} checks; unchanged session on every path)`);
// Keep the discovered, pre-existing downstream gap visible rather than
// silently turning it into a passing active-step-only assertion.
const futureDisclosure = 'The height is 20.68 cm. Use it in the area formula.';
const baselineAllowsFuture = emit(futureDisclosure, false).visibleReply === futureDisclosure;
const currentAllowsFuture = emit(futureDisclosure, true).visibleReply === futureDisclosure;
console.log(`KNOWN FAILURE: future result disclosure at an earlier graph step: baseline=${baselineAllowsFuture}, current=${currentAllowsFuture}. Not a qualification pass.`);
