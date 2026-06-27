#!/usr/bin/env node
/**
 * Partner UI acceptance probe — INC-003 @ 3/9 (sets_angle_d_sine_law).
 * Mirrors partner student-deploy headers: production profile + test insights.
 *
 * Usage:
 *   MAESTRO_TUTOR_PROFILE=production node scripts/verify-partner-inc003.js
 */

import { readFileSync } from 'fs';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';
import { replyFingerprint } from './replay/lib/replay-runner.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const BASE = process.env.MAESTRO_URL || process.env.MAESTRO_BASE_URL || 'http://localhost:3001';
const LOCALE = process.env.MAESTRO_BANK_LOCALE || 'en';

const WARMUP = [
  'DE and BC are parallel sides of the trapezoid',
  'sin(55) = BC/86',
  'BC = 70.45',
  'cos(55) = AB/86 so AB = 86*cos(55) = 49.33',
];

const INC003 = JSON.parse(
  readFileSync(join(__dirname, 'replay/carts/s4q17-inc003.json'), 'utf8'),
);

function partnerHeaders() {
  return {
    'Content-Type': 'application/json',
    'Accept-Language': LOCALE,
    'X-Maestro-Response-Plane': 'student',
    'X-Maestro-Tutor-Profile': 'production',
    'X-Maestro-Test-Insights': '1',
  };
}

async function post(path, body) {
  const res = await fetch(`${BASE}${path}`, {
    method: 'POST',
    headers: partnerHeaders(),
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`${path} → ${res.status}: ${await res.text()}`);
  return res.json();
}

async function main() {
  const sessionId = `partner-inc003-${Date.now()}`;
  const issues = [];
  const fingerprints = new Map();
  let engagementBeforeTurn5 = 0;

  await post('/api/start', {
    cartridge_id: 's4q17',
    session_id: sessionId,
    resume: false,
  });

  for (const message of WARMUP) {
    await post('/api/chat', { cartridge_id: 's4q17', session_id: sessionId, message });
  }

  let lit = 0;
  let activeStep = null;

  for (let i = 0; i < INC003.lines.length; i++) {
    const message = INC003.lines[i];
    const chat = await post('/api/chat', {
      cartridge_id: 's4q17',
      session_id: sessionId,
      message,
    });

    const reply = String(chat.response || '').trim();
    const fp = replyFingerprint(reply);
    fingerprints.set(fp, (fingerprints.get(fp) || 0) + 1);

    if (i < 4 && (chat.mode === 'engagement' || reply.includes('Here are your options'))) {
      engagementBeforeTurn5 += 1;
    }
    if (chat.coherence?.progress_reply_aligned === false) {
      issues.push(`turn ${i + 1}: progress_reply_desync`);
    }

    lit = Number(chat.lit_count) || lit;
    activeStep = chat.active_step_id || activeStep;

    const rep = reply.replace(/\s+/g, ' ').slice(0, 100);
    process.stdout.write(
      `T${i + 1} lit=${lit} step=${chat.active_step_id} mode=${chat.mode} | ${rep}\n`,
    );
  }

  if (lit < 3) issues.push(`warmup_failed: lit ${lit} expected >= 3 before INC-003`);
  if (lit < INC003.expect.min_lit) {
    issues.push(`under_advancement: lit ${lit} < min ${INC003.expect.min_lit}`);
  }
  if (engagementBeforeTurn5 > 0) {
    issues.push(`engagement_menu_before_turn_5: ${engagementBeforeTurn5}`);
  }
  for (const [fp, count] of fingerprints) {
    if (count > (INC003.expect.max_repeat ?? 2) && fp.length > 40) {
      issues.push(`reply_repeated_${count}x: ${fp.slice(0, 60)}…`);
    }
  }

  if (issues.length) {
    console.error(`PARTNER INC-003: FAIL — ${issues.join('; ')}`);
    console.error(`  final lit=${lit} active_step=${activeStep}`);
    process.exit(1);
  }

  console.log(`PARTNER INC-003: PASS (API plane @ ${lit}/9, step=${activeStep})`);
  console.log('PARTNER INC-003: GREEN — browser confirmation still recommended');
}

main().catch((err) => {
  console.error(err.message);
  process.exit(2);
});