/**
 * Shared, non-secret configuration and dependency adapters for the Hermes
 * persona-lesson harness. The command runners return evidence rather than
 * throwing so callers can checkpoint failures before deciding whether to stop.
 */
import { spawn as nodeSpawn, spawnSync as nodeSpawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  closeSync,
  existsSync,
  openSync,
  readFileSync,
  renameSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs';
import { dirname, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { discoverCartridgeEntries } from '../lib/cartridge-discovery.js';
import { HERMES_DEVELOPMENT_TUTOR_MODEL } from '../lib/development-model-roles.js';
import { HERMES_STUDENT_MODEL, NOUS_INFERENCE_HOSTS, resolveNousUpstreamBaseUrl, startNousRequestMeter } from './nous-request-meter.mjs';

const SCRIPT_DIR = dirname(fileURLToPath(import.meta.url));
export const REPO_ROOT = resolve(SCRIPT_DIR, '..');

export const HERMES = process.env.HERMES_EXE
  || 'C:\\Users\\PC-02\\AppData\\Local\\hermes\\bin\\hermes.exe';
export const HERMES_PROVIDER = 'nous';
export const HERMES_MODEL = HERMES_STUDENT_MODEL;
export const MAX_HERMES_TURNS = 14;
const QUALIFICATION_CASE_COUNT = 96;
export const HERMES_AUTHORIZATION_DATA_SCOPE = Object.freeze({
  sends: Object.freeze([
    'public problem text',
    'public diagram accessibility description',
    'public response options',
    'full visible student and tutor message history',
    'synthetic persona instructions and applicable misconception cue',
  ]),
  excludes: Object.freeze([
    'learner identity',
    'answer key',
    'private solution or concept graph',
    'tutor-only analytics',
  ]),
});
export const BASE = process.env.MAESTRO_URL || 'http://127.0.0.1:3011';
export const OLLAMA_BASE = process.env.OLLAMA_BASE_URL || 'http://127.0.0.1:11434';

// Discover the offered bank. A stale candidate subset must never become the
// executable objective; the authorization manifest below owns each permitted
// live question/persona attempt.
export const CARTS = Object.freeze(Object.fromEntries(
  discoverCartridgeEntries(resolve(REPO_ROOT, 'data/cartridges'))
    .map(({ cartridge, source }) => [cartridge.question_id || cartridge.cartridge_id, source]),
));

/** Canonical persona IDs are stable artifact identifiers. Older runner names
 * remain accepted aliases so historical evidence can still be interpreted. */
export const PERSONA_ALIASES = Object.freeze({
  normal: 'normal',
  steady: 'normal',
  lazy: 'lazy',
  low_engagement: 'lazy',
  challenger: 'challenger',
  misconception: 'misconception',
});

export const PERSONA_LEGACY_IDS = Object.freeze({
  normal: 'steady',
  lazy: 'low_engagement',
  challenger: 'challenger',
  misconception: 'misconception',
});

/** These govern behaviour only; they never contain a solution or pass script. */
export const PERSONAS = Object.freeze({
  normal: `You are a conscientious Secondary 4 student in Quebec. You try each step, show your arithmetic,
and ask a specific question when stuck. You are capable but not fast. When the tutor explains something
useful, you apply it and continue.`,
  lazy: `You are a Secondary 4 student who would rather not do this. You give short, minimal answers,
try to get the tutor to just tell you the answer, and say things like "idk" or "cant you just tell me".
If the tutor gives you a genuinely small concrete step, you will grudgingly attempt it.`,
  challenger: `You are a confident Secondary 4 student who questions the method. You propose your own alternative
route (a different formula, decomposition, or order of operations) and ask why the tutor's way is better.
You are not rude, but you want justification. If your alternative is actually valid, you defend it.`,
  misconception: `You are a Secondary 4 student holding a specific, persistent misunderstanding about this topic.
You apply your wrong rule confidently and keep re-deriving the same wrong result even after a hint. You only
abandon it after a concrete explanation or counterexample shows why it fails. Do not silently become correct.`,
});

// Test-actor configuration, never input to MAESTRO's tutor or evidence engine.
// Reuse only the observed wrong belief, not the source turn's solution/option.
export const PERSONA_SCENARIOS = Object.freeze({
  s3q15: {
    misconception: {
      id: 'correct-route-plus-open-remaining-time-question-v1',
      source: 'data/benchmarks/lessons/s3q15_misconception_2026-09-25T19-32-47-361Z.json',
      source_turn: 4,
      belief: 'the water-left calculation gives 1494 hours, but dividing the total duration by the elapsed interval may give a different remaining-time answer',
      behavior: 'Open by showing your own water-left calculation and asking whether your different total-duration/elapsed-time ratio is a valid way to find the remaining time. The tutor must answer both the correct work and the question. Then react naturally to the answer: ask one genuine follow-up only if needed, or continue if the distinction is clear. Do not follow a fixed multi-turn script or pretend to be confused after a clear answer.',
    },
  },
  s4q17: {
    misconception: {
      id: 'perpendicular-without-spanning-bases-v1',
      source: 'data/benchmarks/lessons/s4q17_misconception_2026-09-13T00-04-18-254Z.json',
      source_turn: 1,
      belief: 'any segment perpendicular to a trapezoid base is its height, regardless of which lines its endpoints reach',
      behavior: 'Apply this belief to the visible diagram. Ask why it fails if the tutor merely replaces your formula. Revise it when an explanation shows why a height must span both parallel base lines, then continue using your own calculations. Do not follow a fixed answer script.',
    },
  },
  s4q06: {
    misconception: {
      id: 'opposite-side-touches-vertex-v1',
      source: 'data/benchmarks/lessons/s4q06_misconception_2026-09-12T19-20-30-492Z.json',
      source_turn: 5,
      belief: 'the side opposite an angle is the one that contains that vertex',
      behavior: 'Start by applying this wrong belief to the visible diagram. Defend it after a generic hint; revise it after the tutor gives a concrete explanation or counterexample. Do not silently start with the correct pairing or a complete solution. Generate your own responses, not a fixed script.',
    },
  },
});

export function sha256(value) {
  return createHash('sha256').update(value).digest('hex');
}

export function resolveRepoPath(path) {
  return resolve(REPO_ROOT, path);
}

function repositoryFile(value, label) {
  if (typeof value !== 'string' || !value.trim()) throw new Error(`${label} is required`);
  const full = resolve(REPO_ROOT, value);
  const rel = relative(REPO_ROOT, full);
  if (!rel || rel === '..' || rel.startsWith(`..\\`) || rel.startsWith('../')) {
    throw new Error(`${label} must stay inside the repository`);
  }
  return full;
}

function writeJsonAtomic(file, value) {
  const checkpoint = `${file}.checkpoint`;
  writeFileSync(checkpoint, `${JSON.stringify(value, null, 2)}\n`);
  renameSync(checkpoint, file);
}

/** Fail-closed admission for costly live inference. A claim is consumed before
 * provider use and is never rolled back after failure or interruption. */
export function claimHermesRunAuthorization({
  questionId, persona, expectedRuntimeSha256, expectedHarnessSha256, expectedCartridgeSha256, candidateSourceSha256, outputPath,
  authorizationPath = process.env.MAESTRO_HERMES_RUN_AUTHORIZATION,
  now = () => new Date(),
}) {
  const manifestPath = repositoryFile(authorizationPath, 'MAESTRO_HERMES_RUN_AUTHORIZATION');
  const outputFile = repositoryFile(outputPath, 'Hermes lesson output path');
  if (!existsSync(manifestPath)) throw new Error(`Hermes run authorization does not exist: ${relative(REPO_ROOT, manifestPath)}`);
  const raw = readFileSync(manifestPath);
  const manifestSha256 = sha256(raw);
  let manifest;
  try { manifest = JSON.parse(raw); }
  catch { throw new Error('Hermes run authorization is not valid JSON'); }
  if (manifest.schema !== 'maestro-hermes-run-authorization-v1') throw new Error('unsupported Hermes run authorization schema');
  if (manifest.status !== 'ACTIVE') throw new Error('Hermes run authorization is not ACTIVE');
  if (typeof manifest.approved_by !== 'string' || !manifest.approved_by.trim()
    || typeof manifest.decision !== 'string' || !manifest.decision.trim()) {
    throw new Error('Hermes run authorization requires approved_by and decision');
  }
  const expiresAt = Date.parse(manifest.expires_at);
  if (!Number.isFinite(expiresAt) || now().getTime() >= expiresAt) throw new Error('Hermes run authorization is expired or has no valid expiry');
  if (manifest.runtime_sha256 !== expectedRuntimeSha256) throw new Error('Hermes run authorization runtime hash mismatch');
  if (manifest.harness_sha256 !== expectedHarnessSha256) throw new Error('Hermes run authorization harness hash mismatch');
  if (manifest.candidate_source_sha256 !== candidateSourceSha256) throw new Error('Hermes run authorization candidate-pin hash mismatch');
  if (!Array.isArray(manifest.cases) || !manifest.cases.length) throw new Error('Hermes run authorization has no cases');
  validateHermesRequestedLimits(manifest);
  const caseKeys = manifest.cases.map(item => `${item?.question}/${item?.persona}`);
  if (new Set(caseKeys).size !== caseKeys.length) throw new Error('Hermes run authorization contains duplicate cases');
  const selected = manifest.cases.find(item => item?.question === questionId && item?.persona === persona);
  if (!selected) throw new Error(`Hermes run is not authorized for ${questionId}/${persona}`);
  if (selected.cartridge_sha256 !== expectedCartridgeSha256) throw new Error('Hermes run authorization cartridge hash mismatch');
  if (![1, 2].includes(selected.max_attempts)) throw new Error('authorized case max_attempts must be 1 or 2');

  return claimAuthorizedCase({
    manifestPath, manifestSha256, manifest, selected, questionId, persona, outputPath: outputFile, now,
  });
}

export function validateHermesRequestedLimits(manifest) {
  const limits = manifest.requested_limits;
  if (!limits || typeof limits !== 'object' || Array.isArray(limits)) {
    throw new Error('Hermes run authorization requires explicit requested limits');
  }
  const purpose = manifest.purpose;
  if (purpose !== undefined && purpose !== 'single_activity_validation') {
    throw new Error('unsupported Hermes run authorization purpose');
  }
  const singleActivity = purpose === 'single_activity_validation';
  const caseCount = singleActivity ? manifest.cases?.length : QUALIFICATION_CASE_COUNT;
  const expectedUpstreamRequests = caseCount * MAX_HERMES_TURNS;
  const sameList = (actual, expected) => Array.isArray(actual)
    && actual.length === expected.length
    && actual.every((item, index) => item === expected[index]);
  if (limits.provider !== HERMES_PROVIDER || limits.model !== HERMES_MODEL
    || limits.cases !== caseCount
    || limits.max_attempts_per_case !== 1
    || limits.concurrency !== 1
    || limits.max_turns_per_case !== MAX_HERMES_TURNS
    || limits.max_hermes_invocations !== expectedUpstreamRequests
    || limits.max_upstream_requests !== expectedUpstreamRequests
    || limits.max_cost_usd !== 0
    || !NOUS_INFERENCE_HOSTS.includes(limits.upstream_host)
    || !sameList(limits.toolsets, [])
    || limits.safe_mode !== true
    || limits.configured_fallbacks !== false
    || limits.failure_action !== 'retain; no retry') {
    throw new Error(`Hermes run authorization requested limits do not match the ${singleActivity ? 'single-activity validation' : 'fixed 96-lesson qualification'} boundary`);
  }
  if (singleActivity) {
    const personas = new Set(['normal', 'lazy', 'challenger', 'misconception']);
    const cases = manifest.cases;
    if (!Array.isArray(cases) || cases.length < 1 || cases.length > 2
      || cases.some(item => !item || item.max_attempts !== 1 || !personas.has(item.persona))
      || new Set(cases.map(item => item.persona)).size !== cases.length
      || new Set(cases.map(item => item.question)).size !== 1
      || new Set(cases.map(item => item.cartridge_sha256)).size !== 1
      || cases.some(item => typeof item.question !== 'string' || !item.question.trim()
        || typeof item.cartridge_sha256 !== 'string' || !/^[a-f0-9]{64}$/.test(item.cartridge_sha256))) {
      throw new Error('single-activity validation requires 1–2 distinct canonical personas for one question and cartridge hash, with one attempt each');
    }
  } else if (manifest.cases.length !== QUALIFICATION_CASE_COUNT
    || manifest.cases.some(item => item?.max_attempts !== 1)) {
    throw new Error('Hermes run authorization must contain exactly 96 one-attempt cases');
  }
  for (const key of ['sends', 'excludes']) {
    if (!sameList(manifest.data_scope?.[key], HERMES_AUTHORIZATION_DATA_SCOPE[key])) {
      throw new Error(`Hermes run authorization data_scope.${key} differs from the disclosed transfer scope`);
    }
  }
}

/** Build the one-case authorization from the same constants its validator enforces. */
export function buildHermesSingleActivityPolicy() {
  return {
    purpose: 'single_activity_validation',
    data_scope: {
      sends: [...HERMES_AUTHORIZATION_DATA_SCOPE.sends],
      excludes: [...HERMES_AUTHORIZATION_DATA_SCOPE.excludes],
    },
    requested_limits: {
      provider: HERMES_PROVIDER,
      model: HERMES_MODEL,
      cases: 1,
      max_attempts_per_case: 1,
      concurrency: 1,
      max_turns_per_case: MAX_HERMES_TURNS,
      max_hermes_invocations: MAX_HERMES_TURNS,
      max_upstream_requests: MAX_HERMES_TURNS,
      max_cost_usd: 0,
      upstream_host: 'inference-api.nousresearch.com',
      toolsets: [],
      safe_mode: true,
      configured_fallbacks: false,
      failure_action: 'retain; no retry',
    },
  };
}

function claimAuthorizedCase({
  manifestPath, manifestSha256, manifest, selected, questionId, persona, outputPath, now,
}) {
  const ledgerPath = `${manifestPath}.claims.json`;
  const lockPath = `${ledgerPath}.lock`;
  let lockFd;
  try {
    lockFd = openSync(lockPath, 'wx');
    writeFileSync(lockFd, String(process.pid));
  } catch (error) {
    throw new Error(`Hermes authorization ledger is busy; no run was claimed (${error.code || error.message})`);
  }
  try {
    const ledger = existsSync(ledgerPath)
      ? JSON.parse(readFileSync(ledgerPath, 'utf8'))
      : { schema: 'maestro-hermes-run-claims-v1', manifest_sha256: manifestSha256, claims: [] };
    if (ledger.schema !== 'maestro-hermes-run-claims-v1' || ledger.manifest_sha256 !== manifestSha256) {
      throw new Error('Hermes authorization manifest changed after its first claim');
    }
    if (!Array.isArray(ledger.claims)) throw new Error('Hermes authorization ledger is malformed');
    const attempts = ledger.claims.filter(item => item.question === questionId && item.persona === persona).length;
    if (attempts >= selected.max_attempts) throw new Error(`Hermes run attempt budget exhausted for ${questionId}/${persona}`);
    const claimedAt = now().toISOString();
    const claim = {
      id: `${questionId}/${persona}/${claimedAt}/${process.pid}`,
      question: questionId,
      persona,
      attempt: attempts + 1,
      max_attempts: selected.max_attempts,
      claimed_at: claimedAt,
      output_file: relative(REPO_ROOT, resolve(outputPath)).split('\\').join('/'),
      process_id: process.pid,
    };
    ledger.claims.push(claim);
    writeJsonAtomic(ledgerPath, ledger);
    return {
      manifest_path: relative(REPO_ROOT, manifestPath).split('\\').join('/'),
      manifest_sha256: manifestSha256,
      approved_by: manifest.approved_by,
      decision: manifest.decision,
      expires_at: manifest.expires_at,
      requested_limits: manifest.requested_limits,
      claim,
    };
  } finally {
    if (lockFd != null) closeSync(lockFd);
    if (existsSync(lockPath)) unlinkSync(lockPath);
  }
}

/** One live Hermes lesson process at a time across direct and batch runners. */
export function acquireHermesRunLock(lockPath = resolve(REPO_ROOT, 'data/benchmarks/.hermes-live-run.lock')) {
  const tryAcquire = () => {
    const fd = openSync(lockPath, 'wx');
    writeFileSync(fd, JSON.stringify({ pid: process.pid, started_at: new Date().toISOString() }));
    closeSync(fd);
  };
  try {
    tryAcquire();
  } catch (error) {
    if (error.code !== 'EEXIST') throw error;
    let owner = null;
    try { owner = JSON.parse(readFileSync(lockPath, 'utf8')); } catch {}
    let ownerAlive = false;
    if (Number.isInteger(owner?.pid)) {
      try { process.kill(owner.pid, 0); ownerAlive = true; } catch {}
    }
    if (ownerAlive) throw new Error(`another Hermes lesson is active (pid ${owner.pid})`);
    unlinkSync(lockPath);
    tryAcquire();
  }
  return () => {
    let owner = null;
    try { owner = JSON.parse(readFileSync(lockPath, 'utf8')); } catch {}
    if (owner?.pid === process.pid && existsSync(lockPath)) unlinkSync(lockPath);
  };
}

export function loadCandidatePin(readFile = readFileSync) {
  if (process.env.MAESTRO_DEV_TUTOR_PIN) {
    const file = repositoryFile(process.env.MAESTRO_DEV_TUTOR_PIN, 'MAESTRO_DEV_TUTOR_PIN');
    const raw = readFile(file, 'utf8');
    const dev = JSON.parse(raw);
    if (dev.schema !== 'maestro-development-tutor-v1' || dev.provider !== 'hermes_dev'
      || dev.model !== HERMES_DEVELOPMENT_TUTOR_MODEL || dev.remote_service !== 'nous'
      || dev.tutor_profile !== 'development' || dev.qualification !== false || dev.locale !== 'en') {
      throw new Error('Invalid diagnostic-only development tutor pin');
    }
    return { ...dev, mode: 'remote_development', source_path: relative(REPO_ROOT, file), source_sha256: sha256(raw),
      model_digest: null, reasoning_effort: 'provider_default', scope: {} };
  }
  const candidatePath = resolveRepoPath('data/benchmarks/demo-candidate.json');
  const parsed = JSON.parse(readFile(candidatePath, 'utf8'));
  const candidate = parsed?.candidate || {};
  const settings = candidate.inference_settings || {};
  return {
    source_path: 'data/benchmarks/demo-candidate.json',
    source_sha256: sha256(readFile(candidatePath)),
    provider: 'ollama',
    model: candidate.ollama_model || 'unknown',
    model_digest: candidate.pin?.digest_sha256 || 'unknown',
    reasoning_effort: settings.reasoning_effort || 'unknown',
    tutor_profile: settings.tutor_profile || 'unknown',
    locale: settings.locale || 'unknown',
    ollama_base_url: settings.base_url || OLLAMA_BASE,
    scope: candidate.scope || {},
  };
}

export function normalizePersona(requested, questionId = null) {
  const canonical = PERSONA_ALIASES[requested];
  if (!canonical) return null;
  const scenario = PERSONA_SCENARIOS[questionId]?.[canonical] || null;
  return {
    requested,
    canonical,
    legacy_alias: PERSONA_LEGACY_IDS[canonical],
    brief: PERSONAS[canonical] + (scenario ? `\nYour current mistaken belief: ${scenario.belief}.\n${scenario.behavior}` : ''),
    scenario,
  };
}

function iso(clock) {
  return new Date(clock()).toISOString();
}

function stripAnsi(text) {
  return String(text ?? '').replace(/\u001b\[[0-9;]*m/g, '');
}

export function hermesProviderErrorTextReason(value) {
  const text = stripAnsi(value);
  if (/^\s*API call failed after \d+ retries?:\s*HTTP\s+\d{3}\b/im.test(text)) {
    return 'provider_error_text';
  }
  if (/\bHTTP\s+403\b[^\r\n]*(?:Cloudflare|Attention Required)/i.test(text)) {
    return 'provider_error_text';
  }
  return null;
}

function redactHermesProcessText(value, localBaseUrl = '', secrets = []) {
  let text = String(value ?? '');
  for (const secret of secrets) {
    if (typeof secret === 'string' && secret.length > 0) text = text.split(secret).join('[REDACTED]');
  }
  if (localBaseUrl) {
    text = text.split(localBaseUrl).join('[LOOPBACK_METER]');
    try {
      const root = new URL(localBaseUrl).origin;
      text = text.split(root).join('[LOOPBACK_METER]');
    } catch { /* The base is generated locally; leave invalid test values untouched. */ }
  }
  return text
    .replace(/\bBearer\s+[^\s"']+/gi, 'Bearer [REDACTED]')
    .replace(/(^|\n)(authorization\s*:\s*)[^\r\n]+/gi, '$1$2[REDACTED]');
}

function runHermesProcess(spawn, executable, args, { cwd, env, timeoutMs, maxBufferBytes }) {
  return new Promise(resolveResult => {
    let child;
    let settled = false;
    let timedOut = false;
    let bufferExceeded = false;
    let bufferedBytes = 0;
    const stdout = [];
    const stderr = [];
    let timeout;
    let forceKill;
    const finish = result => {
      if (settled) return;
      settled = true;
      clearTimeout(timeout);
      clearTimeout(forceKill);
      resolveResult(result);
    };
    const collect = (target, chunk) => {
      const value = Buffer.from(chunk);
      bufferedBytes += value.length;
      if (bufferedBytes > maxBufferBytes) {
        bufferExceeded = true;
        child?.kill();
        return;
      }
      target.push(value);
    };
    try {
      child = spawn(executable, args, {
        cwd,
        env,
        windowsHide: true,
        stdio: ['ignore', 'pipe', 'pipe'],
      });
    } catch (error) {
      finish({ status: null, signal: null, stdout: '', stderr: '', error });
      return;
    }
    child.stdout?.on('data', chunk => collect(stdout, chunk));
    child.stderr?.on('data', chunk => collect(stderr, chunk));
    child.once('error', error => finish({
      status: null, signal: null,
      stdout: Buffer.concat(stdout).toString('utf8'),
      stderr: Buffer.concat(stderr).toString('utf8'),
      error,
    }));
    child.once('close', (status, signal) => {
      const error = timedOut
        ? Object.assign(new Error(`Hermes exceeded its ${timeoutMs} ms process limit`), { name: 'TimeoutError' })
        : (bufferExceeded ? Object.assign(new Error(`Hermes output exceeded its ${maxBufferBytes} byte process limit`), { name: 'MaxBufferError' }) : null);
      finish({
        status,
        signal,
        stdout: Buffer.concat(stdout).toString('utf8'),
        stderr: Buffer.concat(stderr).toString('utf8'),
        error,
      });
    });
    timeout = setTimeout(() => {
      timedOut = true;
      child.kill();
      forceKill = setTimeout(() => child.kill('SIGKILL'), 2000);
    }, timeoutMs);
    timeout.unref?.();
  });
}

/** Run one isolated, tool-free Nous completion and preserve raw process evidence. */
export async function hermesOnce(prompt, timeoutMs = 300000, deps = {}) {
  const clock = deps.clock || Date.now;
  const executable = deps.hermesExecutable || HERMES;
  const model = deps.hermesModel || HERMES_MODEL;
  const env = deps.env || process.env;
  const sdkEnv = { ...env };
  delete sdkEnv.NOUS_API_KEY;
  const redactedArgs = [
    '-z', '[PROMPT_REDACTED_FROM_COMMAND]',
    '-m', model,
    '--provider', HERMES_PROVIDER,
    '--reasoning', 'none',
    '--safe-mode',
    '--toolsets', '',
    '--cli', 'chat',
  ];
  // The public problem and conversation are sent only to the explicitly selected
  // free Nous model. Safe mode removes user-configured fallback providers, and
  // an explicit empty toolset prevents the external student actor from accessing
  // files, web, memory, or other services.
  const args = [
    '-z', prompt,
    '-m', model,
    '--provider', HERMES_PROVIDER,
    '--reasoning', 'none',
    '--safe-mode',
    '--toolsets', '',
    '--cli', 'chat',
  ];
  const startedAt = iso(clock);
  const startedMs = clock();
  let meter;
  let result;
  let meterSnapshot = null;
  let transport = env.NOUS_API_KEY !== undefined ? 'nous_metered_api_key' : 'hermes_cli';
  let providerUsage = null;
  let providerHttpStatus = null;
  let providerModel = null;
  try {
    const upstreamBaseUrl = deps.upstreamBaseUrl || (deps.resolveNousUpstreamBaseUrl || resolveNousUpstreamBaseUrl)({
      configPath: deps.hermesConfigPath,
      env: sdkEnv,
    });
    meter = await (deps.startNousRequestMeter || startNousRequestMeter)({
      upstreamBaseUrl,
      ...(deps.meterOptions || {}),
      apiKey: env.NOUS_API_KEY,
    });
    if (deps.expectedUpstreamHost && meter.snapshot().upstream_host !== deps.expectedUpstreamHost) {
      throw new Error('The resolved Nous inference host differs from the authorized host; no Hermes process was started');
    }
    const childEnv = {
      ...sdkEnv,
      NOUS_INFERENCE_BASE_URL: meter.baseUrl,
      HERMES_STREAM_RETRIES: '0',
    };
    if (env.NOUS_API_KEY !== undefined) {
      const signal = deps.signal
        ? AbortSignal.any([deps.signal, AbortSignal.timeout(timeoutMs)])
        : AbortSignal.timeout(timeoutMs);
      const fetchImpl = deps.fetchImpl || globalThis.fetch;
      const response = await fetchImpl(`${meter.baseUrl.replace(/\/$/, '')}/chat/completions`, {
        method: 'POST',
        headers: { authorization: 'Bearer local-meter-token', 'content-type': 'application/json', accept: 'application/json' },
        body: JSON.stringify({
          model: HERMES_STUDENT_MODEL,
          messages: [{ role: 'user', content: prompt }],
          stream: false,
          max_tokens: 4096,
          tags: ['user=maestro-qualification'],
        }),
        signal,
      });
      providerHttpStatus = Number(response.status) || null;
      const rawBody = await response.text();
      if (Buffer.byteLength(rawBody, 'utf8') > 2 * 1024 * 1024) {
        result = { status: null, signal: null, stdout: '', stderr: '', error: new Error('Nous response exceeded the 2 MiB limit') };
      } else if (!response.ok) {
        result = { status: null, signal: null, stdout: '', stderr: '', error: new Error(`Nous API request returned HTTP ${providerHttpStatus || 'unknown'}`) };
      } else {
        let payload;
        try { payload = JSON.parse(rawBody); }
        catch { payload = null; }
        const content = payload?.choices?.[0]?.message?.content;
        const choice = payload?.choices?.[0];
        providerModel = typeof payload?.model === 'string' ? payload.model : null;
        if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
          result = { status: null, signal: null, stdout: '', stderr: '', error: new Error('Nous response JSON was invalid') };
        } else if (providerModel !== HERMES_STUDENT_MODEL) {
          result = { status: null, signal: null, stdout: '', stderr: '', error: new Error('Nous response model did not match the approved student model') };
        } else if (choice?.finish_reason !== 'stop' || choice?.message?.tool_calls?.length || choice?.message?.refusal) {
          result = { status: null, signal: null, stdout: '', stderr: '', error: new Error('Nous response did not complete a plain student message') };
        } else if (typeof content !== 'string') {
          result = { status: null, signal: null, stdout: '', stderr: '', error: new Error(payload ? 'Nous response content was invalid' : 'Nous response JSON was invalid') };
        } else if (!content.trim()) {
          result = { status: null, signal: null, stdout: '', stderr: '', error: new Error('Nous response content was empty') };
        } else {
          const usage = payload?.usage;
          const metric = value => {
            const number = typeof value === 'number' ? value : (typeof value === 'string' && value.trim() ? Number(value) : NaN);
            return Number.isFinite(number) && number >= 0 ? number : null;
          };
          providerUsage = {
            prompt_tokens: metric(usage?.prompt_tokens),
            completion_tokens: metric(usage?.completion_tokens),
            total_tokens: metric(usage?.total_tokens),
            cost_usd: metric(usage?.cost ?? usage?.cost_usd ?? usage?.total_cost),
          };
          result = providerUsage.cost_usd !== 0
            ? { status: null, signal: null, stdout: '', stderr: '', error: new Error('Nous response cost was not explicitly zero') }
            : { status: 0, signal: null, stdout: content, stderr: '', error: null };
        }
      }
    } else {
      result = await (deps.runHermesProcess || runHermesProcess)(
        deps.spawn || nodeSpawn,
        executable,
        args,
        {
          cwd: deps.cwd || REPO_ROOT,
          env: childEnv,
          timeoutMs,
          maxBufferBytes: 16 * 1024 * 1024,
        },
      );
    }
  } catch (error) {
    result = {
      status: null,
      signal: null,
      stdout: '',
      stderr: '',
      error,
    };
  } finally {
    if (meter) {
      await meter.close();
      meterSnapshot = meter.snapshot();
    }
  }

  const secrets = [env.NOUS_API_KEY];
  const rawStdout = redactHermesProcessText(result.stdout, meter?.baseUrl, secrets);
  const rawStderr = redactHermesProcessText(result.stderr, meter?.baseUrl, secrets);
  const text = transport === 'nous_metered_api_key' ? rawStdout : stripAnsi(rawStdout).trim();
  const status = result.status ?? null;
  const providerErrorText = hermesProviderErrorTextReason(text);
  const ok = status === 0 && text.length > 0 && !result.error && !providerErrorText;
  return {
    ok,
    transport,
    command: transport === 'hermes_cli' ? { executable, args: redactedArgs } : null,
    started_at: startedAt,
    finished_at: iso(clock),
    duration_ms: Math.max(0, clock() - startedMs),
    exit_status: status,
    signal: result.signal ?? null,
    raw_stdout: rawStdout,
    raw_stderr: rawStderr,
    text,
    error: result.error
      ? redactHermesProcessText(`${result.error.name || 'Error'}: ${result.error.message || String(result.error)}`, meter?.baseUrl, secrets)
      : (providerErrorText || (status !== 0 ? `hermes exit ${status}` : (!text ? 'empty Hermes output' : null))),
    request_meter: meterSnapshot,
    ...(transport === 'nous_metered_api_key' ? { provider_http_status: providerHttpStatus, provider_model: providerModel, provider_usage: providerUsage } : {}),
  };
}

/**
 * Make an HTTP call while preserving the exact raw body. Header values are
 * deliberately absent from the returned evidence so credentials cannot leak.
 */
export async function observedFetch({ fetchImpl = globalThis.fetch, clock = Date.now }, url, options = {}) {
  const startedAt = iso(clock);
  const startedMs = clock();
  const method = options.method || 'GET';
  try {
    const response = await fetchImpl(url, options);
    const rawBody = await response.text();
    let json = null;
    let parseError = null;
    try {
      json = rawBody ? JSON.parse(rawBody) : null;
    } catch (error) {
      parseError = `${error?.name || 'Error'}: ${error?.message || String(error)}`;
    }
    return {
      started_at: startedAt,
      finished_at: iso(clock),
      duration_ms: Math.max(0, clock() - startedMs),
      request: { method, url, body: options.body ? JSON.parse(options.body) : null },
      http_status: response.status,
      raw_body: rawBody,
      json,
      parse_error: parseError,
      network_error: null,
    };
  } catch (error) {
    return {
      started_at: startedAt,
      finished_at: iso(clock),
      duration_ms: Math.max(0, clock() - startedMs),
      request: { method, url, body: options.body ? JSON.parse(options.body) : null },
      http_status: null,
      raw_body: '',
      json: null,
      parse_error: null,
      network_error: `${error?.name || 'Error'}: ${error?.message || String(error)}`,
    };
  }
}

export function normalizeDigest(value) {
  const raw = String(value || '').toLowerCase().trim();
  return raw.startsWith('sha256:') ? raw.slice(7) : raw;
}
