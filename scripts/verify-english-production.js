#!/usr/bin/env node

import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import fs from 'node:fs';

import {
  sourceResultsMatchCorpusInteractions,
  validateCorpus,
} from '../lib/local-model-benchmark.js';
import { runtimeContractSha256 } from '../lib/runtime-contract-hash.js';

const CERTIFICATION_PATH = 'docs/generated/cartridge-certification.json';
const CANDIDATES_PATH = 'data/benchmarks/local-model-candidates.json';
const CORPUS_PATH = 'data/benchmarks/local-tutor-corpus.json';
const FULL_ARTIFACT_ROLE = 'desktop_ollama_prefilter';
const REASSESSMENT_ARTIFACT_ROLE = 'desktop_ollama_prefilter_reassessment';

function sha256(path) {
  return createHash('sha256').update(fs.readFileSync(path)).digest('hex');
}

function readJson(path) {
  assert.ok(fs.existsSync(path), `${path} is missing`);
  return JSON.parse(fs.readFileSync(path, 'utf8'));
}

const certification = readJson(CERTIFICATION_PATH);
const candidates = readJson(CANDIDATES_PATH);
const corpus = readJson(CORPUS_PATH);
const corpusValidation = validateCorpus(corpus);
const rows = certification.cartridges || [];
const total = certification.summary?.cartridges;

assert.ok(total > 0, 'English production gate requires a non-empty cartridge bank');
assert.equal(rows.length, total, 'certification registry cartridge count is stale');
assert.ok(rows.every(row => row.l0?.status?.startsWith('PASS')), 'English production gate requires L0 source clearance for every cartridge');
assert.ok(rows.every(row => row.l1?.status === 'PASS'), 'English production gate requires L1 executable evidence for every cartridge');
assert.ok(rows.every(row => row.l2?.status === 'PASS'), 'English production gate requires L2 deterministic replay for every cartridge');
assert.equal(certification.summary?.l3_failed, 0, 'English production gate has a current L3 behavioral failure');
assert.equal(certification.summary?.l4_failed, 0, 'English production gate has a current L4 behavioral failure');

const lead = candidates.lead_candidate;
const evidence = lead?.desktop_evidence;
const currentRuntimeHash = runtimeContractSha256();
assert.equal(lead?.ollama_model, 'gemma3n:e2b', 'English production gate requires Gemma 3n E2B as the recommended local model');
assert.equal(lead?.status, 'DESKTOP_PRODUCTION_OPTION', 'recommended local model is not desktop-production qualified');
assert.equal(lead?.recommended_local_default, true, 'qualified local model is not the new-install default');
assert.equal(lead?.desktop_selection_eligible, true, 'recommended local model is not desktop-selection eligible');
assert.equal(evidence?.core_gate, 'PASS', 'desktop model core gate is not green');
assert.equal(evidence?.interactions, 300, 'desktop model evidence must cover the fixed 300-interaction corpus');
assert.equal(evidence?.runtime_sha256, currentRuntimeHash, 'desktop model evidence is stale for the current tutoring runtime');
assert.equal(evidence?.corpus_sha256, sha256(CORPUS_PATH), 'desktop model evidence is stale for the fixed corpus');
assert.ok(evidence?.model_contract_fallback_rate <= 0.10, 'desktop model fallback rate exceeds the 10% production bound');
assert.match(evidence?.artifact_sha256 || '', /^[a-f0-9]{64}$/, 'desktop model artifact hash is missing or invalid');

assert.equal(corpus.schema_version, 'maestro-local-tutor-corpus-v1');
assert.equal(corpusValidation.pass, true, corpusValidation.issues.join(', '));
assert.equal(
  corpus.scenarios?.reduce((count, scenario) => count + (scenario.interactions?.length || 0), 0),
  300,
  'fixed local-model corpus must contain 300 interactions',
);

