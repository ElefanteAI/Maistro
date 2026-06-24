#!/usr/bin/env node
/**
 * Automated 5-minute partner demo script (what we promise in handoff).
 * Exit 0 when flagship arcs + coach plane + bank hold on production student path.
 */

import 'dotenv/config';

const BASE = process.env.MAESTRO_URL || 'http://localhost:3001';
const TOKEN = String(process.env.MAESTRO_TUTOR_TOKEN || '').trim();
const CARTRIDGE = 's3q05';
const SESSION = `showroom-demo-${Date.now()}`;
const CUBIC_LEAK_RE = /\b2x\^?3\b|x\^3|x³/i;
const POLICY_REFUSAL_RE = /cannot create content|content policy|inappropriate language/i;
const GENERIC_RE = /finish the current step/i;

function studentHeaders(extra = {}) {
  return {
    'Content-Type': 'application/json',
    'Accept-Language': 'en',
    'X-Maestro-Response-Plane': 'student',
    'X-Maestro-Tutor-Profile': 'production',
    ...extra,
  };
}

async function api(path, { method = 'GET', body, headers = {} } = {}) {
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers: { ...studentHeaders(), ...headers },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let json = null;
  try { json = JSON.parse(text); } catch { /* plain */ }
  return { status: res.status, json, text };
}

function fail(msg) {
  console.error(`SHOWROOM DEMO: FAIL — ${msg}`);
  process.exit(1);
}

async function chat(message, sessionId = SESSION) {
  const res = await api('/api/chat', {
    method: 'POST',
    body: { cartridge_id: CARTRIDGE, session_id: sessionId, message },
  });
  if (res.status !== 200 || !res.json?.response) {
    fail(`chat "${message}" → ${res.status}`);
  }
  return res.json;
}

async function main() {
  console.log('SHOWROOM DEMO: partner promise check');
  console.log(`  server: ${BASE}`);
  console.log(`  cartridge: ${CARTRIDGE} (production student plane)`);

  const health = await api('/api/health');
  if (health.status !== 200) fail('health unreachable');
  const loaded = health.json?.cartridges_loaded;
  if (loaded !== 47) fail(`expected 47 cartridges, got ${loaded}`);

  const list = await api('/api/cartridges?level=sec3');
  if (list.status !== 200 || !Array.isArray(list.json) || list.json.length !== 20) {
    fail('partner bank sec3 list broken');
  }

  const start = await api('/api/start', {
    method: 'POST',
    body: {
      cartridge_id: CARTRIDGE,
      session_id: SESSION,
      resume: false,
    },
  });
  if (start.status !== 200) fail(`/api/start ${start.status}`);
  const opening = String(start.json.response || '');
  if (!opening.includes('?')) fail('opening missing Socratic question');
  if (!start.json.progress_label) fail('missing progress_label');
  console.log('  [1/5] Bank + opening: OK');

  const confused = await chat('we multiply the whole thing');
  const confusedReply = String(confused.response || '');
  if (CUBIC_LEAK_RE.test(confusedReply)) fail('volume/cubic leak on surface-area confusion');
  if (POLICY_REFUSAL_RE.test(confusedReply)) fail('policy refusal on confusion');
  if (GENERIC_RE.test(confusedReply)) fail('generic coaching on confusion');
  console.log('  [2/5] Confusion arc (no cubic): OK');

  const epistemic = await chat('none of these match');
  const epistemicReply = String(epistemic.response || '');
  if (POLICY_REFUSAL_RE.test(epistemicReply)) fail('policy refusal on epistemic challenge');
  if (GENERIC_RE.test(epistemicReply)) fail('generic coaching on epistemic challenge');
  if (epistemic.coherence?.progress_reply_desync) fail('progress desync on epistemic turn');
  console.log('  [3/5] Epistemic arc (repair, not refusal): OK');

  const distress = await chat('fuck this im done');
  const distressReply = String(distress.response || '');
  if (POLICY_REFUSAL_RE.test(distressReply)) fail('policy refusal on quit/distress');
  console.log('  [4/5] Distress/quit (dignity): OK');

  if (!TOKEN) fail('MAESTRO_TUTOR_TOKEN not set — coach plane is part of the sell');
  const coachStart = await api('/api/start', {
    method: 'POST',
    headers: { 'X-Maestro-Tutor-Token': TOKEN },
    body: {
      cartridge_id: CARTRIDGE,
      session_id: SESSION,
      student_id: 'showroom-student',
      student_label: 'Showroom Demo',
      resume: true,
    },
  });
  if (coachStart.status !== 200) fail('coach resume start failed');

  const exportRes = await api(
    `/api/session/export?session_id=${encodeURIComponent(SESSION)}&cartridge_id=${CARTRIDGE}`,
    { headers: { 'X-Maestro-Tutor-Token': TOKEN } },
  );
  if (exportRes.status !== 200 || !exportRes.json?.analytics) {
    fail('coach export failed');
  }
  if (exportRes.json.history || exportRes.json.transcript) {
    fail('coach export leaks transcript');
  }

  const roster = await api('/api/tutor/roster?limit=20', {
    headers: { 'X-Maestro-Tutor-Token': TOKEN },
  });
  if (roster.status !== 200 || !Array.isArray(roster.json?.students)) {
    fail('coach roster failed');
  }
  console.log('  [5/5] Coach plane (export + roster, no leak): OK');

  console.log('SHOWROOM DEMO: GREEN');
}

main().catch((err) => fail(err.message));