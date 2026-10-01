import fs from 'node:fs';
import assert from 'node:assert/strict';
import { compileCartridge } from '../../../../../../../../lib/cartridge-compiler.js';
import { assessSolutionRouteTurn } from '../../../../../../../../lib/solution-completion.js';
import { buildTutorPrompt } from '../../../../../../../../lib/tutor-prompt.js';
const dir = new URL('./', import.meta.url);
const read = name => JSON.parse(fs.readFileSync(new URL(name, dir), 'utf8'));
const lesson = read('q2-grounded-pilot-lesson.json');
const cart = compileCartridge(JSON.parse(fs.readFileSync('data/cartridges/sec3/s3q02_polynomial_expansion.json', 'utf8')));
const turn = lesson.turns[0];
const message = turn.submitted_message;
const messageIndex = lesson.messages.findIndex(item => item.role === 'learner' && item.content === message);
const history = lesson.messages.slice(0, messageIndex).map(item => ({ role: item.role === 'learner' ? 'user' : 'assistant', content: item.content }));
const assessment = assessSolutionRouteTurn(cart, message, history, 'en', turn.n);
const prompt = buildTutorPrompt(cart, { history, conceptStates: {}, litCount: 0, totalConcepts: 5, analytics: { events: [] } }, 'en', turn.state_before.active_step_id, {
  latestMessage: message, openConcern: true, mathAssessment: assessment,
  openConcernSourceOptions: [],
});
const modelMessages = [{ role: 'system', content: prompt }, { role: 'user', content: message }];
const orchestrator = fs.readFileSync('lib/session-orchestrator.js', 'utf8');
const exactAssessmentInPrompt = prompt.includes(JSON.stringify(assessment));
const sourcePurposeReferencePresent = prompt.includes('The booklet instead writes each squared bracket as a repeated product');
const attributionGuardPresent = prompt.includes('do not transfer that attribution to this learner');
const routeBranchSkipsStaticForContract = orchestrator.includes('if (completionConcern && !continuingOpenConcern && !cart.problem_contract)');
const selectorBranchUsesContextualGeneration = orchestrator.includes('const authoredSelectionDelivery = contextualProblemContractConcern ? false');
const callerPassesAssessment = orchestrator.includes('openConcern: true,\n            mathAssessment,');
assert.equal(assessment.observed_errors.length, 0);
assert.ok(assessment.claims.some(claim => claim.assessment === 'validated' && claim.raw_span === '16x² − 8x + 1'));
assert.ok(assessment.claims.some(claim => claim.assessment === 'validated' && claim.raw_span === '9x² − 12x + 4'));
assert.ok(assessment.claims.some(claim => claim.assessment === 'unknown' && claim.role === 'proposed'
  && /\[\(4x − 1\)\(3x − 2\)\]²/u.test(claim.raw_span || '')));
assert.ok(exactAssessmentInPrompt && sourcePurposeReferencePresent && attributionGuardPresent);
assert.ok(modelMessages.some(item => item.role === 'user' && item.content === message));
assert.ok(routeBranchSkipsStaticForContract && selectorBranchUsesContextualGeneration && callerPassesAssessment);
const result = {
  schema: 'maestro.q2-purpose-boundary-attempt2-result.v1',
  scope: 'Deterministic actual-caller data and prompt wiring check only; no LLM/provider, lesson, rendering, or claim that a generated reply would be correct. Uses full retained actual turn 1 and its actual preceding history.',
  actual_turn1: {
    message_sha256: (await import('node:crypto')).createHash('sha256').update(message).digest('hex'),
    observed_errors: assessment.observed_errors,
    validated_square_spans: assessment.claims.filter(claim => claim.assessment === 'validated').map(claim => claim.raw_span),
    unknown_claims: assessment.claims.filter(claim => claim.assessment === 'unknown').length,
  },
  generation_wiring: {
    current_user_message_is_full_exact_text: modelMessages.some(item => item.role === 'user' && item.content === message),
    exact_math_assessment_serialized_in_system_prompt: exactAssessmentInPrompt,
    connected_problem_contract_question_context_and_transformations_present: sourcePurposeReferencePresent,
    source_pronouns_explicitly_not_learner_attribution: attributionGuardPresent,
    generic_contract_skips_static_authored_reply: routeBranchSkipsStaticForContract,
    generic_contract_skips_catalog_selection_and_uses_existing_generation: selectorBranchUsesContextualGeneration,
    actual_math_assessment_passed_by_orchestrator: callerPassesAssessment,
  },
  attribution_rule: 'Only describe the route this learner states using; source wording is reference and does not establish learner ownership/adoption.',
  unchanged_logic: { completion_or_receipt_source_edited: false, tutor_evidence_or_provenance_source_edited: false, owned_error_correction_branch_edited: false },
  limits: { provider_calls: 0, actual_lessons: 0, model_calls: 0, new_schema_or_response_interface: false },
};
fs.writeFileSync(new URL('purpose-boundary-attempt2-result.json', dir), JSON.stringify(result, null, 2));
console.log(JSON.stringify(result, null, 2));

