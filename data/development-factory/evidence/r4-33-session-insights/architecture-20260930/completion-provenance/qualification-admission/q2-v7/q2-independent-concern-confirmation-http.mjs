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
  const help = /sign/i.test(String(current))
    ? 'For the signs, trace each negative term through distribution before combining like terms.'
    : 'Expand each factor and keep the cross-products visible as you combine like terms.';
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
function check(id, family, condition, details) { result.tests.push({ family, session: id, pass: Boolean(condition), details }); }
try {
  stage = 'launch';
  await launch();
  // Retained actual T1/T2 self-report replay plus an adopted unknown-math transfer.
  const retainedId = 'q2-confirm-retained-ack';
  await start(retainedId); await chat(retainedId, 'Why does this step work?');
  const retainedBeforeAck = await snap(retainedId);
  const retainedAck = 'That answers my question. I can combine terms only when the variable and exponent both match. I am finished with the polynomial I gave and choice B.';
  const retainedMath = assessSolutionRouteTurn(cart, retainedAck, retainedBeforeAck.resume_state.history, 'en', 2);
  await chat(retainedId, retainedAck); const retainedAfterAck = await snap(retainedId);
  const retainedThread = retainedAfterAck.resume_state.questionThreads.threads.find(item => item.origin.turn === 1);
  check(retainedId, 'retained_actual_t1_t2_ack_without_math_credit', retainedBeforeAck.resume_state.questionThreads.threads[0]?.deliveries.length === 1
    && retainedThread?.confirmation?.turn === 2 && retainedMath.observed_errors.length === 0
    && retainedAfterAck.open_concern_pending === false && retainedAfterAck.session_complete !== true,
    { delivered_before_ack: retainedBeforeAck.resume_state.questionThreads.threads[0]?.deliveries.length,
      confirmation: retainedThread?.confirmation, math_claims: retainedMath.claims.map(({raw_span,role,assessment,ownership})=>({raw_span,role,assessment,ownership})),
      observed_errors: retainedMath.observed_errors, pending: retainedAfterAck.open_concern_pending,
      session_complete: retainedAfterAck.session_complete });
  const unknownId = 'q2-confirm-unknown-math';
  await start(unknownId); await chat(unknownId, 'Why do like terms combine only when powers match?');
  const unknownBeforeAck = await snap(unknownId);
  const unknownAck = retainedAck + ' The result is 7x^4 + 9.';
  const unknownMath = assessSolutionRouteTurn(cart, unknownAck, unknownBeforeAck.resume_state.history, 'en', 2);
  await chat(unknownId, unknownAck); const unknownAfterAck = await snap(unknownId);
  const unknownThread = unknownAfterAck.resume_state.questionThreads.threads.find(item => item.origin.turn === 1);
  check(unknownId, 'explicit_ack_does_not_veto_or_validate_adopted_unknown_math', unknownBeforeAck.resume_state.questionThreads.threads[0]?.deliveries.length === 1
    && unknownMath.claims.some(claim => claim.role === 'adopted' && claim.assessment === 'unknown')
    && unknownMath.observed_errors.length === 0 && unknownThread?.confirmation?.turn === 2
    && unknownAfterAck.open_concern_pending === false && unknownAfterAck.session_complete !== true,
    { delivered_before_ack: unknownBeforeAck.resume_state.questionThreads.threads[0]?.deliveries.length,
      confirmation: unknownThread?.confirmation, math_claims: unknownMath.claims.map(({raw_span,role,assessment,ownership})=>({raw_span,role,assessment,ownership})),
      observed_errors: unknownMath.observed_errors, pending: unknownAfterAck.open_concern_pending,
      session_complete: unknownAfterAck.session_complete });
  // 1. Two real question turns receive distinct accepted help; one ACK binds only to the second.
  stage = 'family1.start';
  await start(ids[0]); await chat(ids[0], 'I am unsure why the two terms can be combined.');
  stage = 'family1.snapshot1';
  const first = await snap(ids[0]);
  stage = 'family1.second_question';
  await chat(ids[0], 'How do the signs work?');
  stage = 'family1.snapshot2';
  const second = await snap(ids[0]);
  stage = 'family1.acknowledgment';
  await chat(ids[0], 'That answers my question, thanks.');
  const afterAck = await snap(ids[0]);
  const firstThreads = first.resume_state.questionThreads.threads;
  const secondThreads = second.resume_state.questionThreads.threads;
  const resolvedSecond = afterAck.resume_state.questionThreads.threads.find(item => item.origin.turn === 2);
  check(ids[0], 'two_origins_two_deliveries_one_bound_ack', firstThreads.length === 1
    && firstThreads[0]?.deliveries.length === 1 && secondThreads.length === 2
    && secondThreads[1]?.deliveries.length === 1 && resolvedSecond?.confirmation?.turn === 3
    && !afterAck.resume_state.questionThreads.threads.find(item => item.origin.turn === 1)?.confirmation
    && afterAck.open_concern_pending === true,
    { originsBeforeAck: secondThreads.length, deliveriesBeforeAck: secondThreads.map(item => item.deliveries.length),
      confirmationsAfterAck: afterAck.resume_state.questionThreads.threads.map(item => item.confirmation),
      pending: afterAck.open_concern_pending });

  // 2. Restored multiple unbound origins cannot be targeted by generic acknowledgment.
  const unbound = await snap(ids[0]); const unboundState = unbound.resume_state.questionThreads;
  unboundState.confirmation_target_thread_id = null;
  for (const thread of unboundState.threads) { thread.deliveries = []; thread.confirmation = null; }
  unboundState.legacy_pending_unknown = false;
  unbound.open_concern_pending = true; await seed(ids[1], unbound); await start(ids[1], true);
  await chat(ids[1], 'That answers my question, thanks.'); const unboundAfter = await snap(ids[1]);
  check(ids[1], 'generic_ack_multiple_unbound', unboundAfter.resume_state.questionThreads.threads.every(item => !item.confirmation)
    && unboundAfter.open_concern_pending === true, { confirmations: unboundAfter.resume_state.questionThreads.threads.filter(item => item.confirmation).length,
      pending: unboundAfter.open_concern_pending });

  // 3. Delivery alone remains unconfirmed.
  await start(ids[2]); await chat(ids[2], 'I am confused about the example.'); const delivery = await snap(ids[2]);
  check(ids[2], 'answer_delivery_without_ack', delivery.resume_state.questionThreads.threads[0]?.deliveries.length === 1
    && !delivery.resume_state.questionThreads.threads[0]?.confirmation && delivery.open_concern_pending === true,
    { deliveries: delivery.resume_state.questionThreads.threads[0]?.deliveries.length, pending: delivery.open_concern_pending });

  // 4. A pre-existing origin plus a non-concern help turn cannot acquire a receipt.
  const unrelated = structuredClone(unbound);
  unrelated.resume_state.questionThreads.threads = [{ thread_id: 'learner.open_concern:1',
    origin: { turn: 1, source_id: 'learner.open_concern', question: 'Older concern' }, deliveries: [], confirmation: null }];
  unrelated.resume_state.questionThreads.confirmation_target_thread_id = null; unrelated.open_concern_pending = true;
  await seed(ids[3], unrelated); await start(ids[3], true); await chat(ids[3], 'I expanded the next expression.');
  const unrelatedAfter = await snap(ids[3]);
  check(ids[3], 'unrelated_help', unrelatedAfter.resume_state.questionThreads.threads[0]?.deliveries.length === 0
    && unrelatedAfter.resume_state.questionThreads.confirmation_target_thread_id === null,
    { deliveries: unrelatedAfter.resume_state.questionThreads.threads[0]?.deliveries.length,
      target: unrelatedAfter.resume_state.questionThreads.confirmation_target_thread_id });

  // 5. New doubt replaces focus; provider failure cannot emit a receipt.
  await start(ids[4]); await chat(ids[4], 'Why does the first step work?'); await chat(ids[4], 'How do the signs work?');
  const doubt = await snap(ids[4]);
  check(ids[4], 'new_doubt_or_provider_failure_new_doubt', doubt.resume_state.questionThreads.threads.length === 2
    && doubt.resume_state.questionThreads.confirmation_target_thread_id === 'learner.open_concern:2'
    && doubt.resume_state.questionThreads.threads.every(item => !item.confirmation),
    { threads: doubt.resume_state.questionThreads.threads.length, target: doubt.resume_state.questionThreads.confirmation_target_thread_id });
  await start(ids[5]); await chat(ids[5], 'I am unsure about this. SIMULATED_PROVIDER_FAILURE');
  const failure = await snap(ids[5]);
  check(ids[5], 'new_doubt_or_provider_failure_failure', failure.resume_state.questionThreads.threads[0]?.deliveries.length === 0
    && failure.resume_state.questionThreads.confirmation_target_thread_id === null && failure.open_concern_pending === true,
    { deliveries: failure.resume_state.questionThreads.threads[0]?.deliveries.length, pending: failure.open_concern_pending });

  // 6. An unknown math claim embedded in an acknowledgment must not consume focus.
  await start(ids[6]); await chat(ids[6], 'I am unsure about this explanation.');
  await chat(ids[6], 'That answers my question; x^999999 = y^777777.'); const unknown = await snap(ids[6]);
  check(ids[6], 'unsupported_mathematics', unknown.resume_state.questionThreads.threads.every(item => !item.confirmation)
    && unknown.open_concern_pending === true, { confirmations: unknown.resume_state.questionThreads.threads.filter(item => item.confirmation).length,
      pending: unknown.open_concern_pending });

  // 7. Existing correct-completion history does not discharge legacy pending origins.
  const actualPath = join(evidence, 'q2-green-attribution-live-private-synthetic-snapshot.json');
  const actual = JSON.parse(await readFile(actualPath, 'utf8')); actual.session_id = ids[6] + '-correct-old';
  delete actual.resume_state.questionThreads;
  actual.resume_state.learnerQuestionLifecycle = { schema: 'maestro.learner-question-lifecycle.v1',
    origins: [{ turn: 1, source_id: 'learner.open_concern', question: 'Old concern' }],
    resolutions: [], supportReceipts: [], awaitingConfirmation: null, legacyPendingUnknown: false };
  actual.open_concern_pending = true; await seed(ids[6] + '-correct-old', actual); await start(ids[6] + '-correct-old', true);
  await chat(ids[6] + '-correct-old', 'That answers my question, thanks.'); const oldCorrect = await snap(ids[6] + '-correct-old');
  check(ids[6] + '-correct-old', 'correct_polynomial_old_pending', oldCorrect.open_concern_pending === true
    && oldCorrect.session_complete === false && oldCorrect.resume_state.questionThreads.threads.every(item => !item.confirmation),
    { pending: oldCorrect.open_concern_pending, complete: oldCorrect.session_complete });

  // 8. Private thread survives event/history rotation; legacy pending migration is idempotent.
  await start(ids[7]); await chat(ids[7], 'Why does this step work?'); const beforeRestart = await snap(ids[7]);
  await seed(ids[7], rotate(beforeRestart, 'family8')); await stop(); await launch(); await start(ids[7], true); const reopenedBefore = await snap(ids[7]);
  check(ids[7], 'restart_before_ack', JSON.stringify(beforeRestart.resume_state.questionThreads)
    === JSON.stringify(reopenedBefore.resume_state.questionThreads)
    && reopenedBefore.open_concern_pending === true, { threads: reopenedBefore.resume_state.questionThreads.threads.length,
      pending: reopenedBefore.open_concern_pending });
  const legacyPendingId = `${ids[7]}-legacy-pending`;
  const legacyPending = structuredClone(beforeRestart); delete legacyPending.resume_state.questionThreads;
  legacyPending.resume_state.learnerQuestionLifecycle = { schema: 'maestro.learner-question-lifecycle.v1',
    origins: [{ turn: 1, source_id: 'learner.open_concern', question: 'Legacy pending question' }],
    resolutions: [], legacyPendingUnknown: false }; legacyPending.open_concern_pending = true;
  await seed(legacyPendingId, rotate(legacyPending, 'legacy-pending')); await start(legacyPendingId, true);
  const legacyPendingOnce = await snap(legacyPendingId); await stop(); await launch(); await start(legacyPendingId, true);
  const legacyPendingTwice = await snap(legacyPendingId);
  check(legacyPendingId, 'restart_before_ack_v1_pending_migration_idempotent', legacyPendingOnce.open_concern_pending
    && JSON.stringify(legacyPendingOnce.resume_state.questionThreads) === JSON.stringify(legacyPendingTwice.resume_state.questionThreads)
    && legacyPendingTwice.resume_state.questionThreads.threads[0]?.origin.question === 'Legacy pending question',
    { thread: legacyPendingTwice.resume_state.questionThreads.threads[0], pending: legacyPendingTwice.open_concern_pending });

  // 9. Confirmed canonical state survives rotation; v1 resolved migration remains uncertified.
  await start(ids[8]); await chat(ids[8], 'Why does the first step work?');
  await chat(ids[8], 'How do the signs work?'); await chat(ids[8], 'That answers my question, thanks.');
  const beforeAckRestart = await snap(ids[8]); const rotatedConfirmed = rotate(beforeAckRestart, 'family9');
  await seed(ids[8], rotatedConfirmed); await stop(); await launch(); await start(ids[8], true);
  const afterAckRestart = await snap(ids[8]); const threadsAfterAck = afterAckRestart.resume_state.questionThreads.threads;
  check(ids[8], 'restart_after_ack_after_rotation', threadsAfterAck.find(item => item.origin.turn === 2)?.confirmation?.turn === 3
    && !threadsAfterAck.find(item => item.origin.turn === 1)?.confirmation && afterAckRestart.open_concern_pending === true,
    { confirmations: threadsAfterAck.map(item => item.confirmation), pending: afterAckRestart.open_concern_pending });
  const legacyResolvedId = `${ids[8]}-legacy-resolved`;
  const legacyResolved = JSON.parse(await readFile(actualPath, 'utf8')); legacyResolved.session_id = legacyResolvedId;
  delete legacyResolved.resume_state.questionThreads;
  legacyResolved.resume_state.learnerQuestionLifecycle = { schema: 'maestro.learner-question-lifecycle.v1',
    origins: [{ turn: 2, source_id: 'learner.open_concern', question: 'Legacy resolved question' }],
    resolutions: [{ origin_turn: 2, source_id: 'learner.open_concern', turn: 3, basis: 'explicit_learner_confirmation' }],
    legacyPendingUnknown: false }; legacyResolved.open_concern_pending = false;
  await seed(legacyResolvedId, rotate(legacyResolved, 'legacy-resolved')); await start(legacyResolvedId, true);
  const legacyResolvedOnce = await snap(legacyResolvedId); await stop(); await launch(); await start(legacyResolvedId, true);
  const legacyResolvedTwice = await snap(legacyResolvedId); const migrated = legacyResolvedTwice.resume_state.questionThreads;
  check(legacyResolvedId, 'restart_after_ack_v1_resolved_migration_idempotent_uncertified',
    legacyResolvedTwice.open_concern_pending === true
    && migrated.threads[0]?.legacy_resolution?.status === 'uncertified'
    && JSON.stringify(legacyResolvedOnce.resume_state.questionThreads) === JSON.stringify(migrated),
    { thread: migrated.threads[0], pending: legacyResolvedTwice.open_concern_pending });
  result.fake_local_provider_calls = received.length;
  result.cases_executed = result.tests.length;
  result.families_passed = result.tests.filter(test => test.pass).length;
  result.families_failed = result.tests.filter(test => !test.pass).length;
  result.server_stopped = false;
} catch (error) {
  result.failure = { stage, name: error?.name || 'Error', message: String(error?.message || error), logs };
} finally {
  result.fake_local_provider_calls = received.length;
  result.shutdown = await stop(); result.server_stopped = !result.shutdown.still_running; fake.closeAllConnections?.(); await new Promise(resolve => fake.close(resolve));
  await rm(storage, { recursive: true, force: true });
}
  result.source_sha256 = Object.fromEntries(await Promise.all(['lib/session-orchestrator.js']
  .map(async path => { const { createHash } = await import('node:crypto'); return [path,
    createHash('sha256').update(await readFile(join(root, path))).digest('hex')]; })));
await writeFile(join(evidence, 'q2-independent-concern-confirmation-http-result.json'), JSON.stringify(result, null, 2) + '\n');
console.log(JSON.stringify(result, null, 2));

