import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp, readFile, readdir, writeFile } from 'node:fs/promises';
import http from 'node:http';
import net from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { compileCartridge } from '../../../../../../../../lib/cartridge-compiler.js';

const root = process.cwd();
const evidence = fileURLToPath(new URL('./', import.meta.url));
const resultPath = join(evidence, 'q2-instructional-continuity-owner-seven-turn-http-result.json');
const retainedPath = join(evidence, 'q2-source-permission-native-journey-result.json');
const retained = JSON.parse(await readFile(retainedPath, 'utf8'));
const turns = retained.plan;
const compiled = compileCartridge(JSON.parse(await readFile(join(root, 'data/cartridges/sec3/s3q02_polynomial_expansion.json'), 'utf8')), { source: 's3q02' });
const catalogText = id => compiled.student_copy_catalog.find(entry => entry.id === id)?.text.en;
assert.equal(turns.length, 7);
const requests = [];
let calls = 0;
const quoteFor = i => [
  'How can I start expanding them without losing any terms?',
  turns[1].student,
  'Is the middle term’s sign right?',
  turns[3].student,
  'How can I organize multiplying the two trinomials so that I include every product?',
  turns[5].student,
  turns[6].student
][i];
const selectionFor = i => [
  'concepts.expands_first_square.recovery_scaffold',
  null,
  'problem_contract.transformations.items.second_square.teaching_support',
  null,
  'problem_contract.transformations.items.multiply_trinomials.teaching_support',
  null,
  null
][i];
function draftFor(i) {
  const selectionId = selectionFor(i);
  const scope = selectionId ? 'current_own' : 'no_current_inquiry';
  const reply = 'I have checked the current message against the available source.';
  return JSON.stringify({ inquiry_scope: scope, learner_quote: quoteFor(i), reply,
    selection_id: selectionId || '__no_relevant_authored_support__' });
}
const fake = http.createServer(async (req, res) => {
  let raw = '';
  for await (const chunk of req) raw += chunk;
  const body = JSON.parse(raw);
  const current = body.messages?.filter(m => m.role === 'user').at(-1)?.content;
  const index = turns.findIndex(t => t.student === current);
  const system = body.messages?.find(m => m.role === 'system')?.content || '';
  const expectedSelection = selectionFor(index);
  requests.push({ body, index, current, joint_envelope_present: system.includes('selection_id')
    && system.includes('CURRENT-MESSAGE INTERPRETATION'),
    selected_source_offered: expectedSelection ? system.includes(expectedSelection) : true });
  calls++;
  if (index < 0 || calls > 7) {
    res.writeHead(500, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: { message: 'unexpected turn or provider call' } }));
    return;
  }
  res.writeHead(200, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify({ id: `fake-${calls}`, choices: [{ message: { role: 'assistant', content: draftFor(index) }, finish_reason: 'stop' }], usage: { prompt_tokens: 10, completion_tokens: 12, total_tokens: 22 } }));
});
const storage = await mkdtemp(join(tmpdir(), 'q2-core-seven-turn-'));
fake.listen(0, '127.0.0.1');
await once(fake, 'listening');
const probe = net.createServer();
probe.listen(0, '127.0.0.1');
await once(probe, 'listening');
const port = probe.address().port;
await new Promise(resolve => probe.close(resolve));
const token = 'q2-core-seven-turn-test-token';
let child = spawn(process.execPath, ['server.js'], { cwd: root, env: {
  ...process.env, PORT: String(port), MAESTRO_LLM_PRIMARY: 'true', MAESTRO_TUTOR_PROFILE: 'production',
  MAESTRO_PRODUCTION_FAIL_CLOSED: 'true', MAESTRO_STUDENT_OPENING: 'deterministic', MAESTRO_TUTOR_TOKEN: token,
  MAESTRO_SESSION_INSIGHTS_ENABLED: 'true', MAESTRO_SESSION_INSIGHT_DIR: storage, DEEPSEEK_API_KEY: 'test-only',
  DEEPSEEK_MODEL: 'deepseek-v4-flash', DEEPSEEK_BASE_URL: `http://127.0.0.1:${fake.address().port}/v1`, DEEPSEEK_TIMEOUT_MS: '5000'
}, stdio: ['ignore', 'pipe', 'pipe'] });
let logs = '';
child.stdout.on('data', b => logs += b);
child.stderr.on('data', b => logs += b);
const base = `http://127.0.0.1:${port}`;
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
async function call(path, body, auth = false) {
  const r = await fetch(base + path, { method: body ? 'POST' : 'GET', headers: {
    'Content-Type': 'application/json', 'X-Maestro-Response-Plane': 'student', 'X-Maestro-Tutor-Profile': 'production',
    ...(auth ? { 'X-Maestro-Tutor-Token': token } : {})
  }, ...(body ? { body: JSON.stringify(body) } : {}) });
  return { status: r.status, body: await r.json() };
}
const session = `q2-source-core-seven-${Date.now()}`;
const transcript = [];
let exported = null;
let snapshot = null;
try {
  let healthy = false;
  for (let i = 0; i < 100; i++) {
    assert.equal(child.exitCode, null, logs);
    try { if ((await fetch(base + '/api/health')).status === 200) { healthy = true; break; } } catch {}
    await wait(50);
  }
  assert.ok(healthy, logs);
  assert.equal((await call('/api/start', { cartridge_id: 's3q02', session_id: session, locale: 'en' })).status, 200);
  for (let i = 0; i < turns.length; i++) {
    const result = await call('/api/chat', { cartridge_id: 's3q02', session_id: session, locale: 'en', message: turns[i].student });
    assert.equal(result.status, 200, JSON.stringify(result));
    transcript.push({ turn: i + 1, student: turns[i].student, tutor: result.body.response || '', meta: result.body.meta || null });
  }
  exported = await call(`/api/session/export?session_id=${encodeURIComponent(session)}&cartridge_id=s3q02`, null, true);
  assert.equal(exported.status, 200);
  for (const f of await readdir(storage)) {
    if (!f.endsWith('.json')) continue;
    const raw = await readFile(join(storage, f), 'utf8');
    if (raw.includes(session)) snapshot = JSON.parse(raw);
  }
  const checks = {
    exact_seven_inputs: transcript.length === 7 && transcript.every((x, i) => x.student === turns[i].student),
    one_mock_per_turn: calls === 7,
    joint_contract_all_turns: requests.length === 7 && requests.every(x => x.joint_envelope_present),
    t1_t3_t5_copy_integrity: transcript[0].tutor === catalogText('concepts.expands_first_square.recovery_scaffold')
      && transcript[2].tutor === catalogText('problem_contract.transformations.items.second_square.teaching_support')
      && transcript[4].tutor === catalogText('problem_contract.transformations.items.multiply_trinomials.teaching_support'),
    t6_next_connected_guidance: transcript[5].tutor === catalogText('problem_contract.transformations.items.full_source.teaching_support'),
    t6_no_error_or_concept_credit: !snapshot?.events?.some(e => e.turn === 6 && ['observed_math_error', 'concept_lit'].includes(e.type))
      && snapshot?.events?.some(e => e.turn === 6 && e.type === 'mode' && e.delta === 0),
    t6_not_completed_early: !snapshot?.events?.some(e => e.turn === 6 && ['verified_solution_completion', 'concept_lit'].includes(e.type)),
    t6_not_claimed_verified: !/verified|correct|completed|mastered/iu.test(transcript[5].tutor),
    t7_correct_solution_copy: transcript[6].tutor === catalogText('solution_routes.verified_result.completion_explanation'),
    t7_solution_provenance: exported.body.analytics?.solution?.completed === true
      && exported.body.analytics.solution.completion_turn === 7
      && exported.body.analytics.tutor_debrief?.solution_completion?.original_turn === 7,
    seven_student_turns_saved: snapshot?.resume_state?.history?.filter(t => t.role === 'user').length === 7,
    export_complete: exported.body.session_complete === true,
    no_false_full_mastery: exported.body.analytics?.tutor_debrief?.mastery?.evidence_scope !== 'verified_conceptual_understanding'
  };
  const out = { schema: 'maestro.q2-instructional-continuity-seven-turn.v1', status: 'COMPLETE_CASES_RECORDED', session_id: session,
    source_hashes: { orchestrator: createHash('sha256').update(await readFile(join(root, 'lib/session-orchestrator.js'))).digest('hex'), selector: createHash('sha256').update(await readFile(join(root, 'lib/authored-teaching-selection.js'))).digest('hex') },
    inputs: turns, transcript, calls, mock_requests: requests.map(r => ({ turn: r.index + 1, current: r.current, selected: selectionFor(r.index) })),
    tutor_export: exported.body, private_snapshot: snapshot, checks,
    resources: { simulated_provider_calls: calls, actual_model_calls: 0, external_calls: 0, cost_usd: 0 },
    limits: ['Local synthetic Tutor responses only; not teaching-quality or learning proof.', 'No native model inference; all seven turns use the exact retained learner inputs.'] };
  for (const [name, ok] of Object.entries(checks)) assert.ok(ok, `failed ${name}`);
  await writeFile(resultPath, JSON.stringify(out, null, 2) + '\n');
  console.log(JSON.stringify({ status: 'PASS', resultPath, calls, checks }, null, 2));
} catch (error) {
  const out = { schema: 'maestro.q2-instructional-continuity-seven-turn.v1', status: 'FAIL', session_id: session,
    source_hashes: { orchestrator: createHash('sha256').update(await readFile(join(root, 'lib/session-orchestrator.js'))).digest('hex'), selector: createHash('sha256').update(await readFile(join(root, 'lib/authored-teaching-selection.js'))).digest('hex') },
    calls, inputs: turns, transcript, mock_requests: requests.map(r => ({ turn: r.index + 1, current: r.current, messages: r.body.messages })),
    tutor_export: exported?.body || null, private_snapshot: snapshot, error: String(error?.stack || error), logs,
    resources: { simulated_provider_calls: calls, actual_model_calls: 0, external_calls: 0, cost_usd: 0 } };
  await writeFile(resultPath, JSON.stringify(out, null, 2) + '\n');
  console.error(JSON.stringify({ status: 'FAIL', resultPath, calls, error: error.message }, null, 2));
  process.exitCode = 1;
} finally {
  if (child) { child.kill('SIGTERM'); await Promise.race([once(child, 'exit'), wait(4000)]); }
  await new Promise(resolve => fake.close(resolve));
}
