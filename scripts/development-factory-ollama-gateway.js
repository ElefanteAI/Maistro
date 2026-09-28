#!/usr/bin/env node
// Diagnostic, loopback-only proxy for Ollama-compatible model requests.
// State intentionally contains counters and token usage only, never payloads.
import http from 'node:http';
import { randomUUID } from 'node:crypto';
import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';

function args(argv) {
  const out = { host: '127.0.0.1', port: 11435, maxCalls: 1,
    upstream: 'http://127.0.0.1:11434', stateFile: './ollama-gateway-usage.json' };
  for (let i = 0; i < argv.length; i++) {
    const key = argv[i];
    if (key === '--help') { console.log('usage: node scripts/development-factory-ollama-gateway.js [--port N] [--max-calls N] [--upstream http://127.0.0.1:11434] [--state-file PATH]'); process.exit(0); }
    if (!['--host', '--port', '--max-calls', '--upstream', '--state-file'].includes(key) || !argv[i + 1]) throw new Error(`unknown or missing option: ${key}`);
    const value = argv[++i];
    if (key === '--host') out.host = value;
    if (key === '--port') out.port = Number(value);
    if (key === '--max-calls') out.maxCalls = Number(value);
    if (key === '--upstream') out.upstream = value;
    if (key === '--state-file') out.stateFile = resolve(value);
  }
  if (!['127.0.0.1', '::1', 'localhost'].includes(out.host)) throw new Error('gateway host must be loopback');
  if (!Number.isInteger(out.port) || out.port < 1 || out.port > 65535) throw new Error('port must be 1..65535');
  if (!Number.isInteger(out.maxCalls) || out.maxCalls < 1) throw new Error('max-calls must be a positive integer');
  const url = new URL(out.upstream);
  if (url.protocol !== 'http:' || !['127.0.0.1', '::1', 'localhost'].includes(url.hostname) || url.username || url.password) throw new Error('upstream must be unauthenticated loopback HTTP');
  out.upstream = url;
  out.stateFile = resolve(out.stateFile);
  return out;
}

function loadState(file, maxCalls) {
  try {
    const parsed = JSON.parse(readFileSync(file, 'utf8'));
    if (parsed.schema !== 'maestro-ollama-gateway-usage-v1' || parsed.max_calls !== maxCalls || !Array.isArray(parsed.calls)) throw new Error('incompatible state file');
    return parsed;
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
    return { schema: 'maestro-ollama-gateway-usage-v1', max_calls: maxCalls, calls: [] };
  }
}

function saveState(file, state) {
  mkdirSync(dirname(file), { recursive: true });
  const temp = `${file}.${process.pid}.${randomUUID()}.tmp`;
  writeFileSync(temp, `${JSON.stringify(state, null, 2)}\n`, { flag: 'wx', mode: 0o600 });
  renameSync(temp, file);
}

function usageOf(value) {
  const usage = value?.usage;
  if (!usage || !Number.isFinite(usage.prompt_tokens) || !Number.isFinite(usage.completion_tokens)) return null;
  return { prompt_tokens: usage.prompt_tokens, completion_tokens: usage.completion_tokens,
    total_tokens: Number.isFinite(usage.total_tokens) ? usage.total_tokens : usage.prompt_tokens + usage.completion_tokens };
}

export function createGateway({ host = '127.0.0.1', port = 11435, maxCalls = 1,
  upstream = 'http://127.0.0.1:11434', stateFile = './ollama-gateway-usage.json' } = {}) {
  const config = args(['--host', host, '--port', String(port), '--max-calls', String(maxCalls), '--upstream', upstream, '--state-file', stateFile]);
  const state = loadState(config.stateFile, config.maxCalls);
  const send = (res, status, body) => { res.writeHead(status, { 'content-type': 'application/json; charset=utf-8' }); res.end(JSON.stringify(body)); };
  const server = http.createServer(async (req, res) => {
    const path = new URL(req.url, 'http://127.0.0.1').pathname;
    // Metadata health probe: constrained to the one harmless Ollama tags route.
    if (req.method === 'GET' && path === '/api/tags') {
      try {
        const response = await fetch(new URL('/api/tags', config.upstream));
        const body = Buffer.from(await response.arrayBuffer());
        res.writeHead(response.status, { 'content-type': response.headers.get('content-type') || 'application/json' }); res.end(body);
      } catch { send(res, 502, { error: 'upstream_unavailable' }); }
      return;
    }
    if (req.method !== 'POST' || path !== '/v1/chat/completions') { send(res, 404, { error: 'unsupported_route' }); return; }
    if (state.calls.length >= config.maxCalls) { send(res, 429, { error: 'call_ceiling_reached', max_calls: config.maxCalls }); return; }
    const call = { id: randomUUID(), status: 'in_flight', reserved_at: new Date().toISOString(),
      completed_at: null, http_status: null, usage: null, usage_status: 'pending' };
    // Reservation is durable before any request bytes are sent upstream.
    state.calls.push(call);
    try { saveState(config.stateFile, state); } catch { state.calls.pop(); send(res, 500, { error: 'usage_state_write_failed' }); return; }
    try {
      const chunks = [];
      for await (const chunk of req) chunks.push(chunk);
      const response = await fetch(new URL('/v1/chat/completions', config.upstream), {
        method: 'POST', headers: { 'content-type': req.headers['content-type'] || 'application/json' },
        body: Buffer.concat(chunks),
      });
      const bytes = Buffer.from(await response.arrayBuffer());
      let payload; try { payload = JSON.parse(bytes.toString('utf8')); } catch { payload = null; }
      call.status = response.ok ? 'completed' : 'upstream_failed';
      call.http_status = response.status;
      call.completed_at = new Date().toISOString();
      call.usage = usageOf(payload);
      call.usage_status = call.usage ? 'reported' : 'unknown';
      saveState(config.stateFile, state);
      res.writeHead(response.status, { 'content-type': response.headers.get('content-type') || 'application/json' }); res.end(bytes);
    } catch {
      call.status = 'failed_or_interrupted'; call.completed_at = new Date().toISOString();
      call.usage_status = 'unknown';
      try { saveState(config.stateFile, state); } catch { /* prior reservation remains on disk */ }
      send(res, 502, { error: 'upstream_failed_or_interrupted', call_id: call.id });
    }
  });
  return { server, state };
}

if (process.argv[1] && import.meta.url === new URL(`file://${process.argv[1].replaceAll('\\', '/')}`).href) {
  try {
    const config = args(process.argv.slice(2));
    const { server } = createGateway(config);
    server.listen(config.port, config.host, () => console.log(`gateway listening on ${config.host}:${config.port}; max_calls=${config.maxCalls}`));
    const stop = () => server.close(() => process.exit(0));
    process.on('SIGINT', stop); process.on('SIGTERM', stop);
  } catch (error) { console.error(error.message); process.exitCode = 1; }
}
