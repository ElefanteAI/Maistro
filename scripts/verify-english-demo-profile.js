#!/usr/bin/env node

import assert from 'node:assert/strict';
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { summarizeModelRun, validateCorpus } from '../lib/local-model-benchmark.js';
import { assertEnglishDemoProjection } from './local-model-corpus.js';

const full = JSON.parse(fs.readFileSync('data/benchmarks/local-tutor-corpus.json', 'utf8'));
const english = JSON.parse(fs.readFileSync('data/benchmarks/local-tutor-corpus-en.json', 'utf8'));
const fullEnglish = full.scenarios.flatMap(scenario => scenario.interactions).filter(row => row.locale === 'en');
const englishRows = english.scenarios.flatMap(scenario => scenario.interactions);

assert.equal(validateCorpus(full).pass, true, 'default bilingual corpus must remain valid');
const validation = validateCorpus(english, 'english_demo');
assert.equal(validation.pass, true, validation.issues.join(', '));
assert.equal(validateCorpus(english).pass, false, 'English corpus must not pass the default bilingual profile');
assert.deepEqual(englishRows, fullEnglish, 'English demo rows must preserve the parent corpus interaction semantics exactly');
const parentRendered = fs.readFileSync('data/benchmarks/local-tutor-corpus.json', 'utf8');
assertEnglishDemoProjection(english, full, parentRendered);

const passingResults = englishRows.map(row => ({ ...row, latency_ms: 1, model_involved: true }));
assert.equal(summarizeModelRun({ corpus: english, results: passingResults, profile: 'english_demo' }).core_gate.pass, true);
const frInjected = structuredClone(english);
frInjected.scenarios[0].interactions[0].locale = 'fr';
assert.equal(validateCorpus(frInjected, 'english_demo').pass, false, 'French row must fail English profile');
const missing = structuredClone(english);
missing.scenarios[0].interactions.pop();
assert.equal(validateCorpus(missing, 'english_demo').pass, false, 'missing English row must fail English profile');
const sourceMismatch = structuredClone(english);
sourceMismatch.sources.parent_corpus_sha256 = '0'.repeat(64);
assert.throws(() => assertEnglishDemoProjection(sourceMismatch, full, parentRendered), /parent hash/,
  'source mismatch must fail benchmark admission');
const changedRow = structuredClone(english);
changedRow.scenarios[0].interactions[0].message = 'altered';
assert.throws(() => assertEnglishDemoProjection(changedRow, full, parentRendered), /interactions differ/,
  'changed English row must fail benchmark admission');
const thresholdFailure = summarizeModelRun({
  corpus: english,
  results: passingResults.map((row, index) => index ? row : { ...row, runtime_error: true }),
  profile: 'english_demo',
});
assert.equal(thresholdFailure.core_gate.pass, false, 'runtime-error threshold must remain fail-closed');
const duplicateResultFailure = summarizeModelRun({
  corpus: english,
  results: [...passingResults.slice(0, -1), passingResults[0]],
  profile: 'english_demo',
});
assert.equal(duplicateResultFailure.core_gate.pass, false, 'duplicate result ID must fail closed');

// Reassessment is zero-inference, but its source settings must still be
// provenance-compatible with the English candidate.
const reuseDir = mkdtempSync(join(tmpdir(), 'maestro-en-profile-'));
try {
  const source = {
    schema_version: 'maestro-local-model-comparison-v1',
    candidate: { model: 'gemma4:e2b-it-qat' },
    inputs: {
      corpus_sha256: (await import('node:crypto')).createHash('sha256').update(fs.readFileSync('data/benchmarks/local-tutor-corpus-en.json')).digest('hex'),
      qualification_profile: 'english_demo', effective_reasoning_effort: 'high', effective_tutor_profile: 'local',
    },
    results: englishRows,
  };
  const sourcePath = join(reuseDir, 'wrong-settings.json');
  writeFileSync(sourcePath, JSON.stringify(source));
  const assertReuseRejected = file => assert.throws(() => execFileSync(process.execPath, [
    'scripts/benchmark-local-model.js', '--dry-run', '--reuse-artifact', file,
    '--reassess-only', '--corpus', 'data/benchmarks/local-tutor-corpus-en.json',
    '--qualification-profile', 'english_demo', '--model', 'gemma4:e2b-it-qat',
    '--reasoning-effort', 'none', '--tutor-profile', 'local', '--skip-inventory',
  ], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }), /reasoning setting mismatch/);
  assertReuseRejected(sourcePath);
  delete source.inputs.effective_reasoning_effort;
  const missingSettingsPath = join(reuseDir, 'missing-settings.json');
  writeFileSync(missingSettingsPath, JSON.stringify(source));
  assertReuseRejected(missingSettingsPath);
} finally {
  rmSync(reuseDir, { recursive: true, force: true });
}

console.log('ENGLISH DEMO PROFILE: GREEN (150 inherited EN rows; default bilingual compatibility and fail-closed negatives verified)');
