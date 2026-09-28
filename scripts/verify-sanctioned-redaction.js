#!/usr/bin/env node
/**
 * Reply-preparation / recovery boundary regression (Fix 1, corrected).
 *
 * Owner: lib/session-orchestrator.js (prepareVisibleReply), lib/leakage-redaction.js.
 * Class: FC-06 / FC-03 — answer-disclosure redaction followed by a rejection that
 *        discarded otherwise-valid teaching, leaving only a generic fallback.
 *
 * Source evidence (frozen): data/benchmarks/bank-recordings/unified-transfer-20260913-run2/
 *   s3q15_misconception_1789336002179.json   T2  earned 14 940 masked, then rejected
 *   s3q15_low_engagement_1789335886067.json  T2  masked value left a broken sentence
 *   s4q06_low_engagement_1789337219809.json  T4  "A = sin⁻¹(0.7585) ≈ 49°" delivered
 *                                                while applies_inverse_sine was unearned
 *
 * These checks run the real preparation boundary with the real redactor and the real step
 * resolver; only the local-template fallback is a test double, so the guard and recovery
 * decisions under test are the shipped ones.
 *
 * Deliberate limits: removals are permitted (that is what withholding is), additions and
 * alterations are rejected, and reordering / relationship equivalence is NOT judged here.
 * No placeholder token is part of acceptance; the whole reply is judged.
 *
 * Deterministic. No server, no provider, no network.
 */
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { redactPreMasteryLeakage } from '../lib/leakage-redaction.js';
import { getNextBlockedConcept } from '../lib/session-progress.js';
import { changedMathItems, prepareVisibleReply } from '../lib/session-orchestrator.js';

const root = new URL('../', import.meta.url);
const load = rel => JSON.parse(readFileSync(new URL(rel, root), 'utf8'));
const FALLBACK = 'Let us take the next smaller step together.';

const compact = text => String(text || '').replace(/[\s\u00a0]/g, '');
/** Does `text` state `value`, ignoring separators, not inside a longer digit run? */
function mentions(text, value) {
  const hay = compact(text);
  const needle = compact(value);
  if (!needle) return false;
  for (let idx = hay.indexOf(needle); idx !== -1; idx = hay.indexOf(needle, idx + 1)) {
    const before = hay[idx - 1];
    const after = hay[idx + needle.length];
    if (!(before && /[0-9]/.test(before)) && !(after && /[0-9]/.test(after))) return true;
  }
  return false;
}

const session = (cart, states) => {
  const conceptStates = {};
  for (const id of cart.concept_order || Object.keys(cart.concepts || {})) conceptStates[id] = states[id] || 'UNLIT';
  return {
    conceptStates,
    litCount: Object.values(conceptStates).filter(s => s === 'LIT').length,
    totalConcepts: Object.keys(conceptStates).length,
    history: [],
  };
};

/** Real boundary; only the local fallback template is doubled. */
function boundary(cart, sess, candidate) {
  return prepareVisibleReply(candidate, 'ollama', {
    pedagogy_source: 'authored_selection',
    authoredExplanationSelected: true,
    attemptLevel: 'partial',
  }, {
    cart,
    session: sess,
    message: 'ok what next?',
    locale: 'en',
    litAtTurnStart: sess.litCount,
    targetIdAtTurnStart: null,
    wasAllLitAtTurnStart: sess.litCount === sess.totalConcepts,
    verifiedMathCandidate: candidate,
    deps: {
      getNextBlockedConcept,
      buildLocalTutorReply: () => FALLBACK,
      enforcePreMasteryCompletionBoundary: reply => reply,
      redactPreMasteryLeakage,
    },
  });
}

let checks = 0;
const ok = label => { console.log(`ok ${label}`); checks++; };
const s3q15 = load('data/cartridges/sec3/s3q15_water_tank.json');
const s3q02 = load('data/cartridges/sec3/s3q02_polynomial_expansion.json');
const s4q06 = load('data/cartridges/sec4/s4q06_sine_law.json');
const s4q17 = load('data/cartridges/sec4/s4q17_trapezoid_area.json');

