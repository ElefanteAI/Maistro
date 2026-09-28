import { mkdirSync, writeFileSync, readFileSync } from 'node:fs';
import { resolve, relative } from 'node:path';
import { createHash } from 'node:crypto';
import { runtimeContractSha256 } from '../lib/runtime-contract-hash.js';
import { hermesLessonHarnessSha256 } from './hermes-lesson.mjs';
import { CARTS, normalizePersona } from './hermes-config.mjs';

// Explicit one-case wave. Never extends an existing immutable authorization.
const [name, question, persona] = process.argv.slice(2);
if (!/^[a-z0-9-]+$/.test(name || '') || !CARTS[question] || !normalizePersona(persona)) throw new Error('Expected new-run-name question persona');
const root = resolve('data/benchmarks/bank-recordings', name);
mkdirSync(root); // Existing directory is an error, not a restart/overwrite.
const hash = value => createHash('sha256').update(value).digest('hex');
const pin = { schema: 'maestro-development-tutor-v1', provider: 'hermes_dev', remote_service: 'nous',
  model: 'upstage/solar-pro4:free', tutor_profile: 'development', locale: 'en', qualification: false,
  launcher_sha256: hash(readFileSync('scripts/start-hermes-development.py')) };
const raw = `${JSON.stringify(pin, null, 2)}\n`;
writeFileSync(resolve(root, 'tutor-pin.json'), raw, { flag: 'wx' });
const manifest = { schema: 'maestro-hermes-run-authorization-v1', status: 'ACTIVE', purpose: 'diagnostic',
  data_scope: 'synthetic_cartridge_context', remote_service: 'nous', qualification: false,
  approved_by: 'user; current-work Remote development authorization 2026-09-21',
  decision: 'Bounded synthetic development diagnostic; independent transcript/export review required; no qualification or automatic follow-up wave',
  expires_at: new Date(Date.now() + 6 * 3600000).toISOString(),
  runtime_sha256: runtimeContractSha256(), harness_sha256: hermesLessonHarnessSha256(), candidate_source_sha256: hash(raw),
  cases: [{ question, persona: normalizePersona(persona).canonical, max_attempts: 1,
    cartridge_sha256: hash(readFileSync(CARTS[question])) }] };
writeFileSync(resolve(root, 'authorization.json'), `${JSON.stringify(manifest, null, 2)}\n`, { flag: 'wx' });
console.log(JSON.stringify({ directory: relative(process.cwd(), root), runtime: manifest.runtime_sha256, cases: 1 }));
