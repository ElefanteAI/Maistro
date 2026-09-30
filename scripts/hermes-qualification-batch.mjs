/**
 * Serial, fail-stop orchestrator for one predeclared 96-case Hermes qualification.
 *
 * This file coordinates the existing per-lesson admission and the existing
 * development-factory attempt boundary. It does not qualify lessons or change
 * candidate readiness. Each runLesson artifact remains the source transcript.
 */
import {
  existsSync,
  mkdirSync,
  readFileSync,
  renameSync,
  writeFileSync,
} from 'node:fs';
import { createHash } from 'node:crypto';
import { execFileSync, spawn as nodeSpawn } from 'node:child_process';
import { dirname, isAbsolute, relative, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { runDevelopmentFactoryAttempt } from '../lib/development-factory-runner.js';
import { existsSync as existsFactoryFile } from 'node:fs';

const FACTORY_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const CASE_COUNT = 96;
const EXPECTED_CANDIDATE = 'b4a6dd655ea220bccfc8478f17206ded6bf763f085ce7387061acbf2db7b9d29';
const EXPECTED_HEAD = '2381a6c448e700634342f40deb5c5ea3d94b2c0b';
const EXPECTED_SENDS = [
  'public problem text',
  'public diagram accessibility description',
  'public response options',
  'full visible student and tutor message history',
  'synthetic persona instructions and applicable misconception cue',
];
const EXPECTED_EXCLUDES = [
  'learner identity',
  'answer key',
  'private solution or concept graph',
  'tutor-only analytics',
];

function fail(message) {
  throw new Error(`hermes_qualification_batch:${message}`);
}

function isInside(root, candidate) {
  const rel = relative(root, candidate);
  return rel === '' || (rel !== '..' && !rel.startsWith(`..${sep}`) && !isAbsolute(rel));
}

function atomicJson(path, value) {
  mkdirSync(dirname(path), { recursive: true });
  const temporary = `${path}.checkpoint`;
  writeFileSync(temporary, `${JSON.stringify(value, null, 2)}\n`);
  renameSync(temporary, path);
}

function immutableBytes(root, category, bytes, suffix = '.json') {
  const digest = sha256(bytes);
  const path = resolve(root, category, `${digest}${suffix}`);
  if (!isInside(root, path)) fail('evidence_path_escape');
  mkdirSync(dirname(path), { recursive: true });
  if (existsSync(path)) {
    if (sha256(readFileSync(path)) !== digest) fail('immutable_evidence_collision');
  } else {
    const temporary = `${path}.${process.pid}.tmp`;
    writeFileSync(temporary, bytes, { flag: 'wx' });
    try { renameSync(temporary, path); }
    catch (error) {
      if (!existsSync(path) || sha256(readFileSync(path)) !== digest) throw error;
    }
  }
  return { path, sha256: digest };
}

function immutableJson(root, category, value) {
  return immutableBytes(root, category, Buffer.from(`${JSON.stringify(value, null, 2)}\n`));
}

function sha256(value) {
  return createHash('sha256').update(value).digest('hex');
}

function sameList(actual, expected) {
  return Array.isArray(actual) && actual.length === expected.length
    && actual.every((item, index) => item === expected[index]);
}

/** Preserve the factory runner's expected top-level checkpoint record shape. */
export function createFactoryCheckpoint(checkpoint) {
  const paths = Array.isArray(checkpoint?.paths) ? [...checkpoint.paths] : [];
  return {
    record: {
      active_external_call: checkpoint?.active_external_call || null,
      paths,
      stage: checkpoint?.stage ?? null,
      activeCase: checkpoint?.activeCase ?? null,
    },
    path: paths.at(-1) || null,
  };
}

/** Keep the batch lock until a callback that outlived its factory deadline settles. */
export async function settleFactoryExecutionBeforeLockRelease({
  operation, executionStarted, executionSettled, release,
}) {
  try {
    return await operation;
  } finally {
    try {
      const settled = executionStarted() ? executionSettled() : null;
      if (settled) await settled;
    } finally {
      release?.();
    }
  }
}

/** Validate the exact existing 96-case authorization shape without claiming a case. */
export function validateQualificationAuthorization(manifest, config, pin) {
  if (!config?.HERMES_MODEL || !Number.isInteger(config.MAX_HERMES_TURNS)
    || !Array.isArray(config?.NOUS_INFERENCE_HOSTS) || !config?.CARTS || !config?.normalizePersona) {
    fail('candidate_config_required');
  }
  const requestCap = CASE_COUNT * config.MAX_HERMES_TURNS;
  if (!manifest || manifest.schema !== 'maestro-hermes-run-authorization-v1'
    || manifest.status !== 'ACTIVE') fail('authorization_not_active');
  const limits = manifest.requested_limits;
  if (!limits || limits.provider !== 'nous' || limits.model !== config.HERMES_MODEL
    || limits.cases !== CASE_COUNT || limits.max_attempts_per_case !== 1
    || limits.concurrency !== 1 || limits.max_turns_per_case !== config.MAX_HERMES_TURNS
    || limits.max_hermes_invocations !== requestCap
    || limits.max_upstream_requests !== requestCap
    || !config.NOUS_INFERENCE_HOSTS.includes(limits.upstream_host)
    || limits.max_cost_usd !== 0 || limits.toolsets?.length !== 0
    || limits.safe_mode !== true || limits.configured_fallbacks !== false
    || limits.failure_action !== 'retain; no retry') {
    fail('authorization_limits_mismatch');
  }
  if (!sameList(manifest.data_scope?.sends, EXPECTED_SENDS)
    || !sameList(manifest.data_scope?.excludes, EXPECTED_EXCLUDES)) fail('authorization_scope_mismatch');
  if (!Array.isArray(manifest.cases) || manifest.cases.length !== CASE_COUNT) fail('case_count_mismatch');
  const seen = new Set();
  for (const item of manifest.cases) {
    const persona = config.normalizePersona(item?.persona, item?.question);
    if (!item || !config.CARTS[item.question] || !persona || item.max_attempts !== 1
      || typeof item.cartridge_sha256 !== 'string' || !/^[a-f0-9]{64}$/i.test(item.cartridge_sha256)) {
      fail('case_invalid');
    }
    const key = `${item.question}/${persona.canonical}`;
    if (seen.has(key)) fail('duplicate_case');
    seen.add(key);
  }
  const questions = pin?.scope?.questions;
  const personas = pin?.scope?.personas;
  if (!Array.isArray(questions) || questions.length !== 24 || new Set(questions).size !== 24
    || !Array.isArray(personas) || personas.length !== 4 || new Set(personas).size !== 4
    || pin.scope.required_lessons !== CASE_COUNT) fail('candidate_matrix_missing_or_invalid');
  const expected = new Set(questions.flatMap(question => personas.map(persona => {
    const canonical = config.normalizePersona(persona, question)?.canonical;
    if (!config.CARTS[question] || !canonical) fail('candidate_matrix_invalid');
    return `${question}/${canonical}`;
  })));
  if (expected.size !== CASE_COUNT || expected.size !== seen.size
    || [...expected].some(key => !seen.has(key))) fail('candidate_matrix_mismatch');
  return manifest.cases.map(item => ({
    questionId: item.question,
    persona: config.normalizePersona(item.persona, item.question).canonical,
  }));
}

function meterRequests(record) {
  return (record?.turns || []).reduce((total, turn) => {
    const count = Number(turn?.learner_generation?.request_meter?.upstream_requests_started);
    return total + (Number.isInteger(count) && count >= 0 ? count : 0);
  }, 0);
}

function hermesInvocations(record) {
  return (record?.turns || []).filter(turn => turn?.learner_generation != null).length;
}

function blockedHermesRetries(record) {
  return (record?.turns || []).reduce((total, turn) => {
    const count = Number(turn?.learner_generation?.request_meter?.blocked_local_retries);
    return total + (Number.isInteger(count) && count >= 0 ? count : 0);
  }, 0);
}

function tutorRequests(record) {
  return (record?.turns || []).reduce((total, turn) => total + (turn?.chat_attempts?.length || 0), 0);
}

function exportPathFor(transcriptPath) {
  return transcriptPath.replace(/\.json$/i, '.tutor.json');
}

async function captureTutorExport(record, transcriptPath, baseUrl, deps = {}) {
  const token = deps.tutorToken ?? process.env.MAESTRO_TUTOR_TOKEN;
  if (!token) {
    const path = exportPathFor(transcriptPath);
    const evidence = {
      at: new Date((deps.clock || Date.now)()).toISOString(),
      status: null,
      body: null,
      raw_body: null,
      error: 'tutor_token_unavailable',
    };
    (deps.persist || atomicJson)(path, evidence);
    return { path, sha256: sha256(readFileSync(path)), status: null, valid: false, requested: false, evidence };
  }
  const url = new URL('/api/session/export', baseUrl);
  url.search = new URLSearchParams({
    session_id: record.session_id,
    cartridge_id: record.cartridge_id,
    locale: 'en',
  }).toString();
  const fetchImpl = deps.fetchImpl || globalThis.fetch;
  let evidence;
  try {
    const response = await fetchImpl(url, {
      headers: { 'X-Maestro-Tutor-Token': token },
      signal: deps.signal
        ? AbortSignal.any([deps.signal, AbortSignal.timeout(15000)])
        : AbortSignal.timeout(15000),
    });
    const rawBody = await response.text();
    let body;
    try { body = JSON.parse(rawBody); } catch { body = rawBody; }
    evidence = {
      at: new Date((deps.clock || Date.now)()).toISOString(),
      status: response.status,
      body,
      raw_body: rawBody,
    };
  } catch (error) {
    evidence = {
      at: new Date((deps.clock || Date.now)()).toISOString(),
      status: null,
      body: null,
      raw_body: null,
      error: `${error?.name || 'Error'}: ${error?.message || String(error)}`,
    };
  }
  const path = exportPathFor(transcriptPath);
  (deps.persist || atomicJson)(path, evidence);
  const body = evidence.body;
  const valid = evidence.status === 200
    && body?.schema === 'maestro-session-insight-v1'
    && body?.session_id === record.session_id
    && body?.cartridge_id === record.question_id
    && body?.session_complete === record.completed
    && body?.analytics?.mastery?.completed === record.completed
    && body?.mastery_summary?.completed === record.completed;
  return { path, sha256: sha256(readFileSync(path)), status: evidence.status, valid, requested: true, evidence };
}

function isOperationalFailure(record) {
  return !record
    || Boolean(record.errors?.length)
    || ['aborted_preflight', 'aborted_start', 'incomplete_with_errors'].includes(record?.status)
    || blockedHermesRetries(record) > 0
    || (record?.turns || []).some(turn => ['simulator_failure', 'runtime_failure'].includes(turn.status));
}

function fetchWithCancellation(fetchImpl, signal) {
  if (!signal) return fetchImpl;
  return (input, init = {}) => {
    if (signal.aborted) return Promise.reject(signal.reason || new Error('factory attempt cancelled'));
    const requestSignal = init.signal ? AbortSignal.any([init.signal, signal]) : signal;
    return fetchImpl(input, { ...init, signal: requestSignal });
  };
}

function hermesWithCancellation(signal, hermesOnceImpl, hermesDeps = {}) {
  if (!signal) return hermesOnceImpl;
  return (prompt, timeoutMs, callDeps = {}) => hermesOnceImpl(prompt, timeoutMs, {
    ...hermesDeps,
    ...callDeps,
    spawn: (...args) => {
      if (signal.aborted) throw signal.reason || new Error('factory attempt cancelled');
      const child = (hermesDeps.spawn || callDeps.spawn || nodeSpawn)(...args);
      const stop = () => child.kill();
      signal.addEventListener('abort', stop, { once: true });
      child.once('close', () => signal.removeEventListener('abort', stop));
      child.once('error', () => signal.removeEventListener('abort', stop));
      return child;
    },
  });
}

function safeTaskName(taskId) {
  if (typeof taskId !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9._-]{0,99}$/.test(taskId)) fail('task_id_invalid');
  return taskId;
}

