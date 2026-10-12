import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { resolve } from 'node:path';
import { runDevelopmentFactoryAttempt } from '../../../lib/development-factory-runner.js';
import { fingerprintDevelopmentFactoryBaseline } from '../../../lib/development-factory-baseline.js';

const root = process.cwd();
const directory = resolve(root, 'data/development-factory');
const prefix = 'data/development-factory/evidence/r1-06';
const done = resolve(root, `${prefix}-edits-done`);
const ready = resolve(root, `${prefix}-claimed`);
const sha = path => createHash('sha256').update(readFileSync(resolve(root, path))).digest('hex');
const sleep = ms => new Promise(resolveSleep => setTimeout(resolveSleep, ms));

async function run(command, args, outputPath, signal) {
  const result = await new Promise((resolveRun, reject) => {
    const child = spawn(command, args, { cwd: root, windowsHide: true, signal });
    let output = '';
    child.stdout.setEncoding('utf8').on('data', part => { output += part; });
    child.stderr.setEncoding('utf8').on('data', part => { output += part; });
    child.once('error', reject);
    child.once('exit', (code, terminationSignal) => terminationSignal
      ? reject(new Error(`${command} terminated: ${terminationSignal}`))
      : resolveRun({ code, output }));
  });
  writeFileSync(resolve(root, outputPath), result.output);
  return { command: [command, ...args].join(' '), exit_code: result.code,
    output_path: outputPath, output_sha256: sha(outputPath) };
}

const outcome = await runDevelopmentFactoryAttempt({
  directory, evidenceRoot: root, workspaceRoot: root,
  taskId: 'R1-06-station-freshness', actor: 'codex-coordinator',
  provider: 'none', dataScope: 'local-factory-station-ui-only',
  execute: async ({ attemptId, signal }) => {
    writeFileSync(ready, `${attemptId}\n`);
    while (!existsSync(done)) {
      if (signal.aborted) throw signal.reason;
      await sleep(250);
    }
    const checks = [];
    for (const [command, args, name] of [
      ['node', ['scripts/verify-development-factory-station.js'], 'station'],
      ['node', ['scripts/i18n/audit_ui.js'], 'ui-audit'],
      ['node', ['scripts/verify-documentation-policy.js'], 'docs'],
      ['git', ['diff', '--check'], 'diff'],
    ]) {
      const result = await run(command, args, `${prefix}-${name}.txt`, signal);
      checks.push(result);
      if (result.exit_code !== 0) break;
    }
    const evidence = { task_id: 'R1-06-station-freshness', attempt_id: attemptId,
      baseline_sha256_before_edit: '52a169d8b6e617bbf4b1ae430db21bbb35d7c86abe396dc6ec5285de821d9e26',
      baseline_sha256_after_edit: fingerprintDevelopmentFactoryBaseline({workspaceRoot:root,
        paths:['public/index.html','data/i18n/ui/en.json','data/i18n/ui/fr.json','scripts/verify-development-factory-station.js']}).sha256,
      source_sha256: Object.fromEntries(['public/index.html','data/i18n/ui/en.json','data/i18n/ui/fr.json','scripts/verify-development-factory-station.js'].map(path => [path, sha(path)])),
      checks, provider_calls: 0 };
    const summaryPath = `${prefix}-summary.json`;
    writeFileSync(resolve(root, summaryPath), `${JSON.stringify(evidence, null, 2)}\n`);
    if (checks.length !== 4 || checks.some(check => check.exit_code !== 0)) throw new Error('focused_gate_failed');
    return { evidence_paths: [summaryPath, ...checks.map(check => check.output_path)],
      usage: { status: 'observed', provider_calls: 0, total_tokens: 0, cost_usd: 0 } };
  },
});
console.log(JSON.stringify({ attempt_id: outcome.attemptId, result: outcome.result }, null, 2));