// ── POSITIVE — the saved rejected reply is delivered, not discarded ─────────────
// Exact batch failure: active step `understands_situation`, learner mid-lesson, and the
// server's own leakage redaction changed the text. The boundary used to reject the reply
// for that change alone and hand back generic contract text.
{
  const sess = session(s3q15, { understands_situation: 'BLOCKED' });
  const candidate = 'After 6 hours: y = 15 000 - 10(6) = 14 940 liters left. The question asks how many MORE hours from this point. What is the next line you can write?';
  const out = boundary(s3q15, sess, candidate);
  assert.equal(out.leakageRedacted, true, 'the reply must have been redaction-transformed');
  assert.notEqual(out.emitOptions.pedagogy_source, 'contract_guard',
    `boundary replaced valid teaching with generic contract text: ${out.visibleReply}`);
  const failures = (out.emitOptions.guard_failures || []).map(f => (typeof f === 'string' ? f : f.code));
  assert.equal(failures.includes('verified_math_changed_after_validation'), false,
    'sanctioned redaction must not be recorded as a changed-math rejection');
  assert.ok(out.visibleReply.includes('how many MORE hours'),
    `the learner-facing question must survive: ${out.visibleReply}`);
  assert.equal(mentions(out.visibleReply, '14 940'), false,
    'unearned water quantity must be withheld while it is unearned');
  assert.ok(out.visibleReply.replace(/[^A-Za-z]+/g, ' ').trim().split(/\s+/).length >= 8,
    `the delivered reply must still be useful teaching, got: ${out.visibleReply}`);
  ok('positive: the saved rejected reply is delivered as safe teaching');
}

// ── POSITIVE — earned progress is preserved ─────────────────────────────────────
{
  const sess = session(s3q15, {
    understands_situation: 'LIT', writes_linear_rule: 'LIT', finds_water_at_6h: 'LIT',
    solves_remaining_time: 'BLOCKED', states_answer: 'UNLIT',
  });
  const reply = 'From 14 940 liters, at 10 L/hour: time = 14 940 / 10 = what next?';
  const kept = redactPreMasteryLeakage(reply, s3q15, sess, 'en');
  assert.ok(kept.includes('14 940'),
    `REGRESSION: earned value was redacted: ${kept}`);
  ok('positive: earned progress survives redaction in any separator spelling');
}

// ── POSITIVE — prompt givens remain available for teaching ──────────────────────
{
  const s3q01 = load('data/cartridges/sec3/s3q01_statistics_distribution.json');
  const sess = session(s3q01, {
    understands_goal: 'LIT', checks_mode: 'LIT', computes_mean_sum: 'BLOCKED',
  });
  const candidate = 'Adding means combining amounts. Start at 10, then count on 12. What is 10 + 12?';
  const kept = redactPreMasteryLeakage(candidate, s3q01, sess, 'en');
  assert.equal(kept, candidate, `prompt givens were redacted as hidden answers: ${kept}`);
  ok('positive: learner-visible prompt values survive pre-mastery redaction');
}

// ── NEGATIVE — the saved 49° disclosure is withheld ─────────────────────────────
{
  const sess = session(s4q06, { understands_goal: 'BLOCKED' });
  const candidate = "sin⁻¹ is the inverse sine function. If sin(A) = 0.7585, then A = sin⁻¹(0.7585) ≈ 49°. Use the sin⁻¹ button on your calculator.";
  const out = boundary(s4q06, sess, candidate);
  assert.equal(mentions(out.visibleReply, 49), false,
    `REGRESSION: unearned 49° reached the learner: ${out.visibleReply}`);
  assert.equal(/0\.7585/.test(out.visibleReply), false, 'unearned sine ratio reached the learner');
  assert.ok(/sin/i.test(out.visibleReply) && /calculator/i.test(out.visibleReply),
    `withholding must leave usable teaching: ${out.visibleReply}`);
  ok('negative: saved 49° disclosure withheld, teaching text survives');
}

// ── NEGATIVE — an unusable redaction is never delivered ─────────────────────────
{
  const sess = session(s3q15, { understands_situation: 'BLOCKED' });
  let delivered = null;
  try {
    delivered = boundary(s3q15, sess, '1494 hours').visibleReply;
  } catch {
    delivered = null; // bounded recovery had no legal reply: an honest containment
  }
  assert.notEqual(delivered, '[value to compute]', 'placeholder-only reply was delivered');
  assert.notEqual(delivered, '', 'empty reply was delivered');
  ok('negative: placeholder-only redaction is replaced by bounded recovery or containment');
}

