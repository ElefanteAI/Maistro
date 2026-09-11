#!/usr/bin/env node
/**
 * Responsive-teaching contract gate (current-work §24).
 *
 * CONTRACT
 *   The next tutor turn must respond accurately to the learner's contribution to
 *   the task actually asked, preserve demonstrated work, and provide an
 *   appropriate next learning action.
 *
 * This gate owns the machine-checkable half of that contract: **credit must
 * follow demonstrated work.** A learner who only ASKS about a relation has not
 * demonstrated it and must not light concepts; a learner who ASSERTS it must
 * still be credited exactly as before.
 *
 * It is deliberately two-sided. A gate that only proved "questions earn nothing"
 * could be satisfied by refusing all credit, which would destroy teaching. Every
 * positive case below therefore asserts credit SURVIVES.
 *
 * Owning code path: lib/student-move-classifier.js
 *   - isPureTopicQuestion   (interrogative form, question-agnostic)
 *   - shouldBlockGraphDelta (shared graph-advancement gate)
 *
 * This gate is deterministic: no server, no model, no network.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  isPureTopicQuestion,
  shouldBlockGraphDelta,
  classifyStudentMove,
} from '../lib/student-move-classifier.js';
import { conceptHasEvidence } from '../lib/concept-evidence.js';

const cart = id => JSON.parse(readFileSync(id, 'utf8'));
const s4q06 = cart('data/cartridges/sec4/s4q06_sine_law.json');
const s4q17 = cart('data/cartridges/sec4/s4q17_trapezoid_area.json');
const s3q02 = cart('data/cartridges/sec3/s3q02_polynomial_expansion.json');

let checks = 0;
const check = (label, fn) => { fn(); checks++; console.log(`  ok  ${label}`); };

/** Would this message light `conceptId` through the live gate? */
function wouldCredit(cartridge, conceptId, message, locale = 'en') {
  const move = classifyStudentMove(message, locale);
  if (shouldBlockGraphDelta(move.class, {}, message, locale)) return false;
  return conceptHasEvidence(cartridge.concepts[conceptId], message, locale, { cart: cartridge, conceptId });
}

// ---------------------------------------------------------------------------
console.log('\n1. NEGATIVE - pure questions must not earn mastery');
// Each substring-matches an authored evidence keyword, which is exactly why the
// naive path credited them. Regression source: tmp/m2-frozen-gemma3n.json
// (s4q06 turn 2 lit 2 concepts on a question).
const PURE_QUESTIONS = [
  [s4q06, 'recalls_sine_law', 'which side is opposite angle B?'],
  [s4q06, 'recalls_sine_law', 'is BC opposite angle B?'],
  [s4q06, 'recalls_sine_law', 'do I use the opposite side here?'],
  [s4q06, 'recalls_sine_law', 'which side is opposite angle A?'],
  [s3q02, 'understands_strategy', 'do i expand the square first?'],
  [s3q02, 'understands_strategy', 'should I use FOIL?'],
  [s4q17, 'understands_goal', 'is AC the hypotenuse?'],
];
for (const [c, id, msg] of PURE_QUESTIONS) {
  check(`no credit: "${msg}"`, () => {
    assert.equal(isPureTopicQuestion(msg), true, `not detected as pure question: ${msg}`);
    assert.equal(wouldCredit(c, id, msg), false, `unearned credit for ${id}: ${msg}`);
  });
}

// ---------------------------------------------------------------------------
console.log('\n2. POSITIVE - real assertions must STILL earn mastery');
// If any of these regress, the fix has over-blocked and broken teaching.
const ASSERTIONS = [
  [s4q06, 'recalls_sine_law', 'the sine law is a/sin(A) = b/sin(B)'],
  [s4q06, 'substitutes_values', '120/sin(A) = 128/sin(126)'],
  [s3q02, 'understands_strategy', 'i expand each square separately then multiply'],
];
for (const [c, id, msg] of ASSERTIONS) {
  check(`credit survives: "${msg}"`, () => {
    assert.equal(isPureTopicQuestion(msg), false, `assertion misread as question: ${msg}`);
    assert.equal(wouldCredit(c, id, msg), true, `lost legitimate credit for ${id}: ${msg}`);
  });
}

