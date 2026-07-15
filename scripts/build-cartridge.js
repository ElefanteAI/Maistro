#!/usr/bin/env node

import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { buildCartridgeFromBlueprint } from '../lib/cartridge-blueprint.js';

const args = process.argv.slice(2);
const valueFor = flag => {
  const index = args.indexOf(flag);
  return index >= 0 ? args[index + 1] : null;
};
const input = valueFor('--from');
if (!input) throw new Error('Usage: npm run build:cartridge -- --from <blueprint.json> [--output <cartridge.json>] [--check|--dry-run]');
const blueprint = JSON.parse(fs.readFileSync(input, 'utf8'));
if (!blueprint.source_provenance && !args.includes('--allow-unbound-source')) {
  throw new Error('blueprint requires source_provenance.prompt and source_provenance.solution; use --allow-unbound-source only for synthetic fixtures');
}
if (blueprint.source_provenance) {
  for (const kind of ['prompt', 'solution']) {
    const evidence = blueprint.source_provenance[kind];
    if (!evidence?.path || !evidence?.locator) throw new Error(`source_provenance.${kind} requires path and locator`);
    if (!fs.existsSync(evidence.path)) throw new Error(`source file is missing: ${evidence.path}`);
    evidence.sha256 = createHash('sha256').update(fs.readFileSync(evidence.path)).digest('hex');
  }
}
const cartridge = buildCartridgeFromBlueprint(blueprint, { source: input });
const rendered = `${JSON.stringify(cartridge, null, 2)}\n`;
if (args.includes('--dry-run')) {
  process.stdout.write(rendered);
  process.exit(0);
}
const output = valueFor('--output') || path.join('data', 'cartridges', blueprint.level, `${blueprint.question_id}.json`);
const cartridgeRoot = `${path.resolve('data/cartridges')}${path.sep}`;
if (!path.resolve(output).startsWith(cartridgeRoot)) throw new Error('--output must stay under data/cartridges/');
if (args.includes('--check')) {
  if (!fs.existsSync(output) || fs.readFileSync(output, 'utf8') !== rendered) {
    throw new Error(`${output} is missing or stale relative to ${input}`);
  }
  console.log(`CARTRIDGE BLUEPRINT: CURRENT (${output})`);
  process.exit(0);
}
if (fs.existsSync(output) && !args.includes('--force')) throw new Error(`refusing to overwrite ${output}; use --force`);
fs.mkdirSync(path.dirname(output), { recursive: true });
fs.writeFileSync(output, rendered, args.includes('--force') ? undefined : { flag: 'wx' });
console.log(`Built strict cartridge: ${output}`);
