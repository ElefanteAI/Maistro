#!/usr/bin/env node
/** Runtime gate for bank-wide authored teaching selection. */
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import http from 'node:http';
import net from 'node:net';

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

async function startFakeProvider(port, requests) {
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
      const ids = [...system.matchAll(/^([^\s:][^:]*):\s+"/gm)].map(match => match[1]);
      const selectionId = ids.find(id => id.includes('formula_explanation')) || ids[0];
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
  const fakeProvider = await startFakeProvider(providerPort, providerRequests);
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

    const sessionId = `authored-selection-${Date.now()}`;
    await postJson(base, '/api/start', { cartridge_id: 's3q02', session_id: sessionId, resume: false });
    const response = await postJson(base, '/api/chat', {
      cartridge_id: 's3q02', session_id: sessionId, message: 'Why do we expand each square first?',
    });
    assert.equal(response.pedagogy_source, 'authored_selection');
    assert.equal(response.mode, 'deepseek');
    assert.equal(response.response, '(4x − 1)² × (3x − 2)² can be handled in two stages:\n1. Expand (4x − 1)² into a trinomial\n2. Expand (3x − 2)² into a trinomial\n3. Multiply the two trinomials');
    assert.equal(providerRequests.length, 1, 'multiple authored candidates require one selector call');
    const request = providerRequests[0];
    assert.deepEqual(request.response_format, { type: 'json_object' });
    assert.equal(request.max_tokens, 96);
    assert.match(request.messages[0].content, /Select exactly one catalog id/);
    assert.match(request.messages[0].content, /concepts\.understands_strategy\.recovery_scaffold:/);
    assert.match(request.messages[0].content, /concepts\.understands_strategy\.formula_explanation:/);
    assert.doesNotMatch(request.messages[0].content, /TUTOR BRIEF \(hidden from student\)|Response contract:/);
    assert.doesNotMatch(JSON.stringify(response), /selection_id|authoredSourceId|authoredSupportConceptId/);

    const soleSessionId = `authored-single-${Date.now()}`;
    await postJson(base, '/api/start', { cartridge_id: 's3q02', session_id: soleSessionId, resume: false });
    const soleChoice = await postJson(base, '/api/chat', {
      cartridge_id: 's3q02', session_id: soleSessionId, message: 'Could I multiply the binomials first instead?',
    });
    assert.equal(soleChoice.pedagogy_source, 'authored_selection');
    assert.equal(soleChoice.mode, 'clarification');
    assert.equal(soleChoice.response, 'Either expand each squared binomial, multiply the resulting trinomials and collect like terms, or multiply the original binomials first and square that product using a²b² = (ab)². Follow the learner\'s valid route; neither order is compulsory.');
    assert.equal(providerRequests.length, 1, 'a sole eligible authored choice must skip model inference');
    assert.doesNotMatch(JSON.stringify(soleChoice), /selection_id|authoredSourceId|authoredSupportConceptId/);

    console.log('verify-tutor-brief-runtime: PASS (authored_selection runtime contract)');
  } finally {
    await stopChild(child);
    await new Promise(resolve => fakeProvider.close(resolve));
  }
}

main().catch(error => {
  console.error(error.message);
  process.exit(1);
});
