import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp, readFile, writeFile, rm } from 'node:fs/promises';
import http from 'node:http';
import net from 'node:net';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { boundSourceCheckCorrection } from '../../../../../../../../lib/tutor-claim-guard.js';
import { evaluateTutorReply } from '../../../../../../../../lib/tutor-math-guard.js';

const root = fileURLToPath(new URL('../../../../../../../../', import.meta.url));
const evidence = dirname(fileURLToPath(import.meta.url));
const storage = await mkdtemp(join(tmpdir(), 'q2-check-truth-'));
const received = [];
const token = 'local-q2-check-truth';
let child; let logs = ''; let serverPort;
const cart = JSON.parse(await readFile(join(root, 'data/cartridges/sec3/s3q02_polynomial_expansion.json'), 'utf8'));
const t1 = 'I see that both brackets are squared. How can I start expanding them without losing any terms?';
const t2 = 'That answers my question. I multiply each term in (4x − 1)(4x − 1): 16x² − 4x − 4x + 1, so the first square is 16x² − 8x + 1.';
const t3 = 'For the second square I got (3x − 2)(3x − 2) = 9x² + 12x + 4. Is the middle term’s sign right?';
const quote = '(3x − 2)(3x − 2) = 9x² + 12x + 4';
const result = { requirement_id: 'R4-Q2-TUTOR-CHECK-TRUTH', attempt: 2, stage: 'init', tests: [], fake_local_provider_calls: 0,
  external_provider_calls: 0, cost_usd: 0, input_identity: {t1,t2,t3}, chat_observations: [] };

const fake = http.createServer(async (req, res) => {
  if (req.method !== 'POST' || req.url !== '/v1/chat/completions') { res.writeHead(404); res.end('{}'); return; }
  let raw = ''; for await (const chunk of req) raw += chunk;
  const body = JSON.parse(raw); received.push(body);
  const current = body.messages?.filter(item => item.role === 'user').at(-1)?.content || '';
  let content;
  if (current === t1) content = JSON.stringify({ inquiry_scope: 'current_own', learner_quote: 'How can I start expanding them without losing any terms?',
    reply: 'Write the first squared bracket twice as a repeated product, then distribute each term across.' });
  else if (current === t2) content = JSON.stringify({ inquiry_scope: 'current_own', learner_quote: 'That answers my question.',
    reply: 'Your first-square expansion is correct. Now repeat the second bracket and distribute each term.' });
  else if (current === t3) content = JSON.stringify({ inquiry_scope: 'current_own', learner_quote: quote,
    reply: 'Yes, the middle term is positive 12x.' });
  else content = 'Which part would you like to check?';
  res.writeHead(200, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify({ id: 'local-q2-check-truth', object: 'chat.completion', model: body.model,
    choices: [{ index: 0, message: { role: 'assistant', content }, finish_reason: 'stop' }],
    usage: { prompt_tokens: 8, completion_tokens: 12, total_tokens: 20 } }));
});
const listen = server => new Promise(resolve => server.listen(0, '127.0.0.1', () => resolve(server.address().port)));
const providerPort = await listen(fake);
const portProbe = net.createServer(); serverPort = await listen(portProbe); await new Promise(resolve => portProbe.close(resolve));
const base = `http://127.0.0.1:${serverPort}`;
const headers = { 'Content-Type': 'application/json', 'X-Maestro-Response-Plane': 'student', 'X-Maestro-Tutor-Profile': 'production' };
async function launch() {
  child = spawn(process.execPath, ['server.js'], { cwd: root, env: { ...process.env, PORT: String(serverPort),
    MAESTRO_LLM_PRIMARY: 'true', MAESTRO_TUTOR_PROFILE: 'production', MAESTRO_PRODUCTION_FAIL_CLOSED: 'true',
    MAESTRO_STUDENT_OPENING: 'deterministic', MAESTRO_TUTOR_TOKEN: token, MAESTRO_SESSION_INSIGHTS_ENABLED: 'true',
    MAESTRO_SESSION_INSIGHT_DIR: storage, DEEPSEEK_API_KEY: 'local-fake-only', DEEPSEEK_MODEL: 'deepseek-v4-flash',
    DEEPSEEK_BASE_URL: `http://127.0.0.1:${providerPort}/v1`, DEEPSEEK_TIMEOUT_MS: '3000' }, stdio: ['ignore', 'pipe', 'pipe'] });
  child.stdout.on('data', chunk => logs += chunk); child.stderr.on('data', chunk => logs += chunk);
  for (let i = 0; i < 100; i++) { if (child.exitCode !== null) throw new Error(`server exited: ${logs}`);
    try { if ((await fetch(`${base}/api/health`)).status === 200) return; } catch {}
    await new Promise(resolve => setTimeout(resolve, 40)); }
  throw new Error(`server did not become healthy: ${logs}`);
}
async function stop() {
  if (child && child.exitCode === null) {
    child.kill('SIGTERM');
    await Promise.race([once(child, 'exit'), new Promise(resolve => setTimeout(resolve, 2500))]);
    if (child.exitCode === null) { child.kill('SIGKILL'); await Promise.race([once(child, 'exit'), new Promise(resolve => setTimeout(resolve, 2500))]); }
  }
  return { pid: child?.pid ?? null, exit_code: child?.exitCode ?? null, signal: child?.signalCode ?? null,
    still_running: Boolean(child && child.exitCode === null && child.signalCode === null) };
}
async function request(path, body, auth = false) { const response = await fetch(base + path, { method: body ? 'POST' : 'GET', headers: { ...headers,
  ...(auth ? { 'X-Maestro-Tutor-Token': token } : {}) }, body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(15000) });
  return { status: response.status, body: await response.json() }; }
