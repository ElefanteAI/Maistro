#!/usr/bin/env node

import { createHash } from 'node:crypto';
import fs from 'node:fs';
import { discoverCartridgeEntries } from '../lib/cartridge-discovery.js';
import { runtimeContractSha256 } from '../lib/runtime-contract-hash.js';
import { behavioralCartridgeSha256 } from '../lib/behavioral-cartridge-hash.js';

const args = process.argv.slice(2);
const valueFor = flag => {
  const index = args.indexOf(flag);
  return index >= 0 ? args[index + 1] : null;
};
const level = valueFor('--level');
const artifact = valueFor('--artifact');
if (!['l3', 'l4'].includes(level) || !artifact) {
  throw new Error('Usage: npm run register:behavior -- --level <l3|l4> --artifact <saved-report.json> [--failure <summary>] [--dry-run]');
}
const report = JSON.parse(fs.readFileSync(artifact, 'utf8'));
const currentRuntimeHash = runtimeContractSha256();
if (report.tutor_runtime_sha256 !== currentRuntimeHash) {
  throw new Error(`artifact tutor runtime is stale or missing: ${report.tutor_runtime_sha256 || 'missing'}; current=${currentRuntimeHash}`);
}
const runs = report.runs || [];
const expectedRuns = level === 'l3' ? 1 : 3;
if (runs.length !== expectedRuns || report.matrix?.total_runs !== expectedRuns) {
  throw new Error(`${level.toUpperCase()} artifact must contain exactly ${expectedRuns} run(s)`);
}
const cartridgeId = runs[0]?.cartridge_id;
if (!cartridgeId || !runs.every(run => run.cartridge_id === cartridgeId)) throw new Error('artifact mixes or lacks cartridge IDs');
if (!runs.every(run => run.locale === runs[0].locale && run.provider === runs[0].provider)) {
  throw new Error('artifact mixes locale or student provider');
}
const entry = discoverCartridgeEntries().find(item => item.cartridge.question_id === cartridgeId);
if (!entry) throw new Error(`artifact references unknown cartridge: ${cartridgeId}`);
const currentCartridgeHash = behavioralCartridgeSha256(entry.source);
if (report.cartridge_sha256?.[cartridgeId] !== currentCartridgeHash) {
  throw new Error(`artifact cartridge content is stale or missing: ${report.cartridge_sha256?.[cartridgeId] || 'missing'}; current=${currentCartridgeHash}`);
}
const personas = runs.map(run => run.persona);
if (level === 'l4' && JSON.stringify([...personas].sort()) !== JSON.stringify(['challenger', 'lazy', 'normal'])) {
  throw new Error('L4 artifact must contain lazy, normal, and challenger exactly once');
}
const completed = runs.filter(run => run.completed === true).length;
const surveyPassed = runs.filter(run => run.survey?.verdict === 'pass').length;
const passed = completed === expectedRuns && surveyPassed === expectedRuns;
const failure = valueFor('--failure');
if (!passed && !failure) throw new Error('failing evidence requires --failure <summary>');

const manifestPath = `data/certification/${level}-certification.json`;
const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
manifest.evidence_hashes ||= {};
manifest.cartridges ||= {};
const digest = createHash('sha256').update(fs.readFileSync(artifact)).digest('hex');
manifest.evidence_hashes[artifact] = digest;
manifest.cartridges[cartridgeId] = {
  status: passed ? 'PASS' : 'FAIL',
  verified_on: new Date().toISOString().slice(0, 10),
  cartridge_sha256: currentCartridgeHash,
  runtime_sha256: currentRuntimeHash,
  artifact,
  ...(level === 'l3' ? { persona: personas[0] } : { personas }),
  locale: runs[0].locale,
  student_provider: runs[0].provider,
  runs: expectedRuns,
  completed,
  survey_passed: surveyPassed,
  ...(!passed ? { failure } : {}),
};
const rendered = `${JSON.stringify(manifest, null, 2)}\n`;
if (args.includes('--dry-run')) process.stdout.write(rendered);
else {
  const temporary = `${manifestPath}.tmp-${process.pid}`;
  fs.writeFileSync(temporary, rendered, { flag: 'wx' });
  fs.renameSync(temporary, manifestPath);
  console.log(`${level.toUpperCase()} BEHAVIORAL EVIDENCE: ${passed ? 'PASS' : 'FAIL'} registered (${cartridgeId})`);
}
