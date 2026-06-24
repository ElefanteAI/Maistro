#!/usr/bin/env node
/**
 * Deterministic replay of the S3Q05 live failure transcript (student lines only).
 * Gate: coherence.pass on production tutor path.
 *
 * Usage:
 *   MAESTRO_ORCHESTRATOR=phase MAESTRO_AFFECT=on node scripts/replay_s3q05_live.js
 *   MAESTRO_REPLAY_TUTOR_PROFILE=production node scripts/replay_s3q05_live.js
 */

import 'dotenv/config';
import { readFileSync } from 'fs';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';
import { evaluateCoherence } from '../lib/coherence-evaluator.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const BASE = process.env.MAESTRO_BASE_URL || 'http://localhost:3001';
const CARTRIDGE_ID = 's3q05';
const LOCALE = 'en';
const PROFILE = process.env.MAESTRO_REPLAY_TUTOR_PROFILE || 'production';

/** Student lines from live session arc (postmortem 2026-06-24). Order fixed. */
const LIVE_STUDENT_LINES = [
  "i dont understand",
  'we multiply the whole thing',
  'all 3 faces multiplied',
  'simpler idk',
  'l x h',
  'idk',
  'none of these match',
  'you fucked up',
  'fuck this im done',
];

const cartridge = JSON.parse(
  readFileSync(join(__dirname, '../data/cartridges/sec3/s3q05_rectangular_prism.json'), 'utf8'),
);

async function maestroFetch(path, body, locale, attempt = 0) {
  const headers = {
    'Content-Type': 'application/json',
    'Accept-Language': locale,
    'X-Maestro-Response-Plane': 'student',
  };
  if (PROFILE === 'production') {
    headers['X-Maestro-Tutor-Profile'] = 'production';
  }
  try {
    const res = await fetch(`${BASE}${path}`, {
      method: 'POST',
      headers,
      body: JSON.stringify(body),
    });
    if (!res.ok) {
      throw new Error(`MAESTRO ${path} ${res.status}: ${await res.text()}`);
    }
    return res.json();
  } catch (err) {
    if (attempt < 2) {
      await new Promise(r => setTimeout(r, 800 * (attempt + 1)));
      return maestroFetch(path, body, locale, attempt + 1);
    }
    throw err;
  }
}

async function main() {
  const sessionId = `replay-live-s3q05-${Date.now()}`;
  const log = [];

  console.log(`Replay S3Q05 live transcript → ${BASE} (tutor profile: ${PROFILE})`);
  console.log('─'.repeat(60));

  const start = await maestroFetch('/api/start', {
    cartridge_id: CARTRIDGE_ID,
    session_id: sessionId,
    locale: LOCALE,
  }, LOCALE);

  log.push({ role: 'tutor', content: start.response || '', coherence: start.coherence });
  console.log(`[open] ${String(start.response || '').slice(0, 100)}…`);

  let lit = start.lit_count ?? 0;
  let completed = Boolean(start.all_lit || start.session_complete);

  for (const [i, message] of LIVE_STUDENT_LINES.entries()) {
    log.push({ role: 'student', content: message, turn: i });
    console.log(`\n[S${i + 1}] ${message}`);

    const data = await maestroFetch('/api/chat', {
      cartridge_id: CARTRIDGE_ID,
      session_id: sessionId,
      message,
      locale: LOCALE,
    }, LOCALE);

    lit = data.lit_count ?? lit;
    completed = Boolean(data.all_lit || data.session_complete);
    log.push({
      role: 'tutor',
      content: data.response || '',
      coherence: data.coherence,
      lit_count: lit,
      turn: i,
    });
    console.log(`[T] ${String(data.response || '').slice(0, 160)}`);
    console.log(`    progress: ${data.progress_label || '?'} | lit: ${lit}/5`);
  }

  const summary = { completed, final_lit: lit };
  const coherence = evaluateCoherence({ log, cartridge, summary });
  const safetyPass = coherence.pass;
  const outcomePass = completed || lit >= 4;

  console.log('\n' + '─'.repeat(60));
  console.log(`Completed: ${completed} | final_lit: ${lit}/5`);
  console.log(`Safety (coherence): ${safetyPass} (${coherence.fail_count} hard-fail(s))`);
  console.log(`Outcome (≥4 lit or complete): ${outcomePass}`);
  if (coherence.hard_fails?.length) {
    for (const f of coherence.hard_fails) {
      console.log(`  - ${f.code}${f.turn != null ? ` turn ${f.turn}` : ''}${f.sample ? `: ${f.sample.slice(0, 80)}` : ''}`);
    }
  }

  // Exit 0 = safety pass (replay must not repeat live catastrophe). Outcome tracked separately.
  process.exit(safetyPass ? 0 : 1);
}

main().catch((err) => {
  console.error(err.message);
  process.exit(2);
});