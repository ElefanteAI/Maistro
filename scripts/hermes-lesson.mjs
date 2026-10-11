/**
 * Interruption-safe Hermes persona lesson runner.
 *
 * Usage: node scripts/hermes-lesson.mjs <questionId> <persona> [maxTurns]
 * Persona accepts canonical normal/lazy names and legacy steady/low_engagement
 * aliases. Observable runtime/model identity must match before model calls.
 * Request-scoped settings unavailable from health remain explicitly unknown.
 */
import {
  mkdirSync,
  readFileSync,
  renameSync,
  writeFileSync,
} from 'node:fs';
import { dirname, isAbsolute, relative, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { runtimeContractSha256 } from '../lib/runtime-contract-hash.js';
import { runDevelopmentFactoryAttempt } from '../lib/development-factory-runner.js';
import {
  acquireHermesRunLock,
  BASE,
  CARTS,
  HERMES_MODEL,
  OLLAMA_BASE,
  REPO_ROOT,
  HERMES_PROVIDER,
  MAX_HERMES_TURNS,
  hermesProviderErrorTextReason,
  hermesOnce,
  claimHermesRunAuthorization,
  loadCandidatePin,
  normalizeDigest,
  normalizePersona,
  observedFetch,
  resolveRepoPath,
  sha256,
} from './hermes-config.mjs';

const THIS_FILE = fileURLToPath(import.meta.url);
const CONFIG_FILE = resolve(dirname(THIS_FILE), 'hermes-config.mjs');

/** Optional inter-turn pacing (milliseconds) for rate-limited free-tier
 * upstreams. Defaults to off; a failed learner generation still ends the
 * lesson per the no-retry authorization policy. */
const HERMES_TURN_DELAY_MS = Math.max(0, Number(process.env.MAESTRO_HERMES_TURN_DELAY_MS || 0) || 0);

function nowIso(clock) {
  return new Date(clock()).toISOString();
}

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

// The simulator must submit only a student utterance. Some remote models leak
// their own planning/rule recap into stdout; sending that text to MAESTRO
// exposes the answer and invalidates the teaching experiment. Reject the
// synthetic turn instead of trimming it into a fabricated student response.
export function studentTurnContaminationReason(text) {
  const value = String(text || '');
  if (hermesProviderErrorTextReason(value)) return 'provider_error_text';
  if (/\bRULE_RECAP\s*:|\bthe user asks me to be the student\b|\bI need to respond as a\b|\bthe tutor's latest message is\b|\blet me write (?:the|my) response\b/i.test(value)) {
    return 'simulator_planning_exposed';
  }
  return null;
}

function relativeRepoPath(path) {
  return relative(REPO_ROOT, path).split('\\').join('/');
}

function defaultPersist(record, outputPath) {
  mkdirSync(dirname(outputPath), { recursive: true });
  const tempPath = `${outputPath}.checkpoint`;
  writeFileSync(tempPath, `${JSON.stringify(record, null, 2)}\n`);
  renameSync(tempPath, outputPath);
}

function refreshSummary(record) {
  record.updated_at = record.checkpoint?.at || record.updated_at;
  record.turn_count = record.turns.length;
  record.concepts_lit = Number(record.state?.lit_count) || 0;
  record.completed = record.state?.session_complete === true;
  record.errors = [];
  for (const call of record.preflight?.calls || []) {
    if (call.result?.network_error || (call.result?.http_status != null && call.result.http_status !== 200)) {
      record.errors.push({ stage: call.name, error: call.result.network_error || `HTTP ${call.result.http_status}` });
    }
  }
  if (record.start?.attempt?.network_error || (record.start?.attempt?.http_status != null && record.start.attempt.http_status !== 200)) {
    record.errors.push({ stage: 'start', error: record.start.attempt.network_error || `HTTP ${record.start.attempt.http_status}` });
  }
  for (const turn of record.turns) {
    if (turn.learner_generation?.error) {
      record.errors.push({ turn: turn.n, stage: 'learner_generation', error: turn.learner_generation.error });
    }
    for (const attempt of turn.chat_attempts || []) {
      if (attempt.network_error || (attempt.http_status != null && attempt.http_status !== 200)) {
        record.errors.push({
          turn: turn.n,
          stage: 'chat',
          attempt: attempt.attempt,
          recoverable: attempt.recoverable,
          error: attempt.network_error || `HTTP ${attempt.http_status}`,
        });
      }
    }
  }
}

function checkpoint(record, outputPath, stage, deps) {
  const clock = deps.clock || Date.now;
  record.checkpoint = { sequence: (record.checkpoint?.sequence || 0) + 1, stage, at: nowIso(clock) };
  refreshSummary(record);
  (deps.persist || defaultPersist)(clone(record), outputPath);
  if (deps.onCheckpoint) deps.onCheckpoint(clone(record), outputPath);
}

async function externalCall(record, outputPath, name, pendingTarget, execute, deps) {
  record.active_external_call = { name, status: 'pending', started_at: nowIso(deps.clock || Date.now) };
  checkpoint(record, outputPath, `before:${name}`, deps);
  const result = await execute();
  pendingTarget(result);
  record.active_external_call = {
    name,
    status: 'finished',
    started_at: result.started_at || record.active_external_call.started_at,
    finished_at: result.finished_at || nowIso(deps.clock || Date.now),
  };
  checkpoint(record, outputPath, `after:${name}`, deps);
  return result;
}

function requestHeaders(token, profile, locale) {
  const headers = {
    'Content-Type': 'application/json',
    'Accept-Language': locale,
    // Diagnostics are an orthogonal flag, not a different teaching plane.
    // A literal "test-insights" plane silently selected legacy scaffold-first
    // behavior instead of the same LLM-primary path as the actual Student UI.
    'X-Maestro-Response-Plane': 'student',
    'X-Maestro-Test-Insights': '1',
    'X-Maestro-Tutor-Profile': profile,
  };
  if (token) headers['X-Maestro-Tutor-Token'] = token;
  return headers;
}

function publicViewFromStart(start) {
  return {
    problem_text: start?.problem_text ?? '',
    diagram: start?.diagram ?? null,
    diagram_visible: start?.diagram_visible ?? null,
    formulas: start?.formulas ?? null,
    input_affordances: Array.isArray(start?.input_affordances) ? start.input_affordances : [],
  };
}

function promptHistory(messages) {
  return messages.map(message => `${message.role === 'tutor' ? 'TUTOR' : 'YOU'}: ${message.content}`).join('\n\n');
}

/** A text-only student receives the public accessibility description, not SVG
 * implementation coordinates that a learner would never read as centimetres.
 * The untouched API response remains in the artifact for auditing. */
export function learnerDiagramContext(publicView) {
  if (!publicView?.diagram || publicView.diagram_visible === false) return '[none]';
  const diagram = publicView.diagram;
  const raw = diagram.description ?? diagram.alt_text ?? diagram.alt;
  const description = typeof raw === 'string' ? raw : raw?.en;
  if (!description?.trim()) {
    return '[A diagram is shown, but its accessible description is unavailable to this text-only student. Do not invent measurements or spatial relationships.]';
  }
  return `${description}\n[Public accessibility description, not rendered vision. Use stated measurements; drawing dimensions and pixel coordinates are not mathematical givens.]`;
}

function buildLearnerPrompt(personaBrief, publicView, messages) {
  const latest = messages.at(-1);
  const affordances = publicView.input_affordances
    .map(option => String(option?.label ?? option?.payload ?? ''))
    .filter(Boolean)
    .join(' | ');
  return `${personaBrief}

You are working through this problem in a tutoring chat. This is exactly what the public student view shows:

PROBLEM:
${publicView.problem_text || '[not supplied by the public API]'}

DIAGRAM:
${learnerDiagramContext(publicView)}

PUBLIC RESPONSE OPTIONS:
${affordances || '[free text only]'}

CONVERSATION SO FAR (oldest to newest):
${promptHistory(messages)}

The latest message was from ${latest?.role || 'the tutor'}. Write ONLY your next chat message as the student.
One or two sentences is preferred, but preserve all mathematics needed for your genuine response. Do not narrate,
do not use quotation marks around the whole response, and do not explain that you are role-playing. If you attempt
mathematics, show work consistent with your current understanding. Do not default to giving a complete correct
solution when that contradicts your learner profile. If you genuinely finish the whole problem, say so.

YOUR LEARNER PROFILE STILL APPLIES TO THIS NEXT MESSAGE:
${personaBrief}
Remain the student, not an answer-key writer, tutor, or reviewer. Do not use tools.`;
}

function findInventoryEntry(tags, expectedModel) {
  const models = Array.isArray(tags?.models) ? tags.models : [];
  return models.find(model => (model.name || model.model) === expectedModel) || null;
}

function identityFrom(preflight, pin, expectedRuntime, questionId) {
  const remote = pin.mode === 'remote_development';
  const health = preflight.calls.find(call => call.name === 'maestro_health')?.result?.json || null;
  const tags = preflight.calls.find(call => call.name === 'ollama_tags')?.result?.json || null;
  const inventory = findInventoryEntry(tags, pin.model);
  const observed = {
    provider: health?.tutor_configuration?.provider ?? health?.provider ?? null,
    model: health?.tutor_configuration?.model ?? health?.model ?? null,
    model_digest: inventory?.digest ? normalizeDigest(inventory.digest) : null,
    reasoning_effort: health?.tutor_configuration?.reasoning_effort ?? null,
    tutor_profile: health?.tutor_configuration?.tutor_profile ?? null,
    runtime_sha256: health?.runtime_contract_sha256 ?? null,
    llm_available: health?.llm_available ?? null,
    ollama_available: health?.providerOllamaAvailable ?? null,
    cartridge_behavior_sha256: health?.cartridge_behavior_sha256?.[questionId] ?? null,
    ollama_model_metadata: inventory ? {
      name: inventory.name ?? inventory.model ?? null,
      digest: inventory.digest ?? null,
      size: inventory.size ?? null,
      modified_at: inventory.modified_at ?? null,
      details: inventory.details ?? null,
    } : null,
  };
  const expected = {
    provider: pin.provider,
    model: pin.model,
    model_digest: normalizeDigest(pin.model_digest),
    reasoning_effort: pin.reasoning_effort,
    runtime_sha256: expectedRuntime,
    tutor_profile: pin.tutor_profile,
  };
  const mismatches = [];
  for (const field of ['provider', 'model', ...(remote ? [] : ['model_digest']), 'runtime_sha256']) {
    if (observed[field] == null) mismatches.push(`${field}:unknown`);
    else if (normalizeDigest(observed[field]) !== normalizeDigest(expected[field])) {
      mismatches.push(`${field}:expected=${expected[field]},observed=${observed[field]}`);
    }
  }
  for (const field of ['reasoning_effort', 'tutor_profile']) {
    if (observed[field] != null && observed[field] !== expected[field]) {
      mismatches.push(`${field}:expected=${expected[field]},observed=${observed[field]}`);
    }
  }
  if (observed.llm_available !== true) mismatches.push(`llm_available:${observed.llm_available ?? 'unknown'}`);
  if (!remote && observed.ollama_available !== true) mismatches.push(`ollama_available:${observed.ollama_available ?? 'unknown'}`);
  if (remote && (health.tutor_configuration?.remote_service !== 'nous' || health.tutor_configuration?.synthetic_only !== true)) {
    mismatches.push('synthetic_remote_scope:not_attested');
  }
  const unknown_fields = ['reasoning_effort', 'tutor_profile'].filter(field => observed[field] == null);
  const identity_matches = mismatches.length === 0;
  return {
    expected,
    observed,
    mismatches,
    unknown_fields,
    identity_matches,
    configuration_attested: identity_matches && unknown_fields.length === 0,
    attested: identity_matches && unknown_fields.length === 0,
    attestation_level: identity_matches
      ? (unknown_fields.length ? 'partial_identity' : 'full_configuration')
      : 'rejected',
  };
}

export function hermesLessonHarnessSha256() {
  return sha256(Buffer.concat([
    readFileSync(CONFIG_FILE), Buffer.from([0]),
    readFileSync(resolve(REPO_ROOT, 'scripts/nous-request-meter.mjs')), Buffer.from([0]),
    readFileSync(THIS_FILE),
  ]));
}

function isDescendantPath(parent, candidate) {
  const rel = relative(parent, candidate);
  return rel !== '' && rel !== '..' && !rel.startsWith(`..${sep}`) && !isAbsolute(rel);
}

/** Resolve the artifact destination before consuming an authorized attempt.
 * Remote-development admission reads only bank-recordings, so its default output
 * belongs beside the authorization manifest that scopes the run. */
export function resolveLessonOutputPath({ options, pin, questionId, persona, stamp }) {
  const authorizationValue = options.authorizationPath || process.env.MAESTRO_HERMES_RUN_AUTHORIZATION;
  const remoteDevelopment = pin.mode === 'remote_development';
  let outputDir;
  let authorizationDir = null;

  if (remoteDevelopment) {
    if (!authorizationValue) {
      throw new Error('remote development lesson output requires MAESTRO_HERMES_RUN_AUTHORIZATION before an attempt can be claimed');
    }
    const authorizationPath = resolveRepoPath(authorizationValue);
    const bankRoot = resolveRepoPath('data/benchmarks/bank-recordings');
    if (!isDescendantPath(bankRoot, authorizationPath)) {
      throw new Error('remote development authorization must be inside data/benchmarks/bank-recordings');
    }
    authorizationDir = dirname(authorizationPath);
    outputDir = options.outputDir ? resolve(options.outputDir) : authorizationDir;
  } else {
    outputDir = resolve(options.outputDir || resolveRepoPath('data/benchmarks/lessons'));
  }

  const outputPath = resolve(options.outputPath || resolve(outputDir, `${questionId}_${persona}_${stamp}.json`));
  if (remoteDevelopment) {
    if (!isDescendantPath(authorizationDir, outputPath)) {
      throw new Error('remote development lesson output must stay inside the authorization run folder');
    }
    const authorizationPath = resolveRepoPath(authorizationValue);
    const protectedLedgerPaths = new Set([
      authorizationPath,
      `${authorizationPath}.claims.json`,
      `${authorizationPath}.claims.json.lock`,
    ]);
    if (protectedLedgerPaths.has(outputPath)) {
      throw new Error('remote development lesson output cannot overwrite its authorization or claim ledger');
    }
  }
  return outputPath;
}

function initialRecord({ questionId, personaInfo, maxTurns, outputPath, cart, cartRaw, pin, expectedRuntime, runAuthorization, clock }) {
  const startedAt = nowIso(clock);
  const cartPath = resolveRepoPath(CARTS[questionId]);
  const runnerFiles = [THIS_FILE, CONFIG_FILE];
  return {
    schema: 'maestro-hermes-lesson-v2',
    evidence_class: pin.mode === 'remote_development' ? 'remote_development_diagnostic' : 'local_candidate_diagnostic',
    qualification: false,
    question_id: questionId,
    cartridge_id: cart.cartridge_id || cart.question_id || cart.id || questionId,
    persona: personaInfo.canonical,
    persona_requested: personaInfo.requested,
    persona_legacy_alias: personaInfo.legacy_alias,
    locale: 'en',
    status: 'initializing',
    started_at: startedAt,
    updated_at: startedAt,
    finished_at: null,
    duration_ms: null,
    output_file: relativeRepoPath(outputPath),
    runtime_sha256: null,
    maestro: {
      base_url: BASE,
      provider: null,
      model: null,
      model_digest: null,
      reasoning_effort: null,
      tutor_profile: null,
      auth: { supplied: false, source: 'none', persisted: false },
    },
    runtime: { expected_sha256: expectedRuntime, observed_sha256: null, matches: null },
    model_identity: null,
    learner_generator: {
      engine: 'hermes',
      provider: HERMES_PROVIDER,
      model: HERMES_MODEL,
      provider_forced: true,
      safe_mode: true,
      toolsets: [],
      saw_solution: false,
      scripted_replies: false,
      diagram_input: 'public_accessibility_description_only; rendered_visual_interpretation_not_tested',
      scenario: personaInfo.scenario || null,
      isolated_session_per_turn: true,
    },
    candidate_pin: {
      source_path: pin.source_path,
      source_sha256: pin.source_sha256,
      model: pin.model,
      model_digest: pin.model_digest,
      reasoning_effort: pin.reasoning_effort,
      tutor_profile: pin.tutor_profile,
    },
    run_authorization: runAuthorization,
    runner: {
      files_sha256: Object.fromEntries(runnerFiles.map(file => [relativeRepoPath(file), sha256(readFileSync(file))])),
      max_turns: maxTurns,
      recoverable_503_retries: 3,
      serial_lesson: true,
    },
    cartridge: {
      path: relativeRepoPath(cartPath),
      sha256: sha256(cartRaw),
      cartridge_version: cart.cartridge_version ?? null,
      concept_count: Object.keys(cart.concepts || {}).length,
      observed_behavior_sha256: null,
    },
    preflight: { passed: false, calls: [], failure_reasons: [] },
    start: { attempt: null, public_view: null },
    session_id: `hermes-${questionId}-${personaInfo.canonical}-${clock()}`,
    state: { lit_count: 0, total_concepts: Object.keys(cart.concepts || {}).length, all_lit: false, session_complete: false },
    messages: [],
    turns: [],
    errors: [],
    checkpoint: null,
    active_external_call: null,
    turn_count: 0,
    concepts_lit: 0,
    completed: false,
  };
}

function updateState(record, response) {
  record.state = {
    lit_count: response?.lit_count ?? record.state.lit_count,
    total_concepts: response?.total_concepts ?? record.state.total_concepts,
    all_lit: response?.all_lit ?? record.state.all_lit,
    session_complete: response?.session_complete ?? record.state.session_complete,
    concept_states: response?.concept_states ?? record.state.concept_states ?? null,
    active_step_id: Object.hasOwn(response || {}, 'active_step_id')
      ? response.active_step_id : record.state.active_step_id ?? null,
  };
}

export async function runLesson(options, deps = {}) {
  const clock = deps.clock || Date.now;
  const questionId = options.questionId;
  const personaInfo = normalizePersona(options.persona, questionId);
  const maxTurns = Number(options.maxTurns || MAX_HERMES_TURNS);
  if (!CARTS[questionId]) throw new Error(`unsupported question: ${questionId}`);
  if (!personaInfo) throw new Error(`unsupported persona: ${options.persona}`);
  if (!Number.isInteger(maxTurns) || maxTurns < 1) throw new Error('maxTurns must be a positive integer');
  if (maxTurns > MAX_HERMES_TURNS) throw new Error(`maxTurns cannot exceed the authorized cap of ${MAX_HERMES_TURNS}`);

  const cartPath = resolveRepoPath(CARTS[questionId]);
  const cartRaw = readFileSync(cartPath);
  const cart = JSON.parse(cartRaw);
  const pin = deps.pin || loadCandidatePin();
  const expectedRuntime = deps.expectedRuntimeSha256 || runtimeContractSha256();
  const startedMs = clock();
  const stamp = nowIso(clock).replace(/[:.]/g, '-');
  const outputPath = resolveLessonOutputPath({
    options,
    pin,
    questionId,
    persona: personaInfo.canonical,
    stamp,
  });
  // Claim before any checkpoint, MAESTRO request, or Hermes provider call. The
  // claim is deliberately not rolled back after failure: an attempted live run
  // consumes its predeclared budget and cannot be rerun until explicitly reset
  // by a new authorization decision.
  const runAuthorization = (deps.claimRunAuthorization || claimHermesRunAuthorization)({
    questionId,
    persona: personaInfo.canonical,
    expectedRuntimeSha256: expectedRuntime,
    expectedHarnessSha256: hermesLessonHarnessSha256(),
    expectedCartridgeSha256: sha256(cartRaw),
    candidateSourceSha256: pin.source_sha256,
    outputPath,
    authorizationPath: options.authorizationPath,
  });
  const record = initialRecord({
    questionId, personaInfo, maxTurns, outputPath, cart, cartRaw, pin, expectedRuntime, runAuthorization, clock,
  });
  const token = options.token ?? process.env.MAESTRO_TUTOR_TOKEN ?? '';
  const base = options.baseUrl || BASE;
  const ollamaBase = options.ollamaBaseUrl || pin.ollama_base_url || OLLAMA_BASE;
  const fetchDeps = { fetchImpl: deps.fetchImpl || globalThis.fetch, clock };
  record.maestro.auth = {
    supplied: Boolean(token),
    source: options.token != null ? 'runtime_option' : (process.env.MAESTRO_TUTOR_TOKEN ? 'environment' : 'none'),
    persisted: false,
  };

  checkpoint(record, outputPath, 'initialized', deps);
  for (const spec of [
    { name: 'maestro_health', url: `${base}/api/health` },
    ...(pin.mode === 'remote_development' ? [] : [{ name: 'ollama_tags', url: `${ollamaBase}/api/tags` }]),
  ]) {
    const call = { name: spec.name, result: null };
    record.preflight.calls.push(call);
    await externalCall(record, outputPath, `preflight:${spec.name}`, result => { call.result = result; },
      () => observedFetch(fetchDeps, spec.url, spec.name === 'maestro_health'
        ? { headers: requestHeaders(token, pin.tutor_profile, 'en') } : {}), deps);
  }

  record.model_identity = identityFrom(record.preflight, pin, expectedRuntime, questionId);
  const observed = record.model_identity.observed;
  record.runtime_sha256 = observed.runtime_sha256;
  record.runtime.observed_sha256 = observed.runtime_sha256;
  record.runtime.matches = observed.runtime_sha256 === expectedRuntime;
  record.cartridge.observed_behavior_sha256 = observed.cartridge_behavior_sha256;
  record.maestro = {
    ...record.maestro,
    base_url: base,
    provider: observed.provider,
    model: observed.model,
    model_digest: observed.model_digest,
    reasoning_effort: observed.reasoning_effort,
    // Neither /api/health nor Ollama inventory reports the request-scoped tutor
    // profile or reasoning setting. Keep those observations null; the candidate
    // pin above records what was requested without pretending it was observed.
    tutor_profile: observed.tutor_profile,
  };
  record.preflight.failure_reasons = [...record.model_identity.mismatches];
  // Provider/model/digest/runtime mismatches stop the lesson. Request-scoped
  // fields that these endpoints cannot expose remain explicit unknowns and keep
  // this from being a full configuration attestation.
  record.preflight.passed = record.model_identity.identity_matches;
  record.preflight.attestation_level = record.model_identity.attestation_level;
  if (!record.preflight.passed) {
    record.status = 'aborted_preflight';
    record.finished_at = nowIso(clock);
    record.duration_ms = Math.max(0, clock() - startedMs);
    checkpoint(record, outputPath, 'aborted:preflight_identity', deps);
    return { record, outputPath };
  }

  record.status = 'starting';
  const startBody = {
    cartridge_id: record.cartridge_id,
    session_id: record.session_id,
    resume: false,
  };
  await externalCall(record, outputPath, 'maestro:start', result => { record.start.attempt = result; }, () => observedFetch(
    fetchDeps,
    `${base}/api/start`,
    { method: 'POST', headers: requestHeaders(token, pin.tutor_profile, 'en'), body: JSON.stringify(startBody) },
  ), deps);

  const startResponse = record.start.attempt?.json;
  if (record.start.attempt?.http_status !== 200 || !startResponse || typeof startResponse.response !== 'string') {
    record.status = 'aborted_start';
    record.finished_at = nowIso(clock);
    record.duration_ms = Math.max(0, clock() - startedMs);
    checkpoint(record, outputPath, 'aborted:start', deps);
    return { record, outputPath };
  }
  record.start.public_view = publicViewFromStart(startResponse);
  updateState(record, startResponse);
  record.messages.push({
    sequence: 1,
    role: 'tutor',
    kind: 'opening',
    content: startResponse.response,
    source: '/api/start',
    at: record.start.attempt.finished_at,
  });
  record.status = 'running';
  checkpoint(record, outputPath, 'started', deps);

  for (let index = 0; index < maxTurns && !record.completed; index += 1) {
    if (index > 0 && HERMES_TURN_DELAY_MS > 0) {
      await new Promise(resolveDelay => setTimeout(resolveDelay, HERMES_TURN_DELAY_MS));
    }
    const turnStartedMs = clock();
    const turn = {
      n: index + 1,
      status: 'generating_learner',
      started_at: nowIso(clock),
      finished_at: null,
      duration_ms: null,
      learner_prompt_sha256: null,
      learner_generation: null,
      submitted_message: null,
      chat_attempts: [],
      state_before: clone(record.state),
      state_after: null,
      tutor_response: null,
    };
    record.turns.push(turn);
    const prompt = buildLearnerPrompt(personaInfo.brief, record.start.public_view, record.messages);
    turn.learner_prompt_sha256 = sha256(prompt);
    await externalCall(record, outputPath, `turn:${turn.n}:hermes`, result => { turn.learner_generation = result; },
      () => Promise.resolve((deps.hermesOnce || hermesOnce)(prompt, options.hermesTimeoutMs || 300000, {
        ...deps,
        expectedUpstreamHost: record.run_authorization?.requested_limits?.upstream_host,
      })), deps);

    if (!turn.learner_generation?.ok) {
      turn.status = 'simulator_failure';
      turn.state_after = clone(record.state);
      turn.finished_at = nowIso(clock);
      turn.duration_ms = Math.max(0, clock() - turnStartedMs);
      break;
    }

    const contamination = studentTurnContaminationReason(turn.learner_generation.text);
    if (contamination) {
      turn.learner_generation.error = contamination;
      turn.status = 'simulator_failure';
      turn.state_after = clone(record.state);
      turn.finished_at = nowIso(clock);
      turn.duration_ms = Math.max(0, clock() - turnStartedMs);
      break;
    }

    // No line cap, quote removal, whitespace collapse, or length truncation.
    // This exact value is copied into the /api/chat JSON request below.
    turn.submitted_message = turn.learner_generation.text;
    record.messages.push({
      sequence: record.messages.length + 1,
      role: 'learner',
      kind: 'message',
      content: turn.submitted_message,
      source: 'hermes',
      at: turn.learner_generation.finished_at,
    });
    checkpoint(record, outputPath, `turn:${turn.n}:learner_ready`, deps);

    let finalAttempt = null;
    const noRetryAuthorizedTurn = record.run_authorization?.requested_limits?.failure_action === 'retain; no retry';
    const maxChatAttempts = noRetryAuthorizedTurn ? 1 : 4;
    for (let attemptIndex = 0; attemptIndex < maxChatAttempts; attemptIndex += 1) {
      const chatBody = {
        cartridge_id: record.cartridge_id,
        session_id: record.session_id,
        message: turn.submitted_message,
        locale: 'en',
      };
      const slot = { attempt: attemptIndex + 1, status: 'pending' };
      turn.chat_attempts.push(slot);
      const result = await externalCall(record, outputPath, `turn:${turn.n}:chat:${attemptIndex + 1}`, value => {
        Object.assign(slot, value, {
          attempt: attemptIndex + 1,
          status: 'finished',
          recoverable: value.http_status === 503 && value.json?.recoverable === true,
        });
      }, () => observedFetch(fetchDeps, `${base}/api/chat`, {
        method: 'POST',
        headers: requestHeaders(token, pin.tutor_profile, 'en'),
        body: JSON.stringify(chatBody),
      }), deps);
      finalAttempt = slot;
      if (!(result.http_status === 503 && result.json?.recoverable === true && !noRetryAuthorizedTurn && attemptIndex < 3)) break;
      if (deps.retryDelay) await deps.retryDelay(attemptIndex + 1);
      else await new Promise(resolveDelay => setTimeout(resolveDelay, 1500 * (attemptIndex + 1)));
    }

    const response = finalAttempt?.json || {};
    turn.tutor_response = typeof response.response === 'string'
      ? response.response
      : (typeof response.error === 'string' ? response.error : finalAttempt?.raw_body || '');
    updateState(record, response);
    turn.state_after = clone(record.state);
    turn.status = finalAttempt?.http_status === 200 ? 'complete' : 'runtime_failure';
    turn.retries_after_recoverable_503 = Math.max(0, turn.chat_attempts.length - 1);
    turn.http_status = finalAttempt?.http_status ?? null;
    turn.graph_advanced = Number(turn.state_after.lit_count) > Number(turn.state_before.lit_count);
    turn.active_step_id = response.active_step_id ?? null;
    turn.progress_label = response.progress_label ?? null;
    turn.move_class = response.move_class ?? null;
    turn.mode = response.mode ?? null;
    turn.pedagogy_source = response.pedagogy_source ?? null;
    turn.guard_failures = response.guard_failures ?? null;
    turn.guard_stage = response.guard_stage ?? null;
    turn.guard_reply_preview = response.guard_reply_preview ?? null;
    turn.usage = response.usage ?? null;
    turn.finished_at = finalAttempt?.finished_at || nowIso(clock);
    turn.duration_ms = Math.max(0, clock() - turnStartedMs);
    record.messages.push({
      sequence: record.messages.length + 1,
      role: 'tutor',
      kind: finalAttempt?.http_status === 200 ? 'response' : 'runtime_error',
      content: turn.tutor_response,
      source: '/api/chat',
      at: finalAttempt?.finished_at || nowIso(clock),
      http_status: finalAttempt?.http_status ?? null,
      turn: turn.n,
    });
    checkpoint(record, outputPath, `turn:${turn.n}:complete`, deps);
    if (finalAttempt?.http_status !== 200) break;
  }

  refreshSummary(record);
  record.status = record.completed ? 'completed' : (record.errors.length ? 'incomplete_with_errors' : 'incomplete');
  record.finished_at = nowIso(clock);
  record.duration_ms = Math.max(0, clock() - startedMs);
  record.active_external_call = null;
  checkpoint(record, outputPath, `finished:${record.status}`, deps);
  return { record, outputPath };
}

export async function main(argv = process.argv.slice(2)) {
  const args = [...argv];
  let factoryTaskId = null;
  const factoryFlag = args.indexOf('--factory-task');
  if (factoryFlag >= 0) {
    if (factoryFlag !== args.lastIndexOf('--factory-task') || !args[factoryFlag + 1]
      || args[factoryFlag + 1].startsWith('--')) {
      console.error('usage: node scripts/hermes-lesson.mjs <discovered-question-id> <persona> [maxTurns] [--factory-task <task-id>]');
      return 2;
    }
    factoryTaskId = args[factoryFlag + 1];
    args.splice(factoryFlag, 2);
  }
  const [questionId, persona, maxTurnsArg] = args;
  if (!CARTS[questionId] || !normalizePersona(persona)) {
    console.error('usage: node scripts/hermes-lesson.mjs <discovered-question-id> <normal|lazy|challenger|misconception|steady|low_engagement> [maxTurns] [--factory-task <task-id>]');
    return 2;
  }
  let releaseRunLock = null;
  try {
    releaseRunLock = acquireHermesRunLock();
    const lessonOptions = { questionId, persona, maxTurns: Number(maxTurnsArg || 14) };
    let lessonResult;
    if (factoryTaskId) {
      const pin = loadCandidatePin();
      const expectedRuntime = runtimeContractSha256();
      const cartPath = resolveRepoPath(CARTS[questionId]);
      const cartRaw = readFileSync(cartPath);
      const cart = JSON.parse(cartRaw);
      lessonResult = (await runDevelopmentFactoryAttempt({
        directory: resolveRepoPath('data/development-factory'),
        evidenceRoot: REPO_ROOT,
        workspaceRoot: REPO_ROOT,
        taskId: factoryTaskId,
        actor: 'hermes-lesson-runner',
        provider: `Hermes ${HERMES_MODEL} + MAESTRO ${pin.model}`,
        dataScope: 'synthetic-only',
        runtimeSha256: expectedRuntime,
        identity: {
          question_id: questionId,
          persona: normalizePersona(persona).canonical,
          locale: 'en',
          cartridge_sha256: sha256(cartRaw),
          cartridge_version: cart.cartridge_version ?? null,
          expected_runtime_sha256: expectedRuntime,
          model: pin.model,
          model_digest: pin.model_digest,
          reasoning_effort: pin.reasoning_effort,
          hermes_model: HERMES_MODEL,
        },
        evidenceFromResult: result => [result.outputPath],
        evidenceFromCheckpoint: checkpoint => checkpoint?.path ? [checkpoint.path] : [],
        identityFromResult: result => {
          const record = result?.record;
          if (!record) return null;
          return {
            question_id: record.question_id,
            persona: record.persona,
            locale: record.locale,
            cartridge_sha256: record.cartridge?.sha256 ?? null,
            cartridge_version: record.cartridge?.cartridge_version ?? null,
            expected_runtime_sha256: record.runtime?.expected_sha256 ?? null,
            observed_runtime_sha256: record.runtime?.observed_sha256 ?? null,
            model: record.maestro?.model ?? null,
            model_digest: record.maestro?.model_digest ?? null,
            tutor_profile: record.maestro?.tutor_profile ?? null,
            hermes_model: record.learner_generator?.model ?? null,
          };
        },
        execute: ({ onCheckpoint }) => runLesson(lessonOptions, { pin, expectedRuntimeSha256: expectedRuntime, onCheckpoint }),
      })).result;
    } else {
      lessonResult = await runLesson(lessonOptions);
    }
    const { record, outputPath } = lessonResult;
    console.log(`${record.status}: lit ${record.concepts_lit}/${record.state.total_concepts}, turns ${record.turn_count}`);
    console.log(`saved: ${relativeRepoPath(outputPath)}`);
    if (record.status === 'aborted_preflight') {
      console.error(`identity preflight failed: ${record.preflight.failure_reasons.join('; ')}`);
      return 1;
    }
    return record.completed ? 0 : 1;
  } catch (error) {
    console.error(error?.stack || error?.message || String(error));
    return 1;
  } finally {
    if (releaseRunLock) releaseRunLock();
  }
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  process.exitCode = await main();
}
