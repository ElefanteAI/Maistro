import fs from 'node:fs';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
const root=process.cwd(),dir=new URL('.',import.meta.url),expected=process.argv[2];
const hash=p=>createHash('sha256').update(fs.readFileSync(root+'/'+p)).digest('hex');
if(!expected||hash('lib/session-analytics.js')!==expected)throw Error('Execute only on the explicit frozen analytics identity');
const {createSessionAnalytics,recordLearnerQuestionOrigin,commitQuestionThreadTurn,restoreQuestionThreads}=await import(pathToFileURL(root+'/lib/session-analytics.js').href);
const actual=JSON.parse(fs.readFileSync(new URL('q2-normal-native-final-result.json',dir),'utf8'));
const actualHash=createHash('sha256').update(fs.readFileSync(new URL('q2-normal-native-final-result.json',dir))).digest('hex');
const copy=x=>structuredClone(x),rows=[];
function canonical(confirmed=false){
 const s={analytics:createSessionAnalytics(),openConcernPending:false};
 const question='Pourquoi le produit (6z − 5)² contient-il deux termes croisés ?';
 recordLearnerQuestionOrigin(s,{turn:1,question});
 commitQuestionThreadTurn(s,{turn:1,message:question,turnRequestId:'independent-support',visibleReply:'Distribute each term to both terms in the other bracket.',options:{completionConcernSupport:true,pedagogy_source:'validated_llm'}});
 if(confirmed){s.questionThreads.threads[0].confirmation={turn:2,basis:'explicit_learner_confirmation',delivery_turn:1};s.questionThreads.confirmation_target_thread_id=null;}
 return copy(s.questionThreads);
}
function events(){return [
 {turn:1,type:'teaching_support',source_id:'completion.open_concern.tutor',content_sha256:'a'.repeat(64)},
 {turn:2,type:'teaching_support',source_id:'completion.open_concern.tutor',content_sha256:'b'.repeat(64)},
 {turn:2,type:'other_event',source_id:'recovery.open_concern.guard_rejected'}];}
