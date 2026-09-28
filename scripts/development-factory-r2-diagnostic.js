import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

const files = [
  'data/benchmarks/demo-candidate.json',
  'scripts/verify-english-production.js',
  'package.json',
  '.github/workflows/release.yml',
  '.github/workflows/cartridge-compiler.yml',
];
const bytes = Object.fromEntries(files.map(path => [path, readFileSync(path)]));
const text = path => bytes[path].toString('utf8');
const candidate = JSON.parse(text(files[0]));
const gate = text(files[1]);
const gateModel = gate.match(/assert\.equal\(lead\?\.ollama_model, '([^']+)'/)?.[1] || null;
const gateInteractions = Number(gate.match(/assert\.equal\(evidence\?\.interactions, (\d+)/)?.[1]);
const packageJson = JSON.parse(text(files[2]));
const result = {
  schema: 'maestro-r2-gate-diagnostic-v1',
  requirement_id: 'R2',
  candidate: {
    model: candidate.candidate.ollama_model,
    expected_interactions: candidate.candidate.qualification.expected_interactions,
    profile: candidate.candidate.qualification.profile,
    status: candidate.candidate.qualification.status,
  },
  executable_gate: {
    model: gateModel,
    interactions: gateInteractions,
    production_command: packageJson.scripts['gate:production:en'],
    release_uses_production_command: text(files[3]).includes('npm run gate:production:en'),
    cartridge_ci_uses_gate: text(files[4]).includes('node scripts/verify-english-production.js'),
  },
  aligned: gateModel === candidate.candidate.ollama_model
    && gateInteractions === candidate.candidate.qualification.expected_interactions,
  source_sha256: Object.fromEntries(files.map(path => [path, createHash('sha256').update(bytes[path]).digest('hex')])),
};
if (!result.executable_gate.model || !Number.isInteger(result.executable_gate.interactions)) {
  throw new Error('R2 gate contract could not be identified');
}
console.log(JSON.stringify(result, null, 2));
