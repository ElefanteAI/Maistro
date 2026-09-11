#!/usr/bin/env node
/**
 * Fallback-ladder coverage for the authorized English pilot subset.
 *
 * Root cause covered: `finalContractFallback` (`lib/session-orchestrator.js`)
 * tries `recovery_scaffold`, then a smaller operation, then a tier-3 escalation,
 * and *throws* when none is legal — surfacing as an HTTP 503
 * (`tutor_turn_failed`). Steps with no authored `recovery_scaffold` remove the
 * ladder's first and most reliable rung, so a rejected draft on such a step can
 * exhaust delivery. Observed live on s4q06 x low-engagement at `understands_goal`,
 * which had no scaffold.
 *
 * Scope is the pilot manifest subset only (s3q02, s4q06, s4q17 / locale en).
 *
 * Checks per cartridge in scope:
 *   1. every step reachable as an active step has a bilingual recovery_scaffold
 *   2. no scaffold asks more than one question, and the steps repaired for the
 *      503 ask exactly one so the ladder can actually use them
 *   3. no scaffold discloses its own step's numeric_validation.expected
 *
 * s3q02 is deliberately exempt from check 1: it authors no scaffolds at all and
 * its steps are symbolic-expansion steps whose fallback is covered elsewhere.
 * Narrowing that exemption requires new live evidence, not a blanket edit.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const REQUIRE_FULL_COVERAGE = ['s4q06', 's4q17'];
// Steps repaired for the live 503. `finalContractFallback` only accepts a
// scaffold with exactly one question mark, so these must stay usable. Other
// authored scaffolds predate that rule and may be statements; that is legal,
// but it means the ladder skips them, which is what caused the 503.
const LADDER_USABLE = new Set([
  's4q06/understands_goal',
  's4q17/understands_goal',
  's4q17/finds_bc_and_ab',
  's4q17/computes_area',
]);
const FILES = {
  s3q02: 'data/cartridges/sec3/s3q02_polynomial_expansion.json',
  s4q06: 'data/cartridges/sec4/s4q06_sine_law.json',
  s4q17: 'data/cartridges/sec4/s4q17_trapezoid_area.json',
};

let checked = 0;
let usable = 0;
for (const [id, relative] of Object.entries(FILES)) {
  const cart = JSON.parse(readFileSync(join(root, relative), 'utf8'));
  for (const [stepId, node] of Object.entries(cart.concepts || {})) {
    const scaffold = node.recovery_scaffold;
    if (REQUIRE_FULL_COVERAGE.includes(id)) {
      assert.ok(scaffold, `${id}/${stepId}: missing recovery_scaffold — the fallback ladder loses its first rung and delivery can 503`);
    }
    if (!scaffold) continue;
    checked++;
    const key = `${id}/${stepId}`;

    for (const locale of ['en', 'fr']) {
      const text = String(scaffold[locale] || '').trim();
      assert.ok(text, `${key}: recovery_scaffold missing ${locale}`);
      const questions = (text.match(/[?？]/g) || []).length;
      // More than one question is never acceptable: the ladder rejects it and
      // stacked questions are poor scaffolding regardless.
      assert.ok(questions <= 1, `${key} (${locale}): scaffold must not stack questions, found ${questions}`);
      if (LADDER_USABLE.has(key)) {
        assert.equal(questions, 1, `${key} (${locale}): scaffold must ask exactly one question to be usable by the fallback ladder`);
      }
    }
    if (LADDER_USABLE.has(key)) usable++;

    // A scaffold must never hand over the value the step itself asks for.
    const expected = Number(node?.numeric_validation?.expected);
    if (Number.isFinite(expected)) {
      const digits = String(expected).replace('.', '[.,]');
      const leak = new RegExp(`(?<![0-9])(?<![0-9][.,])${digits}(?![0-9])(?![.,][0-9])`);
      for (const locale of ['en', 'fr']) {
        assert.ok(!leak.test(String(scaffold[locale] || '')),
          `${key} (${locale}): recovery_scaffold discloses its own answer ${expected}`);
      }
    }
  }
}

assert.equal(usable, LADDER_USABLE.size, `expected ${LADDER_USABLE.size} ladder-usable scaffolds, found ${usable}`);
console.log(`SUBSET FALLBACK COVERAGE: GREEN (${checked} scaffolds checked, ${usable} ladder-usable, ${Object.keys(FILES).length} cartridges)`);

