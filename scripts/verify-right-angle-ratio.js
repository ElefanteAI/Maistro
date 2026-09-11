#!/usr/bin/env node
/**
 * Right-angle ratio contract gate (current-work §26).
 *
 * CONTRACT
 *   A trigonometric ratio must never be routed through a RIGHT angle. sin(90)=1
 *   would equate a leg with the hypotenuse, so any such ratio is false
 *   mathematics regardless of which cartridge is loaded.
 *
 * RECORDED FAILURE (development question s4q17, candidate Gemma 4):
 *   tmp/m4-frozen-gemma4-after.json, s4q17-partial-work turn 5 —
 *   "To find **ab**, what trigonometric ratio connects the side **ab**, the
 *    hypotenuse **AC**, and the angle **ABC**?"
 *   The cartridge diagram description states `angle ABC = 90°`; source AB = 49.33
 *   via cos(55) or sin(35). The tutor's PREVIOUS turn used angle ACB correctly,
 *   so this was a regression inside a single lesson.
 *
 *   Found only by READING the transcript: the turn advanced no concept, produced
 *   no 503, and my overlap heuristic scored it as "new help". Counters alone
 *   would have shipped it.
 *
 * Owning code path: lib/tutor-claim-guard.js
 *   - parseDiagramRightAngles            (declarative; reads the cartridge diagram)
 *   - tutorRoutesRatioThroughRightAngle  (shared claim check)
 *   wired into evaluateTutorClaims -> evaluateTutorReply.
 *
 * TRANSFER: developed on s4q17, then run unchanged over every cartridge in the
 * bank that documents a right angle, with independently written inputs.
 * No question IDs, no phrase whitelists.
 *
 * Deterministic: no server, no model, no network.
 */
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseDiagramRightAngles, tutorRoutesRatioThroughRightAngle } from '../lib/tutor-claim-guard.js';
import { evaluateTutorReply } from '../lib/tutor-math-guard.js';
import { buildInitialSession } from '../lib/session-fixture.js';

const root = dirname(dirname(fileURLToPath(import.meta.url)));
let checks = 0;
const check = (label, fn) => { fn(); checks++; console.log(`  ok  ${label}`); };

const s4q17 = JSON.parse(readFileSync(join(root, 'data/cartridges/sec4/s4q17_trapezoid_area.json'), 'utf8'));
const desc = s4q17.diagram.description.en;

// ---------------------------------------------------------------------------
console.log('\n1. DEVELOPMENT (s4q17) - the recorded live failure');

check('right-angle vertex is parsed from the diagram description', () => {
  assert.deepEqual(parseDiagramRightAngles(desc), ['B'], 'angle ABC = 90 means the vertex is B');
});

check('recorded turn 5 is REJECTED', () => {
  const recorded = 'To find **ab**, what trigonometric ratio connects the side **ab**, the hypotenuse **AC**, and the angle **ABC**?';
  const verdict = tutorRoutesRatioThroughRightAngle(recorded, desc);
  assert.ok(verdict, 'the recorded false-mathematics turn was admitted');
  assert.equal(verdict.code, 'ratio_through_right_angle');
  assert.equal(verdict.vertex, 'B');
});

check('recorded turn 4 (angle ACB) is ACCEPTED - valid alternative route', () => {
  const valid = 'In the right triangle ABC, the side **ab** is the side opposite the angle **ACB**. What trigonometric ratio connects the side **ab**, the hypotenuse **AC**, and the angle **ACB**?';
  assert.equal(tutorRoutesRatioThroughRightAngle(valid, desc), null,
    'sin(ACB) = AB/AC is source-valid and must not be blocked');
});

check('the guard surfaces it end-to-end through evaluateTutorReply', () => {
  const session = buildInitialSession(s4q17);
  session.conceptStates.understands_goal = 'LIT';
  session.litCount = 1;
  const verdict = evaluateTutorReply(
    'To find AB, what trigonometric ratio connects AB, the hypotenuse AC, and the angle ABC?',
    { cart: s4q17, activeStepId: 'finds_ab', session, studentMessage: 'i dont understand', requireActiveQuestion: true, locale: 'en' },
  );
  assert.equal(verdict.allow, false);
  assert.ok(verdict.failures.some(f => f.code === 'ratio_through_right_angle'));
});


// ---------------------------------------------------------------------------
console.log('\n2. Naming variants and legitimate mentions (boundary)');

check('reverse naming (CBA) is the same angle at B and is rejected', () => {
  assert.ok(tutorRoutesRatioThroughRightAngle('Which ratio uses angle CBA and the hypotenuse?', desc));
});

check('bare vertex naming (angle B) is rejected', () => {
  assert.ok(tutorRoutesRatioThroughRightAngle('Use the sine of angle B to find AB.', desc));
});

check('sin(ABC) written explicitly is rejected', () => {
  assert.ok(tutorRoutesRatioThroughRightAngle('Compute sin(ABC) = AB/AC.', desc));
});

check('DECLARING the right angle is allowed (correct teaching)', () => {
  assert.equal(tutorRoutesRatioThroughRightAngle(
    'Since angle ABC = 90 degrees, AC is the hypotenuse. Which ratio connects AB, AC and angle BAC?', desc), null);
  assert.equal(tutorRoutesRatioThroughRightAngle(
    'The right angle is at B, so AC is the hypotenuse. Now use cos(BAC).', desc), null);
});

