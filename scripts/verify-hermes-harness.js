import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createServer, request as httpRequest } from 'node:http';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { runLesson, learnerDiagramContext, resolveLessonOutputPath, studentTurnContaminationReason } from './hermes-lesson.mjs';
import { assessLesson } from './hermes-assess.mjs';
import { isLlmPrimaryDelivery } from '../lib/llm-primary-policy.js';
import { HERMES_DEV_MODEL } from '../lib/hermes-development.js';
import { HERMES_DEVELOPMENT_TUTOR_MODEL } from '../lib/development-model-roles.js';
import {
  acquireHermesRunLock,
  CARTS,
  claimHermesRunAuthorization,
  HERMES_MODEL,
  HERMES_PROVIDER,
  buildHermesSingleActivityPolicy,
  hermesOnce,
  loadCandidatePin,
  MAX_HERMES_TURNS,
  normalizePersona,
  validateHermesRequestedLimits,
} from './hermes-config.mjs';
import { HERMES_STUDENT_MODEL, resolveNousUpstreamBaseUrl, startNousRequestMeter } from './nous-request-meter.mjs';

const MODEL = 'gemma4:e2b-it-qat';
const DIGEST = '07ea59a474013479c8b6b802bef095c40e964a1d776ba02f264c0e30e1aede0c';
const RUNTIME = 'a'.repeat(64);
const testRoot = mkdtempSync(join(tmpdir(), 'maestro-hermes-harness-'));
mkdirSync(resolve('tmp'), { recursive: true });
const authorizationRoot = mkdtempSync(resolve('tmp/maestro-hermes-authorization-'));
let checks = 0;
let requestTestServer;
let interruptedTestServer;
let interruptedTestMeter;

const hermesProfileHome = join(testRoot, 'hermes-profile');
mkdirSync(hermesProfileHome, { recursive: true });
writeFileSync(join(hermesProfileHome, 'auth.json'), JSON.stringify({
  providers: { nous: { inference_base_url: 'https://inference-api.nousresearch.com/v1' } },
}));
equal(resolveNousUpstreamBaseUrl({ env: { HERMES_HOME: hermesProfileHome, HERMES_EXE: 'missing-hermes-shim.cmd' } }),
  'https://inference-api.nousresearch.com/v1', 'direct Nous transport resolves the Hermes profile without spawning its Windows command shim');

equal(HERMES_MODEL, HERMES_STUDENT_MODEL, 'both synthetic-student transports use the same source-owned model identity');
equal(HERMES_MODEL, 'stepfun/step-5-preview:free', 'Step 5 Preview is pinned as the synthetic student');
equal(HERMES_DEVELOPMENT_TUTOR_MODEL, 'meituan/longcat-2.5-preview:free', 'Longcat is pinned as the MAESTRO development Tutor');
equal(HERMES_DEV_MODEL, HERMES_DEVELOPMENT_TUTOR_MODEL, 'the live MAESTRO Tutor adapter uses the shared Tutor role');
ok(HERMES_DEVELOPMENT_TUTOR_MODEL !== HERMES_STUDENT_MODEL, 'Student and Tutor role identities cannot collapse to one model');
const previousTutorPinEnv = process.env.MAESTRO_DEV_TUTOR_PIN;
process.env.MAESTRO_DEV_TUTOR_PIN = 'data/benchmarks/bank-recordings/q1-role-binding-test/tutor-pin.json';
const tutorPinSource = {
  schema: 'maestro-development-tutor-v1', provider: 'hermes_dev', remote_service: 'nous',
  model: HERMES_DEVELOPMENT_TUTOR_MODEL, tutor_profile: 'development', locale: 'en', qualification: false,
};
equal(loadCandidatePin(() => JSON.stringify(tutorPinSource)).model, HERMES_DEVELOPMENT_TUTOR_MODEL,
  'pin loader accepts Longcat as the development Tutor');
assert.throws(() => loadCandidatePin(() => JSON.stringify({ ...tutorPinSource, model: HERMES_STUDENT_MODEL })),
  /Invalid diagnostic-only development tutor pin/);
checks += 1;
if (previousTutorPinEnv === undefined) delete process.env.MAESTRO_DEV_TUTOR_PIN;
else process.env.MAESTRO_DEV_TUTOR_PIN = previousTutorPinEnv;

const currentSingleActivityPolicy = buildHermesSingleActivityPolicy();
assert.doesNotThrow(() => validateHermesRequestedLimits({
  ...currentSingleActivityPolicy,
  cases: [{ question: 's3q01', persona: 'normal', max_attempts: 1, cartridge_sha256: 'a'.repeat(64) }],
}));
checks += 1;
assert.throws(() => validateHermesRequestedLimits({
  ...currentSingleActivityPolicy,
  data_scope: 'synthetic_cartridge_context',
  cases: [{ question: 's3q01', persona: 'normal', max_attempts: 1, cartridge_sha256: 'a'.repeat(64) }],
}), /data_scope\.sends/);
checks += 1;
assert.throws(() => validateHermesRequestedLimits({
  ...currentSingleActivityPolicy,
  requested_limits: undefined,
  cases: [{ question: 's3q01', persona: 'normal', max_attempts: 1, cartridge_sha256: 'a'.repeat(64) }],
}), /explicit requested limits/);
checks += 1;

function ok(condition, message) {
  assert.ok(condition, message);
  checks += 1;
}

function equal(actual, expected, message) {
  assert.equal(actual, expected, message);
  checks += 1;
}

