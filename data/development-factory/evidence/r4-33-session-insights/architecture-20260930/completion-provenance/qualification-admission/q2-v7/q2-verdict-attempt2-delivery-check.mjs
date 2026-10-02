import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp, readFile, writeFile, rm } from 'node:fs/promises';
import http from 'node:http';
import net from 'node:net';
import { tmpdir } from 'node:os';
import { join, dirname, resolve, basename } from 'node:path';
import { fileURLToPath } from 'node:url';

const root=fileURLToPath(new URL('../../../../../../../../',import.meta.url));
const evidence=dirname(fileURLToPath(import.meta.url));
const resultPath=join(evidence,'q2-verdict-attempt2-delivery-result.json');
const sourcePaths=['lib/learner-math-assessment.js','lib/solution-completion.js','lib/tutor-claim-guard.js'];
const arg=name=>{const at=process.argv.indexOf(name);return at>=0?process.argv[at+1]:null;};
if(!process.argv.includes('--run-frozen-source'))throw Error('Preparation only: root must authorize frozen-source execution.');
const expected=JSON.parse(arg('--source-freeze-json')||'null');
assert.ok(expected&&sourcePaths.every(p=>/^[a-f0-9]{64}$/iu.test(expected[p]||'')),'Exact root-provided source freeze required.');
const hash=buffer=>createHash('sha256').update(buffer).digest('hex');
const sourceHashes=async()=>Object.fromEntries(await Promise.all(sourcePaths.map(async p=>[p,hash(await readFile(join(root,p)))])));
const beforeHashes=await sourceHashes();
assert.deepEqual(beforeHashes,Object.fromEntries(sourcePaths.map(p=>[p,expected[p].toLowerCase()])));
const lessonPath=join(root,'data/benchmarks/lessons/s3q02_normal_2026-10-02T00-55-49-899Z.json');
const lessonRaw=await readFile(lessonPath);
assert.equal(hash(lessonRaw),'c76822e56cf8e909e736b67623a389f4bd3d2ae001813e62949f1d34a988e1a5');
const lesson=JSON.parse(lessonRaw);
const messages=[lesson.turns[0].submitted_message,lesson.turns[1].submitted_message,'That answers my question, thanks.'];
const drafts=[
 'Your term-by-term distribution is valid. Each of the three terms in the first expanded square multiplies all three terms in the second. Use three rows, one for each first-square term, and columns for the second-square terms; then collect products of the same degree. For example, the x-cubed terms are -192x^3 and -72x^3, so keeping them in one column makes the negative signs easy to check.',
 'Your expansion is correct. The x-cubed terms sum to -264x^3; the x-squared terms sum to 64x^2 + 96x^2 + 9x^2 = 169x^2; and the linear terms sum to -32x - 12x = -44x. The original expression therefore expands to 144x^4 - 264x^3 + 169x^2 - 44x + 4, which matches option B.',
 'Your original expansion and choice B are correct and complete.'
];
const started=Date.now(),sessionId='q2-verdict-delivery-'+randomUUID();
const storage=await mkdtemp(join(tmpdir(),'q2-verdict-delivery-'));
assert.equal(dirname(resolve(storage)),resolve(tmpdir()));
assert.ok(basename(storage).startsWith('q2-verdict-delivery-'));
const result={schema:'q2-verdict-attempt2-delivery-check-v1',status:'RUNNING',session_id:sessionId,
 baseline_input_sha256:hash(lessonRaw),source_hashes_before:beforeHashes,checks:{},http:[],provider_calls:[],
 resolution_input:{text:messages[2],provenance:'Controlled explicit natural-language confirmation from existing lifecycle HTTP control; not a learner utterance from the retained 12-turn lesson.'},
 limits:['Controlled local fake Tutor drafts are not useful real-model teaching or human learning proof.','No manual session flags, receipt injection, history trimming, source/fixture edits or external provider calls.']};
let child=null,fake=null,logs='',providerCount=0,owned=[];

