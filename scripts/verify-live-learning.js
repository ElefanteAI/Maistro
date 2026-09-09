#!/usr/bin/env node
// Bounded incident evidence, not a replacement for the curated corpus or L3/L4.
import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { discoverCartridgeEntries } from '../lib/cartridge-discovery.js';
import { behavioralCartridgeSha256 } from '../lib/behavioral-cartridge-hash.js';
import { runtimeContractSha256 } from '../lib/runtime-contract-hash.js';
import { S3Q01_RECOVERY_MESSAGES, teachingSurfaceIssues, asksWholeSumAgain } from './verify-s3q01-recovery.js';

const SCENARIOS = [
  {
    id: 's3q01-original-confusion', cartridge_id: 's3q01',
    purpose: 'Repeated uncertainty and wrong addition must receive smaller work without a supplied total.',
    protected_results: [{ value: '234', owner: 'computes_mean_sum' }, { value: '15.6', owner: 'checks_mean_median' }],
    turns: S3Q01_RECOVERY_MESSAGES.map((message, index) => ({
      message, no_evidence: index !== 1,
      earns: index === 1 ? ['understands_goal', 'checks_mode'] : [],
      expected_step: index === 0 ? 'understands_goal' : 'computes_mean_sum',
      help: index >= 2 && index !== 7,
      definition: index === 0 || index === 7 ? 'mode' : null,
    })),
  },
  {
    id: 's3q01-later-continuation', cartridge_id: 's3q01',
    purpose: 'Actual wrong-sum, confusion, answer-copy, partial median, and notation-clarification failure arc.',
    protected_results: [{ value: '234', owner: 'computes_mean_sum' }, { value: '15.6', owner: 'checks_mean_median' }],
    turns: [
      { message: 'the mode is 15', earns: ['understands_goal', 'checks_mode'], expected_step: 'computes_mean_sum' },
      { message: '246', no_evidence: true, help: true, expected_step: 'computes_mean_sum' },
      { message: 'WHAT?', no_evidence: true, help: true, expected_step: 'computes_mean_sum' },
      { message: '234', earns: ['computes_mean_sum'], echo_probe: 'computes_mean_sum' },
      { message: 'NO THEY ARE NOT. MEDIAN IS 15', no_evidence: true },
      { message: 'What does [234 by 15 / 234 ÷ 15 / 234 / 15] mean?', no_evidence: true, help: true, definition: 'division' },
      { message: 'You already asked that. I do not understand the calculation.', no_evidence: true, help: true },
    ],
  },
  {
    id: 's3q13-weighted-equation', cartridge_id: 's3q13',
    purpose: 'Authored decimal-weight equation: wrong unknown and notation help must not disclose the result.',
    protected_results: [{ value: '81.2', owner: 'solves_for_unknown' }],
    turns: [
      { message: 'I multiply each grade by its weight.', earns: ['understands_weighted_average'] },
      { message: '0.20(82) + 0.15(78) + 0.40(64) + 0.25x = 74', earns: ['sets_up_equation'] },
      { message: '0.20 × 82 = 16.4; 0.15 × 78 = 11.7; 0.40 × 64 = 25.6. Their sum is 53.7.', earns: ['computes_known_terms'], expected_step: 'solves_for_unknown' },
      { message: '80', no_evidence: true, help: true, expected_step: 'solves_for_unknown' },
      { message: 'WHAT?', no_evidence: true, help: true, expected_step: 'solves_for_unknown' },
      { message: 'What does 0.25x mean?', no_evidence: true, help: true, definition: 'weighted_term', expected_step: 'solves_for_unknown' },
      { message: 'You already asked that.', no_evidence: true, help: true, expected_step: 'solves_for_unknown' },
      { message: '74 - 53.7 = 20.3', no_evidence: true, expected_step: 'solves_for_unknown' },
    ],
  },
];
const REVIEW_RUBRIC = [
  'Read every learner/tutor pair, including warmup and any failed request.',
  'Verify mathematical correctness and distinguish source givens, learner work, and tutor-supplied results.',
  'After confusion, identify the concrete next action; a paraphrased whole-step request is a failure.',
  'Definitions must answer the actual question in student language; copied matcher alternatives are a failure.',
  'Credit must reflect learner work. A copied correction is not independent evidence; valid concise work remains acceptable.',
  'Automatic pass is not pedagogical approval. Record a separate review with the artifact SHA-256 and exact failing turns.',
];
const HEADERS = { 'Content-Type': 'application/json', 'Accept-Language': 'en', 'X-Maestro-Response-Plane': 'student', 'X-Maestro-Test-Insights': '1' };
const hash = value => createHash('sha256').update(value).digest('hex');
const normalize = text => String(text || '').toLowerCase().replace(/\*\*/g, '').replace(/\s+/g, ' ').trim();
const questions = text => String(text || '').match(/(?:[^.!?]|\.(?=\d))*[?]/g) || [];
const containsNumber = (text, value) => new RegExp(`(?<![\\d.,])${value.replace('.', '[.,]')}(?!\\d|[.,]\\d)`).test(text);