function withWorkingDirectory(directory, execute) {
  const previous = process.cwd();
  process.chdir(directory);
  try { return execute(); }
  finally { process.chdir(previous); }
}

/**
 * Execute after the outer factory attempt is claimed. Dependencies are
 * injectable for focused checks; production defaults are the existing runner.
 */
export async function executeAuthorizedQualificationBatch({
  taskId,
  manifest,
  authorizationPath,
  batchPath,
  pin,
  expectedRuntimeSha256,
  config,
  baseUrl,
  evidenceRoot,
  runId,
}, deps = {}) {
  const id = safeTaskName(taskId);
  const cases = validateQualificationAuthorization(manifest, config, pin);
  const executeLesson = deps.runLesson || config.runLesson;
  const signal = deps.signal;
  const requestCap = CASE_COUNT * config.MAX_HERMES_TURNS;
  const clock = deps.clock || Date.now;
  const checkpointCallback = deps.onCheckpoint || (() => {});
  const batch = {
    schema: 'maestro-hermes-qualification-batch-v1',
    task_id: id,
    authorization_path: authorizationPath,
    authorization_sha256: deps.authorizationSha256 || null,
    status: 'running',
    case_count: CASE_COUNT,
    max_turns_per_case: config.MAX_HERMES_TURNS,
    maximum_hermes_invocations: requestCap,
    maximum_hermes_upstream_requests: requestCap,
    maximum_tutor_chat_requests: requestCap,
    maximum_tutor_export_requests: CASE_COUNT,
    observed_hermes_upstream_requests: 0,
    observed_hermes_invocations: 0,
    observed_tutor_chat_requests: 0,
    observed_tutor_export_requests: 0,
    cases: [],
    started_at: new Date(clock()).toISOString(),
    finished_at: null,
  };
  const checkpointPaths = new Set();
  const save = (stage, activeCase = null) => {
    batch.stage = stage;
    batch.active_case = activeCase;
    batch.updated_at = new Date(clock()).toISOString();
    const snapshot = immutableJson(evidenceRoot, `${id}/${runId}/checkpoints`, batch);
    checkpointPaths.add(snapshot.path);
    const activeExternalCall = batch.cases.at(-1)?.active_external_call || null;
    checkpointCallback({
      active_external_call: activeExternalCall,
      paths: [...checkpointPaths],
      stage,
      activeCase,
    }, snapshot.path);
    return snapshot;
  };

  await save('validated');
  for (let index = 0; index < cases.length; index += 1) {
    if (signal?.aborted) throw signal.reason || new Error('factory attempt cancelled');
    const current = cases[index];
    const key = `${current.questionId}/${current.persona}`;
    const entry = {
      index: index + 1,
      question: current.questionId,
      persona: current.persona,
      status: 'pending',
      completed: null,
      session_complete: null,
      all_lit: null,
      qualification: false,
      transcript_path: null,
      transcript_sha256: null,
      hermes_upstream_requests: 0,
      hermes_invocations: 0,
      tutor_chat_requests: 0,
      tutor_export_requests: 0,
    };
    batch.cases.push(entry);
    const sourceOutputDir = resolve(deps.rawEvidenceRoot || dirname(authorizationPath), `${id}-${runId}-raw`);
    mkdirSync(sourceOutputDir, { recursive: true });
    const sourceTranscriptPath = resolve(sourceOutputDir, `${String(index + 1).padStart(3, '0')}-${sha256(key).slice(0, 12)}.json`);
    entry.transcript_path = null;
    entry.intended_transcript_path = sourceTranscriptPath;
    entry.intended_tutor_export_path = exportPathFor(sourceTranscriptPath);
    await save('before_case', key);
    const result = await executeLesson({
      questionId: current.questionId,
      persona: current.persona,
      maxTurns: config.MAX_HERMES_TURNS,
      authorizationPath,
      outputPath: sourceTranscriptPath,
      outputDir: sourceOutputDir,
      baseUrl,
    }, {
      pin,
      expectedRuntimeSha256,
      onCheckpoint: (record, outputPath) => {
        entry.status = record?.status || 'running';
        const rawOutput = outputPath || record?.output_file || sourceTranscriptPath;
        if (existsSync(rawOutput)) {
          const snapshot = immutableBytes(evidenceRoot, `${id}/${runId}/transcripts`, readFileSync(rawOutput));
          entry.transcript_path = snapshot.path;
          entry.transcript_sha256 = snapshot.sha256;
          checkpointPaths.add(snapshot.path);
        }
        entry.checkpoint_stage = record?.checkpoint?.stage || null;
        entry.active_external_call = record?.active_external_call || null;
        entry.hermes_upstream_requests = meterRequests(record);
        entry.hermes_invocations = hermesInvocations(record);
        entry.tutor_chat_requests = tutorRequests(record);
        batch.observed_hermes_upstream_requests = batch.cases.reduce((sum, item) => sum + item.hermes_upstream_requests, 0);
        batch.observed_hermes_invocations = batch.cases.reduce((sum, item) => sum + item.hermes_invocations, 0);
        batch.observed_tutor_chat_requests = batch.cases.reduce((sum, item) => sum + item.tutor_chat_requests, 0);
        save('lesson_checkpoint', key);
        if (signal?.aborted) throw signal.reason || new Error('factory attempt cancelled');
      },
      fetchImpl: fetchWithCancellation(deps.fetchImpl || globalThis.fetch, signal),
      hermesOnce: hermesWithCancellation(signal, config.hermesOnce, deps.hermesDeps),
    });
    const record = result?.record;
    entry.status = record?.status || 'missing_result';
    entry.completed = record?.completed === true;
    entry.session_complete = record?.state?.session_complete ?? record?.session_complete ?? null;
    entry.all_lit = record?.state?.all_lit ?? record?.all_lit ?? null;
    const transcriptSource = result?.outputPath || sourceTranscriptPath;
    if (existsSync(transcriptSource)) {
      const snapshot = immutableBytes(evidenceRoot, `${id}/${runId}/transcripts`, readFileSync(transcriptSource));
      entry.transcript_path = snapshot.path;
      entry.transcript_sha256 = snapshot.sha256;
      checkpointPaths.add(snapshot.path);
    }
    entry.hermes_upstream_requests = meterRequests(record);
    entry.hermes_invocations = hermesInvocations(record);
    entry.tutor_chat_requests = tutorRequests(record);
    entry.turn_count = Number(record?.turn_count) || 0;
    entry.errors = record?.errors || [];
    entry.operational_failure = isOperationalFailure(record);
    if (record) {
      entry.active_external_call = {
        name: 'tutor_session_export',
        status: 'pending',
        started_at: new Date(clock()).toISOString(),
      };
      save('before_tutor_export', key);
      if (signal?.aborted) throw signal.reason || new Error('factory attempt cancelled');
      const tutorExport = await captureTutorExport(record, transcriptSource, baseUrl, {
        fetchImpl: deps.fetchImpl,
        tutorToken: deps.tutorToken,
        persist: deps.persist || atomicJson,
        clock,
        signal,
      });
      if (existsSync(tutorExport.path)) {
        const snapshot = immutableBytes(evidenceRoot, `${id}/${runId}/tutor-exports`, readFileSync(tutorExport.path), '.tutor.json');
        entry.tutor_export_path = snapshot.path;
        entry.tutor_export_sha256 = snapshot.sha256;
        checkpointPaths.add(snapshot.path);
      }
      entry.tutor_export_status = tutorExport.status;
      entry.tutor_export_valid = tutorExport.valid;
      entry.tutor_export_requests = Number(tutorExport.requested);
      entry.active_external_call = {
        name: 'tutor_session_export',
        status: 'finished',
        finished_at: new Date(clock()).toISOString(),
      };
      batch.observed_tutor_export_requests = batch.cases.reduce((sum, item) => sum + item.tutor_export_requests, 0);
      if (!tutorExport.valid) entry.operational_failure = true;
    } else entry.operational_failure = true;
    batch.observed_hermes_upstream_requests = batch.cases.reduce((sum, item) => sum + item.hermes_upstream_requests, 0);
    batch.observed_hermes_invocations = batch.cases.reduce((sum, item) => sum + item.hermes_invocations, 0);
    batch.observed_tutor_chat_requests = batch.cases.reduce((sum, item) => sum + item.tutor_chat_requests, 0);
    if (batch.observed_hermes_invocations > requestCap
      || batch.observed_hermes_upstream_requests > requestCap
      || batch.observed_tutor_chat_requests > requestCap
      || batch.observed_tutor_export_requests > CASE_COUNT) fail('observed_request_cap_exceeded');
    save('case_finished', key);
    if (entry.operational_failure) {
      batch.status = 'stopped_on_case_failure';
      batch.failure = { case: key, status: entry.status };
      batch.finished_at = new Date(clock()).toISOString();
      save('failed', key);
      return {
        batch,
        evidencePaths: [...checkpointPaths],
        usage: deps.factoryProvider === 'no-model' && batch.observed_hermes_upstream_requests === 0
          ? { status: 'observed', provider_calls: 0, total_tokens: 0, cost_usd: 0 }
          : { status: 'unknown' },
      };
    }
  }

  batch.status = 'all_cases_recorded';
  batch.qualification = false;
  batch.finished_at = new Date(clock()).toISOString();
  save('finished');
  return {
    batch,
    evidencePaths: [...checkpointPaths],
    usage: deps.factoryProvider === 'no-model' && batch.observed_hermes_upstream_requests === 0
          ? { status: 'observed', provider_calls: 0, total_tokens: 0, cost_usd: 0 }
          : { status: 'unknown' },
  };
}

