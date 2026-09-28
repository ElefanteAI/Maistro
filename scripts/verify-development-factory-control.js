import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { openDevelopmentFactoryLedger } from '../lib/development-factory-ledger.js';

const root = mkdtempSync(join(tmpdir(), 'maestro-factory-control-'));
const cli = fileURLToPath(new URL('./development-factory-control.js', import.meta.url));
const directory = join(root, 'ledger');
const taskId = 'cli-smoke-task';
let checks = 0;

function invoke(...args) {
  const result = spawnSync(process.execPath, [cli, ...args], {
    cwd: root,
    encoding: 'utf8',
    env: { ...process.env, MAESTRO_FACTORY_WORKSPACE: root, MAESTRO_FACTORY_DATA_DIR: directory },
  });
  if (result.error) throw result.error;
  return result;
}
function invokeReview(reviewPath, extraEnv = {}) {
  return spawnSync(process.execPath, [cli, 'review', reviewPath], {
    cwd: root, encoding: 'utf8',
    env: { ...process.env, MAESTRO_FACTORY_WORKSPACE: root, MAESTRO_FACTORY_DATA_DIR: directory,
      MAESTRO_FACTORY_REVIEWER_ID: 'test-reviewer', MAESTRO_FACTORY_REVIEWER_TOKEN: 'presented-token',
      ...extraEnv },
  });
}

try {
  mkdirSync(join(root, 'src'), { recursive: true });
  writeFileSync(join(root, 'src', 'baseline.js'), 'local fixture');
  const packetPath = join(root, 'task.json');
  const packet = {
    schema: 'maestro-development-factory-task-packet-v1',
    scope_revision: {
      revision_id: 'scope-cli', previous_revision_id: null, version: '1', reason: 'CLI smoke', approved_by: 'test',
      added: ['REQ-CLI'], removed: [], deferred: [], reopened: [],
    },
    task: {
      task_id: taskId, title: 'CLI smoke task', requirement_ids: ['REQ-CLI'], requirement_version: '1',
      depends_on: [], acceptance_criteria: ['the CLI preserves and selects this task'],
      baseline_paths: ['src/baseline.js'], allowed_paths: ['src/'],
      execution: { allowed_actors: ['local-test'], allowed_providers: ['no-provider'], data_scope: 'local-only', max_attempts: 1 },
      identity_requirements: {}, expected_evidence: ['local test report'],
      review_policy: { criteria_version: '1', independent_reviewer: true, allowed_reviewers: ['test-reviewer'] },
      failure_action: 'retain evidence and inspect', resume_point: 'restart after review',
    },
  };
  writeFileSync(packetPath, JSON.stringify(packet, null, 2));
  const packetBytes = readFileSync(packetPath);

  let result = invoke('intake', packetPath);
  assert.equal(result.status, 0, result.stderr);
  assert.equal(JSON.parse(result.stdout).status, 'proposed'); checks++;

  result = invoke('ready', taskId);
  assert.equal(result.status, 0, result.stderr);
  assert.equal(JSON.parse(result.stdout).status, 'ready'); checks++;

  result = invoke('next');
  assert.equal(result.status, 0, result.stderr);
  assert.equal(JSON.parse(result.stdout).task_id, taskId); checks++;

  const ledger = openDevelopmentFactoryLedger({ directory, evidenceRoot: root });
  const baselineSha = ledger.snapshot().tasks.get(taskId).specification.baseline_sha256;
  const evidenceSha = createHash('sha256').update(readFileSync(join(root, 'src', 'baseline.js'))).digest('hex');
  ledger.append({ type: 'task.started', task_id: taskId, attempt_id: 'cli-attempt', payload: {} });
  ledger.append({ type: 'attempt.claimed', task_id: taskId, attempt_id: 'cli-attempt', payload: {
    actor: 'local-test', provider: 'no-provider', data_scope: 'local-only', runtime_sha256: null,
    baseline_sha256: baselineSha,
  } });
  ledger.append({ type: 'attempt.finished', task_id: taskId, attempt_id: 'cli-attempt', payload: {
    outcome: 'completed', evidence: [{ path: 'src/baseline.js', sha256: evidenceSha }],
    usage: { status: 'observed', provider_calls: 0 }, elapsed_ms: 1,
  } });
  const reviewPath = join(root, 'review.json');
  writeFileSync(reviewPath, JSON.stringify({ task_id: taskId, attempt_id: 'cli-attempt',
    reviewer: 'test-reviewer', criteria_version: '1', verdict: 'accepted',
    evidence_sha256: [evidenceSha], findings: [] }));
  result = invokeReview(reviewPath);
  assert.equal(result.status, 1);
  assert.match(result.stderr, /reviewer_unauthorized/); checks++;
  result = invokeReview(reviewPath, { MAESTRO_FACTORY_REVIEWER_CREDENTIALS: JSON.stringify({ 'test-reviewer': 'wrong-token' }) });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /reviewer_unauthorized/); checks++;
  result = invokeReview(reviewPath, { MAESTRO_FACTORY_REVIEWER_CREDENTIALS: JSON.stringify({ 'test-reviewer': 'presented-token' }) });
  assert.equal(result.status, 0, result.stderr);
  assert.equal(JSON.parse(result.stdout).status, 'accepted'); checks++;

  result = invoke('lock');
  assert.equal(result.status, 0, result.stderr);
  assert.equal(JSON.parse(result.stdout).state, 'clear'); checks++;

  writeFileSync(packetPath, Buffer.concat([packetBytes, Buffer.from('\n')]));
  result = invoke('next');
  assert.equal(result.status, 1);
  assert.match(result.stderr, /factory_ledger:evidence_hash_mismatch/); checks++;
  writeFileSync(packetPath, packetBytes);
  result = invoke('next');
  assert.equal(result.status, 0, result.stderr);
  assert.equal(JSON.parse(result.stdout).state, 'idle'); checks++;
  console.log(`DEVELOPMENT FACTORY CONTROL: GREEN (${checks} CLI checks; local packet only, no provider calls)`);
} finally {
  rmSync(root, { recursive: true, force: true });
}
