import {readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {boundSourceCheckCorrection} from '../../../../../../../../lib/tutor-claim-guard.js';
import {algebraicEvidenceClaims} from '../../../../../../../../lib/algebraic-equivalence.js';
import {evaluateTutorReply} from '../../../../../../../../lib/tutor-math-guard.js';
import {prepareReplyWithRecovery} from '../../../../../../../../lib/session-orchestrator.js';
import {createSessionAnalytics,commitQuestionThreadTurn} from '../../../../../../../../lib/session-analytics.js';
const root=fileURLToPath(new URL('../../../../../../../../',import.meta.url));
const cart=JSON.parse(await readFile(root+'data/cartridges/sec3/s3q02_polynomial_expansion.json'));
const message='Can you check (3x-2)(3x-2) = 9x^2+12x+4?';
const interpretation={inquiryScope:'current_own',quote:message,binding:{turn:3,turnRequestId:'unseen-3',messageSha256:createHash('sha256').update(message).digest('hex')}};
const good='(3x - 2)(3x - 2) = 9x^2 - 12x + 4';
const cases=[
['render-unsupported-function-tail',good+' + sin(x)'],
['render-unknown-variable-tail',good+' + theta'],
['render-unknown-prose-tail',good+' plus an additional term'],
['render-unsupported-function-prose',good+' plus sine of x'],
['render-conflicting-second-equality',good+'; (3x-2)(3x-2) = 9x^2+12x+4'],
['render-contradictory-math-prose',good+'. The middle term is positive 12x.'],
['render-unknown-prefix','sin(x) + '+good],
['render-uncertain-prose-prefix','An additional unspecified term plus '+good]
];
const records=[];
for(const [id,after] of cases){
 const c=structuredClone(cart);c.problem_contract.transformations.items.find(t=>t.relationship_id==='second_square').after.en=after;
 const out=boundSourceCheckCorrection(c,interpretation,{message,turn:3,turnRequestId:'unseen-3'});
 records.push({id,after,claims:algebraicEvidenceClaims(after,{variables:['x']},{learnerCandidate:true}),resolution:out,pass:out===null,scope:'Complete-rendered-math coverage negative. No product source mutation.'});
}
const s={analytics:createSessionAnalytics(),history:[],litCount:0,totalConcepts:5,openConcernPending:false};
commitQuestionThreadTurn(s,{turn:1,message:'How can I expand this square?',turnRequestId:'prior-1',visibleReply:'Keep signs attached to their terms.',options:{inquiryInterpretation:{inquiryScope:'current_own',quote:'How can I expand this square?',binding:{turn:1,turnRequestId:'prior-1',messageSha256:createHash('sha256').update('How can I expand this square?').digest('hex')}},completionConcernSupport:true,pedagogy_source:'validated_llm'}});
const before=JSON.stringify(s);
let outcome;
try {await prepareReplyWithRecovery(good,'llm',{deliveryFailure:true,allowRecovery:false,inquiryInterpretation:interpretation,pedagogy_source:'authored_selection',authoredSourceId:'problem_contract.transformations.second_square'},{targetIdAtTurnStart:'expands_second_square',session:s});outcome={rejected:false};}
catch(e){outcome={rejected:true,name:e.name};}
records.push({id:'rejected-emission-no-support',outcome,state_unchanged:before===JSON.stringify(s),pass:outcome.name==='TutorReplyRejectedError'&&before===JSON.stringify(s),scope:'Actual exported precommit emitter rejection, not full HTTP.'});
const sources=Object.fromEntries(await Promise.all(['lib/tutor-claim-guard.js','lib/tutor-math-guard.js','lib/session-orchestrator.js'].map(async p=>[p,createHash('sha256').update(await readFile(root+p)).digest('hex')])));
const result={sources,records,counts:{executed:records.length,passed:records.filter(r=>r.pass).length,failed:records.filter(r=>!r.pass).length},provider_calls:0};
await writeFile(new URL('./q2-check-truth-independent-additional-attempt2-result.json',import.meta.url),JSON.stringify(result,null,2));
console.log(JSON.stringify(result));

