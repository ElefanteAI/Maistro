import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { resolve } from 'node:path';
import { runDevelopmentFactoryAttempt } from '../../../lib/development-factory-runner.js';
import { fingerprintDevelopmentFactoryBaseline } from '../../../lib/development-factory-baseline.js';

const root = process.cwd();
const directory = resolve(root, 'data/development-factory');
const prefix = 'data/development-factory/evidence/r1-07';
const sha = path => createHash('sha256').update(readFileSync(resolve(root, path))).digest('hex');
const pause = ms => new Promise(r => setTimeout(r, ms));
async function check(command, args, name, signal) {
  const output = await new Promise((resolveOutput, reject) => {
    const child = spawn(command, args, { cwd: root, windowsHide: true, signal });
    let stdout = '';
    child.stdout.setEncoding('utf8').on('data', value => { stdout += value; });
    child.stderr.setEncoding('utf8').on('data', value => { stdout += value; });
    child.once('error', reject);
    child.once('exit', (code, terminationSignal) => terminationSignal
      ? reject(new Error(`${name} terminated: ${terminationSignal}`))
      : resolveOutput({ code, stdout }));
  });
  const path = `${prefix}-${name}.txt`;
  writeFileSync(resolve(root, path), output.stdout);
  return { name, exit_code: output.code, output_path: path, output_sha256: sha(path) };
}
const outcome = await runDevelopmentFactoryAttempt({
  directory, evidenceRoot: root, workspaceRoot: root, taskId: 'R1-07-station-catalog-recovery',
  actor: 'codex-coordinator', provider: 'none', dataScope: 'local-factory-station-catalog-recovery',
  execute: async ({ attemptId, signal }) => {
    writeFileSync(resolve(root, `${prefix}-claimed`), `${attemptId}\n`);
    while (!existsSync(resolve(root, `${prefix}-edits-done`))) {
      if (signal.aborted) throw signal.reason;
      await pause(250);
    }
    const checks = [];
    for (const [command, args, name] of [
      ['node', ['scripts/verify-development-factory-station.js'], 'station'],
      ['node', ['scripts/i18n/audit_ui.js'], 'ui-audit'],
      ['node', ['scripts/verify-documentation-policy.js'], 'docs'],
      ['git', ['diff', '--check'], 'diff'],
    ]) {
      checks.push(await check(command, args, name, signal));
      if (checks.at(-1).exit_code !== 0) break;
    }
    const summaryPath = `${prefix}-summary.json`;
    const paths = ['public/index.html','data/i18n/ui/en.json','data/i18n/ui/fr.json','scripts/verify-development-factory-station.js'];
    writeFileSync(resolve(root, summaryPath), `${JSON.stringify({ task_id: 'R1-07-station-catalog-recovery',
      attempt_id: attemptId, predecessor_failure: 'R1-06-station-freshness',
      intake_baseline_sha256: '620847334a0e119cc93a2da7f1d69bc81d6bb6a2756aebde753c1481d7754161',
      post_baseline_sha256: fingerprintDevelopmentFactoryBaseline({ workspaceRoot: root, paths }).sha256,
      source_sha256: Object.fromEntries(paths.map(path => [path, sha(path)])), checks, provider_calls: 0 }, null, 2)}\n`);
    if (checks.length !== 4 || checks.some(item => item.exit_code !== 0)) throw new Error('focused_gate_failed');
    return { evidence_paths: [summaryPath, ...checks.map(item => item.output_path)],
      usage: { status: 'observed', provider_calls: 0, total_tokens: 0, cost_usd: 0 } };
  },
});
console.log(JSON.stringify({ attempt_id: outcome.attemptId, result: outcome.result }, null, 2));
