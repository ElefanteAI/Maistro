import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp, readdir, readFile, writeFile } from 'node:fs/promises';
import http from 'node:http';
import net from 'node:net';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';

const root = process.cwd();
const evidencePath = fileURLToPath(new URL('./q2-bound-inquiry-first-reply-verified-close-http-result.json', import.meta.url));
const messages = [
  'I see that both brackets are squared. How can I start expanding them without losing any terms?',
  'That answers my question. I multiply each term in (4x − 1)(4x − 1): 16x² − 4x − 4x + 1, so the first square is 16x² − 8x + 1.',
  'For the second square I got (3x − 2)(3x − 2) = 9x² + 12x + 4. Is the middle term’s sign right?',
  'That explains the sign. The second square is 9x² − 12x + 4, so both square expansions are correct.',
  'Multiplying (16x² − 8x + 1)(9x² − 12x + 4), I get 144x⁴ − 264x³ + 169x² − 44x + 4, which matches option B. Finished.',
  'I have a new question: why do the cross-products create the x³ term?',
];
const replies = [
  JSON.stringify({ inquiry_scope: 'current_own', learner_quote: 'How can I start expanding them without losing any terms?', reply: 'Multiply each term in the first bracket by each term in the second: 4x·4x, 4x·(−1), (−1)·4x, and (−1)·(−1). Which products do you get?' }),
  'Your first-square expansion is consistent with those four products. For the second square, which two cross-products appear?',
  JSON.stringify({ inquiry_scope: 'current_own', learner_quote: 'Is the middle term’s sign right?', reply: 'Multiply each term in the first bracket by each term in the second: (3x)(−2) and (−2)(3x) are the two cross-products. Each is negative, so together they make −12x; the constant product is +4. What middle term do you get now?' }),
  'That sign follows from multiplying a positive and a negative term: both cross-products are negative.',
  'Multiplying each term produces the stated polynomial; its x³ terms are −192x³ and −72x³, totaling −264x³.',
  JSON.stringify({ inquiry_scope: 'current_own', learner_quote: 'why do the cross-products create the x³ term?', reply: 'Each cross-product pairs a degree-two term with a degree-one term, so each has degree three. Their coefficients add to form the x³ term.' }),
];
const storage = await mkdtemp(join(tmpdir(), 'maestro-q2-confirm-question-'));
const providerRequests = [];
let calls = 0;
const provider = http.createServer(async (req, res) => {
  if (req.method !== 'POST' || req.url !== '/v1/chat/completions') { res.writeHead(404).end(); return; }
  let raw = ''; for await (const chunk of req) raw += chunk;
  providerRequests.push(JSON.parse(raw));
  const latestUser = providerRequests.at(-1)?.messages?.filter(item => item.role === 'user').at(-1)?.content || '';
  const system = providerRequests.at(-1)?.messages?.find(item => item.role === 'system')?.content || '';
  let content;
  if (system.includes('CURRENT-MESSAGE INTERPRETATION')) {
    content = latestUser === messages[0] ? replies[0] : latestUser === messages[2] ? replies[2] : latestUser === messages[5] ? replies[5] : replies[2];
  } else if (system.includes('Return strict JSON only: {"selection_id"')) {
    content = '{"selection_id":"__no_relevant_authored_support__"}';
  } else if (latestUser === messages[1] || latestUser === messages[3]) {
    content = replies[1];
  } else if (latestUser === messages[4]) {
    content = replies[4];
  } else {
    content = replies[1];
  }
  calls++;
  res.writeHead(200, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify({ id: `q2-fake-${calls}`, object: 'chat.completion', model: 'deepseek-v4-flash', choices: [{ index: 0, message: { role: 'assistant', content }, finish_reason: 'stop' }], usage: { prompt_tokens: 100, completion_tokens: 30, total_tokens: 130 } }));
});
provider.listen(0, '127.0.0.1'); await once(provider, 'listening');
const providerPort = provider.address().port;
const portProbe = net.createServer(); portProbe.listen(0, '127.0.0.1'); await once(portProbe, 'listening'); const appPort = portProbe.address().port; await new Promise(resolve => portProbe.close(resolve));
const token = 'q2-confirm-question-test-token';
const child = spawn(process.execPath, ['server.js'], { cwd: root, env: { ...process.env, PORT: String(appPort), MAESTRO_LLM_PRIMARY: 'true', MAESTRO_TUTOR_PROFILE: 'production', MAESTRO_PRODUCTION_FAIL_CLOSED: 'true', MAESTRO_STUDENT_OPENING: 'deterministic', MAESTRO_TUTOR_TOKEN: token, MAESTRO_SESSION_INSIGHTS_ENABLED: 'true', MAESTRO_SESSION_INSIGHT_DIR: storage, DEEPSEEK_API_KEY: 'q2-test-only', DEEPSEEK_MODEL: 'deepseek-v4-flash', DEEPSEEK_BASE_URL: `http://127.0.0.1:${providerPort}/v1`, DEEPSEEK_TIMEOUT_MS: '5000', OLLAMA_BASE_URL: `http://127.0.0.1:${providerPort}/local-disabled` }, stdio: ['ignore','pipe','pipe'] });
let logs = ''; child.stdout.on('data', b => logs += b); child.stderr.on('data', b => logs += b);
const base = `http://127.0.0.1:${appPort}`;
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
async function call(path, body, auth = false) { const r = await fetch(base + path, { method: body ? 'POST' : 'GET', headers: { 'Content-Type':'application/json', 'X-Maestro-Response-Plane':'student', 'X-Maestro-Tutor-Profile':'production', ...(auth ? {'X-Maestro-Tutor-Token':token} : {}) }, ...(body ? {body:JSON.stringify(body)} : {}) }); return {status:r.status, body:await r.json()}; }
let sessionId = `q2-confirm-question-${Date.now()}`; let turns = []; let publicExport = null; let privateResume = null;
try {
  let healthy = false;
  for (let i=0;i<100;i++) { assert.equal(child.exitCode, null, logs); try { const h=await fetch(base+'/api/health'); if(h.status===200){healthy=true;break;} } catch {} await wait(50); }
  assert.ok(healthy, `server unhealthy: ${logs}`);
  const started=await call('/api/start',{cartridge_id:'s3q02',session_id:sessionId,locale:'en'}); assert.equal(started.status,200,JSON.stringify(started));
  for (let i=0;i<messages.length;i++) { const result=await call('/api/chat',{cartridge_id:'s3q02',session_id:sessionId,locale:'en',message:messages[i]}); assert.equal(result.status,200,JSON.stringify(result)); turns.push({student:messages[i],reply:result.body.response,meta:result.body.meta||null}); }
  const exported=await call(`/api/session/export?session_id=${encodeURIComponent(sessionId)}&cartridge_id=s3q02`,null,true); assert.equal(exported.status,200); publicExport=exported.body;
  const files=await readdir(storage); const matching=files.filter(f=>f.endsWith('.json'));
  const privateCandidates=[]; for(const f of matching){const raw=await readFile(join(storage,f),'utf8'); if(raw.includes(sessionId)) privateCandidates.push({file:f,raw});}
  assert.ok(privateCandidates.length>0,`no private snapshot for ${sessionId}; files=${matching.join(',')}`);
  const selected=JSON.parse(privateCandidates.at(-1).raw); privateResume=selected.resume_state||selected.session?.resume_state||selected.private_resume||null;
  const prompts=providerRequests.map((request,index)=>({index,system:request.messages?.find(m=>m.role==='system')?.content||'',lastUser:request.messages?.filter(m=>m.role==='user').at(-1)?.content||''}));
  const threads=selected.resume_state?.questionThreads||selected.questionThreads||privateResume?.questionThreads||null;
  const t1Prompt=prompts.find(p=>p.lastUser===messages[0]); const t2Prompts=prompts.filter(p=>p.lastUser===messages[1]); const t3Prompts=prompts.filter(p=>p.lastUser===messages[2]); const t6Prompts=prompts.filter(p=>p.lastUser===messages[5]);
  const out={schema:'maestro.q2-bound-inquiry-first-reply-verified-close-http-result.v1',task_id:'R4-Q2-BOUND-INQUIRY-FIRST-REPLY',runtime_source_sha256:createHash('sha256').update(await readFile(join(root,'lib/session-orchestrator.js'))).digest('hex'),session_id:sessionId,provider_calls:calls,cost_usd:0,models_are_fake:true,student_messages:messages,turns,prompts:prompts.map(p=>({...p,system_sha256:createHash('sha256').update(p.system).digest('hex'),has_bound_interpretation_contract:p.system.includes('CURRENT-MESSAGE INTERPRETATION')})),public_observation:{open_concern_pending:publicExport.open_concern_pending,events:publicExport.events,mastery_summary:publicExport.mastery_summary,completed_at:publicExport.completed_at},private_snapshot_file:privateCandidates.at(-1).file,private_snapshot_sha256:createHash('sha256').update(privateCandidates.at(-1).raw).digest('hex'),private_question_threads:threads,private_history_turns:privateResume?.history?.map(x=>x.turn??null)||null,checks:{sixStudentRequests:turns.length===6,t1EntersBoundNaturalPrompt:t1Prompt?.system.includes('CURRENT-MESSAGE INTERPRETATION')===true,t2RemainsOrdinaryAck:t2Prompts.every(p=>!p.system.includes('CURRENT-MESSAGE INTERPRETATION')),t3PrioritizesCurrentQuestion:t3Prompts.some(p=>p.system.includes(messages[2])&&p.system.includes('CURRENT-MESSAGE INTERPRETATION')),firstOriginConfirmed:threads?.threads?.some(t=>t.origin.turn===1&&t.confirmation?.turn===2),t3OriginAndSupportBound:threads?.threads?.some(t=>t.origin.turn===3&&t.deliveries.some(d=>d.turn===3)),freshInquiryHasNaturalCall:t6Prompts.length===1&&t6Prompts[0].system.includes('CURRENT-MESSAGE INTERPRETATION'),freshOriginAndSupportPending:threads?.threads?.some(t=>t.origin.turn===6&&t.deliveries.some(d=>d.turn===6))&&publicExport.open_concern_pending===true}};
  for(const [name,pass] of Object.entries(out.checks)) assert.ok(pass,`failed ${name}: ${JSON.stringify(out.checks)}`);
  assert.equal(publicExport.open_concern_pending,true,'T3 question should remain pending');
  assert.ok(calls<=10,`mock provider budget exceeded: ${calls}`);
  await writeFile(evidencePath,JSON.stringify(out,null,2)+'\n','utf8');
  console.log(JSON.stringify({status:'PASS',evidencePath,calls,sourceSha256:out.runtime_source_sha256,checks:out.checks,events:out.public_observation.events},null,2));
} catch(error) {
  const failure={schema:'maestro.q2-bound-inquiry-first-reply-http-failure.v1',task_id:'R4-Q2-BOUND-INQUIRY-FIRST-REPLY',session_id:sessionId,provider_calls:calls,cost_usd:0,error:String(error?.stack||error),logs,provider_requests:providerRequests.map(r=>({model:r.model,messages:r.messages?.map(m=>({role:m.role,content:String(m.content||'').slice(0,3000)}))}))};
  await writeFile(evidencePath,JSON.stringify(failure,null,2)+'\n','utf8');
  console.error(JSON.stringify({status:'FAIL',evidencePath,calls,error:String(error?.message||error),logs},null,2)); process.exitCode=1;
} finally { await new Promise(resolve=>child.kill('SIGTERM')?child.once('exit',resolve):resolve()); await new Promise(resolve=>provider.close(resolve)); }


