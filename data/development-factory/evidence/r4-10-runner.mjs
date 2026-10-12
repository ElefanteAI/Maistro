import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import net from 'node:net';

const SERVER_BOUND = [
  'scripts/verify-coach-plane.js',
  'scripts/verify-partner-bank.js',
  'scripts/verify-student-launch.js',
];
const LOCAL = [
  'scripts/verify-teaching-integrity.js',
  'scripts/verify-support-focus.js',
  'scripts/verify-evidence-provenance.js',
  'scripts/verify-quantity-claim-evidence.js',
  'scripts/verify-praise-preservation.js',
  'scripts/verify-chat-failure-containment.js',
  'scripts/verify-notation-grammar-grid.js',
  'scripts/verify-student-api-contract.js',
  'scripts/verify-tutor-brief.js',
  'scripts/verify-tutor-brief-runtime.js',
  'scripts/verify-solution-completion.js',
  'scripts/verify-solution-completion-integration.js',
  'scripts/verify-numeric-solution-completion.js',
  'scripts/verify-tutor-debrief.js',
  'scripts/verify-clarification-prompt.js',
  'scripts/verify-clarification-delivery.js',
  'scripts/verify-future-result-disclosure.js',
  'scripts/verify-multiline-quantity-evidence.js',
];
const sha = path => createHash('sha256').update(readFileSync(path)).digest('hex');
const outputPath = 'data/development-factory/evidence/r4-10-deterministic-gate-inventory.json';
const results = [];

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

function run(file, env) {
  return new Promise(resolve => {
    const started = Date.now();
    let output = '';
    const child = spawn(process.execPath, [file], { env, stdio: ['ignore', 'pipe', 'pipe'] });
    const timer = setTimeout(() => child.kill('SIGTERM'), 60000);
    child.stdout.on('data', chunk => { output += chunk; });
    child.stderr.on('data', chunk => { output += chunk; });
    child.once('error', error => {
      clearTimeout(timer);
      resolve({ file, exit_code: null, error: error.message, elapsed_ms: Date.now() - started, output });
    });
    child.once('exit', (code, signal) => {
      clearTimeout(timer);
      resolve({ file, exit_code: code, signal, elapsed_ms: Date.now() - started, output: output.slice(-12000) });
    });
  });
}

const startedAt = new Date().toISOString();
const port = await freePort();
const base = `http://127.0.0.1:${port}`;
const env = {
  ...process.env,
  PORT: String(port),
  MAESTRO_URL: base,
  MAESTRO_BASE_URL: base,
  MAESTRO_STUDENT_OPENING: 'deterministic',
  MAESTRO_SESSION_INSIGHTS_ENABLED: 'true',
  MAESTRO_TUTOR_TOKEN: 'runtime-contract-tutor-token',
};
const server = spawn(process.execPath, ['server.js'], { env, stdio: ['ignore', 'ignore', 'pipe'] });
let serverOutput = '';
server.stderr.on('data', chunk => { serverOutput += chunk; });
let healthy = false;
try {
  for (let attempt = 0; attempt < 80; attempt++) {
    if (server.exitCode !== null) break;
    try { if ((await fetch(`${base}/api/health`)).ok) { healthy = true; break; } } catch {}
    await new Promise(resolve => setTimeout(resolve, 50));
  }
  if (healthy) {
    for (const file of SERVER_BOUND) {
      const result = await run(file, env);
      results.push(result);
      console.log(`${file}: ${result.exit_code ?? result.signal ?? 'error'}`);
    }
  }
  for (const file of LOCAL) {
    const result = await run(file, env);
    results.push(result);
    console.log(`${file}: ${result.exit_code ?? result.signal ?? 'error'}`);
  }
} finally {
  if (server.exitCode === null) server.kill('SIGTERM');
  const record = {
    schema: 'maestro-factory-r4-10-gate-inventory-v1',
    task_id: 'R4-10-deterministic-gate-inventory',
    attempt_id: 'a5527f42-6c14-4965-890f-25f28aca947d',
    started_at: startedAt,
    finished_at: new Date().toISOString(),
    isolated_server: { healthy, base, exit_code: server.exitCode, stderr: serverOutput.slice(-3000) },
    provider_calls: 0,
    source_sha256: Object.fromEntries(['package.json', 'scripts/verify-runtime-contracts.js', ...SERVER_BOUND, ...LOCAL].map(path => [path, sha(path)])),
    results,
  };
  writeFileSync(outputPath, `${JSON.stringify(record, null, 2)}\n`);
}
