import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFile } from 'node:fs/promises';
import { runInNewContext } from 'node:vm';
import { randomBytes } from 'node:crypto';
import { AsyncLocalStorage } from 'node:async_hooks';

const root = new URL('../../../../../../../../', import.meta.url);
const serverText = await readFile(new URL('server.js', root), 'utf8');
const orchestratorText = await readFile(new URL('lib/session-orchestrator.js', root), 'utf8');
const adapterStart = serverText.indexOf('const tutorProviderDiagnosticContext = new AsyncLocalStorage();');
const adapterEnd = serverText.indexOf('\nfunction createCloudClient', adapterStart);
assert.ok(adapterStart >= 0 && adapterEnd > adapterStart, 'diagnostic adapter block exists');

function createAdapterHarness(enabled, fakeFetch, log = () => {}) {
  const sandbox = {
    AsyncLocalStorage,
    randomBytes,
    Buffer,
    process: { env: { MAESTRO_TRACE_TUTOR_PROVIDER_TURN: enabled ? 'true' : 'false' } },
    console: { info: log },
    fetch: fakeFetch,
  };
  runInNewContext(`${serverText.slice(adapterStart, adapterEnd)}
globalThis.__diagnosticApi = { tutorProviderDiagnosticContext, tutorProviderDiagnosticFetch, publishTutorProviderDiagnostic };`, sandbox);
  return sandbox.__diagnosticApi;
}

const requireFromWorkspace = createRequire(new URL('../../../../../../../../package.json', import.meta.url));
const OpenAI = requireFromWorkspace('openai');
const expectedReply = 'The square means multiplying the binomial by itself.';
const expectedResponse = JSON.stringify({
  id: 'chatcmpl-test', model: 'gemma-test',
  choices: [{ index: 0, finish_reason: 'stop', message: { role: 'assistant', content: expectedReply } }],
  usage: { prompt_tokens: 7, completion_tokens: 9, total_tokens: 16 },
});

async function runOne(enabled, message) {
  const calls = [];
  const fakeFetch = async (url, init) => {
    calls.push({ url: String(url), body: String(init.body) });
    await new Promise(resolve => setTimeout(resolve, 2));
    return new Response(expectedResponse, {
      status: 200,
      headers: { 'content-type': 'application/json', 'x-request-id': `req-${message}` },
    });
  };
  const adapter = createAdapterHarness(enabled, fakeFetch);
  const client = new OpenAI({
    apiKey: 'diagnostic-test-only', baseURL: 'https://provider.invalid/v1', maxRetries: 0,
    fetch: adapter.tutorProviderDiagnosticFetch('ollama'),
  });
  const run = async () => client.chat.completions.create({
    model: 'gemma-test', messages: [{ role: 'user', content: message }], max_tokens: 32,
  });
  const context = {
    trace_id: `trace-${message}`, session_ref: `session-${message}`, student_turn: 1,
    provider_calls: [], last_provider_call_id: null,
  };
  const completion = enabled
    ? await adapter.tutorProviderDiagnosticContext.run(context, run)
    : await run();
  return { calls, completion, context, adapter };
}

const off = await runOne(false, 'ordinary student question');
const on = await runOne(true, 'ordinary student question');
assert.equal(off.calls.length, 1);
assert.equal(on.calls.length, off.calls.length);
assert.deepEqual(on.calls, off.calls, 'diagnostic flag leaves serialized request bytes unchanged');
assert.deepEqual(
  { model: on.completion.model, choices: on.completion.choices, usage: on.completion.usage },
  { model: off.completion.model, choices: off.completion.choices, usage: off.completion.usage },
  'diagnostic flag leaves parsed provider reply unchanged',
);
assert.equal(on.context.provider_calls.length, 1);
assert.equal(on.context.provider_calls[0].request_body, on.calls[0].body,
  'capture equals actual SDK serialized request body');
assert.equal(on.context.provider_calls[0].response_body, expectedResponse,
  'capture equals original provider response body');
assert.equal(on.context.last_provider_call_id, on.context.provider_calls[0].call_id,
  'awaited SDK completion remains attached to its request-local call id');
assert.equal(Object.hasOwn(on.context.provider_calls[0], 'response_request_id'), false,
  'provider headers are excluded from diagnostic capture');
assert.equal(Object.keys(on.context.provider_calls[0]).some(key => key.includes('header')), false,
  'request and response headers are never captured');

