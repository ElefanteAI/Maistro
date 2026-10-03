import { createHash, randomUUID } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { isAbsolute, relative, resolve, sep } from 'node:path';
import { openDevelopmentFactoryLedger } from './development-factory-ledger.js';
import { fingerprintDevelopmentFactoryBaseline } from './development-factory-baseline.js';

const HASH = /^[a-f0-9]{64}$/i;
const fail = code => { throw new Error(`factory_runner:${code}`); };
const inside = (root, target) => {
  const rel = relative(root, target);
  return rel === '' || (rel !== '..' && !rel.startsWith(`..${sep}`) && !isAbsolute(rel));
};

function artifactReferences(paths, evidenceRoot, { bestEffort = false } = {}) {
  const references = [];
  for (const value of paths || []) {
    try {
      const absolute = resolve(evidenceRoot, value);
      if (!inside(evidenceRoot, absolute)) fail('evidence_path_outside_root');
      if (!existsSync(absolute)) fail('evidence_missing');
      references.push({
        path: relative(evidenceRoot, absolute).split(sep).join('/'),
        sha256: createHash('sha256').update(readFileSync(absolute)).digest('hex'),
      });
    } catch (error) {
      if (!bestEffort) throw error;
    }
  }
  if (!bestEffort && !references.length) fail('evidence_required');
  return references;
}

function safeIdentity(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const allowed = new Set([
    'question_id', 'persona', 'locale', 'cartridge_sha256', 'cartridge_version',
    'expected_runtime_sha256', 'observed_runtime_sha256', 'model', 'model_digest',
    'reasoning_effort', 'tutor_profile', 'hermes_model',
  ]);
  return Object.fromEntries(Object.entries(value)
    .filter(([key, item]) => allowed.has(key) && (item === null || typeof item === 'string')));
}

const RESOURCE_KEYS = ['max_provider_calls', 'max_elapsed_ms', 'max_total_tokens', 'max_cost_usd'];
function validateResourceLimits(limits) {
  if (limits == null) return null;
  if (!limits || typeof limits !== 'object' || Array.isArray(limits)
    || Object.keys(limits).some(key => !RESOURCE_KEYS.includes(key))) fail('resource_limits_invalid');
  for (const key of RESOURCE_KEYS) {
    if (!(key in limits)) continue;
    const value = limits[key];
    if (key === 'max_elapsed_ms' || key === 'max_provider_calls' || key === 'max_total_tokens'
      ? (!Number.isInteger(value) || (key === 'max_elapsed_ms' ? value <= 0 : value < 0))
      : (!Number.isFinite(value) || value < 0)) fail('resource_limits_invalid');
  }
  return limits;
}

function priorUsage(task, limits) {
  const totals = { provider_calls: 0, elapsed_ms: 0, total_tokens: 0, cost_usd: 0 };
  let unknown = false;
  for (const attempt of task.attempts.values()) {
    if (['starting', 'claimed', 'interrupted', 'uncertain'].includes(attempt.status)) fail('resource_attempt_unresolved');
    const result = attempt.result;
    if (!result) continue;
    const usage = result.usage;
    if (usage?.status === 'in_flight') fail('resource_usage_in_flight');
    if (usage?.status !== 'observed') {
      // Local/no-model executions can prove zero provider calls by dispatch identity.
      if (limits.max_provider_calls !== undefined && !['none', 'no-model'].includes(attempt.claim?.provider)) unknown = true;
      if (['max_total_tokens', 'max_cost_usd'].some(key => limits[key] !== undefined)) unknown = true;
    } else {
      for (const metric of ['provider_calls', 'total_tokens', 'cost_usd']) {
        if (limits[{ provider_calls: 'max_provider_calls', total_tokens: 'max_total_tokens', cost_usd: 'max_cost_usd' }[metric]] === undefined) continue;
        if (!Number.isFinite(usage[metric]) || usage[metric] < 0) unknown = true;
        else totals[metric] += usage[metric];
      }
    }
    if (Number.isFinite(result.elapsed_ms) && result.elapsed_ms >= 0) totals.elapsed_ms += result.elapsed_ms;
    else if (limits.max_elapsed_ms !== undefined) unknown = true;
  }
  if (unknown) fail('resource_usage_unknown');
  if (limits.max_provider_calls !== undefined
    && totals.provider_calls >= limits.max_provider_calls && (limits.max_provider_calls > 0 || totals.provider_calls > 0)) fail('resource_provider_calls_exhausted');
  if (limits.max_total_tokens !== undefined
    && totals.total_tokens >= limits.max_total_tokens && (limits.max_total_tokens > 0 || totals.total_tokens > 0)) fail('resource_tokens_exhausted');
  if (limits.max_cost_usd !== undefined
    && totals.cost_usd >= limits.max_cost_usd && (limits.max_cost_usd > 0 || totals.cost_usd > 0)) fail('resource_cost_exhausted');
  if (limits.max_elapsed_ms !== undefined && totals.elapsed_ms >= limits.max_elapsed_ms) fail('resource_elapsed_exhausted');
  return totals;
}

