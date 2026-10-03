import { createHash, randomUUID, timingSafeEqual } from 'node:crypto';
import { closeSync, existsSync, fdatasyncSync, mkdirSync, openSync, readFileSync, realpathSync, statSync, unlinkSync, writeSync } from 'node:fs';
import { isAbsolute, join, relative, resolve, sep } from 'node:path';

const SCHEMA = 'maestro-development-factory-event-v1';
const ZERO_HASH = '0'.repeat(64);
const HASH = /^[a-f0-9]{64}$/i;
// This one-time recovery is bound to the coordinator's R1-08 evidence race.
// Keep it non-configurable so it cannot become a general hash bypass.
const QUARANTINE = Object.freeze({
  eventId: '679524c1-fde8-43a9-b636-9e9230762fe3',
  taskId: 'R1-08-ledger-cwd-finalization',
  attemptId: 'ba1a18b2-b48d-4f9b-9e6f-a79f35549e2a',
  path: 'data/development-factory/evidence/r1-08-ledger-cwd-finalization.json',
  expectedSha256: 'e5facabede65300bcafdd8eb32da035484c1b6d835b574f9de20c6bad10fdd03',
  observedSha256: 'd2badfe0d1c789c85b727a4ca8d76c0264316642c0e516b93a7589217d138fba',
  anchorSha256: 'fff379e45ae26a69a33a37e86f2623a59e8f7f83d57d476f7e67d5972493e5df',
});
const IDENTITY_KEYS = new Set([
  'question_id', 'persona', 'locale', 'cartridge_sha256', 'cartridge_version',
  'expected_runtime_sha256', 'observed_runtime_sha256', 'model', 'model_digest',
  'reasoning_effort', 'tutor_profile', 'hermes_model',
]);
const sha256 = value => createHash('sha256').update(value).digest('hex');
const fail = code => { throw new Error(`factory_ledger:${code}`); };
const isText = value => typeof value === 'string' && value.trim().length > 0;
const isListOfText = value => Array.isArray(value) && value.every(isText);
const RESOURCE_KEYS = new Set(['max_provider_calls', 'max_elapsed_ms', 'max_total_tokens', 'max_cost_usd']);
function validResourceLimits(value) {
  return value && typeof value === 'object' && !Array.isArray(value)
    && Object.keys(value).length > 0
    && Object.keys(value).every(key => RESOURCE_KEYS.has(key))
    && Object.entries(value).every(([key, amount]) => key === 'max_cost_usd'
      ? Number.isFinite(amount) && amount >= 0
      : Number.isInteger(amount) && amount >= (key === 'max_elapsed_ms' ? 1 : 0));
}

function eventCore(event) {
  return {
    schema: event.schema,
    event_id: event.event_id,
    occurred_at: event.occurred_at,
    type: event.type,
    task_id: event.task_id ?? null,
    attempt_id: event.attempt_id ?? null,
    payload: event.payload,
    previous_sha256: event.previous_sha256,
  };
}

