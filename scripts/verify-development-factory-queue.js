import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { openDevelopmentFactoryLedger } from '../lib/development-factory-ledger.js';
import {
  inspectDevelopmentFactoryLock,
  intakeDevelopmentFactoryTask,
  markDevelopmentFactoryTaskReady,
  selectNextDevelopmentFactoryTask,
} from '../lib/development-factory-queue.js';

const root = mkdtempSync(join(tmpdir(), 'maestro-factory-queue-'));
const directory = join(root, 'data', 'development-factory');
const stamp = '2026-09-27T00:00:00.000Z';
const ledger = openDevelopmentFactoryLedger({ directory, evidenceRoot: root, now: () => stamp,
  reviewerCredentials: { 'test-reviewer': 'synthetic-token' } });
let checks = 0;
const scope = {
  revision_id: 'scope-1', previous_revision_id: null, version: '1', reason: 'synthetic queue checks',
  approved_by: 'test-fixture', added: ['REQ-FACTORY'], removed: [], deferred: [], reopened: [],
};

function packet(taskId, dependsOn = []) {
  return {
    schema: 'maestro-development-factory-task-packet-v1',
    scope_revision: scope,
    task: {
      task_id: taskId, title: `Synthetic ${taskId}`, requirement_ids: ['REQ-FACTORY'], requirement_version: 'v1',
      depends_on: dependsOn, acceptance_criteria: ['exact evidence is reviewed'],
      baseline_paths: ['src/current.js'], allowed_paths: ['lib/', 'scripts/'],
      execution: { allowed_actors: ['test-worker'], allowed_providers: ['synthetic'], data_scope: 'synthetic-only', max_attempts: 1 },
      identity_requirements: {}, expected_evidence: ['reviewed local evidence'],
      review_policy: { criteria_version: 'v1', independent_reviewer: true, allowed_reviewers: ['test-reviewer'] },
      failure_action: 'retain failure and inspect', resume_point: 'resume after reconciliation',
    },
  };
}

function writePacket(taskId, dependsOn = []) {
  const path = join(root, 'task-packets', `${taskId}.json`);
  mkdirSync(join(root, 'task-packets'), { recursive: true });
  writeFileSync(path, JSON.stringify(packet(taskId, dependsOn), null, 2));
  return path;
}

