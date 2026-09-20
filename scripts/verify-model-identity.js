#!/usr/bin/env node
/**
 * Model identity guard — one unambiguous shipped local model.
 *
 * Why this exists: a pilot model (`gemma4:e2b-it-qat`) was promoted into the
 * shipping plane (`data/providers/llm.json` default, the Windows runtime
 * manifest, `.env.example`, installer verifiers and user docs) while **zero**
 * release-evidence artifacts existed for it and the 300-interaction desktop
 * corpus had never been run on it. The release gate still required
 * `gemma3n:e2b`. Result: docs and config disagreed about what MAESTRO actually
 * ships, which is unsafe before any handoff.
 *
 * The rule this enforces: normal production verification requires the shipping
 * plane to name the qualified model with real evidence. An explicit
 * `--allow-candidate-preparation` check may instead admit the blocked candidate
 * into both runtime configuration planes so current-hash evidence can be
 * collected. That mode is never a delivery or publication check.
 *
 * This guard is model-agnostic: it reads the expected model from the release
 * gate rather than hardcoding a name, so promoting a new model is a matter of
 * qualifying it, not editing this file.
 */
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const read = p => readFileSync(join(root, p), 'utf8');
const readJson = p => JSON.parse(read(p));
const allowCandidatePreparation = process.argv.includes('--allow-candidate-preparation');

// 1. The qualified model is whatever the English production release gate demands.
const gate = read('scripts/verify-english-production.js');
const gateMatch = gate.match(/ollama_model,\s*'([^']+)'/);
assert.ok(gateMatch, 'cannot determine the qualified model from verify-english-production.js');
const QUALIFIED = gateMatch[1];

const demo = readJson('data/benchmarks/demo-candidate.json');
const candidate = demo.candidate;
const qualification = candidate.qualification;

// 2. Shipping plane must name exactly that model.
const llm = readJson('data/providers/llm.json');
const ollama = llm.providers.find(p => p.id === 'ollama');
const manifest = readJson('installer/windows/runtime-manifest.json');
assert.equal(ollama.defaults.model, manifest.model.name,
  `runtime model planes are mixed: llm.json=${ollama.defaults.model}, Windows manifest=${manifest.model.name}`);

const expectedRuntimeModel = allowCandidatePreparation ? candidate.ollama_model : QUALIFIED;
assert.equal(ollama.defaults.model, expectedRuntimeModel,
  allowCandidatePreparation
    ? `candidate preparation requires ${candidate.ollama_model}, found ${ollama.defaults.model}`
    : `llm.json default (${ollama.defaults.model}) is not the qualified model (${QUALIFIED})`);
assert.ok(ollama.models.some(m => m.id === expectedRuntimeModel),
  `runtime model ${expectedRuntimeModel} is not selectable in llm.json`);

if (allowCandidatePreparation) {
  assert.notEqual(candidate.ollama_model, QUALIFIED,
    'candidate-preparation mode is only for an unpromoted model');
  assert.equal(qualification.status, 'IN_DEVELOPMENT',
    'candidate preparation requires qualification.status=IN_DEVELOPMENT');
  assert.equal(qualification.blocks_publishing, true,
    'candidate preparation must retain blocks_publishing:true');
  assert.equal(manifest.model.expected_digest, candidate.pin.digest_sha256,
    'prepared Windows runtime model digest differs from the candidate pin');
  assert.equal(manifest.model.estimated_download_bytes, candidate.pin.size_bytes,
    'prepared Windows runtime model size differs from the candidate pin');
}

const candidates = readJson('data/benchmarks/local-model-candidates.json');
assert.equal(candidates.lead_candidate.ollama_model, QUALIFIED,
  `lead candidate is ${candidates.lead_candidate.ollama_model}, not the qualified model ${QUALIFIED}`);

// 3. The shipped model must carry real desktop evidence, not a placeholder.
const evidence = candidates.lead_candidate.desktop_evidence || {};
assert.notEqual(evidence.core_gate, 'NOT_RUN',
  `shipped model ${QUALIFIED} has core_gate NOT_RUN — an unqualified model must not be the default`);
assert.ok(Number(evidence.interactions) > 0,
  `shipped model ${QUALIFIED} records ${evidence.interactions} benchmark interactions`);

// 4. A shipped model must have at least one preserved release artifact.
const artifacts = readdirSync(join(root, 'data/benchmarks/release-evidence')).filter(f => f.endsWith('.json'));
const slug = QUALIFIED.replace(/[:.]/g, '-');
assert.ok(artifacts.some(f => f.startsWith(slug)),
  `no release-evidence artifact for shipped model ${QUALIFIED} (found: ${[...new Set(artifacts.map(f => f.split('_')[0]))].join(', ')})`);

// 5. Product-facing docs must not name a different local model as the default.
// The development log is exempt: it records history, including retired pilots.
const PRODUCT_DOCS = [
  'README.md',
  'docs/user/installation.md',
  'docs/user/windows-first-run.md',
  'docs/technical/api.md',
  'docs/technical/llm-primary-delivery.md',
  '.env.example',
];
const retiredModels = (demo.retired_from_candidate_testing || [])
  .map(row => row.ollama_model)
  .filter(model => typeof model === 'string' && model && model !== QUALIFIED);
const otherModels = [...new Set([...retiredModels, 'qwen3.5:4b'])];
const OTHER_MODEL = otherModels.length
  ? new RegExp(otherModels.map(model => model.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|'), 'g')
  : null;
for (const doc of PRODUCT_DOCS) {
  const text = read(doc);
  const stray = OTHER_MODEL ? (text.match(OTHER_MODEL) || []) : [];
  assert.equal(stray.length, 0,
    `${doc} names a non-shipped local model (${[...new Set(stray)].join(', ')}) — product docs must describe only ${QUALIFIED}`);
}

if (allowCandidatePreparation) {
  console.log(`MODEL IDENTITY: GREEN (prepared=${candidate.ollama_model}; qualified production record=${QUALIFIED}; publishing blocked)`);
} else {
  console.log(`MODEL IDENTITY: GREEN (shipped = qualified = ${QUALIFIED}; ${PRODUCT_DOCS.length} product docs consistent)`);
}