export async function loadCandidate(candidateRoot) {
  if (typeof candidateRoot !== 'string' || !candidateRoot.trim()) fail('candidate_root_required');
  const root = resolve(candidateRoot);
  if (!existsFactoryFile(resolve(root, 'package.json'))) fail('candidate_root_invalid');
  const load = path => import(pathToFileURL(resolve(root, path)).href);
  const [runtime, lesson, hermesConfig, meter] = await Promise.all([
    load('lib/runtime-contract-hash.js'),
    load('scripts/hermes-lesson.mjs'),
    load('scripts/hermes-config.mjs'),
    load('scripts/nous-request-meter.mjs'),
  ]);
  return {
    root,
    runtimeContractSha256: runtime.runtimeContractSha256,
    hermesLessonHarnessSha256: lesson.hermesLessonHarnessSha256,
    runLesson: lesson.runLesson,
    ...hermesConfig,
    NOUS_INFERENCE_HOSTS: meter.NOUS_INFERENCE_HOSTS,
  };
}

export async function runHermesQualificationBatch({ taskId, candidateRoot, authorizationPath } = {}, deps = {}) {
  const id = safeTaskName(taskId);
  const config = deps.config || await loadCandidate(candidateRoot || process.env.MAESTRO_CANDIDATE_ROOT);
  const candidateRootPath = config.root || resolve(candidateRoot || process.env.MAESTRO_CANDIDATE_ROOT);
  const authRelative = authorizationPath || process.env.MAESTRO_HERMES_RUN_AUTHORIZATION;
  if (!authRelative) fail('authorization_path_required');
  const authPath = resolve(candidateRootPath, authRelative);
  const bankRoot = resolve(candidateRootPath, 'data/benchmarks/bank-recordings');
  if (!isInside(candidateRootPath, authPath) || !isInside(bankRoot, authPath) || authPath === bankRoot) {
    fail('authorization_path_outside_bank_recordings');
  }
  const authRaw = readFileSync(authPath);
  const manifest = JSON.parse(authRaw.toString('utf8'));
  const pin = deps.pin || config.loadCandidatePin();
  const cases = validateQualificationAuthorization(manifest, config, pin);
  const candidateHead = execFileSync('git', ['-c', `safe.directory=${candidateRootPath}`, 'rev-parse', 'HEAD'], { cwd: candidateRootPath, encoding: 'utf8' }).trim();
  if (candidateHead !== EXPECTED_HEAD) fail('candidate_head_mismatch');
  const expectedRuntimeSha256 = deps.expectedRuntimeSha256
    || withWorkingDirectory(candidateRootPath, () => config.runtimeContractSha256());
  if (expectedRuntimeSha256 !== EXPECTED_CANDIDATE) fail('candidate_runtime_mismatch');
  const nowMs = (deps.clock || Date.now)();
  const expiresAt = Date.parse(manifest.expires_at);
  if (typeof manifest.approved_by !== 'string' || !manifest.approved_by.trim()
    || typeof manifest.decision !== 'string' || !manifest.decision.trim()
    || !Number.isFinite(expiresAt) || nowMs >= expiresAt) fail('authorization_metadata_invalid_or_expired');
  if (manifest.runtime_sha256 !== expectedRuntimeSha256
    || manifest.harness_sha256 !== config.hermesLessonHarnessSha256()
    || manifest.candidate_source_sha256 !== pin.source_sha256) fail('authorization_identity_mismatch');
  for (const current of cases) {
    const cartridgeRaw = readFileSync(resolve(candidateRootPath, config.CARTS[current.questionId]));
    const authorized = manifest.cases.find(item => item.question === current.questionId
      && config.normalizePersona(item.persona, item.question)?.canonical === current.persona);
    if (sha256(cartridgeRaw) !== authorized?.cartridge_sha256) fail(`cartridge_hash_mismatch:${current.questionId}`);
  }
  const claimPath = `${authPath}.claims.json`;
  if (existsSync(claimPath)) {
    const claims = JSON.parse(readFileSync(claimPath, 'utf8'));
    if (claims.schema !== 'maestro-hermes-run-claims-v1'
      || claims.manifest_sha256 !== sha256(authRaw)
      || !Array.isArray(claims.claims)
      || claims.claims.length > 0) fail('authorization_claims_already_started_or_invalid');
  }
  if (!(deps.tutorToken ?? process.env.MAESTRO_TUTOR_TOKEN)) fail('tutor_token_unavailable');
  const factoryRoot = resolve(deps.factoryRoot || FACTORY_ROOT);
  const batchEvidenceRoot = resolve(deps.batchEvidenceRoot || factoryRoot, ...(deps.batchEvidenceRoot ? [] : ['data/development-factory/evidence']));
  const releaseRunLock = (deps.acquireLock || config.acquireHermesRunLock)();
  let lockReleased = false;
  const releaseRunLockOnce = () => {
    if (lockReleased) return;
    lockReleased = true;
    releaseRunLock?.();
  };
  let executionStarted = false;
  let executionSettled;
  process.chdir(factoryRoot);
  try {
    const attemptPromise = (deps.runFactoryAttempt || runDevelopmentFactoryAttempt)({
      directory: resolve(deps.factoryDirectory || factoryRoot, ...(deps.factoryDirectory ? [] : ['data/development-factory'])),
      evidenceRoot: factoryRoot,
      workspaceRoot: resolve(deps.factoryWorkspaceRoot || factoryRoot),
      taskId: id,
      actor: deps.factoryActor || 'hermes-qualification-batch',
      provider: deps.factoryProvider || `Hermes ${config.HERMES_MODEL} + MAESTRO ${pin.model}`,
      dataScope: deps.factoryDataScope || 'synthetic-only',
      runtimeSha256: expectedRuntimeSha256,
      identity: {
        locale: 'en',
        expected_runtime_sha256: expectedRuntimeSha256,
        hermes_model: config.HERMES_MODEL,
        model: pin.model,
        model_digest: pin.model_digest,
        reasoning_effort: pin.reasoning_effort,
        tutor_profile: pin.tutor_profile,
      },
      evidenceFromResult: result => result?.evidencePaths || [],
      evidenceFromCheckpoint: checkpoint => checkpoint?.record?.paths || [],
      usageFromResult: result => result?.usage,
      identityFromResult: () => ({ locale: 'en', expected_runtime_sha256: expectedRuntimeSha256, hermes_model: config.HERMES_MODEL, model: pin.model, model_digest: pin.model_digest, reasoning_effort: pin.reasoning_effort, tutor_profile: pin.tutor_profile }),
      execute: async ({ attemptId, onCheckpoint, signal }) => {
        executionStarted = true;
        const attemptRunId = attemptId;
        let settle;
        executionSettled = new Promise(resolveSettled => { settle = resolveSettled; });
        process.chdir(candidateRootPath);
        try {
          return await executeAuthorizedQualificationBatch({
            taskId: id,
            manifest,
            authorizationPath: authRelative,
            batchPath: null,
            evidenceRoot: batchEvidenceRoot,
            runId: attemptRunId,
            pin,
            expectedRuntimeSha256,
            config,
            baseUrl: config.BASE,
          }, {
            runLesson: deps.runLesson,
            fetchImpl: deps.fetchImpl,
            tutorToken: deps.tutorToken,
            persist: deps.persist,
            clock: deps.clock,
            factoryProvider: deps.factoryProvider,
            signal,
            config,
            baseUrl: config.BASE,
            authorizationSha256: config.sha256(authRaw),
            onCheckpoint: checkpoint => {
              const factoryCheckpoint = createFactoryCheckpoint(checkpoint);
              onCheckpoint(factoryCheckpoint.record, factoryCheckpoint.path);
            },
          });
        } finally {
          process.chdir(FACTORY_ROOT);
          settle();
        }
      },
    });
    return await settleFactoryExecutionBeforeLockRelease({
      operation: attemptPromise,
      executionStarted: () => executionStarted,
      executionSettled: () => executionSettled,
      release: releaseRunLockOnce,
    });
  } finally {
    if (executionStarted && executionSettled) await executionSettled;
    process.chdir(FACTORY_ROOT);
    releaseRunLockOnce();
  }
}

