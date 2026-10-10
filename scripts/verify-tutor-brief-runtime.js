#!/usr/bin/env node
/** Runtime gate for bank-wide authored teaching selection. */
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import http from 'node:http';
import net from 'node:net';
import { readFileSync } from 'node:fs';

function freePort() {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      server.close(error => error ? reject(error) : resolve(port));
    });
  });
}

async function readJsonBody(req) {
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  return JSON.parse(Buffer.concat(chunks).toString('utf8'));
}

async function startFakeProvider(port, requests, selectionPolicy) {
  const server = http.createServer(async (req, res) => {
    if (req.method !== 'POST' || !req.url.endsWith('/chat/completions')) {
      res.writeHead(404, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'not_found' }));
      return;
    }
    try {
      const body = await readJsonBody(req);
      for (const message of body.messages || []) {
        assert.deepEqual(Object.keys(message).sort(), ['content', 'role'], 'private selector metadata reached provider');
      }
      const system = String(body.messages?.[0]?.content || '');
      assert.match(system, /Return strict JSON only:\s*\{"selection_id"/i, 'provider received a free-form tutoring prompt');
      const ids = [...system.matchAll(/^([^\s:]+) \[kind=[^\]]+\]:\s+"/gm)].map(match => match[1]);
      const selectionId = selectionPolicy.forcedId || ids.find(id => id.includes('recovery_scaffold')) || ids[0];
      assert.ok(selectionId, 'selector prompt contained no authored catalog IDs');
      requests.push(body);
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({
        id: 'fake-deepseek-selector', object: 'chat.completion', created: Math.floor(Date.now() / 1000),
        model: body.model || 'deepseek-v4-flash',
        choices: [{ index: 0, message: { role: 'assistant', content: JSON.stringify({ selection_id: selectionId }) }, finish_reason: 'stop' }],
        usage: { prompt_tokens: 120, completion_tokens: 12, total_tokens: 132 },
      }));
    } catch (error) {
      res.writeHead(500, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: error.message }));
    }
  });
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, '127.0.0.1', resolve);
  });
  return server;
}

function waitForServer(child, port) {
  let stdout = '', stderr = '';
  child.stdout.on('data', chunk => { stdout += chunk.toString(); });
  child.stderr.on('data', chunk => { stderr += chunk.toString(); });
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(() => {
      clearInterval(interval);
      reject(new Error(`server_start_timeout stdout=${stdout.slice(-500)} stderr=${stderr.slice(-500)}`));
    }, 12000);
    const interval = setInterval(async () => {
      try {
        const response = await fetch(`http://127.0.0.1:${port}/api/health`);
        if (response.ok) { clearTimeout(timeout); clearInterval(interval); resolve(); }
      } catch {}
    }, 250);
    child.once('exit', code => {
      clearTimeout(timeout); clearInterval(interval);
      reject(new Error(`server_exited_${code} stdout=${stdout.slice(-500)} stderr=${stderr.slice(-500)}`));
    });
  });
}

