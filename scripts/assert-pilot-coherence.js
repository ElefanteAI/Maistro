#!/usr/bin/env node
/**
 * Assert v1 pilot adversary gate on a saved coherence sim artifact.
 * Exit 0 iff all 3 coherence personas: final_lit === 5 and coherence_pass === true.
 *
 * Usage:
 *   node scripts/assert-pilot-coherence.js [path-to-sim.json]
 *   # or newest sim_s3q05_en_coherence_*.json under student-engine/results/
 */

import { readFileSync, readdirSync, statSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const RESULTS = join(__dirname, '../student-engine/results');
const REQUIRED = ['volume_confused', 'epistemic_skeptic', 'distressed'];

function newestCoherenceSim() {
  const files = readdirSync(RESULTS)
    .filter(f => f.startsWith('sim_s3q05_en_coherence_') && f.endsWith('.json'))
    .map(f => ({ f, mtime: statSync(join(RESULTS, f)).mtimeMs }))
    .sort((a, b) => b.mtime - a.mtime);
  if (!files.length) throw new Error('No sim_s3q05_en_coherence_*.json in student-engine/results/');
  return join(RESULTS, files[0].f);
}

function loadSim(path) {
  const sim = JSON.parse(readFileSync(path, 'utf8'));
  const logs = sim.full_logs || [];
  if (!logs.length) throw new Error(`No full_logs in ${path}`);
  return { path, logs };
}

function assertPersona(run) {
  const persona = run.summary?.persona;
  const lit = Number(run.summary?.final_lit ?? 0);
  const total = Number(run.summary?.total_concepts ?? 5);
  const coh = run.evaluation?.metrics?.coherence_pass;
  const ok = lit === total && coh === true;
  return { persona, lit, total, coherence_pass: coh, ok };
}

function main() {
  const argPath = process.argv[2];
  const { path, logs } = loadSim(argPath || newestCoherenceSim());
  const byPersona = new Map(logs.map(r => [r.summary?.persona, r]));
  const results = [];
  let pass = true;

  for (const id of REQUIRED) {
    const run = byPersona.get(id);
    if (!run) {
      console.error(`FAIL missing persona: ${id}`);
      pass = false;
      continue;
    }
    const row = assertPersona(run);
    results.push(row);
    if (!row.ok) pass = false;
    const mark = row.ok ? 'OK' : 'FAIL';
    console.log(`${mark} ${row.persona}: ${row.lit}/${row.total} coherence_pass=${row.coherence_pass}`);
  }

  console.log(`Artifact: ${path}`);
  if (!pass) {
    console.error('PILOT ADVERSARY GATE: RED');
    process.exit(1);
  }
  console.log('PILOT ADVERSARY GATE: GREEN');
}

main();