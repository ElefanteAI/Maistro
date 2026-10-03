import fs from 'node:fs';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
const root=process.cwd(), dir=new URL('.',import.meta.url);
const {createSessionAnalytics,pendingLearnerQuestions,resolveLearnerQuestion}=await import(pathToFileURL(root+'/lib/session-analytics.js').href);
const read=name=>JSON.parse(fs.readFileSync(new URL(name,dir),'utf8'));
const sha=name=>createHash('sha256').update(fs.readFileSync(new URL(name,dir))).digest('hex');
const nativeName='q2-current-teaching-view-exact-native-http-result.json';
const twoName='q2-current-teaching-view-http-integration-result.json';
const native=read(nativeName), two=read(twoName);
const first=native.private_state_observations[0];
const cases=[];
function replay(id,threads,target,priorTurn,message,want){
 const session={analytics:createSessionAnalytics(),history:[],openConcernPending:true,
 questionThreads:{schema:'maestro.question-threads.v1',threads:structuredClone(threads),confirmation_target_thread_id:target,legacy_pending_unknown:false,unbound_deliveries:[]}};
 session.analytics.turns=priorTurn;
 const requestId='independent-captured-state-replay-'+id;
 const stageResult=resolveLearnerQuestion(session,{turn:priorTurn+1,message,request_id:requestId});
 const before=JSON.stringify(session);
 const canonical=pendingLearnerQuestions(session).map(x=>x.turn);
 const view=pendingLearnerQuestions(session,{stageResult,turn:priorTurn+1,message,requestId}).map(x=>x.turn);
 const unchanged=JSON.stringify(session)===before;
 cases.push({id,stageResult,canonical,view,expected:want,unchanged,pass:stageResult===true&&unchanged&&JSON.stringify(view)===JSON.stringify(want),generated_review_request_id:requestId,message,scope:'Actual recorded origins/delivered text/hash/target; newly staged review request, production API only, not new HTTP execution'});
}
replay('native_T2',first.threads,first.target,1,native.chat_observations[1].message,[]);
const observed=two.cases.find(x=>x.id==='two-origin-view').after_two_questions;
const threads=observed.origins.map((origin,i)=>({thread_id:'learner.open_concern:'+origin.turn,origin,deliveries:observed.deliveries[i],confirmation:null,legacy_resolution:null}));
replay('two_origins_T3',threads,observed.target,2,two.cases.find(x=>x.id==='two-origin-view').messages[2].message,[1]);
const result={cases,passed:cases.filter(x=>x.pass).length,total:cases.length,recorded_input_sha256:{[nativeName]:sha(nativeName),[twoName]:sha(twoName)},source_sha256:Object.fromEntries(['lib/session-analytics.js','lib/session-orchestrator.js'].map(p=>[p,createHash('sha256').update(fs.readFileSync(root+'/'+p)).digest('hex')])),provider_calls:0,new_http_calls:0,qualification:false};
fs.writeFileSync(new URL('q2-current-view-captured-state-replay-result.json',dir),JSON.stringify(result,null,2)+'\n');
console.log(JSON.stringify(result));
