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
const resultPath=join(evidence,'q2-source-candidate-disclosure-authority-owner-http-result.json');
const sourcePaths=['lib/interpretation-clarification.js','lib/tutor-prompt.js','lib/session-analytics.js','lib/session-orchestrator.js','lib/leakage-redaction.js'];
const arg=name=>{const at=process.argv.indexOf(name);return at>=0?process.argv[at+1]:null;};
if(!process.argv.includes('--run-frozen-source'))throw Error('Preparation only: root must authorize frozen-source execution.');
const expected=JSON.parse(arg('--source-freeze-json')||'null');
assert.ok(expected&&sourcePaths.every(p=>/^[a-f0-9]{64}$/iu.test(expected[p]||'')),'Exact root-provided source freeze required.');
const hash=buffer=>createHash('sha256').update(buffer).digest('hex');
const sourceHashes=async()=>Object.fromEntries(await Promise.all(sourcePaths.map(async p=>[p,hash(await readFile(join(root,p)))])));
const beforeHashes=await sourceHashes();
assert.deepEqual(beforeHashes,Object.fromEntries(sourcePaths.map(p=>[p,expected[p].toLowerCase()])));
const lessonPath=join(evidence,'q2-t3-frozen-native-journey-result.json');
const lessonRaw=await readFile(lessonPath);
assert.equal(hash(lessonRaw),'d143c979d0a5485baa8318d4ae4f4137c108d35c71702508ed4ffe1d1c7e7199');
const lesson=JSON.parse(lessonRaw);
const captureRaw=await readFile(join(evidence,'q2-t3-frozen-native-provider-capture.json'));
assert.equal(hash(captureRaw),'1a0aafb1d2c7a1550eb6a1fc534dac73b05c5ed2aae18db30cf02c56510857ed');
const capture=JSON.parse(captureRaw);
const messages=lesson.turns.slice(0,6).map(t=>t.student);
const drafts=capture.calls.slice(0,6).map(c=>c.response_body.choices[0].message.content);
const capturedBodies=capture.calls.slice(0,6).map(c=>c.response_body);
const t7Message=lesson.turns[6].student;
const t7Draft=JSON.stringify({inquiry_scope:'no_current_inquiry',learner_quote:t7Message,reply:'There is no new question in this message.'});
drafts.push(t7Draft);
capturedBodies.push({choices:[{message:{role:'assistant',content:t7Draft}}],usage:{prompt_tokens:100,completion_tokens:10,total_tokens:110}});
const started=Date.now(),sessionId='q2-verdict-delivery-'+randomUUID();
const storage=await mkdtemp(join(tmpdir(),'q2-verdict-delivery-'));
assert.equal(dirname(resolve(storage)),resolve(tmpdir()));
assert.ok(basename(storage).startsWith('q2-verdict-delivery-'));
const result={schema:'q2-terminal-result-t7-retained-http-check-v1',status:'RUNNING',session_id:sessionId,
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
   const index=current===lesson.turns[6].student?6:messages.indexOf(current);
   assert.ok(index>=0,'Fake provider received an unexpected current learner message');
   if(providerCount>=7){ result.cap_stop='Unexpected eighth request stopped before supplying any SDK response'; child?.kill('SIGTERM');res.destroy();return; } providerCount++;
   result.provider_calls.push({ordinal:providerCount,model:body.model,current_user:current,draft_index:index,
    system_contains_original_question:body.messages?.some(m=>m.role==='system'&&String(m.content).includes(messages[0])),
    draft:drafts[index],request_payload:body});
   res.writeHead(200,{'Content-Type':'application/json'});res.end(JSON.stringify(capturedBodies[index]));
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

 const chatReplies=[];
 for(const message of messages)chatReplies.push(await chat(message));
 const t7Message=lesson.turns[6].student;
 const t7Body=await chat(t7Message);
 const t7Reply=String(t7Body?.response||'');
 const sourceCart=JSON.parse(await readFile(join(root,'data/cartridges/sec3/s3q02_polynomial_expansion.json'),'utf8'));
 const route=sourceCart.solution_routes.find(item=>item.id==='verified_expansion');
 result.t7_message=t7Message;result.t7_reply=t7Reply;
 check('T1_to_T6_use_exact_retained_student_turns',messages.every((message,index)=>message===lesson.turns[index].student),{turns:messages.length});
 check('T1_to_T6_plus_T7_bound_interpretation_use_seven_local_sdk_responses',providerCount===7,{provider_calls:providerCount});
 const t7Calls=result.provider_calls.filter(call=>call.current_user===t7Message);
 check('T7_interprets_no_current_inquiry_once_before_source_close',t7Calls.length===1&&t7Calls[0]?.draft_index===6&&JSON.parse(t7Calls[0]?.draft||'{}').inquiry_scope==='no_current_inquiry',{provider_calls:t7Calls.length,draft:t7Calls[0]?.draft||null});
 check('T7_uses_exact_existing_locale_completion_explanation',t7Reply===route.completion_explanation.en,{reply:t7Reply,expected:route.completion_explanation.en});
 check('T7_preserves_certified_choice_B',t7Reply.includes('matches B'),{reply:t7Reply});
 check('T7_retains_method_unassessed_limit',t7Reply.includes('steps you did not show remain unassessed'),{reply:t7Reply});
 const state=JSON.parse(await readFile(join(storage,`s3q02__${sessionId}.json`),'utf8'));
 result.actual_private_state=state;
 check('T3_partial_source_help_remains_visible',String(chatReplies[3]?.response||'').includes('9x² − 12x + 4'),{reply:chatReplies[3]?.response||''});
 result.actual_external_provider_calls=0;result.runtime_contract_sha256=expectedRuntime;
 result.status=Object.values(result.checks).every(x=>x.status==='PASS')?'PASS_BOUNDED_FAKE_DELIVERY':'FAIL'; result.capture_sha256=hash(captureRaw);result.captured_sdk_bodies_1_to_4=capturedBodies;
 result.input_mapping=messages.map((message,index)=>({turn:index+1,message,captured_response_sha256:hash(JSON.stringify(capturedBodies[index])),captured_model:capture.calls[index].request_body.model,captured_temperature:capture.calls[index].request_body.temperature,captured_max_tokens:capture.calls[index].request_body.max_tokens}));
 result.useful_fallback_review='Question-mark regex alone is not acceptance. Independent reviewer assesses actual T4 action, relevance, no handoff or repeat and no full expanded polynomial.';
 result.actual_external_provider_calls=0;result.runtime_contract_sha256=expectedRuntime;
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



