import assert from 'node:assert/strict';
import {createHash,randomUUID} from 'node:crypto';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {mkdtemp,readFile,writeFile,readdir} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import http from 'node:http';import net from 'node:net';
const root=process.cwd(),ev=dirname(fileURLToPath(import.meta.url)),sha=b=>createHash('sha256').update(b).digest('hex');
const frozen={'lib/session-orchestrator.js':'bedb9a8a26fa90bc9fef4ac435ee49815300c5775cbe64a463a9df6122f6f1c8','lib/authored-teaching-selection.js':'c502b260ac8f503a27551f7cc2221e86ec8cd42bac76109d8415be6d3eb49336'};
for(const [p,h]of Object.entries(frozen))assert.equal(sha(await readFile(join(root,p))),h);
const reserved=JSON.parse(await readFile(join(ev,'q2-source-core-composition-independent-reserved-cases.json'),'utf8'));
const result={schema:'maestro.q2-source-core-attempt2-independent-http.v1',source_hashes:frozen,status:'RUNNING',checks:[],requests:[],http:[],provider_calls:0,model_calls:0,external_calls:0,cost_usd:0};
const storage=await mkdtemp(join(tmpdir(),'q2-core-independent-'));let child=null,fake=null,logs='',current=null,calls=0;
const listen=s=>new Promise((resolve,reject)=>{s.once('error',reject);s.listen(0,'127.0.0.1',()=>resolve(s.address().port));});
const selected={earlier_source_question_after_progress:'problem_contract.learner_questions.items.support_01.source_fact',later_source_question_before_progress:'problem_contract.learner_questions.items.support_02.source_fact',source_proof_general:'problem_contract.learner_questions.items.support_01.source_fact',planned_alternative_connection:'problem_contract.learner_questions.items.support_01.source_fact',quoted_plus_present_question:'concepts.expands_first_square.recovery_scaffold',unknown_syntax_help:'concepts.expands_first_square.recovery_scaffold',reported_only_no_question:'problem_contract.learner_questions.items.support_01.source_fact',terminal_old_uncertainty:'problem_contract.learner_questions.items.support_01.source_fact'};
const check=(name,condition,details)=>{result.checks.push({name,status:condition?'PASS':'FAIL',details});};
try{
 fake=http.createServer(async(req,res)=>{try{let raw='';for await(const c of req)raw+=c;const body=JSON.parse(raw);if(calls>=2){res.writeHead(503);res.end('{}');return;}calls++;const system=body.messages?.find(m=>m.role==='system')?.content||'';const student=body.messages?.filter(m=>m.role==='user').at(-1)?.content;assert.equal(student,current.message);const entry={ordinal:calls,case:current.id,message:student,source_id:current.selection,selection_present:system.includes(current.selection+':')||system.includes(current.selection+' ['),system};result.requests.push(entry);const response=JSON.stringify({selection_id:current.selection});entry.response_protocol='actual_plain_authored_selector';entry.response=response;res.writeHead(200,{'Content-Type':'application/json'});res.end(JSON.stringify({choices:[{message:{role:'assistant',content:response},finish_reason:'stop'}],usage:{prompt_tokens:10,completion_tokens:10,total_tokens:20}}));}catch(e){res.writeHead(500);res.end(JSON.stringify({error:{message:e.message}}));}});
 const fp=await listen(fake),probe=net.createServer(),port=await listen(probe);await new Promise(r=>probe.close(r));const base='http://127.0.0.1:'+port,token='independent-local-only';
 const env={...process.env};for(const key of Object.keys(env))if(/(?:API_KEY|API_TOKEN|TUTOR_TOKEN)$/u.test(key))env[key]='';
 const providers=JSON.parse(await readFile('data/providers/llm.json','utf8'));for(const p of providers.providers||[]){if(p.env?.api_key)env[p.env.api_key]='';if(p.env?.base_url)env[p.env.base_url]='http://127.0.0.1:1/disabled';}
 Object.assign(env,{PORT:String(port),DEFAULT_PROVIDER:'deepseek',MAESTRO_LLM_PRIMARY:'true',MAESTRO_TUTOR_PROFILE:'production',MAESTRO_PRODUCTION_FAIL_CLOSED:'true',MAESTRO_STUDENT_OPENING:'deterministic',MAESTRO_TUTOR_TOKEN:token,MAESTRO_SESSION_INSIGHTS_ENABLED:'true',MAESTRO_SESSION_INSIGHT_DIR:storage,DEEPSEEK_API_KEY:'local-fake-only',DEEPSEEK_BASE_URL:'http://127.0.0.1:'+fp+'/v1',DEEPSEEK_MODEL:'deepseek-v4-flash',DEEPSEEK_TIMEOUT_MS:'4000',DOTENV_CONFIG_PATH:join(storage,'disabled.env'),OLLAMA_BASE_URL:'http://127.0.0.1:1/disabled'});
 child=spawn(process.execPath,['server.js'],{cwd:root,env,windowsHide:true,stdio:['ignore','pipe','pipe']});result.owned_pid=child.pid;child.stdout.on('data',b=>logs+=b);child.stderr.on('data',b=>logs+=b);
 let ready=false;for(let i=0;i<150;i++){assert.equal(child.exitCode,null,logs);try{if((await fetch(base+'/api/health')).status===200){ready=true;break;}}catch{}await new Promise(r=>setTimeout(r,50));}assert.ok(ready,'No health');
 const req=async(path,body,auth=false)=>{const r=await fetch(base+path,{method:body?'POST':'GET',headers:{'Content-Type':'application/json','X-Maestro-Response-Plane':'student','X-Maestro-Tutor-Profile':'production',...(auth?{'X-Maestro-Tutor-Token':token}:{})},...(body?{body:JSON.stringify(body)}:{}),signal:AbortSignal.timeout(15000)});const value=await r.json();result.http.push({path,status:r.status,body:value});return{status:r.status,body:value};};
 const start=async()=>{const session='q2-independent-'+randomUUID();assert.equal((await req('/api/start',{cartridge_id:'s3q02',session_id:session,locale:'en'})).status,200);return session;};
 const chat=async(session,message,selection,scope,id)=>{current={message,selection,scope,id};const before=calls,r=await req('/api/chat',{cartridge_id:'s3q02',session_id:session,locale:'en',message});const exported=await req('/api/session/export?session_id='+session+'&cartridge_id=s3q02',null,true);const files=await readdir(storage);let privateState=null;for(const f of files){if(f.includes(session)&&f.endsWith('.json'))privateState=JSON.parse(await readFile(join(storage,f),'utf8'));}return{status:r.status,response:r.body?.response||'',public:exported.body,private:privateState,calls:calls-before,requests:result.requests.filter(x=>x.case===id)};};
 for(const c of reserved.cases.filter(c=>c.id==='quoted_plus_present_question')){
  const session=await start();
  if(c.id==='earlier_source_question_after_progress'){
   const setup=await chat(session,'The first square is 16x² − 8x + 1.','concepts.expands_second_square.recovery_scaffold','no_current_inquiry','earlier_setup');result.setup=setup;
   check('earlier_setup_actual_progress',setup.public?.analytics?.mastery?.active_concept_id!=='expands_first_square',setup.public?.analytics?.mastery);
  }
  const out=await chat(session,c.input,selected[c.id],'current_own',c.id);result.checks.push({name:c.id,status:'OBSERVED_FOR_INDEPENDENT_SEMANTIC_REVIEW',expectation:c.expectation,actual:out});
  if(out.response.includes('cannot yet give a supported explanation')||out.status!==200){result.stop='Mandatory useful response unavailable: '+c.id;break;}
 }
 result.status=result.stop?'STOPPED_MANDATORY_CONSUMER_FAILURE':'OBSERVED_REQUIRES_REVIEW';
}catch(e){result.status='ERROR';result.error=String(e.stack||e);}
finally{if(child&&child.exitCode===null){child.kill('SIGTERM');await Promise.race([once(child,'exit'),new Promise(r=>setTimeout(r,4000))]);if(child.exitCode===null)child.kill('SIGKILL');}result.owned_server_stopped=child?.exitCode!==null||child?.signalCode!==null;if(fake)await new Promise(r=>fake.close(r));result.logs=logs;result.provider_calls=calls;result.storage=storage;result.source_stable=true;for(const[p,h]of Object.entries(frozen))if(sha(await readFile(join(root,p)))!==h)result.source_stable=false;await writeFile(join(ev,'q2-source-core-assignment-order-attempt2-independent-quoted-protocol-result.json'),JSON.stringify(result,null,2)+'\n');console.log(JSON.stringify({status:result.status,stop:result.stop,calls,error:result.error,source_stable:result.source_stable,checks:result.checks.map(c=>({name:c.name,status:c.status,response:c.actual?.response}))}));}
