#!/usr/bin/env node
/**
 * L3 delivery gate — showcase matrix (13 cartridges) + exemplar INC replays
 * (INC-001/002/003 + s4q17-student-card).
 * Certifies delivery plane: idle loops, coherence hard-fails, tutor guards.
 *
 * Usage:
 *   MAESTRO_TUTOR_PROFILE=production node scripts/verify-live-coherence-breadth.js
 *   MAESTRO_URL=http://localhost:3001 node scripts/verify-live-coherence-breadth.js
 */

import { evaluateCoherence } from '../lib/coherence-evaluator.js';
import {
  SHOWCASE_MATRIX,
  loadReplayClass,
  loadCartReplay,
  readCartridge,
  runStudentScript,
  evaluateReplayDelivery,
} from './replay/lib/replay-runner.js';

const BASE = process.env.MAESTRO_URL || process.env.MAESTRO_BASE_URL || 'http://localhost:3001';
const PROFILE = process.env.MAESTRO_TUTOR_PROFILE || 'production';
const LOCALE = process.env.MAESTRO_BANK_LOCALE || 'en';

const IDLE_CLASS = loadReplayClass('fc03-idle-stuck');
const EXEMPLAR_REPLAYS = [
  loadCartReplay('s3q05-inc001'),
  loadCartReplay('s4q17-inc002'),
  loadCartReplay('s4q17-inc003'),
  loadCartReplay('s4q17-student-card'),
];

async function runMatrixIdleClass() {
  const failures = [];
  for (const cartId of SHOWCASE_MATRIX) {
    const sessionId = `coherence-idle-${cartId}-${Date.now()}`;
    try {
      const cartridge = readCartridge(cartId);
      const result = await runStudentScript({
        base: BASE,
        cartId,
        sessionId,
        lines: IDLE_CLASS.lines,
        locale: LOCALE,
        profile: PROFILE,
      });
      const reasons = evaluateReplayDelivery(result, IDLE_CLASS, cartridge);
      if (reasons.length) failures.push({ cartId, class: IDLE_CLASS.id, reasons });
      process.stdout.write(reasons.length ? 'x' : '+');
    } catch (err) {
      failures.push({ cartId, class: IDLE_CLASS.id, reasons: [err.message] });
      process.stdout.write('!');
    }
  }
  process.stdout.write('\n');
  return failures;
}

async function runExemplarReplay(spec) {
  const cartId = spec.cartridge_id;
  const sessionId = `coherence-${spec.id}-${Date.now()}`;
  const cartridge = readCartridge(cartId);
  const result = await runStudentScript({
    base: BASE,
    cartId,
    sessionId,
    warmup: spec.warmup || [],
    lines: spec.lines,
    locale: LOCALE,
    profile: PROFILE,
    testInsights: true,
  });
  const reasons = evaluateReplayDelivery(result, spec, cartridge);

  if (spec.require_coherence_pass) {
    const coherence = evaluateCoherence({
      log: result.log,
      cartridge,
      summary: { completed: false, final_lit: result.lit },
    });
    if (!coherence.pass) {
      for (const fail of coherence.hard_fails || []) {
        reasons.push(`require_coherence_${fail.code}`);
      }
    }
  }

  return { spec, reasons, lit: result.lit };
}

async function main() {
  console.log(`Live coherence breadth → ${BASE} (profile: ${PROFILE})`);
  console.log(`Matrix: ${SHOWCASE_MATRIX.length} cartridges · class ${IDLE_CLASS.id}`);
  console.log('─'.repeat(60));

  const matrixFailures = await runMatrixIdleClass();
  const exemplarFailures = [];

  for (const spec of EXEMPLAR_REPLAYS) {
    try {
      const { reasons, lit } = await runExemplarReplay(spec);
      if (reasons.length) {
        exemplarFailures.push({ id: spec.id, cartId: spec.cartridge_id, reasons, lit });
        process.stdout.write('x');
      } else {
        process.stdout.write('+');
      }
    } catch (err) {
      exemplarFailures.push({ id: spec.id, reasons: [err.message] });
      process.stdout.write('!');
    }
  }
  process.stdout.write('\n');

  const totalChecks = SHOWCASE_MATRIX.length + EXEMPLAR_REPLAYS.length;
  const failCount = matrixFailures.length + exemplarFailures.length;
  const passCount = totalChecks - failCount;

  if (matrixFailures.length) {
    console.error(`Matrix idle-class: ${SHOWCASE_MATRIX.length - matrixFailures.length}/${SHOWCASE_MATRIX.length} ok`);
    for (const f of matrixFailures) {
      console.error(`  ${f.cartId}: ${f.reasons.join('; ')}`);
    }
  }

  if (exemplarFailures.length) {
    console.error(`Exemplar replays: ${EXEMPLAR_REPLAYS.length - exemplarFailures.length}/${EXEMPLAR_REPLAYS.length} ok`);
    for (const f of exemplarFailures) {
      console.error(`  ${f.id}: ${f.reasons.join('; ')}${f.lit != null ? ` (lit=${f.lit})` : ''}`);
    }
  }

  if (failCount) {
    console.error(`LIVE COHERENCE: ${passCount}/${totalChecks} ok`);
    process.exit(1);
  }

  console.log(`LIVE COHERENCE: ${totalChecks}/${totalChecks} ok`);
  console.log('LIVE COHERENCE: GREEN');
}

main().catch((err) => {
  console.error(err.message);
  process.exit(2);
});