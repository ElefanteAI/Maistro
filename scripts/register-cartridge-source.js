#!/usr/bin/env node

import { createHash } from 'node:crypto';
import fs from 'node:fs';
import { compileCartridge } from '../lib/cartridge-compiler.js';

const args = process.argv.slice(2);
const valueFor = flag => {
  const index = args.indexOf(flag);
  return index >= 0 ? args[index + 1] : null;
};
const cartridgePath = valueFor('--cartridge');
const manifestPath = valueFor('--manifest') || 'data/certification/source-certification.json';
if (!cartridgePath) throw new Error('Usage: npm run register:source -- --cartridge <cartridge.json> [--manifest <manifest.json>] [--dry-run]');

const cartridge = compileCartridge(JSON.parse(fs.readFileSync(cartridgePath, 'utf8')), {
  source: cartridgePath,
  strict: true,
});
const provenance = cartridge.source_provenance;
if (!provenance?.prompt || !provenance?.solution) throw new Error(`${cartridge.question_id} lacks source_provenance`);
const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
manifest.source_hashes ||= {};
manifest.cartridges ||= {};
if (manifest.cartridges[cartridge.question_id]) throw new Error(`${cartridge.question_id} is already source-registered`);

for (const kind of ['prompt', 'solution']) {
  const evidence = provenance[kind];
  if (!fs.existsSync(evidence.path)) throw new Error(`source file is missing: ${evidence.path}`);
  const digest = createHash('sha256').update(fs.readFileSync(evidence.path)).digest('hex');
  if (digest !== evidence.sha256) throw new Error(`source hash changed: ${evidence.path}`);
  if (manifest.source_hashes[evidence.path] && manifest.source_hashes[evidence.path] !== digest) {
    throw new Error(`manifest has a conflicting source hash: ${evidence.path}`);
  }
  manifest.source_hashes[evidence.path] = digest;
}

manifest.cartridges[cartridge.question_id] = {
  verified_on: null,
  prompt_options_diagram: {
    status: 'PENDING_REVIEW',
    source: provenance.prompt.path,
    locator: provenance.prompt.locator,
    checks: [],
  },
  solution_math: {
    status: 'PENDING_REVIEW',
    source: provenance.solution.path,
    locator: provenance.solution.locator,
    checks: [],
  },
};

const rendered = `${JSON.stringify(manifest, null, 2)}\n`;
if (args.includes('--dry-run')) process.stdout.write(rendered);
else {
  const temporaryPath = `${manifestPath}.tmp-${process.pid}`;
  fs.writeFileSync(temporaryPath, rendered, { flag: 'wx' });
  fs.renameSync(temporaryPath, manifestPath);
  console.log(`Registered pending source review: ${cartridge.question_id}`);
}
