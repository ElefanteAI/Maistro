import { createHash } from 'node:crypto';
import { existsSync, readFileSync, realpathSync } from 'node:fs';
import { resolve, relative, isAbsolute, sep } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { fingerprintDevelopmentFactoryBaseline } from './development-factory-baseline.js';

const PACKET_SCHEMA = 'maestro-development-factory-task-packet-v1';
const IDENTITY_KEYS = new Set([
  'question_id', 'persona', 'locale', 'cartridge_sha256', 'cartridge_version',
  'expected_runtime_sha256', 'observed_runtime_sha256', 'model', 'model_digest',
  'reasoning_effort', 'tutor_profile', 'hermes_model',
]);
const fail = code => { throw new Error(`factory_queue:${code}`); };
const RESOURCE_KEYS = new Set(['max_provider_calls', 'max_elapsed_ms', 'max_total_tokens', 'max_cost_usd']);
function validResourceLimits(value) {
  return value && typeof value === 'object' && !Array.isArray(value)
    && Object.keys(value).length > 0
    && Object.keys(value).every(key => RESOURCE_KEYS.has(key))
    && Object.entries(value).every(([key, amount]) => key === 'max_cost_usd'
      ? Number.isFinite(amount) && amount >= 0
      : Number.isInteger(amount) && amount >= (key === 'max_elapsed_ms' ? 1 : 0));
}

function inside(root, target) {
  const rel = relative(root, target);
  return rel === '' || (rel !== '..' && !rel.startsWith(`..${sep}`) && !isAbsolute(rel));
}

function safeRelativePath(value) {
  if (typeof value !== 'string' || !value.trim()) return false;
  const path = value.replaceAll('\\', '/');
  if (path.startsWith('/') || isAbsolute(path)) return false;
  const parts = path.split('/').filter((part, index, all) => !(part === '' && index === all.length - 1));
  return parts.length > 0 && parts.every(part => part && part !== '.' && part !== '..');
}