const concurrentCalls = [];
const concurrentAdapter = createAdapterHarness(true, async (_url, init) => {
  const request = JSON.parse(String(init.body));
  const label = request.messages[0].content;
  concurrentCalls.push(label);
  await new Promise(resolve => setTimeout(resolve, label === 'session-a' ? 8 : 1));
  return new Response(expectedResponse, {
    status: 200,
    headers: { 'content-type': 'application/json', 'x-request-id': `req-${label}` },
  });
});
const concurrentClient = new OpenAI({
  apiKey: 'diagnostic-test-only', baseURL: 'https://provider.invalid/v1', maxRetries: 0,
  fetch: concurrentAdapter.tutorProviderDiagnosticFetch('ollama'),
});
const contexts = ['session-a', 'session-b'].map(label => ({
  trace_id: `trace-${label}`, session_ref: label, student_turn: 1, provider_calls: [], last_provider_call_id: null,
}));
await Promise.all(contexts.map((context, index) => concurrentAdapter.tutorProviderDiagnosticContext.run(
  context,
  () => concurrentClient.chat.completions.create({
    model: 'gemma-test', messages: [{ role: 'user', content: index === 0 ? 'session-a' : 'session-b' }], max_tokens: 32,
  }),
)));
assert.equal(concurrentCalls.length, 2);
for (const [index, context] of contexts.entries()) {
  assert.equal(context.provider_calls.length, 1, 'concurrent provider call stays in its request context');
  const expectedLabel = index === 0 ? 'session-a' : 'session-b';
  assert.equal(JSON.parse(context.provider_calls[0].request_body).messages[0].content, expectedLabel);
  assert.equal(context.last_provider_call_id, context.provider_calls[0].call_id);
  assert.equal(Object.hasOwn(context.provider_calls[0], 'response_request_id'), false);
}

const throwingLogAdapter = createAdapterHarness(true, async () => new Response(expectedResponse), () => {
  throw new Error('diagnostic logger unavailable');
});
assert.doesNotThrow(() => throwingLogAdapter.publishTutorProviderDiagnostic({
  trace_id: 'trace-write-failure', provider_calls: [{ call_id: 'call-1' }],
}, {}), 'diagnostic write failure is swallowed');

const cloneFailureResponse = { status: 200, headers: new Headers(), clone() { throw new Error('capture clone failed'); } };
const cloneFailureAdapter = createAdapterHarness(true, async () => cloneFailureResponse);
const cloneFailureContext = { trace_id: 'trace-clone-failure', provider_calls: [], last_provider_call_id: null };
const returnedResponse = await cloneFailureAdapter.tutorProviderDiagnosticContext.run(
  cloneFailureContext,
  () => cloneFailureAdapter.tutorProviderDiagnosticFetch('ollama')('https://provider.invalid/v1/chat/completions', {
    method: 'POST', body: '{"messages":[]}',
  }),
);
assert.equal(returnedResponse, cloneFailureResponse, 'capture failure preserves original response object');
assert.equal(cloneFailureContext.provider_calls[0].response_body_captured, false);

assert.ok(orchestratorText.includes("deps.noteTutorProviderCompletion?.(completion, 'tutor_chat')"));
assert.ok(orchestratorText.includes("deps.recordTutorDiagnosticDisposition?.({"));
assert.ok(orchestratorText.includes("final_delivery_check: 'accepted_for_emit'"));
assert.ok(serverText.includes('if (providerTrace) await tutorProviderDiagnosticContext.run(providerTrace, executeChatTurn)'));
assert.ok(serverText.includes("emittedReply = typeof emitted?.response === 'string' ? emitted.response : null"));
assert.ok(serverText.includes('selected_provider_call_id: providerTrace.selected_provider_call?.call_id || null'));
const preparePosition = orchestratorText.indexOf('prepareReplyWithRecovery(reply, mode, options, ctx)');
const dispositionPosition = orchestratorText.indexOf('deps.recordTutorDiagnosticDisposition?.({', preparePosition);
const emissionPosition = orchestratorText.indexOf('return emitTurnBundle({', dispositionPosition);
assert.ok(preparePosition >= 0 && dispositionPosition > preparePosition && emissionPosition > dispositionPosition,
  'observer records the filtered reply after preparation and before final bundle emission');
console.log(JSON.stringify({
  result: 'PASS',
  sdk_version: '4.104.0',
  checks: {
    off_on_request_bytes_identical: true,
    off_on_reply_and_usage_identical: true,
    exact_body_and_raw_response_captured: true,
    request_local_completion_call_id_correlated: true,
    concurrent_context_isolation: true,
    diagnostic_logging_failure_is_nonfatal: true,
    diagnostic_response_clone_failure_is_nonfatal: true,
    final_delivery_observer_order_structurally_verified: true,
  },
  provider_calls: { flag_off: off.calls.length, flag_on: on.calls.length, concurrent: concurrentCalls.length },
  real_provider_calls: 0,
}, null, 2));
