import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { openDevelopmentFactoryLedger } from '../lib/development-factory-ledger.js';

const root = mkdtempSync(join(tmpdir(), 'maestro-factory-control-'));
const cli = fileURLToPath(new URL('./development-factory-control.js', import.meta.url));
const reportCli = fileURLToPath(new URL('./development-factory-report.js', import.meta.url));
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
function invokeQuarantine(cwd, ledgerDir, resolutionPath) {
  return spawnSync(process.execPath, [cli, 'quarantine', resolutionPath], {
    cwd, encoding: 'utf8',
    env: { ...process.env, MAESTRO_FACTORY_WORKSPACE: cwd, MAESTRO_FACTORY_DATA_DIR: ledgerDir },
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

  // Exercise the one authorized recovery on a byte-for-byte journal copy and
  // copied attachments. The real append-only journal/evidence are never edited.
  const sourceRoot = resolve(process.env.MAESTRO_FACTORY_CONTROL_VERIFIER_SOURCE_ROOT || process.cwd());
  const originalEvents = readFileSync(join(sourceRoot, 'data/development-factory/events.jsonl'));
  const historicalEvents = originalEvents.toString('utf8').trimEnd().split(/\r?\n/).map(line => JSON.parse(line));
  const quarantineIndex = historicalEvents.findIndex(item => item.type === 'evidence.quarantined');
  const sourceAlreadyQuarantined = quarantineIndex >= 0;
  const preQuarantineEvents = sourceAlreadyQuarantined ? historicalEvents.slice(0, quarantineIndex) : historicalEvents;
  assert.equal(preQuarantineEvents.at(-1)?.sha256, 'fff379e45ae26a69a33a37e86f2623a59e8f7f83d57d476f7e67d5972493e5df',
    'the disposable pre-quarantine fixture must end at the bound journal anchor');
  const preQuarantineJournal = sourceAlreadyQuarantined
    ? Buffer.from(`${preQuarantineEvents.map(item => JSON.stringify(item)).join('\n')}\n`)
    : originalEvents;
  const recoveryRoot = join(root, 'recovery-workspace');
  const recoveryLedger = join(recoveryRoot, 'data/development-factory');
  mkdirSync(recoveryLedger, { recursive: true });
  writeFileSync(join(recoveryLedger, 'events.jsonl'), preQuarantineJournal);
  for (const reference of historicalEvents.flatMap(item => item.payload.evidence || [])) {
    const source = resolve(sourceRoot, reference.path);
    const target = resolve(recoveryRoot, reference.path);
    mkdirSync(dirname(target), { recursive: true });
    copyFileSync(source, target);
  }
  const resolution = {
    task_id: 'R1-08-ledger-cwd-finalization',
    attempt_id: 'ba1a18b2-b48d-4f9b-9e6f-a79f35549e2a',
    payload: {
      target_event_id: '679524c1-fde8-43a9-b636-9e9230762fe3',
      path: 'data/development-factory/evidence/r1-08-ledger-cwd-finalization.json',
      expected_sha256: 'e5facabede65300bcafdd8eb32da035484c1b6d835b574f9de20c6bad10fdd03',
      observed_sha256: 'd2badfe0d1c789c85b727a4ca8d76c0264316642c0e516b93a7589217d138fba',
      anchor_sha256: 'fff379e45ae26a69a33a37e86f2623a59e8f7f83d57d476f7e67d5972493e5df',
      reason: 'Coordinator finalized the attempt before the worker finished writing its evidence; exact original bytes are unavailable.',
    },
  };
  const resolutionPath = join(recoveryRoot, 'resolution.json');
  writeFileSync(resolutionPath, JSON.stringify(resolution, null, 2));
  const badResolutions = [
    { ...resolution, task_id: 'wrong-task' },
    { ...resolution, attempt_id: 'wrong-attempt' },
    { ...resolution, payload: { ...resolution.payload, target_event_id: 'wrong-event' } },
    { ...resolution, payload: { ...resolution.payload, path: 'wrong/path.json' } },
    { ...resolution, payload: { ...resolution.payload, expected_sha256: 'a'.repeat(64) } },
    { ...resolution, payload: { ...resolution.payload, observed_sha256: 'b'.repeat(64) } },
    { ...resolution, payload: { ...resolution.payload, anchor_sha256: 'c'.repeat(64) } },
  ];
  for (const bad of badResolutions) {
    writeFileSync(resolutionPath, JSON.stringify(bad));
    result = invokeQuarantine(recoveryRoot, recoveryLedger, resolutionPath);
    assert.equal(result.status, 1);
    assert.match(result.stderr, /factory_ledger:quarantine_|factory_ledger:invalid_evidence_quarantine/);
    checks++;
  }
  writeFileSync(resolutionPath, JSON.stringify({ ...resolution, payload: { ...resolution.payload, extra: 'must fail' } }));
  result = invokeQuarantine(recoveryRoot, recoveryLedger, resolutionPath);
  assert.equal(result.status, 1); assert.match(result.stderr, /invalid_evidence_quarantine/); checks++;

  writeFileSync(resolutionPath, JSON.stringify(resolution));
  result = invokeQuarantine(recoveryRoot, recoveryLedger, resolutionPath);
  assert.equal(result.status, 0, result.stderr);
  assert.equal(JSON.parse(result.stdout).status, 'blocked'); checks++;
  const afterQuarantineBytes = readFileSync(join(recoveryLedger, 'events.jsonl'));
  result = invokeQuarantine(recoveryRoot, recoveryLedger, resolutionPath);
  assert.equal(result.status, 1);
  assert.match(result.stderr, /factory_ledger:quarantine_anchor_mismatch/);
  assert.equal(readFileSync(join(recoveryLedger, 'events.jsonl')).equals(afterQuarantineBytes), true); checks += 2;
  mkdirSync(join(recoveryRoot, 'src'), { recursive: true });
  writeFileSync(join(recoveryRoot, 'src', 'unrelated.js'), 'unrelated intake fixture');
  const latestScope = preQuarantineEvents.filter(item => item.type === 'scope.revised').at(-1).payload.revision_id;
  const unrelatedPacketPath = join(recoveryRoot, 'unrelated-task.json');
  writeFileSync(unrelatedPacketPath, JSON.stringify({
    schema: 'maestro-development-factory-task-packet-v1',
    scope_revision: { revision_id: 'quarantine-recovery-test-scope', previous_revision_id: latestScope,
      version: 'test', reason: 'verify unrelated intake remains available', approved_by: 'local verifier',
      added: ['REQ-UNRELATED'], removed: [], deferred: [], reopened: [] },
    task: { task_id: 'quarantine-recovery-unrelated-intake', title: 'Unrelated intake remains available',
      requirement_ids: ['REQ-UNRELATED'], requirement_version: 'test', depends_on: [],
      acceptance_criteria: ['a valid unrelated packet is admitted'], baseline_paths: ['src/unrelated.js'],
      allowed_paths: ['src/'], execution: { allowed_actors: ['local-test'], allowed_providers: ['none'],
        data_scope: 'local-only', max_attempts: 1 }, identity_requirements: {}, expected_evidence: ['local fixture'],
      review_policy: { criteria_version: 'test', independent_reviewer: true, allowed_reviewers: ['test-reviewer'] },
      failure_action: 'retain', resume_point: 'inspect' },
  }));
  const intake = spawnSync(process.execPath, [cli, 'intake', unrelatedPacketPath], {
    cwd: recoveryRoot, encoding: 'utf8', env: { ...process.env,
      MAESTRO_FACTORY_WORKSPACE: recoveryRoot, MAESTRO_FACTORY_DATA_DIR: recoveryLedger },
  });
  assert.equal(intake.status, 0, intake.stderr);
  assert.equal(JSON.parse(intake.stdout).task_id, 'quarantine-recovery-unrelated-intake'); checks++;
  const report = spawnSync(process.execPath, [reportCli, '--dir', recoveryLedger], {
    cwd: recoveryRoot, encoding: 'utf8', env: { ...process.env },
  });
  assert.equal(report.status, 0, report.stderr);
  assert.match(report.stdout, /\[BLOCKED\] R1-08-ledger-cwd-finalization/);
  assert.match(report.stdout, /QUARANTINED EVIDENCE: data\/development-factory\/evidence\/r1-08-ledger-cwd-finalization\.json/);
  assert.match(report.stdout, /R1-08-ledger-cwd-finalization remains BLOCKED \/ UNVERIFIED/);
  assert.match(report.stdout, /\[PROPOSED\] quarantine-recovery-unrelated-intake/);
  assert.match(report.stdout, /135974 ms/);
  assert.doesNotMatch(report.stdout, /\[ACCEPTED\] R1-08-ledger-cwd-finalization/); checks += 5;

  if (sourceAlreadyQuarantined) {
    // Separately inspect a full copy of the current already-quarantined source
    // journal so events recorded after quarantine remain present and ordered.
    const sourceCopyLedger = join(root, 'already-quarantined-source', 'data/development-factory');
    mkdirSync(sourceCopyLedger, { recursive: true });
    writeFileSync(join(sourceCopyLedger, 'events.jsonl'), originalEvents);
    const fullSourceCopy = readFileSync(join(sourceCopyLedger, 'events.jsonl'));
    const copiedLedger = openDevelopmentFactoryLedger({ directory: sourceCopyLedger, evidenceRoot: recoveryRoot });
    assert.equal(copiedLedger.read().length, historicalEvents.length);
    assert.equal(copiedLedger.snapshot().tasks.get(resolution.task_id).status, 'blocked');
    const duplicateRecovery = invokeQuarantine(recoveryRoot, sourceCopyLedger, resolutionPath);
    assert.equal(duplicateRecovery.status, 1);
    assert.match(duplicateRecovery.stderr, /factory_ledger:quarantine_anchor_mismatch/);
    assert.equal(readFileSync(join(sourceCopyLedger, 'events.jsonl')).equals(fullSourceCopy), true); checks += 4;
    const sourceReport = spawnSync(process.execPath, [reportCli, '--dir', sourceCopyLedger], {
      cwd: recoveryRoot, encoding: 'utf8', env: { ...process.env },
    });
    assert.equal(sourceReport.status, 0, sourceReport.stderr);
    assert.match(sourceReport.stdout, /R1-08-ledger-cwd-finalization remains BLOCKED \/ UNVERIFIED/);
    assert.equal(readFileSync(join(sourceCopyLedger, 'events.jsonl')).equals(fullSourceCopy), true); checks += 2;
  }

  const quarantinedLedger = openDevelopmentFactoryLedger({ directory: recoveryLedger, evidenceRoot: recoveryRoot,
    reviewerCredentials: { 'luna-reviewer': 'test-review-token' } });
  assert.throws(() => quarantinedLedger.append({ type: 'task.reopened', task_id: resolution.task_id,
    payload: { reason: 'forbidden retry' } }), /quarantined_task_terminal/); checks++;
  assert.throws(() => quarantinedLedger.append({ type: 'review.recorded', task_id: resolution.task_id,
    attempt_id: resolution.attempt_id, payload: { reviewer: 'luna-reviewer', criteria_version: 'R1-08-v1',
      verdict: 'accepted', evidence_sha256: [resolution.payload.expected_sha256], findings: [] },
    reviewer_token: 'test-review-token' }), /quarantined_task_terminal/); checks++;
  assert.equal(quarantinedLedger.snapshot().tasks.get(resolution.task_id).status, 'blocked'); checks++;

  // Changed quarantined bytes and an independently changed attachment remain fatal.
  const quarantinedPath = resolve(recoveryRoot, resolution.payload.path);
  const quarantinedBytes = readFileSync(quarantinedPath);
  writeFileSync(quarantinedPath, Buffer.concat([quarantinedBytes, Buffer.from('tampered')]));
  assert.throws(() => quarantinedLedger.read(), /factory_ledger:evidence_hash_mismatch/); checks++;
  writeFileSync(quarantinedPath, quarantinedBytes);
  const secondReference = historicalEvents.flatMap(item => item.payload.evidence || [])
    .find(item => item.path !== resolution.payload.path);
  const secondPath = resolve(recoveryRoot, secondReference.path);
  const secondBytes = readFileSync(secondPath);
  writeFileSync(secondPath, Buffer.concat([secondBytes, Buffer.from('second-corruption')]));
  assert.throws(() => quarantinedLedger.read(), /factory_ledger:evidence_hash_mismatch/); checks++;
  writeFileSync(secondPath, secondBytes);

  const quarantinedLog = readFileSync(quarantinedLedger.path, 'utf8');
  writeFileSync(quarantinedLedger.path, quarantinedLog.replace('"type":"evidence.quarantined"', '"type":"evidence.quarantinex"'));
  assert.throws(() => quarantinedLedger.read(), /factory_ledger:hash_chain_mismatch|factory_ledger:unknown_event_type/); checks++;
  writeFileSync(quarantinedLedger.path, quarantinedLog);
  assert.equal(readFileSync(join(recoveryLedger, 'events.jsonl')).subarray(0, preQuarantineJournal.length)
    .equals(preQuarantineJournal), true);
  assert.equal(readFileSync(join(sourceRoot, 'data/development-factory/events.jsonl')).equals(originalEvents), true); checks += 2;
  assert.equal(readFileSync(join(sourceRoot, 'data/development-factory/evidence/r1-08-ledger-cwd-finalization.json'))
    .equals(readFileSync(join(recoveryRoot, resolution.payload.path))), true); checks++;
  if (!process.env.MAESTRO_FACTORY_CONTROL_VERIFIER_SOURCE_ROOT) {
    // Run the same verifier against the disposable post-quarantine journal. This
    // covers the restart case without altering the authoritative source ledger.
    const nested = spawnSync(process.execPath, [fileURLToPath(import.meta.url)], {
      cwd: process.cwd(), encoding: 'utf8', env: { ...process.env,
        MAESTRO_FACTORY_CONTROL_VERIFIER_SOURCE_ROOT: recoveryRoot },
    });
    assert.equal(nested.status, 0, `${nested.stderr}\n${nested.stdout}`);
    assert.match(nested.stdout, /DEVELOPMENT FACTORY CONTROL: GREEN/); checks++;
  }
  console.log(`DEVELOPMENT FACTORY CONTROL: GREEN (${checks} CLI/recovery checks; copied local evidence only, no provider calls)`);
} finally {
  rmSync(root, { recursive: true, force: true });
}