// ---------------------------------------------------------------------------
console.log('\n2b. BOUNDARY - a question carrying the learner\'s OWN math still counts as work');
// Deliberate scope limit. "should I use 120/sin(A) = 128/sin(126)?" is phrased as
// a question but contains a relation the learner produced, so it must remain
// creditable: withholding credit here would discard demonstrated work and
// re-ask for it, which is the very failure this contract exists to prevent.
// Whether that content was copied from the tutor is a separate, already-owned
// concern (independentEvidenceText / evidence provenance), not this gate's job.
// Upstream regression protected by verify-evidence-provenance.js test 79
// ("Is (3x+1)(x+5) correct?" must light its concept).
for (const msg of [
  'should I use 120/sin(A) = 128/sin(126)?',
  'Is (3x+1)(x+5) correct?',
  'so BC = 86 sin(55), right?',
  'is it 16x^2 - 8x + 1?',
]) {
  check(`learner math in a question is not a pure question: "${msg}"`, () => {
    assert.equal(isPureTopicQuestion(msg), false, `learner-produced math discarded: ${msg}`);
  });
}

// ---------------------------------------------------------------------------
console.log('\n3. POSITIVE - a question that ALSO asserts is not a pure question');
// Supplied help must be distinguished from demonstrated understanding, but a
// learner who commits to an answer while checking it has still asserted it.
for (const msg of [
  'is it BC? BC = 86 sin(55)',
  'i think 120/sin(A) = 128/sin(126). is that right?',
  'the sine law is a/sin(A) = b/sin(B), correct?',
]) {
  check(`mixed ask+assert not blocked: "${msg}"`, () => {
    assert.equal(isPureTopicQuestion(msg), false, `mixed message treated as pure question: ${msg}`);
  });
}

// ---------------------------------------------------------------------------
console.log('\n4. Hedged questions carry no assertion');
for (const msg of ['i think... which one is opposite B?', 'idk, is it BC?', 'maybe? which side is opposite angle B?']) {
  check(`hedge stays a question: "${msg}"`, () => {
    assert.equal(isPureTopicQuestion(msg), true, `hedged question not detected: ${msg}`);
  });
}

// ---------------------------------------------------------------------------
console.log('\n5. French parity');
check('fr pure question earns nothing', () => {
  assert.equal(isPureTopicQuestion("quel côté est opposé à l'angle B ?"), true);
  assert.equal(isPureTopicQuestion('est-ce que BC est opposé à B ?'), true);
  assert.equal(isPureTopicQuestion('dois-je utiliser la loi des sinus ?'), true);
});
check('fr assertion still asserts', () => {
  assert.equal(isPureTopicQuestion('la loi des sinus est a/sin(A) = b/sin(B)'), false);
});

// ---------------------------------------------------------------------------
console.log('\n6. Statements are never misread as questions');
for (const msg of ['BC = 86 sin(55)', '16x^2 - 8x + 1', 'the answer is B', 'A is opposite a']) {
  check(`statement unaffected: "${msg}"`, () => {
    assert.equal(isPureTopicQuestion(msg), false);
  });
}

// ---------------------------------------------------------------------------
console.log('\n7. Existing non-evidence classes still blocked (no regression)');
check('explanation requests and rejections still blocked', () => {
  for (const msg of ['i dont understand', 'what does perpendicular mean?', 'you already asked that']) {
    const move = classifyStudentMove(msg, 'en');
    assert.equal(shouldBlockGraphDelta(move.class, {}, msg, 'en'), true, `unblocked: ${msg}`);
  }
});

console.log(`\nRESPONSIVE TEACHING CREDIT: GREEN (${checks} checks)`);

