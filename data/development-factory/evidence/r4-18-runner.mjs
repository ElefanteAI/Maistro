import { createHash } from 'node:crypto';
import { createWriteStream, readFileSync, writeFileSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { resolve } from 'node:path';
import { openDevelopmentFactoryLedger } from '../../../lib/development-factory-ledger.js';
import { fingerprintDevelopmentFactoryBaseline } from '../../../lib/development-factory-baseline.js';
import { runDevelopmentFactoryAttempt } from '../../../lib/development-factory-runner.js';

const root = process.cwd();
const directory = resolve(root, 'data/development-factory');
const taskId = 'R4-18-runtime-stable-source';
const prefix = 'data/development-factory/evidence/r4-18';
const runtimeSha256 = '86dd5e9475e2c8aafa8a78becd297898c1e887d7e71d8bab0760ffb6ac52dc2f';
const sha = path => createHash('sha256').update(readFileSync(resolve(root, path))).digest('hex');
const task = openDevelopmentFactoryLedger({ directory, evidenceRoot: root }).snapshot().tasks.get(taskId);
if (!task || task.status !== 'ready') throw new Error('R4-18 must be ready');

async function run(command, args, outputPath, signal) {
  const stream = createWriteStream(resolve(root, outputPath));
  let child;
  try {
    const exitCode = await new Promise((fulfill, reject) => {
      child = spawn(command, args, { cwd: root, shell: command === 'npm run verify:runtime', windowsHide: true, signal });
      child.stdout.pipe(stream, { end: false });
      child.stderr.pipe(stream, { end: false });
      child.once('error', reject);
      child.once('exit', (code, terminationSignal) => terminationSignal
        ? reject(new Error(`${command} terminated: ${terminationSignal}`)) : fulfill(code));
    });
    await new Promise(fulfill => stream.end(fulfill));
    return exitCode;
  } catch (error) {
    await new Promise(fulfill => stream.end(fulfill));
    throw error;
  }
}

const checks = [
  { name: 'runtime', command: 'npm run verify:runtime', args: [], output: `${prefix}-runtime-output.txt` },
  { name: 'docs', command: 'node', args: ['scripts/verify-documentation-policy.js'], output: `${prefix}-docs-output.txt` },
  { name: 'version', command: 'node', args: ['scripts/release/bump_version.js', '--check'], output: `${prefix}-version-output.txt` },
  { name: 'i18n', command: 'node', args: ['scripts/i18n/audit.js'], output: `${prefix}-i18n-output.txt` },
  { name: 'diff', command: 'git', args: ['diff', '--check'], output: `${prefix}-diff-output.txt` },
];

const outcome = await runDevelopmentFactoryAttempt({
  directory, evidenceRoot: root, workspaceRoot: root, taskId,
  actor: 'codex-coordinator', provider: 'none', dataScope: 'local-deterministic-runtime-fixtures-only',
  runtimeSha256,
  execute: async ({ attemptId, signal }) => {
    const results = [];
    for (const check of checks) {
      const exit_code = await run(check.command, check.args, check.output, signal);
      results.push({ name: check.name, command: [check.command, ...check.args].join(' '), exit_code,
        output_path: check.output, output_sha256: sha(check.output) });
      if (exit_code !== 0) break;
    }
    const post = fingerprintDevelopmentFactoryBaseline({ workspaceRoot: root,
      paths: task.specification.baseline_paths });
    const evidence = {
      task_id: taskId, attempt_id: attemptId, runtime_sha256: runtimeSha256,
      intake_baseline_sha256: task.specification.baseline_sha256,
      post_baseline_sha256: post.sha256,
      checks: results, provider_calls: 0,
      known_gap: 'The future-result-disclosure verifier prints a known Q6 future sine ownership failure; deterministic green does not settle it or establish live/model/release acceptance.',
      predecessor: 'R4-17 transcript green but attempt retained failed for mutable checkpoint baseline drift.'
    };
    const path = `${prefix}-runtime-integration.json`;
    writeFileSync(resolve(root, path), `${JSON.stringify(evidence, null, 2)}\n`);
    if (results.length !== checks.length || results.some(result => result.exit_code !== 0)) {
      throw new Error('deterministic_gate_failed');
    }
    if (post.sha256 !== task.specification.baseline_sha256) throw new Error('baseline_changed_after_run');
    return { evidence_paths: [path, ...results.map(result => result.output_path)],
      usage: { status: 'observed', provider_calls: 0, total_tokens: null, cost_usd: null } };
  },
});
console.log(JSON.stringify({ attempt_id: outcome.attemptId, result: outcome.result }, null, 2));