check('replies with no trigonometry are never touched', () => {
  assert.equal(tutorRoutesRatioThroughRightAngle('What is the area of the trapezoid?', desc), null);
  assert.equal(tutorRoutesRatioThroughRightAngle('Angle ABC is 90 degrees.', desc), null);
});

check('cartridges without a documented right angle are unaffected', () => {
  assert.deepEqual(parseDiagramRightAngles('A plain triangle with no right angle.'), []);
  assert.equal(tutorRoutesRatioThroughRightAngle('Use sin(ABC).', 'No right angle here.'), null);
});

// ---------------------------------------------------------------------------
// A right angle is not forbidden territory. sin(90) = 1 is TRUE and useful: the
// sine law legitimately pairs a side with its opposite right angle. An earlier
// version of this guard blocked `AC/sin(ABC) = BC/sin(BAC)` — correct sine-rule
// mathematics — which would have suppressed a valid solution route. Blocking
// good mathematics is a worse failure than the one the guard exists to catch, so
// these cases are pinned permanently.
console.log('\n2b. sin(90) MUST stay available where it is mathematically valid');

const RIGHT_TRI_DESC = 'Right triangle ABC with angle ABC = 90 degrees, AC = 86 cm hypotenuse, angle BAC = 55 degrees.';

check('sine LAW through the right angle is allowed', () => {
  assert.equal(tutorRoutesRatioThroughRightAngle(
    'By the sine law, a/sin(A) = c/sin(ABC), and since angle ABC = 90 degrees, sin(ABC) = 1, so c = a/sin(A). What is c?',
    RIGHT_TRI_DESC), null, 'the sine law may pair a side with its opposite right angle');
});

check('sine RULE naming the right angle is allowed', () => {
  assert.equal(tutorRoutesRatioThroughRightAngle(
    'Using the sine rule in triangle ABC: AC/sin(ABC) = BC/sin(BAC). Which value do you substitute?',
    RIGHT_TRI_DESC), null, 'valid sine-rule proportion was blocked');
});

check('reciprocal sine-law form is allowed', () => {
  assert.equal(tutorRoutesRatioThroughRightAngle(
    'sin(ABC)/AC = sin(BAC)/BC. Substitute the known values.',
    RIGHT_TRI_DESC), null);
});

check('stating sin(90) = 1 is allowed', () => {
  assert.equal(tutorRoutesRatioThroughRightAngle(
    'Note that sin(90 degrees) = 1. Which ratio gives AB?', RIGHT_TRI_DESC), null);
});

check('the FALSE leg-to-hypotenuse relationship is still rejected', () => {
  // These are the actual defect: sin(90) = 1 would force leg = hypotenuse.
  for (const bad of [
    'What trigonometric ratio connects the side AB, the hypotenuse AC, and the angle ABC?',
    'Use sin(ABC) = AB/AC to find AB.',
    'Use the sine of angle B with the hypotenuse AC to find AB.',
  ]) {
    assert.ok(tutorRoutesRatioThroughRightAngle(bad, RIGHT_TRI_DESC),
      `false leg-to-hypotenuse relationship admitted: ${bad}`);
  }
});


// ---------------------------------------------------------------------------
console.log('\n3. TRANSFER - same rule, every cartridge documenting a right angle');

const cartFiles = [];
for (const section of ['sec3', 'sec4']) {
  const dir = join(root, 'data/cartridges', section);
  for (const file of readdirSync(dir)) {
    if (file.endsWith('.json')) cartFiles.push(join(dir, file));
  }
}

let withRightAngle = 0;
const transferFailures = [];
for (const file of cartFiles) {
  const cart = JSON.parse(readFileSync(file, 'utf8'));
  const d = cart?.diagram?.description?.en || '';
  const vertices = parseDiagramRightAngles(d);
  if (!vertices.length) continue;
  withRightAngle += 1;
  for (const vertex of vertices) {
    // Independently generated structural fixtures, not copied from any transcript.
    const negative = `Which trigonometric ratio connects that side, the hypotenuse, and the angle ${vertex}?`;
    if (!tutorRoutesRatioThroughRightAngle(negative, d)) {
      transferFailures.push(`${cart.question_id}: failed to reject ratio through right angle ${vertex}`);
    }
    const positive = `Since angle ${vertex} is 90 degrees, identify the hypotenuse first.`;
    if (tutorRoutesRatioThroughRightAngle(positive, d)) {
      transferFailures.push(`${cart.question_id}: wrongly rejected a legitimate right-angle statement`);
    }
  }
}

check(`rule holds on all cartridges that document a right angle`, () => {
  assert.equal(transferFailures.length, 0, transferFailures.join('; '));
  assert.ok(withRightAngle >= 3, `expected several such cartridges, found ${withRightAngle}`);
});

check('bank-wide: no cartridge without a right angle is affected', () => {
  let unaffected = 0;
  for (const file of cartFiles) {
    const cart = JSON.parse(readFileSync(file, 'utf8'));
    const d = cart?.diagram?.description?.en || '';
    if (parseDiagramRightAngles(d).length) continue;
    unaffected += 1;
    assert.equal(tutorRoutesRatioThroughRightAngle('Use sin(ABC) = AB/AC.', d), null,
      `${cart.question_id} has no documented right angle and must not be gated`);
  }
  console.log(`      (${unaffected} cartridges without a documented right angle left untouched)`);
});

console.log(`\nRIGHT-ANGLE RATIO: GREEN (${checks} checks; developed on s4q17, transferred across ${withRightAngle} cartridges of ${cartFiles.length})`);
