// Diagnostic only: capture synthetic model exchanges through a transparent
// local proxy. Does not alter prompts, sampling, model, or production source.
import http from 'node:http';
import { spawn } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';
import { randomUUID, createHash } from 'node:crypto';
import { createInterface } from 'node:readline';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { runtimeContractSha256 } from '../lib/runtime-contract-hash.js';
import { behavioralCartridgeSha256 } from '../lib/behavioral-cartridge-hash.js';
import { discoverCartridgeEntries } from '../lib/cartridge-discovery.js';

const root = new URL('../', import.meta.url);
const transportReplay = process.argv[2] === '--transport-replay';
const supportReplay = process.argv[2] === '--support-replay';
const replayBytes = process.argv[2] === '--replay' || transportReplay || supportReplay ? readFileSync(process.argv[5]) : null;
const replay = replayBytes ? JSON.parse(replayBytes) : null;
const replayCounts = new Map();
const selectedModel = process.argv[4] || 'gemma3n:e2b';
const expectedDigests = {
  'gemma3n:e2b': '719372f8c7deee188821a4dcbaf75efa13a342d7e88a79d4fc2412b24947f6fd',
  'llama3.1:8b': '46e0c10c039e019119339687c3c1757cc81b9da49709a3b3924863ba87ca666e',
  'qwen3.5:4b': '2a654d98e6fba55d452b7043684e9b57a947e393bbffa62485a7aac05ee4eefd',
  'gemma4:e2b-it-qat': '07ea59a474013479c8b6b802bef095c40e964a1d776ba02f264c0e30e1aede0c',
};
assert.ok(expectedDigests[selectedModel], 'select an already authorized diagnostic model');
const trace = { kind: 'synthetic diagnostic model transport trace', generated_at: new Date().toISOString(), requests: [] };
if (replay) {
  trace.kind = 'offline saved-response replay through real student API; zero model inference';
  trace.source_sha256 = createHash('sha256').update(replayBytes).digest('hex');
  trace.repair_fixture = 'The interquartile range measures the spread of the middle half. Which values are Q1 and Q3?';
}
const folder = new URL('../student-engine/results/live-learning/', import.meta.url);
await mkdir(folder, { recursive: true });
const file = new URL(`provider-trace-${randomUUID()}.json`, folder);
const checkpoint = () => writeFile(file, JSON.stringify(trace, null, 2));
console.log(`Diagnostic trace: ${file.pathname}`);
const listen = server => new Promise(resolve => server.listen(0, '127.0.0.1', () => resolve(server.address().port)));
const proxy = http.createServer(async (req, res) => {
  try {
    let body = '';
    for await (const chunk of req) body += chunk;
    const row = req.method === 'POST' && req.url.endsWith('/chat/completions')
      ? { at: new Date().toISOString(), request: JSON.parse(body) } : null;
    if (row) {
      if (trace.requests.length >= 28) throw new Error('diagnostic 28-call limit');
      trace.requests.push(row);
    }
    if (replay) {
      if (!row) { res.writeHead(404); res.end('{}'); return; }
      if (transportReplay || supportReplay) {
        const saved = replay.requests[trace.requests.length - 1];
        assert.ok(saved?.response, 'unexpected extra provider request in frozen replay');
        row.replay_kind = 'frozen raw provider response; unchanged bytes';
        row.status = saved.status; row.response = saved.response;
        await checkpoint();
        res.writeHead(row.status, { 'Content-Type':'application/json' }); res.end(row.response); return;
      }
      const latest = row.request.messages?.at(-1)?.content;
      const saved = replay.conversation.turns.find(turn => turn.input?.message === latest)
        || replay.conversation.turns[0];
      const count = replayCounts.get(latest) || 0;
      replayCounts.set(latest, count + 1);
      const final = saved === replay.conversation.turns.at(-1);
      const content = final && count > 0 ? trace.repair_fixture : saved.body.response;
      row.replay_kind = final && count > 0 ? 'explicit synthetic guard-repair fixture' : 'saved visible response';
      row.status = 200;
      row.response = JSON.stringify({ choices: [{ message: { role: 'assistant', content }, finish_reason: 'stop' }],
        usage: { prompt_tokens: 0, completion_tokens: 0, total_tokens: 0 } });
      await checkpoint();
      res.writeHead(200, { 'Content-Type': 'application/json' }); res.end(row.response); return;
    }
    const response = await fetch(`http://127.0.0.1:11434${req.url}`, {
      method: req.method,
      headers: { 'Content-Type': 'application/json' },
      ...(body ? { body } : {}),
    });
    const text = await response.text();
    if (row) { row.status = response.status; row.response = text; await checkpoint(); }
    res.writeHead(response.status, { 'Content-Type': response.headers.get('content-type') || 'application/json' });
    res.end(text);
  } catch (error) { res.writeHead(502); res.end(JSON.stringify({ error: error.message })); }
});
const proxyPort = await listen(proxy);
const reservation = http.createServer();
const appPort = await listen(reservation);
await new Promise(resolve => reservation.close(resolve));
const base = `http://127.0.0.1:${appPort}`;
const ollamaBase = `http://127.0.0.1:${proxyPort}`;
const app = spawn(process.execPath, ['server.js'], {
  cwd: root, windowsHide: true, env: { ...process.env, PORT: String(appPort), OLLAMA_BASE_URL: ollamaBase,
    DEFAULT_PROVIDER: 'ollama', OLLAMA_MODEL: selectedModel, MAESTRO_TUTOR_PROFILE: process.env.MAESTRO_TUTOR_PROFILE || 'test',
    MAESTRO_SESSION_INSIGHTS_ENABLED: 'false', MAESTRO_TUTOR_TOKEN: 'synthetic-trace-only' },
  stdio: ['ignore', 'ignore', 'pipe'],
});
trace.app_errors = '';
app.stderr.on('data', chunk => { trace.app_errors += chunk; });
try {
  let health;
  for (let i = 0; i < 100; i++) {
    if (app.exitCode !== null) throw new Error(`app exited ${app.exitCode}`);
    try { health = await (await fetch(`${base}/api/health`)).json(); if (health.ok) break; } catch {}
    await new Promise(resolve => setTimeout(resolve, 50));
  }
  if (!health?.ok) throw new Error('isolated app not healthy');
  trace.health = health;
  if (process.argv[2] === '--interactive' || replay) {
    const cartridge_id = process.argv[3] || 's3q01';
    const authored = discoverCartridgeEntries().find(entry => entry.cartridge.question_id === cartridge_id)?.cartridge;
    assert.ok(authored, 'diagnostic requires a discovered cartridge');
    assert.equal(health.runtime_contract_sha256, runtimeContractSha256());
    assert.equal(health.cartridge_behavior_sha256[cartridge_id], behavioralCartridgeSha256(authored));
    assert.equal(health.provider, 'ollama');
    const tags = replay ? { models: [] } : await (await fetch(`${ollamaBase}/api/tags`)).json();
    trace.model_identity = replay ? { kind: 'fake response provider; no model invoked' }
      : tags.models.find(row => row.name === health.model || row.model === health.model);
    assert.equal(health.model, selectedModel);
    if (!replay) assert.equal(trace.model_identity?.digest, expectedDigests[selectedModel]);
    trace.conversation = { kind: 'agent-enacted existing Thomas/normal persona; diagnostic, not L3 or human approval',
      request_headers: { 'Content-Type': 'application/json', 'Accept-Language': 'en',
        'X-Maestro-Response-Plane': 'student', 'X-Maestro-Test-Insights': '1' },
      cartridge_id, session_id: `thomas-responsive-${randomUUID()}`, turns: [] };
    const session = { cartridge_id, session_id: trace.conversation.session_id, locale: 'en' };
    async function exchange(path, fields) {
      const row = { endpoint: path, input: fields, started_at: new Date().toISOString() };
      trace.conversation.turns.push(row);
      const response = await fetch(`${base}${path}`, { method: 'POST',
        headers: trace.conversation.request_headers, body: JSON.stringify({ ...session, ...fields }),
        signal: AbortSignal.timeout(120000) });
      row.status = response.status;
      row.body = await response.json();
      row.finished_at = new Date().toISOString();
      await checkpoint();
      console.log(JSON.stringify({ http: row.status, response: row.body.response || row.body.error,
        blocked: row.body.blocked_concept, states: row.body.concept_states,
        source: row.body.pedagogy_source, meta: row.body.meta }));
      return response.ok;
    }
    console.log(`Responsive diagnostic ${cartridge_id}; runtime ${health.runtime_contract_sha256}. Send one learner message per line; /end finishes.`);
    const input = replay ? null : createInterface({ input: process.stdin });
    const lines = replay ? replay.conversation.turns.slice(1).map(turn => turn.input.message) : input[Symbol.asyncIterator]();
    await exchange('/api/start', { resume: false });
    for await (const line of lines) {
      if (line.trim() === '/end') break;
      if (!line.trim()) continue;
      if (trace.conversation.turns.length > 14) { trace.stop_reason = '14 learner-turn limit'; break; }
      if (!await exchange('/api/chat', { message: line })) break;
    }
    input?.close();
    if (supportReplay) {
      const last = trace.conversation.turns.at(-1);
      assert.equal(trace.conversation.turns.length, replay.conversation.turns.length);
      assert.equal(last.status, 200);
      assert.equal(last.body.pedagogy_source, 'validated_llm', 'useful support must not become a canned guard fallback');
      assert.equal(trace.requests.length, replay.requests.length - 1, 'the repaired boundary avoids the formerly repeated repair call');
      const expected = JSON.parse(replay.requests[trace.requests.length - 1].response).choices[0].message.content;
      assert.equal(last.body.response, expected, 'the original useful provider reply must reach the learner unchanged');
      for (let index = 0; index < trace.conversation.turns.length; index++) {
        assert.deepEqual(trace.conversation.turns[index].body.concept_states, replay.conversation.turns[index].body.concept_states,
          'a delivery repair must not grant new mastery');
      }
      trace.replay_assertions = { useful_original_reply_delivered: true, avoided_repair_call: true, learning_states_unchanged: true };
      console.log(JSON.stringify(trace.replay_assertions));
    } else if (transportReplay) {
      const first = trace.conversation.turns[0];
      const last = trace.conversation.turns.at(-1);
      assert.equal(last.status,200,'saved failure must recover through the real API');
      assert.equal(last.body.assessment_notice,'tutor_uncertain');
      assert.equal(last.body.lit_count,first.body.lit_count);
      assert.deepEqual(last.body.graph_delta,[]);
      assert.equal(trace.requests.length,replay.requests.length,'one bounded recovery attempt');
      trace.replay_assertions = { recovered_without_granting_evidence:true, raw_provider_replies_unchanged:true };
      console.log(JSON.stringify(trace.replay_assertions));
    } else if (replay) {
      const last = trace.conversation.turns.at(-1);
      trace.replay_assertions = {
        all_saved_learner_turns_exercised: trace.conversation.turns.length === replay.conversation.turns.length,
        comparison_earned: last.body.concept_states?.checks_mean_median === 'LIT',
        next_step_is_iqr: last.body.active_step_id === 'checks_iqr',
        explicit_repair_used: trace.requests.some(row => row.replay_kind === 'explicit synthetic guard-repair fixture'),
      };
      console.log(JSON.stringify(trace.replay_assertions));
    }
    trace.post_health = await (await fetch(`${base}/api/health`)).json();
    assert.equal(trace.post_health.runtime_contract_sha256, health.runtime_contract_sha256);
    assert.equal(trace.post_health.ok, true);
    console.log('Post-conversation source server healthy; runtime unchanged.');
  } else {
  const child = spawn(process.execPath, ['scripts/verify-live-learning.js', '--base', base, '--ollama-base', ollamaBase,
    '--scenario', process.argv[2] || 's3q13-weighted-equation'], { cwd: root, stdio: 'inherit' });
  trace.check_exit_code = await new Promise(resolve => child.once('exit', resolve));
  }
} finally {
  if (app.exitCode === null) { app.kill('SIGTERM'); await new Promise(resolve => app.once('exit', resolve)); }
  await new Promise(resolve => proxy.close(resolve));
  await checkpoint();
  console.log(`Diagnostic trace: ${file.pathname}`);
}
