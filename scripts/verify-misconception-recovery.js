import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { prepareVisibleReply } from '../lib/session-orchestrator.js';
import { ensureSessionAnalytics } from '../lib/session-analytics.js';
import { buildSessionAtBlockedConcept } from '../lib/session-fixture.js';
import { getNextBlockedConcept } from '../lib/session-progress.js';
import { evaluateTutorReply } from '../lib/tutor-math-guard.js';
import { tutorTeachesListedMisconception } from '../lib/tutor-claim-guard.js';

const cart = JSON.parse(readFileSync('data/cartridges/sec4/s4q06_sine_law.json', 'utf8'));
const lesson = JSON.parse(readFileSync(
  'data/benchmarks/lessons/s4q06_misconception_2026-09-12T19-20-30-492Z.json',
  'utf8',
));
const student = lesson.turns[0].submitted_message;
const ownerId = 'applies_inverse_sine';
const activeStepId = 'substitutes_values';
const correction = cart.concepts[ownerId].misconceptions['BCA ≈ 49°'].en;
const invalidDraft = 'Option B is correct.';

let checks = 0;
function check(name, run) {
  run();
  checks += 1;
  console.log(`  ok  ${name}`);
}

function localized(value, locale) {
  return typeof value === 'string' ? value : value?.[locale] || value?.en || '';
}

function fallbackContext(testCart, message, locale = 'en', { history = [] } = {}) {
  const session = buildSessionAtBlockedConcept(testCart, activeStepId);
  // The reply path now normalizes the session analytics scaffold on every
  // turn; pre-initialize it so the snapshot comparison still verifies that
  // the fallback itself mutates nothing.
  ensureSessionAnalytics(session);
  session.history = history;
  const snapshot = structuredClone(session);
  const deps = {
    getNextBlockedConcept,
    buildLocalTutorReply: (sourceCart) => localized(
      sourceCart.concepts[activeStepId].recovery_scaffold,
      locale,
    ),
    enforcePreMasteryCompletionBoundary: reply => reply,
    redactPreMasteryLeakage: reply => reply,
  };
  const result = prepareVisibleReply(invalidDraft, 'ollama', { coachedStepId: activeStepId }, {
    cart: testCart,
    session,
    message,
    locale,
    litAtTurnStart: session.litCount,
    targetIdAtTurnStart: activeStepId,
    wasAllLitAtTurnStart: false,
    deps,
  });
  return { result, session, snapshot };
}

console.log('1. RECORDED NON-ACTIVE MISCONCEPTION OWNER');

check('the saved learner claim resolves to its declared non-active owner', () => {
  const match = tutorTeachesListedMisconception(student, cart, ownerId, 'en');
  assert.equal(match?.key, 'BCA ≈ 49°');
  assert.equal(evaluateTutorReply(correction, {
    cart, activeStepId, session: buildSessionAtBlockedConcept(cart, activeStepId),
    studentMessage: student, requireActiveQuestion: true, locale: 'en',
  }).allow, true);
});

check('an invalid generated reply falls back to the authored correction', () => {
  const { result, session, snapshot } = fallbackContext(cart, student);
  assert.equal(result.visibleReply, correction);
  assert.equal(result.replyMode, 'guardrail');
  assert.equal(result.emitOptions.coachedStepId, activeStepId,
    'misconception ownership must not retarget progression');
  assert.equal(result.emitOptions.pedagogy_source, 'contract_guard');
  assert.deepEqual(session, snapshot, 'fallback selection must not mutate the graph or session');
});

check('the same owner selects the localized French correction', () => {
  const message = 'Je trouve m∠BCA ≈ 49°, donc je garde le choix B.';
  const expected = cart.concepts[ownerId].misconceptions['BCA ≈ 49°'].fr;
  const { result } = fallbackContext(cart, message, 'fr');
  assert.equal(result.visibleReply, expected.replace(/\s+:/g, ':'));
});

console.log('\n2. EXISTING LADDER AND SAFETY BOUNDARIES');

check('a message with no declared misconception retains the existing ladder', () => {
  const { result } = fallbackContext(cart, 'I am not sure how to start.');
  assert.notEqual(result.visibleReply, correction);
  assert.equal(evaluateTutorReply(result.visibleReply, {
    cart, activeStepId, session: buildSessionAtBlockedConcept(cart, activeStepId),
    studentMessage: 'I am not sure how to start.', requireActiveQuestion: true, locale: 'en',
  }).allow, true);
});

check('a repeated authored correction is skipped', () => {
  const { result } = fallbackContext(cart, student, 'en', {
    history: [{ role: 'assistant', content: correction }],
  });
  assert.notEqual(result.visibleReply, correction);
});

check('an answer-disclosing authored correction cannot bypass the delivery guard', () => {
  const unsafe = structuredClone(cart);
  const disclosed = 'Option A is correct. Use that answer to finish.';
  unsafe.concepts[ownerId].misconceptions['BCA ≈ 49°'].en = disclosed;
  const unsafeSession = buildSessionAtBlockedConcept(unsafe, activeStepId);
  const guard = evaluateTutorReply(disclosed, {
    cart: unsafe, activeStepId, session: unsafeSession,
    studentMessage: student, requireActiveQuestion: true, locale: 'en',
  });
  assert.equal(guard.allow, false);
  assert.ok(guard.failures.some(failure => failure.code === 'blocked_future_step_answer_reveal'));
  const { result } = fallbackContext(unsafe, student);
  assert.notEqual(result.visibleReply, disclosed);
});

console.log('\n3. RENAMED OWNER TRANSFER');

check('selection follows declared ownership rather than a concept identifier', () => {
  const renamed = structuredClone(cart);
  const renamedOwner = 'repairs_angle_label';
  renamed.concepts[renamedOwner] = renamed.concepts[ownerId];
  delete renamed.concepts[ownerId];
  renamed.concept_order = renamed.concept_order.map(id => id === ownerId ? renamedOwner : id);
  for (const node of Object.values(renamed.concepts)) {
    node.depends_on = (node.depends_on || []).map(id => id === ownerId ? renamedOwner : id);
  }
  const { result } = fallbackContext(renamed, student);
  assert.equal(result.visibleReply, correction);
  assert.equal(result.emitOptions.coachedStepId, activeStepId);
});

console.log(`\nMISCONCEPTION RECOVERY OWNER: GREEN (${checks} checks)`);
