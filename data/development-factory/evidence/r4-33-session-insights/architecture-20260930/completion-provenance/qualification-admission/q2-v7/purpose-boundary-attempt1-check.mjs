import fs from 'node:fs';
import crypto from 'node:crypto';
import assert from 'node:assert/strict';
import { compileCartridge } from '../../../../../../../../lib/cartridge-compiler.js';
import { assessSolutionRouteTurn } from '../../../../../../../../lib/solution-completion.js';
import { sourceGroundedConcernCandidate } from '../../../../../../../../lib/authored-teaching-selection.js';
const dir = new URL('./', import.meta.url);
const read = name => JSON.parse(fs.readFileSync(new URL(name, dir), 'utf8'));
const lesson = read('q2-grounded-pilot-lesson.json');
const raw = JSON.parse(fs.readFileSync('data/cartridges/sec3/s3q02_polynomial_expansion.json', 'utf8'));
const cart = compileCartridge(raw);
function check(text, history = [], turn = 1, c = cart) {
  const assessment = assessSolutionRouteTurn(c, text, history, 'en', turn);
  const candidate = sourceGroundedConcernCandidate({ cart: c, session: { history }, studentMessage: text, locale: 'en', mathAssessment: assessment });
  return { observed_errors: assessment.observed_errors.length, claim_assessments: assessment.claims.map(item => item.assessment), candidate: candidate && { id: candidate.id, kind: candidate.kind, text: candidate.text } };
}
const fullActual = lesson.turns.map(turn => {
  const messageIndex = lesson.messages.findIndex(message => message.role === 'learner' && message.content === turn.submitted_message);
  const history = lesson.messages.slice(0, messageIndex).map(message => ({ role: message.role === 'learner' ? 'user' : 'assistant', content: message.content }));
  return { turn: turn.n, result: check(turn.submitted_message, history, turn.n) };
});
const first = fullActual[0].result;
const last = fullActual.at(-1).result;
assert.equal(cart.solution_routes[0].teaching_explanation, undefined);
assert.equal(first.observed_errors, 0);
assert.equal(first.candidate.id, 'conversation_anchors.clarification_responses.support_02');
assert.equal(first.candidate.kind, 'clarification');
assert.doesNotMatch(first.candidate.text, /Which stated relationship does not match|does not match\?/i);
assert.equal(last.observed_errors, 0);
// Retain the actual turn-14 output even when repetition guards suppress an already-delivered source.
const renamed = structuredClone(cart);
renamed.conversation_anchors.clarification_responses.source_purpose_card = renamed.conversation_anchors.clarification_responses.support_02;
delete renamed.conversation_anchors.clarification_responses.support_02;
const renamedCheck = check(lesson.turns[0].submitted_message, [], 1, renamed);
assert.equal(renamedCheck.candidate.id, 'conversation_anchors.clarification_responses.source_purpose_card');
const unseenGivens = 'I expanded (q+3)^2 and (2q-5)^2 separately and multiplied. Could multiplying the brackets first and squaring be equally valid?';
const unseenOriginal = check(unseenGivens);
const unseenRenamed = check(unseenGivens, [], 1, renamed);
assert.equal(unseenOriginal.candidate.id, 'conversation_anchors.clarification_responses.support_02');
assert.equal(unseenRenamed.candidate.id, 'conversation_anchors.clarification_responses.source_purpose_card');
assert.equal(unseenOriginal.observed_errors, 0);
const wrong = ['(4x-1)^2=(4x-1)*(3x-2). Why does my method work?', '(16x²−8x+1)^2=(12x²−11x+2)^2. Why does my method work?'];
const falseCases = wrong.map(text => check(text));
assert.ok(falseCases.every(result => result.observed_errors > 0 && result.candidate.kind === 'observed_math_error_correction'));
const unequal = check('(4x-1)^2*(3x-2)^2 = 144x^4-264x^3+169x^2-44x^5+4. Why is this result wrong?');
assert.ok(unequal.observed_errors > 0 && unequal.candidate.kind === 'observed_math_error_correction');
const hypothetical = check('Suppose q(x)=(12x²−11x+2)^2. Why might someone call that a valid route?');
assert.equal(hypothetical.observed_errors, 0);
assert.doesNotMatch(hypothetical.candidate?.text || '', /Which stated relationship does not match|does not match\?/i);
const result = {
  schema: 'maestro.q2-purpose-boundary-attempt1-result.v1',
  scope: 'Full retained actual 14-turn user text with preceding user/assistant history replayed through deterministic assessment and concern candidate selection; plus changed-support-ID, false, unequal-exponent and hypothetical controls. This does not replay live orchestration, delivery, resolution or product outcome.',
  full_actual_turns: fullActual.map(item => ({ turn: item.turn, observed_errors: item.result.observed_errors, candidate_id: item.result.candidate?.id, candidate_kind: item.result.candidate?.kind, contains_mismatch_question: /Which stated relationship does not match|does not match\?/i.test(item.result.candidate?.text || '') })),
  actual_turn1: first,
  actual_turn14: last,
  renamed_support_id: { id: renamedCheck.candidate?.id, observed_errors: renamedCheck.observed_errors },
  unseen_different_givens: { original_id: unseenOriginal.candidate?.id, renamed_id: unseenRenamed.candidate?.id, observed_errors: unseenOriginal.observed_errors },
  supported_false_equations: falseCases.map(item => ({ observed_errors: item.observed_errors, candidate_kind: item.candidate?.kind, candidate_id: item.candidate?.id })),
  unequal_exponent: { observed_errors: unequal.observed_errors, candidate_kind: unequal.candidate?.kind, candidate_id: unequal.candidate?.id },
  hypothetical_unknown: { observed_errors: hypothetical.observed_errors, candidate_kind: hypothetical.candidate?.kind, contains_mismatch_question: /Which stated relationship does not match|does not match\?/i.test(hypothetical.candidate?.text || '') },
  compiled_route_teaching_explanation_present: Boolean(cart.solution_routes[0].teaching_explanation),
  no_provider_or_lesson: true,
};
fs.writeFileSync(new URL('purpose-boundary-attempt1-result.json', dir), JSON.stringify(result, null, 2));
console.log(JSON.stringify({ full_actual_turns: result.full_actual_turns, renamed_support_id: result.renamed_support_id, supported_false_equations: result.supported_false_equations, unequal_exponent: result.unequal_exponent, hypothetical_unknown: result.hypothetical_unknown, compiled_route_teaching_explanation_present: result.compiled_route_teaching_explanation_present }, null, 2));