function validateEnvelope(event) {
  if (!event || event.schema !== SCHEMA || !isText(event.event_id)
    || !Number.isFinite(Date.parse(event.occurred_at)) || !isText(event.type)
    || (event.task_id !== null && !isText(event.task_id))
    || (event.attempt_id !== null && !isText(event.attempt_id))
    || !event.payload || typeof event.payload !== 'object' || Array.isArray(event.payload)
    || !HASH.test(event.previous_sha256) || !HASH.test(event.sha256)) fail('invalid_event');
  if (event.type === 'scope.revised') {
    const p = event.payload;
    if (!isText(p.revision_id) || !isText(p.version) || !isText(p.reason) || !isText(p.approved_by)
      || (p.previous_revision_id !== null && !isText(p.previous_revision_id))
      || !['added', 'removed', 'deferred', 'reopened'].every(key => isListOfText(p[key]))) fail('invalid_scope_revision');
    if (event.task_id || event.attempt_id) fail('invalid_scope_revision');
    return;
  }
  if (!isText(event.task_id)) fail('missing_task_id');
  const p = event.payload;
  switch (event.type) {
    case 'task.created':
      if (event.attempt_id || !isText(p.title) || !isText(p.requirement_version)
        || !isText(p.scope_revision_id)
        || !isListOfText(p.requirement_ids) || !p.requirement_ids.length
        || !isListOfText(p.acceptance_criteria) || !p.acceptance_criteria.length
        || !Array.isArray(p.depends_on) || !p.depends_on.every(isText)
        || !isListOfText(p.baseline_paths) || !p.baseline_paths.length
        || !Array.isArray(p.allowed_paths) || !p.allowed_paths.length || !p.allowed_paths.every(isText)
        || !p.execution || !isListOfText(p.execution.allowed_actors) || !p.execution.allowed_actors.length
        || !isListOfText(p.execution.allowed_providers) || !p.execution.allowed_providers.length
        || !isText(p.execution.data_scope) || !Number.isInteger(p.execution.max_attempts) || p.execution.max_attempts < 1
        || Object.keys(p.execution).some(key => !['allowed_actors', 'allowed_providers', 'data_scope', 'max_attempts', 'resource_limits'].includes(key))
        || (p.execution.resource_limits !== undefined && !validResourceLimits(p.execution.resource_limits))
        || !p.identity_requirements || typeof p.identity_requirements !== 'object' || Array.isArray(p.identity_requirements)
        || Object.entries(p.identity_requirements).some(([key, value]) => !IDENTITY_KEYS.has(key) || typeof value !== 'string')
        || !isListOfText(p.expected_evidence) || !p.expected_evidence.length
        || !p.review_policy || !isText(p.review_policy.criteria_version) || p.review_policy.independent_reviewer !== true
        || !isListOfText(p.review_policy.allowed_reviewers) || !p.review_policy.allowed_reviewers.length
        || Object.keys(p.review_policy).some(key => !['criteria_version', 'independent_reviewer', 'allowed_reviewers'].includes(key))
        || !isText(p.failure_action) || !isText(p.resume_point)
        || !HASH.test(p.baseline_sha256)) fail('invalid_task');
      break;
    case 'task.ready':
      if (event.attempt_id || Object.keys(p).length) fail('invalid_ready');
      break;
    case 'task.started':
      if (!isText(event.attempt_id) || Object.keys(p).length) fail('invalid_start');
      break;
    case 'attempt.claimed':
      if (!isText(event.attempt_id) || !isText(p.actor) || !isText(p.provider)
        || !isText(p.data_scope) || !HASH.test(p.baseline_sha256)
        || (p.runtime_sha256 !== null && !HASH.test(p.runtime_sha256))
        || (p.identity !== undefined && (!p.identity || typeof p.identity !== 'object' || Array.isArray(p.identity)))) fail('invalid_claim');
      break;
    case 'attempt.finished':
      if (!isText(event.attempt_id) || !['completed', 'failed', 'interrupted', 'uncertain'].includes(p.outcome)
        || !Array.isArray(p.evidence) || p.evidence.some(ref => !isText(ref.path) || !HASH.test(ref.sha256))
        || !p.usage || !['observed', 'unknown', 'in_flight'].includes(p.usage.status)
        || (p.elapsed_ms !== null && (!Number.isFinite(p.elapsed_ms) || p.elapsed_ms < 0))) fail('invalid_result');
      break;
    case 'review.recorded':
      if (!isText(event.attempt_id) || !isText(p.reviewer) || !isText(p.criteria_version)
        || !['accepted', 'changes_requested'].includes(p.verdict) || !isListOfText(p.evidence_sha256)
        || !Array.isArray(p.findings) || !p.findings.every(isText)) fail('invalid_review');
      break;
    case 'attempt.reconciled':
      if (!isText(event.attempt_id) || !['confirmed_not_started', 'completed', 'still_uncertain'].includes(p.disposition)
        || !Array.isArray(p.evidence) || p.evidence.some(ref => !isText(ref.path) || !HASH.test(ref.sha256))) fail('invalid_reconciliation');
      if (p.disposition === 'completed' && !p.evidence.length) fail('missing_reconciled_evidence');
      break;
    case 'task.blocked':
      if (event.attempt_id || !isText(p.reason)) fail('invalid_block');
      break;
    case 'task.reopened':
      if (event.attempt_id || !isText(p.reason)) fail('invalid_reopen');
      break;
    case 'evidence.quarantined':
      if (event.task_id !== QUARANTINE.taskId || event.attempt_id !== QUARANTINE.attemptId
        || p.target_event_id !== QUARANTINE.eventId || p.path !== QUARANTINE.path
        || p.expected_sha256 !== QUARANTINE.expectedSha256
        || p.observed_sha256 !== QUARANTINE.observedSha256
        || p.anchor_sha256 !== QUARANTINE.anchorSha256 || !isText(p.reason)
        || Object.keys(p).sort().join(',') !== 'anchor_sha256,expected_sha256,observed_sha256,path,reason,target_event_id') fail('invalid_evidence_quarantine');
      break;
    default: fail('unknown_event_type');
  }
}

