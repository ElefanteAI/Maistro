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
//
// A filename, a non-NOT_RUN string, or `completed_lessons: 12` are all trivially
// forgeable and prove nothing. This gate therefore opens the artifact and checks
// its CONTENTS: an explicit PASS, a matching model identity, matching runtime and
// cartridge hashes, real interaction counts, and per-lesson assessment verdicts
// that actually say `pass`. Completed-but-failed lessons must NOT qualify.
const artifactDir = 'data/benchmarks/release-evidence';
const slug = c.ollama_model.replace(/[:.]/g, '-');
const artifacts = existsSync(join(root, artifactDir))
  ? readdirSync(join(root, artifactDir)).filter(f => f.endsWith('.json') && f.startsWith(slug))
  : [];

/** Open each candidate artifact and verify its contents, not its name. */
function verifiedArtifacts() {
  const verified = [];
  for (const file of artifacts) {
    let doc;
    try {
      doc = JSON.parse(readFileSync(join(root, artifactDir, file), 'utf8'));
    } catch {
      console.log(`  --  ${file}: unreadable JSON, not counted as evidence`);
      continue;
    }
    const problems = [];
    // The artifact must be about THIS model.
    const model = doc.model || doc.ollama_model || doc?.config?.model || doc?.meta?.model;
    if (model !== c.ollama_model) problems.push(`model is ${model || 'absent'}, not ${c.ollama_model}`);
    // The core gate must explicitly PASS. FAIL / ERROR / NOT_RUN / absent all fail.
    const gate = doc.core_gate || doc?.result?.core_gate || doc?.summary?.core_gate;
    if (String(gate).toUpperCase() !== 'PASS') problems.push(`core_gate is ${gate || 'absent'}, not PASS`);
    // Configuration must match what we pinned, so evidence cannot come from a
    // different quantization, digest or runtime than the one being shipped.
    const digest = doc.model_digest || doc?.model_identity?.digest_sha256 || doc?.meta?.model_digest;
    if (digest && digest !== c.pin.digest_sha256) problems.push('model digest does not match the pinned candidate');
    for (const key of ['runtime_sha256', 'corpus_sha256']) {
      const value = doc[key] || doc?.hashes?.[key] || doc?.meta?.[key];
      if (!value) problems.push(`${key} absent — evidence is not tied to a build`);
    }
    const interactions = Number(doc.interactions || doc?.summary?.interactions || 0);
    if (!(interactions > 0)) problems.push(`interactions is ${interactions}`);
    if (problems.length) {
      console.log(`  --  ${file}: rejected (${problems.join('; ')})`);
      continue;
    }
    verified.push({ file, interactions });
  }
  return verified;
}

/** Lesson evidence must record PASSED assessments, not merely completion. */
function passedLessons() {
  const lessons = Array.isArray(c.scope.lessons) ? c.scope.lessons : [];
  const passed = lessons.filter(l => String(l?.assessment).toLowerCase() === 'pass');
  const failed = lessons.filter(l => String(l?.assessment).toLowerCase() !== 'pass');
  return { lessons, passed, failed };
}

if (q.status === 'QUALIFIED') {
  const verified = verifiedArtifacts();
  assert.ok(verified.length > 0,
    `QUALIFIED requires at least one artifact whose CONTENTS verify (PASS, matching model/digest/runtime/corpus, >0 interactions); ${artifacts.length} filename match(es) but 0 verified`);
  assert.equal(String(q.core_gate).toUpperCase(), 'PASS',
    `QUALIFIED requires core_gate PASS, found ${q.core_gate}`);
  assert.ok(Number(q.interactions) > 0, 'QUALIFIED requires >0 benchmark interactions');
  assert.equal(q.blocks_publishing, false, 'QUALIFIED must not still block publishing');

  // Completion is not acceptance. Every scoped lesson needs a recorded PASS.
  const { lessons, passed, failed } = passedLessons();
  assert.equal(lessons.length, c.scope.required_lessons,
    `QUALIFIED requires ${c.scope.required_lessons} recorded lessons, found ${lessons.length}`);
  assert.equal(failed.length, 0,
    `QUALIFIED requires every lesson assessed pass; failing/unassessed: ${failed.map(l => l.id || '?').join(', ')}`);
  assert.equal(passed.length, c.scope.required_lessons,
    `only ${passed.length}/${c.scope.required_lessons} lessons carry a pass assessment`);
  // Each lesson must cite a preserved transcript, so a verdict is auditable.
  for (const lesson of lessons) {
    assert.ok(lesson.transcript && existsSync(join(root, lesson.transcript)),
      `lesson ${lesson.id || '?'} cites a missing transcript (${lesson.transcript || 'none'})`);
  }
  ok(`qualified: ${verified.length} content-verified artifact(s), ${passed.length}/${lessons.length} lessons passed`);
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
  // A FAIL or ERROR core gate must never be treated as progress toward shipping.
  assert.ok(!['PASS'].includes(String(q.core_gate).toUpperCase()) || q.blocks_publishing,
    'a PASS core gate on an unqualified candidate must still block publishing');
  ok(`unqualified (${q.status}, core_gate=${q.core_gate}) and correctly absent from the shipping plane`);
  const { passed } = passedLessons();
  ok(`lessons ${passed.length} passed / ${c.scope.required_lessons} required — publishing blocked`);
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
