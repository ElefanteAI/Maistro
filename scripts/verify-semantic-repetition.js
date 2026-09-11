#!/usr/bin/env node
/**
 * Semantic-repetition contract gate (current-work §25).
 *
 * CONTRACT
 *   After "I don't understand" or "you already asked", the next response must
 *   provide relevant NEW help. Adding an introductory sentence in front of the
 *   same ineffective request is still a loop.
 *
 *   An unchanged graph alone does NOT prove stagnation: definitions, useful
 *   partial calculations and representation changes advance learning without
 *   lighting a concept. This gate must therefore reject cosmetic reframing while
 *   ACCEPTING genuine teaching that does not move the graph.
 *
 * Owning code path: lib/scaffold-escalation.js
 *   - tutorRequestCore          (what the turn actually asks, framing removed)
 *   - replyContentOverlap       (did the reply add content words?)
 *   - ineffectiveRepeatReason   (progress-aware decision)
 * Consumed at the single pre-emit choke point in lib/session-orchestrator.js.
 *
 * TRANSFER DISCIPLINE (orchestrator item 3): the rule was developed against the
 * recorded s4q17 failure, then frozen and tested unchanged on independently
 * written s4q06 and s3q02 inputs. Shared contract only — no question IDs, no
 * phrase whitelists.
 *
 * Deterministic: no server, no model, no network.
 */
import assert from 'node:assert/strict';
import {
  tutorRequestCore,
  replyContentOverlap,
  ineffectiveRepeatReason,
} from '../lib/scaffold-escalation.js';

let checks = 0;
const check = (label, fn) => { fn(); checks++; console.log(`  ok  ${label}`); };
const session = replies => ({ history: replies.map(content => ({ role: 'assistant', content })) });
const loop = (prev, next, ctx) => ineffectiveRepeatReason(session([prev]), next, ctx || {});

// ===========================================================================
// PART 1 - DEVELOPMENT QUESTION: s4q17, the recorded live exchange.
//
// HONEST CORRECTION. My §24 classifier flagged s4q17 turn 5 as "semantic
// repetition" from a crude 46-58% word-overlap heuristic. Measured properly
// (tmp/dbg-repeat.mjs) that turn asks a DIFFERENT question and contributes
// 74% new content words: it supplies sin(BAC) = BC / AC together with the known
// angle and hypotenuse, i.e. exactly the "useful partial calculation" the
// contract protects. So the recorded turn is NOT a loop, and D7 was a false
// positive of the metric, not a defect in the product.
//
// The gate therefore pins BOTH directions: the real recorded turn must be
// ACCEPTED, and a genuine reframed repeat must be REJECTED.
// ===========================================================================
console.log('\n1. DEVELOPMENT (s4q17) - recorded exchange, correctly classified');

const s4q17Prev = "Let's break down the relationship between the sides of a right triangle. The sine function relates the opposite side and the hypotenuse. In right triangle ABC, BC is the side opposite angle BAC, and AC is the hypotenuse. Do you remember the formula for sine?";
const s4q17Helpful = "I apologize for the repetition. Let's focus on the relationship between the sides again. In right triangle ABC, we have: sin(BAC) = BC / AC. We know that angle BAC = 55 degrees and AC = 86 cm. What can you say about BC based on this information?";

check('recorded s4q17 turn 5 is genuine new help, NOT a loop', () => {
  assert.equal(loop(s4q17Prev, s4q17Helpful), null,
    'supplying the formula and known values was misjudged as a loop');
  assert.ok(1 - replyContentOverlap(s4q17Prev, s4q17Helpful) > 0.5,
    'sanity: this turn really does add substantial new content');
});

check('the same apology in front of an UNCHANGED ask IS a loop', () => {
  const reframed = `I apologize for the repetition. Let's focus on the relationship between the sides again. ${s4q17Prev}`;
  assert.ok(loop(s4q17Prev, reframed),
    'apology + identical request slipped through');
});

check('cosmetic lead-in alone does not launder the same request', () => {
  const same = 'What is the value of BC?';
  assert.equal(loop(same, same), 'verbatim_repeat');
  assert.equal(loop(same, `I apologize for the repetition. ${same}`), 'reframed_same_request');
  assert.equal(loop(same, `Let's come back to that same point a different way. ${same}`), 'reframed_same_request');
});

check('question order does not disguise the same pair of asks', () => {
  const a = 'Which sides are parallel in the trapezoid? What is the perpendicular height?';
  const b = 'What is the perpendicular height? Which sides are parallel in the trapezoid?';
  assert.ok(loop(a, b), 'reordered identical asks treated as new help');
});

// ===========================================================================
// PART 2 - the rule must NOT punish real teaching (the over-block risk).
// ===========================================================================
console.log('\n2. Useful teaching survives WITHOUT graph advancement');

