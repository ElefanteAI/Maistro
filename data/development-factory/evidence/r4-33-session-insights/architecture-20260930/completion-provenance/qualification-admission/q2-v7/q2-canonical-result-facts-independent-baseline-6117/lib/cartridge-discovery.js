import fs from 'node:fs';
import path from 'node:path';
import { normalizeProblemContractV7 } from './cartridge-compiler.js';

/** Discover every cartridge level without encoding grade names in tooling. */
export function discoverCartridgeEntries(root = 'data/cartridges') {
  return fs.readdirSync(root, { withFileTypes: true })
    .filter(entry => entry.isDirectory())
    .sort((a, b) => a.name.localeCompare(b.name))
    .flatMap(({ name: level }) => fs.readdirSync(path.join(root, level), { withFileTypes: true })
      .filter(entry => entry.isFile() && entry.name.endsWith('.json'))
      .sort((a, b) => a.name.localeCompare(b.name))
      .map(({ name }) => {
        const source = path.posix.join(root, level, name);
        const rawCartridge = JSON.parse(fs.readFileSync(source, 'utf8'));
        return {
          cartridge: normalizeProblemContractV7(rawCartridge, source),
          source,
          level,
        };
      }));
}
