import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { spawn, execFileSync } from 'node:child_process';
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync, renameSync, rmSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { runDevelopmentFactoryAttempt } from '../../../../lib/development-factory-runner.js';
import { createGateway } from '../../../../scripts/development-factory-ollama-gateway.js';
import { intakeDevelopmentFactoryTask, markDevelopmentFactoryTaskReady } from '../../../../lib/development-factory-queue.js';
import { openDevelopmentFactoryLedger } from '../../../../lib/development-factory-ledger.js';
import { fingerprintDevelopmentFactoryBaseline } from '../../../../lib/development-factory-baseline.js';

const ROOT = process.cwd();
const BASE = 'data/development-factory/evidence/r4-33-session-insights';
const PACKET = 'data/development-factory/packets/r4-33-candidate-browser-save-reopen.json';
const TASK = 'R4-33-candidate-browser-save-reopen';
const CANDIDATE = 'student-engine/results/model-comparison/.frozen-2679bca';
const PIN = Object.freeze({
  commit: '2679bcaf35cce89d7776e19570163e4b47f336d2',
  runtime: 'd73edd70cd9eb30ce1380596c1a8694c9e09e55e2d88dbc7a761335a1ebb91a5',
  manifest: 'ce90ee7ce9e9d20212f2d4bd541cfdad32e75706eac413060867368a0f9b4892',
  cartridge: '89a61c0ee119c1a977821196248372fb9c0bf7a5ff8d336afe930437e7ebad5e',
  model: 'gemma4:e2b-it-qat',
  digest: '07ea59a474013479c8b6b802bef095c40e964a1d776ba02f264c0e30e1aede0c',
});
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const path = value => resolve(ROOT, value);
const json = value => `${JSON.stringify(value, null, 2)}\n`;
const readJson = value => JSON.parse(readFileSync(path(value), 'utf8'));
const atomicJson = (relativePath, value) => {
  const target = path(relativePath); mkdirSync(dirname(target), { recursive: true });
  const temp = `${target}.${process.pid}.${randomUUID()}.tmp`;
  writeFileSync(temp, json(value), { flag: 'wx', mode: 0o600 });
  try { renameSync(temp, target); }
  catch (error) { rmSync(temp, { force: true }); throw error; }
};
const uniqueCheckpoint = (attemptId, n, label) => `${BASE}/attempt-${attemptId}/checkpoint-${String(n).padStart(2,'0')}-${label}.json`;
function checkpoint(onCheckpoint, paths, attemptId, n, label, record) {
  const p = uniqueCheckpoint(attemptId, n, label);
  atomicJson(p, { schema: 'maestro-r4-33-checkpoint-v1', task_id: TASK, attempt_id: attemptId, sequence: n, label, ...record });
  paths.push(p); onCheckpoint(record, p); return p;
}
function assertAttempt(value, attemptId) {
  if (!value || value.schema !== 'maestro-r4-33-coordinator-completion-v1'
    || value.task_id !== TASK || value.attempt_id !== attemptId) throw new Error('handoff_attempt_identity_mismatch');
  const required = ['partial_student', 'partial_reopen', 'corrected_route', 'tutor_export', 'completed_reopen'];
  if (!value.observations || required.some(k => !value.observations[k] || typeof value.observations[k] !== 'object')) throw new Error('handoff_observation_missing');
  for (const key of required) {
    const observation = value.observations[key];
    if (observation.session_id !== value.session_id || typeof observation.visible_text !== 'string' || !observation.visible_text.trim()) {
      throw new Error(`handoff_observation_incomplete:${key}`);
    }
  }
  if (value.observations.corrected_route.route_id !== 'product_then_square'
    || value.observations.partial_reopen.saved_state !== true
    || value.observations.completed_reopen.saved_state !== true) throw new Error('handoff_journey_state_incomplete');
  if (typeof value.session_id !== 'string' || !value.session_id.trim()) throw new Error('handoff_session_id_missing');
  if (!Array.isArray(value.student_transcript) || value.student_transcript.length < 2) throw new Error('handoff_transcript_missing');
  if (!value.tutor_export || value.tutor_export.session_id !== value.session_id) throw new Error('handoff_tutor_export_identity_mismatch');
  if (!Array.isArray(value.screenshots) || value.screenshots.length !== 3) throw new Error('handoff_screenshots_missing');
  const allowed = new Set([
    'data/development-factory/evidence/r4-33-student-partial.png',
    'data/development-factory/evidence/r4-33-tutor-evidence.png',
    'data/development-factory/evidence/r4-33-completed-reopen.png',
  ]);
  for (const item of value.screenshots) {
    const rehearsalPath = value.rehearsal === true && item.path.startsWith(`${BASE}/rehearsal-`);
    if ((!allowed.has(item.path) && !rehearsalPath) || !existsSync(path(item.path)) || !/^[a-f0-9]{64}$/i.test(item.sha256 || '')
      || sha(readFileSync(path(item.path))) !== item.sha256) throw new Error('handoff_screenshot_invalid');
  }
  const serialized = JSON.stringify(value);
  if (/tutor_token|MAESTRO_TUTOR_TOKEN|X-Maestro-Tutor-Token/i.test(serialized)) throw new Error('handoff_contains_auth_secret');
  if (value.usage && value.usage.provider_calls !== undefined) throw new Error('coordinator_cannot_assert_gateway_usage');
  return value;
}
async function waitForCompletion(relativePath, signal, timeoutMs) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (signal.aborted) throw signal.reason || new Error('attempt_cancelled');
    if (existsSync(path(relativePath))) return readJson(relativePath);
    await delay(200, undefined, { signal });
  }
  throw new Error('coordinator_handoff_deadline');
}
function observedUsage(gatewayState) {
  const calls = gatewayState.calls;
  if (calls.length > 4 || calls.some(c => c.status === 'in_flight' || c.usage_status === 'pending')) return null;
  const failed = calls.some(c => c.status !== 'completed');
  if (failed) return null;
  return { status: 'observed', provider_calls: calls.length, cost_usd: 0,
    token_usage: calls.every(c => c.usage_status === 'reported') ? 'reported' : 'unknown' };
}
function candidatePreflight() {
  const candidate = path(CANDIDATE);
  const commit = execFileSync('git', ['-C', candidate, 'rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
  const dirty = execFileSync('git', ['-C', candidate, 'status', '--porcelain'], { encoding: 'utf8' }).trim();
  const runtime = execFileSync(process.execPath, ['scripts/runtime-contract-hash.js'], { cwd: candidate, encoding: 'utf8' }).trim();
  const manifest = sha(readFileSync(join(candidate, 'data/benchmarks/demo-candidate.json')));
  const cartridge = sha(readFileSync(join(candidate, 'data/cartridges/sec3/s3q02_polynomial_expansion.json')));
  if (commit !== PIN.commit || dirty || runtime !== PIN.runtime || manifest !== PIN.manifest || cartridge !== PIN.cartridge) {
    throw new Error('candidate_identity_preflight_mismatch');
  }
  return { commit, dirty: false, runtime_sha256: runtime, manifest_sha256: manifest, cartridge_sha256: cartridge,
    model: PIN.model, model_digest_expected: PIN.digest };
}
function disposableTask(label) {
  const baseDir = `${BASE}/rehearsal-${label}`;
  mkdirSync(path(baseDir), { recursive: true });
  const source = readJson(PACKET);
  source.task.task_id = `${TASK}-rehearsal-${label}`;
  source.task.title += ` [disposable rehearsal ${label}]`;
  source.task.execution.max_attempts = 1;
  source.task.allowed_paths = [baseDir];
  if (label === 'cancel') source.task.execution.resource_limits.max_elapsed_ms = 700;
  const packetPath = `${baseDir}/packet.json`;
  atomicJson(packetPath, source);
  const directory = path(`${baseDir}/ledger`);
  const ledger = openDevelopmentFactoryLedger({ directory, evidenceRoot: ROOT });
  intakeDevelopmentFactoryTask({ ledger, packetPath, workspaceRoot: ROOT });
  markDevelopmentFactoryTaskReady({ ledger, taskId: source.task.task_id });
  return { baseDir, taskId: source.task.task_id, directory };
}
async function runRehearsal() {
  const started = Date.now();
  const baseDir = `${BASE}/rehearsal`;
  mkdirSync(path(baseDir), { recursive: true });
  const candidate = candidatePreflight();
  const valid = disposableTask(`valid-${Date.now()}`);
  let rejectedStale = false;
  const validResult = await runDevelopmentFactoryAttempt({
    directory: valid.directory, evidenceRoot: ROOT, workspaceRoot: ROOT, taskId: valid.taskId,
    actor: 'luna-worker', provider: 'ollama', dataScope: 'frozen-6.12.0-final-qualification-student-tutor-journey',
    identity: { question_id: 's3q02', locale: 'en', cartridge_sha256: PIN.cartridge, cartridge_version: '6.10.0',
      expected_runtime_sha256: PIN.runtime, model: PIN.model, model_digest: PIN.digest, reasoning_effort: 'none', tutor_profile: 'local' },
    execute: async ({ attemptId, onCheckpoint }) => {
      const artifacts = [];
      const request = { schema: 'maestro-r4-33-coordinator-request-v1', task_id: TASK, attempt_id: attemptId,
        rehearsal: true, candidate, browser_operator: 'codex-coordinator', worker: 'luna-worker',
        completion_path: `${valid.baseDir}/complete.json`, max_provider_calls: 4, max_elapsed_ms: 1200000 };
      const requestPath = `${valid.baseDir}/request.json`; atomicJson(requestPath, request); artifacts.push(requestPath);
      checkpoint(onCheckpoint, artifacts, attemptId, 1, 'request', { request_path: requestPath });
      const stalePath = `${valid.baseDir}/stale-completion.json`;
      const stale = { schema: 'maestro-r4-33-coordinator-completion-v1', task_id: TASK, attempt_id: randomUUID() };
      atomicJson(stalePath, stale); artifacts.push(stalePath);
      try { assertAttempt(stale, attemptId); } catch (error) { rejectedStale = error.message === 'handoff_attempt_identity_mismatch'; }
      if (!rejectedStale) throw new Error('stale_completion_not_rejected');
      checkpoint(onCheckpoint, artifacts, attemptId, 2, 'stale-refused', { stale_completion_rejected: true });
      const complete = { schema: 'maestro-r4-33-coordinator-completion-v1', task_id: TASK, attempt_id: attemptId, rehearsal: true,
        observations: Object.fromEntries(['partial_student','partial_reopen','corrected_route','tutor_export','completed_reopen'].map(k => [k,{ rehearsal_only: true, session_id: `rehearsal-${attemptId}`, visible_text: 'fixture; not product evidence' }])),
        screenshots: ['data/development-factory/evidence/r4-33-student-partial.png','data/development-factory/evidence/r4-33-tutor-evidence.png','data/development-factory/evidence/r4-33-completed-reopen.png'].map(p => ({ path: p, fixture: true })) };
      // Rehearsal uses explicit fixture artifacts inside its own directory, never packet final paths.
      complete.screenshots = [];
      complete.rehearsal_artifacts = [1,2,3].map(n => { const p = `${valid.baseDir}/fixture-${n}.png`; writeFileSync(path(p), Buffer.from(`fixture-image-${n}`)); artifacts.push(p); return { path: p, sha256: sha(readFileSync(path(p))) }; });
      complete.screenshots = complete.rehearsal_artifacts;
      complete.session_id = `rehearsal-${attemptId}`;
      complete.student_transcript = [{ role: 'user', content: 'fixture only' }, { role: 'assistant', content: 'fixture only' }];
      complete.tutor_export = { session_id: complete.session_id, fixture_only: true };
      complete.observations.corrected_route.route_id = 'product_then_square';
      complete.observations.partial_reopen.saved_state = true;
      complete.observations.completed_reopen.saved_state = true;
      for (const screenshot of complete.screenshots) screenshot.sha256 = sha(readFileSync(path(screenshot.path)));
      const completionPath = `${valid.baseDir}/complete.json`; atomicJson(completionPath, complete); artifacts.push(completionPath);
      const accepted = assertAttempt(complete, attemptId);
      if (accepted.attempt_id !== attemptId || Object.keys(accepted.observations).length !== 5) throw new Error('valid_handoff_rejected');
      checkpoint(onCheckpoint, artifacts, attemptId, 3, 'valid-received', { completion_path: completionPath, valid_handoff_accepted: true });
      const statePath = `${valid.baseDir}/gateway-state.json`;
      atomicJson(statePath, { rehearsal_only: true, calls: [], status: 'no_gateway_started_no_model_calls' }); artifacts.push(statePath);
      return { evidence_paths: artifacts, usage: { status: 'observed', provider_calls: 0, cost_usd: 0, token_usage: 'not_applicable_rehearsal' } };
    },
  });
  const validLedger = openDevelopmentFactoryLedger({ directory: valid.directory, evidenceRoot: ROOT });
  const validAttempt = validLedger.snapshot().tasks.get(valid.taskId).attempts.get(validResult.attemptId);
  if (validAttempt.status !== 'completed' || !rejectedStale) throw new Error('valid_handoff_rehearsal_failed');

  const cancel = disposableTask(`cancel-${Date.now()}`);
  let cancellationOutcome = 'not_observed';
  try {
    await runDevelopmentFactoryAttempt({
      directory: cancel.directory, evidenceRoot: ROOT, workspaceRoot: ROOT, taskId: cancel.taskId,
      actor: 'luna-worker', provider: 'ollama', dataScope: 'frozen-6.12.0-final-qualification-student-tutor-journey',
      identity: { question_id: 's3q02', locale: 'en', cartridge_sha256: PIN.cartridge, cartridge_version: '6.10.0',
        expected_runtime_sha256: PIN.runtime, model: PIN.model, model_digest: PIN.digest, reasoning_effort: 'none', tutor_profile: 'local' },
      execute: async ({ attemptId, onCheckpoint, signal }) => {
        const cp = `${cancel.baseDir}/pending-call.json`;
        atomicJson(cp, { rehearsal_only: true, task_id: TASK, attempt_id: attemptId,
          active_external_call: { status: 'pending', provider: 'ollama', reservation: 'simulated-only-no-request-sent' },
          gateway_reservation_fixture: { status: 'in_flight', usage: 'unknown', simulated: true } });
        onCheckpoint({ active_external_call: { status: 'pending' } }, cp);
        await delay(5000, undefined, { signal });
        throw new Error('deadline_should_have_aborted');
      },
    });
  } catch (error) { cancellationOutcome = error.message; }
  const cancelLedger = openDevelopmentFactoryLedger({ directory: cancel.directory, evidenceRoot: ROOT });
  const cancelTask = cancelLedger.snapshot().tasks.get(cancel.taskId);
  const cancelAttempt = [...cancelTask.attempts.values()][0];
  if (cancellationOutcome !== 'factory_runner:resource_elapsed_exceeded' || cancelAttempt.status !== 'uncertain'
    || cancelAttempt.result?.usage?.status !== 'in_flight' || !existsSync(path(`${cancel.baseDir}/pending-call.json`))) {
    throw new Error('cancellation_uncertainty_not_preserved');
  }
  const summary = { schema: 'maestro-r4-33-handoff-rehearsal-v1', task_id: TASK,
    candidate_preflight: candidate, valid_handoff: { task_id: valid.taskId, attempt_id: validResult.attemptId,
      ledger_status: validAttempt.status, stale_receipt_rejected: rejectedStale, no_gateway_or_provider_calls: true },
    cancellation: { task_id: cancel.taskId, attempt_id: cancelAttempt.id, runner_error: cancellationOutcome,
      ledger_status: cancelAttempt.status, usage_status: cancelAttempt.result.usage.status,
      pending_reservation_fixture_preserved: existsSync(path(`${cancel.baseDir}/pending-call.json`)) },
    elapsed_ms: Date.now() - started, provider_calls: 0, tokens: 0, cost_usd: 0,
    limitations: ['All coordinator observations and screenshots were labeled rehearsal fixtures; no Browser, candidate service, gateway, Ollama, or model inference was used.'] };
  const summaryPath = `${baseDir}/summary.json`; atomicJson(summaryPath, summary);
  console.log(json(summary));
}
async function runLive() {
  const candidate = candidatePreflight();
  const packet = readJson(PACKET);
  const identity = { question_id: 's3q02', locale: 'en', cartridge_sha256: PIN.cartridge, cartridge_version: '6.10.0',
    expected_runtime_sha256: PIN.runtime, model: PIN.model, model_digest: PIN.digest, reasoning_effort: 'none', tutor_profile: 'local' };
  const result = await runDevelopmentFactoryAttempt({ directory: path('data/development-factory'), evidenceRoot: ROOT,
    workspaceRoot: ROOT, taskId: TASK, actor: 'luna-worker', provider: 'ollama',
    dataScope: 'frozen-6.12.0-final-qualification-student-tutor-journey', runtimeSha256: PIN.runtime, identity,
    execute: async ({ attemptId, onCheckpoint, signal }) => {
      const attemptDir = `${BASE}/attempt-${attemptId}`; mkdirSync(path(attemptDir), { recursive: true });
      const evidence = []; let n = 0; let child = null; let gateway = null; let gatewayServer = null;
      const authPath = `${attemptDir}/coordinator-auth.secret`; const logsPath = `${attemptDir}/candidate-stdout.log`;
      const statePath = `${attemptDir}/gateway-state.json`; const requestPath = `${attemptDir}/request.json`; const completePath = `${attemptDir}/complete.json`;
      const logFd = writeFileSync(path(logsPath), '', { flag: 'wx', mode: 0o600 }); void logFd;
      try {
        checkpoint(onCheckpoint, evidence, attemptId, ++n, 'preflight', { candidate, services_started: false });
        const token = randomBytes(32).toString('hex'); writeFileSync(path(authPath), token, { flag: 'wx', mode: 0o600 });
        gateway = createGateway({ host: '127.0.0.1', port: 11435, maxCalls: 4, upstream: 'http://127.0.0.1:11434', stateFile: path(statePath) });
        await new Promise((ok, no) => { gateway.server.once('error', no); gateway.server.listen(11435, '127.0.0.1', ok); }); gatewayServer = gateway.server;
        const tagsResponse = await fetch('http://127.0.0.1:11435/api/tags', { signal });
        if (!tagsResponse.ok) throw new Error('ollama_tag_preflight_failed');
        const tags = await tagsResponse.json();
        const models = Array.isArray(tags.models) ? tags.models : [];
        const found = models.find(m => m.name === PIN.model || m.model === PIN.model);
        if (!found || String(found.digest || '').replace(/^sha256:/, '') !== PIN.digest) throw new Error('pinned_model_digest_mismatch');
        const env = { ...process.env, PORT: '3012', MAESTRO_EXPERT_PILOT: 'true', MAESTRO_TUTOR_PROFILE: 'local',
          MAESTRO_SESSION_INSIGHTS_ENABLED: 'true', MAESTRO_TUTOR_TOKEN: token, DEFAULT_PROVIDER: 'ollama',
          OLLAMA_MODEL: PIN.model, OLLAMA_BASE_URL: 'http://127.0.0.1:11435', OLLAMA_MAX_TOKENS: '360', OLLAMA_REASONING_EFFORT: 'none' };
        child = spawn(process.execPath, ['server.js'], { cwd: path(CANDIDATE), env, windowsHide: true, stdio: ['ignore','pipe','pipe'] });
        const log = data => { const text = data.toString().replaceAll(token, '[REDACTED]'); appendFileSync(path(logsPath), text); };
        child.stdout.on('data', log); child.stderr.on('data', log);
        let healthy = false;
        for (let i = 0; i < 80; i++) { if (signal.aborted) throw signal.reason; if (child.exitCode !== null) throw new Error('candidate_server_exited');
          try { const r = await fetch('http://127.0.0.1:3012/api/health', { signal }); if (r.ok) { healthy = true; break; } } catch {}
          await delay(250, undefined, { signal }); }
        if (!healthy) throw new Error('candidate_server_health_timeout');
        const request = { schema: 'maestro-r4-33-coordinator-request-v1', task_id: TASK, attempt_id: attemptId, rehearsal: false,
          candidate, browser_operator: 'codex-coordinator', worker: 'luna-worker', base_url: 'http://127.0.0.1:3012/?q=s3q02&locale=en',
          completion_path: completePath, auth_file: authPath, max_provider_calls: 4, max_elapsed_ms: 1200000,
          requirements: ['partial sign-error Student state and save/reopen','corrected product-then-square route','authenticated same-session Tutor evidence','completed save/reopen'],
          screenshots: ['data/development-factory/evidence/r4-33-student-partial.png','data/development-factory/evidence/r4-33-tutor-evidence.png','data/development-factory/evidence/r4-33-completed-reopen.png'] };
        atomicJson(requestPath, request); evidence.push(requestPath, logsPath, statePath);
        checkpoint(onCheckpoint, evidence, attemptId, ++n, 'browser-ready', { browser_ready: true, request_path: requestPath, gateway_state_path: statePath, candidate_log_path: logsPath });
        const completion = assertAttempt(await waitForCompletion(completePath, signal, 1200000), attemptId);
        evidence.push(completePath, ...completion.screenshots.map(x => x.path));
        const state = readJson(statePath); const usage = observedUsage(state);
        if (!usage) throw Object.assign(new Error('gateway_usage_unreconciled_or_provider_failure'), { code: 'usage_unreconciled' });
        checkpoint(onCheckpoint, evidence, attemptId, ++n, 'journey-complete', { session_id: completion.session_id,
          coordinator_completion_path: completePath, gateway_calls: state.calls.map(c => ({ id: c.id, status: c.status, usage_status: c.usage_status, usage: c.usage })) });
        atomicJson(`${attemptDir}/final-observations.json`, { task_id: TASK, attempt_id: attemptId, candidate,
          observations: completion.observations, session_id: completion.session_id, gateway_state: state,
          model_token_usage: state.calls.every(c => c.usage_status === 'reported') ? state.calls.map(c => c.usage) : 'unknown' });
        evidence.push(`${attemptDir}/final-observations.json`);
        rmSync(path(authPath), { force: true });
        return { evidence_paths: evidence, usage };
      } catch (error) {
        const state = existsSync(path(statePath)) ? readJson(statePath) : null;
        const pending = state?.calls?.some(c => c.status === 'in_flight' || c.usage_status === 'pending');
        if (state) { const interrupted = `${BASE}/attempt-${attemptId}/interrupted-state.json`; atomicJson(interrupted, { task_id: TASK, attempt_id: attemptId, gateway_state: state, failure: error.code || error.message }); evidence.push(interrupted); }
        if (pending) checkpoint(onCheckpoint, evidence, attemptId, ++n, 'external-call-uncertain', { active_external_call: { status: 'pending', gateway_state_path: statePath } });
        throw error;
      } finally {
        if (child && child.exitCode === null) { child.kill('SIGTERM'); await Promise.race([new Promise(resolveDone => child.once('close', resolveDone)), delay(5000)]); if (child.exitCode === null) child.kill('SIGKILL'); }
        if (gatewayServer) await new Promise(resolveDone => { gatewayServer.close(resolveDone); setTimeout(() => { gatewayServer.closeAllConnections?.(); resolveDone(); }, 3000).unref(); });
        if (existsSync(path(authPath))) rmSync(path(authPath), { force: true });
      }
    },
  });
  console.log(json({ task_id: TASK, attempt_id: result.attemptId, result: result.result }));
}
const mode = process.argv[2];
if (mode === '--rehearsal') await runRehearsal();
else if (mode === '--live') await runLive();
else { console.error('usage: node data/development-factory/evidence/r4-33-session-insights/runner.mjs --rehearsal|--live'); process.exitCode = 2; }
