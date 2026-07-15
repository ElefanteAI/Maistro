#!/usr/bin/env node

import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { buildCartridgeFromBlueprint } from '../lib/cartridge-blueprint.js';
import { discoverCartridgeEntries } from '../lib/cartridge-discovery.js';

const args = process.argv.slice(2);
const inputIndex = args.indexOf('--from');
const input = inputIndex >= 0 ? args[inputIndex + 1] : null;
if (!input) throw new Error('Usage: npm run check:onboarding -- --from <blueprint.json>');

const blueprint = JSON.parse(fs.readFileSync(input, 'utf8'));
if (!blueprint.level) throw new Error('blueprint requires level');
if (!blueprint.source_provenance?.prompt || !blueprint.source_provenance?.solution) {
  throw new Error('blueprint requires source_provenance.prompt and source_provenance.solution');
}
for (const kind of ['prompt', 'solution']) {
  const evidence = blueprint.source_provenance[kind];
  if (!evidence.path || !evidence.locator) throw new Error(`source_provenance.${kind} requires path and locator`);
  if (!fs.existsSync(evidence.path)) throw new Error(`source file is missing: ${evidence.path}`);
  const digest = createHash('sha256').update(fs.readFileSync(evidence.path)).digest('hex');
  if (evidence.sha256 && evidence.sha256 !== digest) throw new Error(`source hash changed: ${evidence.path}`);
  evidence.sha256 = digest;
}

const cartridge = buildCartridgeFromBlueprint(blueprint, { source: input });
const output = path.join('data', 'cartridges', blueprint.level, `${cartridge.question_id}.json`);
const duplicate = discoverCartridgeEntries().find(({ cartridge: existing }) => existing.question_id === cartridge.question_id);
if (duplicate) throw new Error(`${cartridge.question_id} already exists at ${duplicate.source}`);
if (fs.existsSync(output)) throw new Error(`target already exists: ${output}`);

const manifest = JSON.parse(fs.readFileSync('data/certification/source-certification.json', 'utf8'));
if (manifest.cartridges?.[cartridge.question_id]) throw new Error(`${cartridge.question_id} is already source-registered`);
for (const kind of ['prompt', 'solution']) {
  const evidence = cartridge.source_provenance[kind];
  const registered = manifest.source_hashes?.[evidence.path];
  if (registered && registered !== evidence.sha256) throw new Error(`manifest has a conflicting source hash: ${evidence.path}`);
}

console.log(JSON.stringify({
  status: 'READY_FOR_INSERTION',
  question_id: cartridge.question_id,
  level: blueprint.level,
  concepts: cartridge.concept_order.length,
  target: output,
  checks: {
    strict_compilation: 'PASS',
    bilingual_evidence_preflight: 'PASS',
    source_binding: 'PASS',
    id_and_manifest_collision: 'PASS',
  },
  release_status: 'PENDING_SOURCE_REVIEW_AND_L3_L4',
}, null, 2));
