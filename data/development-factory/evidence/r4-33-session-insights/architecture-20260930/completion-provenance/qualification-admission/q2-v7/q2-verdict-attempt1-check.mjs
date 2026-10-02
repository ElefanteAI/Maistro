import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createHash } from 'node:crypto';
import cart from '../../../../../../../../data/cartridges/sec3/s3q02_polynomial_expansion.json' with { type: 'json' };
import { evaluateExactPolynomialRelation } from '../../../../../../../../lib/learner-math-assessment.js';
import { assessSolutionCompletion, assessSolutionRouteTurn, acceptedSolutionCompletion, isLessonComplete } from '../../../../../../../../lib/solution-completion.js';
import { evaluateTutorClaims } from '../../../../../../../../lib/tutor-claim-guard.js';

const lesson=JSON.parse(fs.readFileSync('data/benchmarks/lessons/s3q02_normal_2026-10-02T00-55-49-899Z.json','utf8'));
const results=[];
const record=(name,fn)=>{try{const value=fn();results.push({name,status:'PASS',value:value??null});}catch(error){results.push({name,status:'FAIL',error:error.message});}};
const guard=text=>evaluateTutorClaims(text,{cart,activeStepId:'collects_like_terms',locale:'en'});
record('retained_T2_exact_receipt_and_identity',()=>{
  const turn=lesson.turns[1];const receipt=assessSolutionCompletion(cart,{history:[{role:'assistant',content:lesson.turns[0].tutor_response}]},turn.submitted_message,'en');
  assert.ok(receipt);assert.equal(receipt.witnesses[0].result_origin,'independent');assert.match(receipt.witnesses[0].result_claim_id,/^[a-f0-9]{64}$/);return {route_id:receipt.route_id,claim_id:receipt.witnesses[0].result_claim_id,origin:receipt.witnesses[0].result_origin};
});
record('pending_concern_still_blocks_lesson_completion',()=>{
  const turn=lesson.turns[1];const receipt=assessSolutionCompletion(cart,{history:[]},turn.submitted_message,'en');const state={solutionCompletion:receipt,history:[],openConcernPending:true,litCount:5,totalConcepts:5};
  assert.ok(acceptedSolutionCompletion(cart,state));assert.equal(isLessonComplete(cart,state),false);return {receiptAccepted:true,lessonComplete:false};
});
record('correct_practice_is_not_Q2_completion',()=>{
  const practice='The practice expansion is 16x^4-72x^2+81 for (2x+3)^2(2x-3)^2.';
  assert.equal(assessSolutionCompletion(cart,{history:[]},practice,'en'),null);return 'no Q2 receipt';
});
record('retained_T11_and_T12_false_assignments_block',()=>{
  const failures=[10,11].map(index=>guard(lesson.turns[index].tutor_response).failures.map(f=>f.code));
  assert.ok(failures.every(list=>list.includes('wrong_answer_expression_affirmation')));return failures;
});
record('supported_true_and_practice_relations_do_not_block',()=>{
  const original=guard('The expression 144x^4-264x^3+169x^2-44x+4 is the expansion of (4x-1)^2(3x-2)^2.');
  const practice=guard('The expression 16x^4-72x^2+81 is the expansion of (2x+3)^2(2x-3)^2.');
  assert.equal(original.allow,true);assert.equal(practice.allow,true);return {original:original.allow,practice:practice.allow};
});
record('unsupported_math_remains_unknown',()=>{
  const unknown=evaluateExactPolynomialRelation('foo(x)','144x^4-264x^3+169x^2-44x+4',['x']);
  const tail=evaluateExactPolynomialRelation('16x^4-72x^2+81 extra','144x^4-264x^3+169x^2-44x+4',['x']);
  assert.equal(unknown.status,'unknown');assert.equal(tail.status,'unknown');assert.ok(Object.isFrozen(unknown));return {call:unknown.status,tail:tail.status,deeplyFrozen:Object.isFrozen(unknown)};
});
record('changed_math_verdict_is_counterexample',()=>{
  const verdict=evaluateExactPolynomialRelation('16x^4-72x^2+81','144x^4-264x^3+169x^2-44x+4',['x']);assert.equal(verdict.relation,'different');return verdict.relation;
});
record('unsupported_enclosing_prefix_cannot_receive_receipt',()=>{
  const message='My result is mystery 144x^4-264x^3+169x^2-44x+4, which matches option B.';
  const claims=assessSolutionRouteTurn(cart,message,[],'en',1).claims;
  assert.ok(claims.some(claim=>claim.ownership==='whole_result'&&claim.math_verdict?.status==='unknown'));
  assert.equal(assessSolutionCompletion(cart,{history:[]},message,'en'),null);return 'unknown/no receipt';
});
record('unbound_intermediate_is_not_graded_against_route_result',()=>{
  const claims=assessSolutionRouteTurn(cart,'The expression is 16x^4-72x^2+81.',[],'en',1).claims;
  assert.ok(claims.every(claim=>claim.ownership!=='whole_result'||claim.assessment!=='contradicted'));
  return claims.map(claim=>({ownership:claim.ownership,assessment:claim.assessment}));
});
record('explicit_wrong_final_result_is_guarded',()=>{
  const result=guard('Your final result is 16x^4-72x^2+81.');
  assert.equal(result.allow,false);return result.failures.map(failure=>failure.code);
});
const sourceHashes=Object.fromEntries(['lib/learner-math-assessment.js','lib/solution-completion.js','lib/tutor-claim-guard.js'].map(file=>[file,createHash('sha256').update(fs.readFileSync(file)).digest('hex')]));
const result={schema:'q2-exact-verdict-attempt1-check.v1',externalCalls:0,results,sourceHashes};
const out='data/development-factory/evidence/r4-33-session-insights/architecture-20260930/completion-provenance/qualification-admission/q2-v7/q2-verdict-attempt1-result.json';
fs.writeFileSync(out,JSON.stringify(result,null,2)+'\n');console.log(JSON.stringify(result,null,2));
if(results.some(item=>item.status!=='PASS'))process.exitCode=1;
