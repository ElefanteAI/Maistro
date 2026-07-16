#!/usr/bin/env node

import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { runtimeContractSha256 } from '../lib/runtime-contract-hash.js';
import { behavioralCartridgeSha256 } from '../lib/behavioral-cartridge-hash.js';
import { discoverCartridgeEntries } from '../lib/cartridge-discovery.js';

const node = process.execPath;
const run = (script, args = []) => execFileSync(node, [script, ...args], {
  encoding: 'utf8', maxBuffer: 30 * 1024 * 1024,
});
const fixture = 'scripts/fixtures/cartridge-blueprint-example.json';
const target = 'data/cartridges/sec5/s5q01_blueprint_fixture.json';
assert.equal(fs.existsSync(target), false, 'synthetic fixture must never be inserted');

const readiness = JSON.parse(run('scripts/check-cartridge-onboarding.js', ['--from', fixture]));
assert.equal(readiness.status, 'READY_FOR_INSERTION');
assert.equal(readiness.release_status, 'PENDING_SOURCE_REVIEW_AND_L3_L4');
const cartridge = JSON.parse(run('scripts/build-cartridge.js', ['--from', fixture, '--dry-run']));
assert.equal(cartridge.question_id, 's5q01_blueprint_fixture');
const stagedCartridge = path.join(os.tmpdir(), `maestro-blueprint-${process.pid}.json`);
let pendingManifest;
try {
  fs.writeFileSync(stagedCartridge, `${JSON.stringify(cartridge)}\n`, { flag: 'wx' });
  pendingManifest = JSON.parse(run('scripts/register-cartridge-source.js', [
    '--cartridge', stagedCartridge, '--dry-run',
  ]));
} finally {
  fs.rmSync(stagedCartridge, { force: true });
}
assert.equal(pendingManifest.cartridges.s5q01_blueprint_fixture.solution_math.status, 'PENDING_REVIEW');
assert.match(run('scripts/insert-cartridge.js', ['--from', fixture, '--dry-run']), /no files written/);
assert.equal(fs.existsSync(target), false, 'dry-run wrote a cartridge');

const temporary = fs.mkdtempSync(path.join(os.tmpdir(), 'maestro-onboarding-'));
try {
  const prompt = path.join(temporary, 'prompt.md');
  const solution = path.join(temporary, 'solution.txt');
  const packet = path.join(temporary, 'packet.json');
  const draft = path.join(temporary, 'draft.json');
  fs.writeFileSync(prompt, '# Source\nPrompt marker: solve x + 2 = 5.\n');
  fs.writeFileSync(solution, 'Solution marker: subtract 2, so x = 3.\n');
  fs.writeFileSync(packet, run('scripts/extract-cartridge-sources.js', [
    '--prompt', prompt, '--prompt-locator', 'Prompt marker',
    '--solution', solution, '--solution-locator', 'Solution marker',
  ]));
  const sourcePacket = JSON.parse(fs.readFileSync(packet, 'utf8'));
  assert.equal(sourcePacket.review_status, 'UNREVIEWED_SOURCE_PACKET');
  fs.writeFileSync(draft, run('scripts/create-blueprint-from-source.js', [
    '--from', packet, '--id', 's5q99_draft', '--level', 'sec5', '--reviewed',
  ]));
  const blockedDraft = spawnSync(node, ['scripts/build-cartridge.js', '--from', draft, '--dry-run'], { encoding: 'utf8' });
  assert.notEqual(blockedDraft.status, 0, 'TODO blueprint unexpectedly compiled');
  assert.match(blockedDraft.stderr, /unresolved authoring placeholder/);

  const duplicateBlueprint = JSON.parse(fs.readFileSync(fixture, 'utf8'));
  duplicateBlueprint.question_id = 's3q01';
  const duplicatePath = path.join(temporary, 'duplicate.json');
  fs.writeFileSync(duplicatePath, JSON.stringify(duplicateBlueprint));
  const duplicate = spawnSync(node, ['scripts/check-cartridge-onboarding.js', '--from', duplicatePath], { encoding: 'utf8' });
  assert.notEqual(duplicate.status, 0, 'duplicate cartridge ID passed readiness');
  assert.match(duplicate.stderr, /already exists/);

  const behavioralArtifact = path.join(temporary, 'behavioral.json');
  const behavioralEntry = discoverCartridgeEntries().find(item => item.cartridge.question_id === 's3q01');
  fs.writeFileSync(behavioralArtifact, JSON.stringify({
    tutor_runtime_sha256: runtimeContractSha256(),
    cartridge_sha256: { s3q01: behavioralCartridgeSha256(behavioralEntry.source) },
    matrix: { total_runs: 1 },
    runs: [{
      cartridge_id: 's3q01', persona: 'challenger', locale: 'en', provider: 'deepseek',
      completed: true, survey: { verdict: 'pass' },
    }],
  }));
  const behavioralManifest = JSON.parse(run('scripts/register-behavioral-evidence.js', [
    '--level', 'l3', '--artifact', behavioralArtifact, '--dry-run',
  ]));
  assert.equal(behavioralManifest.cartridges.s3q01.status, 'PASS');
  assert.match(behavioralManifest.cartridges.s3q01.runtime_sha256, /^[a-f0-9]{64}$/);
  const certificationPlan = JSON.parse(run('scripts/certification-queue.js'));
  assert.match(certificationPlan.runtime_sha256, /^[a-f0-9]{64}$/);
  assert.equal(certificationPlan.certified + certificationPlan.pending, 47);
  assert.ok(certificationPlan.required_runs >= certificationPlan.pending);

  const frenchEntry = discoverCartridgeEntries().find(item => item.cartridge.question_id === 's3q01');
  const frenchEvidence = path.join(temporary, 'french-review.json');
  fs.writeFileSync(frenchEvidence, JSON.stringify({
    schema_version: 1,
    cartridge_id: 's3q01',
    behavioral_sha256: behavioralCartridgeSha256(frenchEntry.cartridge),
    reviewer: 'CI Fixture',
    reviewed_on: '2026-07-14',
    decision: 'APPROVED',
    reviewed_paths: Object.keys(frenchEntry.cartridge.i18n.translation_provenance),
  }));
  const frenchPreview = JSON.parse(run('scripts/register-french-review.js', [
    '--cartridge', 's3q01', '--evidence', frenchEvidence, '--dry-run', '--allow-test-evidence',
  ]));
  assert.equal(frenchPreview.i18n.fr_complete, true);
  assert.ok(Object.values(frenchPreview.i18n.translation_provenance).every(record => record.reviewed));
} finally {
  fs.rmSync(temporary, { recursive: true, force: true });
}

console.log('CARTRIDGE ONBOARDING: GREEN (extract, draft block, build, readiness, L0/L3/French registration, certification plans, dry-run, collision)');
