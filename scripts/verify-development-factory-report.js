import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { openDevelopmentFactoryLedger } from '../lib/development-factory-ledger.js';
import { formatDevelopmentFactoryReport } from '../lib/development-factory-report.js';

const root = mkdtempSync(join(tmpdir(), 'maestro-factory-report-'));
let checks = 0;
const stamp = '2026-09-26T12:00:00.000Z';
const event = (type, task_id, payload = {}, attempt_id = null) => ({ type, task_id, attempt_id, payload, occurred_at: stamp });
const taskPacket = (title, actor, maxAttempts = 1) => ({
  title, requirement_ids: ['REQ-1'], requirement_version: 'v1', scope_revision_id: 'scope-1', depends_on: [],
  acceptance_criteria: ['one reviewed result'], baseline_paths: ['lib/example.js'], allowed_paths: ['lib/'],
  execution: { allowed_actors: [actor], allowed_providers: ['local-test'], data_scope: 'synthetic', max_attempts: maxAttempts,
    resource_limits: { max_provider_calls: 2 } },
  identity_requirements: {}, expected_evidence: ['saved result'],
  review_policy: { criteria_version: 'v1', independent_reviewer: true, allowed_reviewers: ['independent-test-reviewer'] },
  failure_action: 'retain failure', resume_point: 'reconcile before retry', baseline_sha256: 'a'.repeat(64),
});
try {
  mkdirSync(join(root, 'evidence'), { recursive: true });
  mkdirSync(join(root, 'lib'), { recursive: true });
  writeFileSync(join(root, 'lib', 'example.js'), 'changed since task intake');
  const evidencePath = join(root, 'evidence', 'task-c.json');
  writeFileSync(evidencePath, JSON.stringify({ synthetic: true }));
  const evidenceHash = createHash('sha256').update(JSON.stringify({ synthetic: true })).digest('hex');
  const empty = formatDevelopmentFactoryReport({}, { generatedAt: stamp });
  assert.match(empty, /No task records yet/); assert.match(empty, /No work is claimed or accepted/); checks++;
  const ledger = openDevelopmentFactoryLedger({ directory: root, evidenceRoot: root, now: () => stamp,
    reviewerCredentials: { 'independent-test-reviewer': 'synthetic-token' } });
  ledger.append(event('scope.revised', null, { revision_id: 'scope-1', previous_revision_id: null, version: '1', reason: 'test', approved_by: 'test', added: ['REQ-1'], removed: [], deferred: [], reopened: [] }));
  ledger.append(event('task.created', 'task-a', taskPacket('Test work', 'worker-a')));
  ledger.append(event('task.ready', 'task-a'));
  ledger.append(event('task.created', 'task-b', taskPacket('Unmeasured in-flight task', 'worker-b')));
  ledger.append(event('task.ready', 'task-b'));
  ledger.append(event('task.started', 'task-b', {}, 'attempt-b'));
  ledger.append(event('attempt.claimed', 'task-b', { actor: 'worker-b', provider: 'local-test', data_scope: 'synthetic', runtime_sha256: null, baseline_sha256: 'a'.repeat(64) }, 'attempt-b'));
  ledger.append(event('task.created', 'task-c', taskPacket('Retained attempt history', 'worker-c', 2)));
  ledger.append(event('task.ready', 'task-c'));
  ledger.append(event('task.started', 'task-c', {}, 'attempt-old'));
  ledger.append(event('attempt.claimed', 'task-c', { actor: 'worker-c', provider: 'local-test', data_scope: 'synthetic', runtime_sha256: null, baseline_sha256: 'a'.repeat(64) }, 'attempt-old'));
  ledger.append(event('attempt.finished', 'task-c', { outcome: 'failed', evidence: [], usage: { status: 'observed', total_tokens: 10, provider_calls: 1 }, elapsed_ms: 10 }, 'attempt-old'));
  ledger.append(event('task.reopened', 'task-c', { reason: 'retain failure and retry after analysis' }));
  ledger.append(event('task.ready', 'task-c'));
  ledger.append(event('task.started', 'task-c', {}, 'attempt-new'));
  ledger.append(event('attempt.claimed', 'task-c', { actor: 'worker-c', provider: 'local-test', data_scope: 'synthetic', runtime_sha256: null, baseline_sha256: 'a'.repeat(64) }, 'attempt-new'));
  ledger.append(event('attempt.finished', 'task-c', { outcome: 'completed', evidence: [{ path: 'evidence/task-c.json', sha256: evidenceHash }], usage: { status: 'unknown' }, elapsed_ms: 25, identity: { model: 'fixture-model' } }, 'attempt-new'));
  ledger.append({ ...event('review.recorded', 'task-c', { reviewer: 'independent-test-reviewer', verdict: 'accepted', criteria_version: 'v1', evidence_sha256: [evidenceHash], findings: [] }, 'attempt-new'), reviewer_token: 'synthetic-token' });
  ledger.append(event('scope.revised', null, { revision_id: 'scope-2', previous_revision_id: 'scope-1', version: '2', reason: 'add later requirement', approved_by: 'test', added: ['REQ-2'], removed: [], deferred: [], reopened: [] }));
  const report = formatDevelopmentFactoryReport({ events: ledger.read(), ...ledger.snapshot() }, { generatedAt: stamp, workspaceRoot: root });
  assert.match(report, /MAESTRO DEVELOPMENT FACTORY — DEVELOPER STATUS/);
  assert.match(report, /\[READY\] task-a: Test work/);
  assert.match(report, /Claim one attempt before executing the work/);
  assert.match(report, /\[RUNNING\] task-b: Unmeasured in-flight task/);
  assert.match(report, /\[ACCEPTED\] task-c: Retained attempt history/);
  assert.match(report, /Scope history:[\s\S]*scope-1 v1[\s\S]*scope-2 v2/);
  assert.match(report, /Acceptance: one reviewed result/);
  assert.match(report, /Attempt: attempt-old — failed/);
  assert.match(report, /Attempt: attempt-new — completed/);
  assert.match(report, /Review: attempt attempt-new, accepted by independent-test-reviewer/);
  assert.match(report, /Identity: model=fixture-model/);
  assert.match(report, /usage unknown/);
  assert.match(report, /10 observed across 1\/3 attempts/);
  assert.match(report, /provider calls 1 observed across 1\/3 attempts/);
  assert.match(report, /Resource ceilings: \{"max_provider_calls":2\}/);
  assert.match(report, /Baseline drift: changed/);
  assert.match(report, /Historical acceptance remains recorded; review changed source/);
  assert.match(report, /unmeasured\/in-flight usage stays unknown/);
  assert.doesNotMatch(report, /student message|tutor transcript/i);
  checks += 14;
  console.log(`DEVELOPMENT FACTORY REPORT: GREEN (${checks} checks; record-derived, no LLM calls)`);
} finally {
  rmSync(root, { recursive: true, force: true });
}
