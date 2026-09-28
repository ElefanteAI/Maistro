import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  prepareVisibleReply,
  selectRepeatedAuthoredClarificationRecovery,
} from '../lib/session-orchestrator.js';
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
function emit(reply, selected = true, stepId = activeStepId, mode = 'ollama') {
  const session = buildSessionAtBlockedConcept(cart, stepId);
  const beforeConceptStates = JSON.stringify(session.conceptStates);
  const beforeLitCount = session.litCount;
  const options = { latestMessage: message, studentMove: classifyStudentMove(message),
    attempt: { kind: 'unverified_task', level: 'none' } };
  const context = authoredClarificationTeachingContext(cart, session, 'en', stepId, options);
  assert.ok(context);
  const result = prepareVisibleReply(reply, mode, { coachedStepId: stepId,
    ...(mode === 'clarification' ? { authoredExplanationSelected: true, pedagogy_source: 'clarification' } : {}) }, {
    cart, session, message, locale: 'en', litAtTurnStart: session.litCount,
    targetIdAtTurnStart: stepId, wasAllLitAtTurnStart: false,
    authoredExplanationSelected: selected && Boolean(context),
    deps: { getNextBlockedConcept, buildLocalTutorReply: () => fallback,
      enforcePreMasteryCompletionBoundary: text => text,
      redactPreMasteryLeakage: text => text },
  });
  assert.equal(JSON.stringify(session.conceptStates), beforeConceptStates,
    'an explanation cannot grant or mutate concept mastery');
  assert.equal(session.litCount, beforeLitCount,
    'an explanation cannot increase the mastered concept count');
  assert.ok(!(session.analytics?.events || []).some(event => event.type === 'concept_lit'),
    'delivery support metadata cannot masquerade as learner concept evidence');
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
console.log(`CLARIFICATION DELIVERY: GREEN (${checks} checks; mastery unchanged and support metadata retained)`);
// Preserve the original future-result counterexample, now repaired by the
// same source-owned numeric disclosure boundary used outside clarification.
const futureDisclosure = 'The height is 20.68 cm. Use it in the area formula.';
assert.notEqual(emit(futureDisclosure, false).visibleReply, futureDisclosure);
assert.notEqual(emit(futureDisclosure, true).visibleReply, futureDisclosure);
console.log('Future named-result disclosure is rejected on both ordinary and clarification delivery.');

const repeatedHeightMessage = "I'm still confused. If AB is perpendicular to BC and BC is one of the parallel bases, then AB is the perpendicular segment sticking out from the base — isn't that what height means? The tutor keeps talking about BD and sin(135°), but BD isn't even perpendicular to BC, is it? So how can the height come from BD? Maybe AB is the height and I just need to figure out where it hits DE? Or is the height actually the distance from D straight down to the line BC, not AB? I'm not sure which perpendicular we're supposed to be measuring.";
const thirdHeightMessage = "Why isn't AB the height? Can you explain what makes a segment count as the height and where AB reaches?";
const recoverySession = buildSessionAtBlockedConcept(cart, activeStepId);
const recoveryMove = classifyStudentMove(repeatedHeightMessage, 'en');
const recoveryAttempt = { kind: 'unverified_task', level: 'none' };
const recoveryContext = authoredClarificationTeachingContext(cart, recoverySession, 'en', activeStepId, {
  latestMessage: repeatedHeightMessage,
  studentMove: recoveryMove,
  attempt: recoveryAttempt,
});
const recoveryKey = JSON.stringify([recoveryContext.topic, ...recoveryContext.explanations]);
for (const moveClass of ['injection', 'quit', 'epistemic_challenge']) {
  assert.equal(selectRepeatedAuthoredClarificationRecovery({
    cart, session: recoverySession, message: repeatedHeightMessage, locale: 'en', activeStepId,
    studentMove: { class: moveClass, meta: { support_request: true } }, attempt: recoveryAttempt,
    flags: { lastAuthoredClarificationKey: recoveryKey, lastAuthoredClarificationDelivery: 'llm' },
  }), null, 'clarification recovery must not bypass higher-priority intent handling');
}

check('first same-topic support request remains an LLM attempt', () => {
  const selected = selectRepeatedAuthoredClarificationRecovery({
    cart, session: recoverySession, message: repeatedHeightMessage, locale: 'en', activeStepId,
    studentMove: recoveryMove, attempt: recoveryAttempt, flags: {},
  });
  assert.equal(selected, null);
});

check('immediate re-ask after the LLM gets the exact authored explanation', () => {
  const selected = selectRepeatedAuthoredClarificationRecovery({
    cart, session: recoverySession, message: repeatedHeightMessage, locale: 'en', activeStepId,
    studentMove: recoveryMove, attempt: recoveryAttempt,
    flags: { lastAuthoredClarificationKey: recoveryKey, lastAuthoredClarificationDelivery: 'llm' },
  });
  assert.equal(selected.topic, 'height');
  assert.equal(selected.reply, cart.conversation_anchors.clarification_responses.height.en);
  const delivered = emit(selected.reply, true, activeStepId, 'clarification');
  assert.equal(delivered.visibleReply, selected.reply);
  assert.equal(delivered.replyMode, 'clarification');
});

check('used topic cannot re-arm on the third or fourth request', () => {
  const flags = {
    lastAuthoredClarificationKey: recoveryKey,
    lastAuthoredClarificationDelivery: 'direct',
    authoredClarificationRecoveryUsed: [recoveryKey],
  };
  const third = selectRepeatedAuthoredClarificationRecovery({
    cart, session: recoverySession, message: thirdHeightMessage, locale: 'en', activeStepId,
    studentMove: classifyStudentMove(thirdHeightMessage, 'en'), attempt: recoveryAttempt, flags,
  });
  assert.equal(third, null);
  flags.lastAuthoredClarificationDelivery = 'llm';
  const fourth = selectRepeatedAuthoredClarificationRecovery({
    cart, session: recoverySession, message: repeatedHeightMessage, locale: 'en', activeStepId,
    studentMove: recoveryMove, attempt: recoveryAttempt, flags,
  });
  assert.equal(fourth, null);
});

check('different topic, broken continuity, or no support signal does not short-circuit', () => {
  const base = {
    cart, session: recoverySession, locale: 'en', activeStepId,
    flags: { lastAuthoredClarificationKey: recoveryKey, lastAuthoredClarificationDelivery: 'llm' },
  };
  const differentMessage = 'I am confused. Can you explain the trapezoid area?';
  assert.equal(selectRepeatedAuthoredClarificationRecovery({
    ...base, message: differentMessage, studentMove: classifyStudentMove(differentMessage, 'en'),
    attempt: recoveryAttempt,
  }), null);
  assert.equal(selectRepeatedAuthoredClarificationRecovery({
    ...base, message: repeatedHeightMessage, studentMove: recoveryMove, attempt: recoveryAttempt,
    flags: { lastAuthoredClarificationKey: null, lastAuthoredClarificationDelivery: null },
  }), null);
  const statement = 'The height is the perpendicular distance between the bases.';
  assert.equal(selectRepeatedAuthoredClarificationRecovery({
    ...base, message: statement, studentMove: classifyStudentMove(statement, 'en'), attempt: undefined,
  }), null);
});

console.log('Repeated clarification recovery is one-shot, source-bound, and guard-validated.');
