import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { openDevelopmentFactoryLedger } from '../lib/development-factory-ledger.js';
import { fingerprintDevelopmentFactoryBaseline } from '../lib/development-factory-baseline.js';
import { runDevelopmentFactoryAttempt } from '../lib/development-factory-runner.js';

const root = mkdtempSync(join(tmpdir(), 'maestro-factory-runner-'));
const stamp = '2026-09-26T12:00:00.000Z';
let baseline;
let checks = 0;
let tick = Date.parse(stamp);
const clock = () => { tick += 25; return tick; };
const event = (type, task_id, payload = {}, attempt_id = null) => ({ type, task_id, payload, attempt_id, occurred_at: stamp });
const ledger = openDevelopmentFactoryLedger({ directory: root, evidenceRoot: root, now: () => stamp });

function add(type, taskId, payload = {}, attemptId = null) {
  return ledger.append(event(type, taskId, payload, attemptId));
}

function createReadyTask(taskId, identityRequirements = {}, { resource_limits, max_attempts = 1 } = {}) {
  if (!ledger.read().some(item => item.type === 'scope.revised')) {
    ledger.append(event('scope.revised', null, {
      revision_id: 'scope-1', previous_revision_id: null, version: '1', reason: 'synthetic runner test',
      approved_by: 'test-fixture', added: ['REQ-1'], removed: [], deferred: [], reopened: [],
    }));
  }
  add('task.created', taskId, {
    title: `Synthetic ${taskId}`, requirement_ids: ['REQ-1'], requirement_version: 'v1',
    scope_revision_id: 'scope-1', depends_on: [], acceptance_criteria: ['attempt is durably recorded'],
    baseline_paths: ['baseline.js'], allowed_paths: ['scripts/'], baseline_sha256: baseline,
    execution: { allowed_actors: ['test-runner'], allowed_providers: ['fake-local-runner', 'ollama', 'none'], data_scope: 'synthetic-only', max_attempts,
      ...(resource_limits ? { resource_limits } : {}) },
    identity_requirements: identityRequirements, expected_evidence: ['saved synthetic result'],
    review_policy: { criteria_version: 'v1', independent_reviewer: true, allowed_reviewers: ['independent-reviewer'] },
    failure_action: 'retain failure and inspect', resume_point: 'resume only after reconciliation',
  });
  add('task.ready', taskId);
}

