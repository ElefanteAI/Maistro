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

const root = dirname(dirname(dirname(dirname(dirname(dirname(fileURLToPath(import.meta.url)))))));
const evidencePath = fileURLToPath(new URL('./q2-current-confirmation-question-ownership-http-result.json', import.meta.url));
const messages = [
  'I see that both brackets are squared. How can I start expanding them without losing any terms?',
  'That answers my question. I multiply each term in (4x − 1)(4x − 1): 16x² − 4x − 4x + 1, so the first square is 16x² − 8x + 1.',
  'For the second square I got (3x − 2)(3x − 2) = 9x² + 12x + 4. Is the middle term’s sign right?',
];
const replies = [
  "Multiply each term in (4x − 1) by each term in the other bracket: 16x², −4x, −4x, and +1. Combining the middle terms gives 16x² − 8x + 1. What do you get for the second square?",
  '{"selection_id":"solution_path.1"}',
  'For (3x − 2)(3x − 2), the cross-products are (3x)(−2) and (−2)(3x). Both are negative, so the middle term is −6x − 6x = −12x; the sign in +12x should be negative.',
];
const storage = await mkdtemp(join(tmpdir(), 'maestro-q2-confirm-question-'));
const providerRequests = [];
let calls = 0;
const provider = http.createServer(async (req, res) => {
  if (req.method !== 'POST' || req.url !== '/v1/chat/completions') { res.writeHead(404).end(); return; }
  let raw = ''; for await (const chunk of req) raw += chunk;
  providerRequests.push(JSON.parse(raw));
  const content = replies[calls] ?? replies.at(-1); calls++;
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
  const out={schema:'maestro.q2-current-confirmation-question-ownership-http-result.v1',task_id:'R4-Q2-CURRENT-CONFIRMATION-QUESTION-OWNERSHIP',runtime_source_sha256:createHash('sha256').update(await readFile(join(root,'lib/session-orchestrator.js'))).digest('hex'),session_id:sessionId,provider_calls:calls,cost_usd:0,models_are_fake:true,student_messages:messages,turns,prompts:prompts.map(p=>({...p,system_sha256:createHash('sha256').update(p.system).digest('hex')})),public_observation:{open_concern_pending:publicExport.open_concern_pending,events:publicExport.events,mastery_summary:publicExport.mastery_summary,completed_at:publicExport.completed_at},private_snapshot_file:privateCandidates.at(-1).file,private_snapshot_sha256:createHash('sha256').update(privateCandidates.at(-1).raw).digest('hex'),private_question_threads:selected.resume_state?.questionThreads||selected.questionThreads||privateResume?.questionThreads||null,private_history_turns:privateResume?.history?.map(x=>x.turn??null)||null,checks:{threeStudentRequests:true,currentQuestionInNaturalPrompt:prompts.some(p=>p.system.includes(messages[2])),t3PromptWasNotAuthoredSelector:!prompts.some(p=>p.lastUser===messages[2]&&p.system.includes('selection_id')),currentQuestionOriginVisible:publicExport.events?.some(e=>e.type==='learner_question_open'&&e.turn===3),noNewMastery:publicExport.mastery_summary?.completed===false}};
  assert.ok(out.checks.currentQuestionInNaturalPrompt,'T3 did not enter a contextual natural prompt');
  assert.ok(out.checks.t3PromptWasNotAuthoredSelector,'T3 still entered strict authored selector');
  assert.ok(out.checks.currentQuestionOriginVisible,'T3 confirmation inquiry did not register as question origin');
  assert.equal(publicExport.open_concern_pending,true,'T3 question should remain pending');
  assert.equal(publicExport.mastery_summary?.completed,false,'test must not claim lesson mastery');
  assert.ok(calls<=10,`mock provider budget exceeded: ${calls}`);
  await writeFile(evidencePath,JSON.stringify(out,null,2)+'\n','utf8');
  console.log(JSON.stringify({status:'PASS',evidencePath,calls,sourceSha256:out.runtime_source_sha256,checks:out.checks,events:out.public_observation.events},null,2));
} catch(error) {
  const failure={schema:'maestro.q2-current-confirmation-question-ownership-http-failure.v1',task_id:'R4-Q2-CURRENT-CONFIRMATION-QUESTION-OWNERSHIP',session_id:sessionId,provider_calls:calls,cost_usd:0,error:String(error?.stack||error),logs,provider_requests:providerRequests.map(r=>({model:r.model,messages:r.messages?.map(m=>({role:m.role,content:String(m.content||'').slice(0,3000)}))}))};
  await writeFile(evidencePath,JSON.stringify(failure,null,2)+'\n','utf8');
  console.error(JSON.stringify({status:'FAIL',evidencePath,calls,error:String(error?.message||error),logs},null,2)); process.exitCode=1;
} finally { await new Promise(resolve=>child.kill('SIGTERM')?child.once('exit',resolve):resolve()); await new Promise(resolve=>provider.close(resolve)); }
