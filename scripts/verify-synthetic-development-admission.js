import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createSyntheticDevelopmentAdmission } from '../lib/synthetic-development-admission.js';

const root = mkdtempSync(join(tmpdir(), 'maestro-synthetic-admission-'));
const dir = 'data/benchmarks/bank-recordings/test';
mkdirSync(join(root, dir), { recursive: true });
const file = `${dir}/authorization.json`;
const runtime = 'a'.repeat(64), cartridge = 'b'.repeat(64);
const manifest = { schema: 'maestro-hermes-run-authorization-v1', status: 'ACTIVE', purpose: 'single_activity_validation',
  data_scope: { sends: ['public problem text'], excludes: ['answer key'] }, remote_service: 'nous', qualification: false,
  runtime_sha256: runtime, expires_at: '2099-01-01',
  cases: [{ question: 'arbitrary-q', persona: 'normal', max_attempts: 1, cartridge_sha256: cartridge }] };
const legacyManifest = { ...manifest, purpose: 'diagnostic', data_scope: 'synthetic_cartridge_context' };
const raw = JSON.stringify(manifest), hash = createHash('sha256').update(raw).digest('hex');
const claim = { id: 'claim1', question: 'arbitrary-q', persona: 'normal', attempt: 1, output_file: `${dir}/lesson.json` };
const record = { schema: 'maestro-hermes-lesson-v2', session_id: 'hermes-synthetic-test', cartridge_id: 'arbitrary-q',
  question_id: 'arbitrary-q', persona: 'normal', locale: 'en', candidate_pin: { tutor_profile: 'development' },
  runtime: { expected_sha256: runtime }, cartridge: { sha256: cartridge },
  learner_generator: { engine: 'hermes', provider: 'nous', model: 'stepfun/step-5-preview:free', saw_solution: false, scripted_replies: false },
  run_authorization: { manifest_sha256: hash, claim }, messages: [], turns: [] };
const save = () => writeFileSync(join(root, claim.output_file), JSON.stringify(record));
writeFileSync(join(root, file), raw);
writeFileSync(join(root, `${file}.claims.json`), JSON.stringify({ schema: 'maestro-hermes-run-claims-v1', manifest_sha256: hash, claims: [claim] }));
save();
const create = () => createSyntheticDevelopmentAdmission({ root, manifestPath: file, runtimeSha256: runtime });
const input = { authenticated: true, sessionId: record.session_id, cartridgeId: record.cartridge_id, cartridgeSha256: cartridge };
let checks = 0, outbound = 0;
const denied = (fn, pattern) => { assert.throws(fn, pattern); assert.equal(outbound, 0); checks++; };
try {
  const legacyFile = `${dir}/legacy-authorization.json`;
  writeFileSync(join(root, legacyFile), JSON.stringify(legacyManifest));
  assert.throws(() => createSyntheticDevelopmentAdmission({ root, manifestPath: legacyFile, runtimeSha256: runtime }),
    /unapproved_scope/);
  checks++;
  denied(() => create().start({ ...input, authenticated: false }), /ordinary_session/);
  denied(() => create().start({ ...input, sessionId: 'real-student-record' }), /ordinary_session/);
  denied(() => create().start({ ...input, studentId: 'student-123' }), /ordinary_session/);
  denied(() => create().start({ ...input, resume: true }), /not_fresh/);
  denied(() => create().start({ ...input, existingSession: true }), /not_fresh/);
  denied(() => create().start({ ...input, cartridgeSha256: 'changed' }), /cartridge_changed/);
  denied(() => create().start({ ...input, cartridgeId: 'unrelated-q' }), /unclaimed_session/);
  const gate = create(); gate.start(input); checks++;
  record.messages = [{ role: 'tutor', content: 'Which quantity?' }, { role: 'learner', content: 'The remaining amount.' }];
  record.turns = [{ submitted_message: 'The remaining amount.', learner_generation: { ok: true, text: 'The remaining amount.' } }]; save();
  const turn = { ...input, message: 'The remaining amount.', history: [{ role: 'assistant', content: 'Which quantity?' }] };
  denied(() => create().turn(turn), /not_started_here/);
  denied(() => gate.turn({ ...turn, message: 'Private user text' }), /unbound_student_message/);
  denied(() => gate.turn({ ...turn, history: [{ role: 'assistant', content: 'Private history' }] }), /foreign_or_changed_history/);
  denied(() => gate.assert({}), /capability/);
  const cap = gate.turn(turn); gate.assert(cap); outbound++; assert.equal(outbound, 1); checks++;
  gate.finish(cap); assert.throws(() => gate.assert(cap), /capability/); checks++;
  const next = gate.turn(turn); writeFileSync(join(root, file), `${raw} `);
  assert.throws(() => gate.assert(next), /manifest_changed/); checks++;
  console.log(`SYNTHETIC DEVELOPMENT ADMISSION: GREEN (${checks} checks; no real provider invoked)`);
} finally { rmSync(root, { recursive: true, force: true }); }
