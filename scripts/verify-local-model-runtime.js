#!/usr/bin/env node

import assert from 'node:assert/strict';
import http from 'node:http';
import net from 'node:net';
import { spawn } from 'node:child_process';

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

function stopChild(child) {
  return new Promise(resolve => {
    if (!child || child.exitCode !== null) return resolve();
    const timer = setTimeout(() => {
      if (child.exitCode === null) child.kill('SIGKILL');
      resolve();
    }, 1500);
    timer.unref();
    child.once('exit', () => {
      clearTimeout(timer);
      resolve();
    });
    child.kill('SIGTERM');
  });
}

async function waitForHealth(child, port) {
  let stderr = '';
  child.stderr.on('data', chunk => { stderr += chunk.toString(); });
  const deadline = Date.now() + 12000;
  while (Date.now() < deadline) {
    if (child.exitCode !== null) {
      throw new Error(`local model test server exited ${child.exitCode}: ${stderr.slice(-500)}`);
    }
    try {
      const response = await fetch(`http://127.0.0.1:${port}/api/health`);
      if (response.ok) return response.json();
    } catch {
      // Keep polling until the isolated server is ready.
    }
    await new Promise(resolve => setTimeout(resolve, 150));
  }
  throw new Error(`local model test server did not start: ${stderr.slice(-500)}`);
}

async function postJson(base, path, body) {
  const response = await fetch(`${base}${path}`, {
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
  const text = await response.text();
  if (!response.ok) throw new Error(`${path} -> ${response.status}: ${text}`);
  return JSON.parse(text);
}

const endpointPort = await freePort();
const maestroPort = await freePort();
const requestedModels = [];
const endpoint = http.createServer((req, res) => {
  if (req.method === 'POST' && req.url === '/v1/chat/completions') {
    let raw = '';
    req.setEncoding('utf8');
    req.on('data', chunk => { raw += chunk; });
    req.on('end', () => {
      try {
        const body = JSON.parse(raw || '{}');
        const system = String(body.messages?.[0]?.content || '');
        assert.match(system, /Return strict JSON only:\s*\{"selection_id"/i,
          'local endpoint received a free-form tutoring prompt instead of the authored selector contract');
        const ids = [...system.matchAll(/^([^\s:][^:]*):\s+"/gm)].map(match => match[1]);
        const selectionId = ids.find(id => id.includes('formula_explanation')) || ids[0];
        assert.ok(selectionId, 'local selector prompt contained no authored catalog IDs');
        requestedModels.push(body.model);
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({
          id: 'local-model-runtime-test',
          object: 'chat.completion',
          created: Math.floor(Date.now() / 1000),
          model: body.model,
          choices: [{
            index: 0,
            message: { role: 'assistant', content: JSON.stringify({ selection_id: selectionId }) },
            finish_reason: 'stop',
          }],
          usage: { prompt_tokens: 20, completion_tokens: 10, total_tokens: 30 },
        }));
      } catch (error) {
        res.writeHead(400, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: error.message }));
      }
    });
    return;
  }
  res.writeHead(404, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify({ error: 'not_found' }));
});

await new Promise((resolve, reject) => {
  endpoint.once('error', reject);
  endpoint.listen(endpointPort, '127.0.0.1', resolve);
});

let child;
try {
  child = spawn(process.execPath, ['server.js'], {
    cwd: process.cwd(),
    env: {
      ...process.env,
      PORT: String(maestroPort),
      DEFAULT_PROVIDER: 'ollama',
      OLLAMA_BASE_URL: `http://127.0.0.1:${endpointPort}`,
      OLLAMA_MODEL: '',
      MAESTRO_LOCAL_ENDPOINT_ASSUME_AVAILABLE: 'true',
      MAESTRO_LLM_PRIMARY: 'true',
      MAESTRO_STUDENT_OPENING: 'deterministic',
      MAESTRO_SESSION_INSIGHTS_ENABLED: 'false',
      MAESTRO_TUTOR_TOKEN: 'local-model-runtime-test-token',
      XAI_API_KEY: '',
      DEEPSEEK_API_KEY: '',
      OPENAI_API_KEY: '',
      OPENROUTER_API_KEY: '',
    },
    stdio: ['ignore', 'ignore', 'pipe'],
  });

  const health = await waitForHealth(child, maestroPort);
  assert.equal(health.provider, 'ollama');
  assert.equal(health.model, 'gemma3n:e2b');
  assert.equal(health.provider_label, 'Ollama (gemma3n:e2b)');
  assert.equal(health.llm_available, true);

  const base = `http://127.0.0.1:${maestroPort}`;
  const sessionId = `local-model-runtime-${Date.now()}`;
  await postJson(base, '/api/start', {
    cartridge_id: 's3q02',
    session_id: sessionId,
    resume: false,
  });
  await postJson(base, '/api/chat', {
    cartridge_id: 's3q02',
    session_id: sessionId,
    message: 'Why do we expand each square first?',
  });

  assert.ok(requestedModels.length >= 1, 'MAESTRO did not call the local OpenAI-compatible endpoint');
  assert.ok(requestedModels.every(model => model === 'gemma3n:e2b'));
  console.log('LOCAL MODEL RUNTIME: GREEN (new-install default gemma3n:e2b; OpenAI-compatible call verified)');
} finally {
  await stopChild(child);
  await new Promise(resolve => endpoint.close(resolve));
}