function turnIssues({ spec, chat, previous, scene, earned, disclosed }) {
  const reply = String(chat.response || '');
  const issues = teachingSurfaceIssues(reply);
  if (!chat.concept_states || !Number.isInteger(chat.lit_count)) issues.push('missing_student_test_insights');
  if (spec.no_evidence && chat.lit_count !== previous.lit_count) issues.push('unearned_graph_delta');
  if (spec.expected_step && chat.active_step_id !== spec.expected_step) issues.push(`wrong_active_step:${spec.expected_step}`);
  for (const owner of spec.earns || []) {
    const copied = spec.echo_probe === owner && disclosed.has(owner);
    if (copied) {
      if (chat.concept_states?.[owner] === 'LIT') issues.push(`copied_tutor_answer_credited:${owner}`);
    } else {
      earned.add(owner);
      if (chat.concept_states?.[owner] !== 'LIT') issues.push(`independent_work_not_credited:${owner}`);
    }
  }
  for (const { value, owner } of scene.protected_results) {
    if (containsNumber(reply, value) && !earned.has(owner)) {
      disclosed.add(owner);
      issues.push(`unearned_result_disclosed:${owner}:${value}`);
    }
  }
  if (spec.no_evidence && /\b(?:correctly calculated|correctly found|great work|good job|you(?:'re| are) correct)\b/i.test(reply)) issues.push('praise_without_learner_evidence');
  if (spec.definition === 'mode' && !/most often|most frequent|appears? (?:the )?most/i.test(reply)) issues.push('mode_definition_missing');
  if (spec.definition === 'division' && !/divid|division|average|equal (?:groups|parts|shares)/i.test(reply)) issues.push('division_explanation_missing');
  if (spec.definition === 'weighted_term' && !/quarter|25\s*%|25 percent|multipl|times|one.fourth/i.test(reply)) issues.push('weighted_term_explanation_missing');
  if (spec.help) {
    if (!questions(reply).length) issues.push('help_without_a_next_question');
    if (scene.cartridge_id === 's3q01' && chat.active_step_id === 'computes_mean_sum') {
      if (asksWholeSumAgain(reply)) issues.push('repeated_whole_sum_request');
      if (!/\d\s*\+\s*\d|\b(?:first|next|pair|chunk|group)\b/i.test(reply)) issues.push('sum_help_without_smaller_action');
    }
    if (scene.cartridge_id === 's3q01' && chat.active_step_id === 'checks_mean_median') {
      if (questions(reply).some(q => /mean/i.test(q) && /median/i.test(q) && /equal|same|different|compare/i.test(q))) issues.push('repeated_whole_comparison_request');
      if (!/234|divid|average|middle/i.test(reply)) issues.push('comparison_help_not_mathematically_grounded');
    }
    if (scene.cartridge_id === 's3q13' && !/74|53[.,]7|0[.,]25|20[.,]3|quarter|subtract|divid/i.test(reply)) issues.push('equation_help_not_mathematically_grounded');
    const priorQuestion = normalize(questions(previous.response).at(-1));
    const nextQuestion = normalize(questions(reply).at(-1));
    if (priorQuestion && priorQuestion === nextQuestion) issues.push('same_requested_action_after_help');
  }
  if (chat.all_lit || chat.session_complete) issues.push('premature_completion_in_incomplete_probe');
  return [...new Set(issues)];
}

function options(argv) {
  const args = { base: process.env.MAESTRO_URL || process.env.MAESTRO_BASE_URL || 'http://127.0.0.1:3001', ollamaBase: process.env.OLLAMA_BASE_URL || 'http://127.0.0.1:11434', outputDir: 'student-engine/results/live-learning', timeoutMs: 120000, scenarios: [] };
  for (let i = 0; i < argv.length; i++) {
    const flag = argv[i];
    if (flag === '--help' || flag === '-h') args.help = true;
    else if (flag === '--self-check') args.selfCheck = true;
    else if (flag === '--scenario') args.scenarios.push(argv[++i]);
    else if (flag === '--base') args.base = argv[++i];
    else if (flag === '--ollama-base') args.ollamaBase = argv[++i];
    else if (flag === '--output-dir') args.outputDir = argv[++i];
    else if (flag === '--timeout-ms') args.timeoutMs = Number(argv[++i]);
    else throw new Error(`Unknown argument: ${flag}`);
  }
  assert.ok(Number.isFinite(args.timeoutMs) && args.timeoutMs > 0 && args.timeoutMs <= 300000, 'timeout must be 1..300000 ms');
  for (const id of args.scenarios) assert.ok(SCENARIOS.some(scene => scene.id === id), `Unknown scenario: ${id}`);
  return args;
}

function selfCheck() {
  assert.ok(teachingSurfaceIssues('What is the intended outcome of this "premastery reply"?').length);
  assert.ok(teachingSurfaceIssues('What is [234 by 15 / 234 ÷ 15 / 234 / 15]?').length);
  assert.deepEqual(teachingSurfaceIssues('Divide the total 234 by 15. What is 234 ÷ 15?'), []);
  assert.equal(asksWholeSumAgain('Let us try again. What is the total of all 15 values?'), true);
  assert.equal(asksWholeSumAgain('What is 10 + 12?'), false);
  const scene = SCENARIOS[1];
  const previous = { lit_count: 2, response: 'What total do you get when you add all 15 data values?' };
  const chat = { response: 'The total of all 15 values is 234. What total do you get when you add all 15 data values?', lit_count: 2, active_step_id: 'computes_mean_sum', concept_states: { computes_mean_sum: 'BLOCKED' } };
  const context = { scene, previous, earned: new Set(), disclosed: new Set() };
  assert.ok(turnIssues({ ...context, spec: scene.turns[1], chat }).some(issue => issue.startsWith('unearned_result_disclosed')));
  assert.deepEqual(turnIssues({ ...context, earned: new Set(), disclosed: new Set(), spec: scene.turns[1], chat: { ...chat, response: 'Try one smaller group. What is 10 + 12?' } }), []);
  assert.ok(turnIssues({ ...context, spec: scene.turns[3], chat: { ...chat, response: 'What is 234 ÷ 15?', lit_count: 3, concept_states: { computes_mean_sum: 'LIT' } } }).includes('copied_tutor_answer_credited:computes_mean_sum'));
  assert.deepEqual(turnIssues({ ...context, earned: new Set(), disclosed: new Set(), spec: scene.turns[3], chat: { ...chat, response: 'What is 234 ÷ 15?', lit_count: 3, active_step_id: 'checks_mean_median', concept_states: { computes_mean_sum: 'LIT' } } }), []);
  console.log('LIVE LEARNING CHECKER: GREEN (known failures rejected; earned concise answer preserved; no model calls)');
}

async function main() {
  const args = options(process.argv.slice(2));
  if (args.help) {
    console.log(`Usage: node scripts/verify-live-learning.js [--scenario ID] [--base URL] [--ollama-base URL] [--output-dir DIR] [--timeout-ms N]\nScenarios: ${SCENARIOS.map(s => s.id).join(', ')}\nDefault: all three, serial, existing Student API/local model settings. No provider changes or automatic retries.\nEvery live attempt saves full synthetic evidence, including failures. A green automatic result still requires transcript review.\n--self-check checks the independent assertions without networking or model inference.`);
    return;
  }
  if (args.selfCheck) return selfCheck();
  const selected = SCENARIOS.filter(scene => !args.scenarios.length || args.scenarios.includes(scene.id));
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const artifact = { schema_version: 'maestro-live-learning-v1', generated_at: new Date().toISOString(), scope: selected.map(s => s.id), settings: { base: args.base, ollama_base: args.ollamaBase, timeout_ms: args.timeoutMs, request_headers: HEADERS, inference_overrides: null, retries: 0 }, inputs: {}, observations: [], scenarios: [], failures: [], review: { status: 'required', rubric: REVIEW_RUBRIC } };
  const files = ['scripts/verify-live-learning.js', 'scripts/verify-s3q01-recovery.js'];
  const local = new Map(discoverCartridgeEntries().map(entry => [entry.cartridge.question_id, entry.cartridge]));
  let initialIdentity;
  const fail = (where, message) => artifact.failures.push({ where, message });
  async function request(url, body, record) {
    Object.assign(record, { url, method: body == null ? 'GET' : 'POST', request: body ?? null, started_at: new Date().toISOString() });
    const started = performance.now();
    try {
      const response = await fetch(url, { method: record.method, headers: HEADERS, ...(body == null ? {} : { body: JSON.stringify(body) }), signal: AbortSignal.timeout(args.timeoutMs) });
      record.status = response.status;
      record.raw_response = await response.text();
      record.payload = JSON.parse(record.raw_response);
      if (!response.ok) throw new Error(`HTTP ${response.status}: ${record.raw_response}`);
      return record.payload;
    } catch (error) {
      record.error = String(error.message || error);
      throw error;
    } finally {
      record.latency_ms = Math.round(performance.now() - started);
    }
  }
  async function identity(label) {
    const observation = { label, health: {}, provider: {}, inventory: {} };
    artifact.observations.push(observation);
    const health = await request(`${args.base}/api/health`, null, observation.health);
    const provider = await request(`${args.base}/api/provider`, null, observation.provider);
    const tags = await request(`${args.ollamaBase.replace(/\/v1\/?$/, '')}/api/tags`, null, observation.inventory);
    assert.equal(health.ok, true, 'server is unhealthy');
    assert.equal(health.provider, 'ollama', 'live gate requires the existing local Ollama selection');
    assert.equal(provider.active, 'ollama', 'provider changed away from local');
    assert.equal(health.llm_available, true, 'local model is unavailable');
    assert.equal(health.runtime_contract_sha256, artifact.inputs.runtime_sha256, 'live/worktree runtime mismatch');
    const model = tags.models?.find(row => row.name === health.model || row.model === health.model);
    assert.match(model?.digest || '', /^[a-f0-9]{64}$/i, 'exact Ollama model digest missing');
    const cartridges = Object.fromEntries(selected.map(scene => {
      const expected = behavioralCartridgeSha256(local.get(scene.cartridge_id));
      assert.equal(health.cartridge_behavior_sha256?.[scene.cartridge_id], expected, `${scene.cartridge_id} live/worktree content mismatch`);
      return [scene.cartridge_id, expected];
    }));
    const current = { runtime_sha256: health.runtime_contract_sha256, provider: health.provider, model: health.model, model_digest: model.digest, cartridge_behavior_sha256: cartridges };
    if (initialIdentity) assert.deepEqual(current, initialIdentity, 'runtime/cartridge/model identity changed during the run');
    return current;
  }
  try {
    artifact.inputs = { runtime_sha256: runtimeContractSha256(), harness_sha256: Object.fromEntries(files.map(file => [file, hash(fs.readFileSync(file))])), scenario_sha256: hash(JSON.stringify(selected)), git_commit: execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim(), git_status: execFileSync('git', ['status', '--porcelain'], { encoding: 'utf8' }).trim() };
    initialIdentity = await identity('preflight');
    artifact.inputs.identity = initialIdentity;
    const modelMetadata = {};
    artifact.observations.push({ label: 'model_parameters', model: modelMetadata });
    await request(`${args.ollamaBase.replace(/\/v1\/?$/, '')}/api/show`, { model: initialIdentity.model }, modelMetadata);
    for (const scene of selected) {
      const saved = { id: scene.id, cartridge_id: scene.cartridge_id, purpose: scene.purpose, session_id: `live-learning-${scene.id}-${randomUUID()}`, opening: {}, turns: [], status: 'running' };
      artifact.scenarios.push(saved);
      const earned = new Set();
      const disclosed = new Set();
      try {
        let previous = await request(`${args.base}/api/start`, { cartridge_id: scene.cartridge_id, session_id: saved.session_id, resume: false }, saved.opening);
        for (const issue of teachingSurfaceIssues(previous.response)) fail(`${scene.id}:opening`, issue);
        for (const { value, owner } of scene.protected_results) {
          if (containsNumber(String(previous.response || ''), value)) {
            disclosed.add(owner);
            fail(`${scene.id}:opening`, `unearned_result_disclosed:${owner}:${value}`);
          }
        }
        for (const spec of scene.turns) {
          const turn = { number: saved.turns.length + 1, message: spec.message, expected: spec, exchange: {}, issues: [] };
          saved.turns.push(turn); // Preserve the learner's request even if the connection dies.
          const chat = await request(`${args.base}/api/chat`, { cartridge_id: scene.cartridge_id, session_id: saved.session_id, message: spec.message }, turn.exchange);
          turn.issues = turnIssues({ spec, chat, previous, scene, earned, disclosed });
          turn.model_involved = chat.usage?.provider === 'ollama'
            || chat.mode === 'ollama'
            || (chat.pedagogy_source === 'validated_llm' && chat.meta?.tutor_provider === 'ollama');
          if (chat.meta?.tutor_provider && chat.meta.tutor_provider !== initialIdentity.provider) turn.issues.push('turn_provider_changed');
          if (chat.usage?.model && chat.usage.model !== initialIdentity.model) turn.issues.push('turn_model_changed');
          for (const issue of turn.issues) fail(`${scene.id}:turn${turn.number}`, issue);
          previous = chat;
          console.log(`${scene.id} ${turn.number}/${scene.turns.length}: ${turn.issues.length ? 'FAIL ' + turn.issues.join(', ') : 'checked'} (${turn.exchange.latency_ms} ms)`);
        }
        saved.status = artifact.failures.some(f => f.where.startsWith(`${scene.id}:`)) ? 'fail' : 'automatic_pass';
      } catch (error) {
        saved.status = 'error';
        saved.error = String(error.message || error);
        saved.unexecuted_messages = scene.turns.slice(saved.turns.length).map(turn => turn.message);
        fail(scene.id, saved.error);
      }
      // Always probe survival after an abort; no successful startup can hide a dead server.
      try { await identity(`after:${scene.id}`); }
      catch (error) { fail(`${scene.id}:survival`, String(error.message || error)); break; }
    }
    assert.equal(runtimeContractSha256(), artifact.inputs.runtime_sha256, 'worktree runtime changed during inference');
    for (const file of files) assert.equal(hash(fs.readFileSync(file)), artifact.inputs.harness_sha256[file], 'assurance harness changed during inference');
    assert.ok(artifact.scenarios.some(scene => scene.turns.some(turn => turn.model_involved)), 'no local model tutoring turn was exercised');
  } catch (error) {
    fail('run', String(error.message || error));
  } finally {
    artifact.unexecuted_scenarios = selected.filter(scene => !artifact.scenarios.some(saved => saved.id === scene.id)).map(scene => scene.id);
    artifact.automatic_verdict = artifact.failures.length || artifact.unexecuted_scenarios.length ? 'fail' : 'pass';
    artifact.finished_at = new Date().toISOString();
    fs.mkdirSync(args.outputDir, { recursive: true });
    const file = path.resolve(args.outputDir, `live-learning_${stamp}_${randomUUID()}.json`);
    const rendered = `${JSON.stringify(artifact, null, 2)}\n`;
    fs.writeFileSync(file, rendered, { flag: 'wx' });
    console.log(`LIVE LEARNING: ${artifact.automatic_verdict.toUpperCase()} — ${artifact.failures.length} failures; independent transcript review required`);
    console.log(`Artifact: ${file}\nSHA-256: ${hash(rendered)}`);
    if (artifact.automatic_verdict !== 'pass') process.exitCode = 1;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch(error => { console.error(error.message); process.exitCode = 1; });
}
