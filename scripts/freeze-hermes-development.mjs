import { mkdirSync, writeFileSync, readFileSync } from 'node:fs';
import { resolve, relative } from 'node:path';
import { createHash } from 'node:crypto';
import { runtimeContractSha256 } from '../lib/runtime-contract-hash.js';
import { HERMES_DEVELOPMENT_TUTOR_MODEL } from '../lib/development-model-roles.js';
import { hermesLessonHarnessSha256 } from './hermes-lesson.mjs';
import { buildHermesSingleActivityPolicy, CARTS, normalizePersona, validateHermesRequestedLimits } from './hermes-config.mjs';

// Explicit one-case wave. Never extends an existing immutable authorization.
const [name, question, persona, approvedBy] = process.argv.slice(2);
if (!/^[a-z0-9-]+$/.test(name || '') || !CARTS[question] || !normalizePersona(persona)
  || typeof approvedBy !== 'string' || !approvedBy.trim() || approvedBy.length > 240 || /[\r\n]/.test(approvedBy)) {
  throw new Error('Expected new-run-name question persona approval-reference');
}
const root = resolve('data/benchmarks/bank-recordings', name);
const hash = value => createHash('sha256').update(value).digest('hex');
const pin = { schema: 'maestro-development-tutor-v1', provider: 'hermes_dev', remote_service: 'nous',
  model: HERMES_DEVELOPMENT_TUTOR_MODEL, tutor_profile: 'development', locale: 'en', qualification: false,
  launcher_sha256: hash(readFileSync('scripts/start-hermes-development.py')) };
const raw = `${JSON.stringify(pin, null, 2)}\n`;
const manifest = { schema: 'maestro-hermes-run-authorization-v1', status: 'ACTIVE',
  ...buildHermesSingleActivityPolicy(), remote_service: 'nous', qualification: false,
  approved_by: approvedBy.trim(),
  decision: `One bounded ${question} synthetic ${normalizePersona(persona).canonical}-persona lesson; separate Student and development Tutor roles; independent transcript/export review required; no qualification or automatic follow-up wave`,
  expires_at: new Date(Date.now() + 6 * 3600000).toISOString(),
  runtime_sha256: runtimeContractSha256(), harness_sha256: hermesLessonHarnessSha256(), candidate_source_sha256: hash(raw),
  cases: [{ question, persona: normalizePersona(persona).canonical, max_attempts: 1,
    cartridge_sha256: hash(readFileSync(CARTS[question])) }] };
validateHermesRequestedLimits(manifest);
mkdirSync(root); // Existing directory is an error, not a restart/overwrite.
writeFileSync(resolve(root, 'tutor-pin.json'), raw, { flag: 'wx' });
writeFileSync(resolve(root, 'authorization.json'), `${JSON.stringify(manifest, null, 2)}\n`, { flag: 'wx' });
console.log(JSON.stringify({ directory: relative(process.cwd(), root), runtime: manifest.runtime_sha256, cases: 1 }));