function session(raw=events()){const s={analytics:createSessionAnalytics(),openConcernPending:true,history:[{role:'user',content:'Exact original work remains unsupported.'}],solutionCompletion:{original_turn:4,date:'2026-10-02T17:03:34.565Z',source:'retained unit metadata, not a completion qualification'},observedErrors:[]};s.analytics.events=copy(raw);return s;}
function run(id,build,predicate,scope='actual imported restore API'){
 try{
  const f=build(),s=f.s||session(),rawBefore=JSON.stringify(s.analytics.events),restBefore=JSON.stringify({history:s.history,solutionCompletion:s.solutionCompletion,errors:s.observedErrors});
  const restored=restoreQuestionThreads(s,f.c,f.legacy);const state=copy(s.questionThreads);
  const pass=restored===true&&rawBefore===JSON.stringify(s.analytics.events)&&restBefore===JSON.stringify({history:s.history,solutionCompletion:s.solutionCompletion,errors:s.observedErrors})&&predicate(state,s,f);
  rows.push({id,pass,scope,raw_events_preserved:rawBefore===JSON.stringify(s.analytics.events),non_lifecycle_evidence_preserved:restBefore===JSON.stringify({history:s.history,solutionCompletion:s.solutionCompletion,errors:s.observedErrors}),threads:state.threads.length,unbound:state.unbound_deliveries.length,legacy_pending_unknown:state.legacy_pending_unknown});
 }catch(e){rows.push({id,pass:false,scope,error:String(e.stack||e)})}
}
const eq=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
run('actual_native_canonical_no_new_help',()=>({c:copy(actual.tutor_before.private_resume.questionThreads),s:session(actual.tutor_before.export.events)}),(q,s,f)=>eq(q,f.c),'Actual native recorded canonical state and raw exported event stream; component restore, not server restart');
run('actual_native_idempotent',()=>({c:copy(actual.tutor_before.private_resume.questionThreads),s:session(actual.tutor_before.export.events)}),(q,s,f)=>{restoreQuestionThreads(s,copy(q));return eq(s.questionThreads,q)&&eq(q,f.c)});
run('explicit_canonical_unbound_preserved',()=>{const c=canonical();c.unbound_deliveries=[{turn:9,source_id:'completion.concern.previous',relation_status:'unbound_unknown',retained:'explicit prior evidence'}];return {c}},(q,s,f)=>eq(q,f.c));
run('canonical_confirmed_receipt_and_turn_preserved',()=>({c:canonical(true)}),(q,s,f)=>eq(q,f.c)&&q.threads[0].confirmation.turn===2&&!s.openConcernPending);
run('canonical_empty_no_raw_event_reinterpretation',()=>{const c=canonical();c.threads=[];c.confirmation_target_thread_id=null;return {c}},(q,s,f)=>eq(q,f.c));
run('canonical_legacy_unknown_flag_preserved',()=>{const c=canonical();c.legacy_pending_unknown=true;return {c}},(q,s,f)=>eq(q,f.c)&&s.openConcernPending);
run('canonical_legacy_source_uncertified_preserved',()=>{const c=canonical();c.legacy_source={v1:{retained:'quoted historical support'}};c.legacy_source_status='uncertified';return {c}},(q,s,f)=>eq(q,f.c));
const legacy=(resolved=false)=>({schema:'maestro.learner-question-lifecycle.v1',origins:[{turn:1,source_id:'learner.open_concern',question:'Why does this operation work?'}],resolutions:resolved?[{turn:2,origin_turn:1,source_id:'learner.open_concern'}]:[],legacyPendingUnknown:false});
run('legacy_unresolved_migrates_help_as_unknown',()=>({c:null,legacy:legacy(false)}),q=>q.threads.length===1&&q.threads[0].deliveries.length===0&&q.threads[0].confirmation===null&&q.unbound_deliveries.length===2&&q.unbound_deliveries.every(x=>x.relation_status==='unbound_unknown'));
run('legacy_resolved_no_retrospective_confirmed_receipt',()=>({c:null,legacy:legacy(true)}),q=>q.threads.length===1&&q.threads[0].confirmation===null&&q.threads[0].deliveries.length===0&&q.threads[0].legacy_resolution?.status==='uncertified'&&q.legacy_pending_unknown===true);
run('legacy_migration_then_canonical_idempotence',()=>({c:null,legacy:legacy(true)}),(q,s)=>{restoreQuestionThreads(s,copy(q));return eq(q,s.questionThreads)});
run('invalid_current_hash_keeps_original_unknown',()=>{const c=canonical();c.threads[0].deliveries[0].content_sha256='c'.repeat(64);return {c}},(q,s,f)=>q.legacy_pending_unknown&&eq(q.legacy_source.invalid_question_threads,f.c)&&q.threads.length===0&&q.unbound_deliveries.length===2);
run('invalid_current_confirmation_chronology_conservative',()=>{const c=canonical(true);c.threads[0].confirmation.turn=1;return {c}},(q,s,f)=>q.legacy_pending_unknown&&eq(q.legacy_source.invalid_question_threads,f.c)&&q.threads.every(t=>!t.confirmation));
run('invalid_current_duplicate_identity_retained',()=>{const c=canonical();c.threads.push(copy(c.threads[0]));return {c}},(q,s,f)=>q.legacy_pending_unknown&&eq(q.legacy_source.invalid_question_threads,f.c));
run('invalid_schema_original_retained',()=>{const c=canonical();c.schema='unknown.future.schema';return {c}},(q,s,f)=>q.legacy_pending_unknown&&eq(q.legacy_source.invalid_question_threads,f.c));
run('legacy_bound_event_not_invented_as_unbound',()=>{const raw=events();raw[0].thread_id='legacy.claimed.binding';return {c:null,legacy:legacy(),s:session(raw)}},q=>q.unbound_deliveries.length===1&&q.unbound_deliveries[0].turn===2&&q.threads[0].deliveries.length===0);
run('canonical_rotation_200events_30history',()=>{const s=session([...events(),...Array.from({length:200},(_,i)=>({turn:i+3,type:'rotation',source_id:'heldout.'+i}))]);s.history=Array.from({length:30},(_,i)=>({role:i%2?'assistant':'user',content:'heldout history '+i}));return {c:canonical(),s}},(q,s,f)=>eq(q,f.c)&&s.analytics.events.length===203&&s.history.length===30);
run('canonical_explicit_unbound_idempotent_with_raw_duplicates',()=>{const c=canonical();c.unbound_deliveries=[{turn:1,source_id:'completion.open_concern.tutor',content_sha256:'a'.repeat(64),relation_status:'unbound_unknown'}];return {c}},(q,s,f)=>{restoreQuestionThreads(s,copy(q));return eq(q,f.c)&&eq(s.questionThreads,q)});
run('legacy_duplicate_events_deduplicate_without_binding',()=>({c:null,legacy:legacy(),s:session([...events(),events()[0]])}),q=>q.unbound_deliveries.length===2&&q.threads[0].confirmation===null&&q.threads[0].deliveries.length===0);
run('legacy_quoted_planned_help_preserved_unknown',()=>{const raw=events();raw[0].text='The note says “I will understand after this step”.';return {c:null,legacy:legacy(),s:session(raw)}},q=>q.unbound_deliveries.length===2&&q.threads[0].confirmation===null&&q.unbound_deliveries.every(x=>x.relation_status==='unbound_unknown'));
run('canonical_missing_unbound_array_normalization_only',()=>{const c=canonical();delete c.unbound_deliveries;return {c}},(q,s,f)=>eq(q,{...f.c,unbound_deliveries:[]}));
const result={source_sha256:{analytics:hash('lib/session-analytics.js'),orchestrator:hash('lib/session-orchestrator.js'),server:hash('server.js')},actual_native_input_sha256:actualHash,method:'Actual restoreQuestionThreads import and canonical/origin/delivery APIs; no copied restore guard. Includes actual native recorded state and meaningful legacy/invalid-source controls.',cases:rows,passed:rows.filter(x=>x.pass).length,total:rows.length,provider_calls:0,product_edits:0,scope:'Component persistence-authority proof, not actual server restart, real teaching or mathematical completion qualification'};
fs.writeFileSync(new URL('q2-final-delivery-fact-independent-restore-result.json',dir),JSON.stringify(result,null,2)+'\n');
console.log(JSON.stringify({passed:result.passed,total:result.total,failures:rows.filter(x=>!x.pass)}));
