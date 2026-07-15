import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const ENTRYPOINTS = ['server.js', 'student-engine/run.js', 'student-engine/report.js'];
const STATIC_CONTRACT_FILES = ['package-lock.json', 'data/providers/llm.json'];
const IMPORT_RE = /(?:import|export)\s+(?:[^'";]*?\s+from\s+)?['"]([^'"]+)['"]/g;

function dependencyFiles(entrypoints) {
  const files = new Set();
  const visit = file => {
    const normalized = file.split(path.sep).join('/');
    if (files.has(normalized) || normalized.endsWith('/runtime-contract-hash.js')) return;
    files.add(normalized);
    const source = fs.readFileSync(normalized, 'utf8');
    const importPattern = new RegExp(IMPORT_RE.source, 'g');
    let match;
    while ((match = importPattern.exec(source))) {
      if (!match[1].startsWith('.')) continue;
      const dependency = path.resolve(path.dirname(normalized), match[1]);
      const relative = path.relative(process.cwd(), dependency);
      visit(relative.endsWith('.js') ? relative : `${relative}.js`);
    }
  };
  entrypoints.forEach(visit);
  return [...files];
}

export function runtimeContractFiles() {
  return [...STATIC_CONTRACT_FILES, ...dependencyFiles(ENTRYPOINTS)]
    .map(file => file.split(path.sep).join('/'))
    .sort();
}

export function runtimeContractSha256() {
  const hash = createHash('sha256');
  for (const file of runtimeContractFiles()) {
    hash.update(`${file}\0`);
    hash.update(fs.readFileSync(file));
    hash.update('\0');
  }
  return hash.digest('hex');
}
