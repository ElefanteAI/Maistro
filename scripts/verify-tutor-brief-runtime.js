#!/usr/bin/env node
/**
 * Runtime gate for MAESTRO_TUTOR_BRIEF=on.
 *
 * Starts a fake DeepSeek-compatible chat endpoint and a real MAESTRO server on
 * isolated local ports. Verifies /api/chat reaches the LLM path and sends a
 * TutorBrief-enabled system prompt without using cloud or Ollama.
 */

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
      server.close(() => resolve(port));
    });
  });
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let body = '';
    req.setEncoding('utf8');
    req.on('data', (chunk) => { body += chunk; });
    req.on('end', () => {
      try {
        resolve(body ? JSON.parse(body) : {});
      } catch (err) {
        reject(err);
      }
    });
    req.on('error', reject);
  });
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
      requests.push(body);
      const systemPrompt = String(body.messages?.[0]?.content || '');
      const isGuardRepair = systemPrompt.includes('MAESTRO GUARD REPAIR:');
      const isS4Q17 = systemPrompt.includes('Question: s4q17');
      const content = isS4Q17 && !isGuardRepair
        ? 'Use cos(35\u00b0) = BC/86 to find BC. What value do you get?'
        : isGuardRepair
          ? 'Use sin(55\u00b0) = BC/86 for BC. What value do you get for BC?'
          : 'Good start. You are focusing on total surface area. For this step, what expression do you get when you multiply the base dimensions 2x and (x + 2)?';
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({
        id: 'fake-deepseek-chatcmpl',
        object: 'chat.completion',
        created: Math.floor(Date.now() / 1000),
        model: body.model || 'deepseek-v4-flash',
        choices: [{
          index: 0,
          message: {
            role: 'assistant',
            content,
          },
          finish_reason: 'stop',
        }],
        usage: {
          prompt_tokens: 120,
          completion_tokens: 32,
          total_tokens: 152,
        },
      }));
    } catch (err) {
      res.writeHead(500, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: err.message }));
    }
  });

  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, '127.0.0.1', resolve);
  });
  return server;
}

function waitForServer(child, port) {
  let stdout = '';
  let stderr = '';

  child.stdout.on('data', (chunk) => {
    stdout += chunk.toString();
  });
  child.stderr.on('data', (chunk) => {
    stderr += chunk.toString();
  });

  return new Promise((resolve, reject) => {
    const timeout = setTimeout(() => {
      reject(new Error(`server_start_timeout stdout=${stdout.slice(-500)} stderr=${stderr.slice(-500)}`));
    }, 12000);

    const interval = setInterval(async () => {
      try {
        const res = await fetch(`http://127.0.0.1:${port}/api/health`);
        if (res.ok) {
          clearTimeout(timeout);
          clearInterval(interval);
          resolve();
        }
      } catch {
        // Keep polling.
      }
    }, 250);

    child.once('exit', (code) => {
      clearTimeout(timeout);
      clearInterval(interval);
      reject(new Error(`server_exited_${code} stdout=${stdout.slice(-500)} stderr=${stderr.slice(-500)}`));
    });
  });
}