function project(events) {
  const tasks = new Map();
  const attemptIds = new Set();
  const scopeRevisions = new Set();
  let activeScopeRevision = null;
  for (const event of events) {
    if (event.type === 'scope.revised') {
      const p = event.payload;
      if (scopeRevisions.has(p.revision_id) || p.previous_revision_id !== activeScopeRevision) fail('scope_revision_chain');
      scopeRevisions.add(p.revision_id);
      activeScopeRevision = p.revision_id;
      continue;
    }
    const p = event.payload;
    let task = tasks.get(event.task_id);
    if (event.type === 'task.created') {
      if (task) fail('task_already_created');
      if (p.scope_revision_id !== activeScopeRevision) fail('stale_scope_revision');
      for (const dependency of p.depends_on) if (!tasks.has(dependency)) fail('unknown_dependency');
      tasks.set(event.task_id, { id: event.task_id, status: 'proposed', specification: p, attempts: new Map() });
      continue;
    }
    if (!task) fail('unknown_task');
    switch (event.type) {
      case 'task.ready':
        if (task.quarantine) fail('quarantined_task_terminal');
        if (task.status !== 'proposed') fail('illegal_ready_transition');
        for (const dependency of task.specification.depends_on) {
          if (tasks.get(dependency)?.status !== 'accepted') fail('dependency_not_accepted');
        }
        task.status = 'ready';
        break;
      case 'task.started':
        if (task.quarantine) fail('quarantined_task_terminal');
        if (task.status !== 'ready' || task.attempts.has(event.attempt_id) || attemptIds.has(event.attempt_id)) fail('illegal_start_transition');
        if (task.attempts.size >= task.specification.execution.max_attempts) fail('attempt_limit_reached');
        attemptIds.add(event.attempt_id);
        task.status = 'running';
        task.active_attempt_id = event.attempt_id;
        task.attempts.set(event.attempt_id, { id: event.attempt_id, status: 'starting' });
        break;
      case 'attempt.claimed': {
        const attempt = task.attempts.get(event.attempt_id);
        if (task.status !== 'running' || task.active_attempt_id !== event.attempt_id || attempt?.status !== 'starting') fail('illegal_claim_transition');
        if (p.baseline_sha256 !== task.specification.baseline_sha256) fail('baseline_identity_mismatch');
        if (!task.specification.execution.allowed_actors.includes(p.actor)
          || !task.specification.execution.allowed_providers.includes(p.provider)
          || p.data_scope !== task.specification.execution.data_scope) fail('execution_policy_mismatch');
        for (const [key, expected] of Object.entries(task.specification.identity_requirements)) {
          if (p.identity?.[key] !== expected) fail('identity_requirement_mismatch');
        }
        attempt.status = 'claimed';
        attempt.actor = p.actor;
        attempt.claim = p;
        break;
      }
      case 'attempt.finished': {
        const attempt = task.attempts.get(event.attempt_id);
        if (task.active_attempt_id !== event.attempt_id || attempt?.status !== 'claimed') fail('unclaimed_or_duplicate_result');
        attempt.status = p.outcome;
        attempt.result = p;
        delete task.active_attempt_id;
        task.status = p.outcome === 'completed' ? 'review'
          : p.outcome === 'failed' ? 'failed' : 'blocked';
        break;
      }
      case 'review.recorded': {
        if (task.quarantine) fail('quarantined_task_terminal');
        const attempt = task.attempts.get(event.attempt_id);
        if (task.status !== 'review' || attempt?.status !== 'completed' || p.reviewer === attempt.actor
          || !task.specification.review_policy.allowed_reviewers.includes(p.reviewer)) fail('invalid_reviewer_or_state');
        const evidenceHashes = attempt.result.evidence.map(ref => ref.sha256).sort();
        if (!evidenceHashes.length || JSON.stringify([...p.evidence_sha256].sort()) !== JSON.stringify(evidenceHashes)) fail('review_evidence_mismatch');
        if (p.criteria_version !== task.specification.review_policy.criteria_version) fail('review_criteria_mismatch');
        task.review = p;
        task.status = p.verdict === 'accepted' ? 'accepted' : 'failed';
        break;
      }
      case 'attempt.reconciled': {
        const attempt = task.attempts.get(event.attempt_id);
        const active = task.status === 'running' && ['starting', 'claimed'].includes(attempt?.status);
        const blocked = task.status === 'blocked' && ['interrupted', 'uncertain'].includes(attempt?.status);
        if (!active && !blocked) fail('invalid_reconciliation_state');
        attempt.reconciliation = p;
        if (p.disposition === 'completed') {
          attempt.status = 'completed';
          attempt.result = { evidence: p.evidence, usage: { status: 'unknown' }, outcome: 'completed' };
          delete task.active_attempt_id;
          task.status = 'review';
        } else {
          delete task.active_attempt_id;
          task.status = 'blocked';
          if (p.disposition === 'confirmed_not_started') attempt.status = 'not_started_confirmed';
          else attempt.status = 'uncertain';
        }
        break;
      }
      case 'task.blocked':
        if (['accepted', 'running'].includes(task.status)) fail('illegal_block_transition');
        task.status = 'blocked';
        task.block_reason = p.reason;
        break;
      case 'evidence.quarantined': {
        const attempt = task.attempts.get(event.attempt_id);
        if (task.quarantine || task.status !== 'review' || attempt?.status !== 'completed') fail('invalid_evidence_quarantine_state');
        task.status = 'blocked';
        task.block_reason = 'R1-08 evidence quarantined; task remains unverified and cannot be accepted or retried.';
        task.quarantine = p;
        break;
      }
      case 'task.reopened':
        if (task.quarantine) fail('quarantined_task_terminal');
        if (!['blocked', 'failed'].includes(task.status)) fail('illegal_reopen_transition');
        if ([...task.attempts.values()].some(attempt => ['interrupted', 'uncertain'].includes(attempt.status))) fail('unreconciled_external_attempt');
        if (task.attempts.size >= task.specification.execution.max_attempts) fail('attempt_limit_reached');
        task.status = 'proposed';
        delete task.block_reason;
        break;
      default: fail('unsupported_projection_event');
    }
  }
  return { tasks };
}

