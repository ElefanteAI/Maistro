#!/usr/bin/env node
/**
 * Integration regression for bounded source-selection recovery when a natural
 * help reply is rejected. Uses the real Express route and runChatTurn with an
 * isolated local OpenAI-compatible fixture; never calls a real model.
 */
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import http from 'node:http';
import net from 'node:net';
import { register } from 'node:module';
import { restoreQuestionThreads } from '../lib/session-analytics.js';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { isMainThread } from 'node:worker_threads';

const root = dirname(dirname(fileURLToPath(import.meta.url)));

// Test-only child loader: inject one local delivery rejection after the
// recovery source has been selected. Production modules remain untouched.
export async function load(url, context, nextLoad) {
  const result = await nextLoad(url, context);
  if (url.endsWith('/lib/authored-teaching-selection.js')) {
    const source = String(result.source);
    assert.ok(source.includes('export function buildAuthoredTeachingCatalog({'));
    return { ...result, source: source.replace(
      'export function buildAuthoredTeachingCatalog({',
      'function buildRealAuthoredTeachingCatalog({',
    ) + `
export function buildAuthoredTeachingCatalog(options) {
  const session = options?.session;
  if (session?.__naturalHelpIdenticalCatalog) {
    if (!session.__naturalHelpCatalogForMessage) {
      session.__naturalHelpCatalogForMessage = buildRealAuthoredTeachingCatalog(options);
    }
    return JSON.parse(JSON.stringify(session.__naturalHelpCatalogForMessage));
  }
  return buildRealAuthoredTeachingCatalog(options);
}
` };
  }
  if (!url.endsWith('/lib/session-orchestrator.js')) return result;
  const source = String(result.source);
  assert.ok(source.includes('function createFinalizeReply(ctx) {'));
  assert.ok(source.includes('export async function runChatTurn(ctx) {'));
  return { ...result, source: source.replace(
    'function createFinalizeReply(ctx) {',
    'function createRealFinalizeReply(ctx) {',
  ).replace(
    'export async function runChatTurn(ctx) {',
    'async function runRealChatTurn(ctx) {',
  ) + `
function createFinalizeReply(ctx) {
  const finalize = createRealFinalizeReply(ctx);
  let rejectSelectedOnce = ctx.req.headers['x-natural-help-fault'] === 'reject-selected-finalization';
  return async (reply, mode, options = {}) => {
    if (rejectSelectedOnce && options.pedagogy_source === 'authored_selection') {
      rejectSelectedOnce = false;
      throw new TutorReplyRejectedError(ctx.targetIdAtTurnStart, options);
    }
    return finalize(reply, mode, options);
  };
}
export async function runChatTurn(ctx) {
  const forceIdentical = ctx.req.headers['x-natural-help-identical-catalog'] === 'true';
  if (forceIdentical) ctx.session.__naturalHelpIdenticalCatalog = true;
  try {
    return await runRealChatTurn(ctx);
  } finally {
    if (forceIdentical) {
      delete ctx.session.__naturalHelpIdenticalCatalog;
      delete ctx.session.__naturalHelpCatalogForMessage;
    }
  }
}
` };
}
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
async function listen(server) {
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  return server.address().port;
}
async function freePort() {
  const server = net.createServer();
  const port = await listen(server);
  await new Promise(resolve => server.close(resolve));
  return port;
}
async function request(base, path, body, headers = {}) {
  const response = await fetch(base + path, {
    method: body === undefined ? 'GET' : 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Maestro-Response-Plane': 'student',
      'X-Maestro-Tutor-Profile': 'production', ...headers },
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(15000),
  });
  return { status: response.status, body: await response.json() };
}
function assertBoundRecoverySchema(call, currentMessage) {
  const format = call?.response_format;
  const schema = format?.json_schema?.schema;
  assert.equal(format?.type, 'json_schema', 'recovery must use the existing strict schema response contract');
  assert.equal(format?.json_schema?.strict, true);
  assert.ok(schema?.properties?.inquiry_scope?.enum?.includes('uncertain'));
  assert.deepEqual(schema?.properties?.learner_quote?.enum, [currentMessage],
    'quote authority must be limited to the exact current message');
  assert.ok(schema?.properties?.selection_id?.enum?.includes('__no_relevant_authored_support__'));
  assert.equal(schema?.additionalProperties, false);
}

