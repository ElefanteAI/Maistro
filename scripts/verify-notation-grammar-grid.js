#!/usr/bin/env node
/**
 * L0 notation gate — S4Q17 sine-law grammar grid (offline, no server).
 *
 * Same math, different grammar must not flip credit on sets_angle_d_sine_law /
 * computes_sin_d. Catches FC-05 depth gaps before live partner probes.
 *
 * Usage:
 *   node scripts/verify-notation-grammar-grid.js
 */

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { conceptHasEvidence } from '../lib/concept-evidence.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const cart = JSON.parse(
  readFileSync(
    join(__dirname, '../data/cartridges/sec4/s4q17_trapezoid_area.json'),
    'utf8',
  ),
);

const LOCALE = 'en';

/** @type {{ label: string, concept: string, message: string, expect: boolean }[]} */
const GRID = [
  // sets_angle_d_sine_law — must pass (ratio + solved-form grammar families)
  {
    label: 'ratio form sin(D)/49.33 = sin(135)/73',
    concept: 'sets_angle_d_sine_law',
    message: 'sin(D)/49.33 = sin(135)/73',
    expect: true,
  },
  {
    label: 'spaced solved form sin(D) = 49.33*sin(135)/73',
    concept: 'sets_angle_d_sine_law',
    message: 'sin(D) = 49.33*sin(135)/73',
    expect: true,
  },
  {
    label: 'juxtaposed solved form sin(D) = 49.33sin(135)/73',
    concept: 'sets_angle_d_sine_law',
    message: 'sin(D) = 49.33sin(135)/73',
    expect: true,
  },
  {
    label: 'parenthetical solved form',
    concept: 'sets_angle_d_sine_law',
    message: 'sin(D) = (49.33 × sin(135°)) / 73',
    expect: true,
  },
  {
    label: 'canonical reciprocal AB/sinD = 73/sin135',
    concept: 'sets_angle_d_sine_law',
    message: 'AB/sinD = 73/sin135',
    expect: true,
  },
  {
    label: 'natural-language inverted proportion',
    concept: 'sets_angle_d_sine_law',
    message: 'sinD over 49.32 equals sin135 over 73',
    expect: true,
  },
  {
    label: 'INC-003 compact solved form SIN(D)=49.33X(SIN135/73',
    concept: 'sets_angle_d_sine_law',
    message: 'SIN(D)=49.33X(SIN135/73',
    expect: true,
  },

  // sets_angle_d_sine_law — must fail
  {
    label: 'unrelated BC right-triangle ratio',
    concept: 'sets_angle_d_sine_law',
    message: 'BC/sin(55) = 86/sin(90)',
    expect: false,
  },
  {
    label: 'lone cos ratio on sine-law step',
    concept: 'sets_angle_d_sine_law',
    message: 'AD = 73 × cos(135°)',
    expect: false,
  },
  {
    label: 'wrong sin(135) substituted into solved form',
    concept: 'sets_angle_d_sine_law',
    message: 'sin(D) = 49.33 * 0.819 / 73 = 0.553',
    expect: false,
  },

  // computes_sin_d — must pass
  {
    label: 'full substitution line with intermediate sin(135)',
    concept: 'computes_sin_d',
    message: 'sin(D) = (49.33 × 0.7071) / 73 ≈ 0.478',
    expect: true,
  },
  {
    label: 'natural numeric sin(D) approximation',
    concept: 'computes_sin_d',
    message: 'So sin(D) is around 0.4785, right?',
    expect: true,
  },

  // computes_sin_d — must fail
  {
    label: 'student-card line 1 solved form (setup only, no numeric sin(D))',
    concept: 'computes_sin_d',
    message: 'sin(D) = 49.33sin(135)/73',
    expect: false,
  },
  {
    label: 'proportion-only AB/sinD = 73/sin135',
    concept: 'computes_sin_d',
    message: 'AB/sinD = 73/sin135',
    expect: false,
  },
  {
    label: 'wrong sin(135) arithmetic 0.553',
    concept: 'computes_sin_d',
    message: 'sin(D) = 49.33 * 0.819 / 73 = 0.553',
    expect: false,
  },
  {
    label: 'reject_bands wrong sin(D) 0.73',
    concept: 'computes_sin_d',
    message: 'sin(D) is like 0.73',
    expect: false,
  },
];

function evaluateRow(row) {
  const concept = cart.concepts[row.concept];
  assert.ok(concept, `unknown concept ${row.concept}`);
  const actual = conceptHasEvidence(concept, row.message, LOCALE);
  return actual === row.expect;
}

function main() {
  const failures = [];

  for (const row of GRID) {
    const ok = evaluateRow(row);
    process.stdout.write(ok ? '+' : 'x');
    if (!ok) {
      const concept = cart.concepts[row.concept];
      const actual = conceptHasEvidence(concept, row.message, LOCALE);
      failures.push({
        label: row.label,
        concept: row.concept,
        message: row.message.slice(0, 72),
        expect: row.expect,
        actual,
      });
    }
  }
  process.stdout.write('\n');

  if (failures.length) {
    console.error(`NOTATION GRAMMAR GRID: FAIL — ${failures.length}/${GRID.length} rows`);
    for (const f of failures) {
      console.error(
        `  ${f.concept} | expect ${f.expect} got ${f.actual} | ${f.label}`,
      );
      console.error(`    "${f.message}"`);
    }
    process.exit(1);
  }

  console.log(`NOTATION GRAMMAR GRID: ${GRID.length}/${GRID.length} ok`);
  console.log('NOTATION GRAMMAR GRID: GREEN');
}

main();