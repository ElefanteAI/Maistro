// Read-only probe of the installed Codex configuration. No threads or inference.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const cwd = fileURLToPath(new URL('../', import.meta.url));
const binary = process.argv[2];
assert.ok(binary, 'Pass the absolute path to the installed codex executable.');
const child = spawn(binary, ['app-server', '--stdio', '--strict-config'], {
  cwd, windowsHide: true, stdio: ['pipe', 'pipe', 'pipe'],
});
let nextId = 0;
const pending = new Map();
const rejectAll = error => {
  for (const item of pending.values()) item.reject(error);
  pending.clear();
};
child.on('error', rejectAll);
child.on('exit', code => rejectAll(new Error(`Configuration probe exited: ${code}`)));
// Drain stderr without printing host paths, credentials, or unrelated settings.
child.stderr.resume();
const lines = createInterface({ input: child.stdout });
lines.on('line', line => {
  let packet;
  try { packet = JSON.parse(line); } catch { return; }
  const item = pending.get(packet.id);
  if (!item) return;
  pending.delete(packet.id);
  if (packet.error) item.reject(new Error(`RPC ${packet.error.code}: ${packet.error.message}`));
  else item.resolve(packet.result);
});
function request(method, params) {
  return new Promise((resolve, reject) => {
    const id = ++nextId;
    pending.set(id, { resolve, reject });
    child.stdin.write(`${JSON.stringify({ id, method, params })}\n`);
  });
}
const timeout = setTimeout(() => {
  rejectAll(new Error('Configuration probe timed out after 20 seconds.'));
  child.kill();
}, 20_000);
try {
  await request('initialize', {
    clientInfo: { name: 'maestro-routing-verifier', version: '1.0.0' },
    capabilities: { experimentalApi: true },
  });
  child.stdin.write(`${JSON.stringify({ method: 'initialized' })}\n`);
  const { config, origins, layers } = await request('config/read', { cwd, includeLayers: true });
  for (const layer of layers ?? []) {
    if (layer.disabledReason) console.log(`Disabled configuration: ${layer.disabledReason}`);
  }
  const comparablePath = value => {
    const resolved = path.resolve(value);
    return process.platform === 'win32' ? resolved.toLowerCase() : resolved;
  };
  for (const key of ['model', 'model_reasoning_effort', 'service_tier']) {
    assert.equal(origins[key]?.name?.type, 'project', `${key} must come from this project.`);
    assert.equal(comparablePath(origins[key].name.dotCodexFolder), comparablePath(path.join(cwd, '.codex')));
  }
  assert.equal(config.model, 'gpt-6-astra');
  assert.equal(config.model_reasoning_effort, 'ultra');
  assert.equal(config.service_tier, 'default');
  assert.equal(config.agents?.default_subagent_model, 'gpt-5.6-luna');
  assert.equal(config.agents?.enabled, true);
  assert.equal(config.agents?.default_subagent_reasoning_effort, 'medium');
  assert.equal(config.agents?.max_concurrent_threads_per_session, 2);
  console.log('PASS: host resolves Astra/ultra, Standard, Luna/medium default, two-worker cap.');
  console.log('Scope: configuration only; existing-thread overrides and worker execution are not proved.');
} catch (error) {
  console.error(`FAIL: ${error.message}`);
  process.exitCode = 1;
} finally {
  clearTimeout(timeout);
  lines.close();
  child.stdin.end();
  child.kill();
}
