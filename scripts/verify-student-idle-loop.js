#!/usr/bin/env node
/**
 * Multi-turn idle loop detector — production student plane.
 * Catches canned checkpoint repetition that single-turn idle breadth misses.
 *
 * Usage: node scripts/verify-student-idle-loop.js
 *        IDLE_LOOP_ALL=1 node scripts/verify-student-idle-loop.js
 */

import { evaluateTutorReply } from '../lib/tutor-math-guard.js';
import fs from 'fs';
import path from 'path';

function loadCartridgeCache() {
  const cache = {};
  ['sec3', 'sec4'].forEach(level => {
    const dir = path.join('data', 'cartridges', level);
    if (fs.existsSync(dir)) {
      fs.readdirSync(dir).forEach(f => {
        if (f.endsWith('.json')) {
          const id = f.replace('.json', '');
          try {
            cache[id] = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'));
          } catch (e) {}
        }
      });
    }
  });
  return cache;
}

const BASE = process.env.MAESTRO_URL || process.env.MAESTRO_BASE_URL || 'http://localhost:3001';
const LOCALE = process.env.MAESTRO_BANK_LOCALE || 'en';
const ALL = process.env.IDLE_LOOP_ALL === '1';
const SHOWCASE = ['s3q05', 's4q09', 's4q17', 's4q18', 's4q26'];

const STUCK_LINES = [
  "I'm stuck",
  'idk',
  'not sure where to start',
  "I don't understand",
  'help',
  "I'm stuck",
  'Hint',
  'NO',
  "I'm stuck",
  'Step by step',
];

function headers() {
  return {
    'Content-Type': 'application/json',
    'Accept-Language': LOCALE,
    'X-Maestro-Response-Plane': 'student',
    'X-Maestro-Tutor-Profile': process.env.MAESTRO_TUTOR_PROFILE || 'production',
  };
}

function replyFingerprint(text) {
  return String(text || '').toLowerCase().replace(/\s+/g, ' ').trim().slice(0, 200);
}

async function fetchJson(path, body) {
  const res = await fetch(`${BASE}${path}`, {
    method: 'POST',
    headers: headers(),
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(`${path} → ${res.status}`);
    err.data = data;
    throw err;
  }
  return data;
}

async function listAllIds() {
  const ids = [];
  for (const level of ['sec3', 'sec4']) {
    const list = await fetch(`${BASE}/api/cartridges?level=${level}`, { headers: headers() })
      .then((r) => r.json());
    for (const item of list) ids.push(item.id);
  }
  return ids;
}

async function checkIdleLoop(cartridgeId, cartCache) {
  const sessionId = `idle-loop-${cartridgeId}-${Date.now()}`;
  const reasons = [];
  const fingerprints = new Map();
  let engagementBeforeTurn5 = 0;

  await fetchJson('/api/start', {
    cartridge_id: cartridgeId,
    session_id: sessionId,
    resume: false,
  });

  let lit = 0;
  let lastActiveStep = null;

  for (let i = 0; i < STUCK_LINES.length; i++) {
    const message = STUCK_LINES[i];
    const chat = await fetchJson('/api/chat', {
      cartridge_id: cartridgeId,
      session_id: sessionId,
      message,
    });

    const reply = String(chat.response || '').trim();
    const fp = replyFingerprint(reply);
    fingerprints.set(fp, (fingerprints.get(fp) || 0) + 1);

    if (i < 4 && (chat.mode === 'engagement' || String(reply).includes('Here are your options'))) {
      engagementBeforeTurn5 += 1;
    }

    if (chat.coherence?.progress_reply_aligned === false) {
      reasons.push(`turn ${i + 1}: progress_reply_desync`);
    }

    lit = Number(chat.lit_count) || lit;
    lastActiveStep = chat.active_step_id || chat.coached_step_id || lastActiveStep;

    if (cartCache?.[cartridgeId] && lastActiveStep) {
      const guard = evaluateTutorReply(reply, {
        cart: cartCache[cartridgeId],
        activeStepId: lastActiveStep,
        locale: LOCALE,
      });
      if (!guard.allow) {
        reasons.push(`turn ${i + 1}: tutor_guard_${guard.reasons?.[0]?.code || 'block'}`);
      }
    }
  }

  if (lit > 0) {
    reasons.push(`phantom_advancement: lit ${lit} from idle-only script`);
  }

  for (const [fp, count] of fingerprints) {
    if (count > 2 && fp.length > 40) {
      reasons.push(`reply_repeated_${count}x: ${fp.slice(0, 60)}…`);
    }
  }

  if (engagementBeforeTurn5 > 0) {
    reasons.push(`engagement_menu_before_turn_5: ${engagementBeforeTurn5}`);
  }

  return reasons;
}

async function main() {
  const ids = ALL ? await listAllIds() : SHOWCASE;
  const failures = [];

  const cartCache = loadCartridgeCache();
  for (const id of ids) {
    try {
      const reasons = await checkIdleLoop(id, cartCache);
      if (reasons.length) failures.push({ id, reasons });
      process.stdout.write(reasons.length ? 'x' : '+');
    } catch (err) {
      failures.push({ id, reasons: [err.message] });
      process.stdout.write('!');
    }
  }

  process.stdout.write('\n');
  if (failures.length) {
    console.error(`IDLE LOOP: ${ids.length - failures.length}/${ids.length} ok`);
    for (const f of failures) {
      console.error(`  ${f.id}: ${f.reasons.join('; ')}`);
    }
    process.exit(1);
  }
  console.log(`IDLE LOOP: ${ids.length}/${ids.length} ok`);
  console.log('IDLE LOOP: GREEN');
}

main();