#!/usr/bin/env node
/**
 * Verify every production cartridge launches with the student experience plane.
 * Exit 0 when each cartridge loads and /api/start returns a Socratic opening.
 */

const BASE = process.env.MAESTRO_URL || process.env.MAESTRO_BASE_URL || 'http://localhost:3001';
const LOCALE = process.env.MAESTRO_BANK_LOCALE || 'en';
const GENERIC_RE = /finish the current step|Terminons l'étape en cours/i;

function studentHeaders() {
  return {
    Accept: 'application/json',
    'Content-Type': 'application/json',
    'Accept-Language': LOCALE,
    'X-Maestro-Response-Plane': 'student',
  };
}

async function fetchJson(path, options = {}) {
  const res = await fetch(`${BASE}${path}`, {
    ...options,
    headers: { ...studentHeaders(), ...(options.headers || {}) },
  });
  const text = await res.text();
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    data = { raw: text };
  }
  if (!res.ok) {
    const err = new Error(`${path} → ${res.status}`);
    err.status = res.status;
    err.data = data;
    throw err;
  }
  return data;
}

function validateStartPayload(id, payload) {
  const reasons = [];
  const response = String(payload.response || '').trim();
  if (!response) reasons.push('empty opening');
  if (!/[?？]/.test(response)) reasons.push('opening missing question');
  if (GENERIC_RE.test(response)) reasons.push('generic opening');
  if (!payload.total_concepts || payload.total_concepts < 1) reasons.push('missing total_concepts');
  if (!payload.progress_label) reasons.push('missing progress_label');
  if (!payload.active_step_id) reasons.push('missing active_step_id');
  if (payload.kind !== 'opening') reasons.push(`kind=${payload.kind || 'none'}`);
  if (!String(payload.problem_text || '').trim()) reasons.push('missing problem_text');
  return reasons;
}

async function main() {
  const levels = ['sec3', 'sec4'];
  const failures = [];
  let total = 0;

  for (const level of levels) {
    const list = await fetchJson(`/api/cartridges?level=${level}`);
    for (const item of list) {
      total++;
      const sessionId = `verify-launch-${item.id}`;
      try {
        const cart = await fetchJson(`/api/cartridge/${item.id}`);
        const order = Array.isArray(cart.concept_order) ? cart.concept_order : [];
        const problem = String(cart.problem_text || '').trim();
        const reasons = [];
        if (!problem) reasons.push('missing problem_text on cartridge');
        if (order.length < 1) reasons.push('missing concept_order');
        if (!cart.question_title) reasons.push('missing question_title');

        const start = await fetchJson('/api/start', {
          method: 'POST',
          body: JSON.stringify({
            cartridge_id: item.id,
            session_id: sessionId,
            resume: false,
          }),
        });
        reasons.push(...validateStartPayload(item.id, start));
        if (reasons.length) failures.push({ id: item.id, reasons });
      } catch (err) {
        failures.push({
          id: item.id,
          reasons: [err.data?.error || err.message],
        });
      }
    }
    console.log(`${level}: ${list.length} cartridges launched`);
  }

  console.log(`STUDENT LAUNCH: ${total - failures.length}/${total} ready`);
  if (failures.length) {
    for (const f of failures.slice(0, 12)) {
      console.error(`  FAIL ${f.id}: ${f.reasons.join('; ')}`);
    }
    if (failures.length > 12) console.error(`  … and ${failures.length - 12} more`);
    process.exit(1);
  }
  console.log('STUDENT LAUNCH: GREEN');
}

main().catch((err) => {
  console.error(`STUDENT LAUNCH: FAIL — ${err.message}`);
  process.exit(2);
});