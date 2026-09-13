import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildSessionAtBlockedConcept } from '../lib/session-fixture.js';
import { classifyStudentMove } from '../lib/student-move-classifier.js';
import { sourceSubtaskAttempt } from '../lib/recovery-action.js';
import {
  authoredClarificationTeachingContext,
  buildTutorPrompt,
} from '../lib/tutor-prompt.js';
import { evaluateTutorReply } from '../lib/tutor-math-guard.js';

const q17 = JSON.parse(readFileSync('data/cartridges/sec4/s4q17_trapezoid_area.json', 'utf8'));
const q17Lesson = JSON.parse(readFileSync(
  'data/benchmarks/lessons/s4q17_normal_2026-09-12T21-13-01-576Z.json',
  'utf8',
));
const q6 = JSON.parse(readFileSync('data/cartridges/sec4/s4q06_sine_law.json', 'utf8'));
const s3 = JSON.parse(readFileSync('data/cartridges/sec3/s3q02_polynomial_expansion.json', 'utf8'));

let checks = 0;
function check(name, run) {
  run();
  checks += 1;
  console.log(`  ok  ${name}`);
}

function q17PromptTurn(turnIndex) {
  const activeStepId = turnIndex === 0 ? 'understands_goal' : 'sets_angle_d_sine_law';
  const session = buildSessionAtBlockedConcept(q17, activeStepId);
  session.history = [{
    role: 'assistant',
    content: turnIndex === 0
      ? q17Lesson.start.attempt.json.response
      : q17Lesson.turns[0].tutor_response,
  }];
  const message = q17Lesson.turns[turnIndex].submitted_message;
  const studentMove = classifyStudentMove(message, 'en');
  const attempt = sourceSubtaskAttempt(q17, session, activeStepId, message, 'en');
  const options = { latestMessage: message, studentMove, attempt };
  return {
    session,
    message,
    activeStepId,
    studentMove,
    attempt,
    context: authoredClarificationTeachingContext(q17, session, 'en', activeStepId, options),
    prompt: buildTutorPrompt(q17, session, 'en', activeStepId, options),
  };
}

console.log('1. EXACT Q17 SUPPORT SIGNALS');

for (const turnIndex of [0, 1]) {
  check(`recorded Q17 turn ${turnIndex + 1} selects focused height clarification`, () => {
    const result = q17PromptTurn(turnIndex);
    assert.ok(result.studentMove.meta?.support_request || result.attempt?.clarificationRequest
      || result.attempt?.kind === 'unverified_task');
    assert.deepEqual(result.context?.explanations, [q17.conversation_anchors.clarification_responses.height.en]);
    assert.match(result.prompt, /AUTHORITATIVE CLARIFICATION TASK/);
    assert.match(result.prompt, /Explain the relevant relationship directly before any next question/);
    assert.match(result.prompt, /A follow-up question is optional/);
    assert.doesNotMatch(result.prompt, /SOURCE-BACKED OPERATIONS|TUTOR BRIEF/);
  });
}

check('pre-fix Q17 context lacks the source-specific BD projection explanation', () => {
  const legacy = structuredClone(q17);
  delete legacy.conversation_anchors.clarification_responses.height;
  const current = q17PromptTurn(1);
  const context = authoredClarificationTeachingContext(legacy, current.session, 'en', current.activeStepId, {
    latestMessage: current.message,
    studentMove: current.studentMove,
    attempt: current.attempt,
  });
  assert.ok(!context?.explanations?.some(text => /AD is not the side being projected/.test(text)));
  assert.ok(current.context?.explanations.some(text => /AD is not the side being projected/.test(text)));
});

console.log('\n2. SHARED SELECTION AND PRIORITY');