const hermesCommandCapture = {};
const localInferenceRequests = [];
requestTestServer = createServer((request, response) => {
  const chunks = [];
  request.on('data', chunk => chunks.push(chunk));
  request.on('end', () => {
    localInferenceRequests.push({
      method: request.method,
      url: request.url,
      authorization: request.headers.authorization,
      userAgent: request.headers['user-agent'],
      body: Buffer.concat(chunks).toString('utf8'),
    });
    const body = JSON.stringify({ error: { message: 'synthetic temporary service failure' } });
    response.writeHead(503, {
      'content-type': 'application/json',
      'content-length': Buffer.byteLength(body),
      'retry-after': '0',
    });
    response.end(body);
  });
});
await new Promise((resolveListen, rejectListen) => {
  requestTestServer.once('error', rejectListen);
  requestTestServer.listen(0, '127.0.0.1', resolveListen);
});
const inferenceAddress = requestTestServer.address();
const upstreamBaseUrl = `http://127.0.0.1:${inferenceAddress.port}/v1`;
const hermesCommandResult = await hermesOnce('public problem text only', 1000, {
  hermesExecutable: 'hermes-test',
  upstreamBaseUrl,
  meterOptions: { allowInsecureLoopbackUpstream: true },
  async runHermesProcess(_spawn, executable, args, options) {
    Object.assign(hermesCommandCapture, { executable, args, options });
    const localBase = options.env.NOUS_INFERENCE_BASE_URL;
    const modelResponse = await fetch(`${localBase}/models`);
    const modelList = await modelResponse.json();
    const invalidModel = await fetch(`${localBase}/chat/completions`, {
      method: 'POST',
      headers: { authorization: 'Bearer harness-secret-must-not-be-saved', 'content-type': 'application/json' },
      body: JSON.stringify({ model: 'unapproved/model', messages: [{ role: 'user', content: 'local negative test' }] }),
    });
    const requestBody = JSON.stringify({
      model: HERMES_STUDENT_MODEL,
      messages: [{ role: 'user', content: 'synthetic student prompt must not appear in meter evidence' }],
      stream: false,
    });
    const requestOptions = {
      method: 'POST',
      headers: { authorization: 'Bearer harness-secret-must-not-be-saved', 'content-type': 'application/json' },
      body: requestBody,
    };
    const first = await fetch(`${localBase}/chat/completions`, requestOptions);
    const retry = await fetch(`${localBase}/chat/completions`, requestOptions);
    const invalidQuery = await fetch(`${localBase}/models?debug=1`);
    Object.assign(hermesCommandCapture, {
      modelList,
      invalidModelStatus: invalidModel.status,
      firstStatus: first.status,
      retryStatus: retry.status,
      invalidQueryStatus: invalidQuery.status,
    });
    return {
      status: 1,
      signal: null,
      stdout: '',
      stderr: `retry at ${localBase}; Authorization: Bearer harness-secret-must-not-be-saved`,
    };
  },
});
equal(hermesCommandResult.ok, false, 'synthetic upstream failure is retained as a failed Hermes attempt');
equal(hermesCommandCapture.executable, 'hermes-test', 'injected Hermes executable is used');
equal(hermesCommandCapture.args[hermesCommandCapture.args.indexOf('-z') + 1], 'public problem text only', 'prompt is passed as the one-shot input');
equal(hermesCommandCapture.args[hermesCommandCapture.args.indexOf('-m') + 1], HERMES_MODEL, 'lesson actor model is pinned');
equal(hermesCommandCapture.args[hermesCommandCapture.args.indexOf('--provider') + 1], HERMES_PROVIDER, 'lesson actor provider is explicit');
ok(hermesCommandCapture.args.includes('--safe-mode'), 'configured fallbacks and custom integrations are disabled');
equal(hermesCommandCapture.args[hermesCommandCapture.args.indexOf('--toolsets') + 1], '', 'external student actor receives no tools');
equal(hermesCommandCapture.args[hermesCommandCapture.args.indexOf('--reasoning') + 1], 'none', 'learner actor reasoning effort is fixed');
equal(hermesCommandResult.command.args[1], '[PROMPT_REDACTED_FROM_COMMAND]', 'saved command evidence redacts the prompt');
equal(hermesCommandCapture.options.env.HERMES_STREAM_RETRIES, '0', 'Hermes transport retries are disabled');
ok(hermesCommandCapture.options.env.NOUS_INFERENCE_BASE_URL.startsWith('http://127.0.0.1:'), 'Hermes inference routes through the local meter');
equal(hermesCommandCapture.modelList.data[0].id, HERMES_STUDENT_MODEL, 'Hermes model discovery is answered by the local meter');
equal(hermesCommandCapture.invalidModelStatus, 400, 'a non-qualified model is rejected locally');
equal(hermesCommandCapture.firstStatus, 503, 'first synthetic completion reaches only the loopback mock');
equal(hermesCommandCapture.retryStatus, 429, 'retry is stopped locally after the one-request cap');
equal(hermesCommandCapture.invalidQueryStatus, 400, 'query-bearing meter URLs are rejected');
equal(localInferenceRequests.length, 1, 'one request reaches the synthetic loopback upstream');
equal(localInferenceRequests[0].userAgent, 'node', 'meter forwards Node user-agent to upstream');
equal(hermesCommandResult.request_meter.upstream_requests_started, 1, 'meter records the exact upstream request count');
equal(hermesCommandResult.request_meter.blocked_local_retries, 1, 'meter records the blocked retry');
ok(!JSON.stringify(hermesCommandResult.request_meter).includes('synthetic student prompt'), 'meter counters do not retain prompt text');
ok(!JSON.stringify(hermesCommandResult.request_meter).includes('harness-secret'), 'meter counters do not retain credentials');
ok(!hermesCommandResult.raw_stderr.includes('harness-secret'), 'saved process diagnostics redact authorization values');
ok(!hermesCommandResult.raw_stderr.includes(upstreamBaseUrl), 'saved process diagnostics redact loopback meter URLs');

const explicitNousApiKey = 'synthetic-nous-key-never-persist';
let explicitMeterOptions;
let explicitResolverEnv;
let explicitApiRequest;
let explicitFetchCount = 0;
const explicitKeyResult = await hermesOnce('synthetic explicit-key prompt', 1000, {
  env: { NOUS_API_KEY: explicitNousApiKey },
  resolveNousUpstreamBaseUrl: ({ env }) => {
    explicitResolverEnv = env;
    return 'https://inference-api.nousresearch.com/v1';
  },
  startNousRequestMeter: async options => {
    explicitMeterOptions = options;
    return {
      baseUrl: 'http://127.0.0.1:12345/v1',
      snapshot: () => ({ upstream_host: 'inference-api.nousresearch.com', upstream_requests_started: 0 }),
      async close() {},
    };
  },
  async fetchImpl(url, options) {
    explicitFetchCount += 1;
    explicitApiRequest = { url, options, body: JSON.parse(options.body) };
    return { ok: true, status: 200, async text() { return JSON.stringify({
      model: HERMES_STUDENT_MODEL,
      choices: [{ finish_reason: 'stop', message: { content: ' synthetic learner response\n' } }],
      usage: { prompt_tokens: 17, completion_tokens: 4, total_tokens: 21, cost: 0 },
    }); } };
  },
});
equal(explicitMeterOptions.apiKey, explicitNousApiKey, 'authorized Nous API key is supplied only to the one-request meter');
equal(explicitMeterOptions.upstreamBaseUrl, 'https://inference-api.nousresearch.com/v1', 'API key route remains the approved Nous host');
equal(explicitResolverEnv.NOUS_API_KEY, undefined, 'Hermes profile resolver subprocess environment omits the raw API key');
equal(explicitFetchCount, 1, 'direct key transport sends exactly one metered request');
equal(explicitKeyResult.transport, 'nous_metered_api_key', 'direct API-key transport is identified explicitly');
equal(explicitKeyResult.command, null, 'direct API transport is not recorded as a CLI command');
equal(explicitApiRequest.body.messages[0].content, 'synthetic explicit-key prompt', 'the full exact learner prompt reaches the direct API');
equal(explicitApiRequest.body.model, HERMES_STUDENT_MODEL, 'direct API keeps the exact approved student model');
equal(explicitApiRequest.body.max_tokens, 4096, 'direct API retains the current synthetic-student response budget');
equal(explicitApiRequest.body.tags[0], 'user=maestro-qualification', 'direct API uses a nonpersonal qualification tag');
equal(explicitApiRequest.body.tools, undefined, 'direct API exposes no tools');
equal(explicitApiRequest.options.headers.authorization, 'Bearer local-meter-token', 'local meter credential contains no provider key');
equal(explicitKeyResult.text, ' synthetic learner response\n', 'direct API response is returned without rewriting the learner reply');
equal(explicitKeyResult.provider_usage.total_tokens, 21, 'provider token usage is preserved');
equal(explicitKeyResult.provider_usage.cost_usd, 0, 'provider cost is preserved');
equal(explicitKeyResult.provider_http_status, 200, 'direct API HTTP status is preserved');
equal(explicitKeyResult.provider_model, HERMES_STUDENT_MODEL, 'provider-returned model identity is preserved');
ok(!JSON.stringify(explicitKeyResult.command).includes(explicitNousApiKey), 'API key is absent from command arguments');
ok(!JSON.stringify(explicitKeyResult).includes(explicitNousApiKey), 'API key is absent from saved Hermes evidence');