async function postJson(base, path, body) {
  const response = await fetch(`${base}${path}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json', 'Accept-Language': 'en',
      'X-Maestro-Response-Plane': 'student', 'X-Maestro-Tutor-Profile': 'production',
      'X-Maestro-Test-Insights': '1',
    },
    body: JSON.stringify(body),
  });
  const text = await response.text();
  const json = text ? JSON.parse(text) : {};
  if (!response.ok) throw new Error(`${path} -> ${response.status}: ${text}`);
  return json;
}

function stopChild(child) {
  return new Promise(resolve => {
    if (!child || child.exitCode !== null) return resolve();
    const timeout = setTimeout(resolve, 1500);
    child.once('exit', () => { clearTimeout(timeout); resolve(); });
    child.kill('SIGTERM');
  });
}


async function main() {
  const providerPort = await freePort();
  const maestroPort = await freePort();
  const providerRequests = [];
  const selectionPolicy = { forcedId: null };
  const fakeProvider = await startFakeProvider(providerPort, providerRequests, selectionPolicy);
  let child;
  try {
    child = spawn(process.execPath, ['server.js'], {
      cwd: process.cwd(),
      env: {
        ...process.env,
        PORT: String(maestroPort),
        MAESTRO_TUTOR_BRIEF: 'on',
        MAESTRO_LLM_PRIMARY: 'true',
        MAESTRO_STUDENT_OPENING: 'deterministic',
        MAESTRO_TUTOR_PROFILE: 'production',
        MAESTRO_PRODUCTION_FAIL_CLOSED: 'true',
        MAESTRO_TUTOR_TOKEN: 'runtime-selector-token',
        MAESTRO_SESSION_INSIGHTS_ENABLED: 'false',
        DEEPSEEK_API_KEY: 'test-deepseek-key-12345',
        DEEPSEEK_MODEL: 'deepseek-v4-flash',
        DEEPSEEK_BASE_URL: `http://127.0.0.1:${providerPort}/v1`,
        DEEPSEEK_TIMEOUT_MS: '5000',
        DEFAULT_PROVIDER: 'deepseek',
      },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    await waitForServer(child, maestroPort);
    const base = `http://127.0.0.1:${maestroPort}`;
    const s3q02 = JSON.parse(readFileSync('data/cartridges/sec3/s3q02_polynomial_expansion.json', 'utf8'));
    // The former product_then_square route teaching was replaced by the
    // verified_expansion route; authored scaffolds now own this concern.
    const authoredScaffold = s3q02.concepts.expands_first_square.recovery_scaffold.en;

    const sessionId = `authored-selection-${Date.now()}`;
    await postJson(base, '/api/start', { cartridge_id: 's3q02', session_id: sessionId, resume: false });
    const response = await postJson(base, '/api/chat', {
      cartridge_id: 's3q02', session_id: sessionId, message: 'Why do we expand each square first?',
      learner_action: 'help',
    });
    assert.equal(response.pedagogy_source, 'authored_selection');
    assert.equal(response.mode, 'clarification');
    assert.equal(response.response, authoredScaffold);
    assert.match(response.response, /A square is a repeated product of the whole bracket/);
    assert.equal(response.lit_count, 0, 'authored teaching is not learner evidence');
    assert.equal(providerRequests.length, 1, 'one selector call picks the authored reply');
    const request = providerRequests[0];
    assert.equal(request.response_format.type, 'json_schema');
    assert.equal(request.response_format.json_schema.name, 'authored_teaching_selection');
    assert.equal(request.response_format.json_schema.strict, true);
    const selectorEnum = request.response_format.json_schema.schema.properties.selection_id.enum;
    assert.ok(selectorEnum.includes('concepts.expands_first_square.recovery_scaffold'),
      'selector enum must offer the authored scaffold');
    assert.ok(selectorEnum.includes('__no_relevant_authored_support__'),
      'selector enum must offer the explicit no-support option');
    assert.equal(request.response_format.json_schema.schema.additionalProperties, false);
    assert.equal(request.max_tokens, 360);
    assert.match(request.messages[0].content, /Choose only from this authored English catalog:/);
    assert.match(request.messages[0].content, /concepts\.expands_first_square\.recovery_scaffold \[kind=/);
    assert.doesNotMatch(request.messages[0].content, /TUTOR BRIEF \(hidden from student\)|Response contract:/);
    assert.doesNotMatch(JSON.stringify(response), /selection_id|authoredSourceId|authoredSupportConceptId/);

    const selectorSessionId = `authored-work-${Date.now()}`;
    await postJson(base, '/api/start', { cartridge_id: 's3q02', session_id: selectorSessionId, resume: false });
    const workReply = await postJson(base, '/api/chat', {
      cartridge_id: 's3q02', session_id: selectorSessionId, message: 'I can expand the two squares separately, then multiply the trinomials.',
      learner_action: 'work',
    });
    assert.equal(workReply.pedagogy_source, 'authored_selection');
    assert.equal(workReply.mode, 'clarification');
    assert.equal(workReply.response, authoredScaffold);
    assert.equal(providerRequests.length, 1, 'a directly matched authored scaffold needs no selector call');
    assert.doesNotMatch(JSON.stringify(workReply), /selection_id|authoredSourceId|authoredSupportConceptId/);

    const signSessionId = `authored-sign-${Date.now()}`;
    await postJson(base, '/api/start', { cartridge_id: 's3q02', session_id: signSessionId, resume: false });
    const signReply = await postJson(base, '/api/chat', {
      cartridge_id: 's3q02', session_id: signSessionId,
      message: 'Can you check my sign? I wrote −8x × (−12x) = −96x².',
      learner_action: 'help',
    });
    assert.equal(signReply.pedagogy_source, 'authored_selection');
    assert.equal(signReply.response, authoredScaffold);
    assert.ok(signReply.concept_states, 'authored reply carries concept states');
    assert.notEqual(signReply.concept_states.distributes_negative_term, 'LIT',
      'source correction is not proof of the learner’s sign handling');
    assert.doesNotMatch(JSON.stringify(signReply), /selection_id|authoredSourceId|authoredSupportConceptId/);

    selectionPolicy.forcedId = 'conversation_anchors.clarification_responses.sign_errors';
    const forcedSessionId = `authored-off-topic-${Date.now()}`;
    await postJson(base, '/api/start', { cartridge_id: 's3q02', session_id: forcedSessionId, resume: false });
    const forced = await postJson(base, '/api/chat', {
      cartridge_id: 's3q02', session_id: forcedSessionId,
      message: 'Can you check my sign? I wrote −8x × (−12x) = −96x².',
      learner_action: 'help',
    });
    console.log('off-topic selector recovery:', JSON.stringify({ response: forced.response,
      source: forced.pedagogy_source, mode: forced.mode, guard_failures: forced.guard_failures,
      fake_calls: providerRequests.length }));
    assert.equal(forced.pedagogy_source, 'system_notice');
    assert.equal(forced.mode, 'guardrail');
    assert.equal(forced.response,
      'I cannot verify a source-backed response to this message right now. Please try again.',
      'an out-of-catalog selection must fail closed instead of delivering fabricated teaching');
    assert.ok(providerRequests.length >= 3, 'invalid fake selection must be attempted and rejected');
    for (const fakeRequest of providerRequests.slice(1)) {
      assert.doesNotMatch(fakeRequest.messages[0].content,
        /conversation_anchors\.clarification_responses\.sign_errors \[kind=/,
        'off-topic sign card must be absent from the current selector catalog');
    }
    assert.doesNotMatch(JSON.stringify(forced), /selection_id|authoredSourceId|authoredSupportConceptId/);

    console.log('verify-tutor-brief-runtime: PASS (authored route and selector runtime contract)');
  } finally {
    await stopChild(child);
    await new Promise(resolve => fakeProvider.close(resolve));
  }
}

main().catch(error => {
  console.error(error.message);
  process.exit(1);
});
