import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp, readFile, readdir, writeFile } from 'node:fs/promises';
import http from 'node:http';
import net from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
const root=process.cwd(), ev=fileURLToPath(new URL('./q2-source-core-composition-independent-t1-http-result.json',import.meta.url));
assert.equal(createHash('sha256').update(await readFile(join(root,'lib/session-orchestrator.js'))).digest('hex'),'3f40accc5cddb75ed02f18bbff0b7f1419db725fd5b57cc85afd7fe72ac90e3');
assert.equal(createHash('sha256').update(await readFile(join(root,'lib/authored-teaching-selection.js'))).digest('hex'),'c502b260ac8f503a27551f7cc2221e86ec8cd42bac76109d8415be6d3eb49336');
const student='I see that both brackets are squared. How can I start expanding them without losing any terms?';
const quote='How can I start expanding them without losing any terms?';
const sourceId='concepts.expands_first_square.recovery_scaffold';
const selection=JSON.stringify({selection_id:sourceId});
const envelope=JSON.stringify({inquiry_scope:'current_own',learner_quote:quote,reply:selection});
const requests=[]; let calls=0;
const fake=http.createServer(async(req,res)=>{let raw='';for await(const c of req)raw+=c;requests.push(JSON.parse(raw));calls++;if(calls>3){res.writeHead(503);res.end('{}');return;}res.writeHead(200,{'Content-Type':'application/json'});res.end(JSON.stringify({id:`fake-${calls}`,choices:[{message:{role:'assistant',content:envelope},finish_reason:'stop'}],usage:{prompt_tokens:10,completion_tokens:12,total_tokens:22}}));});
const storage=await mkdtemp(join(tmpdir(),'q2-core-compose-')); fake.listen(0,'127.0.0.1'); await once(fake,'listening');
const probe=net.createServer();probe.listen(0,'127.0.0.1');await once(probe,'listening');const appPort=probe.address().port;await new Promise(r=>probe.close(r));
const token='q2-core-composition-test-token';
const child=spawn(process.execPath,['server.js'],{cwd:root,env:{...process.env,PORT:String(appPort),MAESTRO_LLM_PRIMARY:'true',MAESTRO_TUTOR_PROFILE:'production',MAESTRO_PRODUCTION_FAIL_CLOSED:'true',MAESTRO_STUDENT_OPENING:'deterministic',MAESTRO_TUTOR_TOKEN:token,MAESTRO_SESSION_INSIGHTS_ENABLED:'true',MAESTRO_SESSION_INSIGHT_DIR:storage,DEFAULT_PROVIDER:'deepseek',OLLAMA_BASE_URL:'http://127.0.0.1:1/disabled',NOUS_API_KEY:'',DEEPSEEK_API_KEY:'test-only',DEEPSEEK_MODEL:'deepseek-v4-flash',DEEPSEEK_BASE_URL:`http://127.0.0.1:${fake.address().port}/v1`,DEEPSEEK_TIMEOUT_MS:'5000'},windowsHide:true,stdio:['ignore','pipe','pipe']});
let logs='';child.stdout.on('data',b=>logs+=b);child.stderr.on('data',b=>logs+=b);const base=`http://127.0.0.1:${appPort}`;const wait=ms=>new Promise(r=>setTimeout(r,ms));
async function call(path,body,auth=false){const r=await fetch(base+path,{method:body?'POST':'GET',headers:{'Content-Type':'application/json','X-Maestro-Response-Plane':'student','X-Maestro-Tutor-Profile':'production',...(auth?{'X-Maestro-Tutor-Token':token}:{})},...(body?{body:JSON.stringify(body)}:{})});return{status:r.status,body:await r.json()};}
let session=`q2-source-core-${Date.now()}`,result=null,exp=null,snapshot=null,response='';
try{let healthy=false;for(let i=0;i<100;i++){assert.equal(child.exitCode,null,logs);try{if((await fetch(base+'/api/health')).status===200){healthy=true;break;}}catch{}await wait(50);}assert.ok(healthy,logs);
assert.equal((await call('/api/start',{cartridge_id:'s3q02',session_id:session,locale:'en'})).status,200);
result=await call('/api/chat',{cartridge_id:'s3q02',session_id:session,locale:'en',message:student});assert.equal(result.status,200,JSON.stringify(result));
exp=await call(`/api/session/export?session_id=${encodeURIComponent(session)}&cartridge_id=s3q02`,null,true);assert.equal(exp.status,200);
for(const f of await readdir(storage)){if(!f.endsWith('.json'))continue;const raw=await readFile(join(storage,f),'utf8');if(raw.includes(session))snapshot=JSON.parse(raw);}
response=result.body.response||'';assert.match(response,/A square is a repeated product of the whole bracket/);assert.match(response,/\(4x − 1\)\(4x − 1\)/);assert.doesNotMatch(response,/\(4x - 1\)\(3x - 2\)/);assert.equal(calls,1);
const out={schema:'maestro.q2-source-core-composition-owner-t1-http-result.v1',task_id:'R4-Q2-SOURCE-CORE-COMPOSITION',runtime_source_sha256:createHash('sha256').update(await readFile(join(root,'lib/session-orchestrator.js'))).digest('hex'),selector_source_sha256:createHash('sha256').update(await readFile(join(root,'lib/authored-teaching-selection.js'))).digest('hex'),session_id:session,student,provider_calls:calls,actual_model_calls:0,external_calls:0,cost_usd:0,models_are_fake:true,provider_request_system:requests[0]?.messages?.find(x=>x.role==='system')?.content||'',provider_request_user:requests[0]?.messages?.filter(x=>x.role==='user').at(-1)?.content||'',mock_outer_envelope:envelope,response,meta:result.body.meta||null,public_export:exp.body,private_snapshot:snapshot,checks:{one_response_transaction:calls===1,source_id_present_in_prompt:(requests[0]?.messages?.find(x=>x.role==='system')?.content||'').includes(sourceId),source_owned_repeated_square_delivered:/A square is a repeated product of the whole bracket/.test(response),no_unsquared_cross_bracket_draft:/\(4x - 1\)\(3x - 2\)/.test(response)===false,actual_help_assistance_metadata:JSON.stringify(result.body).includes('authored_selection')}};
for(const [k,v] of Object.entries(out.checks))assert.ok(v,`failed ${k}`);await writeFile(ev,JSON.stringify(out,null,2)+'\n');console.log(JSON.stringify({status:'PASS',evidencePath:ev,calls,checks:out.checks},null,2));
}catch(e){const out={schema:'maestro.q2-source-core-composition-owner-t1-http-failure.v1',session_id:session,provider_calls:calls,actual_model_calls:0,external_calls:0,cost_usd:0,error:String(e?.stack||e),response:result?.body?.response||null,actual_http:result,private_snapshot:snapshot,requests:requests.map(r=>r.messages),logs};await writeFile(ev,JSON.stringify(out,null,2)+'\n');console.error(JSON.stringify({status:'FAIL',evidencePath:ev,calls,error:String(e?.message||e),logs},null,2));process.exitCode=1;}finally{await new Promise(r=>child.kill('SIGTERM')?child.once('exit',r):r());await new Promise(r=>fake.close(r));}

