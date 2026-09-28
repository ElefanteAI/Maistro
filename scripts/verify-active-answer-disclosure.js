/**
 * FC-06 active-answer disclosure in deterministic fallback replies.
 *
 * Owner: lib/pedagogy-selector.js (redactActiveAnswerFromFormula)
 * Class: FC-06 (unsupported/premature claim) leading to documented containment.
 * Source evidence: section 20 live round. `buildMicroGapReply` interpolated raw
 * `formula_explanation`, which for S3Q01 `computes_mean_sum` ends
 * `Total: 64+76+94 = 234`. That tripped `blocked_active_step_answer_reveal` at
 * guard_stage=draft, leaving finalContractFallback with no legal reply, so the
 * turn rolled back to a contained HTTP 503 (reproduced 5/5 runs).
 *
 * Invariant: a deterministic fallback reply for an unearned numeric step must
 * never contain that step's own expected value.
 *
 * Negative invariant: redaction must not destroy the teaching content — genuine
 * intermediate values stay visible, and the reply keeps a question.
 *
 * Deterministic. No server, no provider, no network.
 */
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { buildMicroGapReply, buildSlimInterceptorReply, redactActiveAnswerFromFormula } from '../lib/pedagogy-selector.js';

const load = rel => JSON.parse(readFileSync(new URL(`../${rel}`, import.meta.url)));
const s3q01 = load('data/cartridges/sec3/s3q01_statistics_distribution.json');
const s3q15 = load('data/cartridges/sec3/s3q15_water_tank.json');

/** Standalone occurrence of `value`, ignoring trailing punctuation. */
function mentions(text, value) {
  const digits = String(value).replace('.', '[.,]');
  return new RegExp(`(?<![0-9])(?<![0-9][.,])${digits}(?![0-9])(?![.,][0-9])`).test(String(text || ''));
}

let checks = 0;

// NEGATIVE 1 — the exact section 20 failure: 234 must never reach the learner
// while computes_mean_sum is unearned, in either locale or scaffold kind.
for (const locale of ['en', 'fr']) {
  for (const kind of ['partial', 'math_attempt']) {
    const reply = buildMicroGapReply(s3q01, 'computes_mean_sum', locale, { kind }) || '';
    assert.equal(
      mentions(reply, 234),
      false,
      `REGRESSION: ${locale}/${kind} fallback revealed the unearned sum 234`,
    );
  }
}
console.log('OK negative s3q01: 234 never appears in the mean-sum fallback');
checks++;

// Structured arithmetic evidence and grouped thousands need the same boundary.
{
  const concept = s3q15.concepts.finds_water_at_6h;
  const hint = redactActiveAnswerFromFormula(concept.formula_explanation.en, concept, 'en');
  assert.match(hint, /15 000.*60/, 'the setup should remain teachable');
  assert.doesNotMatch(hint, /14[ ,]?940|\[value to compute\]/,
    'a grouped expected result or placeholder reached the learner');
  console.log('OK structured arithmetic: grouped result withheld, setup retained');
  checks++;
}

// NEGATIVE 2 — bank-wide. No numeric step may leak its own expected value.
{
  const leaks = [];
  let audited = 0;
  for (const dir of ['data/cartridges/sec3', 'data/cartridges/sec4']) {
    for (const file of readdirSync(new URL(`../${dir}`, import.meta.url))) {
      if (!file.endsWith('.json')) continue;
      const cart = load(`${dir}/${file}`);
      for (const [id, node] of Object.entries(cart.concepts || {})) {
        const expected = Number(node?.numeric_validation?.expected);
        if (!Number.isFinite(expected)) continue;
        audited++;
        for (const locale of ['en', 'fr']) {
          for (const kind of ['partial', 'math_attempt']) {
            const reply = buildMicroGapReply(cart, id, locale, { kind }) || '';
            if (mentions(reply, expected)) leaks.push(`${cart.question_id}:${id}/${locale}/${kind}`);
          }
        }
      }
    }
  }
  assert.ok(audited >= 50, `expected broad numeric coverage, got ${audited}`);
  assert.deepEqual(leaks, [], `REGRESSION: fallbacks revealed their own answers: ${leaks.join(', ')}`);
  console.log(`OK negative breadth: ${audited} numeric steps leak no expected value`);
  checks++;
}

// NEGATIVE 3 — the interceptor path shares the same boundary.
{
  const reply = buildSlimInterceptorReply(
    s3q01, s3q01.concepts.computes_mean_sum, 'computes_mean_sum',
    'Check your addition again.', 'en', { kind: 'numeric_mismatch' },
  ) || '';
  assert.equal(mentions(reply, 234), false, 'REGRESSION: interceptor reply revealed 234');
  console.log('OK negative: interceptor correction does not reveal 234');
  checks++;
}

// POSITIVE 1 — redaction must preserve teaching. The chunk method and its
// genuine intermediate totals survive, and the reply still asks something.
{
  const reply = buildMicroGapReply(s3q01, 'computes_mean_sum', 'en', { kind: 'partial' }) || '';
  assert.match(reply, /chunks/i, 'method explanation was destroyed');
  for (const intermediate of [64, 76, 94]) {
    assert.equal(mentions(reply, intermediate), true, `intermediate ${intermediate} must remain visible`);
  }
  assert.match(reply, /\?/, 'fallback must still ask the learner something');
  assert.doesNotMatch(reply, /undefined|NaN/, 'fallback contains broken interpolation');
  console.log('OK positive: chunk method and intermediates 64/76/94 survive redaction');
  checks++;
}

// POSITIVE 2 — a step with no numeric_validation is untouched.
{
  const opening = buildMicroGapReply(s3q01, s3q01.concept_order[0], 'en', { kind: 'partial' }) || '';
  assert.ok(opening.length > 0, 'non-numeric step lost its fallback reply');
  assert.doesNotMatch(opening, /\[value to compute\]/, 'non-numeric step was wrongly redacted');
  console.log('OK positive: non-numeric opening step is not redacted');
  checks++;
}

console.log(`ACTIVE ANSWER DISCLOSURE: GREEN (${checks} checks)`);