try {
  mkdirSync(join(root, 'src'), { recursive: true });
  mkdirSync(join(root, 'evidence'), { recursive: true });
  writeFileSync(join(root, 'src', 'current.js'), 'stable baseline');

  const packetA = writePacket('task-a');
  let taskA = intakeDevelopmentFactoryTask({ ledger, packetPath: packetA, workspaceRoot: root });
  assert.equal(taskA.status, 'proposed');
  assert.equal(taskA.specification.baseline_sha256.length, 64);
  const packetRecord = ledger.read().find(event => event.type === 'task.created').payload.evidence[0];
  assert.equal(packetRecord.sha256, createHash('sha256').update(readFileSync(packetA)).digest('hex'));
  checks += 3;

  const originalPacket = readFileSync(packetA);
  writeFileSync(packetA, `${originalPacket}\n`);
  assert.throws(() => ledger.read(), /factory_ledger:evidence_hash_mismatch/);
  writeFileSync(packetA, originalPacket);
  assert.equal(selectNextDevelopmentFactoryTask({ ledger }).state, 'idle');
  checks += 2;

  const packetB = writePacket('task-b', ['task-a']);
  const taskB = intakeDevelopmentFactoryTask({ ledger, packetPath: packetB, workspaceRoot: root });
  assert.equal(taskB.specification.depends_on[0], 'task-a');
  assert.throws(() => markDevelopmentFactoryTaskReady({ ledger, taskId: 'task-b' }), /dependency_not_accepted/);
  checks += 2;

  const packetC = writePacket('task-c');
  intakeDevelopmentFactoryTask({ ledger, packetPath: packetC, workspaceRoot: root });
  markDevelopmentFactoryTaskReady({ ledger, taskId: 'task-a' });
  markDevelopmentFactoryTaskReady({ ledger, taskId: 'task-c' });
  assert.equal(selectNextDevelopmentFactoryTask({ ledger }).task_id, 'task-a');
  checks++;

  const baselineSha = ledger.snapshot().tasks.get('task-a').specification.baseline_sha256;
  ledger.append({ type: 'task.started', task_id: 'task-a', attempt_id: 'attempt-a', payload: {} });
  ledger.append({ type: 'attempt.claimed', task_id: 'task-a', attempt_id: 'attempt-a', payload: {
    actor: 'test-worker', provider: 'synthetic', data_scope: 'synthetic-only', runtime_sha256: null, baseline_sha256: baselineSha,
  } });
  assert.deepEqual(selectNextDevelopmentFactoryTask({ ledger }), { state: 'blocked', reason: 'attempt_running', task_id: 'task-a' });
  const evidencePath = join(root, 'evidence', 'task-a.json');
  writeFileSync(evidencePath, 'reviewed synthetic evidence');
  const evidenceHash = createHash('sha256').update(readFileSync(evidencePath)).digest('hex');
  ledger.append({ type: 'attempt.finished', task_id: 'task-a', attempt_id: 'attempt-a', payload: {
    outcome: 'completed', evidence: [{ path: 'evidence/task-a.json', sha256: evidenceHash }],
    usage: { status: 'unknown' }, elapsed_ms: 1,
  } });
  ledger.append({ type: 'review.recorded', task_id: 'task-a', attempt_id: 'attempt-a', reviewer_token: 'synthetic-token', payload: {
    reviewer: 'test-reviewer', criteria_version: 'v1', verdict: 'accepted', evidence_sha256: [evidenceHash], findings: [],
  } });
  markDevelopmentFactoryTaskReady({ ledger, taskId: 'task-b' });
  assert.equal(selectNextDevelopmentFactoryTask({ ledger }).task_id, 'task-b');
  checks += 2;

  const taskBBaseline = ledger.snapshot().tasks.get('task-b').specification.baseline_sha256;
  ledger.append({ type: 'task.started', task_id: 'task-b', attempt_id: 'attempt-b', payload: {} });
  ledger.append({ type: 'attempt.claimed', task_id: 'task-b', attempt_id: 'attempt-b', payload: {
    actor: 'test-worker', provider: 'synthetic', data_scope: 'synthetic-only', runtime_sha256: null, baseline_sha256: taskBBaseline,
  } });
  ledger.append({ type: 'attempt.finished', task_id: 'task-b', attempt_id: 'attempt-b', payload: {
    outcome: 'uncertain', evidence: [], usage: { status: 'in_flight' }, elapsed_ms: null,
  } });
  assert.equal(selectNextDevelopmentFactoryTask({ ledger }).reason, 'attempt_requires_reconciliation');
  checks++;

  const lockPath = join(directory, 'events.jsonl.lock');
  assert.equal(inspectDevelopmentFactoryLock({ directory }).state, 'clear'); checks++;
  writeFileSync(lockPath, '{bad json');
  assert.equal(inspectDevelopmentFactoryLock({ directory }).state, 'unknown'); checks++;
  const lockRecord = JSON.stringify({ pid: 123456, acquired_at: stamp });
  writeFileSync(lockPath, lockRecord);
  assert.equal(inspectDevelopmentFactoryLock({ directory, processExists: () => true }).state, 'held_or_pid_reused'); checks++;
  assert.equal(inspectDevelopmentFactoryLock({ directory, processExists: () => false }).state, 'stale_candidate');
  assert.equal(existsSync(lockPath), true);
  assert.equal(readFileSync(lockPath, 'utf8'), lockRecord);
  assert.equal(inspectDevelopmentFactoryLock({ directory, processExists: () => null }).state, 'unknown');
  checks += 3;

  assert.throws(() => intakeDevelopmentFactoryTask({ ledger, packetPath: resolve(root, '../outside.json'), workspaceRoot: root }), /factory_queue:packet_outside_workspace/);
  checks++;
  const invalidPacket = join(root, 'task-packets', 'unknown-field.json');
  writeFileSync(invalidPacket, JSON.stringify({ ...packet('invalid'), unreviewed_scope_override: true }));
  assert.throws(() => intakeDevelopmentFactoryTask({ ledger, packetPath: invalidPacket, workspaceRoot: root }), /factory_queue:unknown_packet_field/);
  assert.equal(ledger.snapshot().tasks.has('invalid'), false);
  checks += 2;
  console.log(`DEVELOPMENT FACTORY QUEUE: GREEN (${checks} checks; synthetic task packets, no providers; locks never modified)`);
} finally {
  rmSync(root, { recursive: true, force: true });
}
