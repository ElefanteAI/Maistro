#!/usr/bin/env node
/**
 * Verify coach-plane APIs (roster, export, topic CSV) — v1 pilot packaging gate.
 * Requires running server + MAESTRO_TUTOR_TOKEN in .env (or env).
 *
 * Usage:
 *   node scripts/verify-coach-plane.js
 */

import 'dotenv/config';

const BASE = process.env.MAESTRO_URL || process.env.MAESTRO_BASE_URL || 'http://localhost:3001';
const TOKEN = String(process.env.MAESTRO_TUTOR_TOKEN || '').trim();
const CARTRIDGE = 's3q05';
const SESSION_ID = `pilot-coach-verify-${Date.now()}`;
const STUDENT_ID = 'pilot-student-verify-001';

function fail(msg) {
  console.error(`COACH PLANE: FAIL — ${msg}`);
  process.exit(1);
}

async function api(path, { method = 'GET', body, headers = {} } = {}) {
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      'Accept-Language': 'en',
      'X-Maestro-Tutor-Token': TOKEN,
      'X-Maestro-Response-Plane': 'student',
      ...headers,
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let json = null;
  try { json = JSON.parse(text); } catch { /* csv or plain */ }
  return { status: res.status, json, text, headers: res.headers };
}

function evidenceFingerprint(snapshot) {
  const turns = snapshot?.analytics?.turns || {};
  return JSON.stringify({
    concept_states: snapshot?.concept_states || {},
    mastery_summary: snapshot?.mastery_summary || {},
    student_turns: turns.student ?? null,
    productive_turns: turns.productive ?? null,
    idle_turns: turns.idle ?? null,
    current_idle_streak: turns.current_idle_streak ?? null,
    max_idle_streak: turns.max_idle_streak ?? null,
    events: snapshot?.events || [],
  });
}

async function verifyTutorAuthBoundary() {
  const bootstrap = await api('/api/bootstrap/pilot');
  if (bootstrap.status !== 404) {
    fail(`/api/bootstrap/pilot returned ${bootstrap.status} instead of 404`);
  }
  if (bootstrap.text.includes(TOKEN) || /tutor[_-]?token/i.test(bootstrap.text)) {
    fail('/api/bootstrap/pilot exposed tutor-token material');
  }

  const protectedProbes = [
    { path: `/api/cartridge/${CARTRIDGE}/tutor` },
    {
      path: '/api/tutor/session-control',
      method: 'POST',
      body: { session_id: SESSION_ID, cartridge_id: CARTRIDGE, paused: true },
    },
    {
      path: '/api/tutor/note',
      method: 'POST',
      body: { session_id: SESSION_ID, cartridge_id: CARTRIDGE, note: 'auth probe' },
    },
    { path: `/api/session/export?session_id=${encodeURIComponent(SESSION_ID)}&cartridge_id=${CARTRIDGE}` },
    { path: `/api/session/report?session_id=${encodeURIComponent(SESSION_ID)}&cartridge_id=${CARTRIDGE}` },
    { path: '/api/tutor/sessions?limit=1' },
    { path: '/api/tutor/roster?limit=1' },
    { path: '/api/tutor/topics?limit=1' },
  ];

  for (const candidate of ['', `${TOKEN}-invalid`]) {
    for (const probe of protectedProbes) {
      const response = await api(probe.path, {
        method: probe.method,
        body: probe.body,
        headers: { 'X-Maestro-Tutor-Token': candidate },
      });
      if (response.status !== 401) {
        fail(`${probe.path} accepted ${candidate ? 'an invalid' : 'no'} tutor token (${response.status})`);
      }
    }
  }

  const invalidTokenCheck = await api('/api/settings/tutor-token', {
    method: 'POST',
    body: { token: `${TOKEN}-invalid` },
  });
  if (invalidTokenCheck.status !== 401) {
    fail(`invalid tutor token validation returned ${invalidTokenCheck.status}`);
  }
}

