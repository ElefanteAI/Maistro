import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { resolve } from 'node:path';
import { runDevelopmentFactoryAttempt } from '../../../lib/development-factory-runner.js';

const root = process.cwd();
const prefix = 'data/development-factory/evidence/r3-04';
const sha = path => createHash('sha256').update(readFileSync(resolve(root, path))).digest('hex');
const pause = ms => new Promise(r => setTimeout(r, ms));
async function check(command, args, name, signal) {
  const result = await new Promise((accept, reject) => {
    const child = spawn(command, args, { cwd: root, windowsHide: true, signal });
    let output = '';
    child.stdout.setEncoding('utf8').on('data', data => { output += data; });
    child.stderr.setEncoding('utf8').on('data', data => { output += data; });
    child.once('error', reject);
    child.once('exit', (code, terminationSignal) => terminationSignal
      ? reject(new Error(`${name}: ${terminationSignal}`)) : accept({ code, output }));
  });
  const path = `${prefix}-${name}.txt`;
  writeFileSync(resolve(root, path), result.output);
  return { name, exit_code: result.code, output_path: path, output_sha256: sha(path) };
}
const outcome = await runDevelopmentFactoryAttempt({
  directory: resolve(root, 'data/development-factory'), evidenceRoot: root, workspaceRoot: root,
  taskId: 'R3-04-s4q17-approved-source-correction', actor: 'codex-coordinator', provider: 'none',
  dataScope: 'local-original-source-and-math-only',
  execute: async ({ attemptId, signal }) => {
    writeFileSync(resolve(root, `${prefix}-claimed`), `${attemptId}\n`);
    while (!existsSync(resolve(root, `${prefix}-edits-done`))) {
      if (signal.aborted) throw signal.reason;
      await pause(250);
    }
    const checks = [];
    for (const [command, args, name] of [
      ['node', ['scripts/verify-s4q17-source-geometry.js'], 'geometry'],
      ['node', ['scripts/verify-cartridge-compiler.js'], 'compiler'],
      ['node', ['scripts/i18n/audit.js'], 'i18n'],
      ['node', ['scripts/verify-documentation-policy.js'], 'docs'],
      ['git', ['diff', '--check'], 'diff'],
    ]) {
      checks.push(await check(command, args, name, signal));
      if (checks.at(-1).exit_code !== 0) break;
    }
    const source = ['Documentation/Secondary4/Sec 4 Math SO.docx',
      'Documentation/Secondary4/Sec 4 Math SO Solutions.docx',
      'data/cartridges/sec4/s4q17_trapezoid_area.json', 'data/certification/source-certification.json'];
    const summaryPath = `${prefix}-summary.json`;
    writeFileSync(resolve(root, summaryPath), `${JSON.stringify({ task_id: 'R3-04-s4q17-approved-source-correction',
      attempt_id: attemptId, user_decision: 'Preserve marked givens; correct answer to 1659.15 cm2',
      source_sha256: Object.fromEntries(source.map(path => [path, sha(path)])), checks,
      provider_calls: 0 }, null, 2)}\n`);
    if (checks.length !== 5 || checks.some(item => item.exit_code !== 0)) throw new Error('focused_gate_failed');
    return { evidence_paths: [summaryPath, `${prefix}-served-asset.json`, `${prefix}-s4q17.svg`, ...checks.map(item => item.output_path)],
      usage: { status: 'observed', provider_calls: 0, total_tokens: 0, cost_usd: 0 } };
  },
});
console.log(JSON.stringify({ attempt_id: outcome.attemptId, result: outcome.result }, null, 2));
