/**
 * One-shot loopback egress meter for Hermes student inference.
 *
 * It forwards at most one exact-model chat completion per Hermes process. Retry
 * requests receive a local 429 and never reach the Nous inference service.
 * Request and response bodies, authorization headers, and prompt text are never
 * logged or included in the returned counters.
 */
import http from 'node:http';
import https from 'node:https';
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { HERMES_STUDENT_MODEL } from '../lib/development-model-roles.js';

export const MAX_NOUS_REQUESTS_PER_HERMES_PROCESS = 1;
export { HERMES_STUDENT_MODEL };

const MAX_REQUEST_BODY_BYTES = 16 * 1024 * 1024;
const INFERENCE_PATH = '/chat/completions';
export const NOUS_INFERENCE_HOSTS = Object.freeze([
  'inference-api.nousresearch.com',
  'welcome-api.nousresearch.com',
]);
const ALLOWED_NOUS_HOSTS = new Set(NOUS_INFERENCE_HOSTS);
const DEFAULT_PAID_BASE_URL = 'https://inference-api.nousresearch.com/v1';
const DEFAULT_FREE_BASE_URL = 'https://welcome-api.nousresearch.com/v1';
const RESPONSE_HEADERS = new Set([
  'cache-control', 'content-encoding', 'content-length', 'content-type',
  'retry-after', 'x-request-id',
]);

function validateBaseUrl(value, { allowInsecureLoopback = false } = {}) {
  let url;
  try { url = new URL(String(value || '')); }
  catch { throw new Error('Nous inference base URL is unavailable or invalid'); }

  const loopback = ['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname);
  if (url.protocol !== 'https:' && !(allowInsecureLoopback && loopback && url.protocol === 'http:')) {
    throw new Error('Nous inference URL must use HTTPS');
  }
  if (url.protocol === 'https:' && !ALLOWED_NOUS_HOSTS.has(url.hostname)) {
    throw new Error('Nous inference host is outside the approved host allowlist');
  }
  const localTestPort = allowInsecureLoopback && loopback && url.protocol === 'http:';
  if (url.username || url.password || url.search || url.hash
    || (url.port && !localTestPort && url.port !== '443')) {
    throw new Error('Nous inference URL contains unsupported authority or query data');
  }
  if (!['', '/', '/v1', '/v1/'].includes(url.pathname)) {
    throw new Error('Nous inference URL path must be the provider API root');
  }
  url.pathname = '/v1';
  return url;
}

function statesForNous(authStore) {
  const states = [];
  const add = value => {
    if (Array.isArray(value)) {
      for (const entry of value) add(entry);
      return;
    }
    if (!value || typeof value !== 'object') return;
    if (typeof value.inference_base_url === 'string' || value.auth_method || value.anon_token) {
      states.push(value);
      return;
    }
    for (const child of Object.values(value)) add(child);
  };
  add(authStore?.providers?.nous);
  add(authStore?.credential_pool?.nous);
  return states;
}

/** Resolve Hermes's active profile route without exposing any credential data. */
export function resolveNousUpstreamBaseUrl({ configPath, env = process.env, readFile = readFileSync } = {}) {
  const hermesHome = String(env.HERMES_HOME || (env.LOCALAPPDATA && resolve(env.LOCALAPPDATA, 'hermes')) || '').trim();
  let activeConfigPath = configPath || env.HERMES_CONFIG_PATH
    || (hermesHome && existsSync(resolve(hermesHome, 'auth.json')) ? resolve(hermesHome, 'config.yaml') : null);
  if (!activeConfigPath) {
    const result = spawnSync(env.HERMES_EXE || 'hermes', ['config', 'path'], {
      encoding: 'utf8',
      timeout: 10000,
      maxBuffer: 64 * 1024,
      windowsHide: true,
      env,
      stdio: ['ignore', 'pipe', 'ignore'],
    });
    if (result.error || result.status !== 0) {
      throw new Error('Could not resolve the active Hermes profile; no inference request was sent');
    }
    activeConfigPath = String(result.stdout || '').trim().split(/\r?\n/).filter(Boolean).at(-1);
  }
  if (!activeConfigPath) throw new Error('Active Hermes profile path is unknown; no inference request was sent');

  const configFile = resolve(activeConfigPath);
  const authFile = resolve(dirname(configFile), 'auth.json');
  if (!existsSync(authFile)) throw new Error('Active Hermes profile has no readable auth store; no inference request was sent');

  let authStore;
  try { authStore = JSON.parse(readFile(authFile, 'utf8')); }
  catch { throw new Error('Active Hermes auth store is unreadable; no inference request was sent'); }

  const states = statesForNous(authStore);
  const configured = String(env.NOUS_INFERENCE_BASE_URL || '').trim();
  let upstream = configured || states.find(state => state.inference_base_url)?.inference_base_url;
  if (!upstream) {
    const guest = states.some(state => state.auth_method === 'anonymous' || state.anon_token);
    upstream = guest ? DEFAULT_FREE_BASE_URL : (states.length ? DEFAULT_PAID_BASE_URL : '');
  }
  if (!upstream) throw new Error('Nous inference route is unknown; no inference request was sent');
  return validateBaseUrl(upstream).toString().replace(/\/$/, '');
}

function jsonError(response, status, code, message) {
  if (response.destroyed || response.writableEnded) return;
  const payload = JSON.stringify({ error: { type: 'invalid_request_error', code, message } });
  response.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'content-length': Buffer.byteLength(payload),
    'cache-control': 'no-store',
  });
  response.end(payload);
}

