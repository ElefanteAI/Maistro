import assert from 'node:assert/strict';
import { discoverCartridgeEntries } from '../lib/cartridge-discovery.js';
import { prepareReplyWithRecovery } from '../lib/session-orchestrator.js';
import { evaluateTutorReply } from '../lib/tutor-math-guard.js';

// Red-before gate: the old finalizer throws after final-text rejection, even
// with a healthy provider able to clarify. No real learner session is touched.
const recover = prepareReplyWithRecovery;
const bank = discoverCartridgeEntries();
process.env.MAESTRO_EXPERT_PILOT = 'true';
process.env.MAESTRO_EXPERT_PILOT_QUESTIONS = 's3q01,s3q09,s4q17';
const learner = 'I DONT UNDERSTAND.';
const clarification = `When you say "${learner}", which word in the question needs explaining?`;
const unsafe = '2 + 2 = 5. Which value do you get?';
const normal = 'Which information is given in the question?';

function fixture(id, overrides = {}) {
  const cart = structuredClone(bank.find(x => x.cartridge.question_id === id).cartridge);
  delete cart.teaching_delivery; // Legacy free-clarification contract; opt-in mode tested separately below.
  const active = cart.concept_order?.[0] || Object.keys(cart.concepts)[0];
  const session = { litCount: 0, totalConcepts: Object.keys(cart.concepts).length,
    conceptStates: Object.fromEntries(Object.keys(cart.concepts).map(k => [k, k === active ? 'BLOCKED' : 'UNLIT'])),
    history: [{ role: 'assistant', content: 'What would you like to examine?' }] };
  const calls = { model: 0, success: 0, failure: 0 };
  const client = { provider: 'ollama', model: 'fake-local', client: { chat: { completions: { create: async () => {
    calls.model++;
    if (overrides.transportError) throw new Error('transport offline');
    return { choices: [{ message: { content: overrides.content ?? JSON.stringify({ learner_quote: learner, reply: clarification }) } }],
      usage: { prompt_tokens: 10, completion_tokens: 20, total_tokens: 30 } };
  } } } } };
  const ctx = { cart, session, message: learner, locale: 'en', litAtTurnStart: 0,
    targetIdAtTurnStart: active, wasAllLitAtTurnStart: false, req: {},
    deps: { getNextBlockedConcept: () => [active], buildLocalTutorReply: () => unsafe,
      enforcePreMasteryCompletionBoundary: x => x,
      // Simulates a candidate accepted earlier but rejected after final cleanup.
      redactPreMasteryLeakage: x => x === normal || overrides.corruptRecovery ? unsafe : x,
      isTutorLLMAvailable: () => overrides.available !== false,
      getTutorClient: () => client, getStuckCount: () => 1,
      conceptRecoveryScaffold: () => '', buildCompletionOptions: (_, x) => x,
      llmRequestOptions: () => ({}), normalizeTokenUsage: x => x,
      recordProviderSuccess: () => calls.success++, recordProviderFailure: () => calls.failure++,
    } };
  return { ctx, calls };
}

for (const id of ['s3q01', 's3q09', 's4q17']) {
  const { ctx, calls } = fixture(id);
  ctx.allowContractFallback = false; // Exercise final rejection, not each cartridge's available scaffold ladder.
  assert.equal(evaluateTutorReply(normal, { cart: ctx.cart, session: ctx.session,
    activeStepId: ctx.targetIdAtTurnStart, studentMessage: learner, requireActiveQuestion: true }).allow, true);
  const before = JSON.stringify(ctx.session);
  const result = await recover(normal, 'ollama', { usage: { total_tokens: 5 } }, ctx);
  assert.equal(result.visibleReply, clarification);
  assert.equal(result.replyMode, 'interpretation_clarification');
  assert.equal(result.emitOptions.attemptKind, 'tutor_uncertain');
  assert.ok(result.emitOptions.guard_failures.includes('student_contract_bad_arithmetic'));
  assert.equal(result.emitOptions.usage.total_tokens, 35);
  assert.equal(JSON.stringify(ctx.session), before);
  assert.deepEqual(calls, { model: 1, success: 1, failure: 0 });
}

for (const overrides of [
  { content: 'not JSON' }, { content: JSON.stringify({ learner_quote: learner, reply: `The answer is 234. What do you mean by ${learner}?` }) },
  { corruptRecovery: true }, { transportError: true }, { available: false },
]) {
  const { ctx, calls } = fixture('s3q09', overrides);
  const before = JSON.stringify(ctx.session);
  await assert.rejects(async () => recover(normal, 'ollama', {}, ctx));
  assert.equal(JSON.stringify(ctx.session), before);
  assert.equal(calls.model, overrides.available === false ? 0 : 1);
  assert.equal(calls.failure, overrides.transportError ? 1 : 0);
}

const ordinary = fixture('s3q09');
ordinary.ctx.deps.redactPreMasteryLeakage = x => x;
assert.equal((await recover(normal, 'ollama', {}, ordinary.ctx)).visibleReply, normal);
assert.equal(ordinary.calls.model, 0);

const authored = fixture('s4q17');
authored.ctx.cart.teaching_delivery = 'authored_selection';
authored.ctx.allowContractFallback = false;
await assert.rejects(async () => recover(normal, 'ollama', { pedagogy_source: 'authored_selection', authoredExplanationSelected: true }, authored.ctx));
assert.equal(authored.calls.model, 0, 'source-selected delivery must never escape through a free-form LLM recovery');
authored.ctx.deps.redactPreMasteryLeakage = x => `${x} Extra text.`;
authored.ctx.allowContractFallback = false;
await assert.rejects(async () => recover(normal, 'ollama', { pedagogy_source: 'authored_selection', authoredExplanationSelected: true }, authored.ctx));
assert.equal(authored.calls.model, 0, 'post-selection rewriting is rejected without free model repair');
authored.ctx.deps.redactPreMasteryLeakage = x => x;
assert.equal((await recover(normal, 'ollama', { pedagogy_source: 'authored_selection', authoredExplanationSelected: true }, authored.ctx)).visibleReply, normal);

const safeFallback = fixture('s3q09');
safeFallback.ctx.deps.buildLocalTutorReply = () => normal;
safeFallback.ctx.deps.redactPreMasteryLeakage = x => x;
assert.equal((await recover(unsafe, 'ollama', {}, safeFallback.ctx)).visibleReply, normal);
assert.equal(safeFallback.calls.model, 0);

const progressed = fixture('s3q09');
progressed.ctx.session.litCount = 1;
await assert.rejects(async () => recover(normal, 'ollama', {}, progressed.ctx));
assert.equal(progressed.calls.model, 0, 'recovery cannot hide or overwrite a graph-advancing turn');

const unrelatedError = fixture('s3q09');
unrelatedError.ctx.deps.redactPreMasteryLeakage = () => { throw new Error('unrelated programming error'); };
await assert.rejects(async () => recover(normal, 'ollama', {}, unrelatedError.ctx), /unrelated programming error/);
assert.equal(unrelatedError.calls.model, 0);

const outage = fixture('s3q09');
await assert.rejects(async () => recover(normal, 'ollama', { allowRecovery: false }, outage.ctx));
assert.equal(outage.calls.model, 0);

delete process.env.MAESTRO_EXPERT_PILOT;
const disabled = fixture('s3q09');
await assert.rejects(async () => recover(normal, 'ollama', {}, disabled.ctx));
assert.equal(disabled.calls.model, 0);
console.log('PASS: final-stage recovery, one attempt, safety, unchanged evidence, outage and flag-off boundaries');
