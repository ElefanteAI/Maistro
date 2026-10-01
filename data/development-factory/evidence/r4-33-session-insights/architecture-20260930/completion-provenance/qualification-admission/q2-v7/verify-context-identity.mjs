import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync,writeFileSync} from 'node:fs';
import {normalizeProblemContractV7} from '../../../../../../../../lib/cartridge-compiler.js';
import {assessSolutionCompletion,assessSolutionRouteTurn,acceptedSolutionCompletion,snapshotSolutionCompletion} from '../../../../../../../../lib/solution-completion.js';
import {sourceGroundedConcernCandidate} from '../../../../../../../../lib/authored-teaching-selection.js';
import {evaluateMathExpression} from '../../../../../../../../lib/algebraic-equivalence.js';
const cart=normalizeProblemContractV7(JSON.parse(readFileSync('data/cartridges/sec3/s3q02_polynomial_expansion.json','utf8')));
const source='(4x-1)^2*(3x-2)^2',correct='144x^4-264x^3+169x^2-44x+4';
const wrong='144x^4+264x^3-169x^2-44x+4';
const rows=[];
function check(name,fn){try{fn();rows.push({name,status:'PASS'});}catch(e){rows.push({name,status:'FAIL',error:e.stack});}}
function session(message){return {history:[{role:'assistant',content:'Compute the whole result.'},{role:'user',content:message},{role:'assistant',content:'Choice?'}]};}
for(const final of ['x^2','4','0','mystery(x)']) {
 check('latest final '+final+' blocks live/history certification',()=>{
  const text=`${source}=${correct}. My final answer is ${final}.`;
  assert.equal(assessSolutionCompletion(cart,session(text),'B'),null);
  assert.equal(assessSolutionCompletion(cart,session(''),text+' Option B'),null);
 });
 check('latest final '+final+' invalidates receipt and snapshot across reopen',()=>{
  const s=session(`${source}=${correct}.`); s.solutionCompletion=assessSolutionCompletion(cart,s,'B');s.history.push({role:'user',content:'B'});
  const snapshot=snapshotSolutionCompletion(cart,s);assert.ok(snapshot);
  s.history.push({role:'assistant',content:'Continue.'},{role:'user',content:`My final answer is ${final}.`});
  assert.equal(acceptedSolutionCompletion(cart,s),null);
  assert.equal(acceptedSolutionCompletion(cart,{...s,solutionCompletion:snapshot}),null);
  assert.equal(acceptedSolutionCompletion(cart,{history:[{role:'user',content:`My final answer is ${final}.`}],solutionCompletion:snapshot}),null);
 });
}
for(const text of ['The intermediate expression is x^8.','The x term is -44x.','The first square is 16x^2-8x+1.','The product is 12x^2-11x+2.']) check('separate work preserves conclusion: '+text,()=>assert.ok(assessSolutionCompletion(cart,session(`${source}=${correct}. ${text}`),'B')));
for(const text of ['(4x-1)^2=(4x-1)*(3x-2). Why does my method work?','(16x²−8x+1)^2=(12x²−11x+2)^2. Why does my method work?']) check('shared assessment and guarded correction: '+text,()=>{
 const mathAssessment=assessSolutionRouteTurn(cart,text,[], 'en',1);
 assert.equal(mathAssessment.observed_errors.length,1);
 const candidate=sourceGroundedConcernCandidate({cart,session:{history:[]},studentMessage:text,locale:'en',mathAssessment});
 assert.equal(candidate?.kind,'alternative_route_expression_mismatch');assert.ok(candidate.text.includes('do not match'));
});
check('hypothetical inequality unknown',()=>assert.equal(assessSolutionRouteTurn(cart,'If (4x-1)^2=(4x-1)*(3x-2), would it work?',[]).observed_errors.length,0));
check('true non-source equality adopted as final supersedes earlier correct result',()=>{
 const text=`${source}=${correct}. My final answer is x^2=x^2.`;
 const turn=assessSolutionRouteTurn(cart,text,[], 'en',1);
 assert.ok(turn.claims.some(claim=>claim.role==='adopted'&&claim.ownership==='whole_result'&&claim.result_scope==='complete_solution'&&claim.assessment==='contradicted'));
 assert.equal(assessSolutionCompletion(cart,session(text),'B','en'),null);
});
for(const final of ['My final answer is x^2.','My final answer is mystery(x).']) check('trimmed receipt history scans available newer final: '+final,()=>{
 const s=session(`${source}=${correct}.`);
 s.solutionCompletion=assessSolutionCompletion(cart,s,'B','en');assert.ok(s.solutionCompletion);
 s.history.push({role:'user',content:'B'});
 s.history=[{role:'assistant',content:'Resumed session.'},{role:'user',content:final}];
 assert.equal(acceptedSolutionCompletion(cart,s),null);
});
for(const text of ['(4x-1)^2=(4x-1)*(3x-2). Why does my method work?','(4x-1)*(3x-2)=(4x-1)^2. Why does my method work?','(16x²−8x+1)^2=(12x²−11x+2)^2. Why does my method work?']) check('relationship witness uses one selected claim/reference pair: '+text,()=>{
 const assessment=assessSolutionRouteTurn(cart,text,[], 'en',1);
 const claim=assessment.claims.find(item=>['relationship','whole_result'].includes(item.ownership)&&item.assessment==='contradicted');
 assert.ok(claim?.witness);
 const [lhs,rhs]=text.split('=');
 const selected=claim.raw_span;
 assert.ok(selected===lhs.trim()||selected===rhs.split('.')[0].trim());
 assert.equal(claim.source_expression,selected);
 assert.equal(claim.source_sha256,createHash('sha256').update(selected).digest('hex'));
 assert.equal(claim.source_id,`solution_routes.${cart.solution_routes[0].id}.source_expression`);
 assert.equal(claim.canonical_source_id,claim.source_id);
 assert.equal(claim.raw_clause.includes(selected),true);
 const witnessPoint=claim.witness.variable_values;
 assert.equal(claim.witness.claimed_value,evaluateMathExpression(selected,witnessPoint));
 assert.equal(claim.witness.source_value,evaluateMathExpression(claim.reference_expression,witnessPoint));
 assert.ok(assessment.observed_errors.includes(claim.id));
});
for(const text of [`${source}=${correct}`,`${correct}=${source}`]) check('whole-source equality orientation retains selected-result identity: '+text,()=>{
 const claim=assessSolutionRouteTurn(cart,text,[], 'en',1).claims.find(item=>item.ownership==='whole_result'&&item.assessment==='validated');
 assert.ok(claim);const selected=correct;
 assert.equal(claim.raw_span,selected);assert.equal(claim.source_expression,selected);
 assert.equal(claim.source_sha256,createHash('sha256').update(selected).digest('hex'));
 assert.equal(claim.reference_expression,cart.solution_routes[0].source_expression);
 assert.ok(assessSolutionCompletion(cart,session(text),'B','en'));
});
check('reverse wrong expanded result is contradicted against source',()=>{
 const text=`${wrong}=${source}`;const turn=assessSolutionRouteTurn(cart,text,[], 'en',1);
 const claim=turn.claims.find(item=>item.ownership==='whole_result');assert.equal(claim?.assessment,'contradicted');
 assert.equal(claim.raw_span,wrong);assert.equal(claim.source_expression,wrong);
 assert.equal(claim.reference_expression,cart.solution_routes[0].source_expression);
 const point=claim.witness.variable_values;
 assert.equal(claim.witness.claimed_value,evaluateMathExpression(wrong,point));
 assert.equal(claim.witness.source_value,evaluateMathExpression(claim.reference_expression,point));
 assert.equal(assessSolutionCompletion(cart,session(text),'B','en'),null);
});
check('reverse unknown equality stays unknown',()=>{
 const text=`mystery(x)=${source}`;const claim=assessSolutionRouteTurn(cart,text,[], 'en',1).claims.find(item=>item.ownership==='whole_result');
 assert.equal(claim?.assessment,'unknown');assert.equal(assessSolutionCompletion(cart,session(text),'B','en'),null);
});
check('reverse hypothetical equality stays proposed',()=>{
 const text=`If ${wrong}=${source}, would it work?`;const turn=assessSolutionRouteTurn(cart,text,[], 'en',1);
 assert.equal(turn.observed_errors.length,0);assert.ok(turn.claims.every(item=>item.role==='proposed'));
});
const retained=JSON.parse(readFileSync('data/development-factory/evidence/r4-33-session-insights/architecture-20260930/completion-provenance/qualification-admission/q2-v7/q2-challenger-lesson.json','utf8'));
const retainedLearner=sequence=>retained.messages.find(item=>item.sequence===sequence&&item.role==='learner').content;
check('retained turn 14 prose expansion owns exact complete input/output and B',()=>{
 const message=retainedLearner(28),turn=assessSolutionRouteTurn(cart,message,[], 'en',14);
 const claim=turn.claims.find(item=>item.ownership==='whole_result'&&item.assessment==='validated');
 assert.ok(claim);assert.equal(claim.assertion_input,'(12x² − 11x + 2)²');
 assert.equal(message.slice(claim.assertion_input_start,claim.assertion_input_end),claim.assertion_input);
 assert.equal(message.slice(claim.assertion_output_start,claim.assertion_output_end),claim.raw_span);
 assert.ok(assessSolutionCompletion(cart,session(message),'B','en'));
 assert.ok(!claim.raw_span.includes('separate-squares'));
});
check('retained turn 6 adopted local arithmetic contradiction retains its claim pair',()=>{
 const turn=assessSolutionRouteTurn(cart,retainedLearner(12),[], 'en',6);
 const claim=turn.claims.find(item=>item.ownership==='relationship'&&item.assessment==='contradicted'&&item.raw_span==='44 + 121');
 assert.ok(claim);assert.equal(claim.assertion_input,'2(12)(2) + (−11)²');
 assert.equal(claim.witness.claimed_value,165);assert.equal(claim.witness.source_value,169);
 assert.equal(turn.observed_errors.includes(claim.id),true);
});
check('retained turn 1 keeps valid assertion separate from its question',()=>{
 const message=retainedLearner(2),turn=assessSolutionRouteTurn(cart,message,[], 'en',1);
 assert.equal(turn.observed_errors.length,0);
 assert.ok(turn.claims.some(item=>item.assessment==='validated'&&item.role==='adopted'));
 assert.ok(turn.claims.every(item=>!item.raw_span.includes('Why is your approach better')));
});
for(const expression of [`expand(${correct})`,`expand (${correct})`,`de(${correct})`,`de (${correct})`]) check('unknown full function syntax is not promoted: '+expression,()=>{
 const text=`My final answer is ${expression}.`,turn=assessSolutionRouteTurn(cart,text,[], 'en',1);
 assert.ok(turn.claims.some(item=>item.syntax==='unsupported'&&item.assessment==='unknown'));
 assert.equal(assessSolutionCompletion(cart,session(text),'B','en'),null);
});
check('unknown prose input cannot manufacture a source-owned error',()=>{
 const turn=assessSolutionRouteTurn(cart,'mystery(x) gives x^2.',[], 'en',1);
 assert.equal(turn.observed_errors.length,0);
 assert.ok(turn.claims.some(item=>item.ownership==='unbound'&&item.assessment==='unknown'));
});
check('declared relationship input proves its own expansion',()=>{
 const turn=assessSolutionRouteTurn(cart,'Expansion of (4x-1)^2 gives 16x^2-8x+1.',[], 'en',1);
 assert.ok(turn.claims.some(item=>item.ownership==='relationship'&&item.assessment==='validated'
   &&item.assertion_input==='(4x-1)^2'&&item.raw_span==='16x^2-8x+1'));
});
const heldout={...cart,solution_routes:cart.solution_routes.map(route=>({...route,source_expression:'(x+2)^2',variables:['x'],
 evidence_requirements:[{type:'expression_equivalence',expected:'x^2+4x+4',variables:['x'],required_form:'expanded'}]}))};