function validatePacket(packet) {
  if (!packet || typeof packet !== 'object' || Array.isArray(packet)
    || packet.schema !== PACKET_SCHEMA || !packet.scope_revision || !packet.task) fail('invalid_packet');
  if (Object.keys(packet).some(key => !['schema', 'scope_revision', 'task'].includes(key))) fail('unknown_packet_field');
  const { scope_revision: scope, task } = packet;
  const scopeKeys = ['revision_id', 'previous_revision_id', 'version', 'reason', 'approved_by', 'added', 'removed', 'deferred', 'reopened'];
  const taskKeys = [
    'task_id', 'title', 'requirement_ids', 'requirement_version', 'depends_on', 'acceptance_criteria',
    'baseline_paths', 'allowed_paths', 'execution', 'identity_requirements', 'expected_evidence',
    'review_policy', 'failure_action', 'resume_point',
  ];
  if (Object.keys(scope).some(key => !scopeKeys.includes(key)) || Object.keys(task).some(key => !taskKeys.includes(key))) fail('unknown_packet_field');
  if (Object.keys(task.execution || {}).some(key => !['allowed_actors', 'allowed_providers', 'data_scope', 'max_attempts', 'resource_limits'].includes(key))
    || Object.keys(task.review_policy || {}).some(key => !['criteria_version', 'independent_reviewer', 'allowed_reviewers'].includes(key))
    || Object.keys(task.identity_requirements || {}).some(key => !IDENTITY_KEYS.has(key))) fail('unknown_packet_field');
  if (typeof scope.revision_id !== 'string' || !scope.revision_id.trim()
    || typeof scope.version !== 'string' || !scope.version.trim()
    || typeof scope.reason !== 'string' || !scope.reason.trim()
    || typeof scope.approved_by !== 'string' || !scope.approved_by.trim()
    || (scope.previous_revision_id !== null && typeof scope.previous_revision_id !== 'string')
    || !['added', 'removed', 'deferred', 'reopened'].every(key => Array.isArray(scope[key])
      && scope[key].every(value => typeof value === 'string' && value.trim()))) fail('invalid_scope');
  if (typeof task.task_id !== 'string' || !task.task_id.trim()
    || typeof task.title !== 'string' || !task.title.trim()
    || typeof task.requirement_version !== 'string' || !task.requirement_version.trim()
    || !Array.isArray(task.requirement_ids) || !task.requirement_ids.length
    || !task.requirement_ids.every(value => typeof value === 'string' && value.trim())
    || !Array.isArray(task.acceptance_criteria) || !task.acceptance_criteria.length
    || !task.acceptance_criteria.every(value => typeof value === 'string' && value.trim())
    || !Array.isArray(task.depends_on) || !task.depends_on.every(value => typeof value === 'string' && value.trim())
    || !Array.isArray(task.allowed_paths) || !task.allowed_paths.length
    || !task.allowed_paths.every(safeRelativePath)
    || !Array.isArray(task.baseline_paths) || !task.baseline_paths.length
    || !task.execution || typeof task.execution !== 'object' || Array.isArray(task.execution)
    || !Array.isArray(task.execution.allowed_actors) || !task.execution.allowed_actors.length
    || !task.execution.allowed_actors.every(value => typeof value === 'string' && value.trim())
    || !Array.isArray(task.execution.allowed_providers) || !task.execution.allowed_providers.length
    || !task.execution.allowed_providers.every(value => typeof value === 'string' && value.trim())
    || typeof task.execution.data_scope !== 'string' || !task.execution.data_scope.trim()
    || !Number.isInteger(task.execution.max_attempts) || task.execution.max_attempts < 1
    || (task.execution.resource_limits !== undefined && !validResourceLimits(task.execution.resource_limits))
    || !task.identity_requirements || typeof task.identity_requirements !== 'object' || Array.isArray(task.identity_requirements)
    || Object.values(task.identity_requirements).some(value => typeof value !== 'string')
    || !Array.isArray(task.expected_evidence) || !task.expected_evidence.length
    || !task.expected_evidence.every(value => typeof value === 'string' && value.trim())
    || !task.review_policy || typeof task.review_policy.criteria_version !== 'string' || !task.review_policy.criteria_version.trim()
    || task.review_policy.independent_reviewer !== true
    || !Array.isArray(task.review_policy.allowed_reviewers) || !task.review_policy.allowed_reviewers.length
    || !task.review_policy.allowed_reviewers.every(value => typeof value === 'string' && value.trim())
    || typeof task.failure_action !== 'string' || !task.failure_action.trim()
    || typeof task.resume_point !== 'string' || !task.resume_point.trim()) fail('invalid_task');
}

/** Ingest one bounded JSON task packet; records its exact bytes and computed source baseline. */
export function intakeDevelopmentFactoryTask({ ledger, packetPath, workspaceRoot } = {}) {
  if (!ledger || typeof ledger.read !== 'function' || typeof ledger.append !== 'function') fail('ledger_required');
  if (typeof workspaceRoot !== 'string' || !workspaceRoot.trim() || typeof packetPath !== 'string' || !packetPath.trim()) fail('paths_required');
  const root = resolve(workspaceRoot);
  const absolutePacket = resolve(packetPath);
  if (!inside(root, absolutePacket)) fail('packet_outside_workspace');
  if (!existsSync(absolutePacket)) fail('packet_missing');
  let actualPacket;
  try { actualPacket = realpathSync(absolutePacket); } catch { fail('packet_missing'); }
  if (!inside(root, actualPacket)) fail('packet_outside_workspace');
  const packetBytes = readFileSync(absolutePacket);
  let packet;
  try { packet = JSON.parse(packetBytes.toString('utf8')); } catch { fail('packet_invalid_json'); }
  validatePacket(packet);

  const events = ledger.read();
  const scopeEvents = events.filter(event => event.type === 'scope.revised');
  const currentScope = scopeEvents.at(-1)?.payload || null;
  const incomingScope = packet.scope_revision;
  if (currentScope?.revision_id === incomingScope.revision_id) {
    if (!isDeepStrictEqual(currentScope, incomingScope)) fail('scope_revision_conflict');
  } else {
    if ((incomingScope.previous_revision_id ?? null) !== (currentScope?.revision_id ?? null)) fail('stale_scope_revision');
  }

  const snapshot = ledger.snapshot();
  if (snapshot.tasks.has(packet.task.task_id)) fail('task_already_exists');
  for (const dependency of packet.task.depends_on) {
    if (!snapshot.tasks.has(dependency)) fail('unknown_dependency');
  }
  const baseline = fingerprintDevelopmentFactoryBaseline({
    workspaceRoot: root,
    paths: packet.task.baseline_paths,
  });
  const packetRelativePath = relative(root, actualPacket).split(sep).join('/');
  const packetSha256 = createHash('sha256').update(packetBytes).digest('hex');

  if (!currentScope || currentScope.revision_id !== incomingScope.revision_id) {
    ledger.append({ type: 'scope.revised', task_id: null, payload: incomingScope });
  }
  ledger.append({
    type: 'task.created',
    task_id: packet.task.task_id,
    payload: {
      ...packet.task,
      scope_revision_id: incomingScope.revision_id,
      baseline_sha256: baseline.sha256,
      evidence: [{ path: packetRelativePath, sha256: packetSha256 }],
    },
  });
  return ledger.snapshot().tasks.get(packet.task.task_id);
}