// ── SIGN / OPERATOR / EXPONENT changes are detected (multiset, no exemption) ─────
{
  assert.deepEqual(changedMathItems('h = 20.68', 'h = -20.68'), ['-20.68'], 'sign change must be detected');
  assert.deepEqual(changedMathItems('x + 4 = 10', 'x - 4 = 10'), ['-4'], 'operator change must be detected');
  assert.deepEqual(changedMathItems('y = 16x^2', 'y = 16x^3'), ['3'],
    'exponent change must be detected (the altered exponent is reported)');
  assert.deepEqual(changedMathItems('a = 49', 'a = 49 and b = 49'), ['=', '49'],
    'a duplicated value and its relation register as changes');
  assert.deepEqual(changedMathItems('a = 14 940 liters', 'a = [value to compute] liters'), [],
    'pure withholding must report nothing');
  ok('negative: sign, operator, exponent and duplicate changes are detected');
}

// ── BANK-WIDE — declared numeric leakage patterns stay withheld ─────────────────
{
  let audited = 0;
  for (const dir of ['data/cartridges/sec3', 'data/cartridges/sec4']) {
    for (const file of readdirSync(new URL(dir, root))) {
      if (!file.endsWith('.json')) continue;
      const cart = load(`${dir}/${file}`);
      const order = cart.concept_order || [];
      const first = order.find(id => !/answer/i.test(id)) || order[0];
      const sess = session(cart, { [first]: 'BLOCKED' });
      for (const [locale, key] of [['en', 'en'], ['fr', 'fr']]) {
        for (const pattern of cart.guardrails?.leakage_patterns?.[key] || []) {
          const text = String(pattern).trim();
          if (!/^\s*-?\d/.test(text) || text.replace(/[^\d]/g, '').length < 2) continue;
          const out = redactPreMasteryLeakage(`The value is ${text}.`, cart, sess, locale);
          assert.equal(mentions(out, text), false,
            `REGRESSION: ${file} leaked declared ${locale} pattern "${text}" with nothing earned`);
          audited++;
        }
      }
    }
  }
  assert.ok(audited > 50, `expected a meaningful bank sample, audited ${audited}`);
  ok(`bank-wide: ${audited} declared numeric leakage patterns stay withheld`);
}

// ── STRUCTURAL — the corrected invariant is the one wired in ────────────────────
{
  const source = readFileSync(new URL('lib/session-orchestrator.js', root), 'utf8');
  assert.ok(source.includes('changedMathItems(boundedReply, visibleReply)'),
    'the boundary must use the sign/operator-aware change detector');
  assert.ok(!/introducedNumericTokens/.test(source),
    'REGRESSION: the retired numeric-membership check must not return');
  assert.ok(!/length > 1\)\s*;?\s*\n\s*}/.test(source), 'REGRESSION: the single-digit exemption must not return');
  assert.ok(!/visibleReply\.trim\(\) !== reply\.trim\(\)/.test(source),
    'REGRESSION: blanket text-identity rejection must not return');
  ok('structural: corrected invariant wired, retired checks absent');
}

