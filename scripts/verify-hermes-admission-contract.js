/**
 * Bounded integration test for admission-contract consistency (r1 lesson,
 * 2026-10-11 rehearsal): the manifest produced by the repository's own
 * single-activity policy builder must satisfy, unchanged, every consumer of
 * that manifest — the claimer/launcher validator (validateHermesRequestedLimits,
 * also run by scripts/start-hermes-development.py) and the server admission
 * gate (createSyntheticDevelopmentAdmission). Before this test the standard
 * chain could stay green while the admission gate demanded a legacy manifest
 * contract no authorized manifest could satisfy.
 *
 * The positive fixture is derived from the real builder and the real pinned
 * model constants — never hand-typed — so producer/consumer drift (purpose,
 * data_scope form, model pin) fails here even when each component's own
 * unit fixture still passes.
 */
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createSyntheticDevelopmentAdmission } from '../lib/synthetic-development-admission.js';
import { HERMES_STUDENT_MODEL, HERMES_DEVELOPMENT_TUTOR_MODEL } from '../lib/development-model-roles.js';
import {
  buildHermesSingleActivityPolicy,
  validateHermesRequestedLimits,
  HERMES_MODEL,
  HERMES_PROVIDER,
} from './hermes-config.mjs';

const root = mkdtempSync(join(tmpdir(), 'maestro-admission-contract-'));
const dir = 'data/benchmarks/bank-recordings/test';
mkdirSync(join(root, dir), { recursive: true });
const file = `${dir}/authorization.json`;
const runtime = 'a'.repeat(64), cartridge = 'b'.repeat(64), harness = 'c'.repeat(64), candidate = 'd'.repeat(64);

// Assemble the manifest exactly the way the authorized rehearsal workflow
// does: the builder owns purpose/data_scope/requested_limits; the operator
// adds identity, expiry, approval and the one approved case.
const manifest = {
  schema: 'maestro-hermes-run-authorization-v1',
  status: 'ACTIVE',
  ...buildHermesSingleActivityPolicy(),
  remote_service: HERMES_PROVIDER,
  qualification: false,
  approved_by: 'integration-test: admission-contract consistency',
  decision: 'One bounded synthetic single-activity lesson for the admission-contract integration test.',
  expires_at: '2099-01-01',
  runtime_sha256: runtime,
  harness_sha256: harness,
  candidate_source_sha256: candidate,
  cases: [{ question: 'arbitrary-q', persona: 'normal', max_attempts: 1, cartridge_sha256: cartridge }],
};
const raw = JSON.stringify(manifest);
const hash = createHash('sha256').update(raw).digest('hex');
const claim = { id: 'claim1', question: 'arbitrary-q', persona: 'normal', attempt: 1, max_attempts: 1,
  claimed_at: '2026-01-01T00:00:00.000Z', output_file: `${dir}/lesson.json`, process_id: 1 };
const baseRecord = { schema: 'maestro-hermes-lesson-v2', session_id: 'hermes-contract-test', cartridge_id: 'arbitrary-q',
  question_id: 'arbitrary-q', persona: 'normal', locale: 'en', candidate_pin: { tutor_profile: 'development' },
  runtime: { expected_sha256: runtime }, cartridge: { sha256: cartridge },
  learner_generator: { engine: 'hermes', provider: 'nous', model: HERMES_STUDENT_MODEL, saw_solution: false, scripted_replies: false },
  run_authorization: { manifest_sha256: hash, claim }, messages: [], turns: [] };
const saveRecord = record => writeFileSync(join(root, claim.output_file), JSON.stringify(record));
const writeLedger = () => writeFileSync(join(root, `${file}.claims.json`),
  JSON.stringify({ schema: 'maestro-hermes-run-claims-v1', manifest_sha256: hash, claims: [claim] }));
const input = { authenticated: true, sessionId: baseRecord.session_id, cartridgeId: baseRecord.cartridge_id, cartridgeSha256: cartridge };
let checks = 0;
const mustThrow = (fn, pattern, label) => { assert.throws(fn, pattern, label); checks++; };
try {
  // Producer side: the claimer and the Python launcher both accept the built manifest.
  validateHermesRequestedLimits(manifest); checks++;
  assert.equal(manifest.purpose, 'single_activity_validation', 'launcher contract: purpose'); checks++;
  assert.equal(manifest.remote_service, 'nous', 'launcher contract: remote_service'); checks++;
  assert.equal(manifest.qualification, false, 'launcher contract: qualification'); checks++;
  assert.equal(manifest.requested_limits.model, HERMES_STUDENT_MODEL, 'builder pins the shared student model'); checks++;
  assert.equal(HERMES_MODEL, HERMES_STUDENT_MODEL, 'harness model identity equals the shared student pin'); checks++;
  assert.notEqual(HERMES_DEVELOPMENT_TUTOR_MODEL, HERMES_STUDENT_MODEL, 'student and tutor pins stay distinct'); checks++;

  // Consumer side: the server admission gate accepts the same manifest and its
  // bound claim/record, and mints the start capability (the exact r1 boundary).
  writeFileSync(join(root, file), raw);
  writeLedger();
  saveRecord(baseRecord);
  const gate = createSyntheticDevelopmentAdmission({ root, manifestPath: file, runtimeSha256: runtime });
  gate.start(input); checks++;

  // Model-pin drift: a record generated under a stale pin must be refused by
  // the admission gate even though the manifest itself is valid.
  saveRecord({ ...baseRecord, learner_generator: { ...baseRecord.learner_generator, model: 'upstage/solar-pro4:free' } });
  mustThrow(() => createSyntheticDevelopmentAdmission({ root, manifestPath: file, runtimeSha256: runtime })
    .start(input), /not_synthetic_actor/, 'stale student pin is rejected');

  // r1 failure class: the legacy manifest contract must be refused by BOTH the
  // claimer/launcher validator and the admission gate, never by only one side.
  const legacyManifest = { ...manifest, purpose: 'diagnostic', data_scope: 'synthetic_cartridge_context' };
  mustThrow(() => validateHermesRequestedLimits(legacyManifest), /unsupported Hermes run authorization purpose|requested limits/,
    'legacy purpose is refused by the claimer validator');
  const legacyFile = `${dir}/legacy-authorization.json`;
  writeFileSync(join(root, legacyFile), JSON.stringify(legacyManifest));
  mustThrow(() => createSyntheticDevelopmentAdmission({ root, manifestPath: legacyFile, runtimeSha256: runtime }),
    /unapproved_scope/, 'legacy manifest contract is refused by the admission gate');

  // Undisclosed transfer scope: a structured data_scope whose contents differ
  // from the disclosed scope is refused by the claimer validator.
  const widenedManifest = { ...manifest,
    data_scope: { sends: [...manifest.data_scope.sends, 'private solution or concept graph'], excludes: manifest.data_scope.excludes } };
  mustThrow(() => validateHermesRequestedLimits(widenedManifest), /data_scope\.sends/,
    'undisclosed sends scope is refused by the claimer validator');

  console.log(`HERMES ADMISSION CONTRACT: GREEN (${checks} checks; builder, claimer validator and admission gate agree; no real provider invoked)`);
} finally { rmSync(root, { recursive: true, force: true }); }
