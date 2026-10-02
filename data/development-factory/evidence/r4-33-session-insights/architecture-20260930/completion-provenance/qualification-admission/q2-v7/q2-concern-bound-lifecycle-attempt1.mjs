import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp, readFile, writeFile, rm } from 'node:fs/promises';
import http from 'node:http';
import net from 'node:net';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../../../../../../../../', import.meta.url));
const evidence = dirname(fileURLToPath(import.meta.url));
const storage = await mkdtemp(join(tmpdir(), 'q2-concern-bound-'));
const received = [];
let child; let logs = ''; let serverPort; let token = 'local-q2-only'; let stopped = false;
const fake = http.createServer(async (req, res) => {
  if (req.method !== 'POST' || req.url !== '/v1/chat/completions') { res.writeHead(404); res.end('{}'); return; }
  let raw = ''; for await (const chunk of req) raw += chunk;
  const body = JSON.parse(raw); received.push(body);
  const current = body.messages?.filter(item => item.role === 'user').at(-1)?.content || '';
  if (String(current).includes('SIMULATED_PROVIDER_FAILURE')) { res.writeHead(503); res.end('{}'); return; }
  res.writeHead(200, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify({ id: 'local-q2', object: 'chat.completion', model: body.model,
    choices: [{ index: 0, message: { role: 'assistant', content: 'Let us examine the question you raised and connect it to the example.' }, finish_reason: 'stop' }],
    usage: { prompt_tokens: 8, completion_tokens: 12, total_tokens: 20 } }));
});
const listen = server => new Promise(resolve => server.listen(0, '127.0.0.1', () => resolve(server.address().port)));
const providerPort = await listen(fake);
const portProbe = net.createServer(); serverPort = await listen(portProbe); await new Promise(resolve => portProbe.close(resolve));
const base = `http://127.0.0.1:${serverPort}`;
const headers = { 'Content-Type': 'application/json', 'X-Maestro-Response-Plane': 'student', 'X-Maestro-Tutor-Profile': 'production' };
const ids = ['bound-two', 'unbound-multi', 'delivery-no-ack', 'unrelated-help', 'new-doubt', 'provider-failure', 'unsupported-math', 'restart-before', 'restart-after'];
const result = { requirement_id: 'R4-Q2-CONCERN-IDENTITY', attempt: 1, tests: [], external_provider_calls: 0, fake_local_provider_calls: 0 };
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
async function stop() { if (child && child.exitCode === null) { child.kill('SIGTERM'); await Promise.race([once(child, 'exit'), new Promise(resolve => setTimeout(resolve, 3500))]);
  if (child.exitCode === null) { child.kill('SIGKILL'); await once(child, 'exit'); } } child = null; }
async function request(path, body, auth = false) { const response = await fetch(base + path, { method: body ? 'POST' : 'GET', headers: { ...headers,
  ...(auth ? { 'X-Maestro-Tutor-Token': token } : {}) }, body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(15000) });
  return { status: response.status, body: await response.json() }; }