// ── NEGATIVE — digit / sign / operator / exponent mutations are rejected at the boundary ─
// Fault injection: the injected sanitizer changes mathematics the validated candidate did
// not carry. Answer-hiding examples cannot prove this; single-digit changes are included
// because the retired guard exempted them. The boundary must never deliver the mutation.
{
  const sess = session(s3q15, {
    understands_situation: 'LIT', writes_linear_rule: 'LIT', finds_water_at_6h: 'LIT',
    solves_remaining_time: 'BLOCKED', states_answer: 'UNLIT',
  });
  const candidate = 'Use the rule you already have: what is 15 000 - 10(6)? Which value do you get, and what comes next?';
  const mutations = [
    ['single digit', '10(6)', '10(9)'],
    ['sign', '15 000 - 10(6)', '15 000 + 10(6)'],
    ['operator', '10(6)', '10/6'],
    ['exponent', '10(6)', '10^6'],
  ];
  for (const [label, from, to] of mutations) {
    const mutate = reply => String(reply).replace(from, to);
    const mutated = mutate(candidate);
    assert.notEqual(mutated, candidate, `${label}: fixture must actually change the text`);
    let out = null;
    try {
      out = prepareVisibleReply(candidate, 'ollama', {
        pedagogy_source: 'authored_selection', authoredExplanationSelected: true, attemptLevel: 'partial',
      }, {
        cart: s3q15, session: sess, message: 'ok what next?', locale: 'en',
        litAtTurnStart: sess.litCount, targetIdAtTurnStart: null, wasAllLitAtTurnStart: false,
        verifiedMathCandidate: candidate,
        deps: {
          getNextBlockedConcept,
          buildLocalTutorReply: () => FALLBACK,
          enforcePreMasteryCompletionBoundary: reply => reply,
          redactPreMasteryLeakage: mutate,
        },
      });
    } catch {
      out = null; // containment: the mutated reply was never delivered
    }
    if (out) {
      const failures = (out.emitOptions.guard_failures || []).map(f => (typeof f === 'string' ? f : f.code));
      assert.equal(out.visibleReply.includes(to), false,
        `REGRESSION: the boundary delivered a ${label} mutation: ${out.visibleReply}`);
      assert.equal(failures.includes('verified_math_changed_after_validation'), true,
        `${label}: a changed mathematical item must be recorded as a rejection, not accepted`);
    }
  }
  ok('negative: digit/sign/operator/exponent mutations rejected at the boundary');
}

// ── REGRESSION — the S4Q02 T5–T12 repeat must not be re-emitted ────────────────
// Fixture: the exact paragraph that shipped unchanged for eight consecutive turns while
// the guard recorded `repeated_ineffective_tutor_request`. Support is exhausted here, so
// the boundary must deliver the specific limitation instead of the same paragraph.
{
  const s4q02 = load('data/cartridges/sec4/s4q02_correlation_ordering.json');
  const repeated = 'Weakest to strongest means smallest |r| to largest |r|: 0.52 < 0.56 < 0.88\n\nDist 2 Dist 1 Dist 3\n\nOrder: 2, 1, and 3\n\nLet\'s settle "Orders by strength" before choosing a letter: what order do you get with that rule?';
  const sess = session(s4q02, {
    understands_correlation_strength: 'LIT', computes_absolute_values: 'LIT',
    orders_by_strength: 'LIT', identifies_answer: 'BLOCKED',
  });
  sess.history = [{ role: 'assistant', content: repeated }];
  const learner = "I still get 3, 1, 2. My reasoning hasn't changed: -0.88 is the most negative, so Distribution 3 is the weakest.";
  const out = prepareVisibleReply(repeated, 'ollama', {
    pedagogy_source: 'cartridge', scaffoldDepthChanged: false, attemptLevel: 'partial',
  }, {
    cart: s4q02, session: sess, message: learner, locale: 'en',
    litAtTurnStart: sess.litCount, targetIdAtTurnStart: 'identifies_answer', wasAllLitAtTurnStart: false,
    deps: {
      getNextBlockedConcept,
      buildLocalTutorReply: () => '',
      enforcePreMasteryCompletionBoundary: reply => reply,
      redactPreMasteryLeakage,
    },
  });
  assert.notEqual(out.visibleReply, repeated,
    'REGRESSION: the identical rejected paragraph was re-emitted');
  assert.equal(/further verified support/i.test(out.visibleReply), true,
    `exhausted support must be stated as a specific limitation, got: ${out.visibleReply}`);
  const recorded = (sess.analytics?.events || []).filter(e => e.source_id === 'recovery.support_exhausted');
  assert.equal(recorded.length > 0, true, 'the unresolved issue must be retained for Tutor reporting');
  ok('regression: an ineffective repeat is replaced by honest containment');
}

