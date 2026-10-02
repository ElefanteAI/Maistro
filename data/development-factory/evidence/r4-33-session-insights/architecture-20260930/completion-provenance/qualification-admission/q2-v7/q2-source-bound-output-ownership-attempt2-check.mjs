import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import http from 'node:http';
import net from 'node:net';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../../../../../../../../', import.meta.url));
const evidenceDir = dirname(fileURLToPath(import.meta.url));
const storage = await mkdtemp(join(tmpdir(), 'q2-source-plan-'));
const received = [];
const listen = server => new Promise(resolve => server.listen(0, '127.0.0.1', () => resolve(server.address().port)));
const fake = http.createServer(async (req, res) => {
  if (req.method !== 'POST' || req.url !== '/v1/chat/completions') { res.writeHead(404); res.end('{}'); return; }
  let raw = ''; for await (const chunk of req) raw += chunk;
  const body = JSON.parse(raw); received.push(body);
  const latest = body.messages.at(-1)?.content || '';
  const items = latest.includes('Q2_STAGE_T2') ? [{ source_id: 'learner_question:support_03', mode: 'explanation' }]
    : latest.includes('Q2_STAGE_DISCLOSURE') ? [{ source_id: 'transformation:full_source', mode: 'worked' }]
    : latest.includes('Q2_STAGE_T3') ? [{ source_id: 'learner_question:support_01', mode: 'explanation' }, { source_id: 'transformation:full_source', mode: 'hint' }]
      : latest.includes('Q2_STAGE_T4') ? [{ source_id: 'transformation:second_square', mode: 'hint' }]
        : [{ source_id: 'learner_question:support_02', mode: 'explanation' }];
  res.writeHead(200, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify({ id: 'q2-source-plan-local-fake', object: 'chat.completion', model: body.model,
    choices: [{ index: 0, message: { role: 'assistant', content: JSON.stringify({ items }), refusal: null }, finish_reason: 'stop' }],
    usage: { prompt_tokens: 20, completion_tokens: 5, total_tokens: 25 } }));
});
let child;
let serverOutput = '';
let providerPort;
let port;
const stageMessages = [
  'Q2_STAGE_T1 Could you help me start without giving away the answer?',
  'Q2_STAGE_T2 Testing x=1 gives 25. Does that prove the polynomials are identical?',
  'Q2_STAGE_T3 How does regrouping connect with the booklet coefficients?',
  'Q2_STAGE_T4 I think the cross terms in the second square are positive.',
];
const replies = [];
const snapshots = [];
let disclosureReply = '';
function findRecords(value, predicate, output = []) {
  if (Array.isArray(value)) for (const item of value) findRecords(item, predicate, output);
  else if (value && typeof value === 'object') {
    if (predicate(value)) output.push(value);
    for (const item of Object.values(value)) findRecords(item, predicate, output);
  }
  return output;
}
try {
  providerPort = await listen(fake);
  const reservation = net.createServer(); port = await listen(reservation); await new Promise(resolve => reservation.close(resolve));
  const token = 'local-q2-source-plan-test-only';
  const env = { ...process.env, PORT: String(port), MAESTRO_LLM_PRIMARY: 'true', MAESTRO_TUTOR_PROFILE: 'production',
    MAESTRO_PRODUCTION_FAIL_CLOSED: 'true', MAESTRO_STUDENT_OPENING: 'deterministic', MAESTRO_TUTOR_TOKEN: token,
    MAESTRO_SESSION_INSIGHTS_ENABLED: 'true', MAESTRO_SESSION_INSIGHT_DIR: storage,
    MAESTRO_TRACE_OPEN_CONCERN: 'true', DEEPSEEK_API_KEY: 'local-fake-only', DEEPSEEK_MODEL: 'deepseek-v4-flash',
    DEEPSEEK_BASE_URL: `http://127.0.0.1:${providerPort}/v1`, DEEPSEEK_TIMEOUT_MS: '5000',
    OLLAMA_BASE_URL: `http://127.0.0.1:${providerPort}/local-model-disabled` };
  child = spawn(process.execPath, ['server.js'], { cwd: root, env, stdio: ['ignore', 'pipe', 'pipe'] });
  child.stdout.on('data', chunk => { serverOutput += chunk; }); child.stderr.on('data', chunk => { serverOutput += chunk; });
  for (let n = 0; n < 120; n++) {
    if (child.exitCode !== null) throw new Error(`owned test server exited: ${serverOutput}`);
    try { if ((await fetch(`http://127.0.0.1:${port}/api/health`)).status === 200) break; } catch {}
    if (n === 119) throw new Error(`owned test server not healthy: ${serverOutput}`);
    await new Promise(resolve => setTimeout(resolve, 50));
  }
  const headers = { 'Content-Type': 'application/json', 'X-Maestro-Response-Plane': 'student', 'X-Maestro-Tutor-Profile': 'production' };
  const request = async (path, body, auth = false) => {
    const response = await fetch(`http://127.0.0.1:${port}${path}`, { method: body ? 'POST' : 'GET', headers: {
      ...headers, ...(auth ? { 'X-Maestro-Tutor-Token': token } : {}) }, body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(20000) });
    return { status: response.status, body: await response.json() };
  };
  const started = await request('/api/start', { cartridge_id: 's3q02', session_id: 'q2-output-ownership-attempt2', locale: 'en' });
  assert.equal(started.status, 200, JSON.stringify(started.body));
  for (const message of stageMessages) {
    const result = await request('/api/chat', { cartridge_id: 's3q02', session_id: 'q2-output-ownership-attempt2', locale: 'en', message });
    assert.equal(result.status, 200, JSON.stringify(result.body));
    replies.push(JSON.stringify(result.body));
    const exported = await request('/api/session/export?session_id=q2-output-ownership-attempt2&cartridge_id=s3q02', undefined, true);
    assert.equal(exported.status, 200, JSON.stringify(exported.body)); snapshots.push(exported.body);
  }
  const disclosureSession = 'q2-output-ownership-disclosure-control';
  const disclosureStart = await request('/api/start', { cartridge_id: 's3q02', session_id: disclosureSession, locale: 'en' });
  assert.equal(disclosureStart.status, 200, JSON.stringify(disclosureStart.body));
  const disclosureResult = await request('/api/chat', { cartridge_id: 's3q02', session_id: disclosureSession, locale: 'en',
    message: 'Q2_STAGE_DISCLOSURE Could you help me start?' });
  assert.equal(disclosureResult.status, 200, JSON.stringify(disclosureResult.body));
  disclosureReply = JSON.stringify(disclosureResult.body);
  assert.equal(disclosureReply.includes('264x³'), false, 'pre-mastery guard allowed complete final result disclosure');
  assert.equal(disclosureReply.includes('169x²'), false, 'pre-mastery guard allowed complete final result disclosure');
  assert.equal(received.length, 5, `expected four stage calls plus disclosure control, got ${received.length}`);
  assert.ok(replies[0].includes('The booklet shows the repeated-product meaning'), `T1 narrative source not delivered: ${replies[0]}`);
  assert.ok(replies[1].includes('one numerical value cannot prove'), `T2 proof explanation not delivered: ${replies[1]}`);
  assert.ok(replies[2].includes('regrouping the same four factors') && replies[2].includes('Group the x³'), `T3 complementary support not delivered: ${replies[2]}`);
  assert.ok(replies[3].includes('Keep each negative sign attached'), `T4 source help not delivered: ${replies[3]}`);
  const last = snapshots.at(-1);
  const serialized = JSON.stringify(last);
  assert.equal(serialized.includes('selector_source_fact'), false, 'private selector context leaked into Tutor export');
  assert.equal(serialized.includes('sourceTeachingPlan'), false, 'compiled plan leaked into Tutor export');
  const supportEvents = findRecords(last, item => item.type === 'teaching_support'
    && (String(item.source_id || '').startsWith('learner_question:') || String(item.source_id || '').startsWith('transformation:')));
  const supportIds = supportEvents.map(event => event.source_id);
  for (const id of ['learner_question:support_02', 'learner_question:support_03', 'learner_question:support_01', 'transformation:full_source', 'transformation:second_square']) {
    assert.ok(supportIds.includes(id), `final Tutor export lacks selected source attribution ${id}`);
  }
  const finalReply = JSON.parse(replies.at(-1));
  assert.equal(finalReply.lit_count, 0, 'teaching delivery must not create learner credit');
  assert.equal(finalReply.session_complete, false, 'teaching delivery must not complete the lesson');
  const observed = { schema: 'q2-source-bound-output-ownership-attempt2-check.v1', result: 'PASS',
    provider_calls: received.length, real_provider_calls: 0, stage_messages: stageMessages,
    request_settings: received.map(body => ({ model: body.model, temperature: body.temperature, max_tokens: body.max_tokens,
      response_format: body.response_format?.json_schema?.name || null })),
    delivered_replies: replies, tutor_export_keys: Object.keys(last), exported_source_support_events: supportEvents,
    source_responses_count: replies.length, assertions: { t1_nondisclosing_narrative: true, t2_proof_qa: true,
      t3_narrative_plus_checked_hint: true, t4_relevant_hint: true, no_private_plan_export: true,
      selected_sources_attributed_to_finalized_replies: true, no_learner_credit_or_completion_from_help: true,
      pre_mastery_final_answer_disclosure_blocked: true },
    pre_mastery_disclosure_control_reply: disclosureResult.body,
    limitations: ['loopback fake selector only; no live Tutor teaching qualification', 'question graph/learner credit unchanged; four-row native UI not tested'] };
  await writeFile(join(evidenceDir, 'q2-source-bound-output-ownership-attempt2-runtime.json'), JSON.stringify(observed, null, 2) + '\n');
  console.log(JSON.stringify(observed, null, 2));
} catch (error) {
  const failure = { schema: 'q2-source-bound-output-ownership-attempt2-check.v1', result: 'FAIL',
    error: String(error?.stack || error), provider_calls: received.length, real_provider_calls: 0,
    delivered_replies: replies, pre_mastery_disclosure_control_reply: disclosureReply, server_output: serverOutput };
  await writeFile(join(evidenceDir, 'q2-source-bound-output-ownership-attempt2-runtime.json'), JSON.stringify(failure, null, 2) + '\n');
  console.error(JSON.stringify(failure, null, 2)); process.exitCode = 1;
} finally {
  if (child && child.exitCode === null) { child.kill('SIGTERM'); await new Promise(resolve => child.once('exit', resolve)); }
  if (providerPort) fake.close();
  await rm(storage, { recursive: true, force: true });
}
