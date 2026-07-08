#!/usr/bin/env node
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

import { evaluateTutorReply } from '../lib/tutor-math-guard.js';

const ARTIFACTS = [
  'student-engine/results/sim_s3q05_en_all_2026-07-01T00-52-10.json',
  'student-engine/results/sim_normal_s3q01_en_2026-07-01T00-50-47.json',
  'student-engine/results/sim_challenger_s4q06_en_2026-07-01T00-53-24.json',
  'student-engine/results/sim_normal_s4q11_en_2026-07-01T00-54-03.json',
];

function readJson(path) {
  return JSON.parse(readFileSync(path, 'utf8'));
}

function loadCartridges() {
  const byId = {};
  for (const level of ['sec3', 'sec4']) {
    for (const file of readdirSync(join('data', 'cartridges', level)).filter(name => name.endsWith('.json'))) {
      const cart = readJson(join('data', 'cartridges', level, file));
      byId[cart.question_id] = cart;
    }
  }
  return byId;
}

const cartridges = loadCartridges();
let totalRejected = 0;

for (const artifact of ARTIFACTS) {
  const data = readJson(artifact);
  const rejected = [];
  for (const run of data.full_logs || []) {
    const cartId = run.summary?.cartridge_id;
    const cart = cartridges[cartId];
    assert.ok(cart, `${artifact}: missing cartridge ${cartId}`);
    for (const entry of run.log || []) {
      if (entry.role !== 'tutor' || !entry.content) continue;
      const guard = evaluateTutorReply(entry.content, {
        cart,
        activeStepId: entry.coherence?.post_active_step_id || entry.active_step_id || null,
        locale: run.summary?.locale || 'en',
      });
      const contractFailures = (guard.failures || []).filter(f => String(f.code || '').startsWith('student_contract_'));
      if (contractFailures.length) {
        rejected.push(`${run.summary?.persona || '?'}:T${entry.turn}:${contractFailures.map(f => f.code).join(',')}`);
      }
    }
  }
  assert.ok(rejected.length > 0, `${artifact}: expected at least one v7 contract rejection`);
  totalRejected += rejected.length;
  console.log(`OK ${artifact}: ${rejected.length} historical v7 violation(s) rejected`);
}

console.log(`V7 FAILURE REPLAY: GREEN (${totalRejected} rejected historical violations)`);
