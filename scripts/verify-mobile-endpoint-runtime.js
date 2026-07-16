#!/usr/bin/env node

import assert from 'node:assert/strict';
import http from 'node:http';
import net from 'node:net';
import { spawn } from 'node:child_process';
import { assertLoopbackEndpoint, probeMobileEndpoint } from '../lib/mobile-endpoint-preflight.js';

function freePort() {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      server.close(() => resolve(port));
    });
  });
}

function stopChild(child) {
  return new Promise(resolve => {
    if (!child || child.killed) return resolve();
    child.once('exit', resolve);
    child.kill('SIGTERM');
    setTimeout(() => {
      if (!child.killed) child.kill('SIGKILL');
      resolve();
    }, 1500).unref();
  });
}

async function waitForHealth(child, port) {
  let stderr = '';
  child.stderr.on('data', chunk => { stderr += chunk.toString(); });
  const deadline = Date.now() + 12000;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(`http://127.0.0.1:${port}/api/health`);
      if (res.ok) return res.json();
    } catch {
      // Keep polling.
    }
    await new Promise(resolve => setTimeout(resolve, 150));
  }
  throw new Error(`mobile endpoint test server did not start: ${stderr.slice(-500)}`);
}

async function postJson(base, path, body) {
  const res = await fetch(`${base}${path}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Accept-Language': 'en',
      'X-Maestro-Response-Plane': 'student',
      'X-Maestro-Test-Insights': '1',
      'X-Maestro-Tutor-Profile': 'local',
    },
    body: JSON.stringify(body),
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`${path} -> ${res.status}: ${text}`);
  return JSON.parse(text);
}

const endpointPort = await freePort();
const maestroPort = await freePort();
let completionCalls = 0;
let tagsCalls = 0;
const endpoint = http.createServer((req, res) => {
  if (req.url === '/api/tags') {
    tagsCalls += 1;
    res.writeHead(404, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: 'not_implemented' }));
    return;
  }
  if (req.method === 'POST' && req.url === '/v1/chat/completions') {
    completionCalls += 1;
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({
      id: 'mobile-local-test',
      object: 'chat.completion',
      created: Math.floor(Date.now() / 1000),
      model: 'google/gemma-3n-E2B-it-litert-lm',
      choices: [{
        index: 0,
        message: { role: 'assistant', content: 'What mathematical line can you write for this part?' },
        finish_reason: 'stop',
      }],
    }));
    return;
  }
  res.writeHead(404, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify({ error: 'not_found' }));
});

await new Promise((resolve, reject) => {
  endpoint.once('error', reject);
  endpoint.listen(endpointPort, '127.0.0.1', resolve);
});

assert.equal(assertLoopbackEndpoint(`http://127.0.0.1:${endpointPort}/`), `http://127.0.0.1:${endpointPort}`);
assert.throws(() => assertLoopbackEndpoint('http://example.com:9999'), /loopback/);
const preflight = await probeMobileEndpoint({
  baseUrl: `http://127.0.0.1:${endpointPort}`,
  model: 'google/gemma-3n-E2B-it-litert-lm',
  platform: 'android',
});
assert.equal(preflight.ok, true);
assert.equal(preflight.openai_chat_completions, true);
assert.equal(preflight.ollama_inventory_required, false);

let child;
try {
  child = spawn(process.execPath, ['server.js'], {
    cwd: process.cwd(),
    env: {
      ...process.env,
      PORT: String(maestroPort),
      DEFAULT_PROVIDER: 'ollama',
      OLLAMA_BASE_URL: `http://127.0.0.1:${endpointPort}`,
      OLLAMA_MODEL: 'google/gemma-3n-E2B-it-litert-lm',
      MAESTRO_LOCAL_ENDPOINT_ASSUME_AVAILABLE: 'true',
      MAESTRO_LLM_PRIMARY: 'true',
      MAESTRO_STUDENT_OPENING: 'deterministic',
      MAESTRO_SESSION_INSIGHTS_ENABLED: 'false',
      MAESTRO_TUTOR_TOKEN: 'mobile-endpoint-runtime-token',
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  const health = await waitForHealth(child, maestroPort);
  assert.equal(health.provider, 'ollama');
  assert.equal(health.model, 'google/gemma-3n-E2B-it-litert-lm');
  assert.equal(health.llm_available, true);
  assert.equal(health.providerOllamaAvailable, true);
  assert.equal(health.local_endpoint_assumed_available, true);
  assert.equal(tagsCalls, 0, 'assumed mobile endpoint should not receive Ollama inventory probes');

  const base = `http://127.0.0.1:${maestroPort}`;
  const sessionId = `mobile-endpoint-${Date.now()}`;
  await postJson(base, '/api/start', {
    cartridge_id: 's3q01',
    session_id: sessionId,
    resume: false,
  });
  const chat = await postJson(base, '/api/chat', {
    cartridge_id: 's3q01',
    session_id: sessionId,
    message: 'check',
  });
  assert.ok(completionCalls >= 2, 'preflight plus MAESTRO did not call the generic OpenAI-compatible endpoint');
  assert.equal(chat.meta?.tutor_provider, 'ollama');
  assert.match(chat.response, /\?/);
  assert.equal(tagsCalls, 0, 'chat path should not require Ollama-specific inventory APIs');
  console.log('MOBILE OPENAI-COMPATIBLE ENDPOINT: GREEN (no Ollama /api/tags dependency)');
} finally {
  await stopChild(child);
  await new Promise(resolve => endpoint.close(resolve));
}