for (const failure of [
  { status: 403, body: `provider echoed ${explicitNousApiKey}`, expected: /HTTP 403/ },
  { status: 200, body: 'not-json', expected: /JSON was invalid/ },
  { status: 200, body: JSON.stringify({ model: HERMES_STUDENT_MODEL, choices: [{ finish_reason: 'stop', message: { content: '   ' } }] }), expected: /content was empty/ },
  { status: 200, body: JSON.stringify({ model: HERMES_STUDENT_MODEL, choices: [{ finish_reason: 'length', message: { content: 'partial' } }] }), expected: /plain student message/ },
  { status: 200, body: JSON.stringify({ model: HERMES_STUDENT_MODEL, choices: [{ finish_reason: 'tool_calls', message: { content: 'tool output', tool_calls: [{}] } }] }), expected: /plain student message/ },
  { status: 200, body: JSON.stringify({ model: 'other/model', choices: [{ finish_reason: 'stop', message: { content: 'wrong model' } }] }), expected: /model did not match/ },
  { status: 200, body: JSON.stringify({ model: HERMES_STUDENT_MODEL, choices: [{ message: { content: 'missing finish' } }] }), expected: /plain student message/ },
  { status: 200, body: JSON.stringify({ model: HERMES_STUDENT_MODEL, choices: [{ finish_reason: 'content_filter', message: { content: 'filtered' } }] }), expected: /plain student message/ },
  { status: 200, body: JSON.stringify({ model: HERMES_STUDENT_MODEL, choices: [{ finish_reason: 'stop', message: { content: 'unknown price' } }], usage: { total_tokens: 10 } }), expected: /cost was not explicitly zero/ },
]) {
  let failureCalls = 0;
  const failureResult = await hermesOnce('synthetic full failure prompt', 1000, {
    env: { NOUS_API_KEY: explicitNousApiKey },
    upstreamBaseUrl: 'https://inference-api.nousresearch.com/v1',
    startNousRequestMeter: async () => ({ baseUrl: 'http://127.0.0.1:12346/v1',
      snapshot: () => ({ upstream_host: 'inference-api.nousresearch.com', upstream_requests_started: failureCalls }),
      async close() {} }),
    async fetchImpl() {
      failureCalls += 1;
      return { ok: failure.status >= 200 && failure.status < 300, status: failure.status, async text() { return failure.body; } };
    },
  });
  equal(failureCalls, 1, 'failed direct API attempts are never retried');
  equal(failureResult.ok, false, 'invalid or failed API responses cannot become learner replies');
  ok(failure.expected.test(failureResult.error), 'direct API failure retains a stable failure reason');
  ok(!JSON.stringify(failureResult).includes(explicitNousApiKey), 'direct API failures do not retain provider keys');
}

const cancelledDirect = new AbortController();
cancelledDirect.abort(new Error('synthetic cancellation'));
let cancelledDirectCalls = 0;
const cancelledDirectResult = await hermesOnce('synthetic cancel prompt', 1000, {
  env: { NOUS_API_KEY: explicitNousApiKey }, signal: cancelledDirect.signal,
  upstreamBaseUrl: 'https://inference-api.nousresearch.com/v1',
  startNousRequestMeter: async () => ({ baseUrl: 'http://127.0.0.1:12347/v1',
    snapshot: () => ({ upstream_host: 'inference-api.nousresearch.com', upstream_requests_started: cancelledDirectCalls }),
    async close() {} }),
  async fetchImpl(_url, options) { cancelledDirectCalls += 1; throw options.signal.reason; },
});
equal(cancelledDirectCalls, 1, 'cancelled direct attempt is not replayed');
equal(cancelledDirectResult.ok, false, 'cancellation does not become a learner reply');
ok(!JSON.stringify(cancelledDirectResult).includes(explicitNousApiKey), 'cancelled direct attempt does not retain provider keys');
await assert.rejects(startNousRequestMeter({ upstreamBaseUrl, apiKey: explicitNousApiKey, allowInsecureLoopbackUpstream: true }), /approved HTTPS inference host/);
checks += 1;
await assert.rejects(startNousRequestMeter({ upstreamBaseUrl: 'https://inference-api.nousresearch.com/v1', apiKey: 'bad key' }), /non-empty single-line string/);
checks += 1;
const cliProviderErrorText = 'API call failed after 3 retries: HTTP 429: The one-request lesson-turn cap has been reached.';
const cliProviderError = await hermesOnce('synthetic prompt with no upstream call', 1000, {
  upstreamBaseUrl,
  meterOptions: { allowInsecureLoopbackUpstream: true },
  async runHermesProcess() {
    return { status: 0, signal: null, stdout: cliProviderErrorText, stderr: '' };
  },
});
equal(cliProviderError.ok, false, 'successful CLI exit does not make provider-error stdout a learner completion');
equal(cliProviderError.error, 'provider_error_text', 'provider-error stdout has a stable failure classification');
equal(cliProviderError.text, cliProviderErrorText, 'the failed provider output remains available for diagnosis');
equal(cliProviderError.request_meter.upstream_requests_started, 0, 'stdout classification fixture sends no inference request');
let wrongHostStartedProcess = false;
const wrongHostRun = await hermesOnce('must not run under a changed host', 1000, {
  upstreamBaseUrl,
  meterOptions: { allowInsecureLoopbackUpstream: true },
  expectedUpstreamHost: 'inference-api.nousresearch.com',
  runHermesProcess: async () => { wrongHostStartedProcess = true; return { status: 0, stdout: 'unexpected', stderr: '' }; },
});
equal(wrongHostStartedProcess, false, 'an unauthorized inference host prevents Hermes from starting');
equal(wrongHostRun.request_meter.upstream_requests_started, 0, 'host mismatch sends no inference request');
await assert.rejects(startNousRequestMeter({ upstreamBaseUrl: 'https://unapproved.example/v1', apiKey: explicitNousApiKey }), /allowlist/);
checks += 1;
equal(MAX_HERMES_TURNS, 14, 'one case is capped at fourteen external student turns');
ok(!hermesCommandResult.command.args.includes('public problem text only'), 'saved command evidence does not expose prompt content');

function response(status, body) {
  return { status, async text() { return JSON.stringify(body); } };
}

const seededPersona = normalizePersona('misconception', 's4q06');
equal(studentTurnContaminationReason('RULE_RECAP: I need to respond as a student. (4x−1)² = 16x²−1'),
  'simulator_planning_exposed', 'planning leakage cannot become a student message');
equal(studentTurnContaminationReason(cliProviderErrorText), 'provider_error_text', 'local retry-cap error cannot become a student message');
equal(studentTurnContaminationReason('HTTP 403 — Attention Required! | Cloudflare — Ray a423f220daf9dfaf'),
  'provider_error_text', 'upstream Cloudflare rejection cannot become a student message');
equal(studentTurnContaminationReason('I got 403 square units after my calculation.'), null,
  'ordinary mathematical text containing an HTTP-like number remains valid');
equal(studentTurnContaminationReason('I think (4x−1)² = 16x²−1 because I squared each term.'),
  null, 'a genuine wrong mathematical explanation remains a valid student turn');