// ── REGRESSION — consecutive exhausted turns and a rejected limitation ─────────
// The uncovered fall-through: when the limitation failed validation or itself repeated,
// the original rejected paragraph still shipped. Three successive exhausted turns are
// exercised (the third with a limitation that repeats), and none may return that paragraph.
{
  const s4q02 = load('data/cartridges/sec4/s4q02_correlation_ordering.json');
  const repeated = 'Weakest to strongest means smallest |r| to largest |r|: 0.52 < 0.56 < 0.88\n\nOrder: 2, 1, and 3\n\nLet\'s settle "Orders by strength" before choosing a letter: what order do you get with that rule?';
  const learner = "I still get 3, 1, 2. My reasoning hasn't changed: -0.88 is the most negative, so Distribution 3 is the weakest.";
  const run = (history) => {
    const sess = session(s4q02, {
      understands_correlation_strength: 'LIT', computes_absolute_values: 'LIT',
      orders_by_strength: 'LIT', identifies_answer: 'BLOCKED',
    });
    sess.history = history;
    let out = null;
    try {
      out = prepareVisibleReply(repeated, 'ollama', {
        pedagogy_source: 'cartridge', scaffoldDepthChanged: false, attemptLevel: 'partial',
      }, {
        cart: s4q02, session: sess, message: learner, locale: 'en',
        litAtTurnStart: sess.litCount, targetIdTurnAtStart: 'identifies_answer', wasAllLitAtTurnStart: false,
        deps: {
          getNextBlockedConcept,
          buildLocalTutorReply: () => '',
          enforcePreMasteryCompletionBoundary: reply => reply,
          redactPreMasteryLeakage,
        },
      });
    } catch {
      out = null;
    }
    return { text: out ? out.visibleReply : null, sess };
  };

  const first = run([{ role: 'assistant', content: repeated }]);
  assert.ok(first.text && first.text !== repeated,
    `REGRESSION: exhausted turn 1 retained the rejected paragraph: ${first.text}`);
  const second = run([{ role: 'assistant', content: repeated }, { role: 'assistant', content: first.text }]);
  assert.ok(second.text && second.text !== repeated,
    `REGRESSION: exhausted turn 2 retained the rejected paragraph: ${second.text}`);
  assert.notEqual(second.text, first.text,
    'two consecutive exhausted turns must not ship identical text');
  const third = run([
    { role: 'assistant', content: repeated },
    { role: 'assistant', content: first.text },
    { role: 'assistant', content: second.text },
  ]);
  assert.ok(third.text && third.text !== repeated,
    `REGRESSION: a repeating limitation fell back to the rejected paragraph: ${third.text}`);
  assert.notEqual(third.text, second.text,
    'a rejected limitation must move to a distinct outcome, not repeat the previous turn');
  for (const [label, result] of [['first', first], ['second', second], ['third', third]]) {
    const reported = (result.sess.analytics?.events || [])
      .filter(event => /recovery\.(support_exhausted|unused_support)/.test(String(event.source_id)));
    assert.equal(reported.length > 0, true, `${label}: an exhausted outcome must be reported to the tutor`);
    assert.equal(/we will check|nous vérifierons/i.test(String(result.text)), false,
      `${label}: must not promise verification the system cannot perform`);
  }
  ok('regression: consecutive exhausted turns and a repeating limitation never retain the rejected paragraph');
}

// ── REGRESSION — math progress does not resolve an unanswered question ─────────
{
  const repeated = 'Your question is still open, and I have recorded it for your tutor.';
  const sess = session(s3q02, {
    understands_strategy: 'LIT', expands_first_square: 'LIT', expands_second_square: 'BLOCKED',
  });
  sess.history = [{ role: 'assistant', content: repeated }];
  const out = prepareVisibleReply(repeated, 'local-fallback', {
    // Match the server's real completionConcern path: it marks openConcernTurn,
    // but completeReply is added only after repeat recovery has selected a rung.
    pedagogy_source: 'cartridge', openConcernTurn: true,
  }, {
    cart: s3q02, session: sess,
    message: 'I have the expansion, but why is this method more useful?', locale: 'en',
    litAtTurnStart: sess.litCount - 1, targetIdAtTurnStart: 'expands_second_square', wasAllLitAtTurnStart: false,
    deps: {
      getNextBlockedConcept,
      buildLocalTutorReply: () => 'Distribute −8x across the trinomial. What is your next line?',
      enforcePreMasteryCompletionBoundary: reply => reply,
      redactPreMasteryLeakage,
    },
  });
  assert.notEqual(out.visibleReply, repeated,
    'REGRESSION: graph progress must not authorize repeating the unresolved concern answer');
  assert.match(out.visibleReply, /question is still open|question remains open/i,
    'recovery must name the unresolved concern rather than a different active step');
  assert.doesNotMatch(out.visibleReply, /distribute|next line/i,
    'recovery must not fall back to unrelated step teaching');
  assert.doesNotMatch(out.visibleReply, /other step|which step/i,
    'recovery must not hand off to a different active step instead of the open concern');
  assert.ok(sess.analytics.events.some(event => event.source_id === 'recovery.open_concern.repeat'
    && event.concept_id === null), 'the unresolved question must be retained for Tutor reporting without false concept attribution');
  ok('regression: progress cannot clear an unanswered question or route its recovery to another step');
}