async function postJson(base, path, body) {
  const res = await fetch(`${base}${path}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Accept-Language': 'en',
      'X-Maestro-Response-Plane': 'student',
      'X-Maestro-Tutor-Profile': 'production',
      'X-Maestro-Test-Insights': '1',
    },
    body: JSON.stringify(body),
  });
  const text = await res.text();
  const json = text ? JSON.parse(text) : {};
  if (!res.ok) throw new Error(`${path} -> ${res.status}: ${text}`);
  return json;
}

function stopChild(child) {
  return new Promise((resolve) => {
    if (!child || child.killed) {
      resolve();
      return;
    }
    child.once('exit', resolve);
    child.kill('SIGTERM');
    setTimeout(() => {
      if (!child.killed) child.kill('SIGKILL');
      resolve();
    }, 1500).unref();
  });
}

async function main() {
  const providerPort = await freePort();
  const maestroPort = await freePort();
  const providerRequests = [];
  const fakeProvider = await startFakeProvider(providerPort, providerRequests);
  let child = null;

  try {
    child = spawn(process.execPath, ['server.js'], {
      cwd: process.cwd(),
      env: {
        ...process.env,
        PORT: String(maestroPort),
        MAESTRO_TUTOR_BRIEF: 'on',
        MAESTRO_LLM_PRIMARY: 'true',
        MAESTRO_AFFECT: 'on',
        MAESTRO_STUDENT_OPENING: 'deterministic',
        MAESTRO_TUTOR_PROFILE: 'production',
        MAESTRO_PRODUCTION_FAIL_CLOSED: 'true',
        MAESTRO_TUTOR_TOKEN: 'runtime-brief-token',
        MAESTRO_SESSION_INSIGHTS_ENABLED: 'false',
        DEEPSEEK_API_KEY: 'test-deepseek-key-12345',
        DEEPSEEK_MODEL: 'deepseek-v4-flash',
        DEEPSEEK_BASE_URL: `http://127.0.0.1:${providerPort}/v1`,
        DEEPSEEK_TIMEOUT_MS: '5000',
      },
      stdio: ['ignore', 'pipe', 'pipe'],
    });

    await waitForServer(child, maestroPort);
    const base = `http://127.0.0.1:${maestroPort}`;
    const sessionId = `brief-runtime-${Date.now()}`;

    const start = await postJson(base, '/api/start', {
      cartridge_id: 's3q05',
      session_id: sessionId,
      resume: false,
    });
    assert.equal(start.session_complete, false, 'start unexpectedly complete');

    const chat = await postJson(base, '/api/chat', {
      cartridge_id: 's3q05',
      session_id: sessionId,
      message: 'We need the total surface area.',
    });

    assert.equal(chat.pedagogy_source, 'validated_llm', 'chat did not use validated LLM path');
    assert.equal(chat.mode, 'deepseek', 'chat did not use fake DeepSeek provider');
    assert.match(String(chat.response || ''), /base dimensions 2x/i, 'unexpected fake provider response');
    assert.ok(providerRequests.length >= 1, 'fake provider did not receive chat request');

    const system = String(providerRequests.at(-1)?.messages?.[0]?.content || '');
    assert.match(system, /TUTOR BRIEF \(hidden from student\):/, 'system prompt missing TutorBrief block');
    assert.match(system, /Response contract:/, 'system prompt missing response contract');
    assert.match(system, /- Ask one question: yes/, 'system prompt missing one-question contract');
    assert.match(system, /- Max micro-moves: 1/, 'system prompt missing micro-move contract');
    assert.match(system, /- Plain math only: yes/, 'system prompt missing plain-math contract');
    assert.match(system, /- No final answer: yes/, 'system prompt missing no-final-answer contract');
    assert.match(system, /Active step:/, 'system prompt missing active step');
    assert.match(system, /Next operation:/, 'system prompt missing next operation');

    const repairSessionId = `brief-repair-${Date.now()}`;
    await postJson(base, '/api/start', {
      cartridge_id: 's4q17',
      session_id: repairSessionId,
      resume: false,
    });
    const beforeRepairCount = providerRequests.length;
    const repairChat = await postJson(base, '/api/chat', {
      cartridge_id: 's4q17',
      session_id: repairSessionId,
      message: 'DE and BC are parallel sides, and we need the height for the trapezoid area.',
    });

    assert.equal(repairChat.pedagogy_source, 'validated_llm', 'repair chat did not stay on validated LLM path');
    assert.equal(repairChat.mode, 'deepseek', 'repair chat did not use fake DeepSeek provider');
    assert.match(String(repairChat.response || ''), /sin\(55/i, 'guard-repaired response was not returned');
    assert.doesNotMatch(String(repairChat.response || ''), /cos\(35/i, 'guard-rejected response leaked');
    assert.ok(providerRequests.length >= beforeRepairCount + 2, 'guard repair did not make a second LLM call');
    const repairSystem = String(providerRequests.at(-1)?.messages?.[0]?.content || '');
    assert.match(repairSystem, /MAESTRO GUARD REPAIR:/, 'repair prompt missing guard repair block');
    assert.match(repairSystem, /diagram angle contradiction/, 'repair prompt missing guard reason');
    assert.doesNotMatch(repairSystem, /guard codes?|guard_reject/i, 'repair prompt exposed internal guard labels');
    assert.match(repairSystem, /ONLY ONE short Socratic question/, 'repair prompt missing compact one-question contract');
    assert.doesNotMatch(repairSystem, /TUTOR BRIEF \(hidden from student\):/, 'repair prompt should not repeat the full TutorBrief');
    assert.equal(providerRequests.at(-1)?.messages?.length, 2, 'repair request should contain only system plus current user message');
    assert.equal(providerRequests.at(-1)?.max_tokens, 120, 'repair request should use the bounded small-model token cap');

    const mismatchSessionId = `brief-numeric-mismatch-${Date.now()}`;
    await postJson(base, '/api/start', {
      cartridge_id: 's4q18',
      session_id: mismatchSessionId,
      resume: false,
    });
    const setup = await postJson(base, '/api/chat', {
      cartridge_id: 's4q18',
      session_id: mismatchSessionId,
      message: 'sin(70°) = 64 / JP, so JP = 64 / sin(70°) = 68.11 cm.',
    });
    assert.equal(setup.lit_count, 1, 's4q18 setup did not advance to the area step');
    const beforeMismatchCount = providerRequests.length;
    const mismatch = await postJson(base, '/api/chat', {
      cartridge_id: 's4q18',
      session_id: mismatchSessionId,
      message: 'Area(JNP) is 3401.6 square centimetres.',
    });
    assert.equal(mismatch.mode, 'misconception', 'numeric mismatch did not use the deterministic interceptor');
    assert.equal(mismatch.pedagogy_source, 'misconception', 'numeric mismatch source was not preserved');
    assert.equal(providerRequests.length, beforeMismatchCount, 'numeric mismatch incorrectly called the tutor LLM');
    assert.match(String(mismatch.response || ''), /745\.44|included angle|20°/i, 'numeric mismatch did not return active-step correction');

    console.log('verify-tutor-brief-runtime: PASS');
  } finally {
    await stopChild(child);
    await new Promise((resolve) => fakeProvider.close(resolve));
  }
}

main().catch((err) => {
  console.error(err.message);
  process.exit(1);
});