async function main() {
  if (!TOKEN) fail('MAESTRO_TUTOR_TOKEN not set');

  const health = await api('/api/health');
  if (health.status !== 200) fail(`/api/health ${health.status}`);

  await verifyTutorAuthBoundary();

  const start = await api('/api/start', {
    method: 'POST',
    body: {
      cartridge_id: CARTRIDGE,
      session_id: SESSION_ID,
      student_id: STUDENT_ID,
      student_label: 'Pilot Verify',
      locale: 'en',
    },
  });
  if (start.status !== 200 || !start.json?.response) {
    fail(`/api/start ${start.status}: ${start.text?.slice(0, 200)}`);
  }

  const chat = await api('/api/chat', {
    method: 'POST',
    body: {
      cartridge_id: CARTRIDGE,
      session_id: SESSION_ID,
      student_id: STUDENT_ID,
      message: 'idk',
    },
  });
  if (chat.status !== 200 || !chat.json?.response) {
    fail(`/api/chat ${chat.status}`);
  }

  const exportRes = await api(
    `/api/session/export?session_id=${encodeURIComponent(SESSION_ID)}&cartridge_id=${CARTRIDGE}`,
  );
  if (exportRes.status !== 200 || !exportRes.json?.analytics) {
    fail(`/api/session/export ${exportRes.status}`);
  }

  const beforeTutorActions = evidenceFingerprint(exportRes.json);
  const note = await api('/api/tutor/note', {
    method: 'POST',
    body: {
      cartridge_id: CARTRIDGE,
      session_id: SESSION_ID,
      note: 'Watch the learner reasoning; do not supply evidence.',
    },
  });
  if (note.status !== 200 || note.json?.note_active !== true) {
    fail(`/api/tutor/note ${note.status}`);
  }

  for (const paused of [true, false]) {
    const control = await api('/api/tutor/session-control', {
      method: 'POST',
      body: {
        cartridge_id: CARTRIDGE,
        session_id: SESSION_ID,
        paused,
      },
    });
    if (control.status !== 200 || control.json?.paused !== paused) {
      fail(`/api/tutor/session-control failed to set paused=${paused}`);
    }
  }

  const afterTutorActions = await api(
    `/api/session/export?session_id=${encodeURIComponent(SESSION_ID)}&cartridge_id=${CARTRIDGE}`,
  );
  if (afterTutorActions.status !== 200 || !afterTutorActions.json?.analytics) {
    fail(`/api/session/export after tutor actions ${afterTutorActions.status}`);
  }
  if (evidenceFingerprint(afterTutorActions.json) !== beforeTutorActions) {
    fail('tutor note or pause/resume mutated student evidence or student-turn analytics');
  }

  const roster = await api('/api/tutor/roster?limit=50');
  if (roster.status !== 200 || !Array.isArray(roster.json?.students)) {
    fail(`/api/tutor/roster ${roster.status}: ${roster.text?.slice(0, 120)}`);
  }

  const topicsCsv = await api('/api/tutor/topics?format=csv&limit=50');
  if (topicsCsv.status !== 200 || !topicsCsv.text.includes('concept_tag')) {
    fail(`/api/tutor/topics csv ${topicsCsv.status}`);
  }

  const tokenCheck = await api('/api/settings/tutor-token', {
    method: 'POST',
    body: { token: TOKEN },
  });
  if (tokenCheck.status !== 200 || !tokenCheck.json?.ok) {
    fail('tutor token validation failed');
  }

  const onRoster = roster.json.students.some(
    s => s.student_id === STUDENT_ID || s.last_session_id === SESSION_ID,
  );

  console.log('COACH PLANE: GREEN');
  console.log(`  session: ${SESSION_ID}`);
  console.log(`  export analytics: ${exportRes.json.analytics?.mastery?.percent ?? '?'}% mastery`);
  console.log(`  roster students: ${roster.json.students.length}`);
  console.log(`  student on roster: ${onRoster ? 'yes' : 'no (snapshots may lag — APIs ok)'}`);
  console.log(`  topic csv bytes: ${topicsCsv.text.length}`);
  console.log('  tutor bootstrap: removed endpoint returns 404 without token material');
  console.log('  tutor auth: missing/invalid tokens rejected on every protected route');
  console.log('  tutor actions: evidence-neutral across note + pause/resume');
}

main().catch(err => fail(err.message));