function parseAndVerify(raw) {
  if (!raw) return [];
  if (!raw.endsWith('\n')) fail('truncated_log');
  const lines = raw.slice(0, -1).split('\n');
  const seen = new Set();
  let previous = ZERO_HASH;
  const events = lines.map(line => {
    let event;
    try { event = JSON.parse(line); } catch { fail('invalid_json'); }
    validateEnvelope(event);
    if (event.previous_sha256 !== previous || sha256(JSON.stringify(eventCore(event))) !== event.sha256) fail('hash_chain_mismatch');
    if (seen.has(event.event_id)) fail('duplicate_event_id');
    seen.add(event.event_id);
    previous = event.sha256;
    return event;
  });
  project(events);
  return events;
}

function inside(root, target) {
  const rel = relative(root, target);
  return rel === '' || (rel !== '..' && !rel.startsWith(`..${sep}`) && !isAbsolute(rel));
}

const SOURCE_RECOVERY_MANIFEST_SCHEMA = 'maestro-historical-source-evidence-recovery-manifest-v1';
const SOURCE_RECOVERY_MANIFEST_NAME = 'historical-source-evidence-recovery-manifest.json';

function readConfinedEvidenceFile(root, relativePath) {
  if (isAbsolute(relativePath)) fail('evidence_path_outside_root');
  const candidate = resolve(root, relativePath);
  if (!inside(root, candidate)) fail('evidence_path_outside_root');
  let actualPath;
  try { actualPath = realpathSync(candidate); } catch { fail('evidence_file_missing'); }
  if (!inside(root, actualPath)) fail('evidence_path_outside_root');
  let details;
  try { details = statSync(actualPath); } catch { fail('evidence_file_missing'); }
  if (!details.isFile()) fail('evidence_not_file');
  return { actualPath, bytes: readFileSync(actualPath) };
}

