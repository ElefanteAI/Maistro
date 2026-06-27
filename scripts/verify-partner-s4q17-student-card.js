#!/usr/bin/env node
/**
 * Partner API probe — S4Q17 student-card transcript (ChatGPT Pro live test).
 *
 * Usage:
 *   MAESTRO_TUTOR_PROFILE=production node scripts/verify-partner-s4q17-student-card.js
 */

import { readFileSync } from 'fs';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';
import {
  evaluateReplayDelivery,
  loadCartReplay,
  readCartridge,
  runStudentScript,
} from './replay/lib/replay-runner.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const BASE = process.env.MAESTRO_URL || process.env.MAESTRO_BASE_URL || 'http://localhost:3001';
const PROFILE = process.env.MAESTRO_TUTOR_PROFILE || 'production';
const LOCALE = process.env.MAESTRO_BANK_LOCALE || 'en';

const REPLAY = loadCartReplay('s4q17-student-card');

async function main() {
  const sessionId = `partner-student-card-${Date.now()}`;
  const cartridge = readCartridge(REPLAY.cartridge_id);

  const result = await runStudentScript({
    base: BASE,
    cartId: REPLAY.cartridge_id,
    sessionId,
    warmup: REPLAY.warmup || [],
    lines: REPLAY.lines,
    locale: LOCALE,
    profile: PROFILE,
    testInsights: true,
  });

  for (const turn of result.turns) {
    const rep = turn.reply.replace(/\s+/g, ' ').slice(0, 100);
    const stuck = (REPLAY.expect.stuck_turns || []).includes(turn.turn) ? ' stuck' : '';
    process.stdout.write(
      `T${turn.turn}${stuck} lit=${turn.lit} step=${turn.active_step_id} mode=${turn.mode} | ${rep}\n`,
    );
  }

  const issues = evaluateReplayDelivery(result, REPLAY, cartridge);

  if (issues.length) {
    console.error(`PARTNER S4Q17 STUDENT-CARD: FAIL — ${issues.join('; ')}`);
    console.error(`  final lit=${result.lit} active_step=${result.activeStep}`);
    process.exit(1);
  }

  console.log(
    `PARTNER S4Q17 STUDENT-CARD: PASS (API @ ${result.lit}/9, step=${result.activeStep})`,
  );
}

main().catch((err) => {
  console.error(err.message);
  process.exit(2);
});