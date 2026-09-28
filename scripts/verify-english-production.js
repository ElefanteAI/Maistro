#!/usr/bin/env node
/** English release gate: exact pinned candidate qualification plus current L0-L2 certification. */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const CERTIFICATION_PATH = 'docs/generated/cartridge-certification.json';
const readJson = path => {
  assert.ok(existsSync(join(root, path)), `${path} is missing`);
  return JSON.parse(readFileSync(join(root, path), 'utf8'));
};

// This is the canonical candidate gate. It verifies the pinned Gemma4 identity,
// the exact 150-row English projection, current runtime/artifact hashes, and
// all 96 independently assessed lessons. Synthetic fixtures may pass this
// contract; only registered real evidence can qualify the checked-in candidate.
try {
  const output = execFileSync(process.execPath, [join(root, 'scripts/verify-demo-candidate.js'), '--require-qualified'], {
    cwd: root,
    encoding: 'utf8',
  });
  process.stdout.write(output);
} catch (error) {
  if (error.stdout) process.stdout.write(error.stdout);
  if (error.stderr) process.stderr.write(error.stderr);
  process.exit(error.status || 1);
}

const certification = readJson(CERTIFICATION_PATH);
const rows = certification.cartridges;
const total = certification.summary?.cartridges;
assert.ok(Number.isInteger(total) && total > 0, 'English production gate requires a non-empty cartridge bank');
assert.ok(Array.isArray(rows), 'English production gate requires per-cartridge L0-L2 evidence');
assert.equal(rows.length, total, 'certification registry cartridge count is stale');
assert.ok(rows.every(row => row.l0?.status?.startsWith('PASS')),
  'English production gate requires L0 source clearance for every cartridge');
assert.ok(rows.every(row => row.l1?.status === 'PASS'),
  'English production gate requires L1 executable evidence for every cartridge');
assert.ok(rows.every(row => row.l2?.status === 'PASS'),
  'English production gate requires L2 deterministic replay for every cartridge');
assert.equal(certification.summary?.l3_failed, 0, 'English production gate has a current L3 behavioral failure');
assert.equal(certification.summary?.l4_failed, 0, 'English production gate has a current L4 behavioral failure');

console.log(`ENGLISH PRODUCTION: GREEN (${total}/${total} L0-L2; qualified pinned English candidate)`);
