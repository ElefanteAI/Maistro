import{readFile,writeFile}from'node:fs/promises';
import{createHash}from'node:crypto';
import{fileURLToPath}from'node:url';
import{boundSemanticFactAssistance}from'../../../../../../../../lib/tutor-claim-guard.js';
import{validateBoundInquiryInterpretation}from'../../../../../../../../lib/interpretation-clarification.js';
import{assessSolutionRouteTurn}from'../../../../../../../../lib/solution-completion.js';
import{evaluateTutorReply}from'../../../../../../../../lib/tutor-math-guard.js';
import{prepareReplyWithRecovery}from'../../../../../../../../lib/session-orchestrator.js';
const root=fileURLToPath(new URL('../../../../../../../../',import.meta.url));
const base=JSON.parse(await readFile(root+'data/cartridges/sec3/s3q02_polynomial_expansion.json'));
const reserve=JSON.parse(await readFile(new URL('./q2-semantic-fact-independent-reserved.json',import.meta.url)));
const message='For the second square I got (3x − 2)(3x − 2) = 9x² + 12x + 4. Is the middle term’s sign right?';
const records=[];
const resolve=(cart,msg=message,scope='current_own',request='r3',topic=null,activeStepId='expands_second_square')=>{
 const interpretation=validateBoundInquiryInterpretation(JSON.stringify({inquiry_scope:scope,learner_quote:msg,reply:'Yes, that is correct.'}),{message:msg,turn:3,turnRequestId:request});
 const assessment=assessSolutionRouteTurn(cart,msg,[],'en',3);
 const candidates=topic?[{reference_expression:topic}]:assessment.claims;
 const out=boundSemanticFactAssistance(cart,interpretation,{message:msg,turn:3,turnRequestId:'r3',contextualMathCandidates:candidates,locale:'en',activeStepId});
 return{out,assessment,candidates};
};
for(const c of reserve.cases){
 if(['earlier-help-then-new-question','failed-emission-transaction'].includes(c.id)){records.push({id:c.id,executed:false,reason:'Requires final consumer/emitter proof, independently pending.'});continue;}
 const cart=structuredClone(base);
 let topic=null,msg=c.message||message;
 if(c.relation){
  const old=cart.problem_contract.mathematical_problem.relationships.find(t=>t.id==='second_square');
  Object.assign(old,c.relation);if(!c.relation.id)old.id='second_square';
  if(!c.relation.variables)old.variables=['x'];
  const h=cart.problem_contract.transformations.items.find(t=>t.id==='second_square');
  h.relationship_id=old.id;h.id=c.transformation?.id||'independent_help';
  h.before={en:old.input,fr:old.input};h.after={en:c.after||old.input+' = '+old.output,fr:c.after||old.input+' = '+old.output};
  if(c.transformations)cart.problem_contract.transformations.items=cart.problem_contract.transformations.items.filter(t=>t!==h).concat(c.transformations.map(t=>({...h,...t})));
  cart.problem_contract.mathematical_problem.relationships=[old];
  cart.problem_contract.mathematical_problem.source_expression=c.id==='same-pair-whole-role-disclosure'?old.input:'('+old.input+')*('+old.variables[0]+'+2)^2';
  topic=old.input;
 }
 const result=resolve(cart,msg,c.scope||'current_own',c.binding?'stale':'r3',topic);
 let pass;
 const mustNull=['whole-field-false-pair','whole-field-unknown-function','whole-output-tail','same-pair-whole-role-disclosure','duplicate-help-authority','quoted-future-stale'].includes(c.id);
 if(mustNull)pass=result.out===null;
 else if(c.id.startsWith('mixed-reference'))pass=result.out?.displayStatus==='rejected_unassessed'&&!result.out.correction.includes(c.after)&&result.out.displayReference===c.after;
 else if(c.id==='unknown-request-no-recut')pass=result.assessment.claims.every(v=>v.assessment==='unknown')&&(!result.out||!('requestedRelation'in result.out));
 else if(c.id==='different-givens-rational-valid')pass=result.out?.mathematicalFact===c.relation.input+' = '+c.relation.output&&result.out.transformationId==='unseen_help';
 else if(c.id==='alternative-correct-and-reported')pass=!result.out||!('requestedRelation'in result.out);
 else pass=result.out!==null&&result.assessment.claims.some(v=>v.assessment==='unknown');
 const guard=result.out?evaluateTutorReply(result.out.correction,{cart,activeStepId:'expands_second_square',studentMessage:msg,locale:'en',requireActiveQuestion:false}):null;
 records.push({id:c.id,executed:true,pass,out:result.out,learner_assessment:result.assessment.claims.map(v=>({assessment:v.assessment,raw_span:v.raw_span})),guard,scope:c.relation?'Production source-authority API with supplied help-topic context, not semantic model proof':'Actual production current-turn assessment→help-topic→source-authority API'});
}
for(const [id,msg,active]of[
['current-first-active-second','For (4x-1)^2 I got (4x-1)(4x-1)=16x^2+8x+1. Can you check the signs?','expands_second_square'],
['current-second-active-first',message,'expands_first_square']]){
 const r=resolve(base,msg,'current_own','r3',null,active);
 records.push({id,executed:true,pass:r.out?.relationId===(id.includes('current-first')?'first_square':'second_square'),out:r.out,activeStepId:active,scope:'Current-message production math assessment; active step deliberately wrong'});
}
const before=JSON.stringify({sentinel:'existing-help'});
let rejection;
try{await prepareReplyWithRecovery('fact','llm',{deliveryFailure:true,allowRecovery:false},{targetIdAtTurnStart:'expands_second_square'});rejection=false;}catch(e){rejection=e.name==='TutorReplyRejectedError';}
records.push({id:'failed-emission-transaction-direct',executed:true,pass:rejection,scope:'Actual exported precommit rejection boundary; no prepareVisible dependency or commit executed; not full HTTP'});
const sources=Object.fromEntries(await Promise.all(['lib/tutor-claim-guard.js','lib/session-orchestrator.js','lib/tutor-math-guard.js'].map(async p=>[p,createHash('sha256').update(await readFile(root+p)).digest('hex')])));
const result={sources,records,counts:{executed:records.filter(r=>r.executed).length,pass:records.filter(r=>r.executed&&r.pass).length,fail:records.filter(r=>r.executed&&!r.pass).length,unrun:records.filter(r=>!r.executed).length},provider_calls:0};
await writeFile(new URL('./q2-source-fact-persistence-retained-source-controls-result.json',import.meta.url),JSON.stringify(result,null,2));
console.log(JSON.stringify({sources,counts:result.counts,failures:records.filter(r=>r.executed&&!r.pass)}));


