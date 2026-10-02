import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import http from 'node:http';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createSessionAnalytics, buildSessionAnalytics, recordSessionTurn } from '../../../../../../../../lib/session-analytics.js';

const root = process.cwd(); const evidence = dirname(fileURLToPath(import.meta.url));
const storage = await mkdtemp(join(tmpdir(), 'q2-tutor-ratio-'));
const token = 'q2-ratio-local-test'; let child; let port;
const probe = http.createServer(); await new Promise(resolve => probe.listen(0, '127.0.0.1', resolve));
port = probe.address().port; await new Promise(resolve => probe.close(resolve));
const base = `http://127.0.0.1:${port}`;
const headers = { 'content-type': 'application/json', 'x-maestro-response-plane': 'student',
  'x-maestro-test-insights': '1', 'x-maestro-tutor-profile': 'local', 'x-maestro-locale': 'en' };
const ids = ['known-zero', 'zero-ratio', 'known-positive', 'legacy-ratio', 'unknown-ratio',
  'invalid-negative-ratio', 'invalid-overone-ratio', 'invalid-counts', 'fractional-counts'];
const checks = [];
async function startServer() {
  child = spawn(process.execPath, ['server.js'], { cwd: root, env: { ...process.env, PORT: String(port),
    MAESTRO_TUTOR_TOKEN: token, MAESTRO_TUTOR_PROFILE: 'local', MAESTRO_SESSION_INSIGHTS_ENABLED: 'true',
    MAESTRO_SESSION_INSIGHT_DIR: storage }, stdio: 'ignore' });
  for (let i = 0; i < 100; i++) {
    if (child.exitCode !== null) throw new Error('server exited before health check');
    try { if ((await fetch(`${base}/api/health`)).ok) return; } catch {}
    await new Promise(resolve => setTimeout(resolve, 50));
  }
  throw new Error('server did not start');
}
async function stopServer() {
  if (child && child.exitCode === null) {
    child.kill('SIGTERM');
    await Promise.race([once(child, 'exit'), new Promise(resolve => setTimeout(resolve, 3000))]);
  }
  child = null;
}
async function startSession(id, resume) {
  const response = await fetch(`${base}/api/start`, { method: 'POST', headers,
    body: JSON.stringify({ cartridge_id: 's3q02', session_id: id, resume }) });
  assert.equal(response.status, 200, `start ${id}: ${response.status}`); return response.json();
}
const fileFor = id => join(storage, `s3q02__${id}.json`);
const snapshots = {};
try {
  await startServer();
  for (const id of ids) {
    await startSession(id, false); snapshots[id] = JSON.parse(await readFile(fileFor(id), 'utf8'));
    snapshots[id].resume_state.questionThreads = { schema: 'maestro.question-threads.v1', threads: [],
      confirmation_target_thread_id: null, legacy_pending_unknown: false, unbound_deliveries: [] };
    delete snapshots[id].resume_state.learnerQuestionLifecycle;
  }
  const zero = snapshots['known-zero'];
  zero.analytics.quality.tutor_questions = 0; zero.analytics.quality.tutor_turns = 0;
  zero.analytics.quality.tutor_question_ratio = null; zero.analytics.quality.tutor_question_ratio_basis = 'computed_from_counts';
  await writeFile(fileFor('known-zero'), JSON.stringify(zero));
  const positive = snapshots['known-positive'];
  positive.analytics.quality.tutor_questions = 1; positive.analytics.quality.tutor_turns = 4;
  positive.analytics.quality.tutor_question_ratio = 0.25; positive.analytics.quality.tutor_question_ratio_basis = 'computed_from_counts';
  await writeFile(fileFor('known-positive'), JSON.stringify(positive));
  const zeroRatio = snapshots['zero-ratio']; zeroRatio.analytics.quality.tutor_questions = 0;
  zeroRatio.analytics.quality.tutor_turns = 4; zeroRatio.analytics.quality.tutor_question_ratio = 0;
  zeroRatio.analytics.quality.tutor_question_ratio_basis = 'computed_from_counts';
  await writeFile(fileFor('zero-ratio'), JSON.stringify(zeroRatio));
  const legacy = snapshots['legacy-ratio']; delete legacy.analytics.quality.tutor_questions; delete legacy.analytics.quality.tutor_turns;
  legacy.analytics.quality.tutor_question_ratio = 0.4; delete legacy.analytics.quality.tutor_question_ratio_basis;
  await writeFile(fileFor('legacy-ratio'), JSON.stringify(legacy));
  const unknown = snapshots['unknown-ratio']; delete unknown.analytics.quality.tutor_questions; delete unknown.analytics.quality.tutor_turns;
  unknown.analytics.quality.tutor_question_ratio = null; delete unknown.analytics.quality.tutor_question_ratio_basis;
  await writeFile(fileFor('unknown-ratio'), JSON.stringify(unknown));
  for (const [id, ratio] of [['invalid-negative-ratio', -0.5], ['invalid-overone-ratio', 1.5]]) {
    const item = snapshots[id]; delete item.analytics.quality.tutor_questions; delete item.analytics.quality.tutor_turns;
    item.analytics.quality.tutor_question_ratio = ratio; await writeFile(fileFor(id), JSON.stringify(item));
  }
  const badCounts = snapshots['invalid-counts']; badCounts.analytics.quality.tutor_questions = 5;
  badCounts.analytics.quality.tutor_turns = 2; badCounts.analytics.quality.tutor_question_ratio = null;
  await writeFile(fileFor('invalid-counts'), JSON.stringify(badCounts));
  const fractional = snapshots['fractional-counts']; fractional.analytics.quality.tutor_questions = 0.5;
  fractional.analytics.quality.tutor_turns = 1; fractional.analytics.quality.tutor_question_ratio = null;
  await writeFile(fileFor('fractional-counts'), JSON.stringify(fractional));
  await stopServer(); await startServer();
  for (const id of ids) {
    const before = JSON.parse(await readFile(fileFor(id), 'utf8'));
    const resumed = await startSession(id, true);
    const after = JSON.parse(await readFile(fileFor(id), 'utf8'));
    const q = resumed.analytics.quality;
    checks.push({ id, resumed: resumed.resumed, ratio: q.tutor_question_ratio,
      questions: q.tutor_questions, turns: q.tutor_turns, basis: q.tutor_question_ratio_basis,
      completion_turn_before: before.analytics.solution?.completion_turn ?? before.analytics.mastery?.completion_turn ?? null,
      completion_turn_after: after.analytics.solution?.completion_turn ?? after.analytics.mastery?.completion_turn ?? null,
      completed_at_before: before.completed_at, completed_at_after: after.completed_at,
      solution_completion_equal: JSON.stringify(before.solution_completion || null) === JSON.stringify(after.solution_completion || null),
      open_concern_pending_before: before.open_concern_pending, open_concern_pending_after: after.open_concern_pending,
      thread_state_equal: JSON.stringify(before.resume_state?.questionThreads || before.resume_state?.learnerQuestionLifecycle || null)
        === JSON.stringify(after.resume_state?.questionThreads || after.resume_state?.learnerQuestionLifecycle || null) });
    if (id === 'known-zero') assert.deepEqual([q.tutor_questions, q.tutor_turns, q.tutor_question_ratio], [0, 0, null]);
    if (id === 'zero-ratio') assert.deepEqual([q.tutor_questions, q.tutor_turns, q.tutor_question_ratio], [0, 4, 0]);
    if (id === 'known-positive') assert.deepEqual([q.tutor_questions, q.tutor_turns, q.tutor_question_ratio], [1, 4, 0.25]);
    if (id === 'legacy-ratio') assert.deepEqual([q.tutor_questions, q.tutor_turns, q.tutor_question_ratio, q.tutor_question_ratio_basis],
      [null, null, 0.4, 'legacy_observed_counts_unknown']);
    if (id === 'unknown-ratio') assert.deepEqual([q.tutor_questions, q.tutor_turns, q.tutor_question_ratio], [null, null, null]);
    if (id === 'invalid-negative-ratio' || id === 'invalid-overone-ratio' || id === 'invalid-counts' || id === 'fractional-counts')
      assert.deepEqual([q.tutor_questions, q.tutor_turns, q.tutor_question_ratio], [null, null, null]);
    assert.equal(checks.at(-1).thread_state_equal, true);
    assert.equal(checks.at(-1).solution_completion_equal, true);
    assert.deepEqual([checks.at(-1).completion_turn_before, checks.at(-1).completion_turn_after],
      [checks.at(-1).completion_turn_before, checks.at(-1).completion_turn_before]);
    const exportResponse = await fetch(`${base}/api/session/export?session_id=${id}&cartridge_id=s3q02`,
      { headers: { 'x-maestro-tutor-token': token } });
    assert.equal(exportResponse.status, 200); const exported = await exportResponse.json();
    assert.equal(Object.hasOwn(exported, 'resume_state'), false);
    assert.deepEqual([exported.analytics.quality.tutor_questions, exported.analytics.quality.tutor_turns,
      exported.analytics.quality.tutor_question_ratio], [q.tutor_questions, q.tutor_turns, q.tutor_question_ratio]);
  }
  const legacyState = createSessionAnalytics(); legacyState.tutorQuestions = null; legacyState.tutorTurns = null;
  legacyState.tutorQuestionRatioObserved = 0.4;
  recordSessionTurn({ analytics: legacyState }, { visibleReply: 'What should happen next?', mode: 'tutor', conceptDelta: 0 });
  const continued = buildSessionAnalytics({ analytics: legacyState, conceptStates: {} }).quality;
  assert.deepEqual([continued.tutor_questions, continued.tutor_turns, continued.tutor_question_ratio], [null, null, 0.4]);
  checks.push({ id: 'legacy-continued-session', questions: continued.tutor_questions, turns: continued.tutor_turns,
    ratio: continued.tutor_question_ratio, basis: continued.tutor_question_ratio_basis });
  const result = { status: 'pass', task_id: 'R4-Q2-TUTOR-RATIO-PERSISTENCE', checks,
    external_provider_calls: 0, product_chat_calls: 0, actual_product_session_claimed: false,
    note: 'Local deterministic server restart/export using seeded synthetic snapshots; not a student lesson.' };
  await writeFile(join(evidence, 'q2-tutor-ratio-persistence-result.json'), JSON.stringify(result, null, 2));
  console.log(JSON.stringify(result, null, 2));
} finally { await stopServer(); await rm(storage, { recursive: true, force: true }); }
