/**
 * FC-05 opening-gate cascade regression.
 *
 * Owner: lib/concept-evaluator.js (applyConcreteEvidenceToOpeningGoal)
 * Class: FC-05 (valid student math fails to advance) -> FC-01 (reply/graph disagree)
 * Source evidence: three-question English pilot, S3Q02 lessons — the learner supplied
 * both correct square expansions and option B while `understands_strategy` stayed
 * BLOCKED and `expands_first_square` stayed active for 10 turns.
 *
 * Invariant: when a learner earns concrete evidence for a concept downstream of the
 * cartridge's opening gate, the opening gate must not remain BLOCKED — regardless of
 * what that gate is NAMED.
 *
 * Negative invariant: an opening gate that declares its own mathematical evidence
 * must never be credited by cascade, and a gate with no downstream evidence must
 * never light. Structural setup must not become free mastery.
 *
 * Deterministic. No provider calls, no network, no model inference.
 */
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { buildInitialSession } from '../lib/session-fixture.js';
import { applyConceptDeltas } from '../lib/concept-evaluator.js';
import { openingConceptId } from '../lib/evidence-hygiene.js';

function loadCartridge(relPath) {
  return JSON.parse(readFileSync(new URL(`../${relPath}`, import.meta.url)));
}

function discoverAll() {
  const out = [];
  for (const dir of ['data/cartridges/sec3', 'data/cartridges/sec4']) {
    for (const file of readdirSync(new URL(`../${dir}`, import.meta.url))) {
      if (!file.endsWith('.json')) continue;
      out.push(loadCartridge(`${dir}/${file}`));
    }
  }
  return out;
}

function gateIsOrientation(conceptId, node) {
  return /^understands_/.test(String(conceptId))
    && !node?.evidence_validations && !node?.mathematical_capability;
}

/** Seed pending evidence for a downstream concept, then run the evaluator's cascade. */
function cascadeWithDownstreamEvidence(cart, downstreamId) {
  const session = buildInitialSession(cart);
  const openingId = openingConceptId(cart);
  session.conceptStates[openingId] = 'BLOCKED';
  session.pendingConceptEvidence = { [downstreamId]: true };
  const { graphDelta } = applyConceptDeltas(session, cart, [], 'en');
  return { session, openingId, graphDelta };
}

function firstDownstream(cart, openingId) {
  return cart.concept_order.find(id => (cart.concepts[id].depends_on || []).includes(openingId));
}

let checks = 0;

// POSITIVE 1 — the exact pilot failure. s3q02's gate is `understands_strategy`,
// NOT `understands_goal`. Before the fix this stayed BLOCKED forever.
{
  const cart = loadCartridge('data/cartridges/sec3/s3q02_polynomial_expansion.json');
  assert.equal(openingConceptId(cart), 'understands_strategy', 's3q02 gate should be understands_strategy');
  const { session } = cascadeWithDownstreamEvidence(cart, 'expands_first_square');
  assert.equal(
    session.conceptStates.understands_strategy,
    'LIT',
    'REGRESSION: s3q02 correct expansion evidence must credit the opening gate',
  );
  console.log('OK positive s3q02: downstream expansion credits understands_strategy');
  checks++;
}

// POSITIVE 2 — the originally-supported name must keep working (no regression).
{
  const cart = discoverAll().find(c => openingConceptId(c) === 'understands_goal');
  const openingId = openingConceptId(cart);
  const { session } = cascadeWithDownstreamEvidence(cart, firstDownstream(cart, openingId));
  assert.equal(session.conceptStates[openingId], 'LIT', `${cart.question_id} understands_goal must still cascade`);
  console.log(`OK positive ${cart.question_id}: understands_goal cascade preserved`);
  checks++;
}

