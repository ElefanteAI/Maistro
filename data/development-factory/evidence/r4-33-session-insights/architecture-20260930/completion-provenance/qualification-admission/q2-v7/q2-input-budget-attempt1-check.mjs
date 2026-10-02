import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildSessionAtBlockedConcept } from '../../../../../../../../lib/session-fixture.js';
import { buildTutorGuardRepairPrompt, buildTutorPrompt } from '../../../../../../../../lib/tutor-prompt.js';

const evidenceRoot = new URL('.', import.meta.url);
const observation = JSON.parse(readFileSync(new URL('q2-fixed-model-serialized-observation.json', evidenceRoot), 'utf8'));
const cart = JSON.parse(readFileSync(new URL('../../../../../../../../data/cartridges/sec3/s3q02_polynomial_expansion.json', import.meta.url), 'utf8'));
const currentMessage = observation.actual_student_inputs[3];
const originalQuestion = observation.actual_student_inputs[0];
const session = buildSessionAtBlockedConcept(cart, 'multiplies_binomials');
session.history = [
  { role: 'user', content: 'OLDER STUDENT MESSAGE THAT MUST NOT REPLACE THE CURRENT INPUT'.repeat(20) },
  { role: 'assistant', content: observation.turns[2].json.response },
];
const assessment = {
  status: 'observed_current_message_only',
  claims: [
    { claim_id: 'current-claim-1', raw_text: '(12x² − 11x + 2)² = … + 44x …', verdict: 'contradicted', credit: false },
    { claim_id: 'current-claim-2', raw_text: 'x = 1 gives 97, not 9', verdict: 'supported', credit: true },
    { claim_id: 'current-claim-3', raw_text: 'the omitted sign calculation', verdict: 'unknown', credit: false },
  ],
};
const prompt = buildTutorPrompt(cart, session, 'en', 'multiplies_binomials', {
  latestMessage: currentMessage,
  openConcern: true,
  teachingQuestion: { question: originalQuestion, turn: 1 },
  mathAssessment: assessment,
});

assert(prompt.includes(originalQuestion), 'original learner question remains exact');
assert(prompt.includes(JSON.stringify(assessment)), 'current supported/unknown/contradicted evidence remains exact');
assert(prompt.includes('CONNECTED BOOKLET AND QUESTION REFERENCES'), 'connected source context remains');
for (const item of cart.problem_contract.learner_questions.items) {
  assert(prompt.includes(item.question.en), `QA reference retained: ${item.id}`);
}
for (const item of cart.problem_contract.transformations.items) {
  if (item.origin === 'source_solution') {
    assert(prompt.includes(item.before.en) && prompt.includes(item.after.en), `source math retained: ${item.id}`);
  }
}
assert(!prompt.includes('CURRENT STEP:'), 'duplicate generic graph/catalog prompt removed for contract concern');

const orchestrator = readFileSync(new URL('../../../../../../../../lib/session-orchestrator.js', import.meta.url), 'utf8');
assert(orchestrator.includes("{ role: 'user', content: message }"), 'exact current learner message is appended as the user message');
assert(orchestrator.includes('historyForTutorRequest(session, compactConcernTurn)'), 'history reduction is centralized');
assert((orchestrator.match(/enforceConcernRequestBytes\(/gu) || []).length >= 5, 'main and repair/selection calls enforce the same serialized-byte ceiling');
assert(orchestrator.includes('return priorTutorReply ? [priorTutorReply] : []'), 'only whole prior Tutor records are retained in compact concern history');

const inputMessages = [
  { role: 'system', content: prompt },
  { role: 'assistant', content: observation.turns[2].json.response },
  { role: 'user', content: currentMessage },
];
const serializedInputBytes = Buffer.byteLength(JSON.stringify(inputMessages), 'utf8');
assert(serializedInputBytes <= 6144, `focused retained turn fits byte cap (${serializedInputBytes} bytes)`);
const repairSystem = buildTutorGuardRepairPrompt({
  contextPrompt: prompt,
  locale: 'en',
  openConcern: true,
  failureCodes: ['student_contract_bad_arithmetic'],
  failureDetails: [{ code: 'student_contract_bad_arithmetic' }],
  rejectedReply: observation.turns[3].json.response,
});
const repairMessages = [
  { role: 'system', content: repairSystem },
  { role: 'assistant', content: observation.turns[2].json.response },
  { role: 'user', content: currentMessage },
];
const repairInputBytes = Buffer.byteLength(JSON.stringify(repairMessages), 'utf8');
assert(repairInputBytes <= 6144, `focused repair input fits byte cap (${repairInputBytes} bytes)`);
console.log(JSON.stringify({
  status: 'PASS_FOCUSED_PROMPT_AND_ASSEMBLY',
  checks: 10 + cart.problem_contract.learner_questions.items.length + cart.problem_contract.transformations.items.filter(item => item.origin === 'source_solution').length,
  current_message_sha256: (await import('node:crypto')).createHash('sha256').update(currentMessage).digest('hex'),
  original_question_sha256: (await import('node:crypto')).createHash('sha256').update(originalQuestion).digest('hex'),
  system_prompt_utf8_bytes: Buffer.byteLength(prompt, 'utf8'),
  focused_main_input_utf8_bytes: serializedInputBytes,
  focused_repair_input_utf8_bytes: repairInputBytes,
  byte_ceiling: 6144,
  byte_limit_is_not_a_token_count: true,
  history_policy: 'exact current message + exact original question + latest whole Tutor reply; older dialogue records omitted for contract concerns',
  inference_calls: 0,
}, null, 2));
