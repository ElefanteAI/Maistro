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
  if (!String(payload.problem_text || '').trim()) reasons.push('missing problem_text');
  if (payload.session_complete !== false || payload.all_lit !== false) reasons.push('opening incorrectly complete');
  const leaked = ['active_step_id', 'concept_order', 'concept_states', 'concepts', 'final_answer', 'solution_path']
    .filter(field => Object.prototype.hasOwnProperty.call(payload, field));
  if (leaked.length) reasons.push(`private fields leaked: ${leaked.join(', ')}`);
  return reasons;
}

async function main() {
  const catalog = await fetchJson('/api/cartridges');
  const levels = [...new Set(catalog.map(item => item.level).filter(Boolean))];
  if (!levels.length) throw new Error('unfiltered cartridge catalog has no levels');
  const failures = [];
  let total = 0;

  for (const level of levels) {
    const list = await fetchJson(`/api/cartridges?level=${level}`);
    for (const item of list) {
      total++;
      const sessionId = `verify-launch-${item.id}`;
      try {
        const cart = await fetchJson(`/api/cartridge/${item.id}`);
        const problem = String(cart.problem_text || '').trim();
        const reasons = [];
        if (!problem) reasons.push('missing problem_text on cartridge');
        if (!cart.question_title) reasons.push('missing question_title');
        if (Object.prototype.hasOwnProperty.call(cart, 'concept_order')) reasons.push('cartridge leaks concept_order');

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
