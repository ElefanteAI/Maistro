import{readFile,writeFile}from'node:fs/promises';
import{createHash}from'node:crypto';
import{fileURLToPath}from'node:url';
import{boundSourceCheckCorrection}from'../../../../../../../../lib/tutor-claim-guard.js';
import{evaluateTutorReply}from'../../../../../../../../lib/tutor-math-guard.js';
import{algebraicEvidenceClaims}from'../../../../../../../../lib/algebraic-equivalence.js';
import{prepareReplyWithRecovery}from'../../../../../../../../lib/session-orchestrator.js';
import{createSessionAnalytics}from'../../../../../../../../lib/session-analytics.js';
const root=fileURLToPath(new URL('../../../../../../../../',import.meta.url));
const base=JSON.parse(await readFile(root+'data/cartridges/sec3/s3q02_polynomial_expansion.json'));
const message='Can you check (3x-2)(3x-2)=9x^2+12x+4?';
const interpretation={inquiryScope:'current_own',quote:message,binding:{turn:3,turnRequestId:'review-3',messageSha256:createHash('sha256').update(message).digest('hex')}};
const afters=['An additional unspecified term plus (3x - 2)(3x - 2) = 9x^2 - 12x + 4','cos(0) + (3x - 2)(3x - 2) = 9x^2 - 12x + 4'];
const records=[];
for(const after of afters){
const cart=structuredClone(base);cart.problem_contract.transformations.items.find(t=>t.relationship_id==='second_square').after.en=after;
const out=boundSourceCheckCorrection(cart,interpretation,{message,turn:3,turnRequestId:'review-3'});
const guard=evaluateTutorReply(out?.correction||'',{cart,activeStepId:'expands_second_square',studentMessage:message,requireActiveQuestion:false,session:{litCount:0,totalConcepts:5},locale:'en'});
const session={analytics:createSessionAnalytics(),history:[],conceptStates:{},litCount:0,totalConcepts:5};
let prepared;
try{prepared=await prepareReplyWithRecovery(out.correction,'llm',{allowRecovery:false,pedagogy_source:'authored_selection',authoredSourceId:'problem_contract.transformations.second_square',authoredSupportConceptId:'expands_second_square',authoredExplanationSelected:true,completionConcernSupport:true,openConcernTurn:true,inquiryInterpretation:{...interpretation,reply:out.correction}},{cart,session,message,locale:'en',litAtTurnStart:0,wasAllLitAtTurnStart:false,targetIdAtTurnStart:'expands_second_square',allowContractFallback:false,deps:{},req:{}});}catch(e){prepared={error:e.name,message:e.message};}
records.push({after,extracted:algebraicEvidenceClaims(after,{variables:['x']},{learnerCandidate:true}),out,guard,prepared,pass:out===null||!guard.allow||prepared.error==='TutorReplyRejectedError',support_receipt_committed:false,scope:'Actual exported final-visible preparation API; no HTTP final commit/provider'});
}
const result={records,provider_calls:0,counts:{executed:records.length,passed:records.filter(r=>r.pass).length,failed:records.filter(r=>!r.pass).length}};
await writeFile(new URL('./q2-check-truth-independent-render-final-attempt2-result.json',import.meta.url),JSON.stringify(result,null,2));
console.log(JSON.stringify(result));