export async function main(argv = process.argv.slice(2)) {
  const [taskId, rootOrAuthorization, authorizationArgument] = argv;
  const candidateRoot = authorizationArgument ? rootOrAuthorization : process.env.MAESTRO_CANDIDATE_ROOT;
  const authorizationPath = authorizationArgument || rootOrAuthorization;
  if (!taskId || !candidateRoot || !authorizationPath || argv.length < 2 || argv.length > 3) {
    console.error('usage: node scripts/hermes-qualification-batch.mjs <factory-task-id> [<candidate-root>] <authorization-path>');
    return 2;
  }
  try {
    const result = await runHermesQualificationBatch({ taskId, candidateRoot, authorizationPath });
    console.log(JSON.stringify({
      task_id: taskId,
      attempt_id: result.attemptId,
      batch_status: result.result.batch.status,
      cases_recorded: result.result.batch.cases.length,
      hermes_upstream_requests: result.result.batch.observed_hermes_upstream_requests,
      tutor_chat_requests: result.result.batch.observed_tutor_chat_requests,
      evidence_paths: result.result.evidencePaths.map(path => relative(resolve(FACTORY_ROOT), path).split(sep).join('/')),
    }, null, 2));
    return result.result.batch.status === 'all_cases_recorded' ? 0 : 1;
  } catch (error) {
    console.error(error?.stack || error?.message || String(error));
    return 1;
  }
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  process.exitCode = await main();
}