check('a definition answering a vocabulary request is not a loop', () => {
  const asked = 'What is the value of BC?';
  const defined = 'The perpendicular height is the distance between the two parallel sides, measured at a right angle. Knowing that, what is the value of BC?';
  assert.equal(loop(asked, defined), null, 'explaining a term was treated as a loop');
});

check('a worked partial calculation is not a loop', () => {
  const asked = 'What is the value of BC?';
  const partial = 'Substituting the known values gives sin(55) = BC / 86, so BC = 86 * sin(55). What does that evaluate to?';
  assert.equal(loop(asked, partial), null, 'a partial calculation was treated as a loop');
});

check('a representation change is not a loop', () => {
  const asked = 'Which sides are parallel?';
  const redrawn = 'Picture the trapezoid split into a rectangle plus a right triangle. Sketch that split; which two edges never meet?';
  assert.equal(loop(asked, redrawn), null, 'a representation change was treated as a loop');
});

check('graph advancement always clears the check', () => {
  const same = 'What is the value of BC?';
  assert.equal(loop(same, same, { graphAdvanced: true }), null);
});

check('deeper scaffold depth always clears the check', () => {
  const same = 'What is the value of BC?';
  assert.equal(loop(same, same, { depthChanged: true }), null);
});

check('an explanation with no question at all is allowed', () => {
  const asked = 'What is the value of BC?';
  const explain = 'Recall that sine compares the opposite side to the hypotenuse; that is the ratio we need here.';
  assert.equal(loop(asked, explain), null, 'a clear explanation was rejected');
});


// ===========================================================================
// PART 3 - TRANSFER: the SAME frozen rule, independently prepared inputs from
// two other questions. Nothing below was used while developing the rule, and no
// question-specific code exists. If transfer fails, the "fix" was really an
// s4q17 special case.
// ===========================================================================
console.log('\n3. TRANSFER to s4q06 (sine law) - independently written inputs');

check('s4q06: apology + same ask is a loop', () => {
  const prev = 'To find angle A, you need the ratio of the side opposite angle A to the side opposite angle B. Which side is opposite angle A?';
  const next = 'Sorry about that. Let us try once more: which side is opposite angle A?';
  assert.ok(loop(prev, next), 's4q06 reframed repeat not detected');
});

check('s4q06: new substitution content is NOT a loop', () => {
  const prev = 'Which side is opposite angle A?';
  const next = 'Side a = 120 sits opposite angle A, and b = 128 sits opposite angle B = 126 degrees. Substituting into the sine law, what equation do you get?';
  assert.equal(loop(prev, next), null, 's4q06 genuine new help rejected');
});

check('s4q06: restating the identical ask verbatim is a loop', () => {
  const same = 'What value do you need to find to solve for angle A?';
  assert.equal(loop(same, same), 'verbatim_repeat');
});

console.log('\n4. TRANSFER to s3q02 (polynomial expansion) - independently written inputs');

check('s3q02: reworded identical expansion demand is a loop', () => {
  const prev = 'What is the first step in expanding (3x - 2) squared?';
  const next = 'Let me rephrase that. What is the first step in expanding (3x - 2) squared?';
  assert.ok(loop(prev, next), 's3q02 reframed repeat not detected');
});

check('s3q02: supplying the pattern then asking is NOT a loop', () => {
  const prev = 'What is the first step in expanding (3x - 2) squared?';
  const next = 'The pattern is (a - b) squared = a squared - 2ab + b squared, which always yields three terms. Using a = 3x and b = 2, what is a squared?';
  assert.equal(loop(prev, next), null, 's3q02 genuine new help rejected');
});

check('s3q02: French parity on the same contract', () => {
  const prev = 'Quelle est la première étape pour développer (3x - 2) au carré ?';
  const next = 'Je reformule. Quelle est la première étape pour développer (3x - 2) au carré ?';
  assert.ok(loop(prev, next), 'fr reframed repeat not detected');
});

// ===========================================================================
// PART 4 - unit behavior of the shared helpers.
// ===========================================================================
console.log('\n5. Shared helper behavior');

check('tutorRequestCore ignores framing but keeps the ask', () => {
  const core = tutorRequestCore('What is the value of BC?');
  assert.equal(tutorRequestCore('I apologize for the repetition. What is the value of BC?'), core);
  assert.notEqual(tutorRequestCore('What is the value of AB?'), core);
});

check('replyContentOverlap is 1 for identical and low for distinct text', () => {
  const a = 'The perpendicular height is measured at a right angle between parallel sides.';
  assert.equal(replyContentOverlap(a, a), 1);
  assert.ok(replyContentOverlap(a, 'Substituting gives sin(55) = BC divided by 86.') < 0.2);
});

check('empty or first-turn input is never a loop', () => {
  assert.equal(ineffectiveRepeatReason({ history: [] }, 'What is BC?'), null);
  assert.equal(loop('What is BC?', ''), null);
});

console.log(`\nSEMANTIC REPETITION: GREEN (${checks} checks; developed on s4q17, transferred to s4q06 + s3q02)`);
