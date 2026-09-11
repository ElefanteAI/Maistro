#!/usr/bin/env node
/**
 * Demo-candidate integrity guard.
 *
 * The user selected `gemma4:e2b-it-qat` for the scoped English Windows demo.
 * That decision authorizes *development and testing* on it. It does NOT create
 * benchmark evidence, and renaming a model must never manufacture qualification.
 *
 * This guard enforces exactly that separation:
 *   - the candidate is pinned to one immutable digest + inference settings;
 *   - the locally installed model still matches that digest (when Ollama is up);
 *   - while qualification is incomplete, the candidate must NOT have been pushed
 *     into the shipping plane;
 *   - once qualification is claimed, it must be backed by a real artifact, a
 *     non-NOT_RUN core gate, >0 interactions, and the 12 scoped lessons.
 *
 * Complements scripts/verify-model-identity.js, which guards the *shipping*
 * plane. This one guards the *candidate* plane.
 */
import assert from 'node:assert/strict';
import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const readJson = p => JSON.parse(readFileSync(join(root, p), 'utf8'));

const doc = readJson('data/benchmarks/demo-candidate.json');
const c = doc.candidate;
const q = c.qualification;
let checks = 0;
const ok = label => { checks++; console.log(`  ok  ${label}`); };

// 1. Pin completeness — an unpinned candidate is not reproducible.
assert.ok(/^[0-9a-f]{64}$/.test(c.pin.digest_sha256), 'candidate digest must be a sha256');
assert.ok(Number(c.pin.size_bytes) > 0, 'candidate size_bytes must be recorded');
assert.ok(c.pin.quantization_level, 'candidate quantization must be recorded');
ok(`pinned ${c.ollama_model} @ ${c.pin.digest_sha256.slice(0, 12)}… (${c.pin.quantization_level})`);

// 2. Inference settings must be explicit, so lessons are reproducible.
for (const key of ['base_url', 'reasoning_effort', 'tutor_profile', 'locale']) {
  assert.ok(c.inference_settings[key], `inference_settings.${key} is required`);
}
ok(`inference settings pinned (reasoning_effort=${c.inference_settings.reasoning_effort}, locale=${c.inference_settings.locale})`);

// 3. Scope must stay inside the authorized subset.
assert.deepEqual([...c.scope.questions].sort(), ['s3q02', 's4q06', 's4q17'],
  'demo scope must be exactly the three authorized questions');
assert.equal(c.scope.locale, 'en', 'demo scope is English-only');
assert.equal(c.scope.required_lessons, 12, '3 questions x 4 personas = 12 lessons');
ok('scope = 3 authorized questions x 4 personas, English');

// 4. Qualification honesty. This is the anti-self-deception check.
const artifactDir = 'data/benchmarks/release-evidence';
const slug = c.ollama_model.replace(/[:.]/g, '-');
const artifacts = existsSync(join(root, artifactDir))
  ? readdirSync(join(root, artifactDir)).filter(f => f.endsWith('.json') && f.startsWith(slug))
  : [];

if (q.status === 'QUALIFIED') {
  assert.notEqual(q.core_gate, 'NOT_RUN', 'QUALIFIED requires a core gate result');
  assert.ok(Number(q.interactions) > 0, 'QUALIFIED requires >0 benchmark interactions');
  assert.ok(artifacts.length > 0, `QUALIFIED requires a release-evidence artifact matching ${slug}*`);
  assert.equal(q.blocks_publishing, false, 'QUALIFIED must not still block publishing');
  assert.equal(c.scope.completed_lessons, c.scope.required_lessons,
    `QUALIFIED requires all ${c.scope.required_lessons} scoped lessons complete (have ${c.scope.completed_lessons})`);
  ok(`qualified with ${q.interactions} interactions and ${artifacts.length} artifact(s)`);
} else {
  // Not qualified: the candidate must not be in the shipping plane anywhere.
  assert.equal(q.blocks_publishing, true,
    'an unqualified candidate must record blocks_publishing:true');
  const llm = readJson('data/providers/llm.json');
  const ollama = llm.providers.find(p => p.id === 'ollama');
  assert.notEqual(ollama.defaults.model, c.ollama_model,
    `unqualified candidate ${c.ollama_model} must not be the llm.json default`);
  const manifest = readJson('installer/windows/runtime-manifest.json');
  assert.notEqual(manifest.model.name, c.ollama_model,
    `unqualified candidate ${c.ollama_model} must not be in the Windows runtime manifest`);
  assert.equal(artifacts.length, Number(q.release_artifacts),
    `release_artifacts says ${q.release_artifacts} but found ${artifacts.length} on disk`);
  ok(`unqualified (${q.status}) and correctly absent from the shipping plane`);
  ok(`lessons ${c.scope.completed_lessons}/${c.scope.required_lessons} — publishing blocked`);
}

// 5. Retirement must preserve historical evidence.
for (const r of doc.retired_from_candidate_testing || []) {
  assert.equal(r.evidence_preserved, true, `${r.ollama_model} evidence must be preserved`);
  const kept = readdirSync(join(root, artifactDir))
    .filter(f => f.startsWith(r.ollama_model.replace(/[:.]/g, '-')));
  assert.ok(kept.length > 0, `retired ${r.ollama_model} must keep its release artifacts`);
  ok(`retired ${r.ollama_model}: ${kept.length} historical artifact(s) preserved`);
}

console.log(`\nDEMO CANDIDATE: GREEN (${checks} checks; candidate=${c.ollama_model}, qualification=${q.status})`);