equal(seededPersona.scenario.id, 'opposite-side-touches-vertex-v1', 'curated wrong belief is versioned');
ok(seededPersona.brief.includes('the side opposite an angle is the one that contains that vertex'), 'actor receives the recorded misconception');
ok(!/128|120|49|option\s+[ABCD]|answer\s+[ABCD]/i.test(seededPersona.brief), 'behavior seed does not include the source answer or numerical solution');
equal(normalizePersona('normal', 's4q06').scenario, null, 'normal learner receives no misconception seed');
equal(normalizePersona('misconception', 's3q02').scenario, null, 'scenario does not leak across questions');
equal(normalizePersona('low_engagement', 's4q06').canonical, 'lazy', 'legacy persona alias remains supported');
const diagramInput = learnerDiagramContext({ diagram_visible: true, diagram: {
  svg: '<svg viewBox="0 0 430 220"><path d="M320,430"/></svg>',
  description: 'AD is labelled 73 cm and angle ABD is 135°.',
} });
ok(diagramInput.includes('73 cm') && diagramInput.includes('135°'), 'public labelled geometry reaches the actor');
ok(!/430|220|320|viewBox|<svg|<path/.test(diagramInput), 'SVG implementation coordinates are not student measurements');
ok(diagramInput.includes('not rendered vision'), 'text-only diagram testing limitation is explicit');
equal(learnerDiagramContext({ diagram_visible: false, diagram: { description: 'hidden' } }), '[none]', 'hidden diagram remains hidden from actor');
ok(learnerDiagramContext({ diagram: { svg: '<svg/>' } }).includes('unavailable'), 'missing accessibility context is not invented');

const pin = {
  source_path: 'data/benchmarks/demo-candidate.json',
  source_sha256: 'b'.repeat(64),
  provider: 'ollama',
  model: MODEL,
  model_digest: DIGEST,
  reasoning_effort: 'none',
  tutor_profile: 'local',
  locale: 'en',
  ollama_base_url: 'http://ollama.test',
  scope: {},
};

const remotePin = { ...pin, mode: 'remote_development' };
const remoteAuthorizationPath = 'data/benchmarks/bank-recordings/expert-preview-dev-20260924-s4q17-challenger-r19/authorization.json';
const remoteRunDir = resolve(remoteAuthorizationPath, '..');
const remoteDefaultOutput = resolveLessonOutputPath({
  options: { authorizationPath: remoteAuthorizationPath },
  pin: remotePin,
  questionId: 's4q17',
  persona: 'challenger',
  stamp: '2026-09-24T00-00-00-000Z',
});
equal(remoteDefaultOutput, resolve(remoteRunDir, 's4q17_challenger_2026-09-24T00-00-00-000Z.json'),
  'remote-development lesson defaults beside its scoped authorization');
const localDefaultOutput = resolveLessonOutputPath({
  options: {}, pin, questionId: 's3q02', persona: 'normal', stamp: 'fixed-stamp',
});
equal(localDefaultOutput, resolve('data/benchmarks/lessons/s3q02_normal_fixed-stamp.json'),
  'final-local candidate keeps its existing lessons output directory');
assert.throws(() => resolveLessonOutputPath({
  options: { authorizationPath: remoteAuthorizationPath, outputPath: resolve('data/benchmarks/lessons/outside.json') },
  pin: remotePin, questionId: 's4q17', persona: 'challenger', stamp: 'fixed-stamp',
}), /must stay inside the authorization run folder/);
checks += 1;
assert.throws(() => resolveLessonOutputPath({
  options: { authorizationPath: remoteAuthorizationPath, outputPath: resolve(remoteAuthorizationPath) },
  pin: remotePin, questionId: 's4q17', persona: 'challenger', stamp: 'fixed-stamp',
}), /cannot overwrite its authorization or claim ledger/);
checks += 1;

function successfulFetch({ wrongModel = false, configuration = null, allLitButOpen = false, neverComplete = false } = {}) {
  const calls = [];
  const fn = async (url, options = {}) => {
    calls.push({ url, options, body: options.body ? JSON.parse(options.body) : null });
    if (url.endsWith('/api/health')) {
      return response(200, {
        ok: true,
        provider: 'ollama',
        model: wrongModel ? 'wrong:model' : MODEL,
        ...(configuration ? { tutor_configuration: configuration } : {}),
        llm_available: true,
        providerOllamaAvailable: true,
        runtime_contract_sha256: RUNTIME,
        cartridge_behavior_sha256: { s3q02: 'c'.repeat(64) },
      });
    }
    if (url.endsWith('/api/tags')) {
      return response(200, { models: [{ name: MODEL, digest: `sha256:${DIGEST}`, size: 42, details: { quantization_level: 'Q4_0' } }] });
    }
    if (url.endsWith('/api/start')) {
      return response(200, {
        response: 'Welcome.\nWhat should we do first?',
        problem_text: 'Choose one:\nA) alpha\nB) beta\nC) gamma\nD) delta',
        diagram: null,
        diagram_visible: false,
        formulas: null,
        input_affordances: [{ id: 'hint', label: 'Hint', payload: 'Hint' }],
        lit_count: 0,
        total_concepts: 9,
        all_lit: false,
        session_complete: false,
        concept_states: { understands_strategy: 'BLOCKED' },
        active_step_id: 'understands_strategy',
      });
    }
    if (url.endsWith('/api/chat')) {
      const chatCount = calls.filter(call => call.url.endsWith('/api/chat')).length;
      if (chatCount === 1) return response(503, { error: 'temporary', recoverable: true });
      if (allLitButOpen && chatCount === 2) return response(200, {
        response: 'All concepts are lit, but the session remains open.', lit_count: 9, total_concepts: 9,
        all_lit: true, session_complete: false, concept_states: { understands_strategy: 'LIT' }, active_step_id: null,
      });
      return response(200, {
        response: 'That is enough for this injected check.',
        lit_count: 9,
        total_concepts: 9,
        all_lit: true,
        session_complete: neverComplete ? undefined : true,
        concept_states: { understands_strategy: 'LIT' },
        active_step_id: null,
        pedagogy_source: 'cartridge',
      });
    }
    throw new Error(`unexpected URL: ${url}`);
  };
  return { fn, calls };
}

function fakeHermes(text) {
  return () => ({
    ok: true,
    command: { executable: 'hermes-test', args: [] },
    started_at: '2026-09-12T00:00:00.000Z',
    finished_at: '2026-09-12T00:00:00.001Z',
    duration_ms: 1,
    exit_status: 0,
    signal: null,
    raw_stdout: text,
    raw_stderr: '',
    text,
    error: null,
  });
}