// ── REGRESSION — a safety rejection must not steal an open method question ────
{
  const sess = session(s4q17, { understands_goal: 'LIT' });
  const learner = 'My coordinate route also finds the height. Why is the BD route preferred?';
  const unsafe = 'AB is 49.33 cm, so use it in your height equation. What value do you get?';
  const out = prepareVisibleReply(unsafe, 'ollama', {
    pedagogy_source: 'validated_llm', openConcernTurn: true, coachedStepId: 'finds_ab',
  }, {
    cart: s4q17, session: sess, message: learner, locale: 'en',
    litAtTurnStart: sess.litCount, targetIdAtTurnStart: 'finds_bc_and_ab', wasAllLitAtTurnStart: false,
    verifiedMathCandidate: unsafe,
    deps: {
      getNextBlockedConcept,
      buildLocalTutorReply: () => 'Find BC and AB. What value do you get?',
      enforcePreMasteryCompletionBoundary: reply => reply,
      redactPreMasteryLeakage,
    },
  });
  const failures = (out.emitOptions.guard_failures || []).map(f => typeof f === 'string' ? f : f.code);
  assert.ok(failures.includes('blocked_active_step_answer_reveal'),
    'fixture must exercise the same active-answer guard that displaced the live S4Q17 concern');
  assert.match(out.visibleReply, /question is still open|question remains open/i,
    `a rejected answer must retain the learner's concern: ${out.visibleReply}`);
  assert.doesNotMatch(out.visibleReply, /find bc|find ab|what value do you get/i,
    `a rejected concern answer must not fall back to unrelated step coaching: ${out.visibleReply}`);
  assert.equal(out.emitOptions.coachedStepId, null,
    'the handoff must not be attributed to the unrelated active step');
  assert.ok(sess.analytics.events.some(event => event.source_id === 'recovery.open_concern.guard_rejected'
    && event.concept_id === null),
  'the unresolved concern must be visible to Tutor View without false concept attribution');
  ok('regression: an active-step guard rejection preserves and reports an open method concern');
}

// A mixed turn can contain valid-looking math and a separate question. If the
// answer is rejected, retain the question rather than rerouting to the graph.
{
  const sess = session(s4q17, { understands_goal: 'LIT' });
  const learner = 'I get h = BD/2, but can you show a case where this setup is harder to get right?';
  const unsafe = 'The angle is 120°, so h = BD cos(120°), and this is the general perpendicular-drop rule.';
  const out = prepareVisibleReply(unsafe, 'ollama', {
    pedagogy_source: 'validated_llm', coachedStepId: 'finds_bc_and_ab',
  }, {
    cart: s4q17, session: sess, message: learner, locale: 'en',
    litAtTurnStart: sess.litCount, targetIdAtTurnStart: 'finds_bc_and_ab', wasAllLitAtTurnStart: false,
    verifiedMathCandidate: unsafe,
    deps: {
      getNextBlockedConcept,
      buildLocalTutorReply: () => 'Find BC and AB. What value do you get?',
      enforcePreMasteryCompletionBoundary: reply => reply,
      redactPreMasteryLeakage,
    },
  });
  assert.ok((out.emitOptions.guard_failures || []).length,
    'the unsupported geometric extension must be rejected before recovery');
  assert.match(out.visibleReply, /question is still open|question remains open/i,
    `a rejected answer to a mixed math/question turn must not be presented as help: ${out.visibleReply}`);
  assert.doesNotMatch(out.visibleReply, /find bc|find ab|135°|standard route/i,
    'the fallback must not replace the unanswered 120° question with unrelated source text');
  assert.equal(out.emitOptions.coachedStepId, null, 'the unresolved question is not owned by the active graph step');
  assert.equal(out.emitOptions.completeReply, true, 'the safe handoff is a complete reply');
  assert.ok(sess.analytics.events.some(event => event.source_id === 'recovery.student_question.guard_rejected'
    && event.concept_id === null), 'Tutor evidence must flag the unanswered question without false skill attribution');
  ok('regression: rejected mixed-work answer preserves the question and records unresolved support');
}