// POSITIVE 3 — breadth. Every cartridge whose gate is an orientation
// comprehension gate must cascade, so this is fixed bank-wide.
{
  let covered = 0;
  for (const cart of discoverAll()) {
    const openingId = openingConceptId(cart);
    if (!openingId || !gateIsOrientation(openingId, cart.concepts[openingId])) continue;
    const downstream = firstDownstream(cart, openingId);
    if (!downstream) continue;
    const { session } = cascadeWithDownstreamEvidence(cart, downstream);
    assert.equal(
      session.conceptStates[openingId],
      'LIT',
      `${cart.question_id}: opening gate ${openingId} must cascade from ${downstream}`,
    );
    covered++;
  }
  assert.ok(covered >= 40, `expected broad coverage, got ${covered}`);
  console.log(`OK positive breadth: ${covered} cartridges cascade their opening gate`);
  checks++;
}

// NEGATIVE 0 — s4q18's gate `sets_up_jnp_sine_ratio` is a REAL mathematical
// setup step, not comprehension. It must never be credited by cascade.
{
  const cart = loadCartridge('data/cartridges/sec4/s4q18_triangle_areas.json');
  const openingId = openingConceptId(cart);
  assert.equal(openingId, 'sets_up_jnp_sine_ratio', 's4q18 gate should be the sine-ratio setup');
  const downstream = firstDownstream(cart, openingId);
  const { session } = cascadeWithDownstreamEvidence(cart, downstream);
  assert.equal(
    session.conceptStates[openingId],
    'BLOCKED',
    'REGRESSION: a mathematical setup gate must be earned, not inherited',
  );
  console.log('OK negative s4q18: mathematical setup gate is not cascaded');
  checks++;
}

// NEGATIVE 1 — no downstream evidence means NO credit. Merely starting a lesson
// must never light the opening gate.
{
  const cart = loadCartridge('data/cartridges/sec3/s3q02_polynomial_expansion.json');
  const session = buildInitialSession(cart);
  session.conceptStates.understands_strategy = 'BLOCKED';
  session.pendingConceptEvidence = {};
  applyConceptDeltas(session, cart, [], 'en');
  assert.equal(
    session.conceptStates.understands_strategy,
    'BLOCKED',
    'REGRESSION: opening gate must not light without downstream evidence',
  );
  console.log('OK negative: no downstream evidence leaves the gate BLOCKED');
  checks++;
}

// NEGATIVE 2 — a gate that owns mathematical evidence must be EARNED, never
// inherited. This is the guard against turning setup into free mastery.
{
  const cart = loadCartridge('data/cartridges/sec3/s3q02_polynomial_expansion.json');
  const openingId = openingConceptId(cart);
  cart.concepts[openingId] = {
    ...cart.concepts[openingId],
    evidence_validations: [{ kind: 'numeric_identity' }],
  };
  const session = buildInitialSession(cart);
  session.conceptStates[openingId] = 'BLOCKED';
  session.pendingConceptEvidence = { expands_first_square: true };
  applyConceptDeltas(session, cart, [], 'en');
  assert.equal(
    session.conceptStates[openingId],
    'BLOCKED',
    'REGRESSION: a gate owning math evidence must not be credited by cascade',
  );
  console.log('OK negative: gate owning its own math evidence is not cascaded');
  checks++;
}

// NEGATIVE 3 — cascade lights ONLY the opening gate. It must never advance the
// real mathematical step the learner has not finished.
{
  const cart = loadCartridge('data/cartridges/sec3/s3q02_polynomial_expansion.json');
  const { session } = cascadeWithDownstreamEvidence(cart, 'expands_first_square');
  for (const id of ['expands_second_square', 'multiplies_trinomials', 'collects_like_terms', 'identifies_answer']) {
    assert.notEqual(
      session.conceptStates[id],
      'LIT',
      `REGRESSION: cascade must not light unearned downstream concept ${id}`,
    );
  }
  console.log('OK negative: cascade does not light unearned downstream concepts');
  checks++;
}

console.log(`OPENING GATE CASCADE: GREEN (${checks} checks)`);

