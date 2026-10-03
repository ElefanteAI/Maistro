import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp, readFile, writeFile, rm } from 'node:fs/promises';
import http from 'node:http';
import net from 'node:net';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';

const root=fileURLToPath(new URL('../../../../../../../../',import.meta.url));
const evidence=dirname(fileURLToPath(import.meta.url));
const storage=await mkdtemp(join(tmpdir(),'q2-current-view-'));
const received=[]; let child=null; let logs=''; let fakePort; let serverPort; const token='local-q2-current-view';
const fake=http.createServer(async(req,res)=>{
 if(req.method!=='POST'||req.url!=='/v1/chat/completions'){res.writeHead(404);res.end('{}');return;}
 let raw='';for await(const chunk of req)raw+=chunk;const body=JSON.parse(raw);received.push(body);
 const current=String(body.messages?.filter(x=>x.role==='user').at(-1)?.content||'');
 if(current.includes('SIMULATED_PROVIDER_FAILURE')||received.length>9){res.writeHead(503);res.end('{}');return;}
 let help;
 if(/second bracket|second square/i.test(current)) help='For the second square, write the bracket as a repeated product and distribute both terms.';
 else if(/another question|why does that step/i.test(current)) help='Each term in the first factor multiplies each term in the second factor; list the four products.';
 else help='To expand a squared bracket, write it as a repeated product, then distribute each term.';
 res.writeHead(200,{'Content-Type':'application/json'});res.end(JSON.stringify({id:'local-q2-current',object:'chat.completion',model:body.model,choices:[{index:0,message:{role:'assistant',content:help},finish_reason:'stop'}],usage:{prompt_tokens:8,completion_tokens:12,total_tokens:20}}));
});
const listen=s=>new Promise(resolve=>s.listen(0,'127.0.0.1',()=>resolve(s.address().port)));
fakePort=await listen(fake);const probe=net.createServer();serverPort=await listen(probe);await new Promise(resolve=>probe.close(resolve));
const base=`http://127.0.0.1:${serverPort}`;const headers={'Content-Type':'application/json','X-Maestro-Response-Plane':'student','X-Maestro-Tutor-Profile':'production'};
const result={requirement_id:'R4-Q2-CURRENT-TEACHING-VIEW-OWNERSHIP',source_scope:'frozen current-view API ownership',cases:[],external_provider_calls:0,local_fake_provider_calls:0};
async function launch(){child=spawn(process.execPath,['server.js'],{cwd:root,env:{...process.env,PORT:String(serverPort),MAESTRO_LLM_PRIMARY:'true',MAESTRO_TUTOR_PROFILE:'production',MAESTRO_PRODUCTION_FAIL_CLOSED:'true',MAESTRO_STUDENT_OPENING:'deterministic',MAESTRO_TUTOR_TOKEN:token,MAESTRO_SESSION_INSIGHTS_ENABLED:'true',MAESTRO_SESSION_INSIGHT_DIR:storage,DEEPSEEK_API_KEY:'local-fake-only',DEEPSEEK_MODEL:'deepseek-v4-flash',DEEPSEEK_BASE_URL:`http://127.0.0.1:${fakePort}/v1`,DEEPSEEK_TIMEOUT_MS:'3000'},stdio:['ignore','pipe','pipe']});child.stdout.on('data',x=>logs+=x);child.stderr.on('data',x=>logs+=x);for(let i=0;i<100;i++){if(child.exitCode!==null)throw new Error(`server exited: ${logs}`);try{if((await fetch(`${base}/api/health`)).status===200)return;}catch{}await new Promise(r=>setTimeout(r,40));}throw new Error(`server not ready: ${logs}`);}
async function req(path,body,auth=false){const r=await fetch(base+path,{method:body?'POST':'GET',headers:{...headers,...(auth?{'X-Maestro-Tutor-Token':token}:{})},body:body?JSON.stringify(body):undefined,signal:AbortSignal.timeout(15000)});return {status:r.status,body:await r.json()};}
async function start(id){const r=await req('/api/start',{cartridge_id:'s3q02',session_id:id,locale:'en',resume:false});if(r.status!==200)throw new Error(`start ${id}: ${JSON.stringify(r)}`);return r.body;}
async function chat(id,message){const r=await req('/api/chat',{cartridge_id:'s3q02',session_id:id,locale:'en',message});result.cases.at(-1)?.messages?.push({session:id,message,status:r.status,response:r.body});return r;}
async function snap(id){const pub=await req(`/api/session/export?session_id=${id}&cartridge_id=s3q02`,undefined,true);const s=JSON.parse(await readFile(join(storage,`s3q02__${id}.json`),'utf8'));return {public_status:pub.status,public_no_private_state:!Object.hasOwn(pub.body,'resume_state'),state:s};}
try{
 await launch();
 const two={id:'two-origin-view',messages:[]};result.cases.push(two);await start(two.id);
 const a=await chat(two.id,'How can I begin expanding the first square?');const sa=await snap(two.id);
 const b=await chat(two.id,'I have another question: why does the second square work this way?');const sb=await snap(two.id);
 const threads=sb.state.resume_state.questionThreads?.threads||[];
 two.after_two_questions={statuses:[a.status,b.status],origins:threads.map(t=>t.origin),deliveries:threads.map(t=>t.deliveries),pending:threads.filter(t=>!t.confirmation).map(t=>t.origin.turn),target:sb.state.resume_state.questionThreads?.confirmation_target_thread_id,labels:[sa.state.progress_label,sb.state.progress_label]};
 if(threads.length>=2&&threads.every(t=>t.deliveries?.length)){
   const ack=await chat(two.id,'That answers my question.');const sc=await snap(two.id);const post=sc.state.resume_state.questionThreads.threads;
   two.bound_ack={status:ack.status,confirmed:post.filter(t=>t.confirmation).map(t=>({origin:t.origin.turn,turn:t.confirmation.turn,delivery_turn:t.confirmation.delivery_turn})),pending:post.filter(t=>!t.confirmation).map(t=>t.origin.turn),open_concern_pending:sc.state.open_concern_pending,complete:sc.state.session_complete===true};
 }else two.bound_ack={not_run:true,reason:'actual pipeline did not produce two origins with two accepted deliveries'};
 const fail={id:'failed-emit-view',messages:[]};result.cases.push(fail);await start(fail.id);
 const f1=await chat(fail.id,'How do I expand the square without losing terms?');const f1s=await snap(fail.id);
 const f2=await chat(fail.id,'That answers my question. SIMULATED_PROVIDER_FAILURE');const f2s=await snap(fail.id);const fthreads=f2s.state.resume_state.questionThreads?.threads||[];
 fail.emission_failure={statuses:[f1.status,f2.status],support_before:f1s.state.resume_state.questionThreads?.threads?.map(t=>t.deliveries)||[],confirmation_after:fthreads.map(t=>t.confirmation),pending_after:fthreads.filter(t=>!t.confirmation).map(t=>t.origin.turn),open_concern_pending:f2s.state.open_concern_pending,complete:f2s.state.session_complete===true,second_response:f2.body?.response};
 result.failures=[];
}catch(error){result.failures=[{name:error?.name||'Error',message:String(error?.message||error),logs}];}
finally{
 result.local_fake_provider_calls=received.length;result.outbound_requests=received.map(b=>({model:b.model,temperature:b.temperature,max_tokens:b.max_tokens,messages:b.messages}));
 if(child&&child.exitCode===null){child.kill('SIGTERM');await Promise.race([once(child,'exit'),new Promise(r=>setTimeout(r,3000))]);}
 result.server_stopped=Boolean(!child||child.exitCode!==null||child.signalCode!==null);fake.closeAllConnections?.();await new Promise(r=>fake.close(r));await rm(storage,{recursive:true,force:true});
}
result.source_sha256=Object.fromEntries(await Promise.all(['lib/session-analytics.js','lib/session-orchestrator.js'].map(async p=>[p,createHash('sha256').update(await readFile(join(root,p))).digest('hex')])));
await writeFile(join(evidence,'q2-current-teaching-view-http-integration-result.json'),JSON.stringify(result,null,2)+'\n');
console.log(JSON.stringify({out:'q2-current-teaching-view-http-integration-result.json',calls:result.local_fake_provider_calls,cases:result.cases.map(c=>({id:c.id,after_two_questions:c.after_two_questions,bound_ack:c.bound_ack,emission_failure:c.emission_failure})),failures:result.failures,source_sha256:result.source_sha256},null,2));