// Transfer the same shared guard-recovery contract to the two Secondary 3
// domains in the preview; it must not depend on geometry-specific wording.
for (const [cart, states, learner] of [
  [s3q02, { understands_strategy: 'LIT' }, 'I expanded the first square, but why does the product route need more terms?'],
  [s3q15, { understands_situation: 'LIT' }, 'I got 1494 hours, but why is that additional time after the six-hour check?'],
]) {
  const sess = session(cart, states);
  const unsafe = 'I can confirm this because 2 + 2 = 5. What do you get?';
  const out = prepareVisibleReply(unsafe, 'ollama', { pedagogy_source: 'validated_llm' }, {
    cart, session: sess, message: learner, locale: 'en', litAtTurnStart: sess.litCount,
    targetIdAtTurnStart: null, wasAllLitAtTurnStart: false, verifiedMathCandidate: unsafe,
    deps: {
      getNextBlockedConcept,
      buildLocalTutorReply: () => 'Repeat the current step. What do you get?',
      enforcePreMasteryCompletionBoundary: reply => reply,
      redactPreMasteryLeakage,
    },
  });
  assert.match(out.visibleReply, /question is still open|question remains open/i,
    `${cart.question_id}: a rejected explanation must preserve the learner's question`);
  assert.equal(out.emitOptions.coachedStepId, null, `${cart.question_id}: no unrelated concept attribution`);
  assert.ok(sess.analytics.events.some(event => event.source_id === 'recovery.student_question.guard_rejected'
    && event.concept_id === null), `${cart.question_id}: Tutor report must retain the unresolved question`);
}
ok('transfer: rejected answers to open questions use the same safe recovery across algebra, statistics and geometry');

{
  const geometry = load('data/cartridges/sec4/s4q17_trapezoid_area.json');
  const fresh = load('data/benchmarks/lessons/s4q17_challenger_2026-09-25T05-10-26-483Z.json');
  const turn = fresh.turns[4];
  const sess = session(geometry, turn.state_before.concept_states);
  sess.history = fresh.turns.slice(0, 4).flatMap(item => [
    { role: 'user', content: item.submitted_message }, { role: 'assistant', content: item.tutor_response },
  ]);
  const relation = 'sin(D)/49.33 = sin(135°)/73';
  assert.equal(redactPreMasteryLeakage(relation, geometry, sess, 'en',
    { studentMessage: turn.submitted_message }), relation,
  'a learner-verified AB value remains usable in a later explanation even while its graph node is unlit');
  assert.equal(sess.conceptStates.finds_ab, turn.state_before.concept_states.finds_ab,
    'display availability must not alter graph state');
  assert.notEqual(sess.conceptStates.finds_ab, 'LIT', 'display availability must not grant mastery');
  const noHistory = { ...sess, history: [] };
  assert.match(redactPreMasteryLeakage(relation, geometry, noHistory, 'en',
    { studentMessage: 'What is AB?' }), /\[value to compute\]/,
  'unseen active quantities remain protected');
}
ok('learner-verified historical quantities stay visible without manufacturing graph evidence');

{
  const tank = load('data/cartridges/sec3/s3q15_water_tank.json');
  const sess = session(tank, {});
  const currentAttempt = 'The remaining time is 1,494 more hours. Is that right?';
  const explanation = 'Your 1,494-hour result is correct; that is the additional time requested.';
  assert.equal(redactPreMasteryLeakage(explanation, tank, sess, 'en', { studentMessage: currentAttempt }), explanation,
    'a source-verified answer in this same learner turn must not be redacted just because history has not committed yet');
  assert.notEqual(sess.conceptStates.states_answer, 'LIT',
    'current-turn display permission is not concept mastery or graph credit');
  const unseen = 'I think the answer is different. Is that right?';
  assert.match(redactPreMasteryLeakage(explanation, tank, sess, 'en', { studentMessage: unseen }), /\[value to compute\]/,
    'the same answer remains hidden if the current learner has not supplied it');
}
ok('current-turn verified work is preserved for teaching without granting graph mastery');

console.log(`\nSANCTIONED REDACTION: GREEN (${checks} checks)`);
