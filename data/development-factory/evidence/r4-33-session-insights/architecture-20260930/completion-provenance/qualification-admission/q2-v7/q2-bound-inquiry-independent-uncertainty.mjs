import {readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {dirname,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {validateBoundInquiryInterpretation} from '../../../../../../../../lib/interpretation-clarification.js';
import {createSessionAnalytics,commitQuestionThreadTurn,projectLearnerQuestionPending,restoreQuestionThreads,recordLearnerQuestionOrigin} from '../../../../../../../../lib/session-analytics.js';
const e=dirname(fileURLToPath(import.meta.url)),root=resolve(e,'../../../../../../../..');
const results=[];
const state=()=>({analytics:createSessionAnalytics(),openConcernPending:false});
function deliver(s,{turn=1,message='Is that a request from me?',scope='uncertain',target=null,flag,extra={},mutate}={}){
 const request='independent-'+turn;
 const raw={inquiry_scope:scope,learner_quote:message,reply:'I will preserve the limited meaning of this message without assessing the calculation.'};
 if(flag!==undefined)raw.clarifies_target=flag;
 const v=validateBoundInquiryInterpretation(JSON.stringify(raw),{message,turn,turnRequestId:request,uncertainTarget:target});
 if(mutate)mutate(v);
 commitQuestionThreadTurn(s,{turn,message,turnRequestId:request,visibleReply:v.reply,options:{completionConcernSupport:true,pedagogy_source:'validated_llm',inquiryInterpretation:v,...extra}});
 return v;
}
const pending=s=>projectLearnerQuestionPending(s);
const uncertain=s=>s.questionThreads.inquiry_interpretations.find(x=>x.scope==='uncertain'&&!x.resolved_by);
function check(id,fn){try{const detail=fn();results.push({id,...detail});}catch(error){results.push({id,pass:false,error:String(error.stack||error)});}}
check('uncertain-is-pending-without-asserted-own-origin',()=>{const s=state();deliver(s);return {pass:pending(s)&&s.questionThreads.threads.length===0,state:s.questionThreads};});
check('reported-alone-is-not-pending',()=>{const s=state();deliver(s,{scope:'reported_noncurrent'});return {pass:!pending(s)&&s.questionThreads.threads.length===0};});
check('unrelated-reported-does-not-retire-uncertainty',()=>{const s=state();deliver(s);deliver(s,{turn:2,message:'Someone else asked about a different graph.',scope:'reported_noncurrent'});return {pass:pending(s)};});
check('unrelated-current-does-not-retire-uncertainty',()=>{const s=state();deliver(s);deliver(s,{turn:2,message:'Could you explain this different function?',scope:'current_own'});return {pass:pending(s)&&Boolean(uncertain(s))};});
check('exact-explicit-reported-clarification-retires-only-target',()=>{const s=state();deliver(s);const target=structuredClone(uncertain(s));deliver(s,{turn:2,message:'My earlier question was a quotation from someone else.',scope:'reported_noncurrent',target,flag:true});return {pass:!pending(s)&&s.questionThreads.threads.length===0,state:s.questionThreads};});
check('own-clarification-is-not-learner-resolution',()=>{const s=state();deliver(s);deliver(s,{turn:2,message:'I was asking that earlier question for my own current work; could you explain it?',scope:'current_own',target:structuredClone(uncertain(s)),flag:true});return {pass:pending(s)&&s.questionThreads.threads.some(t=>!t.confirmation),state:s.questionThreads};});
check('uncertain-clarification-cannot-remove-uncertainty',()=>{const s=state();deliver(s);deliver(s,{turn:2,message:'I am still unsure whose question that was.',scope:'uncertain',target:structuredClone(uncertain(s)),flag:true});return {pass:pending(s)};});
for(const [id,extra,mutate] of [
 ['rejected-clarification',{deliveryFailure:true},null],
 ['guardrail-clarification',{pedagogy_source:'contract_guard'},null],
 ['missing-accepted-support',{completionConcernSupport:false},null],
 ['stale-current-request',{},v=>{v.binding.turnRequestId='old';}],
 ['stale-current-hash',{},v=>{v.binding.messageSha256='0'.repeat(64);}],
])check(id,()=>{const s=state();deliver(s);deliver(s,{turn:2,message:'That earlier question was reported.',scope:'reported_noncurrent',target:structuredClone(uncertain(s)),flag:true,extra,mutate});return {pass:pending(s)};});
check('wrong-target-hash-cannot-retire',()=>{const s=state();deliver(s);const target=structuredClone(uncertain(s));target.message_sha256='0'.repeat(64);deliver(s,{turn:2,message:'That earlier question was reported.',scope:'reported_noncurrent',target,flag:true});return {pass:pending(s)};});
check('one-clarification-preserves-other-uncertainty',()=>{const s=state();deliver(s);const target=structuredClone(uncertain(s));deliver(s,{turn:2,message:'A second different attribution is unclear.'});deliver(s,{turn:3,message:'The first question was quoted.',scope:'reported_noncurrent',target,flag:true});return {pass:pending(s),state:s.questionThreads};});
check('clarification-preserves-other-canonical-question',()=>{const s=state();deliver(s);const target=structuredClone(uncertain(s));recordLearnerQuestionOrigin(s,{turn:2,question:'Why does a different product change sign?'});deliver(s,{turn:3,message:'The uncertain quoted text was someone else speaking.',scope:'reported_noncurrent',target,flag:true});return {pass:pending(s)&&s.questionThreads.threads.length===1&&s.questionThreads.threads[0].confirmation===null};});
check('clarification-roundtrip-does-not-reopen-or-migrate-help',()=>{const s=state();deliver(s);deliver(s,{turn:2,message:'That exact earlier question was quoted.',scope:'reported_noncurrent',target:structuredClone(uncertain(s)),flag:true});const candidate=structuredClone(s.questionThreads),target=state();restoreQuestionThreads(target,candidate,null);return {pass:!pending(s)&&!pending(target)&&JSON.stringify(candidate)===JSON.stringify(target.questionThreads),restored:target.questionThreads};});
check('unresolved-uncertainty-survives-201-later-records',()=>{const s=state();deliver(s);for(let turn=2;turn<=202;turn++)deliver(s,{turn,message:'Reported unrelated message '+turn,scope:'reported_noncurrent'});return {pass:pending(s),count:s.questionThreads.inquiry_interpretations.length};});
const leaves=['lib/session-orchestrator.js','lib/interpretation-clarification.js','lib/tutor-prompt.js','lib/session-analytics.js','lib/turn-bundle.js'];
const source_sha256=Object.fromEntries(await Promise.all(leaves.map(async p=>[p,createHash('sha256').update(await readFile(resolve(root,p))).digest('hex')])));
const result={scope:'Independent actual validator/canonical commit/pending/restore APIs; manufactured semantics, no model or HTTP emission accuracy claim.',provider_calls:0,mock_provider_calls:0,source_sha256,cases:results,total:results.length,passed:results.filter(x=>x.pass).length};
const out=resolve(e,'q2-bound-inquiry-independent-uncertainty-'+(process.argv[2]||'final')+'-result.json');await writeFile(out,JSON.stringify(result,null,2)+'\n');console.log(JSON.stringify({out,total:result.total,passed:result.passed,failed:results.filter(x=>!x.pass).map(x=>x.id),source_sha256}));
