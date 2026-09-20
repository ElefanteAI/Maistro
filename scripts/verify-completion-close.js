#!/usr/bin/env node
/**
 * Completion-close regression (Fix 2).
 *
 * Owner: lib/completion-close.js, wired in server.js `buildLocalTutorReply`.
 * Class: FC-01/FC-09 — the tutor's closing turn disagreed with the learner's actual
 *        state: 16 of 17 completed lessons in the frozen transfer batch ended with one
 *        canned sentence, every one of them over a turn that still carried a question
 *        (15) or a stated doubt (1).
 *
 * Source evidence (frozen, not acceptance):
 * data/benchmarks/bank-recordings/unified-transfer-20260913-run2/
 *   s3q15_normal_1789336642502.json          T2  "Could you clarify which one the question is asking for?"
 *   s4q06_low_engagement_1789337219809.json  T7  "so A ≈ 49°, that's choice A, right?"
 *   s4q06_challenger_1789337342272.json      T6  "…or is it just the more familiar textbook move?"
 *   s4q17_challenger_1789338067672.json      T12 "…a perpendicular-drop decomposition you're holding back…?"
 *   s4q02_misconception_1789336246640.json   T6  "my instinct keeps telling me…"
 *
 * Invariants:
 *  1. Confirmation over correct work → confirm and finish; no new teaching cycle.
 *  2. A question or stated doubt → acknowledge it; never close silently over it.
 *  3. Plain correct final answer → the unchanged canned close.
 *  4. An answer contradicting the source key is never confirmed.
 *
 * Deterministic. No server, no provider, no network.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildCompletionClose, classifyCompletionTurn } from '../lib/completion-close.js';
import { reconcileAnswerStepEvidence } from '../lib/concept-evidence.js';
import { buildInitialSession } from '../lib/session-fixture.js';
import { buildTutorDebrief } from '../lib/session-analytics.js';

const root = new URL('../', import.meta.url);
{
  const lesson = JSON.parse(readFileSync(new URL('data/benchmarks/bank-recordings/diagnostic-20260920-collection/s4q02_misconception.json', root), 'utf8'));
  assert.equal(classifyCompletionTurn({message: lesson.turns[2].submitted_message}), 'open_concern',
    'an early right? must not mask the later why/how concern');
  assert.equal(classifyCompletionTurn({message: 'The area is 40, right? Why do we divide by two?'}), 'open_concern');
  assert.equal(classifyCompletionTurn({message: 'The area is 40, right? Is that correct?'}), 'confirm');
  const cart = JSON.parse(readFileSync(new URL('data/cartridges/sec4/s4q02_correlation_ordering.json', root), 'utf8'));
  const current = buildInitialSession(cart);
  for (const id of cart.concept_order) current.conceptStates[id] = 'LIT';
  current.turnCount = 3;
  const reply = buildCompletionClose({kind: 'open_concern', cart, session: current,
    message: lesson.turns[2].submitted_message, locale: 'en', plainClose: 'Your calculation is correct.'});
  assert.match(reply, /smallest.*strongest/s, 'the actual concern must not disappear');
  const brief = buildTutorDebrief(current, cart, 'en');
  assert.equal(brief.demonstrated.length, 4, 'valid work is retained');
  assert.ok(brief.unresolved_support.length > 0, 'the coexisting concern remains visible to the tutor');
}
const load = rel => JSON.parse(readFileSync(new URL(rel, root), 'utf8'));
const s3q02 = load('data/cartridges/sec3/s3q02_polynomial_expansion.json');
const s3q15 = load('data/cartridges/sec3/s3q15_water_tank.json');
const s4q02 = load('data/cartridges/sec4/s4q02_correlation_ordering.json');
const s4q17 = load('data/cartridges/sec4/s4q17_trapezoid_area.json');
const s4q06 = load('data/cartridges/sec4/s4q06_sine_law.json');
const allLitStates = cart => Object.fromEntries((cart.concept_order || Object.keys(cart.concepts)).map(id => [id, 'LIT']));
const session = (cart, states) => {
  const conceptStates = { ...states };
  return {
    conceptStates,
    litCount: Object.values(conceptStates).filter(s => s === 'LIT').length,
    totalConcepts: Object.keys(conceptStates).length,
    history: [],
    turnCount: 6,
  };
};
const CANNED = 'Complete. You reasoned through the full problem.';
const RESTART_MARKERS = /(?:\?|what is the next|now try|we are working on|let's keep going|give it a try|checkpoint)/i;

let checks = 0;
const ok = label => { console.log(`ok ${label}`); checks++; };

// ── POSITIVE 1 — an explicit confirmation request confirms and finishes ─────────
{
  const turning = "sin A = 120 × sin(126°) / 128 ≈ 0.758. so A ≈ 49°, that's choice A, right? idk if im even doing this right but yeah that seems to match.";
  assert.equal(classifyCompletionTurn({ message: turning, locale: 'en' }), 'confirm',
    'a confirmation request over correct work must be classified as confirm');
  const reply = buildCompletionClose({ kind: 'confirm', locale: 'en', plainClose: CANNED });
  assert.equal(RESTART_MARKERS.test(reply), false,
    `REGRESSION: the confirmation close must not restart teaching: ${reply}`);
  assert.match(reply, /correct/i, 'confirmation close must actually confirm');
  ok('positive: confirmation over correct work confirms and finishes');
}

// ── POSITIVE 1b — completion must answer a specific mathematical check ───────
{
  const turning = 'My full expansion matches option B. Did I handle the signs right, especially −8x × (−12x) = +96x²?';
  assert.equal(classifyCompletionTurn({ message: turning, locale: 'en' }), 'confirm');
  const s3q02 = load('data/cartridges/sec3/s3q02_polynomial_expansion.json');
  const reply = buildCompletionClose({
    kind: 'confirm',
    cart: s3q02,
    session: session(s3q02, allLitStates(s3q02)),
    message: turning,
    locale: 'en',
    plainClose: CANNED,
  });
  assert.match(reply, /negative times a negative is positive/i,
    'the close must answer the learner\'s explicit sign question');
  assert.match(reply, /correct and complete/i);
  ok('positive: completion answers the learner sign check before closing');
}

// ── POSITIVE 2 — a concern is answered, or its limitation is stated truthfully ──
{
  const cases = [
    [s3q15, 's3q15', "So if I plug in t = 6: a(6) = 15000 − 10(6) = 14940 liters left after 6 hours. Then 14940 ÷ 10 = 1494 hours, which is also just 15000 ÷ 10. Could you clarify which one the question is asking for?", 'Could you clarify which one'],
    [s4q06, 's4q06', "A = sin⁻¹(0.7585) ≈ 49.3°, so ∠BAC ≈ 49° — that matches option A. But here's what still bugs me: the quadratic route gives me all three sides up front, or is it just the more familiar textbook move?", 'quadratic route gives me all three sides'],
    [s4q17, 's4q17', "(BC + DE) = 160.4 cm, so area ≈ 1652 cm² — but I'm still waiting on the decomposition. is there a perpendicular-drop decomposition you're holding back that I should be seeing instead?", 'perpendicular-drop decomposition'],
    [s4q02, 's4q02', "So if I follow the absolute value ordering, the order is 2, 1, 3, which matches C. But I'm still not fully on board — my instinct keeps telling me that -0.88 should be the strongest.", 'my instinct keeps telling me'],
  ];
  for (const [cart, qid, message, fragment] of cases) {
    const sess = session(cart, allLitStates(cart));
    const kind = classifyCompletionTurn({ message, locale: 'en' });
    assert.equal(kind, 'open_concern', `${qid}: a doubt/question must not close silently`);
    const reply = buildCompletionClose({ kind, cart, session: sess, message, locale: 'en', plainClose: CANNED });
    assert.equal(CANNED === reply, false, `${qid}: the canned close alone is not an answer`);
    assert.equal(/not needed|not required|n'est pas nécessaire/i.test(reply), false,
      `REGRESSION: ${qid} dismissed the learner's question as unnecessary`);
    assert.ok(reply.includes(fragment), `REGRESSION: ${qid} did not name the learner's actual question: ${reply}`);
    const recorded = (sess.analytics?.events || []).filter(e => e.type === 'teaching_support');
    assert.equal(recorded.length > 0, true, `${qid}: the unresolved concern must be recorded for the tutor`);
    assert.match(String(recorded[0].source_id), /^completion\.(concern|open_concern)\./,
      `${qid}: recorded support must carry a completion source`);
  }
  ok('positive: concerns are named and recorded, never dismissed');
}

// ── POSITIVE 3 — method comparisons use route-owned support before closing ─────
{
  const sess = session(s3q02, allLitStates(s3q02));
  sess.history.push({
    role: 'user',
    content: 'I multiply the binomials first and keep the square: (12x² - 11x + 2)².',
  });
  const message = 'B. Is the separate-expansion method actually less error-prone, or is it just the familiar path?';
  const kind = classifyCompletionTurn({ message, locale: 'en' });
  assert.equal(kind, 'open_concern');
  const reply = buildCompletionClose({ kind, cart: s3q02, session: sess, message, locale: 'en', plainClose: CANNED });
  assert.match(reply, /not inherently better/i);
  assert.doesNotMatch(reply, /do not have verified source support/i);
  assert.match(reply, /Complete/);
  assert.match(String(sess.analytics?.events?.at(-1)?.source_id), /solution_route\.product_then_square/);
  ok('positive: route-owned method comparison is answered before completion');
}

// ── POSITIVE 4 — a final square-identity concern is answered before close ───────
{
  const sess = session(s3q02, allLitStates(s3q02));
  const message = "I get option B, but can you explain why (4x-1)^2 has the -8x middle term?";
  const reply = buildCompletionClose({ kind: 'open_concern', cart: s3q02, session: sess, message, locale: 'en', plainClose: CANNED });
  assert.match(reply, /two cross-products are both −ab/i);
  assert.doesNotMatch(reply, /do not have verified source support/i);
  assert.match(reply, /Complete/);
  ok('positive: final square-identity concern is answered before completion');
}

// ── NEGATIVE — author planning context is not completion teaching ───────────────
{
  const cart = structuredClone(s3q02);
  cart.strategy_overview = { en: 'DISTRACTORS TEST WHETHER THE STUDENT CAN PLAN.', fr: 'Les distracteurs testent la planification.' };
  const sess = session(cart, allLitStates(cart));
  const message = 'Which method is better, and why?';
  const reply = buildCompletionClose({ kind: 'open_concern', cart, session: sess, message, locale: 'en', plainClose: CANNED });
  assert.doesNotMatch(reply, /DISTRACTORS TEST WHETHER THE STUDENT CAN PLAN/i);
  assert.match(reply, /do not have verified source support/i);
  ok('negative: strategy overview is unavailable when route teaching is absent');
}

// ── POSITIVE 5 — a final checking question gets an actual checking method ───────
{
  const sess = session(s3q02, allLitStates(s3q02));
  sess.history.push({ role: 'user', content: 'My route starts with (12x² - 11x + 2)².' });
  const message = 'Is there a way to check the trinomial expansion without redoing the whole thing?';
  const reply = buildCompletionClose({ kind: 'open_concern', cart: s3q02, session: sess, message, locale: 'en', plainClose: CANNED });
  assert.match(reply, /substitute x = 0 or 1/i);
  assert.doesNotMatch(reply, /do not have verified source support/i);
  assert.match(reply, /Complete/);
  ok('positive: final expansion-check question is answered before completion');
}

// ── POSITIVE 6 — authored support answers the concern when it exists ────────────
{
  const cart = s4q17;
  const sess = session(cart, allLitStates(cart));
  const message = 'I got the area but I still do not see why AB is not the height. Explain why AB does not work as the height of the trapezoid?';
  const reply = buildCompletionClose({ kind: 'open_concern', cart, session: sess, message, locale: 'en', plainClose: CANNED });
  assert.ok(reply.includes('span its two parallel base lines'),
    `REGRESSION: existing authored support was not used: ${reply}`);
  const recorded = (sess.analytics?.events || []).filter(e => e.type === 'teaching_support');
  assert.match(String(recorded[0]?.source_id), /^completion\.concern\./,
    'an authored answer must be recorded with its concern source');
  ok('positive: the concern is answered from existing authored support');
}

// ── POSITIVE 3 — a plain correct final answer keeps today's close ───────────────
{
  const plain = 'So the area is about 1659 cm squared. Thanks, that matches my work.';
  assert.equal(classifyCompletionTurn({ message: plain, locale: 'en' }), 'plain',
    'a plain correct final answer must stay plain');
  assert.equal(buildCompletionClose({ kind: 'plain', locale: 'en', plainClose: CANNED }), CANNED,
    'plain completion must stay identical to the existing canned close');
  ok('positive: plain correct completion keeps the unchanged close');
}

// ── NEGATIVE 1 — an answer contradicting the source key is never confirmed ──────
{
  const kind = classifyCompletionTurn({ message: 'I think it is option B', locale: 'en', contradictsFinal: true });
  assert.notEqual(kind, 'confirm', 'contradicting answer must never be confirmed');
  const reply = buildCompletionClose({ kind, locale: 'en', plainClose: CANNED });
  assert.equal(/\byes\b/i.test(reply), false, 'REGRESSION: contradicting answer confirmed with "Yes"');
  assert.equal(/your work is correct/i.test(reply), false, 'REGRESSION: contradicting answer praised');
  ok('negative: contradicting answers are not confirmed');
}

// ── NEGATIVE 2 — a bare topic question is not a confirmation request ────────────
{
  for (const message of ['what is a trinomial?', 'why do we take absolute values?', "qu'est-ce qu'un trinôme ?"]) {
    assert.notEqual(classifyCompletionTurn({ message, locale: 'en' }), 'confirm',
      `REGRESSION: "${message}" must not be treated as a confirmation request`);
  }
  ok('negative: topic questions are not confirmations');
}

// ── BREADTH — the rule is content-independent across both levels ────────────────
{
  for (const file of ['s3q15_water_tank.json', 's4q02_correlation_ordering.json', 's4q06_sine_law.json', 's4q17_trapezoid_area.json']) {
    const rel = file.startsWith('s3') ? `data/cartridges/sec3/${file}` : `data/cartridges/sec4/${file}`;
    const cart = JSON.parse(readFileSync(new URL(rel, root), 'utf8'));
    assert.ok(cart.concept_order?.length, `${file} must expose a concept order`);
    assert.equal(classifyCompletionTurn({ message: 'Is that the answer?', locale: 'en' }), 'confirm',
      `${file}: a direct confirmation question is content-independent`);
    assert.equal(classifyCompletionTurn({ message: 'I still do not see why.', locale: 'en' }), 'open_concern',
      `${file}: a stated doubt is content-independent`);
    const fr = buildCompletionClose({ kind: 'open_concern', locale: 'fr', plainClose: 'Terminé.' });
    assert.notEqual(fr, buildCompletionClose({ kind: 'open_concern', locale: 'en', plainClose: 'Terminé.' }),
      `${file}: the close must be localized`);
  }
  ok('breadth: 4 cartridges across both levels, EN + FR');
}

// ── STRUCTURAL — the completion branch consumes the classifier ──────────────────
{
  const source = readFileSync(new URL('server.js', root), 'utf8');
  const branch = source.slice(source.indexOf('const completedRoute = acceptedSolutionCompletion'));
  const completion = branch.slice(0, branch.indexOf('const mcLetter = finalAnswerLetter'));
  assert.ok(completion.includes('classifyCompletionTurn('),
    "completion branch must classify the learner's final turn");
  assert.ok(completion.includes('contradictsFinal: messageContradictsCartFinalOption(cart, message, locale)'),
    'completion branch must refuse to confirm an answer contradicting the source key');
  assert.ok(completion.includes('buildCompletionClose('),
    'completion branch must build the close from the classified kind');
  assert.ok(!/return COPY\.allCompleteClose;/.test(completion),
    'REGRESSION: the unconditional canned close must not return');
  ok('structural: server.js completion branch carries the fix');
}

// ── POSITIVE — answer-step evidence reconciliation, bank-wide ───────────────────
{
  const s4q02 = load('data/cartridges/sec4/s4q02_correlation_ordering.json');
  const s3q07 = load('data/cartridges/sec3/s3q07_cone_sphere_volume.json');
  const mismatch = reconcileAnswerStepEvidence({
    cart: s4q02,
    message: "I get 3, 1, and 2 because -0.88 is the smallest number, so B matches the order I found.",
    session: { conceptStates: { identifies_answer: 'UNLIT' } },
    locale: 'en',
  });
  assert.equal(mismatch.kind, 'error_support',
    'a declared wrong order must be treated as an error even when broad keywords also match');
  assert.equal(mismatch.correctLetter, 'C', 'the option owner must supply the correct letter');
  assert.equal(mismatch.prerequisiteId !== null, true, 'the error must route back to its prerequisite');

  const nonnumericMismatch = reconcileAnswerStepEvidence({
    cart: s4q02,
    message: 'My order is 2, 1, and 3, but I think that is option B.',
    session: { conceptStates: { orders_by_strength: 'LIT', identifies_answer: 'BLOCKED' } },
    locale: 'en',
  });
  assert.equal(nonnumericMismatch.kind, 'option_mismatch',
    'a correct nonnumeric prerequisite result with the wrong option must name the mismatch');
  assert.equal(nonnumericMismatch.statesPrerequisiteResult, true,
    'ordinary prerequisite evidence must work without numeric_validation.expected');

  const correct = reconcileAnswerStepEvidence({
    cart: s4q02,
    message: 'The order is 2, 1 and 3, which is option C.',
    session: {}, locale: 'en',
  });
  assert.equal(correct.kind, 'confirm', 'a correct stated result must be confirmed, not treated as confusion');

  // Held-out question through the same shared logic (no question-specific branch).
  const heldOut = reconcileAnswerStepEvidence({
    cart: s3q07,
    message: 'I think the answer is B.',
    session: {}, locale: 'en',
  });
  assert.equal(['error_support', 'confirm'].includes(heldOut.kind), true,
    `held-out question must reconcile through the same logic, got ${heldOut.kind}`);
  ok('positive: answer-step evidence reconciled (s4q02 mismatch/correct + held-out s3q07)');
}

// A separately asked method question must not negate an adopted answer.
{
  const saved = load('data/benchmarks/bank-recordings/preview-20260920-six/s4q06_challenger.json');
  const geometry = load('data/cartridges/sec4/s4q06_sine_law.json');
  for (const turn of saved.messages.filter(item => item.role === 'learner').slice(0, 2)) {
    assert.equal(reconcileAnswerStepEvidence({ cart: geometry, message: turn.content }).kind, 'confirm',
      'complete recorded work plus a separate method concern must keep its adopted answer');
  }
  const transfer = load('data/cartridges/sec4/s4q02_correlation_ordering.json');
  assert.equal(reconcileAnswerStepEvidence({ cart: transfer,
    message: 'My order is 2, 1, 3. I choose option C. Why is my signed-number method wrong?' }).kind, 'confirm');
  for (const message of ['Option C is wrong.', 'Not option C.', 'Option C. That is wrong.',
    'Option C. But wait, that does not feel right.',
    'My order is 2, 1, 3, but I choose option B. Why is that method wrong?']) {
    assert.notEqual(reconcileAnswerStepEvidence({ cart: transfer, message }).kind, 'confirm', message);
  }
  ok('answer ownership: unrelated method questions do not negate choices; actual rejection stays blocked');
}

console.log(`\nCOMPLETION CLOSE: GREEN (${checks} checks)`);
