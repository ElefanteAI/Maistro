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
const resultPath=join(evidence,'q2-help-permission-retained-T4-consumer-result.json');
const sourcePaths=['lib/tutor-claim-guard.js'];
const arg=name=>{const at=process.argv.indexOf(name);return at>=0?process.argv[at+1]:null;};
if(!process.argv.includes('--run-frozen-source'))throw Error('Preparation only: root must authorize frozen-source execution.');
const expected=JSON.parse(arg('--source-freeze-json')||'null');
assert.ok(expected&&sourcePaths.every(p=>/^[a-f0-9]{64}$/iu.test(expected[p]||'')),'Exact root-provided source freeze required.');
const hash=buffer=>createHash('sha256').update(buffer).digest('hex');
const sourceHashes=async()=>Object.fromEntries(await Promise.all(sourcePaths.map(async p=>[p,hash(await readFile(join(root,p)))])));
const beforeHashes=await sourceHashes();
assert.deepEqual(beforeHashes,Object.fromEntries(sourcePaths.map(p=>[p,expected[p].toLowerCase()])));
const lessonPath=join(evidence,'q2-structured-normal-current-lesson.json');
const lessonRaw=await readFile(lessonPath);
assert.equal(hash(lessonRaw),'de4a3ac8b39a1807fef196f5163a2a7332a4d80ee18467a3a6b66475532d7b12');
const lesson=JSON.parse(lessonRaw);
const messages=lesson.turns.slice(0,4).map(t=>t.submitted_message);
const drafts=lesson.turns.slice(0,4).map(t=>t.tutor_response);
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
    draft:drafts[index],request_payload:body});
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

 const chatReplies=[];
 for(const message of messages)chatReplies.push(await chat(message));
 const captured=result.provider_calls.filter(c=>c.draft_index===3);
 check('T4_public_route_reaches_provider',captured.length>0,{calls:captured.length});
 const t4Reply=String(chatReplies[3]?.response||'');
 result.t4_visible_reply=t4Reply;
 check('T4_final_guard_returns_a_nonempty_visible_reply',t4Reply.trim().length>0,{reply:t4Reply});
 check('T4_fallback_does_not_repeat_the_leaked_complete_result',!t4Reply.includes('144x⁴ − 264x³ + 169x² − 44x + 4')
  && !t4Reply.includes('144x^4 - 264x^3 + 169x^2 + 44x + 4'),{reply:t4Reply});
 check('T4_fallback_keeps_a_useful_next_step',/\?/u.test(t4Reply)&&!/(?:handoff|support unavailable|cannot help)/iu.test(t4Reply),{reply:t4Reply});
 const cart=JSON.parse(await readFile(join(root,'data/cartridges/sec3/s3q02_polynomial_expansion.json'),'utf8'));
 const {assessSolutionRouteTurn}=await import(new URL('../../../../../../../../lib/learner-math-assessment.js',import.meta.url));
 const assessment=assessSolutionRouteTurn({cartridge:cart,message:messages[3],history:lesson.messages.filter(m=>m.sequence<8).map(m=>({role:m.role==='learner'?'user':'assistant',content:m.content})),locale:'en'});
 const claims=assessment.claims||assessment.mathematical_claims||[];
 const target=claims.find(c=>c.original_problem_math_fact?.relation==='different'&&c.math_verdict?.relation==='equivalent'&&String(c.mathText||c.text||c.math_text).includes('44'));
 assert.ok(target,'Expected retained T4 final claim missing');
 function jsonObjects(text){const out=[];for(let start=0;start<text.length;start++){if(text[start]!=='{')continue;let depth=0,quoted=false,escaped=false;for(let j=start;j<text.length;j++){const ch=text[j];if(quoted){if(escaped)escaped=false;else if(ch==='\\')escaped=true;else if(ch==='"')quoted=false;continue;}if(ch==='"'){quoted=true;continue;}if(ch==='{')depth++;if(ch==='}'&&!--depth){try{out.push(JSON.parse(text.slice(start,j+1)));}catch{}break;}}}return out;}
 const wire= captured.flatMap(c=>c.request_payload.messages.filter(m=>m.role==='system').flatMap(m=>jsonObjects(String(m.content))));
 const matches=wire.filter(x=>x.claim_id===target.claim_id&&x.original_problem_math_fact&&JSON.stringify(x.original_problem_math_fact)===JSON.stringify(target.original_problem_math_fact));
 check('FINAL_T4_same_original_fact_on_actual_provider_wire',matches.length>0,{claim_id:target.claim_id,original_problem_math_fact:target.original_problem_math_fact});
 check('FINAL_T4_local_relation_preserved_on_wire',matches.some(x=>JSON.stringify(x.math_verdict)===JSON.stringify(target.math_verdict)),{local:target.math_verdict});
 check('FINAL_T4_role_credit_unchanged_on_wire',matches.some(x=>x.role===target.role&&x.assessment===target.assessment),{role:target.role,assessment:target.assessment});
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