for(const [text,status] of [['My expansion of (x+2)^2 gives x^2+4x+4.','validated'],['Expanding (x+2)^2 yields x^2+4x+4.','validated'],['Expansion of (x+2)^2 gives x^2+4x+5.','contradicted']]) check('held-out coefficients/frame: '+text,()=>{
 const turn=assessSolutionRouteTurn(heldout,text,[], 'en',1);
 assert.ok(turn.claims.some(item=>item.ownership==='whole_result'&&item.assessment===status));
});
check('hypothetical and tutor-copied prose assertions are not independent errors',()=>{
 const hypothetical=assessSolutionRouteTurn(cart,`If expansion of ${source} gives ${wrong}, would that be right?`,[], 'en',1);
 assert.equal(hypothetical.observed_errors.length,0);
 const copied=assessSolutionRouteTurn(cart,`Expansion of ${source} gives ${wrong}.`,[{role:'assistant',content:wrong}], 'en',1);
 assert.equal(copied.observed_errors.length,0);
 assert.ok(copied.claims.some(item=>item.provenance==='tutor_supplied'));
});
console.log(JSON.stringify({passed:rows.filter(r=>r.status==='PASS').length,failed:rows.filter(r=>r.status==='FAIL').length,rows},null,2));
if(rows.some(r=>r.status==='FAIL'))process.exitCode=1;

