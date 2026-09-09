#!/usr/bin/env node
import { spawn } from 'node:child_process';
import net from 'node:net';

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
];
const SERVER_BOUND = [
  'scripts/verify-coach-plane.js',
  'scripts/verify-partner-bank.js',
  'scripts/verify-student-launch.js',
];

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

function run(file, env = process.env) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [file], { stdio: 'inherit', env });
    child.once('error', reject);
    child.once('exit', code => code === 0 ? resolve() : reject(new Error(`${file} exited ${code}`)));
  });
}

async function waitForHealth(base, child) {
  for (let attempt = 0; attempt < 80; attempt++) {
    if (child.exitCode !== null) throw new Error(`isolated server exited ${child.exitCode}`);
    try {
      const response = await fetch(`${base}/api/health`);
      if (response.ok) return;
    } catch {}
    await new Promise(resolve => setTimeout(resolve, 50));
  }
  throw new Error('isolated server did not become healthy');
}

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
const server = spawn(process.execPath, ['server.js'], { env, stdio: ['ignore', 'ignore', 'inherit'] });

try {
  await waitForHealth(base, server);
  for (const file of SERVER_BOUND) await run(file, env);
  for (const file of LOCAL) await run(file, env);
  console.log('RUNTIME CONTRACTS: GREEN');
} finally {
  if (server.exitCode === null) server.kill('SIGTERM');
}
