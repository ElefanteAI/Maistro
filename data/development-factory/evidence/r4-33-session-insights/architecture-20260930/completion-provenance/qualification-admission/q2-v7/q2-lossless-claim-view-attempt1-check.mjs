import assert from 'node:assert/strict';
import fs from 'node:fs';
import { assessSolutionCompletion, assessSolutionRouteTurn } from '../../../../../../../../lib/solution-completion.js';
import { evaluateTutorReply } from '../../../../../../../../lib/tutor-math-guard.js';
import { expressionEquivalentEvidence } from '../../../../../../../../lib/algebraic-equivalence.js';
import { buildMathClaimView, mathClaimRelations } from '../../../../../../../../lib/math-claim-view.js';

const record=JSON.parse(fs.readFileSync('data/benchmarks/lessons/s3q02_normal_2026-10-02T00-55-49-899Z.json','utf8'));
const cart=JSON.parse(fs.readFileSync('data/cartridges/sec3/s3q02_polynomial_expansion.json','utf8'));
const turn=record.turns[1], message=turn.submitted_message;
const history=record.messages.slice(0,3).map(item=>({role:item.role==='learner'?'user':'assistant',content:item.content}));
const session={history,conceptStates:{...turn.state_before.concept_states},litCount:turn.state_before.lit_count,totalConcepts:turn.state_before.total_concepts};
const assessed=assessSolutionRouteTurn(cart,message,history,'en',2);
const whole=assessed.claims.find(claim=>claim.ownership==='whole_result');
assert.equal(whole?.role,'adopted');
assert.equal(whole?.provenance,'independent');
assert.equal(whole?.math_view?.complete,true);
assert.equal(whole?.assessment,'validated');
const receipt=assessSolutionCompletion(cart,session,message,'en');
assert.equal(receipt?.route_id,'verified_expansion');
assert.equal(receipt?.witnesses?.[0]?.result_origin,'independent');
assert.equal(whole.raw_span,'144x⁴ − 264x³ + 169x² − 44x + 4,');

const view=(raw,start=0,end=raw.length)=>buildMathClaimView({raw,frame:{start:0,end:raw.length},span:{start,end},variables:['x']});
const decimal=view('1,5x^2');
const spacedCall=view('x^2 + 1 foo (x)');
const operatorTail=view('x^2 + 1!');
const malformed=view('(x+1))^2');
const unknownPrefix=view('mystery 144x^4-264x^3+169x^2-44x+4',8);
const introducedPrefix=view('My result is 2x+1',13);
assert.equal(decimal.complete,true);
assert.match(decimal.normalized_expression,/^1\.5x\^2$/u);
assert.equal(spacedCall.complete,false);
assert.equal(operatorTail.complete,false);
assert.equal(malformed.complete,false);
assert.equal(unknownPrefix.complete,false);
assert.equal(introducedPrefix.complete,true);
assert.equal(introducedPrefix.source_map[0].source_start,13);
assert.equal(Object.isFrozen(introducedPrefix.source_map),true);

const wrongAssignment='16x^4-72x^2+81 is the correct expansion of (4x-1)^2(3x-2)^2.';
const rightAssignment='16x^4-72x^2+81 is the correct expansion of (2x+3)^2(2x-3)^2.';
const wrongPair=mathClaimRelations(wrongAssignment,['x'])[0];
const rightPair=mathClaimRelations(rightAssignment,['x'])[0];
assert.ok(wrongPair&&rightPair);
const equivalent=(pair)=>expressionEquivalentEvidence(pair.left.normalized_expression,{type:'expression_equivalence',expected:pair.right.normalized_expression,variables:['x']});
assert.equal(equivalent(wrongPair),false);
assert.equal(equivalent(rightPair),true);
const badTutor=record.turns[10];
const guard=evaluateTutorReply(badTutor.tutor_response,{cart,activeStepId:badTutor.state_after.active_step_id,
  session:{history:[],conceptStates:badTutor.state_after.concept_states,litCount:badTutor.state_after.lit_count,totalConcepts:badTutor.state_after.total_concepts},
  studentMessage:badTutor.submitted_message,requireActiveQuestion:false,locale:'en'});
assert.ok(guard.failures.some(failure=>failure.code==='wrong_answer_expression_affirmation'));

console.log(JSON.stringify({schema:'q2-lossless-claim-view-attempt1-check-v1',session_id:record.session_id,
  t2:{claim_id:whole.id,raw_span:whole.raw_span,view_status:whole.math_view.status,assessment:whole.assessment,receipt:receipt.route_id},
  coverage:{decimal:{complete:decimal.complete,normalized:decimal.normalized_expression},spaced_call:spacedCall.complete,operator_tail:operatorTail.complete,malformed_grouping:malformed.complete,unknown_prefix:unknownPrefix.complete,recognized_prefix:{complete:introducedPrefix.complete,map_start:introducedPrefix.source_map[0].source_start,map_frozen:Object.isFrozen(introducedPrefix.source_map)}},
  relation_controls:{wrong_original_assignment_equivalent:equivalent(wrongPair),valid_practice_relation_equivalent:equivalent(rightPair),actual_t11_guard_codes:guard.failures.map(failure=>failure.code)},
  actual_provider_calls:0,limitations:['The retained actual lesson was not rerun.','Other requested adversarial/math/provenance matrix cases are not represented by this focused check.']},null,2));
