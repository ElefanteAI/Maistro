import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { runDevelopmentFactoryAttempt } from '../../../lib/development-factory-runner.js';
import { fingerprintDevelopmentFactoryBaseline } from '../../../lib/development-factory-baseline.js';

const root = process.cwd();
const directory = resolve(root, 'data/development-factory');
const prefix = 'data/development-factory/evidence/r6-03';
const paths = ['.github/workflows/windows-installer.yml','scripts/verify-windows-installer.py',
  'installer/windows/maestro_installer.py','installer/windows/maestro_launcher.py','package.json','lib/runtime-contract-hash.js'];
const sha = path => createHash('sha256').update(readFileSync(resolve(root, path))).digest('hex');
const pause = ms => new Promise(done => setTimeout(done, ms));
const result = await runDevelopmentFactoryAttempt({
  directory, evidenceRoot: root, workspaceRoot: root, taskId: 'R6-03-local-delivery-shell-preflight',
  actor: 'codex-coordinator', provider: 'none', dataScope: 'local-windows-delivery-preflight-only',
  execute: async ({ attemptId, signal }) => {
    writeFileSync(resolve(root, `${prefix}-claimed`), `${attemptId}\n`);
    while (!existsSync(resolve(root, `${prefix}-shell-done`))) {
      if (signal.aborted) throw signal.reason;
      await pause(250);
    }
    const verifierPath = `${prefix}-source-verifier.txt`;
    const runtimePath = `${prefix}-runtime-hash.txt`;
    const artifactsPath = `${prefix}-artifacts.json`;
    const receiptPath = `${prefix}-shell-receipt.json`;
    const receipt = JSON.parse(readFileSync(resolve(root, receiptPath), 'utf8'));
    const artifacts = JSON.parse(readFileSync(resolve(root, artifactsPath), 'utf8'));
    const runtime = readFileSync(resolve(root, runtimePath), 'utf8').trim();
    const post = fingerprintDevelopmentFactoryBaseline({ workspaceRoot: root, paths });
    const summaryPath = `${prefix}-summary.json`;
    writeFileSync(resolve(root, summaryPath), `${JSON.stringify({
      task_id: 'R6-03-local-delivery-shell-preflight', attempt_id: attemptId,
      predecessor_failures: ['R6-01-local-delivery-preflight','R6-02-local-delivery-preflight-recovery'],
      intake_baseline_sha256: '1a17317ad1de3d3effb780d5d5f8bb50d495f010d3fa7d330013920f97ecd24a',
      post_baseline_sha256: post.sha256, source_verifier_exit_code: receipt.source_verifier_exit_code,
      runtime_hash_exit_code: receipt.runtime_hash_exit_code, current_runtime_sha256: runtime,
      listener_ports_before_verifier: receipt.listener_ports_before_verifier,
      asset_count: artifacts.local_setup_assets.length,
      evidence_sha256: Object.fromEntries([verifierPath,runtimePath,artifactsPath,receiptPath].map(path => [path,sha(path)])),
      provider_calls: 0, boundary: 'Local source and artifact inventory; no native pristine, signing secrets, CI or publication verification.'
    }, null, 2)}\n`);
    if (receipt.source_verifier_exit_code !== 0 || receipt.runtime_hash_exit_code !== 0
      || receipt.listener_ports_before_verifier.length !== 0 || !/^[0-9a-f]{64}$/.test(runtime)
      || post.sha256 !== '1a17317ad1de3d3effb780d5d5f8bb50d495f010d3fa7d330013920f97ecd24a'
      || !artifacts.local_setup_assets.every(asset => /^[0-9a-f]{64}$/.test(asset.sha256) && asset.authenticode_status)) {
      throw new Error('local_delivery_preflight_failed');
    }
    return { evidence_paths: [summaryPath, verifierPath, runtimePath, artifactsPath, receiptPath],
      usage: { status: 'observed', provider_calls: 0, total_tokens: 0, cost_usd: 0 } };
  },
});
console.log(JSON.stringify({ attempt_id: result.attemptId, result: result.result }, null, 2));
