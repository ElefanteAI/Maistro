import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { randomBytes } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { runInNewContext } from 'node:vm';

const serverPath = fileURLToPath(new URL('../server.js', import.meta.url));
const host = '127.0.0.1';
let checks = 0;

async function availablePort() {
  const server = createServer();
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, host, resolve);
  });
  const { port } = server.address();
  await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
  return port;
}

async function waitForServer(child, baseUrl) {
  const deadline = Date.now() + 20_000;
  while (Date.now() < deadline) {
    if (child.exitCode !== null) throw new Error(`Maestro server exited early (${child.exitCode})`);
    try {
      const response = await fetch(`${baseUrl}/api/development-factory/status?dev=1`, {
        headers: { Origin: baseUrl, 'Sec-Fetch-Site': 'same-origin' },
      });
      if (response.status === 200) return;
    } catch {}
    await new Promise(resolve => setTimeout(resolve, 250));
  }
  throw new Error('Maestro server did not become ready');
}

const port = await availablePort();
const baseUrl = `http://${host}:${port}`;
const child = spawn(process.execPath, [serverPath], {
  cwd: fileURLToPath(new URL('..', import.meta.url)),
  env: {
    PATH: process.env.PATH,
    SystemRoot: process.env.SystemRoot,
    WINDIR: process.env.WINDIR,
    TEMP: process.env.TEMP,
    TMP: process.env.TMP,
    PORT: String(port),
    MAESTRO_EXPERT_PILOT: 'true',
    MAESTRO_DEVELOPMENT_FACTORY_ENABLED: 'true',
    MAESTRO_FACTORY_DATA_DIR: fileURLToPath(new URL('../data/development-factory-test-empty/', import.meta.url)),
    MAESTRO_TUTOR_TOKEN: randomBytes(32).toString('hex'),
  },
  stdio: ['ignore', 'pipe', 'pipe'],
});
let output = '';
child.stdout.setEncoding('utf8').on('data', chunk => { output += chunk; });
child.stderr.setEncoding('utf8').on('data', chunk => { output += chunk; });

try {
  await waitForServer(child, baseUrl);

  let response = await fetch(`${baseUrl}/api/development-factory/status`, {
    headers: { Origin: baseUrl, 'Sec-Fetch-Site': 'same-origin' },
  });
  assert.equal(response.status, 404, 'developer route must require explicit dev=1');
  checks += 1;

  response = await fetch(`${baseUrl}/api/development-factory/status?dev=1`, {
    headers: { Origin: 'https://attacker.invalid', 'Sec-Fetch-Site': 'cross-site' },
  });
  assert.equal(response.status, 404, 'developer route must reject cross-origin access');
  checks += 1;

  response = await fetch(`${baseUrl}/api/development-factory/status?dev=1`, {
    headers: { Origin: baseUrl, 'Sec-Fetch-Site': 'same-origin' },
  });
  assert.equal(response.status, 200, 'enabled same-origin developer route should return status');
  assert.equal(response.headers.get('cache-control'), 'no-store');
  const body = await response.json();
  assert.equal(body.ok, true);
  assert.match(body.report, /Development factory/i);
  checks += 3;

  response = await fetch(`${baseUrl}/?dev=1`);
  assert.equal(response.status, 200, 'developer UI route should load');
  const html = await response.text();
  assert.match(html, /factory-status-toggle/);
  assert.match(html, /initDevelopmentFactoryStation/);
  checks += 2;

  const start = html.indexOf('function initDevelopmentFactoryStation() {');
  const end = html.indexOf('// ── Startup', start);
  assert.ok(start >= 0 && end > start, 'factory panel behavior must be present');
  const element = (hidden = false) => ({ hidden, textContent: '', listeners: {}, attributes: {},
    addEventListener(name, handler) { this.listeners[name] = handler; },
    setAttribute(name, value) { this.attributes[name] = value; } });
  const toggle = element();
  const panel = element(true);
  const report = element();
  const refreshButton = element();
  const closeButton = element();
  const elements = { 'factory-status-toggle': toggle, 'factory-status-panel': panel,
    'factory-status-report': report, 'factory-status-refresh': refreshButton,
    'factory-status-close': closeButton };
  const document = { hidden: false, listeners: {}, body: { classList: { contains: value => value === 'developer-mode' } },
    getElementById: id => elements[id], addEventListener(name, handler) { this.listeners[name] = handler; } };
  const timers = new Map();
  let nextTimer = 1;
  let pendingSignal;
  const replies = [
    async () => ({ ok: true, json: async () => ({ ok: true, report: 'CURRENT REPORT' }) }),
    async () => { throw new Error('offline'); },
    async () => ({ ok: true, json: async () => ({ ok: true, report: 'NEW REPORT' }) }),
    (_url, options) => new Promise((_, reject) => {
      pendingSignal = options.signal;
      options.signal.addEventListener('abort', () => reject(new Error('aborted')));
    }),
    (_url, options) => new Promise((_, reject) => {
      pendingSignal = options.signal;
      options.signal.addEventListener('abort', () => reject(new Error('aborted')));
    }),
  ];
  const context = { document, AbortController,
    fetch: (...args) => replies.shift()(...args),
    t: (key, values = {}) => key === 'factory_status.unavailable'
      ? `UNAVAILABLE: ${values.error}` : key,
    setTimeout: (callback, ms) => { const id = nextTimer++; timers.set(id, { callback, ms }); return id; },
    clearTimeout: id => timers.delete(id) };
  runInNewContext(`${html.slice(start, end)}\ninitDevelopmentFactoryStation();`, context);
  const flush = () => new Promise(resolve => setImmediate(resolve));
  const fireTimer = async ms => {
    const entry = [...timers].find(([, timer]) => timer.ms === ms);
    assert.ok(entry, `expected ${ms} ms timer`);
    timers.delete(entry[0]);
    entry[1].callback();
    await flush();
  };
  await toggle.listeners.click();
  assert.equal(report.textContent, 'CURRENT REPORT');
  assert.ok([...timers.values()].some(timer => timer.ms === 10000));
  checks += 2;

  await fireTimer(10000);
  assert.match(report.textContent, /UNAVAILABLE: offline/);
  assert.doesNotMatch(report.textContent, /CURRENT REPORT/);
  checks += 2;

  document.hidden = true;
  document.listeners.visibilitychange();
  assert.equal(timers.size, 0, 'hidden panel must stop polling');
  document.hidden = false;
  document.listeners.visibilitychange();
  await flush();
  assert.equal(report.textContent, 'NEW REPORT');
  checks += 2;

  refreshButton.listeners.click();
  await flush();
  await fireTimer(5000);
  assert.equal(pendingSignal.aborted, true);
  assert.match(report.textContent, /UNAVAILABLE: factory_status.timeout/);
  checks += 2;

  refreshButton.listeners.click();
  await flush();
  closeButton.listeners.click();
  await flush();
  assert.equal(pendingSignal.aborted, true);
  assert.equal(timers.size, 0, 'closed panel must stop polling and timeout');
  checks += 2;
} finally {
  child.kill();
  await new Promise(resolve => {
    if (child.exitCode !== null || child.signalCode !== null) return resolve();
    const timer = setTimeout(resolve, 3_000);
    child.once('exit', () => { clearTimeout(timer); resolve(); });
  });
  if (child.exitCode === null && child.signalCode === null) {
    throw new Error(`Could not stop temporary Maestro test server. ${output.slice(-1500)}`);
  }
}

console.log(`verify-development-factory-station: PASS (${checks} checks); temporary local server stopped`);
