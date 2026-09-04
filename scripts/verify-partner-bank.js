#!/usr/bin/env node
/**
 * Verify full production question bank loads for partner browse (no LLM).
 * Exit 0 when every cartridge has complete student-facing browse data and
 * does not leak private mastery or answer-bearing fields.
 */

const BASE = process.env.MAESTRO_URL || process.env.MAESTRO_BASE_URL || 'http://localhost:3001';
const LOCALE = process.env.MAESTRO_BANK_LOCALE || 'en';

async function fetchJson(path) {
  const res = await fetch(`${BASE}${path}`, {
    headers: { 'Accept-Language': LOCALE, 'X-Maestro-Response-Plane': 'student' },
  });
  if (!res.ok) throw new Error(`${path} → ${res.status}`);
  return res.json();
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
      try {
        const cart = await fetchJson(`/api/cartridge/${item.id}`);
        const problem = String(cart.problem_text || '').trim();
        if (!problem) failures.push({ id: item.id, reason: 'missing problem_text' });
        else if (!cart.question_title) failures.push({ id: item.id, reason: 'missing question_title' });
        else if (cart.question_id !== item.id) failures.push({ id: item.id, reason: 'question_id mismatch' });
        else if (cart.meta?.locale !== LOCALE) failures.push({ id: item.id, reason: 'locale mismatch' });
        else {
          const leaked = ['concept_order', 'concepts', 'final_answer', 'solution_path', 'guardrails']
            .filter(field => Object.prototype.hasOwnProperty.call(cart, field));
          if (leaked.length) failures.push({ id: item.id, reason: `private fields leaked: ${leaked.join(', ')}` });
        }
      } catch (err) {
        failures.push({ id: item.id, reason: err.message });
      }
    }
    console.log(`${level}: ${list.length} cartridges listed`);
  }

  console.log(`PARTNER BANK: ${total - failures.length}/${total} load clean`);
  if (failures.length) {
    for (const f of failures.slice(0, 10)) {
      console.error(`  FAIL ${f.id}: ${f.reason}`);
    }
    if (failures.length > 10) console.error(`  … and ${failures.length - 10} more`);
    process.exit(1);
  }
  console.log('PARTNER BANK: GREEN');
}

main().catch((err) => {
  console.error(`PARTNER BANK: FAIL — ${err.message}`);
  process.exit(2);
});