function readBody(request) {
  return new Promise((resolveBody, rejectBody) => {
    const chunks = [];
    let size = 0;
    request.on('data', chunk => {
      size += chunk.length;
      if (size > MAX_REQUEST_BODY_BYTES) {
        rejectBody(new Error('request body exceeds local meter limit'));
        request.resume();
        return;
      }
      chunks.push(chunk);
    });
    request.once('end', () => resolveBody(Buffer.concat(chunks, size)));
    request.once('error', rejectBody);
  });
}

function publicSnapshot(stats, upstreamHost) {
  return {
    upstream_host: upstreamHost,
    model: HERMES_STUDENT_MODEL,
    max_upstream_requests: MAX_NOUS_REQUESTS_PER_HERMES_PROCESS,
    local_completion_requests_seen: stats.localCompletionRequests,
    upstream_requests_started: stats.upstreamRequestsStarted,
    blocked_local_retries: stats.blockedLocalRetries,
    rejected_invalid_requests: stats.rejectedInvalidRequests,
    upstream_http_statuses: [...stats.upstreamHttpStatuses],
    upstream_outcome_unknown: stats.upstreamOutcomeUnknown,
  };
}

/** Start a loopback proxy which permits one exact-model inference request. */
export async function startNousRequestMeter({
  upstreamBaseUrl,
  apiKey,
  allowInsecureLoopbackUpstream = false,
  requestTimeoutMs = 300000,
} = {}) {
  const upstream = validateBaseUrl(upstreamBaseUrl, {
    allowInsecureLoopback: allowInsecureLoopbackUpstream,
  });
  if (apiKey !== undefined && (typeof apiKey !== 'string' || apiKey.length === 0
    || apiKey.length > 4096 || /\s/.test(apiKey))) {
    throw new Error('Nous API key must be a non-empty single-line string');
  }
  if (apiKey !== undefined && (upstream.protocol !== 'https:' || !ALLOWED_NOUS_HOSTS.has(upstream.hostname))) {
    throw new Error('Nous API key may only be sent to an approved HTTPS inference host');
  }
  const upstreamHost = upstream.hostname;
  const upstreamRoot = `${upstream.origin}${upstream.pathname.replace(/\/$/, '')}`;
  const stats = {
    localCompletionRequests: 0,
    upstreamRequestsStarted: 0,
    blockedLocalRetries: 0,
    rejectedInvalidRequests: 0,
    upstreamHttpStatuses: [],
    upstreamOutcomeUnknown: 0,
  };
  const activeRequests = new Set();

  const server = http.createServer(async (request, response) => {
    let target;
    try { target = new URL(request.url || '/', 'http://127.0.0.1'); }
    catch {
      stats.rejectedInvalidRequests += 1;
      request.resume();
      jsonError(response, 400, 'meter_url_invalid', 'The local meter request URL is invalid.');
      return;
    }
    const pathname = target.pathname;
    if (target.search || target.hash || String(request.url || '').includes('?')) {
      stats.rejectedInvalidRequests += 1;
      request.resume();
      jsonError(response, 400, 'meter_query_not_allowed', 'Query parameters are not permitted on the local meter.');
      return;
    }

    // Hermes may inspect the configured model before generating a student turn.
    // Answer that metadata request locally so it consumes no upstream request.
    if (request.method === 'GET' && pathname === '/v1/models') {
      request.resume();
      const payload = JSON.stringify({
        object: 'list',
        data: [{ id: HERMES_STUDENT_MODEL, object: 'model', created: 0, owned_by: 'nous' }],
      });
      response.writeHead(200, {
        'content-type': 'application/json; charset=utf-8',
        'content-length': Buffer.byteLength(payload),
        'cache-control': 'no-store',
      });
      response.end(payload);
      return;
    }

    if (request.method !== 'POST' || pathname !== '/v1/chat/completions') {
      stats.rejectedInvalidRequests += 1;
      request.resume();
      jsonError(response, 404, 'meter_route_not_allowed', 'Only the qualified student completion route is enabled.');
      return;
    }

    stats.localCompletionRequests += 1;
    if (stats.upstreamRequestsStarted >= MAX_NOUS_REQUESTS_PER_HERMES_PROCESS) {
      stats.blockedLocalRetries += 1;
      request.resume();
      jsonError(response, 429, 'upstream_request_cap_reached', 'The one-request lesson-turn cap has been reached.');
      return;
    }
    if (!request.headers.authorization || !/^application\/json(?:\s*;|$)/i.test(request.headers['content-type'] || '')) {
      stats.rejectedInvalidRequests += 1;
      request.resume();
      jsonError(response, 400, 'qualified_request_shape_required', 'A JSON inference request with authorization is required.');
      return;
    }

    let body;
    let payload;
    try {
      body = await readBody(request);
      payload = JSON.parse(body.toString('utf8'));
    } catch {
      stats.rejectedInvalidRequests += 1;
      jsonError(response, 413, 'qualified_request_body_invalid', 'The request body is invalid or exceeds the local meter limit.');
      return;
    }
    if (payload?.model !== HERMES_STUDENT_MODEL || !Array.isArray(payload.messages)) {
      stats.rejectedInvalidRequests += 1;
      jsonError(response, 400, 'qualified_model_required', 'Only the predeclared synthetic-student model is permitted.');
      return;
    }

    // Reserve before opening the upstream socket. A failed/uncertain attempt is
    // charged against the cap and is never replayed by this meter.
    if (stats.upstreamRequestsStarted >= MAX_NOUS_REQUESTS_PER_HERMES_PROCESS) {
      stats.blockedLocalRetries += 1;
      jsonError(response, 429, 'upstream_request_cap_reached', 'The one-request lesson-turn cap has been reached.');
      return;
    }
    stats.upstreamRequestsStarted += 1;

    const transport = upstream.protocol === 'https:' ? https : http;
    const path = `${upstream.pathname.replace(/\/$/, '')}${INFERENCE_PATH}`;
    const headers = {};
    for (const name of ['authorization', 'content-type', 'accept', 'user-agent']) {
      const value = request.headers[name];
      if (value != null) headers[name] = value;
    }
    headers['user-agent'] ||= 'node';
    if (apiKey !== undefined) headers.authorization = `Bearer ${apiKey}`;
    headers.host = upstream.host;
    headers['content-length'] = String(body.length);

    let settled = false;
    const upstreamRequest = transport.request({
      protocol: upstream.protocol,
      hostname: upstream.hostname,
      port: upstream.port || undefined,
      method: 'POST',
      path,
      headers,
    }, upstreamResponse => {
      stats.upstreamHttpStatuses.push(Number(upstreamResponse.statusCode) || 0);
      const responseHeaders = {};
      for (const [name, value] of Object.entries(upstreamResponse.headers)) {
        if (RESPONSE_HEADERS.has(name.toLowerCase()) && value != null) responseHeaders[name.toLowerCase()] = value;
      }
      response.writeHead(upstreamResponse.statusCode || 502, responseHeaders);
      upstreamResponse.once('end', () => { settled = true; activeRequests.delete(upstreamRequest); });
      upstreamResponse.once('close', () => {
        activeRequests.delete(upstreamRequest);
        if (!settled && !response.writableEnded) {
          settled = true;
          stats.upstreamOutcomeUnknown += 1;
        }
      });
      upstreamResponse.pipe(response);
    });
    activeRequests.add(upstreamRequest);
    upstreamRequest.setTimeout(requestTimeoutMs, () => upstreamRequest.destroy(new Error('Nous request timed out')));
    upstreamRequest.once('error', () => {
      activeRequests.delete(upstreamRequest);
      if (!settled) {
        settled = true;
        stats.upstreamOutcomeUnknown += 1;
      }
      if (!response.headersSent) jsonError(response, 502, 'upstream_result_unknown', 'The inference result is unknown; this request will not be replayed.');
      else response.destroy();
    });
    response.once('close', () => {
      if (!response.writableEnded) upstreamRequest.destroy(new Error('Hermes client closed the local request'));
    });
    upstreamRequest.end(body);
  });

  await new Promise((resolveListen, rejectListen) => {
    server.once('error', rejectListen);
    server.listen(0, '127.0.0.1', () => {
      server.removeListener('error', rejectListen);
      resolveListen();
    });
  });
  const address = server.address();
  if (!address || typeof address === 'string') throw new Error('Loopback meter did not bind a TCP port');
  let closed = false;
  return {
    baseUrl: `http://127.0.0.1:${address.port}/v1`,
    snapshot: () => publicSnapshot(stats, upstreamHost),
    close: async () => {
      if (closed) return;
      closed = true;
      for (const request of activeRequests) request.destroy(new Error('Meter closed'));
      server.closeAllConnections?.();
      await new Promise(resolveClose => server.close(() => resolveClose()));
    },
  };
}
