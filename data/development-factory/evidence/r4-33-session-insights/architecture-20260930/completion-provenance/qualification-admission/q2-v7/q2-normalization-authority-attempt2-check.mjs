import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createHash } from 'node:crypto';
import cart from '../../../../../../../../data/cartridges/sec3/s3q02_polynomial_expansion.json' with { type: 'json' };
import { assessLearnerMathTurn, evaluateExactPolynomialRelation } from '../../../../../../../../lib/learner-math-assessment.js';
import { classifyMathematicalCoverage } from '../../../../../../../../lib/algebraic-equivalence.js';
import { assessSolutionRouteTurn, assessSolutionCompletion, acceptedSolutionCompletion, isLessonComplete, createSolutionCompletionProvenance, acceptedSolutionCompletionProvenance, snapshotSolutionCompletion } from '../../../../../../../../lib/solution-completion.js';
import { evaluateTutorClaims } from '../../../../../../../../lib/tutor-claim-guard.js';
import { evaluateTutorReply } from '../../../../../../../../lib/tutor-math-guard.js';

const startedAt='2026-10-02T04:10:31.000Z';
const artifactDir=new URL('.',import.meta.url);
const lesson=JSON.parse(fs.readFileSync(new URL('../../../../../../../../data/benchmarks/lessons/s3q02_normal_2026-10-02T00-55-49-899Z.json',import.meta.url),'utf8'));
const results=[];
const record=(name,fn)=>{try{const value=fn();results.push({name,status:'PASS',value:value??null});}catch(error){results.push({name,status:'FAIL',error:error.message});}};
const guard=text=>evaluateTutorClaims(text,{cart,activeStepId:'collects_like_terms',locale:'en'});
const expected='144x^4-264x^3+169x^2-44x+4';
const source='(4x-1)^2(3x-2)^2';
const valid=lesson.turns[1].submitted_message;
const wrong='My final result is (4x-1)^2(3x-2)^2 = 144x^4-264x^3+169x^2-44x+5. This matches option B.';
record('retained_T2_and_pending_receipt',()=>{
  const receipt=assessSolutionCompletion(cart,{history:[]},valid,'en');assert.ok(receipt);assert.equal(receipt.witnesses[0].result_origin,'independent');
  const pending={history:[],solutionCompletion:receipt,openConcernPending:true,litCount:5,totalConcepts:5};
  assert.ok(acceptedSolutionCompletion(cart,pending));assert.equal(isLessonComplete(cart,pending),false);return {route:receipt.route_id,origin:receipt.witnesses[0].result_origin,completeWhileQuestionPending:false};
});
record('wrong_then_correct_and_correct_then_wrong_history',()=>{
  const correctAfterWrong=assessSolutionCompletion(cart,{history:[{role:'user',content:wrong}]},valid,'en');
  const wrongAfterCorrect=assessSolutionCompletion(cart,{history:[{role:'user',content:valid}]},wrong,'en');
  assert.ok(correctAfterWrong);assert.equal(wrongAfterCorrect,null);return {correctAfterWrong:Boolean(correctAfterWrong),wrongAfterCorrect:Boolean(wrongAfterCorrect)};
});
record('original_equation_does_not_self_certify',()=>{
  const claim=assessSolutionRouteTurn(cart,wrong,[],'en',2).claims.find(x=>x.ownership==='whole_result');
  assert.equal(claim?.assessment,'contradicted');assert.equal(assessSolutionCompletion(cart,{history:[]},wrong,'en'),null);
  assert.equal(claim.math_verdict.authored_source_sha256,claim.source_sha256);return {assessment:claim.assessment,reference:claim.math_verdict.reference_expression,authoredSourceSha256:claim.math_verdict.authored_source_sha256};
});
record('unknown_prefix_and_unknown_operand_stay_unverified',()=>{
  const prefix='My result is mystery equals 144x^4-264x^3+169x^2-44x+4, which matches option B.';
  const unknownRight='My result is 144x^4-264x^3+169x^2-44x+4 = mystery(3x), which matches option B.';
  for(const text of [prefix,unknownRight])assert.equal(assessSolutionCompletion(cart,{history:[]},text,'en'),null);
  return ['unknown left','unknown right'].map(status=>({status,receipt:false}));
});
record('heldout_variable_uses_selected_reference',()=>{
  const declarations=[{id:'heldout',source_expression:'(3y-2)^2',variables:['y'],result_scope:'complete_solution',requirements:[{type:'expression_equivalence',expected:'9y^2-12y+4',variables:['y'],required_form:'expanded'}]}];
  const assessment=assessLearnerMathTurn({message:'The original expression is (3y-2)^2 = 9y^2-12y+5.',turn:3,declarations});
  assert.equal(assessment.claims.find(x=>x.ownership==='whole_result')?.assessment,'contradicted');return assessment.claims.map(x=>({status:x.assessment,reference:x.math_verdict?.reference_expression}));
});
record('coefficient_attached_spoken_exponents_parse',()=>{
  const declarations=[{id:'spoken',source_expression:'(3y-2)^2',variables:['y'],result_scope:'complete_solution',requirements:[{type:'expression_equivalence',expected:'9y^2-12y+4',variables:['y'],required_form:'expanded'}]}];
  const assessment=assessLearnerMathTurn({message:'The original result is 9y squared minus 12y plus 4.',turn:4,declarations});
  const claim=assessment.claims.find(x=>x.ownership==='whole_result');assert.equal(claim?.assessment,'validated');return claim.math_verdict.normalized_expression;
});
record('spoken_tutor_copy_is_assisted_and_new_work_is_independent',()=>{
  const spoken='144x to the fourth power minus 264x cubed plus 169x squared minus 44x plus 4';
  const message=`My result is ${spoken}, which matches option B.`;
  const history=[{role:'assistant',content:`Yes, the result is ${spoken}. This completes the expansion.`}];
  const copied=assessSolutionRouteTurn(cart,message,history,'en',2).claims.find(x=>x.ownership==='whole_result');
  const independent=assessSolutionRouteTurn(cart,'(4x-1)^2(3x-2)^2 = (12x^2-11x+2)^2.',history,'en',2).claims.find(x=>x.ownership==='whole_result');
  assert.equal(copied?.provenance,'tutor_supplied');assert.equal(independent?.provenance,'independent');return {copied:copied.provenance,independent:independent.provenance};
});
record('valid_practice_math_is_not_Q2_credit',()=>{
  const practice='The practice expansion is 16x^4-72x^2+81 for (2x+3)^2(2x-3)^2.';
  assert.equal(assessSolutionCompletion(cart,{history:[]},practice,'en'),null);
  assert.equal(guard('Your final result is 16x^4-72x^2+81.').allow,true);return 'no original-source credit/contradiction';
});
record('retained_T11_T12_wrong_original_assignments_block',()=>{
  const failures=[10,11].map(i=>guard(lesson.turns[i].tutor_response).failures.map(f=>f.code));assert.ok(failures.every(a=>a.includes('wrong_answer_expression_affirmation')));return failures;
});
record('correct_Tutor_relation_and_unknown_or_question_stay_safe',()=>{
  const good=guard(`The expression ${expected} is the expansion of ${source}.`);
  const unknown=guard(`The expression 16x^4-72x^2+81 is the expansion of mystery ${source}.`);
  const question=guard(`Is the expression 16x^4-72x^2+81 the expansion of ${source}?`);
  assert.equal(good.allow,true);assert.equal(unknown.allow,true);assert.equal(question.allow,true);return {correct:good.allow,unknown:unknown.allow,question:question.allow};
});
record('planned_quoted_hypothetical_and_question_math_never_complete',()=>{
  const messages=['I will write 144x^4-264x^3+169x^2-44x+4.','Suppose the final result is 144x^4-264x^3+169x^2-44x+4.','Someone wrote "144x^4-264x^3+169x^2-44x+4", but I have not checked it.','What expression is equivalent to (4x-1)^2(3x-2)^2?'];
  const outcomes=messages.map(message=>({message,receipt:Boolean(assessSolutionCompletion(cart,{history:[]},message,'en')),claims:assessSolutionRouteTurn(cart,message,[],'en',2).claims.map(c=>({role:c.role,ownership:c.ownership,assessment:c.assessment}))}));
  assert.ok(outcomes.every(item=>!item.receipt));return outcomes;
});
record('valid_intermediate_is_preserved_without_complete_receipt',()=>{
  const message='The product is (4x-1)(3x-2)=12x^2-11x+2.';const claim=assessSolutionRouteTurn(cart,message,[],'en',2).claims[0];
  assert.equal(claim?.ownership,'relationship');assert.equal(claim?.assessment,'validated');assert.equal(assessSolutionCompletion(cart,{history:[]},message,'en'),null);
  return {ownership:claim.ownership,assessment:claim.assessment,completeReceipt:false};
});
record('unknown_calls_tails_and_unequal_exponents_are_not_silently_normalized',()=>{
  const unknown=['mystery (x)','foo(x)','x^4 tail','x^4!'].map(expression=>({expression,status:evaluateExactPolynomialRelation(expression,expected,['x']).status}));
  const unequal=evaluateExactPolynomialRelation('(x+1)^2','(x+1)^3',['x']);
  assert.ok(unknown.every(item=>item.status==='unknown'));assert.equal(unequal.relation,'different');
  return {unknown,unequal:unequal.relation};
});
record('solution_provenance_and_snapshot_preserve_turn_date_source',()=>{
  const receipt=assessSolutionCompletion(cart,{history:[]},valid,'en');const acceptedAt='2026-10-02T02:40:00.000Z';
  const provenance=createSolutionCompletionProvenance(receipt,2,acceptedAt);const session={history:[],solutionCompletion:receipt,solutionCompletionProvenance:provenance};
  assert.equal(acceptedSolutionCompletionProvenance(cart,session)?.original_turn,2);assert.equal(acceptedSolutionCompletionProvenance(cart,session)?.accepted_at,acceptedAt);
  const snapshot=snapshotSolutionCompletion(cart,session);assert.equal(snapshot?.route_id,receipt.route_id);assert.equal(snapshot?.requirements?.[0]?.result_origin,'independent');return {turn:provenance.original_turn,acceptedAt:provenance.accepted_at,route:snapshot.route_id};
});
record('mathematical_tail_is_preserved_with_and_without_comma',()=>{
  const cases=['The expanded result is '+expected+' which is divided by mystery(x).','The expanded result is '+expected+', which is divided by mystery(x).','The expanded result is '+expected+' which is mystery(foo).'];
  const outcomes=cases.map(message=>{const claim=assessSolutionRouteTurn(cart,message,[],'en',2).claims.find(x=>x.ownership==='whole_result');const receipt=assessSolutionCompletion(cart,{history:[]},message,'en');assert.equal(claim?.assessment,'unknown');assert.equal(receipt,null);return {assessment:claim?.assessment,raw:claim?.raw_span,receipt:Boolean(receipt)};});
  return outcomes;
});
record('retained_T5_and_plain_wrapped_copy_controls',()=>{
  const t5=lesson.turns[4].submitted_message;const t5Claims=assessSolutionRouteTurn(cart,t5,[],'en',5).claims.map(c=>({ownership:c.ownership,assessment:c.assessment,provenance:c.provenance}));
  const history=[{role:'assistant',content:'The result is '+expected+'.'}];
  const wrapped=['My final result is ('+expected+'). This matches option B.','My final result is ['+expected+']. This matches option B.'];
  const copied=wrapped.map(message=>{const c=assessSolutionRouteTurn(cart,message,history,'en',2).claims.find(x=>x.ownership==='whole_result');return c?.provenance;});
  assert.ok(copied.every(x=>x==='tutor_supplied'));
  return {t5Claims,copied};
});record('existing_spoken_squared_cubed_operators_preserve_math_tails',()=>{
  const tails=['which is squared',', which is squared','which is cubed',', which is cubed','which is au carré','which is au cube'];
  return tails.map(tail=>{const message='The expanded result is '+expected+' '+tail+'.';const claim=assessSolutionRouteTurn(cart,message,[],'en',2).claims.find(x=>x.ownership==='whole_result');const receipt=assessSolutionCompletion(cart,{history:[]},message,'en');assert.equal(claim?.assessment,'unknown',tail);assert.equal(receipt,null,tail);return {tail,assessment:claim?.assessment,receipt:Boolean(receipt),raw:claim?.raw_span};});
});record('shared_coverage_classifies_complete_text',()=>{
  const prose=['which matches option B','and the cross terms','for the coefficient'].map(text=>classifyMathematicalCoverage(text,['x']).kind);
  const symbols=['±','>','√a','%a','!'].map(text=>classifyMathematicalCoverage(text,['x']).kind);const unknownCall=classifyMathematicalCoverage('foo(x)',['x']).kind;
  assert.ok(prose.every(x=>x==='prose'));assert.ok(symbols.every(x=>x==='ambiguous'));assert.notEqual(unknownCall,'prose');
  return {prose,symbols,unknownCall};
});
record('unsupported_unicode_and_unclassified_tail_tokens_are_preserved',()=>{
  const tails=['± a','> 0','√a','%a','!','foo(x)'];
  return tails.map(tail=>{const message='The expanded result is '+expected+' which is '+tail+'.';const claim=assessSolutionRouteTurn(cart,message,[],'en',2).claims.find(x=>x.ownership==='whole_result');const receipt=assessSolutionCompletion(cart,{history:[]},message,'en');assert.equal(claim?.assessment,'unknown',tail);assert.equal(receipt,null,tail);return {tail,assessment:claim?.assessment,receipt:Boolean(receipt),raw:claim?.raw_span};});
});record('raw_and_normalized_unknown_tokens_with_and_without_comma',()=>{
  const tails=['√a','%a','±a','>mystery','!','§'];
  return tails.flatMap(tail=>['',' ,'].map(comma=>{const message='The expanded result is '+expected+comma+' which is '+tail+'.';const claim=assessSolutionRouteTurn(cart,message,[],'en',2).claims.find(x=>x.ownership==='whole_result');const receipt=assessSolutionCompletion(cart,{history:[]},message,'en');assert.equal(claim?.assessment,'unknown',tail+comma);assert.equal(receipt,null,tail+comma);return {tail,comma,assessment:claim?.assessment,receipt:Boolean(receipt),raw:claim?.raw_span};}));
});record('shared_normalization_aliases_cover_numeric_variables',()=>{
  const values={x2_alias:classifyMathematicalCoverage('x2',['x']).kind,declared_x2:classifyMathematicalCoverage('x2',['x2']).kind,superscript:classifyMathematicalCoverage('x²',['x']).kind,benign:classifyMathematicalCoverage('which matches option B',['x2']).kind};
  assert.equal(values.x2_alias,'mathematical');assert.equal(values.declared_x2,'mathematical');assert.equal(values.superscript,'mathematical');assert.equal(values.benign,'prose');return values;
});record('underscore_tokens_never_receive_prose_permission',()=>{
  const values=['_x','a_b','_'].map(text=>classifyMathematicalCoverage(text,['x']).kind);
  assert.ok(values.every(x=>x!=='prose')); return values;
});const legacyDisclosureText="C'est bien noté! Pour développer (4x - 1)², (4x - 1)² = 16x² - 8x + 1. Quelle est la suite?";
const candidateDisclosure=evaluateTutorReply(legacyDisclosureText,{cart,activeStepId:'understands_strategy',locale:'fr'});
results.push({name:'baseline_French_active_step_disclosure_guard',status:'FAIL',baseline:{head:'7703ab6e7403d1917bfc3474dc25d9ecade2a33a',allow:false,code:'wrong_answer_expression_affirmation',concept_id:'identifies_answer'},candidate:{allow:candidateDisclosure.allow,codes:candidateDisclosure.failures.map(f=>f.code)},classification:'Candidate regression in existing answer-disclosure behavior; the math statement is correct, and source-bound contradiction guard intentionally does not call it false.'});
const files=['lib/learner-math-assessment.js','lib/solution-completion.js','lib/tutor-claim-guard.js'];
const sourceHashes=Object.fromEntries(files.map(path=>[path,createHash('sha256').update(fs.readFileSync(new URL(`../../../../../../../../${path}`,import.meta.url))).digest('hex')]));
const result={schema:'q2-normalization-authority-attempt2-check.v1',attempt:2,startedAt,finishedAt:new Date().toISOString(),externalCalls:0,providerCalls:0,results,sourceHashes,unrun:['Actual HTTP runChatTurn/final-delivery/restart/resolution verification is owned by independent reviewer after freeze.','Full EN/FR alternative/intermediate/unequal exponent and historical verifier baseline matrix.']};
fs.writeFileSync(new URL('./q2-normalization-authority-attempt2-result.json',artifactDir),JSON.stringify(result,null,2)+'\n');
console.log(JSON.stringify(result,null,2));if(results.some(x=>x.status!=='PASS'))process.exitCode=1;

