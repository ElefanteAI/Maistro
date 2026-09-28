#!/usr/bin/env node
import assert from 'node:assert/strict';
import http from 'node:http';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createGateway } from './development-factory-ollama-gateway.js';

const temp = mkdtempSync(join(tmpdir(), 'maestro-ollama-gateway-'));
let upstreamRequests = 0;
let mode = 'usage';
const upstream = http.createServer(async (req, res) => {
  if (req.url === '/api/tags') { res.writeHead(200, { 'content-type': 'application/json' }); res.end('{"models":[]}'); return; }
  upstreamRequests++;
  for await (const _chunk of req) { /* consume without retaining */ }
  if (mode === 'hang') return;
  res.writeHead(200, { 'content-type': 'application/json' });
  res.end(JSON.stringify(mode === 'usage' ? { choices: [{ message: { content: 'synthetic' } },], usage: { prompt_tokens: 7, completion_tokens: 3, total_tokens: 10 } } : { choices: [{ message: { content: 'synthetic' } }] }));
});

function listen(server) { return new Promise((resolve, reject) => { server.once('error', reject); server.listen(0, '127.0.0.1', () => resolve(server.address().port)); }); }
function close(server) { return new Promise(resolve => server.close(() => resolve())); }
async function request(base, path, { method = 'GET', body } = {}) {
  const response = await fetch(`${base}${path}`, { method, headers: body ? { 'content-type': 'application/json' } : {}, body });
  return { status: response.status, body: await response.json() };
}
function readState(path) { return JSON.parse(readFileSync(path, 'utf8')); }

try {
  const upPort = await listen(upstream);
  const stateFile = join(temp, 'usage.json');
  const { server: gateway } = createGateway({ host: '127.0.0.1', port: 1, maxCalls: 3,
    upstream: `http://127.0.0.1:${upPort}`, stateFile });
  const gatePort = await listen(gateway);
  const base = `http://127.0.0.1:${gatePort}`;

  const health = await request(base, '/api/tags');
  assert.equal(health.status, 200, 'Ollama metadata health route forwarded');
  const ok = await request(base, '/v1/chat/completions', { method: 'POST', body: JSON.stringify({ model: 'mock', messages: [{ role: 'user', content: 'private prompt sentinel' }] }) });
  assert.equal(ok.status, 200, 'model route forwarded');
  assert.equal(readState(stateFile).calls[0].status, 'completed');
  assert.deepEqual(readState(stateFile).calls[0].usage, { prompt_tokens: 7, completion_tokens: 3, total_tokens: 10 });
  assert.equal(JSON.stringify(readState(stateFile)).includes('private prompt sentinel'), false, 'state excludes prompt text');

  mode = 'missing';
  const missing = await request(base, '/v1/chat/completions', { method: 'POST', body: '{}' });
  assert.equal(missing.status, 200);
  assert.equal(readState(stateFile).calls[1].usage_status, 'unknown', 'missing usage remains explicitly uncertain');
  const unsupported = await request(base, '/api/generate', { method: 'POST', body: '{}' });
  assert.equal(unsupported.status, 404, 'unsupported Ollama route rejected');
  assert.equal(upstreamRequests, 2, 'unsupported route was never forwarded');

  mode = 'hang';
  const pending = fetch(`${base}/v1/chat/completions`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' }).catch(() => null);
  for (let i = 0; i < 50 && readState(stateFile).calls.length < 3; i++) await new Promise(resolve => setTimeout(resolve, 10));
  const inflight = readState(stateFile).calls[2];
  assert.equal(inflight.status, 'in_flight', 'reservation is atomically visible before forwarding completes');
  assert.equal(inflight.usage_status, 'pending');
  const over = await request(base, '/v1/chat/completions', { method: 'POST', body: '{}' });
  assert.equal(over.status, 429, 'call beyond ceiling denied');
  assert.equal(readState(stateFile).calls.length, 3, 'denied attempt does not consume or add a reservation');
  upstream.closeAllConnections();
  await pending;
  await close(upstream);
  assert.equal(readState(stateFile).calls.length, 3, 'interrupted request reservation retained');
  assert.equal(readState(stateFile).calls[2].status, 'failed_or_interrupted', 'failed call retained with uncertain usage');
  await close(gateway);

  let rejected = false;
  try { createGateway({ host: '0.0.0.0', upstream: 'http://127.0.0.1:11434', stateFile }); } catch (e) { rejected = /loopback/.test(e.message); }
  assert.equal(rejected, true, 'non-loopback bind rejected');
  rejected = false;
  try { createGateway({ host: '127.0.0.1', upstream: 'https://example.com', stateFile }); } catch (e) { rejected = /loopback HTTP/.test(e.message); }
  assert.equal(rejected, true, 'non-loopback upstream rejected');
  console.log('PASS R1-05 Ollama gateway: forwarding, usage accounting, missing-usage uncertainty, unsupported route, pre-forward atomic reservation, over-limit denial, interrupted-call retention, loopback constraints, payload-free state.');
  console.log(`synthetic_upstream_calls=${upstreamRequests}; gateway_model_reservations=3; live_provider_calls=0`);
} finally {
  try { await close(upstream); } catch { /* already closed */ }
  rmSync(temp, { recursive: true, force: true });
}
