import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { openDevelopmentFactoryLedger } from '../lib/development-factory-ledger.js';

const root = mkdtempSync(join(tmpdir(), 'maestro-factory-ledger-'));
const evidenceBody = 'synthetic evidence fixture';
mkdirSync(join(root, 'evidence'), { recursive: true });
writeFileSync(join(root, 'evidence', 'base.json'), evidenceBody);
const baseline = 'a'.repeat(64), runtime = 'b'.repeat(64);
const evidenceHash = createHash('sha256').update(evidenceBody).digest('hex');
const stamp = '2026-09-26T12:00:00.000Z';
const reviewerToken = 'synthetic-reviewer-token';
const ledger = openDevelopmentFactoryLedger({ directory: root, evidenceRoot: root, now: () => stamp,
  reviewerCredentials: { 'independent-reviewer': reviewerToken, 'worker-a': reviewerToken } });
let checks = 0;
const event = (type, task_id, payload = {}, attempt_id = null, event_id = undefined) =>
  ({ type, task_id, attempt_id, payload, occurred_at: stamp, ...(event_id ? { event_id } : {}) });
const add = (input, code) => {
  if (input.type === 'review.recorded') input = { ...input, reviewer_token: reviewerToken };
  if (code) assert.throws(() => ledger.append(input), new RegExp(`factory_ledger:${code}`));
  else ledger.append(input);
  checks++;
};
const task = (task_id, depends_on = [], { maxAttempts = 2, identityRequirements = {}, allowedActors = ['worker-a'] } = {}) => add(event('task.created', task_id, {
  title: `Task ${task_id}`, requirement_ids: ['REQ-1'], requirement_version: 'v1', scope_revision_id: 'scope-v2',
  depends_on, acceptance_criteria: ['exact evidence is independently accepted'],
  baseline_paths: ['lib/ledger.js'], allowed_paths: ['lib/'], baseline_sha256: baseline,
  execution: { allowed_actors: allowedActors, allowed_providers: ['local-test'], data_scope: 'synthetic', max_attempts: maxAttempts },
  identity_requirements: identityRequirements, expected_evidence: ['reviewed fixture'],
  review_policy: { criteria_version: 'v1', independent_reviewer: true, allowed_reviewers: ['independent-reviewer'] },
  failure_action: 'retain and inspect', resume_point: 'reconcile before retry',
}));
const start = (task_id, attempt_id) => {
  add(event('task.ready', task_id));
  add(event('task.started', task_id, {}, attempt_id));
  add(event('attempt.claimed', task_id, { actor: 'worker-a', provider: 'local-test', data_scope: 'synthetic', runtime_sha256: runtime, baseline_sha256: baseline }, attempt_id));
};