async function start(id, resume = false) { const out = await request('/api/start', { cartridge_id: 's3q02', session_id: id, locale: 'en', resume }); assert.equal(out.status, 200, JSON.stringify(out)); return out.body; }
async function chat(id, message) { const out = await request('/api/chat', { cartridge_id: 's3q02', session_id: id, locale: 'en', message }); assert.equal(out.status, 200, JSON.stringify(out)); return out.body; }
async function snap(id) { const out = await request(`/api/session/export?session_id=${id}&cartridge_id=s3q02`, undefined, true); assert.equal(out.status, 200, JSON.stringify(out)); return out.body; }
async function seed(id, snapshot) { snapshot.session_id = id; await writeFile(join(storage, `s3q02__${id}.json`), JSON.stringify(snapshot)); }
function check(id, family, condition, details) { assert.ok(condition, `${family}: ${JSON.stringify(details)}`); result.tests.push({ family, session: id, pass: true, details }); }
try {
  await launch();
  // 1. Two concern turns, one acknowledgment: only the explicit focus resolves.
  await start(ids[0]); await chat(ids[0], 'I am unsure why the two terms can be combined.');
  const first = await snap(ids[0]);
  await chat(ids[0], 'I still do not understand how the signs work.');
  const second = await snap(ids[0]);
  await chat(ids[0], 'That answers my question, thanks.');
  const afterAck = await snap(ids[0]);
  check(ids[0], 'two_origins_one_bound_ack', first.resume_state.learnerQuestionLifecycle.supportReceipts.length === 1
    && second.resume_state.learnerQuestionLifecycle.origins.length === 2
    && afterAck.resume_state.learnerQuestionLifecycle.resolutions.length === 1
    && afterAck.resume_state.learnerQuestionLifecycle.resolutions[0].origin_turn === 2
    && afterAck.open_concern_pending === true, { origins: afterAck.resume_state.learnerQuestionLifecycle.origins.length,
      resolved: afterAck.resume_state.learnerQuestionLifecycle.resolutions, pending: afterAck.open_concern_pending });

  // 2. Restored multiple unbound origins cannot be targeted by generic acknowledgment.
  const unbound = await snap(ids[0]); const unboundLife = unbound.resume_state.learnerQuestionLifecycle;
  unboundLife.resolutions = []; unboundLife.supportReceipts = []; unboundLife.awaitingConfirmation = null;
  unbound.open_concern_pending = true; await seed(ids[1], unbound); await start(ids[1], true);
  await chat(ids[1], 'That answers my question, thanks.'); const unboundAfter = await snap(ids[1]);
  check(ids[1], 'generic_ack_multiple_unbound', unboundAfter.resume_state.learnerQuestionLifecycle.resolutions.length === 0
    && unboundAfter.open_concern_pending === true, { resolved: unboundAfter.resume_state.learnerQuestionLifecycle.resolutions.length,
      pending: unboundAfter.open_concern_pending });

  // 3. Delivery alone remains unconfirmed.
  await start(ids[2]); await chat(ids[2], 'I am confused about the example.'); const delivery = await snap(ids[2]);
  check(ids[2], 'answer_delivery_without_ack', delivery.resume_state.learnerQuestionLifecycle.supportReceipts.length === 1
    && delivery.resume_state.learnerQuestionLifecycle.resolutions.length === 0 && delivery.open_concern_pending === true,
    { receiptCount: delivery.resume_state.learnerQuestionLifecycle.supportReceipts.length, pending: delivery.open_concern_pending });

  // 4. A pre-existing origin plus a non-concern help turn cannot acquire a receipt.
  const unrelated = structuredClone(unbound); unrelated.resume_state.learnerQuestionLifecycle.origins = [
    { turn: 1, source_id: 'learner.open_concern', question: 'Older concern', origin_id: 'learner.open_concern:1' }];
  unrelated.resume_state.learnerQuestionLifecycle.resolutions = []; unrelated.open_concern_pending = true;
  await seed(ids[3], unrelated); await start(ids[3], true); await chat(ids[3], 'I expanded the next expression.');
  const unrelatedAfter = await snap(ids[3]);
  check(ids[3], 'unrelated_help', unrelatedAfter.resume_state.learnerQuestionLifecycle.supportReceipts.length === 0
    && unrelatedAfter.resume_state.learnerQuestionLifecycle.awaitingConfirmation === null,
    { receipts: unrelatedAfter.resume_state.learnerQuestionLifecycle.supportReceipts.length,
      focus: unrelatedAfter.resume_state.learnerQuestionLifecycle.awaitingConfirmation });

  // 5. New doubt replaces focus; provider failure cannot emit a receipt.
  await start(ids[4]); await chat(ids[4], 'I am unsure about the first step.'); await chat(ids[4], 'I still doubt the other step.');
  const doubt = await snap(ids[4]);
  check(ids[4], 'new_doubt_or_provider_failure_new_doubt', doubt.resume_state.learnerQuestionLifecycle.origins.length === 2
    && doubt.resume_state.learnerQuestionLifecycle.awaitingConfirmation.origin_turn === 2
    && doubt.resume_state.learnerQuestionLifecycle.resolutions.length === 0,
    { origins: doubt.resume_state.learnerQuestionLifecycle.origins.length, focus: doubt.resume_state.learnerQuestionLifecycle.awaitingConfirmation });
  await start(ids[5]); await chat(ids[5], 'I am unsure about this. SIMULATED_PROVIDER_FAILURE');
  const failure = await snap(ids[5]);
  check(ids[5], 'new_doubt_or_provider_failure_failure', failure.resume_state.learnerQuestionLifecycle.supportReceipts.length === 0
    && failure.resume_state.learnerQuestionLifecycle.awaitingConfirmation === null && failure.open_concern_pending === true,
    { receipts: failure.resume_state.learnerQuestionLifecycle.supportReceipts.length, pending: failure.open_concern_pending });

  // 6. An unknown math claim embedded in an acknowledgment must not consume focus.
  await start(ids[6]); await chat(ids[6], 'I am unsure about this explanation.');
  await chat(ids[6], 'That answers my question; x^999999 = y^777777.'); const unknown = await snap(ids[6]);
  check(ids[6], 'unsupported_mathematics', unknown.resume_state.learnerQuestionLifecycle.resolutions.length === 0
    && unknown.open_concern_pending === true, { resolutionCount: unknown.resume_state.learnerQuestionLifecycle.resolutions.length,
      pending: unknown.open_concern_pending });

  // 7. Existing correct-completion history does not discharge legacy pending origins.
  const actualPath = join(evidence, 'q2-green-attribution-live-private-synthetic-snapshot.json');
  const actual = JSON.parse(await readFile(actualPath, 'utf8')); actual.session_id = ids[6] + '-correct-old';
  actual.resume_state.learnerQuestionLifecycle = { schema: 'maestro.learner-question-lifecycle.v1',
    origins: [{ turn: 1, source_id: 'learner.open_concern', question: 'Old concern', origin_id: 'learner.open_concern:1' }],
    resolutions: [], supportReceipts: [], awaitingConfirmation: null, legacyPendingUnknown: false };
  actual.open_concern_pending = true; await seed(ids[6] + '-correct-old', actual); await start(ids[6] + '-correct-old', true);
  await chat(ids[6] + '-correct-old', 'That answers my question, thanks.'); const oldCorrect = await snap(ids[6] + '-correct-old');
  check(ids[6] + '-correct-old', 'correct_polynomial_old_pending', oldCorrect.open_concern_pending === true
    && oldCorrect.session_complete === false && oldCorrect.resume_state.learnerQuestionLifecycle.resolutions.length === 0,
    { pending: oldCorrect.open_concern_pending, complete: oldCorrect.session_complete });

  // 8. Restart before acknowledgment preserves the emitted receipt and focus.
  await start(ids[7]); await chat(ids[7], 'I am uncertain about why this step works.'); const beforeRestart = await snap(ids[7]);
  await stop(); await launch(); await start(ids[7], true); const reopenedBefore = await snap(ids[7]);
  check(ids[7], 'restart_before_ack', beforeRestart.resume_state.learnerQuestionLifecycle.awaitingConfirmation?.receipt_id
    === reopenedBefore.resume_state.learnerQuestionLifecycle.awaitingConfirmation?.receipt_id
    && reopenedBefore.open_concern_pending === true, { focus: reopenedBefore.resume_state.learnerQuestionLifecycle.awaitingConfirmation,
      pending: reopenedBefore.open_concern_pending });

  // 9. Restart after acknowledgment preserves exact receipt chronology and other pending origins.
  await chat(ids[7], 'I have another doubt about the signs.'); await chat(ids[7], 'That answers my question, thanks.');
  const beforeAckRestart = await snap(ids[7]); await stop(); await launch(); await start(ids[7], true);
  const afterAckRestart = await snap(ids[7]); const life = afterAckRestart.resume_state.learnerQuestionLifecycle;
  check(ids[7], 'restart_after_ack', life.resolutions.length === 1 && life.resolutions[0].origin_turn === 2
    && life.resolutions[0].receipt_id && life.supportReceipts.some(item => item.receipt_id === life.resolutions[0].receipt_id)
    && afterAckRestart.open_concern_pending === true && beforeAckRestart.resume_state.learnerQuestionLifecycle.resolutions.length === 1,
    { resolutions: life.resolutions, receipts: life.supportReceipts.length, pending: afterAckRestart.open_concern_pending });
  result.fake_local_provider_calls = received.length;
  result.families_passed = result.tests.length;
  result.server_stopped = false;
} finally {
  await stop(); result.server_stopped = true; await new Promise(resolve => fake.close(resolve));
  await rm(storage, { recursive: true, force: true });
}
result.source_sha256 = Object.fromEntries(await Promise.all(['lib/session-analytics.js', 'lib/session-orchestrator.js', 'server.js']
  .map(async path => { const { createHash } = await import('node:crypto'); return [path,
    createHash('sha256').update(await readFile(join(root, path))).digest('hex')]; })));
await writeFile(join(evidence, 'q2-concern-bound-lifecycle-attempt1-result.json'), JSON.stringify(result, null, 2) + '\n');
console.log(JSON.stringify(result, null, 2));