check('an existing Q6 clarification uses the same focused prompt path', () => {
  const session = buildSessionAtBlockedConcept(q6, 'applies_inverse_sine');
  const message = 'I am not sure what inverse sine means. Could you explain inverse sine?';
  const studentMove = classifyStudentMove(message, 'en');
  const options = { latestMessage: message, studentMove, attempt: { kind: 'unverified_task', level: 'none' } };
  const context = authoredClarificationTeachingContext(q6, session, 'en', 'applies_inverse_sine', options);
  assert.deepEqual(context?.explanations, [q6.conversation_anchors.clarification_responses.inverse_sine.en]);
  assert.match(buildTutorPrompt(q6, session, 'en', 'applies_inverse_sine', options),
    /AUTHORITATIVE CLARIFICATION TASK/);
});

check('a matching topic without an existing support signal keeps ordinary prompt behavior', () => {
  const session = buildSessionAtBlockedConcept(q17, 'understands_goal');
  const message = 'The height is the perpendicular distance.';
  const studentMove = classifyStudentMove(message, 'en');
  const options = { latestMessage: message, studentMove };
  assert.equal(authoredClarificationTeachingContext(q17, session, 'en', 'understands_goal', options), null);
  const prompt = buildTutorPrompt(q17, session, 'en', 'understands_goal', options);
  assert.doesNotMatch(prompt, /AUTHORITATIVE CLARIFICATION TASK/);
  assert.match(prompt, /RELEVANT AUTHORED EXPLANATIONS/);
});

check('a support signal without a matching authored clarification keeps ordinary behavior', () => {
  const noMatch = structuredClone(q17);
  noMatch.conversation_anchors.clarification_responses = {
    orthogonal_projection: noMatch.conversation_anchors.clarification_responses.height,
  };
  const session = buildSessionAtBlockedConcept(noMatch, 'understands_goal');
  const message = 'I am stuck and need help with the next step.';
  const studentMove = classifyStudentMove(message, 'en');
  const options = { latestMessage: message, studentMove };
  assert.equal(authoredClarificationTeachingContext(noMatch, session, 'en', 'understands_goal', options), null);
  assert.doesNotMatch(buildTutorPrompt(noMatch, session, 'en', 'understands_goal', options),
    /AUTHORITATIVE CLARIFICATION TASK/);
});

check('default prompt without turn support remains unchanged', () => {
  const session = buildSessionAtBlockedConcept(q17, 'understands_goal');
  const prompt = buildTutorPrompt(q17, session, 'en', 'understands_goal');
  assert.doesNotMatch(prompt, /AUTHORITATIVE CLARIFICATION TASK/);
  assert.match(prompt, /FINAL RESPONSE CONTRACT/);
});

check('a declared misconception outranks matching clarification context', () => {
  const session = buildSessionAtBlockedConcept(q17, 'computes_sin_d');
  const message = 'For the height, I think sin(D) = 0.55, and I am not sure.';
  const options = {
    latestMessage: message,
    studentMove: classifyStudentMove(message, 'en'),
    attempt: { kind: 'unverified_task', level: 'none' },
  };
  assert.equal(authoredClarificationTeachingContext(
    q17, session, 'en', 'computes_sin_d', options,
  ), null);
  const prompt = buildTutorPrompt(q17, session, 'en', 'computes_sin_d', options);
  assert.doesNotMatch(prompt, /AUTHORITATIVE CLARIFICATION TASK/);
  assert.match(prompt, /INCORRECT ATTEMPT/);
});