function historicalSourceSnapshot(events, event, reference, root) {
  let match = null;
  for (const recoveryEvent of events) {
    if (recoveryEvent.type !== 'attempt.finished' || recoveryEvent.payload?.outcome !== 'completed') continue;
    const references = recoveryEvent.payload.evidence || [];
    for (const manifestReference of references) {
      if (String(manifestReference.path).split(/[\\/]/u).at(-1) !== SOURCE_RECOVERY_MANIFEST_NAME) continue;
      const manifestFile = readConfinedEvidenceFile(root, manifestReference.path);
      if (sha256(manifestFile.bytes) !== manifestReference.sha256) fail('evidence_hash_mismatch');
      let manifest;
      try { manifest = JSON.parse(manifestFile.bytes.toString('utf8')); } catch { fail('evidence_hash_mismatch'); }
      if (manifest?.schema !== SOURCE_RECOVERY_MANIFEST_SCHEMA) fail('evidence_hash_mismatch');
      const origin = manifest.origin;
      const snapshot = manifest.snapshot;
      if (!origin || !snapshot || typeof origin.event_id !== 'string'
        || typeof origin.task_id !== 'string' || typeof origin.attempt_id !== 'string'
        || typeof origin.reference_path !== 'string' || !HASH.test(origin.expected_sha256)
        || !/^lib\/[^/]+\.js$/u.test(origin.reference_path)
        || typeof snapshot.path !== 'string' || !HASH.test(snapshot.sha256)
        || snapshot.sha256 !== origin.expected_sha256) fail('evidence_hash_mismatch');
      const originIndex = events.findIndex(item => item.event_id === origin.event_id);
      const originEvent = events[originIndex];
      if (originIndex < 0 || originIndex >= events.indexOf(recoveryEvent)
        || originEvent.type !== origin.event_type || originEvent.task_id !== origin.task_id
        || originEvent.attempt_id !== origin.attempt_id || originEvent.payload?.outcome !== origin.outcome
        || !(originEvent.payload.evidence || []).some(ref => ref.path === origin.reference_path
          && ref.sha256 === origin.expected_sha256)
        || !references.some(ref => ref.path === snapshot.path && ref.sha256 === snapshot.sha256)) {
        fail('evidence_hash_mismatch');
      }
      const snapshotFile = readConfinedEvidenceFile(root, snapshot.path);
      if (sha256(snapshotFile.bytes) !== snapshot.sha256) fail('evidence_hash_mismatch');
      if (origin.event_id === event.event_id && origin.reference_path === reference.path
        && origin.expected_sha256 === reference.sha256) {
        if (match && match !== snapshotFile.actualPath) fail('evidence_hash_mismatch');
        match = snapshotFile.actualPath;
      }
    }
  }
  return match;
}

