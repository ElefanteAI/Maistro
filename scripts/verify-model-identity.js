#!/usr/bin/env node
/** Require the pinned demo candidate to be the one model in the runtime planes. */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const read = path => readFileSync(join(root, path), 'utf8');
const readJson = path => JSON.parse(read(path));
const allowCandidatePreparation = process.argv.includes('--allow-candidate-preparation');
const requireQualified = process.argv.includes('--require-qualified');
assert.ok(!(allowCandidatePreparation && requireQualified),
  'choose candidate preparation or required qualification, not both');
const demo = readJson('data/benchmarks/demo-candidate.json');
const candidate = demo.candidate;
const qualification = candidate.qualification;
const candidateModel = candidate.ollama_model;
assert.ok(typeof candidateModel === 'string' && candidateModel,
  'demo candidate contract must pin a model identity');

// Reuse the candidate authority so model identity cannot claim qualification
// while its exact corpus, runtime, artifacts, or assessed lessons are missing.
try {
  execFileSync(process.execPath, [join(root, 'scripts/verify-demo-candidate.js'),
    ...(requireQualified ? ['--require-qualified'] : [])], { cwd: root, encoding: 'utf8' });
} catch (error) {
  if (error.stdout) process.stdout.write(error.stdout);
  if (error.stderr) process.stderr.write(error.stderr);
  process.exit(error.status || 1);
}

const llm = readJson('data/providers/llm.json');
const ollama = llm.providers.find(provider => provider.id === 'ollama');
assert.ok(ollama?.defaults && Array.isArray(ollama.models), 'Ollama runtime configuration is incomplete');
const manifest = readJson('installer/windows/runtime-manifest.json');
assert.equal(ollama.defaults.model, manifest.model.name,
  `runtime model planes are mixed: llm.json=${ollama.defaults.model}, Windows manifest=${manifest.model.name}`);
assert.equal(ollama.defaults.model, candidateModel,
  `runtime model (${ollama.defaults.model}) is not the pinned demo candidate (${candidateModel})`);
assert.ok(ollama.models.some(model => model.id === candidateModel),
  `runtime model ${candidateModel} is not selectable in llm.json`);

if (allowCandidatePreparation) {
  assert.equal(qualification.status, 'IN_DEVELOPMENT',
    'candidate preparation requires qualification.status=IN_DEVELOPMENT');
  assert.equal(qualification.blocks_publishing, true,
    'candidate preparation must retain blocks_publishing:true');
  assert.equal(manifest.model.expected_digest, candidate.pin.digest_sha256,
    'prepared Windows runtime model digest differs from the candidate pin');
  assert.equal(manifest.model.estimated_download_bytes, candidate.pin.size_bytes,
    'prepared Windows runtime model size differs from the candidate pin');
  console.log(`MODEL IDENTITY: GREEN (prepared=${candidateModel}; qualification remains blocked)`);
} else if (requireQualified) {
  assert.equal(qualification.status, 'QUALIFIED', 'production model identity requires qualified candidate evidence');
  assert.equal(qualification.blocks_publishing, false, 'qualified production candidate must not block publishing');
  const productDocs = [
    'README.md',
    'docs/user/installation.md',
    'docs/user/windows-first-run.md',
    'docs/technical/api.md',
    'docs/technical/llm-primary-delivery.md',
    '.env.example',
  ];
  const retiredModels = (demo.retired_from_candidate_testing || [])
    .map(row => row.ollama_model)
    .filter(model => typeof model === 'string' && model && model !== candidateModel);
  const otherModels = [...new Set([...retiredModels, 'qwen3.5:4b'])];
  const retiredModelPattern = otherModels.length
    ? new RegExp(otherModels.map(model => model.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|'), 'g')
    : null;
  for (const path of productDocs) {
    const contents = read(path);
    const stray = retiredModelPattern ? (contents.match(retiredModelPattern) || []) : [];
    assert.equal(stray.length, 0,
      `${path} names a non-shipped local model (${[...new Set(stray)].join(', ')}) — product docs must describe only ${candidateModel}`);
  }
  console.log(`MODEL IDENTITY: GREEN (runtime = pinned and qualified candidate ${candidateModel}; ${productDocs.length} product docs consistent)`);
} else {
  if (qualification.status === 'IN_DEVELOPMENT') {
    assert.equal(qualification.blocks_publishing, true,
      'development candidate must retain blocks_publishing:true');
    assert.equal(manifest.model.expected_digest, candidate.pin.digest_sha256,
      'prepared Windows runtime model digest differs from the candidate pin');
    assert.equal(manifest.model.estimated_download_bytes, candidate.pin.size_bytes,
      'prepared Windows runtime model size differs from the candidate pin');
  }
  console.log(`MODEL IDENTITY: GREEN (candidate contract verified; qualification=${qualification.status}; release qualification not requested)`);
}
