#!/usr/bin/env node
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';

const repo = process.cwd();
const serverPath = join(repo, 'server.js');
const cartridgeId = 's3q02';
const port = 43179;
const baseUrl = `http://127.0.0.1:${port}`;
const token = 'q2-resume-persistence-focused-check';
const tempRoot = await mkdtemp(join(tmpdir(), 'maestro-q2-resume-'));
const snapshotDir = join(tempRoot, 'snapshots');
const serverLog = join(tempRoot, 'server.log');
const studentHeaders = {
  'content-type': 'application/json',
  'x-maestro-response-plane': 'student',
  'x-maestro-test-insights': '1',
  'x-maestro-tutor-profile': 'local',
  'x-maestro-locale': 'en',
};
let child;
let logHandle;

async function waitForCartridge() {
  for (let attempt = 0; attempt < 100; attempt += 1) {
    if (child.exitCode !== null) throw new Error(`server exited early (${child.exitCode})`);
    try {
      const response = await fetch(`${baseUrl}/api/cartridge/${cartridgeId}`, {
        headers: { 'x-maestro-response-plane': 'student', 'x-maestro-locale': 'en' },
      });
      if (response.ok) return;
    } catch {}
    await delay(100);
  }
  throw new Error('server did not become ready');
}

async function startServer() {
  logHandle = await import('node:fs/promises').then(({ open }) => open(serverLog, 'a'));
  child = spawn(process.execPath, [serverPath], {
    cwd: repo,
    env: {
      ...process.env,
      PORT: String(port),
      MAESTRO_EXPERT_PILOT: 'true',
      MAESTRO_TUTOR_TOKEN: token,
      MAESTRO_TUTOR_PROFILE: 'local',
      MAESTRO_SESSION_INSIGHTS_ENABLED: 'true',
      MAESTRO_SESSION_INSIGHT_DIR: snapshotDir,
    },
    stdio: ['ignore', logHandle.fd, logHandle.fd],
  });
  await waitForCartridge();
}

async function stopServer() {
  if (child && child.exitCode === null) {
    child.kill();
    await Promise.race([
      new Promise(resolve => child.once('exit', resolve)),
      delay(3000).then(() => { throw new Error('server did not stop'); }),
    ]);
  }
  await logHandle?.close();
  logHandle = null;
  child = null;
}

async function startSession(sessionId, resume) {
  const response = await fetch(`${baseUrl}/api/start`, {
    method: 'POST',
    headers: studentHeaders,
    body: JSON.stringify({ cartridge_id: cartridgeId, session_id: sessionId, resume }),
  });
  assert.equal(response.status, 200, `start ${sessionId} returned ${response.status}`);
  return response.json();
}

const checks = [];
try {
  await startServer();
  const fresh = await startSession('fresh-session', false);
  assert.equal(fresh.resumed, false);
  assert.equal(Object.hasOwn(fresh, 'history'), false, 'fresh start should not return resume history');
  checks.push('fresh start has no resume history');

  const sessionId = 'private-roundtrip';
  const initial = await startSession(sessionId, false);
  assert.equal(initial.resumed, false);
  const privatePath = join(snapshotDir, `${cartridgeId}__${sessionId}.json`);
  const snapshotBeforeRestart = JSON.parse(await readFile(privatePath, 'utf8'));
  const privateHistory = [
    { role: 'assistant', content: 'What is your next step?', teachingTask: { concept: 'distribution', privateId: 't-1' } },
    { role: 'user', content: 'I multiplied each term in the first bracket.', answerTask: { concept: 'distribution', privateId: 'a-1' } },
  ];
  const pendingEvidence = { distribution: { status: 'pending', source: 'check-fixture' } };
  snapshotBeforeRestart.resume_state = {
    history: privateHistory,
    pendingConceptEvidence: pendingEvidence,
  };
  await writeFile(privatePath, `${JSON.stringify(snapshotBeforeRestart, null, 2)}\n`, 'utf8');
  await stopServer();

  await startServer();
  const resumed = await startSession(sessionId, true);
  assert.equal(resumed.resumed, true);
  assert.equal(resumed.resumed_from_snapshot, true);
  assert.deepEqual(resumed.history, privateHistory.map(({ role, content }) => ({ role, content })));
  assert.equal(resumed.analytics?.mastery?.pending_evidence_count, 1);
  assert.ok(resumed.history.every(message => Object.keys(message).sort().join(',') === 'content,role'));
  checks.push('restart round-trip restores ordered public transcript and pending evidence while withholding task metadata');

  const persistedAfterResume = JSON.parse(await readFile(privatePath, 'utf8'));
  assert.deepEqual(persistedAfterResume.resume_state.history, privateHistory, 'internal task metadata must survive resume persistence');
  assert.deepEqual(persistedAfterResume.resume_state.pendingConceptEvidence, pendingEvidence);
  checks.push('internal answerTask/teachingTask metadata survives the resume and subsequent snapshot');

  const authHeaders = { 'x-maestro-tutor-token': token, 'x-maestro-locale': 'en' };
  for (const endpoint of [
    `/api/session/export?session_id=${sessionId}&cartridge_id=${cartridgeId}`,
    `/api/session/report?session_id=${sessionId}&cartridge_id=${cartridgeId}`,
  ]) {
    const response = await fetch(`${baseUrl}${endpoint}`, { headers: authHeaders });
    assert.equal(response.status, 200, `${endpoint} returned ${response.status}`);
    const body = await response.json();
    assert.equal(Object.hasOwn(body, 'resume_state'), false, `${endpoint} leaked private resume state`);
    assert.equal(Object.hasOwn(body, 'history'), false, `${endpoint} leaked transcript`);
  }
  const sessionList = await fetch(`${baseUrl}/api/tutor/sessions?student_id=&cartridge_id=${cartridgeId}`, { headers: authHeaders });
  assert.equal(sessionList.status, 200);
  assert.equal(JSON.stringify(await sessionList.json()).includes('privateId'), false, 'tutor list leaked private turn metadata');
  checks.push('export, report, and tutor session list remain transcript/private-metadata free');

  const legacyId = 'legacy-snapshot';
  await startSession(legacyId, false);
  const legacyPath = join(snapshotDir, `${cartridgeId}__${legacyId}.json`);
  const legacy = JSON.parse(await readFile(legacyPath, 'utf8'));
  delete legacy.resume_state;
  await writeFile(legacyPath, `${JSON.stringify(legacy, null, 2)}\n`, 'utf8');
  await stopServer();
  await startServer();
  const legacyResume = await startSession(legacyId, true);
  assert.equal(legacyResume.resumed, true);
  assert.deepEqual(legacyResume.history, []);
  assert.equal(legacyResume.analytics?.mastery?.pending_evidence_count, 0);
  checks.push('legacy snapshot resumes honestly with empty transcript/evidence; no fabricated history');

  const report = {
    status: 'focused_check_pass',
    task: 'Q2 session-resume persistence correction',
    observed_defect: 'persisted analytics snapshots retained only a pending-evidence count and no ordered transcript; resume reset history and evidence to empty',
    hypothesis: 'private resume_state persisted alongside the existing snapshot, restored only by internal resume, plus role/content-only Student hydration, fixes the loss while existing export/report/list contracts remain transcript-free',
    checks,
    actual_provider_calls: 0,
    actual_product_session_claimed: false,
    note: 'This is an isolated real-server restart check with fixture resume_state, not an actual learner-session acceptance claim.',
  };
  console.log(JSON.stringify(report, null, 2));
} finally {
  await stopServer();
  await rm(tempRoot, { recursive: true, force: true });
}
