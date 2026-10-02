import assert from 'node:assert/strict';
import fs from 'node:fs';
import { assessSolutionCompletion, assessSolutionRouteTurn } from '../../../../../../../../lib/solution-completion.js';
import { evaluateTutorReply } from '../../../../../../../../lib/tutor-math-guard.js';
import { expressionEquivalentEvidence } from '../../../../../../../../lib/algebraic-equivalence.js';
import { buildMathClaimView, mathClaimRelations } from '../../../../../../../../lib/math-claim-view.js';

const record=JSON.parse(fs.readFileSync('data/benchmarks/lessons/s3q02_normal_2026-10-02T00-55-49-899Z.json','utf8'));
const cart=JSON.parse(fs.readFileSync('data/cartridges/sec3/s3q02_polynomial_expansion.json','utf8'));
const history=record.messages.slice(0,3).map(item=>({role:item.role==='learner'?'user':'assistant',content:item.content}));
const t2=record.turns[1],s2={history,conceptStates:t2.state_before.concept_states,litCount:t2.state_before.lit_count,totalConcepts:t2.state_before.total_concepts};
const route=assessSolutionRouteTurn(cart,t2.submitted_message,history,'en',2);
const whole=route.claims.find(claim=>claim.ownership==='whole_result');
assert.equal(whole.math_view.complete,true);assert.equal(whole.math_view.status,'supported');
assert.equal(whole.role,'adopted');assert.equal(whole.provenance,'independent');assert.equal(whole.assessment,'validated');
assert.equal(whole.raw_span,'144x⁴ − 264x³ + 169x² − 44x + 4,');
assert.equal(assessSolutionCompletion(cart,s2,t2.submitted_message,'en')?.route_id,'verified_expansion');

const spoken='My result is 144x to the fourth power minus 264x cubed plus 169x squared minus 44x plus 4, which matches option B.';
const spokenIndependent=assessSolutionCompletion(cart,s2,spoken,'en');
assert.equal(spokenIndependent?.route_id,'verified_expansion');
const tutorCopies=[
  'Yes, the result is 144x^4-264x^3+169x^2-44x+4. This completes the expansion.',
  'The expression 144x to the fourth power minus 264x cubed plus 169x squared minus 44x plus 4. This completes the expansion.',
];
const copyResults=tutorCopies.map(content=>{
  const prior=[...history,{role:'assistant',content}];
  const claim=assessSolutionRouteTurn(cart,spoken,prior,'en',2).claims.find(item=>item.ownership==='whole_result');
  const receipt=assessSolutionCompletion(cart,{...s2,history:prior},spoken,'en');
  assert.equal(claim?.provenance,'tutor_supplied');assert.equal(receipt?.witnesses?.[0]?.result_origin,'assisted');
  return {provenance:claim.provenance,result_origin:receipt.witnesses[0].result_origin};
});

const t5=record.turns[4];
const t5History=record.messages.slice(0,9).map(item=>({role:item.role==='learner'?'user':'assistant',content:item.content}));
const t5Assessment=assessSolutionRouteTurn(cart,t5.submitted_message,t5History,'en',5);
const t5Receipt=assessSolutionCompletion(cart,{history:t5History,conceptStates:t5.state_before.concept_states,litCount:t5.state_before.lit_count,totalConcepts:t5.state_before.total_concepts},t5.submitted_message,'en');
assert.ok(t5Assessment.claims.every(claim=>claim.math_view?.schema==='maestro.math-claim-view.v1'));

const guardTurn=(index)=>{const turn=record.turns[index];return evaluateTutorReply(turn.tutor_response,{cart,activeStepId:turn.state_after.active_step_id,
  session:{history:[],conceptStates:turn.state_after.concept_states,litCount:turn.state_after.lit_count,totalConcepts:turn.state_after.total_concepts},
  studentMessage:turn.submitted_message,requireActiveQuestion:false,locale:'en'}).failures.map(failure=>failure.code);};
const t11Guard=guardTurn(10),t12Guard=guardTurn(11);
assert.ok(t11Guard.includes('wrong_answer_expression_affirmation'));
assert.ok(t12Guard.includes('wrong_answer_expression_affirmation'));

const wrong='16x^4-72x^2+81 is the correct expansion of (4x-1)^2(3x-2)^2.';
const validPractice='16x^4-72x^2+81 is the correct expansion of (2x+3)^2(2x-3)^2.';
const wrongPair=mathClaimRelations(wrong,['x'])[0],validPair=mathClaimRelations(validPractice,['x'])[0];
assert.ok(wrongPair&&validPair);
const isEquivalent=pair=>expressionEquivalentEvidence(pair.left.normalized_expression,{type:'expression_equivalence',expected:pair.right.normalized_expression,variables:['x']});
assert.equal(isEquivalent(wrongPair),false);assert.equal(isEquivalent(validPair),true);
assert.equal(mathClaimRelations('144x^4-264x^3+169x^2-44x+4 is the expansion of mystery (4x-1)^2(3x-2)^2.',['x']).length,0);
assert.equal(mathClaimRelations('144x^4-264x^3+169x^2-44x+4 is the expansion of foo (x).',['x']).length,0);
assert.ok(Object.isFrozen(wrongPair)&&Object.isFrozen(wrongPair.left.source_map)&&Object.isFrozen(wrongPair.variables));

const makeView=(raw,start=0,end=raw.length)=>buildMathClaimView({raw,frame:{start:0,end:raw.length},span:{start,end},variables:['x']});
const coverage={decimal:makeView('1,5x^2'),spacedCall:makeView('x^2+1 foo (x)'),operatorTail:makeView('x^2+1!'),malformed:makeView('(x+1))^2'),unknownPrefix:makeView('mystery 144x^4+1',8),recognizedPrefix:makeView('My result is 2x+1',13)};
assert.equal(coverage.decimal.normalized_expression,'1.5x^2');
for(const key of ['spacedCall','operatorTail','malformed','unknownPrefix'])assert.equal(coverage[key].complete,false);
assert.equal(coverage.recognizedPrefix.source_map[0].source_start,13);assert.ok(Object.isFrozen(coverage.recognizedPrefix.variables));

const totals={t2_receipt:'PASS',spoken_receipt:'PASS',spoken_and_ordinary_prose_copy:'PASS',t11_false_assignment_guard:'PASS',t12_false_assignment_guard:'PASS',unknown_rhs_prefixes:'PASS',practice_relation_pair:'PASS',t5:{claim_count:t5Assessment.claims.length,completion_receipt:t5Receipt?.route_id||null}};
console.log(JSON.stringify({schema:'q2-lossless-claim-view-attempt2-check-v1',session_id:record.session_id,results:totals,
  copy_results:copyResults,guards:{t11:t11Guard,t12:t12Guard},coverage:Object.fromEntries(Object.entries(coverage).map(([k,v])=>[k,{complete:v.complete,expression:v.normalized_expression,error:v.error}])),
  limits:{provider_calls:0,actual_lesson_rerun:false,unrun:['complete correct-wrong-B history replay','quote/hypothetical/planned and unequal-exponent matrices','full persistence/receipt-history verifier controls','held-out variable/givens and alternate-equation matrix']},
  baseline_failures:['verify-solution-completion.js fixture evidence_requirements[1] undefined, retained exact c84 failure','verify-solution-completion-integration.js expected product_then_square vs verified_expansion, retained exact c84 failure']},null,2));