function inspectEvidenceFiles(events, evidenceRoot, quarantineEvent = null, allowRecoveryCandidate = false, newEventId = null) {
  let root;
  try { root = realpathSync(evidenceRoot); } catch { fail('evidence_root_missing'); }
  const mismatches = [];
  for (const event of events) {
    for (const reference of event.payload.evidence || []) {
      if (isAbsolute(reference.path)) fail('evidence_path_outside_root');
      const candidate = resolve(root, reference.path);
      if (!inside(root, candidate)) fail('evidence_path_outside_root');
      let actualPath;
      try { actualPath = realpathSync(candidate); } catch { fail('evidence_file_missing'); }
      if (!inside(root, actualPath)) fail('evidence_path_outside_root');
      let details;
      try { details = statSync(actualPath); } catch { fail('evidence_file_missing'); }
      if (!details.isFile()) fail('evidence_not_file');
      const actualHash = sha256(readFileSync(actualPath));
      if (actualHash !== reference.sha256) {
        const historicalSnapshot = event.event_id !== newEventId
          ? historicalSourceSnapshot(events, event, reference, root) : null;
        if (historicalSnapshot) continue;
        const exactCandidate = event.event_id === QUARANTINE.eventId
          && event.task_id === QUARANTINE.taskId && event.attempt_id === QUARANTINE.attemptId
          && reference.path === QUARANTINE.path && reference.sha256 === QUARANTINE.expectedSha256
          && actualHash === QUARANTINE.observedSha256;
        const permitted = (allowRecoveryCandidate && exactCandidate) || (quarantineEvent && exactCandidate
          && quarantineEvent.payload.target_event_id === event.event_id
          && quarantineEvent.payload.path === reference.path
          && quarantineEvent.payload.expected_sha256 === reference.sha256
          && quarantineEvent.payload.observed_sha256 === actualHash);
        if (!permitted) fail('evidence_hash_mismatch');
        mismatches.push({ event, reference, actualHash });
      }
    }
  }
  if (mismatches.length > ((quarantineEvent || allowRecoveryCandidate) ? 1 : 0)) fail('evidence_hash_mismatch');
  return mismatches;
}

