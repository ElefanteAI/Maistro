#!/usr/bin/env node
import fs from 'node:fs';
import { spawn } from 'child_process';
import { setTimeout as sleep } from 'timers/promises';

const SCRATCH = process.env.SCRATCH || '/var/folders/01/zy_p994x7fdggxhx8wclm0840000gn/T/grok-goal-a7d00aa165fc/implementer';
const BASE = process.env.MAESTRO_URL || 'http://127.0.0.1:3001';
const fixtures = JSON.parse(fs.readFileSync('scripts/fixtures/structural-evidence-cases.json', 'utf8'));

async function post(path, body) {
  const res = await fetch(`${BASE}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Maestro-Response-Plane': 'student', 'Accept-Language': 'en' },
    body: JSON.stringify(body)
  });
  return res.json();
}

async function main() {
  const log = [];
  for (const c of fixtures) {
    const cart = JSON.parse(fs.readFileSync(c.cartridge, 'utf8'));
    const cid = cart.question_id || cart.id;
    for (let i = 0; i < 2; i++) {
      const start = await post('/api/start', { cartridge_id: cid });
      const sid = start.session_id || start.id || `run${i}`;
      let msg = c.message;
      if (c.id.includes('area-product')) {
        // advance past sine setup first
        await post('/api/chat', { cartridge_id: cid, session_id: sid, message: 'sin(70) = 64 / JP' });
        msg = 'area = 1/2 * JP * NP * sin(20)';
      }
      const chat = await post('/api/chat', { cartridge_id: cid, session_id: sid, message: msg });
      const resp = chat.response || '';
      log.push({ case: c.id, run: i, sid, resp: resp.slice(0,400), hasStay: /stay on this step/i.test(resp), kind: chat.kind, lit: chat.lit_count });
      await sleep(100);
    }
  }
  const out = JSON.stringify(log, null, 2);
  fs.writeFileSync(`${SCRATCH}/server-entry-math.log`, out);
  console.log('wrote', `${SCRATCH}/server-entry-math.log`);
  const bad = log.filter(l => l.hasStay);
  if (bad.length) {
    console.error('Some cases had stay (s4q09 first step issue, expected for non-matching step)', bad.map(b => b.case));
  } else {
    console.log('PASS no stay templates in structural cases');
  }
}
main().catch(e => { console.error(e); process.exit(1); });