check('verified solution-route teaching outranks matching clarification context', () => {
  const withClarification = structuredClone(s3);
  withClarification.conversation_anchors.clarification_responses.why = {
    en: 'Explain the selected method.', fr: 'Explique la méthode choisie.',
  };
  const session = buildSessionAtBlockedConcept(withClarification, 'expands_first_square');
  const message = "I'd rather combine them first — since a²b² = (ab)², I can do [(4x-1)(3x-2)]² = (12x² - 11x + 2)² and expand that. Why do we need to expand each square individually? Isn't that just extra work?";
  const options = {
    latestMessage: message,
    studentMove: classifyStudentMove(message, 'en'),
    attempt: { kind: 'unverified_task', level: 'none' },
  };
  assert.equal(authoredClarificationTeachingContext(
    withClarification, session, 'en', 'expands_first_square', options,
  ), null);
  const prompt = buildTutorPrompt(withClarification, session, 'en', 'expands_first_square', options);
  assert.match(prompt, /CHOSEN METHOD/);
  assert.doesNotMatch(prompt, /AUTHORITATIVE CLARIFICATION TASK/);
});

console.log('\n3. DELIVERY GUARDS REMAIN AUTHORITATIVE');

check('focused prompting does not permit a leaked blocked height result', () => {
  const session = buildSessionAtBlockedConcept(q17, 'finds_height');
  const verdict = evaluateTutorReply('The height is 20.68 cm. What should you calculate next?', {
    cart: q17,
    session,
    activeStepId: 'finds_height',
    studentMessage: 'Could you explain how to get the height?',
    requireActiveQuestion: false,
    locale: 'en',
  });
  assert.equal(verdict.allow, false);
});

check('focused prompting does not permit false source arithmetic', () => {
  const session = buildSessionAtBlockedConcept(q17, 'finds_height');
  const verdict = evaluateTutorReply('Since 73 × 0.707 = 20.7, use that projection. Which side should you project?', {
    cart: q17,
    session,
    activeStepId: 'finds_height',
    studentMessage: 'Could you explain how to get the height?',
    requireActiveQuestion: false,
    locale: 'en',
  });
  assert.equal(verdict.allow, false);
});

check('a volunteered wrong downstream result receives its own teaching references', () => {
  const session = buildSessionAtBlockedConcept(q17, 'sets_angle_d_sine_law');
  const before = JSON.stringify(session);
  const message = 'BD = 113.55 cm. h = 80.3 cm. Is my calculation right?';
  const prompt = buildTutorPrompt(q17, session, 'en', 'sets_angle_d_sine_law', {
    latestMessage: message, studentMove: classifyStudentMove(message, 'en'),
  });
  assert.match(prompt, /SOURCE-VERIFIED NUMERIC CONFLICT/);
  assert.match(prompt, /included angle/);
  assert.match(prompt, /authored method is not compulsory/);
  assert.doesNotMatch(prompt, /CURRENT STEP:|TUTOR BRIEF|AUTHORITATIVE CLARIFICATION TASK/);
  assert.equal(JSON.stringify(session), before);
});

check('numeric-conflict teaching transfers through declarations, not question identities', () => {
  const cart = { concepts: {
    setup: {},
    later: {
      numeric_validation: { expected: 12, tolerance: 0.1, required_keywords: { en: ['width'], fr: ['largeur'] } },
      formula_explanation: { en: 'Width is area divided by length.', fr: 'La largeur est l’aire divisée par la longueur.' },
    },
  }, concept_order: ['setup', 'later'], problem_text: { en: 'Find the rectangle width.', fr: 'Trouve la largeur du rectangle.' } };
  const session = { conceptStates: { setup: 'BLOCKED', later: 'UNLIT' }, history: [] };
  const prompt = buildTutorPrompt(cart, session, 'en', 'setup', { latestMessage: 'width = 50' });
  assert.match(prompt, /SOURCE-VERIFIED NUMERIC CONFLICT/);
  assert.match(prompt, /Width is area divided by length/);
  for (const message of ['width = 12', 'Is width = 50?', 'Someone wrote "width = 50".', 'If width = 50, would this work?']) {
    assert.doesNotMatch(buildTutorPrompt(cart, session, 'en', 'setup', { latestMessage: message }), /SOURCE-VERIFIED NUMERIC CONFLICT/);
  }
});

console.log(`\nCLARIFICATION PROMPT: GREEN (${checks} checks)`);