async function start(id) { const out = await request('/api/start', { cartridge_id: 's3q02', session_id: id, locale: 'en', resume: false });
  assert.equal(out.status, 200, JSON.stringify(out)); return out.body; }
async function chat(id, message) { const out = await request('/api/chat', { cartridge_id: 's3q02', session_id: id, locale: 'en', message });
  assert.equal(out.status, 200, JSON.stringify(out)); return out.body; }
try {
  result.stage = 'direct_source_binding_and_guard';
  const falseInterpretation = { inquiryScope: 'current_own', quote, binding: { turn: 3, turnRequestId: 'r3',
    messageSha256: createHash('sha256').update(t3).digest('hex') } };
  const falseCheck = boundSourceCheckCorrection(cart, falseInterpretation, { message: t3, turn: 3, turnRequestId: 'r3', locale: 'en' });
  result.stage = 'direct_false_equality';
  assert.equal(falseCheck?.requestedRelation, 'different');
  assert.match(falseCheck.correction, /9x² − 12x \+ 4/);
  assert.equal(boundSourceCheckCorrection(cart, { ...falseInterpretation, binding: { ...falseInterpretation.binding, turn: 2 } },
    { message: t3, turn: 3, turnRequestId: 'r3', locale: 'en' }), null);
  const equivalentMessage = 'Check (3x − 2)(3x − 2) = 9x² − 12x + 4';
  const equivalentInterpretation = { inquiryScope: 'current_own', quote: equivalentMessage, binding: { turn: 3, turnRequestId: 'r3',
    messageSha256: createHash('sha256').update(equivalentMessage).digest('hex') } };
  const equivalentCheck = boundSourceCheckCorrection(cart, equivalentInterpretation, { message: equivalentMessage, turn: 3, turnRequestId: 'r3', locale: 'en' });
  result.stage = 'direct_equivalent_equality';
  assert.equal(equivalentCheck?.requestedRelation, 'equivalent');
  const equivalentGuard = evaluateTutorReply(equivalentCheck.correction, { cart, activeStepId: 'expands_second_square', studentMessage: equivalentMessage, locale: 'en' });
  assert.equal(equivalentGuard.allow, true, JSON.stringify(equivalentGuard));
  assert.equal(boundSourceCheckCorrection(cart, { ...falseInterpretation, inquiryScope: 'uncertain' }, { message: t3, turn: 3, turnRequestId: 'r3', locale: 'en' }), null);
  const differentGivens = 'For (3x + 2), I got (3x + 2)(3x + 2) = 9x² + 12x + 4. Is that right?';
  const differentQuote = '(3x + 2)(3x + 2) = 9x² + 12x + 4';
  const differentInterpretation = { inquiryScope: 'current_own', quote: differentQuote, binding: { turn: 3, turnRequestId: 'r3',
    messageSha256: createHash('sha256').update(differentGivens).digest('hex') } };
  assert.equal(boundSourceCheckCorrection(cart, differentInterpretation, { message: differentGivens, turn: 3, turnRequestId: 'r3', locale: 'en' }), null);
  const unknownMessage = 'Check (3x − 2)(3x − 2) = f(x). Is that right?';
  const unknownInterpretation = { inquiryScope: 'current_own', quote: '(3x − 2)(3x − 2) = f(x)', binding: { turn: 3, turnRequestId: 'r3',
    messageSha256: createHash('sha256').update(unknownMessage).digest('hex') } };
  assert.equal(boundSourceCheckCorrection(cart, unknownInterpretation, { message: unknownMessage, turn: 3, turnRequestId: 'r3', locale: 'en' }), null);
  const duplicateCart = structuredClone(cart);
  duplicateCart.problem_contract.mathematical_problem.relationships.push({ ...duplicateCart.problem_contract.mathematical_problem.relationships.find(item => item.id === 'second_square'), id: 'duplicate', output: '9*x^2-12*x+4' });
  duplicateCart.problem_contract.transformations.items.push({ ...duplicateCart.problem_contract.transformations.items.find(item => item.id === 'second_square'), id: 'duplicate', relationship_id: 'duplicate' });
  assert.equal(boundSourceCheckCorrection(duplicateCart, falseInterpretation, { message: t3, turn: 3, turnRequestId: 'r3', locale: 'en' }), null);
  const otherSource = structuredClone(cart);
  const otherRelation = { id: 'unseen_local', origin: 'source_solution', input: '(5y-3)^2', output: '25*y^2-30*y+9', variables: ['y'] };
  otherSource.problem_contract.mathematical_problem.relationships = [otherRelation];
  otherSource.problem_contract.transformations.items = [{ id: 'unseen_local_transform', relationship_id: 'unseen_local', origin: 'source_solution',
    before: { en: '(5y − 3)²', fr: '(5y − 3)²' }, after: { en: '(5y − 3)(5y − 3) = 25y² − 30y + 9', fr: '(5y − 3)(5y − 3) = 25y² − 30y + 9' },
    justification: { en: 'Use both cross-products.', fr: 'Utilise les deux produits croisés.' }, help: { en: 'The cross-products are −15y and −15y.', fr: 'Les produits croisés sont −15y et −15y.' } }];
  const otherMessage = 'For (5y − 3), I got (5y − 3)(5y − 3) = 25y² + 30y + 9. Is the sign right?';
  const otherQuote = '(5y − 3)(5y − 3) = 25y² + 30y + 9';
  const otherInterpretation = { inquiryScope: 'current_own', quote: otherQuote, binding: { turn: 3, turnRequestId: 'r3',
    messageSha256: createHash('sha256').update(otherMessage).digest('hex') } };
  const otherCheck = boundSourceCheckCorrection(otherSource, otherInterpretation, { message: otherMessage, turn: 3, turnRequestId: 'r3', locale: 'en' });
  result.stage = 'direct_heldout_variable';
  assert.equal(otherCheck?.requestedRelation, 'different');
  assert.match(otherCheck.correction, /25y² − 30y \+ 9/);
  assert.equal(boundSourceCheckCorrection(cart, { ...falseInterpretation, inquiryScope: 'reported_noncurrent' }, { message: t3, turn: 3, turnRequestId: 'r3', locale: 'en' }), null);
  const directGuard = evaluateTutorReply(falseCheck.correction, { cart, activeStepId: 'expands_second_square', studentMessage: t3, locale: 'en' });
  assert.equal(directGuard.allow, true, JSON.stringify(directGuard));
  result.tests.push({ family: 'exact_source_equality_false_correct_unknown_and_stale', pass: true,
    details: { relation: falseCheck.requestedRelation, source_id: `problem_contract.transformations.${falseCheck.transformationId}`,
      direct_final_guard: directGuard, correct_equivalent_guard: equivalentGuard,
      different_givens: 'abstained', unknown_function: 'abstained', duplicate_source_binding: 'abstained', stale_binding: 'abstained',
      uncertain_and_reported_scope: 'abstained', different_variable_source: otherCheck.requestedRelation,
      correction: falseCheck.correction } });

  result.stage = 'exact_t1_t2_t3_http'; await launch();
  const id = 'q2-tutor-check-truth-attempt1'; await start(id);
  const reply1 = await chat(id, t1); result.chat_observations.push({turn:1,body:reply1});
  const reply2 = await chat(id, t2); result.chat_observations.push({turn:2,body:reply2});
  const reply3 = await chat(id, t3); result.chat_observations.push({turn:3,body:reply3});
  const state = JSON.parse(await readFile(join(storage, `s3q02__${id}.json`), 'utf8'));
  const visible = String(reply3.response || reply3.reply || reply3.tutor_reply || reply3.message || '');
  const support = (state.events || []).filter(item => item.turn === 3 && item.type === 'teaching_support');
  const errors = (state.events || []).filter(item => item.turn === 3 && /math_error|misconception/.test(item.type || ''));
  const observation = { replies: [reply1, reply2, reply3], visible_t3: visible,
    support_events_t3: support, error_events_t3: errors,
    inquiry_interpretations: state.resume_state?.questionThreads?.inquiry_interpretations,
    confirmed_relation: state.resume_state?.questionThreads?.threads,
    completion: state.resume_state?.solutionCompletion || state.solution_completion || null,
    progress: state.resume_state?.conceptStates || null };
  assert.match(visible, /9x² − 12x \+ 4/);
  assert.match(visible, /two negative cross-products/);
  assert.doesNotMatch(visible, /positive 12x/);
  assert.equal(support.some(item => item.authored_source_id === 'problem_contract.transformations.second_square'), true, JSON.stringify(support));
  assert.equal(errors.length, 0);
  result.tests.push({ family: 'exact_actual_http_T1_T2_false_T3_source_fallback', pass: true, details: observation });
} catch (error) {
  result.failure = { stage: result.stage, name: error?.name || 'Error', message: String(error?.message || error), stack: error?.stack || null, logs };
} finally {
  result.fake_local_provider_calls = received.length;
  result.shutdown = await stop(); result.server_stopped = !result.shutdown.still_running;
  fake.closeAllConnections?.(); await new Promise(resolve => fake.close(resolve)); await rm(storage, { recursive: true, force: true });
}
result.outbound_model_requests = received.map(body => ({ model: body.model, temperature: body.temperature, max_tokens: body.max_tokens,
  last_user: body.messages?.filter(item => item.role === 'user').at(-1)?.content }));
const paths = ['lib/tutor-claim-guard.js', 'lib/session-orchestrator.js'];
result.source_sha256 = Object.fromEntries(await Promise.all(paths.map(async path => [path,
  createHash('sha256').update(await readFile(join(root, path))).digest('hex')])));
await writeFile(join(evidence, 'q2-tutor-check-truth-attempt2-http-rerun2-result.json'), JSON.stringify(result, null, 2) + '\n');
console.log(JSON.stringify(result, null, 2));
