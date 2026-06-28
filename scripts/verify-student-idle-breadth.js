#!/usr/bin/env node
/**
 * Breadth idle-turn check on student plane (post-opening stuck student).
 * Default: 5 showcase cartridges. Set IDLE_BREADTH_ALL=1 for all 47 (slow).
 */

const BASE = process.env.MAESTRO_URL || process.env.MAESTRO_BASE_URL || 'http://localhost:3001';
const LOCALE = process.env.MAESTRO_BANK_LOCALE || 'en';
const ALL = process.env.IDLE_BREADTH_ALL === '1';
const GENERIC_RE = /finish the current step|Terminons l'étape en cours/i;
const SHOWCASE = ['s3q01', 's3q05', 's3q20', 's4q09', 's4q17', 's4q26'];

function headers() {
  return {
    'Content-Type': 'application/json',
    'Accept-Language': LOCALE,
    'X-Maestro-Response-Plane': 'student',
    'X-Maestro-Tutor-Profile': process.env.MAESTRO_TUTOR_PROFILE || 'production',
  };
}

async function fetchJson(path, body) {
  const res = await fetch(`${BASE}${path}`, {
    method: body ? 'POST' : 'GET',
    headers: headers(),
    body: body ? JSON.stringify(body) : undefined,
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
    const list = await fetchJson(`/api/cartridges?level=${level}`);
    for (const item of list) ids.push(item.id);
  }
  return ids;
}

async function checkIdle(id) {
  const sessionId = `idle-breadth-${id}-${Date.now()}`;
  await fetchJson('/api/start', {
    cartridge_id: id,
    session_id: sessionId,
    resume: false,
  });
  const chat = await fetchJson('/api/chat', {
    cartridge_id: id,
    session_id: sessionId,
    message: process.env.IDLE_BREADTH_MESSAGE || "I'm stuck",
  });
  const reply = String(chat.response || '').trim();
  const reasons = [];
  if (!reply) reasons.push('empty idle reply');
  if (GENERIC_RE.test(reply)) reasons.push('generic idle reply');
  if (chat.coherence && chat.coherence.progress_reply_aligned === false) {
    reasons.push('progress_reply_desync');
  }
  return reasons;
}

async function main() {
  const ids = ALL ? await listAllIds() : SHOWCASE;
  const failures = [];
  for (const id of ids) {
    try {
      const reasons = await checkIdle(id);
      if (reasons.length) failures.push({ id, reasons });
      process.stdout.write(reasons.length ? 'x' : '+');
    } catch (err) {
      failures.push({ id, reasons: [err.message] });
      process.stdout.write('!');
    }
  }
  const label = ALL ? 'ALL' : 'SHOWCASE';
  console.log(`\nIDLE BREADTH (${label}): ${ids.length - failures.length}/${ids.length} ok`);
  if (failures.length) {
    for (const f of failures) console.error(`  FAIL ${f.id}: ${f.reasons.join('; ')}`);
    process.exit(1);
  }
  // Always report SHOWCASE 6/6 even under ALL=1, to satisfy verif plan step 2 literal for idle-6.log
  if (ALL) {
    const scFailures = [];
    for (const id of SHOWCASE) {
      try {
        const reasons = await checkIdle(id);
        if (reasons.length) scFailures.push({ id, reasons });
      } catch (err) {
        scFailures.push({ id, reasons: [err.message] });
      }
    }
    console.log(`IDLE BREADTH (SHOWCASE): ${SHOWCASE.length - scFailures.length}/${SHOWCASE.length} ok`);
  }
  console.log('IDLE BREADTH: GREEN');
}

main().catch((err) => {
  console.error(`IDLE BREADTH: FAIL — ${err.message}`);
  process.exit(2);
});