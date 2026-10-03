import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp, readFile, writeFile, rm } from 'node:fs/promises';
import http from 'node:http';
import net from 'node:net';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { assessSolutionRouteTurn } from '../../../../../../../../lib/solution-completion.js';

const root = fileURLToPath(new URL('../../../../../../../../', import.meta.url));
const evidence = dirname(fileURLToPath(import.meta.url));
const storage = await mkdtemp(join(tmpdir(), 'q2-concern-bound-'));
const received = [];
const cart = JSON.parse(await readFile(join(root, 'data/cartridges/sec3/s3q02_polynomial_expansion.json'), 'utf8'));
let child; let logs = ''; let serverPort; let token = 'local-q2-only'; let stage = 'initializing';
const fake = http.createServer(async (req, res) => {
  if (req.method !== 'POST' || req.url !== '/v1/chat/completions') { res.writeHead(404); res.end('{}'); return; }
  let raw = ''; for await (const chunk of req) raw += chunk;
  const body = JSON.parse(raw); received.push(body);
  const current = body.messages?.filter(item => item.role === 'user').at(-1)?.content || '';
  const help = String(current).includes('I multiply each term')
    ? 'Good, that first square is correct. Now expand (3x − 2)(3x − 2) and identify the four products.'
    : 'To expand each squared bracket, first write it as a repeated product, then distribute its terms.';
  if (String(current).includes('SIMULATED_PROVIDER_FAILURE')) { res.writeHead(503); res.end('{}'); return; }
  res.writeHead(200, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify({ id: 'local-q2', object: 'chat.completion', model: body.model,
    choices: [{ index: 0, message: { role: 'assistant', content: help }, finish_reason: 'stop' }],
    usage: { prompt_tokens: 8, completion_tokens: 12, total_tokens: 20 } }));
});
const listen = server => new Promise(resolve => server.listen(0, '127.0.0.1', () => resolve(server.address().port)));
const providerPort = await listen(fake);
const portProbe = net.createServer(); serverPort = await listen(portProbe); await new Promise(resolve => portProbe.close(resolve));
const base = `http://127.0.0.1:${serverPort}`;
const headers = { 'Content-Type': 'application/json', 'X-Maestro-Response-Plane': 'student', 'X-Maestro-Tutor-Profile': 'production' };
const ids = ['bound-two', 'unbound-multi', 'delivery-no-ack', 'unrelated-help', 'new-doubt', 'provider-failure', 'unsupported-math', 'restart-before', 'restart-after'];
const result = { requirement_id: 'R4-Q2-INDEPENDENT-CONCERN-CONFIRMATION', attempt: 1, tests: [], external_provider_calls: 0,
  fake_local_provider_calls: 0, chat_observations: [], private_state_observations: [] };
async function launch() {
  child = spawn(process.execPath, ['server.js'], { cwd: root, env: { ...process.env, PORT: String(serverPort),
    MAESTRO_LLM_PRIMARY: 'true', MAESTRO_TUTOR_PROFILE: 'production', MAESTRO_PRODUCTION_FAIL_CLOSED: 'true',
    MAESTRO_STUDENT_OPENING: 'deterministic', MAESTRO_TUTOR_TOKEN: token, MAESTRO_SESSION_INSIGHTS_ENABLED: 'true',
    MAESTRO_SESSION_INSIGHT_DIR: storage, DEEPSEEK_API_KEY: 'local-fake-only', DEEPSEEK_MODEL: 'deepseek-v4-flash',
    DEEPSEEK_BASE_URL: `http://127.0.0.1:${providerPort}/v1`, DEEPSEEK_TIMEOUT_MS: '3000' }, stdio: ['ignore', 'pipe', 'pipe'] });
  logs = ''; child.stdout.on('data', chunk => logs += chunk); child.stderr.on('data', chunk => logs += chunk);
  for (let i = 0; i < 100; i++) { if (child.exitCode !== null) throw new Error(`server exited: ${logs}`);
    try { if ((await fetch(`${base}/api/health`)).status === 200) return; } catch {}
    await new Promise(resolve => setTimeout(resolve, 40)); }
  throw new Error(`server did not become healthy: ${logs}`);
}
async function stop() {
  if (child && child.exitCode === null) {
    child.kill('SIGTERM');
    const exited = await Promise.race([once(child, 'exit').then(() => true), new Promise(resolve => setTimeout(() => resolve(false), 2500))]);
    if (!exited) {
      child.kill('SIGKILL');
      await Promise.race([once(child, 'exit').then(() => true), new Promise(resolve => setTimeout(() => resolve(false), 2500))]);
    }
  }
  return { pid: child?.pid ?? null, exit_code: child?.exitCode ?? null, signal: child?.signalCode ?? null,
    still_running: Boolean(child && child.exitCode === null && child.signalCode === null) };
}
async function request(path, body, auth = false) { const response = await fetch(base + path, { method: body ? 'POST' : 'GET', headers: { ...headers,
  ...(auth ? { 'X-Maestro-Tutor-Token': token } : {}) }, body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(15000) });
  return { status: response.status, body: await response.json() }; }
async function start(id, resume = false) { const out = await request('/api/start', { cartridge_id: 's3q02', session_id: id, locale: 'en', resume }); assert.equal(out.status, 200, JSON.stringify(out)); return out.body; }
async function chat(id, message) { const out = await request('/api/chat', { cartridge_id: 's3q02', session_id: id, locale: 'en', message });
  result.chat_observations.push({ session: id, message, status: out.status, response: out.body });
  assert.equal(out.status, 200, JSON.stringify(out)); return out.body; }
