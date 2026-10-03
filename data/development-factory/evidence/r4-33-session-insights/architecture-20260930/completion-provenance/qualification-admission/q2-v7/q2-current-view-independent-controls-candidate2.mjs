import fs from 'node:fs';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
const root=process.cwd(), dir=new URL('.',import.meta.url);
const api=await import(pathToFileURL(root+'/lib/session-analytics.js').href);
const {createSessionAnalytics,recordLearnerQuestionOrigin,commitQuestionThreadTurn,resolveLearnerQuestion,pendingLearnerQuestions,projectLearnerQuestionPending}=api;
const frozen={'lib/session-analytics.js':'a0485a7aa0e35f2a742682949351050f41e34b1bf5ed795d7a83dce59acb96e4','lib/session-orchestrator.js':'fb6cef02d6bf9f45b5ea900ee886a5b3307d1291a5dbca9a7c96a4e8f4c2b6d6'};
const digest=p=>createHash('sha256').update(fs.readFileSync(root+'/'+p)).digest('hex');
for(const [p,h]of Object.entries(frozen))if(digest(p)!==h)throw Error('Frozen source mismatch '+p);
const tests=[];
function fixture(count=1,{message='That answers my question.',noSupport=false,failedSupport=false}={}){
 const s={analytics:createSessionAnalytics(),history:[],conceptStates:{},litCount:0,totalConcepts:5,session_complete:false};
 for(let t=1;t<=count;t++){
  const question=t===1?'How do the two products in (5y + 2)² fit together?':'Why do the signs in the second bracket differ?';
  recordLearnerQuestionOrigin(s,{turn:t,question});
  if(!noSupport)commitQuestionThreadTurn(s,{turn:t,message:question,turnRequestId:'origin-'+t,visibleReply:'Distribute both terms to the other bracket; keep their signs.',options:{completionConcernSupport:true,pedagogy_source:'validated_llm',deliveryFailure:failedSupport}});
 }
 s.analytics.turns=count;
 const c={stageResult:false,turn:count+1,message,requestId:'independent-request-'+count};
 c.stageResult=resolveLearnerQuestion(s,{turn:c.turn,message:c.message,request_id:c.requestId});
 return {s,c,count};
}
function check(id,setup,want,scope='production current-view API'){
 try{
  const {s,c}=setup();const before=JSON.stringify(s);const canonicalBefore=pendingLearnerQuestions(s).map(x=>x.turn);
  const view=pendingLearnerQuestions(s,c).map(x=>x.turn);const canonicalAfter=pendingLearnerQuestions(s).map(x=>x.turn);
  const unchanged=before===JSON.stringify(s);const pass=JSON.stringify(view)===JSON.stringify(want)&&unchanged&&JSON.stringify(canonicalBefore)===JSON.stringify(canonicalAfter);
  tests.push({id,pass,scope,expected:view.length===want.length?want:want,observed:view,canonical_before:canonicalBefore,canonical_after:canonicalAfter,read_state_unchanged:unchanged,message:c?.message,context:c});
 }catch(e){tests.push({id,pass:false,scope,error:String(e.stack||e)})}
}
const change=fn=>()=>{const f=fixture();fn(f);return f};
check('valid_current_target',()=>fixture(),[]);
check('two_origins_only_bound_second',()=>fixture(2),[1]);
check('recognized_ack_stage_failed',change(f=>{f.c.stageResult=false}),[1]);
check('incorrect_request',change(f=>{f.c.requestId+='-different'}),[1]);
check('incorrect_turn',change(f=>{f.c.turn++}),[1]);
check('incorrect_message',change(f=>{f.c.message+=' '}),[1]);
check('unbound_target',change(f=>{f.s.pendingQuestionThreadConfirmation.thread_id='absent'}),[1]);
check('no_support',()=>{const f=fixture(1,{noSupport:true});f.c.stageResult=true;f.s.pendingQuestionThreadConfirmation={thread_id:f.s.questionThreads.threads[0].thread_id,turn:f.c.turn,message:f.c.message,request_id:f.c.requestId};return f},[1]);
check('provider_failed_support',()=>fixture(1,{failedSupport:true}),[1],'production view + actual deliveryFailure receipt options, not transport');
check('new_question',()=>{const f=fixture(2,{message:'That answers my question. Why does the next step work?'});f.c.stageResult=false;return f},[1,2],'production view with caller authorization denied; caller cue guard is unchanged historical33');
check('supported_contradiction',()=>{const f=fixture(1,{message:'That answers my question. My final answer is 144x^4 + 264x^3 + 169x^2 - 44x + 4.'});f.c.stageResult=false;return f},[1],'production view with caller authorization denied; mathematics guard is unchanged historical33');
check('unknown_math_selfreport',()=>fixture(1,{message:'That answers my question; x^999999 = y^777777.'}),[],'production view only; no mathematical assessment or mastery claim');
check('different_given_fr',()=>fixture(1,{message:'J’ai compris. Le carré donne 25y² + 20y + 4.'}),[],'production view with actual French text and y-givens origin, not language parsing');
check('support_at_future_turn',change(f=>{f.s.questionThreads.threads[0].deliveries[0].turn=f.c.turn+1}),[1]);
check('already_confirmed_other_thread',()=>{const f=fixture(2);const first=f.s.questionThreads.threads[0];first.confirmation={turn:3,basis:'explicit_learner_confirmation',delivery_turn:1};f.s.questionThreads.confirmation_target_thread_id=first.thread_id;f.s.pendingQuestionThreadConfirmation.thread_id=first.thread_id;return f},[2]);
check('confirmed_target_changed',()=>{const f=fixture(2);f.s.questionThreads.confirmation_target_thread_id=f.s.questionThreads.threads[0].thread_id;return f},[1,2]);
check('failed_current_emission',()=>fixture(),[],'production view proves no early confirmation; rejected emitter is separate HTTP integration requirement');
check('unknown_context_fields',()=>{const f=fixture();f.c={turn:f.c.turn,message:f.c.message,requestId:f.c.requestId};return f},[1],'independent heldout');
check('turn_string_not_current_identity',change(f=>{f.c.turn=String(f.c.turn)}),[1],'independent heldout');
check('multiline_message_identity',change(f=>{f.c.message+='\n'}),[1],'independent heldout');
check('quoted_selfreport_caller_denied',()=>{const f=fixture(1,{message:'The worksheet says “Je comprends maintenant.”'});f.c.stageResult=false;return f},[1],'independent heldout; no new language inference');
check('planned_selfreport_caller_denied',()=>{const f=fixture(1,{message:'I will say that makes sense once I understand.'});f.c.stageResult=false;return f},[1],'independent heldout; no new language inference');
check('new_origin_supersedes_target',change(f=>{recordLearnerQuestionOrigin(f.s,{turn:2,question:'Why is another power involved?'})}),[1,2],'independent heldout');
check('unrecognized_delivery_source',change(f=>{f.s.questionThreads.threads[0].deliveries[0].source_id='unknown.model.claim'}),[1],'independent heldout');
check('changed_delivery_text_hash',change(f=>{f.s.questionThreads.threads[0].deliveries[0].final_text+=' altered'}),[1],'independent heldout');
check('duplicate_receipt_turn',change(f=>{f.s.questionThreads.threads[0].deliveries.push(structuredClone(f.s.questionThreads.threads[0].deliveries[0]))}),[1],'independent heldout');
check('zero_origin_turn',change(f=>{f.s.questionThreads.threads[0].origin.turn=0}),[0],'independent heldout valid origin chronology');
check('stage_current_turn_equals_delivery',change(f=>{f.s.pendingQuestionThreadConfirmation.turn=1;f.c.turn=1}),[1],'independent heldout');
check('legacy_unknown_preserved',change(f=>{f.s.questionThreads.legacy_pending_unknown=true;projectLearnerQuestionPending(f.s)}),[],'independent heldout; legacy unknown flag and canonical pending preserved');
check('no_options_preserves_canonical',()=>{const f=fixture(2);f.c=null;return f},[1,2],'independent heldout canonical default');
check('forged_thread_identity',change(f=>{const t=f.s.questionThreads.threads[0];t.thread_id='learner.open_concern:999';f.s.questionThreads.confirmation_target_thread_id=t.thread_id;f.s.pendingQuestionThreadConfirmation.thread_id=t.thread_id}),[1],'new unseen identity control');
check('empty_options_default_canonical',()=>{const f=fixture(2);f.c={};return f},[1,2],'new unseen default control');
check('different_notation_fr_exact_identity',()=>fixture(1,{message:'Je comprends maintenant. (6z − 5)² donne 36z² − 60z + 25.'}),[],'new unseen notation identity; mathematical correctness not assessed by view');
const result={source_sha256:Object.fromEntries(Object.keys(frozen).map(p=>[p,digest(p)])),method:'Imports and invokes actual pendingLearnerQuestions; fixtures use actual origin/delivery/staging APIs. No copied filter or source extraction. Guard denial supplied as caller context is explicitly not execution of caller language/math guards.',tests,passed:tests.filter(t=>t.pass).length,total:tests.length,reserved17_passed:tests.slice(0,17).filter(t=>t.pass).length,reserved17_total:17,heldout_passed:tests.slice(17).filter(t=>t.pass).length,heldout_total:tests.length-17,provider_calls:0,product_edits:0,limitations:['No actual rejected-emission HTTP branch executed by this runner.','No language, method, learning or native journey qualification.','A denied caller authorization is an input to this API; historical33 and source review cover unchanged cue/math guard, actual HTTP separately covers caller wiring.']};
fs.writeFileSync(new URL('q2-current-view-independent-controls-candidate2-result.json',dir),JSON.stringify(result,null,2)+'\n');
console.log(JSON.stringify({passed:result.passed,total:result.total,reserved17_passed:result.reserved17_passed,heldout_passed:result.heldout_passed,failures:tests.filter(t=>!t.pass)}));