try {
  add(event('scope.revised', null, { revision_id: 'scope-v1', previous_revision_id: null, version: '1',
    reason: 'test baseline', approved_by: 'test owner', added: ['REQ-1'], removed: [], deferred: [], reopened: [] }));
  add(event('scope.revised', null, { revision_id: 'scope-bad', previous_revision_id: 'missing', version: '2',
    reason: 'broken chain', approved_by: 'test owner', added: [], removed: [], deferred: [], reopened: [] }), 'scope_revision_chain');
  add(event('scope.revised', null, { revision_id: 'scope-v2', previous_revision_id: 'scope-v1', version: '2',
    reason: 'accepted test scope', approved_by: 'test owner', added: [], removed: [], deferred: [], reopened: [] }));
  add(event('task.created', 'stale-scope', { title: 'Stale scope', requirement_ids: ['REQ-1'], requirement_version: 'v1',
    scope_revision_id: 'scope-v1', depends_on: [], acceptance_criteria: ['test'], baseline_paths: ['lib/ledger.js'], allowed_paths: ['lib/'], baseline_sha256: baseline,
    execution: { allowed_actors: ['worker-a'], allowed_providers: ['local-test'], data_scope: 'synthetic', max_attempts: 1 },
    identity_requirements: {}, expected_evidence: ['reviewed fixture'], review_policy: { criteria_version: 'v1', independent_reviewer: true, allowed_reviewers: ['independent-reviewer'] },
    failure_action: 'retain and inspect', resume_point: 'reconcile before retry' }), 'stale_scope_revision');
  task('base');
  task('dependent', ['base']);
  add(event('task.ready', 'dependent'), 'dependency_not_accepted');
  start('base', 'attempt-base');
  add(event('attempt.claimed', 'base', { actor: 'worker-a', provider: 'local-test', data_scope: 'synthetic', runtime_sha256: runtime, baseline_sha256: 'd'.repeat(64), identity: {} }, 'attempt-base'), 'illegal_claim_transition');
  add(event('attempt.finished', 'base', { outcome: 'completed', evidence: [{ path: 'evidence/base.json', sha256: evidenceHash }], usage: { status: 'unknown' }, elapsed_ms: 4 }, 'attempt-base'));
  assert.throws(() => ledger.append(event('review.recorded', 'base', { reviewer: 'independent-reviewer', verdict: 'accepted', criteria_version: 'v1', evidence_sha256: [evidenceHash], findings: [] }, 'attempt-base')), /factory_ledger:reviewer_unauthorized/); checks++;
  assert.throws(() => ledger.append({ ...event('review.recorded', 'base', { reviewer: 'independent-reviewer', verdict: 'accepted', criteria_version: 'v1', evidence_sha256: [evidenceHash], findings: [] }, 'attempt-base'), reviewer_token: 'wrong-token' }), /factory_ledger:reviewer_unauthorized/); checks++;
  add(event('review.recorded', 'base', { reviewer: 'worker-a', verdict: 'accepted', criteria_version: 'v1', evidence_sha256: [evidenceHash], findings: [] }, 'attempt-base'), 'invalid_reviewer_or_state');
  add(event('review.recorded', 'base', { reviewer: 'independent-reviewer', verdict: 'accepted', criteria_version: 'v1', evidence_sha256: ['e'.repeat(64)], findings: [] }, 'attempt-base'), 'review_evidence_mismatch');
  add(event('review.recorded', 'base', { reviewer: 'independent-reviewer', verdict: 'accepted', criteria_version: 'v1', evidence_sha256: [evidenceHash], findings: [] }, 'attempt-base'));
  assert.equal(ledger.snapshot().tasks.get('base').status, 'accepted'); checks++;
  task('identity-check');
  add(event('task.ready', 'identity-check'));
  add(event('task.started', 'identity-check', {}, 'attempt-identity'));
  add(event('attempt.claimed', 'identity-check', { actor: 'worker-a', provider: 'local-test', data_scope: 'synthetic', runtime_sha256: runtime, baseline_sha256: 'd'.repeat(64), identity: {} }, 'attempt-identity'), 'baseline_identity_mismatch');
  add(event('attempt.claimed', 'identity-check', { actor: 'worker-a', provider: 'local-test', data_scope: 'synthetic', runtime_sha256: runtime, baseline_sha256: baseline, identity: {} }, 'attempt-identity'));
  add(event('attempt.finished', 'identity-check', { outcome: 'failed', evidence: [], usage: { status: 'unknown' }, elapsed_ms: 1 }, 'attempt-identity'));
  task('evidence-boundary');
  start('evidence-boundary', 'attempt-evidence');
  add(event('attempt.finished', 'evidence-boundary', { outcome: 'completed', evidence: [{ path: '../outside.json', sha256: evidenceHash }], usage: { status: 'unknown' }, elapsed_ms: 1 }, 'attempt-evidence'), 'evidence_path_outside_root');
  add(event('attempt.finished', 'evidence-boundary', { outcome: 'completed', evidence: [{ path: 'evidence/missing.json', sha256: evidenceHash }], usage: { status: 'unknown' }, elapsed_ms: 1 }, 'attempt-evidence'), 'evidence_file_missing');
  add(event('attempt.finished', 'evidence-boundary', { outcome: 'completed', evidence: [{ path: 'evidence/base.json', sha256: 'd'.repeat(64) }], usage: { status: 'unknown' }, elapsed_ms: 1 }, 'attempt-evidence'), 'evidence_hash_mismatch');
  add(event('attempt.finished', 'evidence-boundary', { outcome: 'completed', evidence: [{ path: 'evidence/base.json', sha256: evidenceHash }], usage: { status: 'unknown' }, elapsed_ms: 1 }, 'attempt-evidence'));
  assert.equal(ledger.snapshot().tasks.get('evidence-boundary').status, 'review'); checks++;
  task('crash-recovery');
  start('crash-recovery', 'attempt-crash');
  add(event('attempt.reconciled', 'crash-recovery', { disposition: 'still_uncertain', evidence: [] }, 'attempt-crash'));
  add(event('task.reopened', 'crash-recovery', { reason: 'retry anyway' }), 'unreconciled_external_attempt');
  add(event('attempt.reconciled', 'crash-recovery', { disposition: 'confirmed_not_started', evidence: [] }, 'attempt-crash'));
  add(event('task.reopened', 'crash-recovery', { reason: 'provider receipt confirms no request began' }));
  task('pre-call-recovery');
  add(event('task.ready', 'pre-call-recovery'));
  add(event('task.started', 'pre-call-recovery', {}, 'attempt-before-call'));
  add(event('attempt.reconciled', 'pre-call-recovery', { disposition: 'confirmed_not_started', evidence: [] }, 'attempt-before-call'));
  add(event('task.reopened', 'pre-call-recovery', { reason: 'crash was before provider claim' }));
  task('recovered-result');
  start('recovered-result', 'attempt-recovered-result');
  add(event('attempt.reconciled', 'recovered-result', { disposition: 'completed', evidence: [{ path: 'evidence/base.json', sha256: evidenceHash }] }, 'attempt-recovered-result'));
  add(event('review.recorded', 'recovered-result', { reviewer: 'independent-reviewer', verdict: 'accepted', criteria_version: 'v1', evidence_sha256: [evidenceHash], findings: [] }, 'attempt-recovered-result'));
  assert.equal(ledger.snapshot().tasks.get('recovered-result').status, 'accepted');
  assert.equal(ledger.snapshot().tasks.get('recovered-result').active_attempt_id, undefined); checks++;
  start('dependent', 'attempt-dependent');
  add(event('attempt.finished', 'dependent', { outcome: 'uncertain', evidence: [], usage: { status: 'in_flight' }, elapsed_ms: null }, 'attempt-dependent'));
  add(event('task.reopened', 'dependent', { reason: 'retry' }), 'unreconciled_external_attempt');
  add(event('attempt.reconciled', 'dependent', { disposition: 'still_uncertain', evidence: [] }, 'attempt-dependent'));
  add(event('task.reopened', 'dependent', { reason: 'retry' }), 'unreconciled_external_attempt');
  add(event('attempt.reconciled', 'dependent', { disposition: 'confirmed_not_started', evidence: [] }, 'attempt-dependent'));
  add(event('task.reopened', 'dependent', { reason: 'provider confirmed no call ran' }));
  assert.equal(ledger.snapshot().tasks.get('dependent').status, 'proposed'); checks++;

  task('attempt-limited', [], { maxAttempts: 1 });
  start('attempt-limited', 'attempt-limited-1');
  add(event('attempt.finished', 'attempt-limited', { outcome: 'failed', evidence: [], usage: { status: 'unknown' }, elapsed_ms: 1 }, 'attempt-limited-1'));
  add(event('task.reopened', 'attempt-limited', { reason: 'must remain at its declared ceiling' }), 'attempt_limit_reached');
  task('actor-policy', [], { allowedActors: ['worker-a'] });
  add(event('task.ready', 'actor-policy'));
  add(event('task.started', 'actor-policy', {}, 'attempt-wrong-actor'));
  add(event('attempt.claimed', 'actor-policy', { actor: 'unlisted-worker', provider: 'local-test', data_scope: 'synthetic', runtime_sha256: runtime, baseline_sha256: baseline }, 'attempt-wrong-actor'), 'execution_policy_mismatch');

  const idem = event('task.blocked', 'dependent', { reason: 'manual hold' }, null, 'stable-id');
  const first = ledger.append(idem); const replay = ledger.append(idem);
  assert.equal(first.event_id, replay.event_id); checks++;
  add({ ...idem, payload: { reason: 'different' } }, 'duplicate_event_id');

  mkdirSync(root, { recursive: true });
  writeFileSync(`${ledger.path}.lock`, 'held');
  add(event('task.reopened', 'dependent', { reason: 'should wait' }), 'writer_locked');
  rmSync(`${ledger.path}.lock`);

  writeFileSync(join(root, 'evidence', 'base.json'), `${evidenceBody}-changed`);
  assert.throws(() => ledger.read(), /factory_ledger:evidence_hash_mismatch/); checks++;
  writeFileSync(join(root, 'evidence', 'base.json'), evidenceBody);

  const raw = readFileSync(ledger.path, 'utf8');
  writeFileSync(ledger.path, `${raw}{\"partial\":`);
  assert.throws(() => ledger.read(), /factory_ledger:truncated_log/); checks++;
  writeFileSync(ledger.path, raw);
  writeFileSync(ledger.path, raw.replace('Task base', 'Task tampered'));
  assert.throws(() => ledger.read(), /factory_ledger:hash_chain_mismatch/); checks++;
  console.log(`DEVELOPMENT FACTORY LEDGER: GREEN (${checks} checks; local fixtures only, no provider calls)`);
} finally {
  rmSync(root, { recursive: true, force: true });
}