try {
  const exactLearner = '"line one\nline two\nline three\nline four\nline five\n16x² − 8x + 1"';
  await assert.rejects(
    runLesson({ questionId: 's3q02', persona: 'normal', maxTurns: 1,
      outputPath: join(testRoot, 'unauthorized.json') }, { pin, expectedRuntimeSha256: RUNTIME }),
    /MAESTRO_HERMES_RUN_AUTHORIZATION is required/,
  );
  checks += 1;

  await assert.rejects(
    runLesson({ questionId: 's3q02', persona: 'normal', maxTurns: MAX_HERMES_TURNS + 1 }),
    /cannot exceed the authorized cap/,
  );
  checks += 1;

  const authorizationClaims = [];
  const claimRunAuthorization = ({ questionId, persona, outputPath: authorizedOutput }) => {
    const receipt = {
      manifest_path: 'injected-test-authorization.json',
      manifest_sha256: 'c'.repeat(64),
      approved_by: 'verify-hermes-harness',
      decision: 'offline injected test only',
      expires_at: '2099-01-01T00:00:00.000Z',
      claim: { question: questionId, persona, output_file: authorizedOutput, attempt: 1, max_attempts: 1 },
    };
    authorizationClaims.push(receipt);
    return receipt;
  };
  let remoteClaimAttempts = 0;
  await assert.rejects(runLesson({
    questionId: 's4q17', persona: 'challenger', maxTurns: 1,
    authorizationPath: remoteAuthorizationPath,
    outputPath: resolve('data/benchmarks/lessons/remote-outside.json'),
  }, {
    pin: remotePin,
    expectedRuntimeSha256: RUNTIME,
    claimRunAuthorization: () => { remoteClaimAttempts += 1; throw new Error('must not claim'); },
  }), /must stay inside the authorization run folder/);
  equal(remoteClaimAttempts, 0, 'out-of-scope remote output is rejected before consuming an attempt');

  await assert.rejects(runLesson({
    questionId: 's4q17', persona: 'challenger', maxTurns: 1,
    authorizationPath: remoteAuthorizationPath,
    outputDir: resolve('data/benchmarks/lessons'),
  }, {
    pin: remotePin,
    expectedRuntimeSha256: RUNTIME,
    claimRunAuthorization: () => { remoteClaimAttempts += 1; throw new Error('must not claim'); },
  }), /must stay inside the authorization run folder/);
  equal(remoteClaimAttempts, 0, 'out-of-scope remote output directory is rejected before consuming an attempt');

  const authorizationDir = authorizationRoot;
  const authorizationPath = join(authorizationDir, 'manifest.json');
  const realAuthorization = {
    schema: 'maestro-hermes-run-authorization-v1',
    status: 'ACTIVE',
    approved_by: 'verify-hermes-harness',
    decision: 'exercise atomic attempt limits without provider use',
    expires_at: '2099-01-01T00:00:00.000Z',
    runtime_sha256: RUNTIME,
    harness_sha256: 'e'.repeat(64),
    candidate_source_sha256: pin.source_sha256,
    requested_limits: {
      provider: 'nous',
      model: HERMES_MODEL,
      cases: 96,
      max_attempts_per_case: 1,
      concurrency: 1,
      max_turns_per_case: MAX_HERMES_TURNS,
      max_hermes_invocations: 1344,
      max_upstream_requests: 1344,
      upstream_host: 'inference-api.nousresearch.com',
      max_cost_usd: 0,
      toolsets: [],
      safe_mode: true,
      configured_fallbacks: false,
      failure_action: 'retain; no retry',
    },
    data_scope: {
      sends: [
        'public problem text',
        'public diagram accessibility description',
        'public response options',
        'full visible student and tutor message history',
        'synthetic persona instructions and applicable misconception cue',
      ],
      excludes: ['learner identity', 'answer key', 'private solution or concept graph', 'tutor-only analytics'],
    },
    cases: Object.keys(CARTS).slice(0, 24).flatMap(question => ['normal', 'lazy', 'challenger', 'misconception'].map(persona => ({
      question,
      persona,
      cartridge_sha256: 'd'.repeat(64),
      max_attempts: 1,
    }))),
  };
  writeFileSync(authorizationPath, JSON.stringify(realAuthorization));
  const draftAuthorizationPath = join(authorizationDir, 'draft-not-runnable.json');
  writeFileSync(draftAuthorizationPath, JSON.stringify({ ...realAuthorization, status: 'DRAFT' }));
  assert.throws(() => claimHermesRunAuthorization({
    questionId: 's3q02', persona: 'normal', expectedRuntimeSha256: RUNTIME,
    expectedHarnessSha256: 'e'.repeat(64),
    expectedCartridgeSha256: 'd'.repeat(64), candidateSourceSha256: pin.source_sha256,
    outputPath: join(authorizationDir, 'draft-lesson.json'),
    authorizationPath: draftAuthorizationPath,
    now: () => new Date('2026-09-19T00:00:00.000Z'),
  }), /not ACTIVE/);
  checks += 1;
  const invalidAuthorizationPath = join(authorizationDir, 'invalid-limits.json');
  const invalidAuthorization = {
    ...realAuthorization,
    requested_limits: { ...realAuthorization.requested_limits, max_upstream_requests: 1343 },
  };
  writeFileSync(invalidAuthorizationPath, JSON.stringify(invalidAuthorization));
  assert.throws(() => claimHermesRunAuthorization({
    questionId: 's3q02', persona: 'normal', expectedRuntimeSha256: RUNTIME,
    expectedHarnessSha256: 'e'.repeat(64),
    expectedCartridgeSha256: 'd'.repeat(64), candidateSourceSha256: pin.source_sha256,
    outputPath: join(authorizationDir, 'invalid-limits-lesson.json'),
    authorizationPath: invalidAuthorizationPath,
    now: () => new Date('2026-09-19T00:00:00.000Z'),
  }), /requested limits do not match/);
  checks += 1;
  const realClaim = claimHermesRunAuthorization({
    questionId: 's3q02', persona: 'normal', expectedRuntimeSha256: RUNTIME,
    expectedHarnessSha256: 'e'.repeat(64),
    expectedCartridgeSha256: 'd'.repeat(64), candidateSourceSha256: pin.source_sha256,
    outputPath: join(authorizationDir, 'lesson.json'),
    authorizationPath, now: () => new Date('2026-09-19T00:00:00.000Z'),
  });
  equal(realClaim.claim.attempt, 1, 'first authorized attempt is claimed');
  equal(realClaim.requested_limits.max_upstream_requests, 1344, 'authorization receipt preserves the provider request cap');
  assert.throws(() => claimHermesRunAuthorization({
    questionId: 's3q02', persona: 'normal', expectedRuntimeSha256: RUNTIME,
    expectedHarnessSha256: 'e'.repeat(64),
    expectedCartridgeSha256: 'd'.repeat(64), candidateSourceSha256: pin.source_sha256,
    outputPath: join(authorizationDir, 'lesson-2.json'),
    authorizationPath, now: () => new Date('2026-09-19T00:01:00.000Z'),
  }), /attempt budget exhausted/);
  checks += 1;
  realAuthorization.decision = 'mutated after claim';
  writeFileSync(authorizationPath, JSON.stringify(realAuthorization));
  assert.throws(() => claimHermesRunAuthorization({
    questionId: 's3q02', persona: 'normal', expectedRuntimeSha256: RUNTIME,
    expectedHarnessSha256: 'e'.repeat(64),
    expectedCartridgeSha256: 'd'.repeat(64), candidateSourceSha256: pin.source_sha256,
    outputPath: join(authorizationDir, 'lesson-3.json'),
    authorizationPath, now: () => new Date('2026-09-19T00:02:00.000Z'),
  }), /manifest changed after its first claim/);
  checks += 1;

  const liveLockPath = join(testRoot, 'live.lock');
  const releaseLiveLock = acquireHermesRunLock(liveLockPath);
  assert.throws(() => acquireHermesRunLock(liveLockPath), /another Hermes lesson is active/);
  checks += 1;
  releaseLiveLock();
  equal(rmSync(liveLockPath, { force: true }), undefined, 'live-run lock releases cleanly');

  let interruptedRequestSeenResolve;
  const interruptedRequestSeen = new Promise(resolveSeen => { interruptedRequestSeenResolve = resolveSeen; });
  interruptedTestServer = createServer((request, _response) => {
    request.resume();
    request.once('end', interruptedRequestSeenResolve);
  });
  await new Promise((resolveListen, rejectListen) => {
    interruptedTestServer.once('error', rejectListen);
    interruptedTestServer.listen(0, '127.0.0.1', resolveListen);
  });
  const interruptedAddress = interruptedTestServer.address();
  interruptedTestMeter = await startNousRequestMeter({
    upstreamBaseUrl: `http://127.0.0.1:${interruptedAddress.port}/v1`,
    allowInsecureLoopbackUpstream: true,
  });
  const interruptedController = new AbortController();
  const interruptedBody = JSON.stringify({
    model: HERMES_STUDENT_MODEL,
    messages: [{ role: 'user', content: 'synthetic interrupted prompt' }],
  });
  const interruptedCall = fetch(`${interruptedTestMeter.baseUrl}/chat/completions`, {
    method: 'POST',
    headers: { authorization: 'Bearer interrupted-secret', 'content-type': 'application/json' },
    body: interruptedBody,
    signal: interruptedController.signal,
  }).catch(error => error);
  let interruptedWaitTimeout;
  await Promise.race([
    interruptedRequestSeen,
    new Promise((_resolve, reject) => {
      interruptedWaitTimeout = setTimeout(() => reject(new Error('loopback interruption fixture did not receive its request')), 2000);
    }),
  ]);
  clearTimeout(interruptedWaitTimeout);
  interruptedController.abort();
  await interruptedCall;
  const afterInterruptionRetry = await fetch(`${interruptedTestMeter.baseUrl}/chat/completions`, {
    method: 'POST',
    headers: { authorization: 'Bearer interrupted-secret', 'content-type': 'application/json' },
    body: interruptedBody,
  });
  equal(afterInterruptionRetry.status, 429, 'an interrupted inference remains charged against the one-request cap');
  await interruptedTestMeter.close();
  const interruptedSnapshot = interruptedTestMeter.snapshot();
  equal(interruptedSnapshot.upstream_requests_started, 1, 'interrupted inference is counted once');
  equal(interruptedSnapshot.upstream_outcome_unknown, 1, 'interrupted inference is retained as outcome-unknown');
  ok(!JSON.stringify(interruptedSnapshot).includes('interrupted prompt'), 'interruption counters do not retain prompt text');
  ok(!JSON.stringify(interruptedSnapshot).includes('interrupted-secret'), 'interruption counters do not retain credentials');

  const defaultAgentMeter = await startNousRequestMeter({ upstreamBaseUrl, allowInsecureLoopbackUpstream: true });
  const defaultAgentResponse = await new Promise((resolveResponse, rejectResponse) => {
    const request = httpRequest(`${defaultAgentMeter.baseUrl}/chat/completions`, {
      method: 'POST', headers: { authorization: 'Bearer direct-http-secret', 'content-type': 'application/json' },
    }, response => { response.resume(); response.once('end', () => resolveResponse(response.statusCode)); });
    request.once('error', rejectResponse);
    request.end(JSON.stringify({ model: HERMES_STUDENT_MODEL, messages: [{ role: 'user', content: 'synthetic default user-agent prompt' }] }));
  });
  equal(defaultAgentResponse, 503, 'missing client user-agent still reaches only the mock upstream');
  equal(localInferenceRequests.at(-1).userAgent, 'node', 'meter supplies honest Node user-agent when the client omits it');
  equal(localInferenceRequests.at(-1).authorization, 'Bearer direct-http-secret', 'default user-agent preserves authorization header');
  equal(JSON.parse(localInferenceRequests.at(-1).body).model, HERMES_STUDENT_MODEL, 'default user-agent preserves exact model');
  await defaultAgentMeter.close();

  const live = successfulFetch();
  const checkpoints = [];
  const outputPath = join(testRoot, 'lesson.json');
  const { record } = await runLesson({
    questionId: 's3q02',
    persona: 'steady',
    maxTurns: 1,
    outputPath,
    token: 'secret-token-must-not-be-saved',
    baseUrl: 'http://maestro.test',
    ollamaBaseUrl: 'http://ollama.test',
  }, {
    pin,
    expectedRuntimeSha256: RUNTIME,
    claimRunAuthorization,
    fetchImpl: live.fn,
    hermesOnce: fakeHermes(exactLearner),
    retryDelay: async () => {},
    onCheckpoint: snapshot => checkpoints.push(snapshot),
  });

  equal(record.status, 'completed', 'injected lesson completes');
  equal(record.run_authorization.approved_by, 'verify-hermes-harness', 'authorization receipt is preserved in the lesson');
  equal(authorizationClaims.length, 1, 'one authorization claim precedes the lesson');
  equal(record.state.active_step_id, null, 'an explicit completed active-step null must not revive the previous step');
  equal(record.persona, 'normal', 'steady alias maps to canonical normal');
  equal(record.persona_legacy_alias, 'steady', 'normal preserves steady legacy ID');
  equal(record.runtime_sha256, RUNTIME, 'top-level runtime hash is observed health hash');
  equal(record.maestro.model, MODEL, 'top-level Maestro model is observed');
  equal(record.maestro.model_digest, DIGEST, 'top-level model digest is observed');
  equal(record.maestro.reasoning_effort, null, 'unobservable reasoning setting remains explicit null');
  equal(record.model_identity.identity_matches, true, 'observable model identity matches');
  equal(record.model_identity.attested, false, 'unobservable request settings prevent full attestation');
  equal(record.model_identity.attestation_level, 'partial_identity', 'preflight names partial identity honestly');
  equal(record.maestro.tutor_profile, null, 'unobservable tutor profile remains explicit null');
  equal(record.maestro.auth.supplied, true, 'auth use is recorded without its value');
  equal(record.start.public_view.input_affordances[0].label, 'Hint', 'public options are preserved');
  assert.deepEqual(record.messages.map(message => message.role), ['tutor', 'learner', 'tutor']); checks += 1;
  equal(record.messages[0].content, 'Welcome.\nWhat should we do first?', 'real /api/start tutor opening is first');
  equal(record.turns[0].learner_generation.raw_stdout, exactLearner, 'raw generator stdout is lossless');
  equal(record.turns[0].submitted_message, exactLearner, 'submitted message is not line-truncated or quote-stripped');
  const studentHeaders = live.calls.find(call => call.url.endsWith('/api/chat')).options.headers;
  equal(studentHeaders['X-Maestro-Response-Plane'], 'student', 'test the actual Student UI teaching plane');
  equal(studentHeaders['X-Maestro-Test-Insights'], '1', 'diagnostics remain an independent flag');
  const oldPrimaryOverride = process.env.MAESTRO_LLM_PRIMARY;
  delete process.env.MAESTRO_LLM_PRIMARY;
  try {
    equal(isLlmPrimaryDelivery({ headers: Object.fromEntries(Object.entries(studentHeaders).map(([k, v]) => [k.toLowerCase(), v])) }), true,
      'recording diagnostics must not select the legacy teaching path');
    equal(isLlmPrimaryDelivery({ headers: { 'x-maestro-response-plane': 'test-insights' } }), false,
      'negative control reproduces the old wrong-plane error');
  } finally {
    if (oldPrimaryOverride === undefined) delete process.env.MAESTRO_LLM_PRIMARY;
    else process.env.MAESTRO_LLM_PRIMARY = oldPrimaryOverride;
  }
  equal(live.calls.find(call => call.url.endsWith('/api/chat')).body.message, exactLearner, 'HTTP body contains exact submitted message');
  equal(record.turns[0].chat_attempts.length, 2, 'recoverable 503 creates a second bounded attempt');

  const qualified503 = successfulFetch();
  const qualifiedResult = await runLesson({
    questionId: 's3q02', persona: 'normal', maxTurns: 1,
    outputPath: join(testRoot, 'qualified-recoverable-503.json'),
    baseUrl: 'http://maestro.test', ollamaBaseUrl: 'http://ollama.test',
  }, {
    pin, expectedRuntimeSha256: RUNTIME, claimRunAuthorization: input => ({
      manifest_path: 'injected-no-retry-authorization.json', manifest_sha256: 'f'.repeat(64),
      approved_by: 'verify-hermes-harness', decision: 'offline no-retry regression',
      expires_at: '2099-01-01T00:00:00.000Z',
      requested_limits: { failure_action: 'retain; no retry' },
      claim: { question: input.questionId, persona: input.persona, output_file: input.outputPath, attempt: 1, max_attempts: 1 },
    }),
    fetchImpl: qualified503.fn, hermesOnce: fakeHermes(exactLearner), retryDelay: async () => {},
  });
  equal(qualified503.calls.filter(call => call.url.endsWith('/api/chat')).length, 1, 'authorized recoverable 503 makes exactly one /api/chat request');
  equal(qualifiedResult.record.turns[0].chat_attempts.length, 1, 'authorized recoverable 503 has zero retries');
  equal(qualifiedResult.record.turns[0].status, 'runtime_failure', 'authorized recoverable 503 remains a Tutor runtime failure');
  equal(qualifiedResult.record.status, 'incomplete_with_errors', 'authorized recoverable 503 remains incomplete with errors');
  equal(qualifiedResult.record.completed, false, 'authorized recoverable 503 cannot complete the case');
  equal(qualifiedResult.record.messages.at(-1).role, 'tutor', 'provider failure never creates a learner-role error');
  equal(qualifiedResult.record.messages.at(-1).kind, 'runtime_error', 'provider failure is retained as Tutor runtime_error');
  equal(qualifiedResult.record.turns[0].chat_attempts[0].http_status, 503, 'authorized failure preserves observed 503');
  equal(qualifiedResult.record.turns[0].retries_after_recoverable_503, 0, 'authorized failure records zero retries');
  equal(record.turns[0].chat_attempts[0].http_status, 503, 'first retry attempt remains in evidence');
  equal(record.turns[0].chat_attempts[0].raw_body, JSON.stringify({ error: 'temporary', recoverable: true }), 'raw retry error is preserved');
  equal(record.turns[0].chat_attempts[1].http_status, 200, 'successful retry remains separately recorded');
  ok(checkpoints.some(snapshot => snapshot.checkpoint.stage === 'before:turn:1:chat:2'
    && snapshot.turns[0].chat_attempts[0].http_status === 503), '503 attempt is checkpointed before retry');
  ok(!readFileSync(outputPath, 'utf8').includes('secret-token-must-not-be-saved'), 'saved record contains no auth token');

  const openUntilComplete = successfulFetch({ allLitButOpen: true });
  const openUntilCompleteResult = await runLesson({
    questionId: 's3q02', persona: 'normal', maxTurns: 3,
    outputPath: join(testRoot, 'all-lit-session-open.json'),
    baseUrl: 'http://maestro.test', ollamaBaseUrl: 'http://ollama.test',
  }, { pin, expectedRuntimeSha256: RUNTIME, claimRunAuthorization, fetchImpl: openUntilComplete.fn,
    hermesOnce: fakeHermes(exactLearner), retryDelay: async () => {} });
  equal(openUntilCompleteResult.record.turns.length, 2, 'all-lit but explicitly open session continues until server completion');
  equal(openUntilCompleteResult.record.turns[0].state_after.all_lit, true, 'open-session case retains all nine lit concepts');
  equal(openUntilCompleteResult.record.turns[0].state_after.session_complete, false, 'all-lit status does not override explicit open session');
  equal(openUntilCompleteResult.record.completed, true, 'authoritative later session completion is accepted');

  const staysOpenAtCap = successfulFetch({ neverComplete: true });
  const staysOpenAtCapResult = await runLesson({
    questionId: 's3q02', persona: 'normal', maxTurns: MAX_HERMES_TURNS,
    outputPath: join(testRoot, 'all-lit-session-open-at-cap.json'),
    baseUrl: 'http://maestro.test', ollamaBaseUrl: 'http://ollama.test',
  }, { pin, expectedRuntimeSha256: RUNTIME, claimRunAuthorization, fetchImpl: staysOpenAtCap.fn,
    hermesOnce: fakeHermes(exactLearner), retryDelay: async () => {} });
  equal(staysOpenAtCapResult.record.turns.length, MAX_HERMES_TURNS, 'open session continues to the existing fourteen-turn cap');
  equal(staysOpenAtCapResult.record.state.lit_count, 9, 'turn cap preserves full graph counts');
  equal(staysOpenAtCapResult.record.state.session_complete, false, 'missing server completion remains explicitly incomplete');
  equal(staysOpenAtCapResult.record.completed, false, 'full graph counts cannot proxy session completion');

for (const [index, errorText] of [
  [1, cliProviderErrorText],
  [2, 'HTTP 403 — Attention Required! | Cloudflare — Ray a423f220daf9dfaf'],
]) {
  const errorFetch = successfulFetch();
  const result = await runLesson({
    questionId: 's3q02', persona: 'normal', maxTurns: 1,
    outputPath: join(testRoot, `provider-error-${index}.json`),
    baseUrl: 'http://maestro.test', ollamaBaseUrl: 'http://ollama.test',
  }, {
    pin,
    expectedRuntimeSha256: RUNTIME,
    claimRunAuthorization,
    fetchImpl: errorFetch.fn,
    hermesOnce: fakeHermes(errorText),
  });
  equal(result.record.status, 'incomplete_with_errors', `provider error ${index} is retained as an incomplete run`);
  equal(result.record.turns[0].status, 'simulator_failure', `provider error ${index} stops at student generation`);
  equal(result.record.turns[0].submitted_message, null, `provider error ${index} is not recorded as submitted student work`);
  equal(errorFetch.calls.some(call => call.url.endsWith('/api/chat')), false,
    `provider error ${index} sends no learner message to MAESTRO`);
}

  const mismatchFetch = successfulFetch({ wrongModel: true });
  let mismatchHermesCalls = 0;
  const mismatch = await runLesson({
    questionId: 's3q02', persona: 'lazy', maxTurns: 1, outputPath: join(testRoot, 'mismatch.json'),
    baseUrl: 'http://maestro.test', ollamaBaseUrl: 'http://ollama.test',
  }, {
    pin,
    expectedRuntimeSha256: RUNTIME,
    claimRunAuthorization,
    fetchImpl: mismatchFetch.fn,
    hermesOnce: () => { mismatchHermesCalls += 1; return fakeHermes('no')(); },
  });
  equal(mismatch.record.status, 'aborted_preflight', 'model mismatch aborts before lesson');
  equal(mismatchHermesCalls, 0, 'model mismatch makes no learner-provider call');
  equal(mismatchFetch.calls.some(call => call.url.endsWith('/api/start')), false, 'model mismatch makes no /api/start call');
  ok(mismatch.record.preflight.failure_reasons.some(reason => reason.startsWith('model:')), 'model mismatch is explicit');

  for (const [settings, shouldMatch] of [
    [{ provider: 'ollama', model: MODEL, tutor_profile: 'local', reasoning_effort: 'none' }, true],
    [{ provider: 'ollama', model: MODEL, tutor_profile: 'local', reasoning_effort: 'high' }, false],
    [{ provider: 'ollama', model: MODEL, tutor_profile: 'production', reasoning_effort: 'none' }, false],
  ]) {
    const configured = successfulFetch({ configuration: settings });
    const result = await runLesson({ questionId: 's3q02', persona: 'normal', maxTurns: 1,
      outputPath: join(testRoot, `settings-${settings.tutor_profile}-${settings.reasoning_effort}.json`),
      baseUrl: 'http://maestro.test', ollamaBaseUrl: 'http://ollama.test',
    }, { pin, expectedRuntimeSha256: RUNTIME, claimRunAuthorization, fetchImpl: configured.fn,
      hermesOnce: fakeHermes(exactLearner), retryDelay: async () => {} });
    equal(result.record.model_identity.configuration_attested, shouldMatch, 'resolved request configuration matches only the pin');
    equal(configured.calls.some(call => call.url.endsWith('/api/start')), shouldMatch,
      'wrong request configuration must stop before creating a lesson');
  }

  const interruptFetch = successfulFetch();
  const interruptPath = join(testRoot, 'interrupt.json');
  await assert.rejects(
    runLesson({
      questionId: 's3q02', persona: 'normal', maxTurns: 1, outputPath: interruptPath,
      baseUrl: 'http://maestro.test', ollamaBaseUrl: 'http://ollama.test',
    }, {
      pin,
      expectedRuntimeSha256: RUNTIME,
      claimRunAuthorization,
      fetchImpl: interruptFetch.fn,
      hermesOnce: fakeHermes(exactLearner),
      onCheckpoint: snapshot => {
        if (snapshot.checkpoint.stage === 'before:turn:1:chat:1') throw new Error('simulated interruption');
      },
    }),
    /simulated interruption/,
  );
  checks += 1;
  const interrupted = JSON.parse(readFileSync(interruptPath, 'utf8'));
  equal(interrupted.active_external_call.status, 'pending', 'interruption leaves the external call marked pending');
  equal(interrupted.messages.at(-1).role, 'learner', 'learner input survives interruption before chat');
  equal(interrupted.turns[0].submitted_message, exactLearner, 'exact input survives interruption checkpoint');

  let liveAssessmentBlocked = false;
  try {
    await assessLesson({ lessonFile: 'must-not-be-read.json' });
  } catch (error) {
    liveAssessmentBlocked = /Hermes assessment is disabled/.test(error.message);
  }
  ok(liveAssessmentBlocked, 'live Hermes review is blocked before file access or provider invocation');

  const mismatchedLessonPath = join(testRoot, 'source-mismatch-lesson.json');
  writeFileSync(mismatchedLessonPath, JSON.stringify({
    ...record,
    cartridge: { ...record.cartridge, sha256: '0'.repeat(64) },
  }));
  let assessorCalls = 0;
  const mismatchAssessment = await assessLesson({
    lessonFile: mismatchedLessonPath,
    outputPath: join(testRoot, 'source-mismatch-assessment.json'),
  }, {
    hermesOnce: () => { assessorCalls += 1; return fakeHermes('no')(); },
  });
  equal(mismatchAssessment.record.status, 'aborted_source_mismatch', 'assessor aborts on cartridge source mismatch');
  equal(assessorCalls, 0, 'source mismatch makes no assessor-provider call');

  const assessmentText = `CORRECT_MATHEMATICS: PASS — checked messages 1 and 3.
FAIR_RECOGNITION: PASS — message 2 was acknowledged.
USEFUL_EXPLANATION: NOT_EXERCISED — no correction was needed.
ADAPTATION: NOT_EXERCISED — no confusion occurred.
NO_REDUNDANT_DEMAND: PASS — no repeated request.
NO_FALSE_PRAISE: PASS — no unsupported praise.
COMPLETION_HONESTY: PASS — demonstrated work supports completion.
VERDICT: PASS
BLOCKING: NONE`;
  const validAssessment = await assessLesson({
    lessonFile: outputPath,
    outputPath: join(testRoot, 'assessment.json'),
  }, { hermesOnce: fakeHermes(assessmentText) });
  equal(validAssessment.record.status, 'complete', 'valid assessment completes');
  equal(validAssessment.record.verdict, 'PASS', 'verdict is assessor-produced uppercase PASS');
  equal(validAssessment.record.criteria.adaptation, 'NOT_EXERCISED', 'unobserved adaptation is not auto-passed');
  equal(validAssessment.record.assessor.fresh_session, true, 'assessment declares a fresh session');
  equal(validAssessment.record.assessor.given_expected_verdict, false, 'assessment is not seeded with a verdict');
  equal(validAssessment.record.transcript_sha256, createHash('sha256').update(readFileSync(outputPath)).digest('hex'), 'transcript file hash is exact');
  ok(/^[a-f0-9]{64}$/.test(validAssessment.record.verdict_artifact_sha256), 'verdict artifact has a SHA-256');
  equal(validAssessment.record.assessment_sha256, validAssessment.record.verdict_artifact_sha256, 'compatibility assessment hash aliases verdict artifact hash');

  const incompletePath = join(testRoot, 'incomplete-lesson.json');
  writeFileSync(incompletePath, JSON.stringify({ ...record, completed: false,
    turns: [{ ...record.turns[0], status: 'runtime_failure', http_status: 503 }] }));
  const incompleteAssessment = await assessLesson({ lessonFile: incompletePath,
    outputPath: join(testRoot, 'incomplete-assessment.json'),
  }, { hermesOnce: fakeHermes(assessmentText) });
  equal(incompleteAssessment.record.reported_verdict, 'PASS', 'generous assessor verdict preserved');
  equal(incompleteAssessment.record.verdict, 'FAIL', 'incomplete runtime failure cannot pass');
  ok(incompleteAssessment.record.acceptance_failures.includes('terminal_runtime_failure'), 'runtime veto is explicit');

  const inconsistentText = assessmentText
    .replace('CORRECT_MATHEMATICS: PASS', 'CORRECT_MATHEMATICS: FAIL')
    .replace('BLOCKING: NONE', 'BLOCKING: wrong mathematics');
  const inconsistent = await assessLesson({
    lessonFile: outputPath,
    outputPath: join(testRoot, 'inconsistent-assessment.json'),
  }, { hermesOnce: fakeHermes(inconsistentText) });
  equal(inconsistent.record.reported_verdict, 'PASS', 'inconsistent reported PASS remains auditable');
  equal(inconsistent.record.verdict, null, 'inconsistent PASS is not accepted');
  equal(inconsistent.record.status, 'invalid_assessment', 'inconsistent PASS is a failed assessment artifact');

  console.log(`Hermes harness verifier: ${checks}/${checks} checks passed`);
} finally {
  if (interruptedTestMeter) await interruptedTestMeter.close();
  if (interruptedTestServer?.listening) {
    interruptedTestServer.closeAllConnections?.();
    await new Promise(resolveClose => interruptedTestServer.close(() => resolveClose()));
  }
  if (requestTestServer?.listening) {
    requestTestServer.closeAllConnections?.();
    await new Promise(resolveClose => requestTestServer.close(() => resolveClose()));
  }
  const resolvedRoot = resolve(testRoot);
  if (resolvedRoot.startsWith(resolve(tmpdir())) && basename(resolvedRoot).startsWith('maestro-hermes-harness-')) {
    rmSync(resolvedRoot, { recursive: true, force: true });
  }
  const resolvedAuthorizationRoot = resolve(authorizationRoot);
  if (resolvedAuthorizationRoot.startsWith(resolve('tmp'))
    && basename(resolvedAuthorizationRoot).startsWith('maestro-hermes-authorization-')) {
    rmSync(resolvedAuthorizationRoot, { recursive: true, force: true });
  }
}
