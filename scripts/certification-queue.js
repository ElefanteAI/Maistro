#!/usr/bin/env node

import { spawn } from 'node:child_process';
import fs from 'node:fs';
import { runtimeContractSha256 } from '../lib/runtime-contract-hash.js';

const args = process.argv.slice(2);
const valueFor = flag => {
  const index = args.indexOf(flag);
  return index >= 0 ? args[index + 1] : null;
};
const execute = args.includes('--execute');
const question = valueFor('--question');
const provider = valueFor('--provider') || 'deepseek';
const locale = valueFor('--locale') || 'en';
const maestroUrl = process.env.MAESTRO_URL || 'http://localhost:3001';
if (!['en', 'fr'].includes(locale)) throw new Error('--locale must be en or fr');

function registry() {
  return JSON.parse(fs.readFileSync('docs/generated/cartridge-certification.json', 'utf8'));
}

function plan() {
  const report = registry();
  const rows = report.cartridges.map(row => ({
    question_id: row.cartridge_id,
    l3: row.l3.status,
    l4: row.l4.status,
    next: row.l3.status === 'PASS_TARGETED_FAILING_PERSONA'
      ? (row.l4.status === 'PASS_LAZY_NORMAL_CHALLENGER' ? 'DONE' : 'L4')
      : 'L3',
  }));
  const pending = rows.filter(row => row.next !== 'DONE');
  return {
    runtime_sha256: runtimeContractSha256(),
    certified: rows.length - pending.length,
    pending: pending.length,
    required_runs: pending.reduce((sum, row) => sum + (row.next === 'L3' ? 4 : 3), 0),
    queue: pending,
  };
}

async function run(command, commandArgs, { capture = false } = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, commandArgs, {
      cwd: process.cwd(),
      env: { ...process.env, MAESTRO_URL: maestroUrl },
      stdio: capture ? ['ignore', 'pipe', 'pipe'] : 'inherit',
    });
    let output = '';
    if (capture) {
      child.stdout.on('data', chunk => { output += chunk; process.stdout.write(chunk); });
      child.stderr.on('data', chunk => { output += chunk; process.stderr.write(chunk); });
    }
    child.on('error', reject);
    child.on('exit', code => code === 0 ? resolve(output) : reject(new Error(`${command} exited ${code}`)));
  });
}

function artifactResult(path) {
  const report = JSON.parse(fs.readFileSync(path, 'utf8'));
  const runs = report.runs || [];
  const completed = runs.filter(run => run.completed).length;
  const passed = runs.filter(run => run.survey?.verdict === 'pass').length;
  return { total: runs.length, completed, passed };
}

async function simulateAndRegister(level, personaSpec) {
  const output = await run(process.execPath, [
    'student-engine/run.js', '-p', personaSpec, '-q', question,
    '--locale', locale, '--provider', provider, '--save', '--quiet', '-c', '1',
  ], { capture: true });
  const artifact = output.match(/Results saved:\s+([^\r\n]+\.json)/)?.[1]?.trim();
  if (!artifact || !fs.existsSync(artifact)) throw new Error(`${level.toUpperCase()} simulator did not produce a saved artifact`);
  const result = artifactResult(artifact);
  const registerArgs = ['scripts/register-behavioral-evidence.js', '--level', level, '--artifact', artifact];
  if (result.completed !== result.total || result.passed !== result.total) {
    registerArgs.push('--failure', `${result.completed}/${result.total} completed; ${result.passed}/${result.total} surveys passed.`);
  }
  await run(process.execPath, registerArgs);
  await run(process.execPath, ['scripts/verify-cartridge-certification.js', '--write']);
  return result.completed === result.total && result.passed === result.total;
}

const currentPlan = plan();
if (!execute) {
  console.log(JSON.stringify(currentPlan, null, 2));
  process.exit(0);
}
if (!question) throw new Error('--execute requires --question <id>; bank-wide execution must remain an explicit external loop');
const row = currentPlan.queue.find(item => item.question_id === question);
if (!row) {
  console.log(`CERTIFICATION QUEUE: ALREADY CURRENT (${question})`);
  process.exit(0);
}
if (row.next === 'L3') {
  const passed = await simulateAndRegister('l3', 'challenger');
  if (!passed) throw new Error(`${question} L3 failed; L4 was not started`);
}
const l4Passed = await simulateAndRegister('l4', 'all');
if (!l4Passed) throw new Error(`${question} L4 failed`);
console.log(`CERTIFICATION QUEUE: COMPLETE (${question})`);