assert.ok(typeof evidence?.artifact === 'string' && evidence.artifact, 'desktop model artifact path is missing');
assert.match(
  evidence.artifact,
  /^data\/benchmarks\/release-evidence\/[A-Za-z0-9._-]+\.json$/,
  'desktop model artifact must be preserved under data/benchmarks/release-evidence',
);
assert.ok(fs.existsSync(evidence.artifact), `desktop model artifact is unavailable: ${evidence.artifact}`);
assert.equal(sha256(evidence.artifact), evidence.artifact_sha256, 'desktop model artifact hash changed');
const artifact = readJson(evidence.artifact);
assert.ok(
  [FULL_ARTIFACT_ROLE, REASSESSMENT_ARTIFACT_ROLE].includes(artifact.role),
  'desktop model artifact is neither a full desktop run nor a reassessment of one',
);
assert.equal(artifact.candidate?.model, lead.ollama_model, 'desktop model artifact used a different model');
assert.equal(artifact.candidate?.provider, 'ollama', 'desktop model artifact used a different provider');
assert.equal(artifact.inputs?.git_dirty, false, 'desktop model artifact was generated from a dirty checkout');
assert.equal(artifact.inputs?.runtime_sha256, evidence.runtime_sha256, 'desktop model artifact runtime proof differs');
assert.equal(artifact.inputs?.corpus_sha256, evidence.corpus_sha256, 'desktop model artifact corpus proof differs');
assert.equal(artifact.results?.length, evidence.interactions, 'desktop model artifact result count differs');
assert.equal(artifact.summary?.interactions_completed, evidence.interactions, 'desktop model artifact interaction count differs');
assert.equal(artifact.summary?.core_gate?.pass, true, 'desktop model artifact core gate failed');
assert.equal(artifact.summary?.desktop_selection_eligible, true, 'desktop model artifact is not desktop eligible');
assert.equal(
  artifact.summary?.quality?.model_contract_fallback_rate,
  evidence.model_contract_fallback_rate,
  'desktop model artifact fallback rate differs',
);
assert.equal(
  artifact.summary?.latency?.p95_ms,
  evidence.p95_latency_ms,
  'desktop model artifact p95 latency differs',
);

if (artifact.role === REASSESSMENT_ARTIFACT_ROLE) {
  const sourcePath = artifact.inputs?.source_artifact_path;
  assert.match(
    sourcePath || '',
    /^data\/benchmarks\/release-evidence\/[A-Za-z0-9._-]+\.json$/,
    'desktop reassessment source must be preserved under data/benchmarks/release-evidence',
  );
  assert.ok(fs.existsSync(sourcePath), `desktop reassessment source is unavailable: ${sourcePath}`);
  assert.equal(sha256(sourcePath), artifact.inputs?.source_artifact_sha256, 'desktop reassessment source hash changed');
  assert.ok(
    ['exact_hash', 'semantic_interactions'].includes(artifact.inputs?.source_corpus_compatibility),
    'desktop reassessment corpus compatibility is invalid',
  );
  assert.deepEqual(artifact.inputs?.replayed_interaction_ids, [], 'desktop reassessment must not replay model interactions');
  assert.equal(artifact.inputs?.reused_interactions, evidence.interactions, 'desktop reassessment did not reuse every interaction');

  const source = readJson(sourcePath);
  assert.equal(source.role, FULL_ARTIFACT_ROLE, 'desktop reassessment source is not a full desktop run');
  assert.equal(source.candidate?.model, lead.ollama_model, 'desktop reassessment source used a different model');
  assert.equal(source.inputs?.git_dirty, false, 'desktop reassessment source was generated from a dirty checkout');
  assert.equal(source.inputs?.runtime_sha256, artifact.inputs?.source_runtime_sha256, 'desktop reassessment source runtime differs');
  if (artifact.inputs.source_corpus_compatibility === 'exact_hash') {
    assert.equal(source.inputs?.corpus_sha256, artifact.inputs?.corpus_sha256, 'desktop reassessment source corpus differs');
  } else {
    assert.equal(
      sourceResultsMatchCorpusInteractions(corpusValidation.interactions, source.results),
      true,
      'desktop reassessment source interactions differ from the current corpus',
    );
  }
  assert.equal(source.results?.length, evidence.interactions, 'desktop reassessment source result count differs');
  assert.ok(
    artifact.results.every(row => (
      row.replayed === false
      && row.generation_runtime_sha256 === artifact.inputs.source_runtime_sha256
      && row.assessment_runtime_sha256 === artifact.inputs.runtime_sha256
    )),
    'desktop reassessment result provenance is invalid',
  );
}

console.log(
  `ENGLISH PRODUCTION: GREEN (${total}/${total} L0-L2; Gemma 3n E2B ${evidence.interactions}/`
  + `${evidence.interactions}; no current L3/L4 failures)`,
);