export function openDevelopmentFactoryLedger({ directory, evidenceRoot = directory, now = () => new Date().toISOString(), id = randomUUID, reviewerCredentials = {} } = {}) {
  if (!isText(directory)) fail('directory_required');
  const absoluteDirectory = resolve(directory);
  mkdirSync(absoluteDirectory, { recursive: true });
  const evidenceBase = resolve(evidenceRoot);
  const logPath = join(absoluteDirectory, 'events.jsonl');
  const lockPath = `${logPath}.lock`;
  const read = () => {
    const events = parseAndVerify(existsSync(logPath) ? readFileSync(logPath, 'utf8') : '');
    const quarantines = events.filter(event => event.type === 'evidence.quarantined');
    if (quarantines.length > 1) fail('multiple_evidence_quarantines');
    if (quarantines.length) {
      const quarantineEvent = quarantines[0];
      const index = events.indexOf(quarantineEvent);
      if (events[index - 1]?.sha256 !== QUARANTINE.anchorSha256
        || quarantineEvent.payload.anchor_sha256 !== QUARANTINE.anchorSha256) fail('quarantine_anchor_mismatch');
      const mismatches = inspectEvidenceFiles(events, evidenceBase, quarantineEvent);
      if (mismatches.length !== 1) fail('quarantine_target_not_mismatched');
    } else inspectEvidenceFiles(events, evidenceBase);
    return events;
  };
  const append = input => {
    if (!input || typeof input !== 'object' || Array.isArray(input)) fail('invalid_input');
    if (input.type === 'review.recorded') {
      const expected = reviewerCredentials[input.payload?.reviewer];
      const supplied = input.reviewer_token;
      if (!isText(expected) || !isText(supplied)) fail('reviewer_unauthorized');
      const expectedHash = createHash('sha256').update(expected).digest();
      const suppliedHash = createHash('sha256').update(supplied).digest();
      if (!timingSafeEqual(expectedHash, suppliedHash)) fail('reviewer_unauthorized');
    }
    let lockFd;
    try { lockFd = openSync(lockPath, 'wx', 0o600); } catch (error) {
      if (error.code === 'EEXIST') fail('writer_locked');
      throw error;
    }
    try {
      writeSync(lockFd, JSON.stringify({ pid: process.pid, acquired_at: now() }));
      fdatasyncSync(lockFd);
      let events;
      if (input.type === 'evidence.quarantined') {
        events = parseAndVerify(existsSync(logPath) ? readFileSync(logPath, 'utf8') : '');
        if (events.at(-1)?.sha256 !== QUARANTINE.anchorSha256
          || events.some(item => item.type === 'evidence.quarantined')) fail('quarantine_anchor_mismatch');
        const mismatches = inspectEvidenceFiles(events, evidenceBase, null, true);
        if (mismatches.length !== 1) fail('quarantine_requires_single_mismatch');
        const mismatch = mismatches[0];
        if (mismatch.event.event_id !== QUARANTINE.eventId || mismatch.event.task_id !== QUARANTINE.taskId
          || mismatch.event.attempt_id !== QUARANTINE.attemptId || mismatch.reference.path !== QUARANTINE.path
          || mismatch.reference.sha256 !== QUARANTINE.expectedSha256
          || mismatch.actualHash !== QUARANTINE.observedSha256) fail('quarantine_target_mismatch');
      } else events = read();
      const event = {
        schema: SCHEMA,
        event_id: input.event_id || id(),
        occurred_at: input.occurred_at || now(),
        type: input.type,
        task_id: input.task_id ?? null,
        attempt_id: input.attempt_id ?? null,
        payload: input.payload,
        previous_sha256: events.at(-1)?.sha256 || ZERO_HASH,
      };
      event.sha256 = sha256(JSON.stringify(eventCore(event)));
      validateEnvelope(event);
      if (events.some(existing => existing.event_id === event.event_id)) {
        const existing = events.find(item => item.event_id === event.event_id);
        const sameRequest = ['type', 'task_id', 'attempt_id', 'payload'].every(key =>
          JSON.stringify(existing[key] ?? null) === JSON.stringify(event[key] ?? null));
        if (!sameRequest) fail('duplicate_event_id');
        return existing;
      }
      const next = [...events, event];
      if (input.type === 'evidence.quarantined') inspectEvidenceFiles(next, evidenceBase, event, false, event.event_id);
      else inspectEvidenceFiles(next, evidenceBase, next.find(item => item.type === 'evidence.quarantined') || null, false, event.event_id);
      project(next);
      const fd = openSync(logPath, 'a', 0o600);
      try {
        writeSync(fd, `${JSON.stringify(event)}\n`);
        fdatasyncSync(fd);
      } finally { closeSync(fd); }
      return event;
    } finally {
      if (lockFd !== undefined) closeSync(lockFd);
      try { unlinkSync(lockPath); } catch (error) { if (error.code !== 'ENOENT') throw error; }
    }
  };
  return {
    path: logPath,
    read,
    append,
    snapshot: () => project(read()),
  };
}

export const DEVELOPMENT_FACTORY_EVENT_SCHEMA = SCHEMA;
