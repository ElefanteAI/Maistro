import {readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {boundSourceCheckCorrection} from '../../../../../../../../lib/tutor-claim-guard.js';
import {evaluateTutorReply} from '../../../../../../../../lib/tutor-math-guard.js';
import {validateBoundInquiryInterpretation} from '../../../../../../../../lib/interpretation-clarification.js';
const root=fileURLToPath(new URL('../../../../../../../../',import.meta.url));
const reserved=JSON.parse(await readFile(new URL('./q2-check-truth-independent-reserved.json',import.meta.url)));
const original=JSON.parse(await readFile(root+'data/cartridges/sec3/s3q02_polynomial_expansion.json'));
const records=[];
const hash=s=>createHash('sha256').update(s).digest('hex');
const sources={};
for(const file of ['lib/tutor-claim-guard.js','lib/tutor-math-guard.js','lib/session-orchestrator.js']) sources[file]=hash(await readFile(root+file));
const nullExpected=new Set(['unsupported-tail','multiple-request-targets','reported-only','hypothetical-only','future-only','uncertain-scope','stale-request-identity','whole-source-at-zero','authored-extension-unavailable']);
for(const c of reserved.cases){
 if(c.id==='t2-already-delivered-t3-local-help'||c.id==='rejected-emission-no-support'){records.push({id:c.id,executed:false,reason:'Full consumer/emitter case. Owner retained HTTP covers first; rejected-emission not independently executed.'});continue;}
 const cart=structuredClone(original);
 if(c.given!=='actual'){
  const g=reserved.givens[c.given];const variable=c.given==='heldout'?'y':'z';
  const relation={id:'unseen_local',origin:c.origin_override||'source_solution',input:g.before,output:g.after.split(' = ')[1],variables:[variable]};
  cart.problem_contract.mathematical_problem.relationships=[relation]; cart.problem_contract.mathematical_problem.variables=[variable]; cart.problem_contract.mathematical_problem.source_expression='(' + g.before + ')*(' + variable + '+7)^2';
  cart.problem_contract.transformations.items=[{id:'unseen_transform',relationship_id:relation.id,origin:relation.origin,before:{en:g.before,fr:g.before},after:{en:g.after,fr:g.after},justification:{en:'Distribute each factor over every term.',fr:'Distribue chaque facteur sur tous les termes.'},help:{en:'Keep each sign attached to its term.',fr:'Garde chaque signe avec son terme.'}}];
 }
 const raw=JSON.stringify({inquiry_scope:c.scope||'current_own',learner_quote:c.message,reply:c.reply});
 const interpretation=validateBoundInquiryInterpretation(raw,{message:c.message,turn:3,turnRequestId:'independent-current',locale:'en'});
 if(c.binding_override)Object.assign(interpretation.binding,{turn:c.binding_override.turn,turnRequestId:c.binding_override.requestId});
 const out=boundSourceCheckCorrection(cart,interpretation,{message:c.message,turn:3,turnRequestId:'independent-current',locale:'en'});
 const selected=out?out.correction:c.reply;
 const guard=evaluateTutorReply(selected,{cart,activeStepId:'expands_second_square',session:{litCount:0,totalConcepts:5},studentMessage:c.message,locale:'en',requireActiveQuestion:false});
 const pass=nullExpected.has(c.id)?out===null:out!==null&&guard.allow;
 records.push({id:c.id,executed:true,scope:'Production binding/resolver/guard APIs; selected-text composition checked against actual caller source, not full emission execution',pass,interpretation_allowed:interpretation.allow,source_resolution:out,selected,guard});
}
const extras=[
 {id:'correct-request-false-prose-output',message:'Can you check (3x - 2)(3x - 2) = 9x^2 - 12x + 4?',reply:'Yes. The middle term is positive 12x.',expect:'A correct learner-request equality does not authorize a false Tutor statement.'},
 {id:'unknown-tail-false-base',message:'Can you check (3x - 2)(3x - 2) = 9x^2 + 12x + 4 + sin(x)?',reply:'Yes, the expansion is correct.',expect:'Unsupported tail must not be discarded to route to a complete source correction.'},
 {id:'transform-render-conflict',message:'Can you check (3x - 2)(3x - 2) = 9x^2 + 12x + 4?',reply:'Yes, correct.',mutate:true,expect:'Correct relation metadata must not certify an inconsistent rendered authored transformation.'},
 {id:'duplicate-transform-authority',message:'Can you check (3x - 2)(3x - 2) = 9x^2 + 12x + 4?',reply:'Yes, correct.',duplicate:true,expect:'Multiple matching transformation authorities must not select the first blindly.'}
];
for(const c of extras){
 const cart=structuredClone(original);
 if(c.mutate)cart.problem_contract.transformations.items.find(t=>t.relationship_id==='second_square').after.en='(3x - 2)(3x - 2) = 9x^2 + 12x + 4';
 if(c.duplicate)cart.problem_contract.transformations.items.push({...cart.problem_contract.transformations.items.find(t=>t.relationship_id==='second_square'),id:'unseen_duplicate'});
 const interpretation=validateBoundInquiryInterpretation(JSON.stringify({inquiry_scope:'current_own',learner_quote:c.message,reply:c.reply}),{message:c.message,turn:3,turnRequestId:'independent-current'});
 const out=boundSourceCheckCorrection(cart,interpretation,{message:c.message,turn:3,turnRequestId:'independent-current'});
 const selected=out?out.correction:c.reply;
 const guard=evaluateTutorReply(selected,{cart,activeStepId:'expands_second_square',studentMessage:c.message,session:{litCount:0,totalConcepts:5},requireActiveQuestion:false});
 const pass=c.id==='correct-request-false-prose-output'?out!==null && !selected.includes('positive 12x') && guard.allow:out===null;
 records.push({id:c.id,executed:true,pass,scope:'Additional decisive production-API controls',expect:c.expect,source_resolution:out,selected,guard});
}
const result={schema:'maestro.q2-check-truth-independent-controls.v1',sources,reserved_input_sha256:hash(await readFile(new URL('./q2-check-truth-independent-reserved.json',import.meta.url))),records,counts:{executed:records.filter(r=>r.executed).length,passed:records.filter(r=>r.executed&&r.pass).length,failed:records.filter(r=>r.executed&&!r.pass).length,unrun:records.filter(r=>!r.executed).length},providers:0,product_source_edits:0};
await writeFile(new URL('./q2-check-truth-independent-controls-attempt2-result.json',import.meta.url),JSON.stringify(result,null,2));
console.log(JSON.stringify({sources,counts:result.counts,failures:records.filter(r=>r.executed&&!r.pass)}));