const listen=server=>new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',()=>resolve(server.address().port));});
const stop=async()=>{
 if(!child)return;
 const item=owned.find(x=>x.pid===child.pid);
 if(child.exitCode===null&&child.signalCode===null){
  child.kill('SIGTERM');await Promise.race([once(child,'exit'),new Promise(r=>setTimeout(r,4000))]);
  if(child.exitCode===null&&child.signalCode===null){child.kill('SIGKILL');await Promise.race([once(child,'exit'),new Promise(r=>setTimeout(r,2000))]);}
 }
 const stopped=child.exitCode!==null||child.signalCode!==null;
 if(item){item.stopped=stopped;item.exit_code=child.exitCode;item.signal=child.signalCode;}
 assert.ok(stopped,'Owned child did not stop');child=null;
};
try{
 fake=http.createServer(async(req,res)=>{
  if(req.method!=='POST'||req.url!=='/v1/chat/completions'){res.writeHead(404);res.end('{}');return;}
  try{
   let raw='';for await(const chunk of req)raw+=chunk;
   const body=JSON.parse(raw),current=body.messages?.filter(m=>m.role==='user').at(-1)?.content;
   const index=messages.indexOf(current);
   assert.ok(index>=0,'Fake provider received an unexpected current learner message');
   assert.ok(++providerCount<=12,'Local draft-call cap exceeded');
   result.provider_calls.push({ordinal:providerCount,model:body.model,current_user:current,draft_index:index,
    system_contains_original_question:body.messages?.some(m=>m.role==='system'&&String(m.content).includes(messages[0])),
    draft:drafts[index]});
   res.writeHead(200,{'Content-Type':'application/json'});res.end(JSON.stringify({
    id:'q2-local-fake-'+providerCount,object:'chat.completion',model:body.model,
    choices:[{index:0,message:{role:'assistant',content:drafts[index]},finish_reason:'stop'}],
    usage:{prompt_tokens:100,completion_tokens:50,total_tokens:150}}));
  }catch(error){res.writeHead(500,{'Content-Type':'application/json'});res.end(JSON.stringify({error:{message:error.message}}));}
 });
 const fakePort=await listen(fake),probe=net.createServer(),port=await listen(probe);await new Promise(r=>probe.close(r));
 const base='http://127.0.0.1:'+port,token='q2-owned-control-only';
 const env={...process.env};
 for(const key of Object.keys(env))if(/(?:API_KEY|API_TOKEN|TUTOR_TOKEN|TRACE|PROXY)$/iu.test(key))env[key]='';
 const catalog=JSON.parse(await readFile(join(root,'data/providers/llm.json'),'utf8'));
 for(const provider of catalog.providers||[]){
  if(provider.env?.api_key)env[provider.env.api_key]='';
  if(provider.env?.base_url)env[provider.env.base_url]='http://127.0.0.1:'+fakePort+'/disabled';
 }
 Object.assign(env,{PORT:String(port),DEFAULT_PROVIDER:'deepseek',MAESTRO_LLM_PRIMARY:'true',
  MAESTRO_TUTOR_PROFILE:'production',MAESTRO_PRODUCTION_FAIL_CLOSED:'true',MAESTRO_STUDENT_OPENING:'deterministic',
  MAESTRO_TUTOR_TOKEN:token,MAESTRO_SESSION_INSIGHTS_ENABLED:'true',MAESTRO_SESSION_INSIGHT_DIR:storage,
  MAESTRO_TRACE_OPEN_CONCERN:'true',MAESTRO_TRACE_TUTOR_GUARD:'true',MAESTRO_TRACE_TUTOR_PROVIDER_TURN:'false',
  DOTENV_CONFIG_PATH:join(storage,'disabled-do-not-load.env'),DEEPSEEK_API_KEY:'local-owned-fake-only',
  DEEPSEEK_MODEL:'deepseek-v4-flash',DEEPSEEK_BASE_URL:'http://127.0.0.1:'+fakePort+'/v1',DEEPSEEK_TIMEOUT_MS:'5000',
  OLLAMA_BASE_URL:'http://127.0.0.1:'+fakePort+'/disabled',NOUS_API_KEY:''});
 const {runtimeContractSha256}=await import(new URL('../../../../../../../../lib/runtime-contract-hash.js',import.meta.url));
 const expectedRuntime=runtimeContractSha256();
 const launch=()=>{child=spawn(process.execPath,['server.js'],{cwd:root,env,windowsHide:true,stdio:['ignore','pipe','pipe']});
  owned.push({pid:child.pid,started_utc:new Date().toISOString(),stopped:false});
  child.stdout.on('data',c=>logs+=c);child.stderr.on('data',c=>logs+=c);
 };
 const request=async(path,body,auth=false)=>{
  const response=await fetch(base+path,{method:body?'POST':'GET',headers:{'Content-Type':'application/json',
   'X-Maestro-Response-Plane':'student','X-Maestro-Tutor-Profile':'production',...(auth?{'X-Maestro-Tutor-Token':token}:{})},
   body:body?JSON.stringify(body):undefined,signal:AbortSignal.timeout(20000)});
  const value=await response.json();result.http.push({path,status:response.status,body:value});
  assert.equal(response.status,200,JSON.stringify(value));return value;
 };
 const healthy=async()=>{
  for(let i=0;i<120;i++){
   if(child.exitCode!==null||child.signalCode!==null)throw Error('Owned server exited');
   try{const response=await fetch(base+'/api/health',{signal:AbortSignal.timeout(1000)});if(response.status===200){
    const body=await response.json();assert.equal(body.runtime_contract_sha256,expectedRuntime);
    assert.equal(body.provider,'deepseek');result.health??=[];result.health.push(body);return;
   }}catch(error){if(error.code==='ERR_ASSERTION')throw error;}
   await new Promise(r=>setTimeout(r,75));
  }throw Error('Owned server health timed out');
 };
 const start=resume=>request('/api/start',{cartridge_id:'s3q02',session_id:sessionId,locale:'en',resume});
 const chat=message=>request('/api/chat',{cartridge_id:'s3q02',session_id:sessionId,locale:'en',message});
 const exported=()=>request('/api/session/export?session_id='+encodeURIComponent(sessionId)+'&cartridge_id=s3q02',null,true);
 const saved=async()=>JSON.parse(await readFile(join(storage,'s3q02__'+sessionId+'.json'),'utf8'));
 const getData=body=>body.data||body;
 const check=(name,condition,details=null)=>{result.checks[name]={status:condition?'PASS':'FAIL',details};};
 launch();await healthy();await start(false);
 await chat(messages[0]);const afterT1=getData(await exported());const privateT1=await saved();
 await chat(messages[1]);const afterT2=getData(await exported());const privateT2=await saved();
 const receipt=privateT2.solution_completion,provenance=receipt?.provenance;
 check('T2_delivered_receipt',Boolean(receipt),{route:receipt?.route_id||null});
 check('T2_original_turn_and_date',provenance?.original_turn===2&&Number.isFinite(Date.parse(provenance?.accepted_at)),provenance||null);
 const exportedOutcome=afterT2.analytics?.tutor_debrief?.solution_completion;
 check('T2_public_export_receipt_chronology',Boolean(exportedOutcome)
  &&exportedOutcome.original_turn===2&&exportedOutcome.accepted_at===provenance?.accepted_at,
  {solution:exportedOutcome||null,results:afterT2.analytics?.tutor_debrief?.verified_solution_results||null});
 check('pending_truth_after_T2',afterT2.open_concern_pending===true&&afterT2.session_complete===false,
  {pending:afterT2.open_concern_pending,complete:afterT2.session_complete});
 check('support_separate_from_independent_result',receipt?.requirements?.every(x=>x.result_origin==='independent')===true
  &&afterT2.events?.some(e=>e.type==='teaching_support'),{receipt_requirements:receipt?.requirements||null});
 result.before_resolution={public:afterT2,private_lifecycle:privateT2.resume_state?.learnerQuestionLifecycle||null};
 await chat(messages[2]);const afterResolution=getData(await exported());const privateResolved=await saved();
 result.after_resolution={public:afterResolution,private_lifecycle:privateResolved.resume_state?.learnerQuestionLifecycle||null};
 const liveOrigins=privateResolved.resume_state?.learnerQuestionLifecycle;
 check('explicit_resolution_complete',afterResolution.open_concern_pending===false&&afterResolution.session_complete===true,
  {pending:afterResolution.open_concern_pending,complete:afterResolution.session_complete,lifecycle:liveOrigins||null});
 check('receipt_chronology_retained',privateResolved.solution_completion?.provenance?.original_turn===2
  &&privateResolved.solution_completion?.provenance?.accepted_at===provenance?.accepted_at);
 if(afterResolution.open_concern_pending)result.limits.push('Explicit natural confirmation did not resolve the retained question lifecycle. Ambiguity is preserved as real FAIL, without manual flags or altered criteria.');
 const beforeReopen={receipt:privateResolved.solution_completion,lifecycle:liveOrigins,
  pending:afterResolution.open_concern_pending,complete:afterResolution.session_complete,
  completed_at:afterResolution.completed_at,turns:afterResolution.analytics?.turns};
 const providerCountBeforeRestart=providerCount;
 await stop();launch();await healthy();await start(true);
 const reopened=getData(await exported()),reopenedPrivate=await saved();
 result.reopened={public:reopened,private_lifecycle:reopenedPrivate.resume_state?.learnerQuestionLifecycle||null};
 check('restart_resume_identity',reopened.session_id===sessionId);
 check('restart_resume_receipt',JSON.stringify(reopenedPrivate.solution_completion)===JSON.stringify(beforeReopen.receipt));
 check('restart_resume_pending_complete',reopened.open_concern_pending===beforeReopen.pending
  &&reopened.session_complete===beforeReopen.complete&&reopened.completed_at===beforeReopen.completed_at);
 check('restart_resume_turns',JSON.stringify(reopened.analytics?.turns)===JSON.stringify(beforeReopen.turns));
 check('no_provider_call_during_resume',providerCount===providerCountBeforeRestart,
  {before:providerCountBeforeRestart,after:providerCount});
 result.actual_external_provider_calls=0;result.runtime_contract_sha256=expectedRuntime;
 result.private_T1_lifecycle=privateT1.resume_state?.learnerQuestionLifecycle||null;
 result.status=Object.values(result.checks).every(x=>x.status==='PASS')?'PASS_BOUNDED_FAKE_DELIVERY':'FAIL';
}catch(error){result.status='FAIL';result.error={name:error.name,message:error.message};}
finally{
 try{await stop();}catch(error){result.cleanup_error=error.message;result.status='FAIL';}
 if(fake)await new Promise(r=>fake.close(r));
 result.source_hashes_after=await sourceHashes();
 result.source_hashes_stable=JSON.stringify(result.source_hashes_after)===JSON.stringify(beforeHashes);
 if(!result.source_hashes_stable)result.status='FAIL_SOURCE_DRIFT';
 result.owned_server_processes=owned;result.local_elapsed_ms=Date.now()-started;
 result.local_fake_provider_calls=providerCount;result.real_provider_calls=0;result.cost_usd=0;
 result.trace_lines=logs.split(/\r?\n/u).filter(l=>l.includes('MAESTRO_OPEN_CONCERN_TRACE')||l.includes('MAESTRO_TUTOR_GUARD_STAGE'));
 await rm(storage,{recursive:true,force:true});
 await writeFile(resultPath,JSON.stringify(result,null,2)+'\n');
}
console.log(JSON.stringify({status:result.status,checks:result.checks,error:result.error,
 hashes_stable:result.source_hashes_stable,provider_calls:providerCount,real_provider_calls:0}));
if(!result.status.startsWith('PASS'))process.exitCode=1;

