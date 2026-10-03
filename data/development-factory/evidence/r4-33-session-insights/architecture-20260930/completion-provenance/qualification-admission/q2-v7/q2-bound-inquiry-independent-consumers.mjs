import { readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { validateBoundInquiryInterpretation } from '../../../../../../../../lib/interpretation-clarification.js';
import { createSessionAnalytics, commitQuestionThreadTurn, restoreQuestionThreads, pendingLearnerQuestions, recordLearnerQuestionOrigin } from '../../../../../../../../lib/session-analytics.js';
import { assessSolutionCompletion, isLessonComplete } from '../../../../../../../../lib/solution-completion.js';
import { compileCartridge } from '../../../../../../../../lib/cartridge-compiler.js';

const e=dirname(fileURLToPath(import.meta.url)), root=resolve(e,'../../../../../../../..');
const cases=JSON.parse(await readFile(resolve(e,'q2-current-inquiry-independent-cases.json'),'utf8'));
const actual=JSON.parse(await readFile(resolve(e,'q2-normal-native-owned-state-result.json'),'utf8'));
const completedOutcome=JSON.parse(await readFile(resolve(e,'q2-green-attribution-live-observation.json'),'utf8'));
const cart=compileCartridge(JSON.parse(await readFile(resolve(root,'data/cartridges/sec3/s3q02_polynomial_expansion.json'),'utf8')));
const result={scope:'Manufactured interpretation JSON -> actual validator -> actual canonical commit/restore APIs. No model semantic accuracy or final guarded HTTP emission proof.',provider_calls:0,mock_provider_calls:0,cases:[]};
const state=()=>({...structuredClone(actual.turns[1].private_resume),analytics:{...createSessionAnalytics(),turns:2},litCount:1,totalConcepts:4,openConcernPending:false});
const validated=(message,scope='current_own')=>validateBoundInquiryInterpretation(JSON.stringify({inquiry_scope:scope,learner_quote:message,reply:scope==='current_own'?'I can discuss the source relationship while leaving unsupported work unassessed.':'I have recorded the limited interpretation without judging mathematical correctness.'}),{message,turn:3,turnRequestId:'independent-request',locale:'en'});
const commit=(s,message,interpretation,extra={})=>commitQuestionThreadTurn(s,{turn:3,message,turnRequestId:'independent-request',visibleReply:interpretation.reply||'A delivered response.',options:{completionConcernSupport:true,pedagogy_source:'validated_llm',inquiryInterpretation:interpretation,...extra}});
function check(id,fn){try{const detail=fn();result.cases.push({id,...detail});}catch(error){result.cases.push({id,pass:false,error:String(error.stack||error)});}}
for(const c of cases.cases)check(c.id,()=>{const s=state(),old=structuredClone(s.questionThreads.threads),v=validated(c.utterance,c.current_own_checking_request?'current_own':'reported_noncurrent');commit(s,c.utterance,v);const current=s.questionThreads.threads.filter(t=>t.origin.turn===3);return {pass:v.allow&&current.length===(c.fresh_question_origin?1:0)&&JSON.stringify(s.questionThreads.threads.filter(t=>t.origin.turn!==3))===JSON.stringify(old),expected_current:c.fresh_question_origin,actual_current:current.length,interpretations:s.questionThreads.inquiry_interpretations,unbound_deliveries:s.questionThreads.unbound_deliveries};});
for(const [id,modify,extra] of [
 ['wrong-request',v=>{v.binding.turnRequestId='old';},{}],
 ['wrong-turn',v=>{v.binding.turn=2;},{}],
 ['wrong-message-hash',v=>{v.binding.messageSha256='0'.repeat(64);},{}],
 ['quote-outside-message',v=>{v.quote='not present';},{}],
 ['rejected-delivery',()=>{}, {deliveryFailure:true}],
 ['guardrail-delivery',()=>{}, {pedagogy_source:'contract_guard'}],
 ['no-accepted-concern-delivery',()=>{}, {completionConcernSupport:false}],
])check(id,()=>{const s=state(),m='Could you check my current calculation?',v=validated(m);modify(v);commit(s,m,v,extra);return {pass:s.questionThreads.threads.length===1&&s.questionThreads.inquiry_interpretations.length===0,question_threads:s.questionThreads};});
for(const [id,payload] of [
 ['malformed-json','not JSON'],
 ['invalid-scope',JSON.stringify({inquiry_scope:'verified',learner_quote:'Can you check?',reply:'A response.'})],
 ['outside-quote',JSON.stringify({inquiry_scope:'current_own',learner_quote:'elsewhere',reply:'A response.'})],
 ['model-supplied-id',JSON.stringify({inquiry_scope:'current_own',learner_quote:'Can you check?',reply:'A response.',turn:3})],
])check(id,()=>{const v=validateBoundInquiryInterpretation(payload,{message:'Can you check?',turn:3,turnRequestId:'independent-request'});return {pass:v.allow===false,validation:v};});
check('older-pending-origin-preserved',()=>{const s=state();s.questionThreads.threads[0].confirmation=null;s.questionThreads.confirmation_target_thread_id=s.questionThreads.threads[0].thread_id;const m='Can you verify this different line?',v=validated(m);commit(s,m,v);return {pass:pendingLearnerQuestions(s).length===2&&s.questionThreads.threads[0].confirmation===null,pending:pendingLearnerQuestions(s)};});
check('canonical-roundtrip-and-event-history-rotation',()=>{const s=state(),m='Can you check the sign of this product?',v=validated(m);commit(s,m,v);s.history=Array.from({length:30},(_,i)=>({role:i%2?'assistant':'user',content:'rotated '+i}));s.analytics.events=Array.from({length:130},(_,i)=>({turn:i+1,type:'unrelated_rotation'}));const candidate=structuredClone(s.questionThreads),target={analytics:createSessionAnalytics(),openConcernPending:s.openConcernPending};restoreQuestionThreads(target,candidate,null);return {pass:JSON.stringify(target.questionThreads)===JSON.stringify(candidate),before:candidate,after:target.questionThreads};});
check('origin-interpretation-binding-corruption',()=>{const s=state(),m='Can you check the sign of this product?',v=validated(m);commit(s,m,v);const candidate=structuredClone(s.questionThreads);candidate.threads[1].origin.interpretation.message_sha256='0'.repeat(64);candidate.threads[1].origin.interpretation.quote='outside the original message';const target={analytics:createSessionAnalytics(),openConcernPending:true};restoreQuestionThreads(target,candidate,null);const retained=target.questionThreads.threads.find(t=>t.origin.turn===3);return {pass:!retained||retained.origin.interpretation?.message_sha256!== '0'.repeat(64),restored:target.questionThreads};});
check('uncertainty-does-not-certify-concern-closure',()=>{const s={analytics:createSessionAnalytics(),history:[],litCount:4,totalConcepts:4,openConcernPending:false};const answer=completedOutcome.turns.find(t=>t.turn===4).student;s.solutionCompletion=assessSolutionCompletion(cart,s,answer,'en');s.history=[{role:'user',content:answer}];const before=isLessonComplete(cart,s),m='Is that what I should be checking?';const v=validated(m,'uncertain');commit(s,m,v);return {pass:before&&isLessonComplete(cart,s)===false,valid_complete_before:before,complete_after:isLessonComplete(cart,s),receipt_created:Boolean(s.solutionCompletion),question_threads:s.questionThreads};});
const leaves=['lib/session-orchestrator.js','lib/interpretation-clarification.js','lib/tutor-prompt.js','lib/session-analytics.js','lib/turn-bundle.js'];
result.source_sha256=Object.fromEntries(await Promise.all(leaves.map(async p=>[p,createHash('sha256').update(await readFile(resolve(root,p))).digest('hex')])));
result.total=result.cases.length;result.passed=result.cases.filter(c=>c.pass).length;result.failed=result.total-result.passed;
const tag=process.argv[2]||'initial';const out=resolve(e,`q2-bound-inquiry-independent-consumers-${tag}-result.json`);await writeFile(out,JSON.stringify(result,null,2)+'\n');
console.log(JSON.stringify({out,passed:result.passed,total:result.total,failures:result.cases.filter(c=>!c.pass).map(c=>({id:c.id,error:c.error,complete_before:c.valid_complete_before,complete_after:c.complete_after})),source_sha256:result.source_sha256}));