try {
  mkdirSync(join(root, 'evidence'), { recursive: true });
  writeFileSync(join(root, 'baseline.js'), 'synthetic baseline');
  baseline = fingerprintDevelopmentFactoryBaseline({ workspaceRoot: root, paths: ['baseline.js'] }).sha256;
  createReadyTask('successful-run', { model: 'fixture-model' });
  let executed = false;
  let mismatchedIdentityExecuted = false;
  await assert.rejects(() => runDevelopmentFactoryAttempt({
    directory: root, evidenceRoot: root, workspaceRoot: root, taskId: 'successful-run', actor: 'test-runner',
    provider: 'fake-local-runner', dataScope: 'synthetic-only', runtimeSha256: 'b'.repeat(64),
    identity: { model: 'wrong-model' }, clock,
    execute: async () => { mismatchedIdentityExecuted = true; },
  }), /factory_runner:identity_requirement_mismatch/);
  assert.equal(mismatchedIdentityExecuted, false);
  checks += 2;
  const successful = await runDevelopmentFactoryAttempt({
    directory: root, evidenceRoot: root, workspaceRoot: root, taskId: 'successful-run', actor: 'test-runner',
    provider: 'fake-local-runner', dataScope: 'synthetic-only', runtimeSha256: 'b'.repeat(64),
    identity: { question_id: 's3q02', locale: 'en', model: 'fixture-model' },
    clock, id: () => 'attempt-success',
    execute: async ({ attemptId, onCheckpoint }) => {
      const active = openDevelopmentFactoryLedger({ directory: root, evidenceRoot: root, now: () => stamp }).snapshot().tasks.get('successful-run');
      assert.equal(active.status, 'running');
      assert.equal(active.attempts.get(attemptId).status, 'claimed');
      executed = true;
      const outputPath = join(root, 'evidence', 'successful.json');
      writeFileSync(outputPath, JSON.stringify({ synthetic: true }));
      onCheckpoint({ active_external_call: null }, outputPath);
      return {
        evidence_paths: [outputPath],
        identity: { question_id: 's3q02', locale: 'en', cartridge_sha256: 'c'.repeat(64), model: 'fixture-model' },
      };
    },
  });
  assert.equal(executed, true);
  assert.equal(successful.attemptId, 'attempt-success');
  let activeTask = ledger.snapshot().tasks.get('successful-run');
  assert.equal(activeTask.status, 'review');
  assert.equal(activeTask.attempts.get('attempt-success').result.usage.status, 'unknown');
  assert.equal(activeTask.attempts.get('attempt-success').result.evidence.length, 1);
  assert.throws(() => ledger.append(event('review.recorded', 'successful-run', {
    reviewer: 'test-runner', criteria_version: 'v1', verdict: 'accepted',
    evidence_sha256: [activeTask.attempts.get('attempt-success').result.evidence[0].sha256], findings: [],
  }, 'attempt-success')), /factory_ledger:reviewer_unauthorized/);
  checks += 5;

  let duplicateExecuted = false;
  await assert.rejects(() => runDevelopmentFactoryAttempt({
    directory: root, evidenceRoot: root, workspaceRoot: root, taskId: 'successful-run', actor: 'test-runner',
    provider: 'fake-local-runner', dataScope: 'synthetic-only', runtimeSha256: 'b'.repeat(64),
    clock, execute: async () => { duplicateExecuted = true; },
  }), /factory_runner:task_not_ready/);
  assert.equal(duplicateExecuted, false); checks++;

  createReadyTask('changed-baseline');
  writeFileSync(join(root, 'baseline.js'), 'changed after intake');
  let changedTaskExecuted = false;
  await assert.rejects(() => runDevelopmentFactoryAttempt({
    directory: root, evidenceRoot: root, workspaceRoot: root, taskId: 'changed-baseline', actor: 'test-runner',
    provider: 'fake-local-runner', dataScope: 'synthetic-only', runtimeSha256: 'b'.repeat(64),
    clock, execute: async () => { changedTaskExecuted = true; },
  }), /factory_runner:baseline_changed/);
  assert.equal(changedTaskExecuted, false);
  assert.equal(ledger.snapshot().tasks.get('changed-baseline').status, 'ready');
  writeFileSync(join(root, 'baseline.js'), 'synthetic baseline');
  checks += 3;

  createReadyTask('uncertain-run');
  const uncertainPath = join(root, 'evidence', 'uncertain.json');
  await assert.rejects(() => runDevelopmentFactoryAttempt({
    directory: root, evidenceRoot: root, workspaceRoot: root, taskId: 'uncertain-run', actor: 'test-runner',
    provider: 'fake-local-runner', dataScope: 'synthetic-only', runtimeSha256: 'b'.repeat(64),
    clock, id: () => 'attempt-uncertain',
    execute: async ({ onCheckpoint }) => {
      writeFileSync(uncertainPath, JSON.stringify({ pending: true }));
      onCheckpoint({ active_external_call: { status: 'pending' } }, uncertainPath);
      throw Object.assign(new Error('synthetic interruption'), { name: 'SyntheticInterrupt' });
    },
  }), /synthetic interruption/);
  activeTask = ledger.snapshot().tasks.get('uncertain-run');
  assert.equal(activeTask.status, 'blocked');
  assert.equal(activeTask.attempts.get('attempt-uncertain').status, 'uncertain');
  assert.equal(activeTask.attempts.get('attempt-uncertain').result.usage.status, 'in_flight');
  await assert.rejects(() => runDevelopmentFactoryAttempt({
    directory: root, evidenceRoot: root, workspaceRoot: root, taskId: 'uncertain-run', actor: 'test-runner',
    provider: 'fake-local-runner', dataScope: 'synthetic-only', runtimeSha256: 'b'.repeat(64),
    clock, execute: async () => { throw new Error('must not run'); },
  }), /factory_runner:task_not_ready/);
  checks += 4;

  createReadyTask('zero-provider-rejected', {}, { resource_limits: { max_provider_calls: 0 } });
  let zeroLimitExecuted = false;
  await assert.rejects(() => runDevelopmentFactoryAttempt({
    directory: root, evidenceRoot: root, workspaceRoot: root, taskId: 'zero-provider-rejected', actor: 'test-runner',
    provider: 'fake-local-runner', dataScope: 'synthetic-only', clock,
    execute: async () => { zeroLimitExecuted = true; },
  }), /factory_runner:resource_provider_calls_forbidden/);
  assert.equal(zeroLimitExecuted, false);
  assert.equal(ledger.snapshot().tasks.get('zero-provider-rejected').status, 'ready');
  checks += 2;

  createReadyTask('zero-provider-allowed', {}, { resource_limits: { max_provider_calls: 0 } });
  const zeroProviderAllowed = await runDevelopmentFactoryAttempt({
    directory: root, evidenceRoot: root, workspaceRoot: root, taskId: 'zero-provider-allowed', actor: 'test-runner',
    provider: 'none', dataScope: 'synthetic-only', clock, id: () => 'attempt-zero-provider-allowed',
    execute: async () => {
      const outputPath = join(root, 'evidence', 'zero-provider-allowed.json');
      writeFileSync(outputPath, '{"synthetic":true}');
      return { evidence_paths: [outputPath], usage: { status: 'observed', provider_calls: 0 } };
    },
  });
  assert.equal(zeroProviderAllowed.attemptId, 'attempt-zero-provider-allowed');
  assert.equal(ledger.snapshot().tasks.get('zero-provider-allowed').attempts.get('attempt-zero-provider-allowed').result.usage.provider_calls, 0);
  checks += 2;

  createReadyTask('resource-positive', {}, { resource_limits: {
    max_provider_calls: 2, max_elapsed_ms: 5000, max_total_tokens: 40, max_cost_usd: 0.05,
  } });
  const resourcePositive = await runDevelopmentFactoryAttempt({
    directory: root, evidenceRoot: root, workspaceRoot: root, taskId: 'resource-positive', actor: 'test-runner',
    provider: 'fake-local-runner', dataScope: 'synthetic-only', clock, id: () => 'attempt-resource-positive',
    execute: async () => {
      const outputPath = join(root, 'evidence', 'resource-positive.json');
      writeFileSync(outputPath, '{"synthetic":true}');
      return { evidence_paths: [outputPath], usage: { status: 'observed', provider_calls: 1, total_tokens: 12, cost_usd: 0.01 } };
    },
  });
  assert.equal(resourcePositive.attemptId, 'attempt-resource-positive');
  assert.equal(ledger.snapshot().tasks.get('resource-positive').attempts.get('attempt-resource-positive').result.usage.total_tokens, 12);
  checks += 2;

  createReadyTask('unknown-usage-blocks-retry', {}, { resource_limits: { max_total_tokens: 40 }, max_attempts: 2 });
  await assert.rejects(() => runDevelopmentFactoryAttempt({
    directory: root, evidenceRoot: root, workspaceRoot: root, taskId: 'unknown-usage-blocks-retry', actor: 'test-runner',
    provider: 'fake-local-runner', dataScope: 'synthetic-only', clock, id: () => 'attempt-unknown-usage',
    execute: async () => { throw new Error('synthetic failure'); },
  }), /synthetic failure/);
  add('task.reopened', 'unknown-usage-blocks-retry', { reason: 'synthetic retry gate check' });
  add('task.ready', 'unknown-usage-blocks-retry');
  let unknownRetryExecuted = false;
  await assert.rejects(() => runDevelopmentFactoryAttempt({
    directory: root, evidenceRoot: root, workspaceRoot: root, taskId: 'unknown-usage-blocks-retry', actor: 'test-runner',
    provider: 'fake-local-runner', dataScope: 'synthetic-only', clock,
    execute: async () => { unknownRetryExecuted = true; },
  }), /factory_runner:resource_usage_unknown/);
  assert.equal(unknownRetryExecuted, false);
  checks += 2;

  const originalCwd = process.cwd();
  const relativeLedgerDirectory = 'relative-cwd-ledger';
  const relativeLedgerPath = join(root, relativeLedgerDirectory);
  mkdirSync(join(root, 'nested-cwd'), { recursive: true });
  try {
    process.chdir(root);
    const relativeLedger = openDevelopmentFactoryLedger({ directory: relativeLedgerDirectory, evidenceRoot: root, now: () => stamp });
    const relativeEvent = (type, taskId, payload = {}, attemptId = null) => ({
      type, task_id: taskId, payload, attempt_id: attemptId, occurred_at: stamp,
    });
    relativeLedger.append(relativeEvent('scope.revised', null, {
      revision_id: 'relative-scope-1', previous_revision_id: null, version: '1',
      reason: 'synthetic cwd finalization regression', approved_by: 'test-fixture',
      added: ['REQ-CWD'], removed: [], deferred: [], reopened: [],
    }));
    relativeLedger.append(relativeEvent('task.created', 'relative-cwd-failure', {
      title: 'Relative ledger cwd failure regression', requirement_ids: ['REQ-CWD'], requirement_version: 'v1',
      scope_revision_id: 'relative-scope-1', depends_on: [], acceptance_criteria: ['failed attempt is durably recorded'],
      baseline_paths: ['baseline.js'], allowed_paths: ['scripts/'], baseline_sha256: baseline,
      execution: { allowed_actors: ['test-runner'], allowed_providers: ['no-model'], data_scope: 'synthetic-only', max_attempts: 1,
        resource_limits: { max_provider_calls: 0 } },
      identity_requirements: {}, expected_evidence: ['no-model failure'],
      review_policy: { criteria_version: 'v1', independent_reviewer: true, allowed_reviewers: ['independent-reviewer'] },
      failure_action: 'retain failure', resume_point: 'stop after recorded failure',
    }));
    relativeLedger.append(relativeEvent('task.ready', 'relative-cwd-failure'));

    let callbackError;
    try {
      await runDevelopmentFactoryAttempt({
        directory: relativeLedgerDirectory, evidenceRoot: root, workspaceRoot: root,
        taskId: 'relative-cwd-failure', actor: 'test-runner', provider: 'no-model',
        dataScope: 'synthetic-only', runtimeSha256: 'b'.repeat(64), clock, id: () => 'attempt-relative-cwd-failure',
        execute: async () => {
          process.chdir(join(root, 'nested-cwd'));
          throw new Error('synthetic callback failure after cwd change');
        },
      });
      assert.fail('runner should preserve the callback failure');
    } catch (error) {
      callbackError = error;
    } finally {
      process.chdir(originalCwd);
    }
    assert.equal(callbackError?.message, 'synthetic callback failure after cwd change');
    const finalized = openDevelopmentFactoryLedger({ directory: relativeLedgerPath, evidenceRoot: root, now: () => stamp })
      .snapshot().tasks.get('relative-cwd-failure');
    assert.equal(finalized.status, 'failed');
    assert.equal(finalized.attempts.get('attempt-relative-cwd-failure').status, 'failed');
    checks += 3;
  } finally {
    process.chdir(originalCwd);
  }

  const resultBytes = readFileSync(join(root, 'evidence', 'successful.json'), 'utf8');
  assert.match(resultBytes, /synthetic/); checks++;
  console.log(`DEVELOPMENT FACTORY RUNNER: GREEN (${checks} checks; synthetic callbacks only; no model calls)`);
} finally {
  rmSync(root, { recursive: true, force: true });
}