/**
 * Run an already-authorized local runner through the durable factory boundary.
 * The task is claimed before `execute` can create an external side effect.
 * Interrupted external calls remain blocked/uncertain and cannot be replayed
 * until the ledger records explicit reconciliation.
 */
export async function runDevelopmentFactoryAttempt({
  directory,
  evidenceRoot,
  workspaceRoot,
  taskId,
  actor,
  provider,
  dataScope,
  runtimeSha256 = null,
  identity = null,
  execute,
  evidenceFromResult = result => result?.evidence_paths || [],
  evidenceFromCheckpoint = checkpoint => checkpoint?.path ? [checkpoint.path] : [],
  identityFromResult = result => result?.identity,
  usageFromResult = result => result?.usage,
  clock = Date.now,
  id = randomUUID,
} = {}) {
  if (typeof execute !== 'function') fail('execute_required');
  if (!directory || !evidenceRoot || !workspaceRoot || !taskId || !actor || !provider || !dataScope) fail('task_context_required');
  if (runtimeSha256 !== null && !HASH.test(runtimeSha256)) fail('runtime_identity_invalid');

  const root = resolve(evidenceRoot);
  const ledger = openDevelopmentFactoryLedger({
    directory,
    evidenceRoot: root,
    now: () => new Date(clock()).toISOString(),
  });
  const task = ledger.snapshot().tasks.get(taskId);
  if (!task) fail('task_not_found');
  if (task.status !== 'ready') fail('task_not_ready');
  const execution = task.specification.execution;
  if (!execution.allowed_actors.includes(actor) || !execution.allowed_providers.includes(provider)
    || execution.data_scope !== dataScope) fail('execution_policy_mismatch');
  if (task.attempts.size >= execution.max_attempts) fail('attempt_limit_reached');
  const limits = validateResourceLimits(execution.resource_limits);
  if (limits?.max_provider_calls === 0 && !['none', 'no-model'].includes(provider)) {
    fail('resource_provider_calls_forbidden');
  }
  const spent = limits ? priorUsage(task, limits) : null;
  const observedIdentity = safeIdentity(identity) || {};
  for (const [key, expected] of Object.entries(task.specification.identity_requirements)) {
    if (observedIdentity[key] !== expected) fail('identity_requirement_mismatch');
  }
  const actualBaseline = fingerprintDevelopmentFactoryBaseline({
    workspaceRoot,
    paths: task.specification.baseline_paths,
  });
  if (actualBaseline.sha256 !== task.specification.baseline_sha256) fail('baseline_changed');

  const attemptId = id();
  const startedMs = clock();
  ledger.append({ type: 'task.started', task_id: taskId, attempt_id: attemptId, payload: {} });
  ledger.append({
    type: 'attempt.claimed',
    task_id: taskId,
    attempt_id: attemptId,
    payload: {
      actor,
      provider,
      data_scope: dataScope,
      runtime_sha256: runtimeSha256,
      baseline_sha256: task.specification.baseline_sha256,
      identity: observedIdentity,
    },
  });

  let checkpoint = null;
  let finalUsage = null;
  const onCheckpoint = (record, path) => { checkpoint = { record, path }; };
  const elapsed = () => Math.max(0, clock() - startedMs);
  // The deadline races the callback and signals cooperative cancellation. A callback that ignores it can keep running
  // after this runner returns; the attempt is recorded as uncertain and cannot be retried until reconciled.
  const controller = new AbortController();
  const remainingMs = limits?.max_elapsed_ms === undefined ? null : Math.max(1, limits.max_elapsed_ms - (spent?.elapsed_ms || 0));
  let deadline;
  let deadlinePromise;
  if (remainingMs !== null) deadlinePromise = new Promise((_, reject) => {
    deadline = setTimeout(() => {
      const error = new Error('factory_runner:resource_elapsed_exceeded');
      controller.abort(error);
      reject(error);
    }, remainingMs);
  });

  try {
    const executionPromise = Promise.resolve().then(() => execute({ attemptId, onCheckpoint, signal: controller.signal }));
    const result = deadlinePromise ? await Promise.race([executionPromise, deadlinePromise]) : await executionPromise;
    if (limits?.max_elapsed_ms !== undefined && (spent?.elapsed_ms || 0) + elapsed() > limits.max_elapsed_ms) fail('resource_elapsed_exceeded');
    const evidence = artifactReferences(evidenceFromResult(result), root);
    const usageCandidate = usageFromResult(result);
    const usage = usageCandidate && ['observed', 'unknown', 'in_flight'].includes(usageCandidate.status)
      ? usageCandidate : { status: 'unknown' };
    finalUsage = usage;
    if (usage.status === 'observed' && limits) {
      const checks = [
        ['provider_calls', 'max_provider_calls'], ['total_tokens', 'max_total_tokens'], ['cost_usd', 'max_cost_usd'],
      ];
      for (const [metric, limitKey] of checks) {
        if (limits[limitKey] === undefined) continue;
        if (!Number.isFinite(usage[metric]) || usage[metric] < 0) fail('resource_usage_unknown');
        if ((spent?.[metric] || 0) + usage[metric] > limits[limitKey]) fail(`resource_${metric}_exceeded`);
      }
    } else if (limits && ['max_provider_calls', 'max_total_tokens', 'max_cost_usd'].some(key => limits[key] !== undefined)
      && !(limits.max_provider_calls === 0 && ['none', 'no-model'].includes(provider)
        && limits.max_total_tokens === undefined && limits.max_cost_usd === undefined)) fail('resource_usage_unknown');
    ledger.append({
      type: 'attempt.finished',
      task_id: taskId,
      attempt_id: attemptId,
      payload: {
        outcome: 'completed',
        evidence,
        usage,
        elapsed_ms: elapsed(),
        ...(limits ? { resource_limits: limits } : {}),
        ...(safeIdentity(identityFromResult(result)) ? { identity: safeIdentity(identityFromResult(result)) } : {}),
      },
    });
    return { attemptId, result };
  } catch (error) {
    const uncertain = controller.signal.aborted || checkpoint?.record?.active_external_call?.status === 'pending';
    const evidence = artifactReferences(evidenceFromCheckpoint(checkpoint), root, { bestEffort: true });
    const latestIdentity = safeIdentity(checkpoint?.record?.model_identity?.observed);
    ledger.append({
      type: 'attempt.finished',
      task_id: taskId,
      attempt_id: attemptId,
      payload: {
        outcome: uncertain ? 'uncertain' : 'failed',
        evidence,
        usage: uncertain ? { status: 'in_flight' } : (finalUsage || { status: 'unknown' }),
        elapsed_ms: elapsed(),
        failure: { code: typeof error?.code === 'string' ? error.code : (error?.name || 'runner_error') },
        ...(latestIdentity ? { identity: latestIdentity } : {}),
      },
    });
    throw error;
  }
  finally { if (deadline) clearTimeout(deadline); }
}