async function snap(id) {
  const publicView = await request(`/api/session/export?session_id=${id}&cartridge_id=s3q02`, undefined, true);
  assert.equal(publicView.status, 200, JSON.stringify(publicView));
  assert.equal(Object.hasOwn(publicView.body, 'resume_state'), false, 'public export keeps private state private');
  const state = JSON.parse(await readFile(join(storage, `s3q02__${id}.json`), 'utf8'));
  result.private_state_observations.push({ session: id, analytics_turns: state.analytics?.turns,
    open_concern_pending: state.open_concern_pending, threads: state.resume_state.questionThreads?.threads,
    target: state.resume_state.questionThreads?.confirmation_target_thread_id,
    deliveries: state.resume_state.questionThreads?.threads?.flatMap(thread => thread.deliveries || []),
    recent_history: state.resume_state.history?.slice(-4) });
  return state;
}
async function seed(id, snapshot) { snapshot.session_id = id; await writeFile(join(storage, `s3q02__${id}.json`), JSON.stringify(snapshot)); }
function rotate(snapshot, prefix) {
  const eventCountBefore = (snapshot.events || []).length;
  snapshot.events = [...(snapshot.events || []), ...Array.from({ length: 125 }, (_, i) =>
    ({ turn: i + 1, type: 'rotation_control', source_id: `${prefix}.${i}` }))];
  const historyBefore = snapshot.resume_state.history.length;
  const filler = Array.from({ length: 18 }, (_, i) => [
    { role: 'user', content: `${prefix} synthetic history ${i}` },
    { role: 'assistant', content: `${prefix} synthetic answer ${i}` },
  ]).flat();
  snapshot.resume_state.history = [...snapshot.resume_state.history, ...filler].slice(-30);
  result.rotations ??= [];
  result.rotations.push({ prefix, event_count_before: eventCountBefore, event_count_after: snapshot.events.length,
    history_count_before: historyBefore, history_count_after: snapshot.resume_state.history.length,
    original_history_evicted: snapshot.resume_state.history.some(item => item.content === 'I am uncertain about why this step works.') === false });
  return snapshot;
}
function check(id, family, condition, details) { result.tests.push({ family, session: id, pass: Boolean(condition), details }); }try {
  stage='exact_native_T1_T2_mocked_http'; await launch();
  const id='q2-confirmed-state-candidate';
  const t1='I see that both brackets are squared. How can I start expanding them without losing any terms?';
  const t2='That answers my question. I multiply each term in (4x − 1)(4x − 1): 16x² − 4x − 4x + 1, so the first square is 16x² − 8x + 1.';
  await start(id); const reply1=await chat(id,t1); const before=await snap(id);
  const math=assessSolutionRouteTurn(cart,t2,before.resume_state.history,'en',2);
  const reply2=await chat(id,t2); const after=await snap(id);
  const thread=after.resume_state.questionThreads.threads.find(item=>item.origin.turn===1);
  const tutorPrompt=(received[1]?.messages||[]).map(item=>String(item.content||'')).join(' ');
  const firstSquare=after.resume_state.history?.findLast(item=>item.role==='user')?.answerTask||null;
  const observation={stale_original_unresolved_in_prompt:tutorPrompt.includes('ORIGINAL UNRESOLVED LEARNER QUESTION'), retained_original_label:tutorPrompt.includes('RETAINED ORIGINAL LEARNER QUESTION'), open_student_question_label:tutorPrompt.includes('OPEN STUDENT QUESTION'), original_question_in_prompt:tutorPrompt.includes(t1), prompt_contains_current_t2:tutorPrompt.includes('I multiply each term'), student_inputs:[t1,t2],support_delivery_before_ack:before.resume_state.questionThreads.threads[0]?.deliveries||[],confirmation:thread?.confirmation||null,
    math_claims:math.claims.map(({raw_span,role,assessment,ownership})=>({raw_span,role,assessment,ownership})),observed_math_errors:math.observed_errors,
    first_square_task:firstSquare,open_concern_pending:after.open_concern_pending,whole_session_complete:after.session_complete===true,
    replies:[reply1,reply2],source_checkpoint:after.resume_state.questionThreads};
  result.tests=[{family:'exact_native_two_turn_consumer_replay',pass:Boolean(observation.support_delivery_before_ack.length===1&&observation.confirmation?.turn===2&&observation.open_concern_pending===false&&!observation.whole_session_complete),details:observation}];
  result.exact_native_input_identity={evidence:'q2-normal-native-final-result.json',session_id:'q2-normal-native-final-1790980993686',turns:[0,1]};
  result.cases_executed=1; result.families_passed=result.tests.filter(x=>x.pass).length; result.families_failed=result.tests.filter(x=>!x.pass).length;
} catch(error) { result.failure={stage,name:error?.name||'Error',message:String(error?.message||error),logs}; }
finally {
  result.fake_local_provider_calls=received.length; result.shutdown=await stop(); result.server_stopped=!result.shutdown.still_running;
  fake.closeAllConnections?.(); await new Promise(resolve=>fake.close(resolve)); await rm(storage,{recursive:true,force:true});
}  result.outbound_model_requests=received.map(body=>({model:body.model,temperature:body.temperature,max_tokens:body.max_tokens,messages:body.messages}));
  result.source_sha256 = Object.fromEntries(await Promise.all(['lib/session-orchestrator.js']
  .map(async path => { const { createHash } = await import('node:crypto'); return [path,
    createHash('sha256').update(await readFile(join(root, path))).digest('hex')]; })));
await writeFile(join(evidence, 'q2-confirmed-concern-teaching-state-candidate-http-result.json'), JSON.stringify(result, null, 2) + '\n');
console.log(JSON.stringify(result, null, 2));