/** Mark a proposed task ready; the ledger enforces accepted dependencies. */
export function markDevelopmentFactoryTaskReady({ ledger, taskId } = {}) {
  if (!ledger || typeof ledger.append !== 'function' || typeof taskId !== 'string' || !taskId.trim()) fail('task_context_required');
  return ledger.append({ type: 'task.ready', task_id: taskId, payload: {} });
}

/** Return the oldest ready task, or a blocking reason; never executes or claims it. */
export function selectNextDevelopmentFactoryTask({ ledger } = {}) {
  if (!ledger || typeof ledger.read !== 'function' || typeof ledger.snapshot !== 'function') fail('ledger_required');
  const events = ledger.read();
  const tasks = ledger.snapshot().tasks;
  const active = [...tasks.values()].find(task => task.status === 'running');
  if (active) return { state: 'blocked', reason: 'attempt_running', task_id: active.id };
  const uncertain = [...tasks.values()].flatMap(task => [...task.attempts.values()]
    .filter(attempt => ['interrupted', 'uncertain'].includes(attempt.status))
    .map(attempt => ({ task_id: task.id, attempt_id: attempt.id, status: attempt.status })));
  if (uncertain.length) return { state: 'blocked', reason: 'attempt_requires_reconciliation', attempts: uncertain };
  const order = new Map();
  for (const event of events) if (event.type === 'task.created' && !order.has(event.task_id)) order.set(event.task_id, order.size);
  const ready = [...tasks.values()].filter(task => task.status === 'ready')
    .sort((a, b) => order.get(a.id) - order.get(b.id));
  if (!ready.length) return { state: 'idle', reason: 'no_ready_task' };
  const task = ready[0];
  return {
    state: 'ready', task_id: task.id, title: task.specification.title,
    requirement_ids: task.specification.requirement_ids,
    acceptance_criteria: task.specification.acceptance_criteria,
    baseline_sha256: task.specification.baseline_sha256,
  };
}

/** Read lock status only. A stale candidate is advisory; this function never deletes or repairs it. */
export function inspectDevelopmentFactoryLock({ directory, processExists = defaultProcessExists } = {}) {
  if (typeof directory !== 'string' || !directory.trim()) fail('directory_required');
  const path = resolve(directory, 'events.jsonl.lock');
  if (!existsSync(path)) return { state: 'clear', path };
  let lock;
  try { lock = JSON.parse(readFileSync(path, 'utf8')); } catch { return { state: 'unknown', reason: 'malformed_lock', path }; }
  if (!Number.isInteger(lock.pid) || lock.pid <= 0 || !Number.isFinite(Date.parse(lock.acquired_at))) {
    return { state: 'unknown', reason: 'invalid_lock_owner', path };
  }
  const owner = processExists(lock.pid);
  if (owner === true) return { state: 'held_or_pid_reused', pid: lock.pid, acquired_at: lock.acquired_at, path };
  if (owner === false) return { state: 'stale_candidate', pid: lock.pid, acquired_at: lock.acquired_at, path, action: 'manual_reconcile_only' };
  return { state: 'unknown', reason: 'owner_not_verifiable', pid: lock.pid, acquired_at: lock.acquired_at, path };
}

function defaultProcessExists(pid) {
  try { process.kill(pid, 0); return true; } catch (error) {
    if (error?.code === 'ESRCH') return false;
    return null;
  }
}
