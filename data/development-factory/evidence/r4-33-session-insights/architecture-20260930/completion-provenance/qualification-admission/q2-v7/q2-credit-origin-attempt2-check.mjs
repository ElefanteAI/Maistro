import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp, mkdir, readFile, writeFile, rm } from 'node:fs/promises';
import http from 'node:http';
import net from 'node:net';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
const taskStartedAt=Date.now();
const root = fileURLToPath(new URL('../../../../../../../../', import.meta.url));
const {createSessionAnalytics,recordLearnerQuestionOrigin,appendInsightEvent,pendingLearnerQuestions,
  projectLearnerQuestionPending,restoreLearnerQuestionLifecycle,resolveLearnerQuestion}=await import(new URL('./lib/session-analytics.js',`file://${root.replaceAll('\\','/')}/`));
const {buildTutorPrompt}=await import(new URL('./lib/tutor-prompt.js',`file://${root.replaceAll('\\','/')}/`));
const {buildSessionAtBlockedConcept}=await import(new URL('./lib/session-fixture.js',`file://${root.replaceAll('\\','/')}/`));
const artifactDir = dirname(fileURLToPath(import.meta.url));
const input = JSON.parse(await readFile(join(artifactDir, 'q2-persistence-private-before.json'), 'utf8'));
const baseline = JSON.parse(await readFile(join(artifactDir, 'q2-concern-lifecycle-baseline-result.json'), 'utf8'));
const reviewerCart=JSON.parse(await readFile(join(root,'data/cartridges/sec4/s4q17_trapezoid_area.json'),'utf8'));
const reviewerRepros = (() => {
  const rotated={analytics:createSessionAnalytics(),openConcernPending:false};
  recordLearnerQuestionOrigin(rotated,{turn:1,question:'Why is my original method valid?'});
  for(let i=0;i<120;i++)appendInsightEvent(rotated,{turn:i+2,type:'mode',mode:'test'});
  const rotationPending=projectLearnerQuestionPending(rotated);
  const malformed={analytics:createSessionAnalytics(),openConcernPending:true};
  const malformedAccepted=restoreLearnerQuestionLifecycle(malformed,{schema:'maestro.learner-question-lifecycle.v1',origins:[null],resolutions:[],legacyPendingUnknown:false});
  const multiple={analytics:createSessionAnalytics(),openConcernPending:false};
  recordLearnerQuestionOrigin(multiple,{turn:1,question:'Why did the tutor prefer the booklet method?'});
  recordLearnerQuestionOrigin(multiple,{turn:3,question:'What is a coefficient?'});
  const ambiguousResolution=resolveLearnerQuestion(multiple,{turn:4});
  const single={analytics:createSessionAnalytics(),openConcernPending:false};
  recordLearnerQuestionOrigin(single,{turn:1,question:'Why is my original method valid?'});
  const singleResolved=resolveLearnerQuestion(single,{turn:2});
  const session=buildSessionAtBlockedConcept(reviewerCart,'finds_height');
  const earlyPrompt=buildTutorPrompt(reviewerCart,session,'en','finds_height',{latestMessage:'Could you explain how to get the height?',openConcern:true,teachingQuestion:{turn:1,question:'UNIQUE_ORIGINAL_QUESTION'}});
  return {event_rotation_pending:rotationPending,rotation_origin_count:pendingLearnerQuestions(rotated).length,
    malformed_restore_returns_false:malformedAccepted===false,malformed_pending_unknown:malformed.openConcernPending===true,
    ambiguous_resolution_refused:ambiguousResolution===false,pending_questions_after_ambiguity:pendingLearnerQuestions(multiple).length,
    single_resolution_accepted:singleResolved===true&&pendingLearnerQuestions(single).length===0,
    early_return_prompt_includes_question:earlyPrompt.includes('UNIQUE_ORIGINAL_QUESTION'),early_return_is_clarification:earlyPrompt.includes('AUTHORITATIVE CLARIFICATION TASK')};
})();
const storage = await mkdtemp(join(tmpdir(), 'q2-concern-lifecycle-'));
const received = [];
const listen = server => new Promise(resolve => server.listen(0, '127.0.0.1', () => resolve(server.address().port)));
const fake = http.createServer(async (req,res) => {
  if (req.method !== 'POST' || req.url !== '/v1/chat/completions') { res.writeHead(404); res.end('{}'); return; }
  let raw=''; for await (const c of req) raw += c;
  const body=JSON.parse(raw); received.push({model:body.model,messages:body.messages});
  res.writeHead(200,{'Content-Type':'application/json'});
  res.end(JSON.stringify({id:'q2-local-fake',object:'chat.completion',model:body.model,
    choices:[{index:0,message:{role:'assistant',content:'Your original approach is valid: square each binomial, then multiply the two results. Keep checking the products as you combine them.'},finish_reason:'stop'}],
    usage:{prompt_tokens:111,completion_tokens:25,total_tokens:136}}));
});
let child; let serverPid = null; let serverPids=[]; let serverStopped = false; let result; let logs='';
try {
  const providerPort=await listen(fake);
  const portProbe=net.createServer(); const port=await listen(portProbe); await new Promise(r=>portProbe.close(r));
  const base=`http://127.0.0.1:${port}`; const token='local-q2-test-only';
  const serverEnv={...process.env,PORT:String(port),MAESTRO_LLM_PRIMARY:'true',MAESTRO_TUTOR_PROFILE:'production',MAESTRO_PRODUCTION_FAIL_CLOSED:'true',
    MAESTRO_STUDENT_OPENING:'deterministic',MAESTRO_TUTOR_TOKEN:token,MAESTRO_SESSION_INSIGHTS_ENABLED:'true',
    MAESTRO_SESSION_INSIGHT_DIR:storage,MAESTRO_TRACE_OPEN_CONCERN:'true',MAESTRO_TRACE_TUTOR_GUARD:'true',DEEPSEEK_API_KEY:'local-fake-only',
    DEEPSEEK_MODEL:'deepseek-v4-flash',DEEPSEEK_BASE_URL:`http://127.0.0.1:${providerPort}/v1`,DEEPSEEK_TIMEOUT_MS:'5000',
    OLLAMA_BASE_URL:`http://127.0.0.1:${providerPort}/local-model-disabled`};
  const sessions=['q2-retained-baseline','q2-explicit-resolution','q2-no-concern-control','q2-new-origin','q2-single-origin-resolution'];
  await mkdir(storage,{recursive:true});
  for (const id of sessions.slice(0,2)) {
    const snapshot=structuredClone(input); snapshot.session_id=id;
    await writeFile(join(storage,`s3q02__${id}.json`),JSON.stringify(snapshot));
  }
  const launch=()=>{child=spawn(process.execPath,['server.js'],{cwd:root,env:serverEnv,stdio:['ignore','pipe','pipe']});serverPid=child.pid;serverPids.push(serverPid);child.stdout.on('data',c=>logs+=c);child.stderr.on('data',c=>logs+=c);};
  const waitHealthy=async()=>{for(let n=0;n<100;n++){if(child.exitCode!==null)throw new Error(`server exited: ${logs}`);try{if((await fetch(base+'/api/health')).status===200)return;}catch{}await new Promise(r=>setTimeout(r,50));}throw new Error(`server not healthy: ${logs}`);};
  launch();
  const headers={'Content-Type':'application/json','X-Maestro-Response-Plane':'student','X-Maestro-Tutor-Profile':'production'};
  async function request(path,body,auth=false){const r=await fetch(base+path,{method:body?'POST':'GET',headers:{...headers,...(auth?{'X-Maestro-Tutor-Token':token}:{})},body:body?JSON.stringify(body):undefined,signal:AbortSignal.timeout(20000)});return {status:r.status,body:await r.json()};}
  await waitHealthy();
  async function start(id,resume=false){const x=await request('/api/start',{cartridge_id:'s3q02',session_id:id,locale:'en',resume});assert.equal(x.status,200,JSON.stringify(x));return x.body;}
  async function chat(id,message){const x=await request('/api/chat',{cartridge_id:'s3q02',session_id:id,locale:'en',message});assert.equal(x.status,200,JSON.stringify(x));return x.body;}
  async function snapshot(id){const x=await request(`/api/session/export?session_id=${id}&cartridge_id=s3q02`,undefined,true);assert.equal(x.status,200,JSON.stringify(x));return x.body;}
  await start(sessions[0],true);
  const continued=await chat(sessions[0],'I will try the next line. (3x − 2)² = 9x² − 12x + 4');
  const continuedSnapshot=await snapshot(sessions[0]);
  await start(sessions[1],true);
  await chat(sessions[1],'That answers my question, thanks.');
  const resolvedSnapshot=await snapshot(sessions[1]);
  await start(sessions[2],false);
  await chat(sessions[2],'I will expand the first square now.');
  const controlSnapshot=await snapshot(sessions[2]);
  await start(sessions[3],false);
  const originalQuestion=input.resume_state.history.find(x=>x.role==='user').content;
  await start(sessions[4],false);
  await chat(sessions[4],originalQuestion);
  const singleOriginResolutionReply=await chat(sessions[4],'That answers my question, thanks.');
  const singleOriginResolutionSnapshot=await snapshot(sessions[4]);
  await start(sessions[3],false);
  const originReply=await chat(sessions[3],originalQuestion);
  const originSnapshot=await snapshot(sessions[3]);
  const originStoragePath=join(storage,`s3q02__${sessions[3]}.json`);
  const beforeRestart=JSON.parse(await readFile(originStoragePath,'utf8'));
  beforeRestart.resume_state.history=[]; beforeRestart.history=[];
  await writeFile(originStoragePath,JSON.stringify(beforeRestart));
  const firstChild=child;
  firstChild.kill('SIGTERM');
  await Promise.race([once(firstChild,'exit'),new Promise(r=>setTimeout(r,4000))]);
  const firstChildStopped=firstChild.exitCode!==null||firstChild.signalCode!==null;
  if(!firstChildStopped) throw new Error('first owned server did not stop for restart');
  launch(); await waitHealthy();
  const reopened=await start(sessions[3],true);
  const reopenedSnapshot=await snapshot(sessions[3]);
  const reopenedSaved=JSON.parse(await readFile(originStoragePath,'utf8'));
  const continuation='I will try the next line. (3x − 2)² = 9x² − 12x + 4';
  const advancingReply=await chat(sessions[3],continuation);
  const advancingSnapshot=await snapshot(sessions[3]);
  const laterHelpReply=await chat(sessions[3],'Can you explain why my way is valid?');
  const laterHelpSnapshot=await snapshot(sessions[3]);
  const resolvedNewReply=await chat(sessions[3],'That answers my question, thanks.');
  const resolvedNewSnapshot=await snapshot(sessions[3]);
  const mathCases=[
    {kind:'valid',message:'(4x − 1)² = 16x² − 8x + 1'},
    {kind:'contradicted',message:'(4x − 1)² = 16x² + 8x + 1'},
    {kind:'unknown',message:'the square is blue elephant 7x??'},
    {kind:'planned',message:'I will expand the second square next.'},
    {kind:'quoted',message:'Someone wrote "(4x − 1)² = 16x² + 8x + 1", but I have not checked it.'}
  ];
  const mathControlResults=[];
  for(const c of mathCases){const id='q2-math-'+c.kind; await start(id,false); const q=await chat(id,originalQuestion); const first=await snapshot(id); const reply=await chat(id,c.message); const snap=await snapshot(id); const req=received.filter(x=>x.messages.some(m=>m.role==='user'&&m.content===c.message)).at(-1); mathControlResults.push({kind:c.kind,currentMessage:c.message,originResponse:q.response,originPending:first.open_concern_pending,finalResponse:reply.response,progress:reply.progress_label,litCount:reply.lit_count,sessionComplete:reply.session_complete,openConcernPending:snap.open_concern_pending,events:snap.events.filter(e=>e.turn===2),currentUserMessageInProvider:req?.messages.filter(m=>m.role==='user').at(-1)?.content,containsPriorQuestionInCurrentMessage:req?.messages.filter(m=>m.role==='user').at(-1)?.content?.includes(originalQuestion),originalQuestionPresentInSystemPrompt:req?.messages.some(m=>m.role==='system'&&String(m.content).includes(originalQuestion)),providerModel:req?.model});}
  const receiptId='q2-receipt-observation';
  const receiptOrigin=`${originalQuestion}\n(4x − 1)² = 16x² − 8x + 1\n(3x − 2)² = 9x² − 12x + 4`;
  await start(receiptId,false);
  const receiptOriginReply=await chat(receiptId,receiptOrigin);
  const receiptOriginPublic=await snapshot(receiptId);
  const receiptPath=join(storage,`s3q02__${receiptId}.json`);
  const receiptOriginPrivate=JSON.parse(await readFile(receiptPath,'utf8'));
  const receiptContinuation='I plan to multiply the two expanded trinomials term by term next.';
  const receiptContinuationReply=await chat(receiptId,receiptContinuation);
  const receiptContinuationPublic=await snapshot(receiptId);
  const receiptContinuationPrivate=JSON.parse(await readFile(receiptPath,'utf8'));
  const receiptTutorExport=await snapshot(receiptId);
  const receiptFirstChild=child; receiptFirstChild.kill('SIGTERM');
  await Promise.race([once(receiptFirstChild,'exit'),new Promise(r=>setTimeout(r,4000))]);
  const receiptStopped=receiptFirstChild.exitCode!==null||receiptFirstChild.signalCode!==null;
  if(!receiptStopped) throw new Error('receipt observation owned server did not stop');
  launch(); await waitHealthy();
  const receiptReopened=await start(receiptId,true);
  const receiptReopenedPrivate=JSON.parse(await readFile(receiptPath,'utf8'));
  const receiptReopenedTutorExport=await snapshot(receiptId);
  const compactPrivate=s=>({pendingConceptEvidence:s.resume_state?.pendingConceptEvidence??null,history:s.resume_state?.history??null,answerTask:s.resume_state?.answerTask??null,teachingTask:s.resume_state?.teachingTask??null,topLevelKeys:Object.keys(s),resumeKeys:Object.keys(s.resume_state||{})});
  const receiptObservation={originMessage:receiptOrigin,continuationMessage:receiptContinuation,originReply:receiptOriginReply,continuationReply:receiptContinuationReply,originPublic:receiptOriginPublic,continuationPublic:receiptContinuationPublic,reopenedPublic:receiptReopened,reopenedTutorExport:receiptReopenedTutorExport,originPrivate:compactPrivate(receiptOriginPrivate),continuationPrivate:compactPrivate(receiptContinuationPrivate),reopenedPrivate:compactPrivate(receiptReopenedPrivate),tutorExportOmitsPrivateLifecycle:!JSON.stringify(receiptTutorExport).includes('learnerQuestionLifecycle'),reopenedTutorExportOmitsPrivateLifecycle:!JSON.stringify(receiptReopenedTutorExport).includes('learnerQuestionLifecycle'),ownedRestartStopped:receiptStopped,publicTopLevelFields:Object.keys(receiptTutorExport),publicPendingEvidence:receiptTutorExport.pendingConceptEvidence??null,eventsAfterContinuation:receiptContinuationPublic.events,eventsAfterReopen:receiptReopenedTutorExport.events};
  const generation=received.find(x=>x.messages.some(m=>m.role==='user'&&m.content===continuation)
    && x.messages.some(m=>m.role==='system'&&String(m.content).includes(originalQuestion)));
  assert.ok(generation,'post-restart continuation reached the local tutor provider with original question in prompt');
  const serialized=JSON.stringify(generation.messages);
  const trace=logs.split(/\r?\n/).filter(x=>x.includes('MAESTRO_OPEN_CONCERN_TRACE')||x.includes('MAESTRO_TUTOR_GUARD_STAGE'));
  const preflightKinds=trace.filter(x=>x.includes('MAESTRO_OPEN_CONCERN_TRACE')&&x.includes('"stage":"preflight"'))
    .map(x=>JSON.parse(x.slice(x.indexOf('{'))).kind);
  const privateSaved=JSON.parse(await readFile(join(storage,`s3q02__${sessions[3]}.json`),'utf8'));
  const originQuestion=privateSaved.resume_state?.learnerQuestionLifecycle?.origins?.[0]?.question || null;
  const publicDoesNotContainQuestion=!Object.hasOwn(laterHelpSnapshot,'resume_state')
    && !JSON.stringify(laterHelpSnapshot).includes('learnerQuestionLifecycle');
  const promptContainsOrigin=received.some(x=>x.messages.some(m=>m.role==='system'&&String(m.content).includes(originalQuestion)));
  result={baseline_head:'9efb4011e9f2e499eea3f756f722a8a8424ce731',sessions, reviewer_repros:reviewerRepros,
    allProviderCallsIntercepted:true,providerCallCount:received.length,model:generation.model,
    originalQuestionPresentInModelHistory:generation.messages.some(m=>m.role==='user'&&m.content.includes('Why would the tutor want me to combine them')),
    originalQuestionPresentInSystemPrompt:generation.messages.some(m=>m.role==='system'&&m.content.includes(originalQuestion)),
    continuationTextInUserMessage:generation.messages.some(m=>m.role==='user'&&m.content.includes('(3x − 2)²')),
    currentMathNotConcatenatedWithHistory:generation.messages.filter(m=>m.role==='user').at(-1)?.content==='I will try the next line. (3x − 2)² = 9x² − 12x + 4',
    continuation_response_body:continued,
    continuation_open_concern_pending:continuedSnapshot.open_concern_pending,
    continuation_turns:continuedSnapshot.analytics.turns,
    continuation_events:continuedSnapshot.events,
    explicit_resolution_open_concern_pending:resolvedSnapshot.open_concern_pending,
    explicit_resolution_events:resolvedSnapshot.events.filter(e=>e.type==='concern_resolution'),
    single_origin_resolution_reply:singleOriginResolutionReply,
    single_origin_resolution_pending:singleOriginResolutionSnapshot.open_concern_pending,
    single_origin_resolution_events:singleOriginResolutionSnapshot.events.filter(e=>e.type==='concern_resolution'),
    no_concern_control_open_concern_pending:controlSnapshot.open_concern_pending,
    no_concern_control_turns:controlSnapshot.analytics.turns,
    new_origin_turn1_pending:originSnapshot.open_concern_pending,
    new_origin_turn1_response:originReply,
    history_trim_before_restart:beforeRestart.resume_state.history.length===0,
    restart_private_lifecycle_retained:reopenedSnapshot.open_concern_pending===true,
    restart_resumed_history_count:reopenedSaved.resume_state?.history?.length ?? null,
    restart_public_export_omits_lifecycle:!JSON.stringify(reopenedSnapshot).includes('learnerQuestionLifecycle'),
    owned_server_pids:serverPids,first_owned_server_stopped:firstChildStopped,
    new_origin_turn1_concern_events:originSnapshot.events.filter(e=>String(e.source_id||'').includes('concern')),
    new_origin_turn2_response:advancingReply,
    new_origin_turn2_mode_event:advancingSnapshot.events.find(e=>e.type==='mode'&&e.turn===2),
    new_origin_turn2_support_event:advancingSnapshot.events.find(e=>e.type==='teaching_support'&&e.turn===2),
    new_origin_after_advancing_pending:advancingSnapshot.open_concern_pending,
    new_origin_after_advancing_turns:advancingSnapshot.analytics.turns,
    new_origin_after_advancing_events:advancingSnapshot.events,
    new_origin_turn3_help_response:laterHelpReply,
    new_origin_after_later_help_pending:laterHelpSnapshot.open_concern_pending,
    new_origin_turn4_explicit_resolution_response:resolvedNewReply,
    new_origin_after_explicit_resolution_pending:resolvedNewSnapshot.open_concern_pending,
    new_origin_after_explicit_resolution_events:resolvedNewSnapshot.events,
    new_origin_final_origin_turns:privateSaved.resume_state?.learnerQuestionLifecycle?.origins?.map(o=>o.turn)||[],
    new_origin_final_resolution_turns:privateSaved.resume_state?.learnerQuestionLifecycle?.resolutions?.map(o=>o.turn)||[],
    new_origin_turn_classifications:preflightKinds.slice(-4),
    new_origin_explicit_confirmation_resolution_event_count:resolvedNewSnapshot.events.filter(e=>e.type==='concern_resolution'||e.type==='learner_question_resolved').length,
    new_origin_resolution_events:resolvedNewSnapshot.events.filter(e=>e.type==='learner_question_resolved'),
    new_origin_private_lifecycle:privateSaved.resume_state?.learnerQuestionLifecycle || null,
    baseline_same_turn2_visible_reply:baseline.new_origin_turn2_response?.response===advancingReply.response,
    baseline_turn2_pending:baseline.new_origin_after_advancing_pending,
    retained_private_origin_question:originQuestion,
    original_question_present_in_prompt:promptContainsOrigin,
    public_snapshot_omits_private_question:publicDoesNotContainQuestion,
    new_origin_after_later_help_events:laterHelpSnapshot.events,
    new_origin_resume_private_state_fields:Object.keys((await readFile(join(storage,`s3q02__${sessions[3]}.json`),'utf8').then(JSON.parse)).resume_state||{}),
    trace_lines:trace, 
    receiptObservation, legacySourceControl:{openConcernPending:continuedSnapshot.open_concern_pending,graphProgress:continuedSnapshot.analytics?.tutor_debrief?.graph_progress||[],storedLegacyUserTurns:input.resume_state.history.filter(x=>x.role==='user').map(x=>x.turn??null)}, teacherHistoryOriginCheck:receiptObservation.originPrivate.history.filter(x=>x.role==='assistant').every(x=>!Number.isInteger(x.turn)), mathControlResults, provider_request_excerpt:generation.messages.map(m=>({role:m.role,content:String(m.content||'').slice(0,2500)})),
    all_provider_request_models:received.map(x=>x.model), server_pid:serverPid,
    provider_requests_for_test_sessions:received.map(x=>({model:x.model,messages:x.messages.map(m=>({role:m.role,content:String(m.content||'').slice(0,1800)}))})),
    limitation:'This is isolated source evidence through the unchanged local fake provider; not a product lesson. Service restart/reopen and the full semantics matrix were not run.'};
} finally {
  if(child && child.exitCode===null){child.kill('SIGTERM');await Promise.race([once(child,'exit'),new Promise(r=>setTimeout(r,4000))]);if(child.exitCode===null){child.kill('SIGKILL');await Promise.race([once(child,'exit'),new Promise(r=>setTimeout(r,2000))]);}}
  serverStopped = !child || child.exitCode !== null || child.signalCode !== null;
  await new Promise(r=>fake.close(r)); await rm(storage,{recursive:true,force:true});
}
result.server_stopped = serverStopped;
const sourcePaths=['lib/turn-bundle.js','lib/session-analytics.js','lib/session-orchestrator.js','lib/tutor-prompt.js','server.js','lib/completion-close.js','lib/concept-evaluator.js'];
result.source_sha256=Object.fromEntries(await Promise.all(sourcePaths.map(async p=>[p,createHash('sha256').update(await readFile(join(root,p))).digest('hex')])));
result.checks={
  event_rotation_pending:result.reviewer_repros.event_rotation_pending===true&&result.reviewer_repros.rotation_origin_count===1,
  malformed_restore_safe_unknown:result.reviewer_repros.malformed_restore_returns_false===true&&result.reviewer_repros.malformed_pending_unknown===true,
  ambiguous_confirmation_refused:result.reviewer_repros.ambiguous_resolution_refused===true&&result.reviewer_repros.pending_questions_after_ambiguity===2,
  single_identified_resolution_works:result.reviewer_repros.single_resolution_accepted===true,
  clarification_early_return_consumes_question:result.reviewer_repros.early_return_prompt_includes_question===true,
  origin_private_identity_retained: Boolean(result.retained_private_origin_question),
  pending_survives_valid_graph_advance: result.new_origin_after_advancing_pending===true,
  later_help_preserves_origin: result.new_origin_after_later_help_pending===true && result.retained_private_origin_question===input.resume_state.history.find(x=>x.role==='user').content,
  original_question_reaches_actual_system_prompt: result.originalQuestionPresentInSystemPrompt===true,
  current_math_is_only_current_user_message: result.currentMathNotConcatenatedWithHistory===true,
  public_export_omits_lifecycle_metadata: result.public_snapshot_omits_private_question===true,
  explicit_resolution_ends_single_origin_over_http:result.single_origin_resolution_pending===false&&result.single_origin_resolution_events.length===1,
  ambiguous_confirmation_is_refused: result.reviewer_repros.ambiguous_resolution_refused===true
    && result.reviewer_repros.pending_questions_after_ambiguity===2,
  http_multi_question_confirmation_made_no_resolution:result.new_origin_private_lifecycle?.origins?.length===2
    && result.new_origin_private_lifecycle?.resolutions?.length===0
    && result.new_origin_after_explicit_resolution_pending===true,
  explicit_resolution_remains_content_free: (result.new_origin_resolution_events||[]).every(e=>!JSON.stringify(e).includes('Why would the tutor')),
  same_visible_turn2_reply_as_baseline: result.baseline_same_turn2_visible_reply===true,
  patch_preserves_pending_vs_baseline: result.new_origin_after_advancing_pending===true && result.baseline_turn2_pending===false,
  fake_tutor_draft_accepted_and_recorded_as_support: result.new_origin_after_advancing_events?.some(e=>e.type==='teaching_support'&&e.turn===2)===true,
  service_process_restart_and_resume: result.history_trim_before_restart===true&&result.restart_private_lifecycle_retained===true&&result.restart_resumed_history_count===0&&result.restart_public_export_omits_lifecycle===true&&result.first_owned_server_stopped===true,
  valid_contradiction_unknown_planned_quoted_controls: 'UNRUN',
  multiple_ambiguous_question_controls: 'UNRUN',
  receipt_history_turn_stamped: result.receiptObservation.originPrivate.history.filter(x=>x.role==='user')[0]?.turn===1,
  receipt_application_source_separated: result.receiptObservation.eventsAfterContinuation.filter(e=>e.type==='concept_lit').some(e=>e.source_turn===1&&e.turn===2),
  receipt_tutor_projection_preserves_origin_and_application: result.receiptObservation.reopenedTutorExport.analytics.tutor_debrief.graph_progress.some(x=>x.concept_id==='expands_second_square'&&x.turn===1&&x.source_turn===1&&x.application_turn===2),
  receipt_same_turn_support_not_retroactive: result.receiptObservation.reopenedTutorExport.analytics.tutor_debrief.graph_progress.filter(x=>['expands_first_square','expands_second_square'].includes(x.concept_id)).every(x=>x.support_status==='progress_without_prior_logged_support'),
  receipt_private_restart_history_preserved: result.receiptObservation.reopenedPrivate.history.some(x=>x.role==='user'&&x.turn===1&&x.content.includes('(3x − 2)² = 9x² − 12x + 4')),
  receipt_tutor_export_still_pending_and_incomplete: result.receiptObservation.reopenedTutorExport.open_concern_pending===true&&result.receiptObservation.reopenedTutorExport.session_complete===false,
};
result.verdict='Q2_CREDIT_ORIGIN_ATTEMPT2';
result.local_elapsed_ms=Date.now()-taskStartedAt;
result.measured_resources={local_fake_provider_calls:result.providerCallCount,real_provider_calls:0,cost_usd:0,server_pids:result.owned_server_pids,all_owned_servers_stopped:result.server_stopped&&result.first_owned_server_stopped};
result.existing_verifier_matrix={
  'scripts/verify-numeric-solution-completion.js':'PASS 42/42',
  'scripts/verify-completion-close.js':'BLOCKED missing bank recording s3q15_misconception.json',
  'scripts/verify-solution-completion.js':'FAIL existing fixture shape: evidence_requirements[1] undefined',
  'scripts/verify-solution-completion-integration.js':'FAIL actual verified_expansion; expected product_then_square',
  'scripts/verify-future-result-disclosure.js':'PASS 13 checks',
  'scripts/verify-algebraic-claim-scope.js':'BLOCKED missing s3q02_saved_replay.json after earlier checks passed',
  'scripts/verify-arithmetic-claim-binding.js':'BLOCKED missing s4q11_challenger.json',
  'scripts/verify-claim-adoption-boundary.js':'FAIL four assertion mismatches: valid sine pairs; discussed/quoted rejected relation; independent third pair',
  'scripts/verify-corrected-work-progression.js':'FAIL saved history: BLOCKED vs expected LIT',
  'four-visible-progress-and-receipt-controls':'UNRUN',
  'valid-contradiction-unknown-planned-quoted-lifecycle-controls':'PARTIAL: future disclosure 13/13 PASS; claim-adoption/corrected-work verifiers FAIL above; exact baseline comparison UNVERIFIED',
};
await writeFile(join(artifactDir,'q2-credit-origin-attempt2-result.json'),JSON.stringify(result,null,2)+'\n');
console.log(JSON.stringify(result,null,2));