async function main() {
  const storage = await mkdtemp(`${tmpdir()}\\maestro-natural-help-`);
  const requests = [];
  let scenario = null;
  const provider = http.createServer(async (req, res) => {
    if (req.method !== 'POST' || req.url !== '/v1/chat/completions') {
      res.writeHead(404).end(); return;
    }
    let raw = '';
    for await (const part of req) raw += part;
    const body = JSON.parse(raw);
    requests.push(body);
    const system = body.messages?.[0]?.content || '';
    let item;
    if (scenario?.failAll) {
      res.writeHead(503, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'isolated_provider_failure' }));
      return;
    }
    if (system.includes('Choose only from this authored English catalog:')) {
      item = scenario?.authoredSelection ?? scenario?.selection;
    } else if (system.includes('Permitted catalog:') || system.includes('Catalogue autorisé:')) {
      item = scenario?.selection;
    } else {
      item = scenario?.draft ?? 'this is deliberately not a bound reply';
    }
    if (typeof item !== 'string') item = JSON.stringify(item);
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ id: 'natural-help-fixture', object: 'chat.completion', model: body.model,
      choices: [{ index: 0, message: { role: 'assistant', content: item }, finish_reason: 'stop' }],
      usage: { prompt_tokens: 0, completion_tokens: 0, total_tokens: 0 } }));
  });
  const providerPort = await listen(provider);
  const port = await freePort();
  const base = `http://127.0.0.1:${port}`;
  const token = 'isolated-natural-help-tutor-token';
  const child = spawn(process.execPath, [fileURLToPath(import.meta.url), '--server'], {
    cwd: root,
    env: { ...process.env, PORT: String(port), MAESTRO_LLM_PRIMARY: 'true',
      MAESTRO_TUTOR_PROFILE: 'production', MAESTRO_PRODUCTION_FAIL_CLOSED: 'true',
      MAESTRO_STUDENT_OPENING: 'deterministic', MAESTRO_TUTOR_TOKEN: token,
      MAESTRO_SESSION_INSIGHTS_ENABLED: 'true', MAESTRO_SESSION_INSIGHT_DIR: storage,
      DEEPSEEK_API_KEY: 'test-natural-help-key', DEEPSEEK_MODEL: 'deepseek-v4-flash',
      DEEPSEEK_BASE_URL: `http://127.0.0.1:${providerPort}/v1`, DEEPSEEK_TIMEOUT_MS: '5000',
      OLLAMA_BASE_URL: `http://127.0.0.1:${providerPort}/local-model-disabled` },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let logs = '';
  child.stdout.on('data', chunk => { logs += chunk; });
  child.stderr.on('data', chunk => { logs += chunk; });
  const auth = { 'X-Maestro-Tutor-Token': token };
  const start = async (cartridge, id) => {
    const result = await request(base, '/api/start', { cartridge_id: cartridge, session_id: id, locale: 'en' });
    assert.equal(result.status, 200, JSON.stringify(result));
    return result.body;
  };
  const chat = (cartridge, id, message, learner_action = 'work', headers = {}) => request(base, '/api/chat', {
    cartridge_id: cartridge, session_id: id, locale: 'en', message, learner_action,
  }, headers);
  const snapshot = async (cartridge, id) => {
    const result = await request(base, `/api/session/export?session_id=${encodeURIComponent(id)}&cartridge_id=${cartridge}`,
      undefined, auth);
    assert.equal(result.status, 200, JSON.stringify(result));
    return result.body;
  };

  try {
    for (let attempt = 0; attempt < 120; attempt++) {
      assert.equal(child.exitCode, null, logs);
      try { if ((await request(base, '/api/health')).status === 200) break; } catch {}
      if (attempt === 119) throw new Error(`server did not become healthy: ${logs}`);
      await delay(50);
    }

    // Positive: rejected natural draft recovers through the existing Q1 mode
    // source catalog and carries its source receipt without graph credit.
    const q1 = 'natural-help-q1-recovery';
    await start('s3q01', q1);
    scenario = { selection: { inquiry_scope: 'current_own', learner_quote: 'I dont understand.',
      selection_id: 'concepts.checks_mode.recovery_scaffold' } };
    const q1Before = requests.length;
    const q1Result = await chat('s3q01', q1, 'I dont understand.');
    assert.equal(q1Result.status, 200, `${JSON.stringify(q1Result)}\n${logs}`);
    const q1RecoveryRequests = requests.slice(q1Before);
    assert.ok(q1RecoveryRequests.length >= 2 && q1RecoveryRequests.length <= 3,
      `expected rejected draft, at most one guard repair, and one selection recovery; response=${JSON.stringify(q1Result)}; calls=${q1RecoveryRequests.length}; logs=${logs}`);
    assert.equal(q1RecoveryRequests.filter(item => /Permitted catalog:/.test(item.messages?.[0]?.content || '')).length,
      1, 'expected exactly one bound source-selection recovery request');
    assertBoundRecoverySchema(q1RecoveryRequests.find(item => /Permitted catalog:/.test(item.messages?.[0]?.content || '')),
      'I dont understand.');
    assert.equal(q1Result.body.response, 'How many times do 14 and 15 each appear? Which has the greater frequency?');
    assert.doesNotMatch(q1Result.body.response, /Your question is still open|\[object Object\]/i);
    assert.equal(q1Result.body.lit_count, 0, 'delivered explanation must not grant mastery');
    const q1Snapshot = await snapshot('s3q01', q1);
    assert.equal(q1Snapshot.analytics.turns.student, 1, 'the recovered input must commit once');
    assert.ok((q1Snapshot.events || []).some(event => event.type === 'teaching_support'
      && event.authored_source_id === 'concepts.checks_mode.recovery_scaffold'),
    `missing Q1 authored-source receipt: ${JSON.stringify(q1Snapshot.events)}`);

    // Long natural-language help remains eligible under the same strict
    // binding; the selection token budget grows to fit the whole UTF-8 quote.
    const long = 'natural-help-long-message';
    await start('s3q01', long);
    const longMessage = `I dont understand. ${'This still confuses me. '.repeat(14)}`;
    scenario = { selection: { inquiry_scope: 'current_own', learner_quote: longMessage,
      selection_id: 'concepts.checks_mode.recovery_scaffold' } };
    const beforeLong = requests.length;
    const longResult = await chat('s3q01', long, longMessage);
    assert.equal(longResult.status, 200, `${JSON.stringify(longResult)}\n${logs}`);
    const longCalls = requests.slice(beforeLong);
    const longSelection = longCalls.find(item => /Permitted catalog:/.test(item.messages?.[0]?.content || ''));
    assert.ok(longSelection, 'long request did not reach bounded recovery selection');
    assertBoundRecoverySchema(longSelection, longMessage);
    assert.ok(longSelection.max_tokens > 160, 'selector output budget was not sized for the exact long quote');
    assert.equal(longResult.body.lit_count, 0);

    // Cross-cartridge transfer: use a different geometry lesson on the same
    // non-joint-turn recovery seam and preserve its owning concept provenance.
    const geometry = 'natural-help-s3q04-recovery';
    await start('s3q04', geometry);
    scenario = { selection: { inquiry_scope: 'current_own', learner_quote: "I don't understand.",
      selection_id: 'concepts.understands_goal.formula_explanation' } };
    const geometryBefore = requests.length;
    const geometryResult = await chat('s3q04', geometry, "I don't understand.");
    assert.equal(geometryResult.status, 200, `${JSON.stringify(geometryResult)}\n${logs}`);
    const geometryCalls = requests.slice(geometryBefore);
    assert.ok(geometryCalls.length >= 2 && geometryCalls.length <= 3, 'geometry recovery exceeded one selection');
    assert.equal(geometryCalls.filter(item => /Permitted catalog:/.test(item.messages?.[0]?.content || '')).length,
      1, 'expected one geometry source-selection request');
    assert.match(geometryResult.body.response, /Two right triangles share side BD = 48/);
    assert.equal(geometryResult.body.lit_count, 0);
    const geometrySnapshot = await snapshot('s3q04', geometry);
    assert.ok((geometrySnapshot.events || []).some(event => event.type === 'teaching_support'
      && event.authored_source_id === 'concepts.understands_goal.formula_explanation'),
    'missing cross-cartridge authored-source receipt');

    // A prior unsupported question remains the focus. A generic follow-up may
    // select only the no-support sentinel, never current-step material.
    const unsupported = 'natural-help-unsupported-followup';
    await start('s3q01', unsupported);
    scenario = { selection: { inquiry_scope: 'current_own', learner_quote: 'Can you explain the colors in this chart?',
      selection_id: '__no_relevant_authored_support__' } };
    const beforePriorCalls = requests.length;
    const prior = await chat('s3q01', unsupported, 'Can you explain the colors in this chart?');
    assert.equal(prior.status, 200, `${JSON.stringify(prior)}\n${logs}`);
    const priorCalls = requests.slice(beforePriorCalls);
    assert.equal(priorCalls.filter(item => /Permitted catalog:/.test(item.messages?.[0]?.content || '')).length,
      1, 'unsupported question should use one bounded source selection');
    assertBoundRecoverySchema(priorCalls.find(item => /Permitted catalog:/.test(item.messages?.[0]?.content || '')),
      'Can you explain the colors in this chart?');
    const priorSnapshot = await snapshot('s3q01', unsupported);
    assert.equal(priorSnapshot.open_concern_pending, true, 'unsupported question should remain pending');
    scenario = { selection: { inquiry_scope: 'uncertain', learner_quote: 'I dont understand.',
      selection_id: '__no_relevant_authored_support__' } };
    const beforeFollowupCalls = requests.length;
    const followup = await chat('s3q01', unsupported, 'I dont understand.');
    assert.equal(followup.status, 200, `${JSON.stringify(followup)}\n${logs}`);
    const followupRequests = requests.slice(beforeFollowupCalls);
    assert.ok(followupRequests.length >= 2 && followupRequests.length <= 3,
      'follow-up must have at most one guard repair and one recovery selection');
    assert.equal(followupRequests.filter(item => /Permitted catalog:/.test(item.messages?.[0]?.content || '')).length,
      1, 'follow-up must issue one bounded source selection');
    assertBoundRecoverySchema(followupRequests.find(item => /Permitted catalog:/.test(item.messages?.[0]?.content || '')),
      'I dont understand.');
    assert.ok(followupRequests.some(item => JSON.stringify(item.messages).includes('Can you explain the colors in this chart?')),
      'recovery prompt did not retain the exact prior question context');
    assert.doesNotMatch(followup.body.response, /mode is the value|most often/i,
      'recovery replaced the unsupported learner question with active-step help');
    assert.equal(followup.body.lit_count, 0);
    const afterFollowup = await snapshot('s3q01', unsupported);
    assert.equal(afterFollowup.open_concern_pending, true, 'generic follow-up must not resolve the prior question');
    const privateSession = JSON.parse(await readFile(join(storage,
      `s3q01__${unsupported}.json`), 'utf8'));
    assert.ok((privateSession.resume_state?.questionThreads?.threads || [])
      .some(item => item.origin?.question === 'Can you explain the colors in this chart?' && !item.confirmation),
    `the exact earlier question was not preserved in resumable state: ${JSON.stringify(privateSession.resume_state)}`);

    // A restricted authored selector can recover only when the ordinary
    // guarded catalog adds a new source. The child-only loader makes the two
    // catalogs identical for this turn; the orchestrator must stop without a
    // redundant second selection request.
    const identicalCatalog = 'natural-help-identical-catalog';
    await start('s3q01', identicalCatalog);
    scenario = { selection: { inquiry_scope: 'current_own',
      learner_quote: 'Can you explain the colors in this chart?',
      selection_id: '__no_relevant_authored_support__' } };
    const seedIdentical = await chat('s3q01', identicalCatalog, 'Can you explain the colors in this chart?');
    assert.equal(seedIdentical.status, 200, `${JSON.stringify(seedIdentical)}\n${logs}`);
    const beforeIdentical = requests.length;
    scenario = { authoredSelection: { selection_id: '__no_relevant_authored_support__' } };
    const identicalResult = await chat('s3q01', identicalCatalog, 'Tell me about the mode', 'work',
      { 'X-Natural-Help-Identical-Catalog': 'true' });
    assert.equal(identicalResult.status, 200, `${JSON.stringify(identicalResult)}\n${logs}`);
    const identicalCalls = requests.slice(beforeIdentical);
    assert.equal(identicalCalls.filter(item => /Choose only from this authored English catalog:/.test(
      item.messages?.[0]?.content || '')).length, 1,
    'expected exactly one restricted authored selection');
    assert.equal(identicalCalls.filter(item => /Permitted catalog:/.test(item.messages?.[0]?.content || '')).length,
      0, 'identical ordinary catalog triggered a redundant source-selection request');
    assert.equal(identicalResult.body.lit_count, 0);
    assert.equal((await snapshot('s3q01', identicalCatalog)).open_concern_pending, true,
      'identical-catalog rejection must preserve the unresolved concern');

    // Even when a fake model returns the previous turn's quote, validation
    // must reject it as authority for the current message.
    const wrongQuote = 'natural-help-wrong-prior-quote';
    await start('s3q01', wrongQuote);
    scenario = { selection: { inquiry_scope: 'current_own',
      learner_quote: 'Can you explain the colors in this chart?',
      selection_id: '__no_relevant_authored_support__' } };
    const beforeWrongQuote = requests.length;
    const wrongQuoteResult = await chat('s3q01', wrongQuote, 'Can you explain the colors in this chart?');
    assert.equal(wrongQuoteResult.status, 200, `${JSON.stringify(wrongQuoteResult)}\n${logs}`);
    scenario = { selection: { inquiry_scope: 'uncertain',
      learner_quote: 'Can you explain the colors in this chart?',
      selection_id: 'concepts.checks_mode.recovery_scaffold' } };
    const wrongQuoteFollowup = await chat('s3q01', wrongQuote, 'I dont understand.');
    assert.equal(wrongQuoteFollowup.status, 200, `${JSON.stringify(wrongQuoteFollowup)}\n${logs}`);
    const wrongQuoteCalls = requests.slice(beforeWrongQuote);
    const latestSelection = wrongQuoteCalls.filter(item => /Permitted catalog:/.test(item.messages?.[0]?.content || '')).at(-1);
    assertBoundRecoverySchema(latestSelection, 'I dont understand.');
    assert.doesNotMatch(wrongQuoteFollowup.body.response, /How many times do 14 and 15/,
      'a previous-turn quote authorized current-turn source delivery');
    assert.equal(wrongQuoteFollowup.body.lit_count, 0);

    // Illegal/stale catalog choice is contained without a third generation.
    const illegal = 'natural-help-illegal-selection';
    await start('s3q01', illegal);
    scenario = { selection: { inquiry_scope: 'current_own', learner_quote: 'I do not understand.',
      selection_id: 'concepts.identifies_answer.formula_explanation' } };
    const beforeIllegalCalls = requests.length;
    const illegalResult = await chat('s3q01', illegal, 'I do not understand.');
    assert.equal(illegalResult.status, 200, `${JSON.stringify(illegalResult)}\n${logs}`);
    const illegalCalls = requests.slice(beforeIllegalCalls);
    assert.ok(illegalCalls.length >= 2 && illegalCalls.length <= 3, 'illegal recovery selection retried');
    assert.equal(illegalCalls.filter(item => /Permitted catalog:/.test(item.messages?.[0]?.content || '')).length,
      1, 'illegal recovery selection recursed');
    assert.equal(illegalResult.body.lit_count, 0);
    assert.doesNotMatch(illegalResult.body.response, /correct answer|statement D is true/i);

    // Previously delivered support is not eligible as fresh recovery even if
    // the model selects its old catalog ID again.
    const stale = 'natural-help-stale-source';
    await start('s3q01', stale);
    const firstSupport = await chat('s3q01', stale, 'I do not understand how to find the mode.');
    assert.equal(firstSupport.status, 200, `${JSON.stringify(firstSupport)}\n${logs}`);
    const firstSupportEvents = (await snapshot('s3q01', stale)).events || [];
    assert.ok(firstSupportEvents.some(event => event.type === 'teaching_support'
      && event.authored_source_id === 'conversation_anchors.clarification_responses.mode'),
    'stale-source control did not deliver its initial source');
    scenario = { selection: { inquiry_scope: 'current_own', learner_quote: 'I dont understand.',
      selection_id: 'conversation_anchors.clarification_responses.mode' } };
    const beforeStaleCalls = requests.length;
    const staleResult = await chat('s3q01', stale, 'I dont understand.');
    assert.equal(staleResult.status, 200, `${JSON.stringify(staleResult)}\n${logs}`);
    const staleCalls = requests.slice(beforeStaleCalls);
    assert.ok(staleCalls.length >= 2 && staleCalls.length <= 3, 'stale source caused repeat generation');
    assert.equal(staleCalls.filter(item => /Permitted catalog:/.test(item.messages?.[0]?.content || '')).length,
      1, 'stale source selection caused recursive recovery');
    assert.equal(staleResult.body.lit_count, 0);
    assert.equal((await snapshot('s3q01', stale)).events.filter(event => event.turn === 2
      && event.type === 'teaching_support' && event.authored_source_id === 'conversation_anchors.clarification_responses.mode').length,
    0, 'already-delivered explanation was recycled');

    // If final local delivery rejects a valid selected source, the awaited
    // recovery boundary contains it once and leaves the graph unchanged.
    const finalReject = 'natural-help-local-finalize-rejection';
    await start('s3q01', finalReject);
    scenario = { selection: { inquiry_scope: 'current_own', learner_quote: 'I dont understand.',
      selection_id: 'concepts.checks_mode.recovery_scaffold' } };
    const beforeFinalReject = requests.length;
    const finalRejectResult = await chat('s3q01', finalReject, 'I dont understand.', 'work',
      { 'X-Natural-Help-Fault': 'reject-selected-finalization' });
    assert.equal(finalRejectResult.status, 200, `${JSON.stringify(finalRejectResult)}\n${logs}`);
    const finalRejectCalls = requests.slice(beforeFinalReject);
    assert.ok(finalRejectCalls.length >= 2 && finalRejectCalls.length <= 3);
    assert.equal(finalRejectCalls.filter(item => /Permitted catalog:/.test(item.messages?.[0]?.content || '')).length,
      1, 'local finalization rejection recursively selected another source');
    assert.equal(finalRejectResult.body.lit_count, 0);
    assert.equal((await snapshot('s3q01', finalReject)).analytics.turns.student, 1,
      'local finalization rejection committed the turn more than once');

    // Provider failure while making the original draft does not recurse into
    // source selection and does not publish partial graph progress.
    const exception = 'natural-help-provider-exception';
    await start('s3q01', exception);
    scenario = { failAll: true };
    const beforeExceptionCalls = requests.length;
    const exceptionResult = await chat('s3q01', exception, 'I do not understand.');
    assert.equal(exceptionResult.status, 200, `${JSON.stringify(exceptionResult)}\n${logs}`);
    const exceptionCalls = requests.slice(beforeExceptionCalls);
    assert.ok(exceptionCalls.length > 0 && exceptionCalls.length <= 4, 'unexpected provider retry count');
    assert.equal(exceptionCalls.filter(item => /Permitted catalog:/.test(item.messages?.[0]?.content || '')).length,
      0, 'provider exception recursively generated source-selection recovery');
    assert.equal(exceptionResult.body.lit_count, 0);
    assert.equal((await snapshot('s3q01', exception)).analytics.turns.student, 1,
      'provider exception must commit at most one contained turn');

    // Native reopen regression: this retained three-turn installed snapshot
    // has correctly bound interpretations and content hashes, while legacy
    // deliveries legitimately lack optional source-fact receipts.
    const retainedExport = JSON.parse(await readFile(join(root,
      'dist/tutor-evaluation-20261005-r3/evidence/english-session.json'), 'utf8'));
    const retainedCandidate = retainedExport.resume_state.questionThreads;
    assert.ok(retainedCandidate.threads.every(thread => thread.deliveries.every(delivery =>
      !Object.hasOwn(delivery, 'delivered_support_fact'))),
    'restart fixture no longer represents historical deliveries without source-fact receipts');
    const restored = { openConcernPending: retainedExport.open_concern_pending,
      analytics: { events: retainedExport.events } };
    assert.equal(restoreQuestionThreads(restored, retainedCandidate, null), true,
      'valid canonical question threads with older unreceipted deliveries were rejected');
    assert.deepEqual(restored.questionThreads, retainedCandidate,
      'restart changed canonical question, delivery, interpretation, or confirmation state');
    assert.ok(restored.questionThreads.threads.flatMap(thread => thread.deliveries)
      .every(delivery => delivery.delivered_support_fact === undefined),
    'restart invented source-fact certification for a legacy delivery');
    assert.equal(restored.openConcernPending, true, 'restart lost the unresolved concern');

    const tamperedCandidate = structuredClone(retainedCandidate);
    tamperedCandidate.threads[0].deliveries[0].delivered_support_fact = {
      schema: 'maestro.delivered-support-fact.v1', source_id: 'wrong.source', binding_sha256: '0'.repeat(64),
    };
    const tamperedRestore = { openConcernPending: retainedExport.open_concern_pending,
      analytics: { events: retainedExport.events } };
    assert.equal(restoreQuestionThreads(tamperedRestore, tamperedCandidate, null), true,
      'tampered candidate should fail closed through legacy containment');
    assert.equal(tamperedRestore.questionThreads.legacy_source_status, 'uncertified',
      'invalid present receipt was treated as certified');
    assert.deepEqual(tamperedRestore.questionThreads.legacy_source.invalid_question_threads,
      tamperedCandidate, 'malformed present source-fact receipt was not retained as rejected evidence');

    const record = { result: 'PASS', provider: 'local fake OpenAI-compatible HTTP fixture',
      external_calls: 0, cases: ['Q1 typo natural-help recovery with source receipt/no mastery',
        'long current-message quote remains bound with sufficient output budget',
        'S3Q04 geometry transfer with source receipt/no mastery', 'unsupported prior question plus generic follow-up preserves focus',
        'wrong previous-turn quote rejected', 'illegal owner and previously delivered source rejection',
        'identical restricted and ordinary catalogs do not issue redundant recovery selection',
        'provider exception does not recurse or double-commit',
        'local finalization rejection is awaited and contained once',
        'restart restores older canonical deliveries without receipts and rejects a tampered present receipt'],
      requests: requests.length };
    const evidenceDirectory = `${root}/build/natural-help-20261005`;
    await mkdir(evidenceDirectory, { recursive: true });
    await writeFile(`${evidenceDirectory}/focused-verifier.json`, `${JSON.stringify(record, null, 2)}\n`, 'utf8');
    console.log(`OPEN-CONCERN RECOVERY: GREEN (${record.cases.length} cases; ${record.requests} isolated provider requests)`);
  } finally {
    if (child.exitCode === null) {
      const stopped = once(child, 'exit'); child.kill(); await stopped;
    }
    provider.closeAllConnections();
    await new Promise(resolve => provider.close(resolve));
    await rm(storage, { recursive: true, force: true });
  }
}

if (isMainThread) {
  if (process.argv.includes('--server')) {
    register(import.meta.url, { parentURL: import.meta.url });
    await import('../server.js');
  } else {
    await main();
  }
}
