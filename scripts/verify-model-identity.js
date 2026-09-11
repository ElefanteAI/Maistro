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
 * The rule this enforces: whatever model the shipping plane names must be the
 * same model the release gate qualifies, and it must have real evidence.
 * A pilot model may be *discussed* (in the development log) but never *shipped*
 * without its own qualification.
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

// 1. The qualified model is whatever the English production release gate demands.
const gate = read('scripts/verify-english-production.js');
const gateMatch = gate.match(/ollama_model,\s*'([^']+)'/);
assert.ok(gateMatch, 'cannot determine the qualified model from verify-english-production.js');
const QUALIFIED = gateMatch[1];

// 2. Shipping plane must name exactly that model.
const llm = readJson('data/providers/llm.json');
const ollama = llm.providers.find(p => p.id === 'ollama');
assert.equal(ollama.defaults.model, QUALIFIED,
  `llm.json default (${ollama.defaults.model}) is not the qualified model (${QUALIFIED})`);
assert.ok(ollama.models.some(m => m.id === QUALIFIED),
  `qualified model ${QUALIFIED} is not selectable in llm.json`);

const manifest = readJson('installer/windows/runtime-manifest.json');
assert.equal(manifest.model.name, QUALIFIED,
  `Windows runtime manifest ships ${manifest.model.name}, not the qualified model ${QUALIFIED}`);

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
const OTHER_MODEL = /gemma4:e2b-it-qat|qwen3\.5:4b/g;
for (const doc of PRODUCT_DOCS) {
  const text = read(doc);
  const stray = text.match(OTHER_MODEL) || [];
  assert.equal(stray.length, 0,
    `${doc} names a non-shipped local model (${[...new Set(stray)].join(', ')}) — product docs must describe only ${QUALIFIED}`);
}

console.log(`MODEL IDENTITY: GREEN (shipped = qualified = ${QUALIFIED}; ${PRODUCT_DOCS.length} product docs consistent)`);
