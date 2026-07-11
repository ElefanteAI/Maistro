#!/usr/bin/env node

import assert from 'node:assert/strict';
import fs from 'node:fs';

import { compileCartridge, compileCartridgeBank } from '../lib/cartridge-compiler.js';

const fixtures = JSON.parse(fs.readFileSync('scripts/fixtures/cartridge-compiler-cases.json', 'utf8'));

function productionEntries() {
  return ['sec3', 'sec4'].flatMap((level) => fs.readdirSync(`data/cartridges/${level}`)
    .filter((name) => name.endsWith('.json'))
    .sort()
    .map((name) => {
      const source = `data/cartridges/${level}/${name}`;
      return {
        cartridge: JSON.parse(fs.readFileSync(source, 'utf8')),
        source,
      };
    }));
}

assert.doesNotThrow(() => compileCartridge(fixtures.valid, { source: 'fixture:valid' }));

for (const fixture of fixtures.invalid_cartridges) {
  assert.throws(
    () => compileCartridge(fixture.cartridge, { source: `fixture:${fixture.name}` }),
    (error) => error instanceof Error && error.message.includes(fixture.error),
    fixture.name,
  );
}

assert.throws(
  () => compileCartridgeBank(fixtures.duplicate_identity.map((cartridge, index) => ({
    cartridge,
    source: `fixture:duplicate_identity:${index + 1}`,
  }))),
  (error) => error instanceof Error && error.message.includes('duplicate question_id: fixture_duplicate_id'),
  'duplicate cartridge identity',
);

const compiledBank = compileCartridgeBank(productionEntries());
assert.ok(compiledBank.length > 0, 'cartridge bank must not be empty');
const compiledConcepts = compiledBank.reduce(
  (total, cartridge) => total + cartridge.concept_order.length,
  0,
);

console.log(`CARTRIDGE COMPILER: GREEN (${compiledBank.length} cartridges, ${compiledConcepts} concepts)`);