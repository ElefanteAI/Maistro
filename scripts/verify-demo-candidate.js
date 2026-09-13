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
 *   - qualification artifacts match that digest and the current build;
 *   - while qualification is incomplete, the candidate must NOT have been pushed
 *     into the shipping plane;
 *   - once qualification is claimed, it must be backed by a real artifact, a
 *     passing core gate, preserved results, and 12 distinct assessed lessons.
 *
 * Complements scripts/verify-model-identity.js, which guards the *shipping*
 * plane. This one guards the *candidate* plane.
 */
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { dirname, join, resolve, relative, isAbsolute } from 'node:path';
import { fileURLToPath } from 'node:url';
import { runtimeContractSha256 } from '../lib/runtime-contract-hash.js';
import { summarizeModelRun } from '../lib/local-model-benchmark.js';

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const readJson = p => JSON.parse(readFileSync(join(root, p), 'utf8'));
const sha256 = p => createHash('sha256').update(readFileSync(p)).digest('hex');
function evidencePath(value) {
  assert.ok(typeof value === 'string' && value, 'evidence path is required');
  const full = resolve(root, value);
  const rel = relative(root, full);
  assert.ok(rel && !isAbsolute(rel) && rel !== '..' && !rel.startsWith('..\\') && !rel.startsWith('../'),
    'evidence must stay inside the repository');
  assert.ok(existsSync(full), `missing evidence: ${value}`);
  return full;
}
const canonicalPersona = p => ({ steady: 'normal', low_engagement: 'lazy' }[p] || p);

const doc = readJson('data/benchmarks/demo-candidate.json');
const c = doc.candidate;
const q = c.qualification;
// Development integrity may pass while qualification is incomplete. A partner
// build must request readiness explicitly; never interpret that development
// success as permission to distribute an unqualified model.
if (process.argv.includes('--require-qualified')) {
  assert.equal(q.status, 'QUALIFIED', 'partner delivery requires QUALIFIED candidate evidence');
}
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
assert.deepEqual(c.scope.personas.map(canonicalPersona).sort(),
  ['challenger', 'lazy', 'misconception', 'normal'], 'demo persona matrix differs from the authorized four');
assert.equal(c.scope.required_lessons, 12, '3 questions x 4 personas = 12 lessons');
ok('scope = 3 authorized questions x 4 personas, English');

assert.equal(q.profile, 'english_demo', 'candidate qualification must use the explicit English-only profile');
assert.equal(q.corpus_path, 'data/benchmarks/local-tutor-corpus-en.json', 'candidate qualification must use the inherited English corpus');
assert.equal(q.parent_corpus_path, 'data/benchmarks/local-tutor-corpus.json', 'candidate qualification must name its bilingual parent');
assert.equal(q.expected_interactions, 150, 'English-only qualification must retain all 150 inherited English rows');
const corpusFile = evidencePath(q.corpus_path);
const parentCorpusFile = evidencePath(q.parent_corpus_path);
const corpus = readJson(q.corpus_path);
const parentCorpus = readJson(q.parent_corpus_path);
const corpusRows = corpus.scenarios?.flatMap(row => row.interactions || []) || [];
const parentEnglishRows = parentCorpus.scenarios?.flatMap(row => row.interactions || []).filter(row => row.locale === 'en') || [];
assert.equal(corpus.qualification_profile, q.profile, 'English corpus profile mismatch');
assert.equal(corpus.sources?.parent_corpus_path, q.parent_corpus_path, 'English corpus parent path mismatch');
assert.equal(corpus.sources?.parent_corpus_sha256, sha256(parentCorpusFile), 'English corpus parent hash mismatch');
assert.deepEqual(corpusRows, parentEnglishRows, 'English corpus must be the exact inherited parent projection');
assert.ok(corpusRows.length === q.expected_interactions && corpusRows.every(row => row.locale === 'en'), 'English corpus must contain exactly 150 English rows');
ok('qualification corpus = exact 150-row English parent projection');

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
function verifiedArtifacts(currentRuntime) {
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
    const model = doc.candidate?.model;
    if (model !== c.ollama_model) problems.push(`model is ${model || 'absent'}, not ${c.ollama_model}`);
    // The core gate must explicitly PASS. FAIL / ERROR / NOT_RUN / absent all fail.
    if (doc.summary?.core_gate?.pass !== true) problems.push('artifact core gate did not pass');
    if (doc.schema_version !== 'maestro-local-model-comparison-v1'
      || !['desktop_ollama_prefilter', 'desktop_ollama_prefilter_reassessment'].includes(doc.role)) {
      problems.push('not a supported desktop benchmark artifact');
    }
    // Configuration must match what we pinned, so evidence cannot come from a
    // different quantization, digest or runtime than the one being shipped.
    const digest = doc.candidate?.ollama_manifest?.digest;
    if (digest !== c.pin.digest_sha256) problems.push('model digest missing or different from pin');
    if (doc.candidate?.provider !== 'ollama') problems.push('benchmark provider is not ollama');
    if (doc.inputs?.runtime_sha256 !== currentRuntime) problems.push('runtime hash is stale or absent');
    if (doc.inputs?.corpus_sha256 !== sha256(corpusFile)) problems.push('corpus hash is stale or absent');
    if (doc.inputs?.corpus_path !== q.corpus_path) problems.push('corpus path differs from English qualification profile');
    if (doc.inputs?.qualification_profile !== q.profile) problems.push('qualification profile differs from English qualification profile');
    if (doc.inputs?.effective_reasoning_effort !== c.inference_settings.reasoning_effort
      || doc.inputs?.effective_tutor_profile !== c.inference_settings.tutor_profile) problems.push('effective benchmark settings differ from candidate pin');
    const interactions = doc.summary?.interactions_completed;
    if (!Number.isInteger(interactions) || interactions !== q.expected_interactions
      || interactions !== q.interactions || doc.results?.length !== interactions) {
      problems.push('interaction count does not match preserved results/qualification');
    }
    const resultIds = doc.results?.map(row => row.id) || [];
    if (new Set(resultIds).size !== q.expected_interactions
      || doc.results?.some(row => row.locale !== 'en')
      || !corpusRows.every(row => resultIds.includes(row.id))) problems.push('artifact results are not the exact English corpus rows');
    const recomputed = summarizeModelRun({ corpus, results: doc.results || [], profile: q.profile });
    if (!recomputed.core_gate.pass) problems.push(`artifact results fail current core gate: ${recomputed.core_gate.issues.join(', ')}`);
    if (doc.summary?.qualification_profile !== q.profile
      || doc.summary?.interactions_completed !== recomputed.interactions_completed
      || JSON.stringify(doc.summary?.core_gate) !== JSON.stringify(recomputed.core_gate)
      || JSON.stringify(doc.summary?.quality) !== JSON.stringify(recomputed.quality)
      || JSON.stringify(doc.summary?.latency) !== JSON.stringify(recomputed.latency)) {
      problems.push('artifact summary does not match recomputed English core evidence');
    }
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
  // Runtime hashing follows the repository's existing imported-code contract.
  const previousCwd = process.cwd();
  let currentRuntime;
  try { process.chdir(root); currentRuntime = runtimeContractSha256(); }
  finally { process.chdir(previousCwd); }
  const verified = verifiedArtifacts(currentRuntime);
  assert.ok(verified.length > 0,
    `QUALIFIED requires at least one artifact whose CONTENTS verify (PASS, matching model/digest/runtime/corpus, >0 interactions); ${artifacts.length} filename match(es) but 0 verified`);
  assert.equal(String(q.core_gate).toUpperCase(), 'PASS',
    `QUALIFIED requires core_gate PASS, found ${q.core_gate}`);
  assert.ok(Number(q.interactions) > 0, 'QUALIFIED requires >0 benchmark interactions');
  assert.equal(q.blocks_publishing, false, 'QUALIFIED must not still block publishing');

  // Completion is not acceptance. Every scoped lesson needs a recorded PASS.
  const { lessons, passed, failed } = passedLessons();
  const requiredPairs = new Set(c.scope.questions.flatMap(question =>
    c.scope.personas.map(persona => `${question}/${canonicalPersona(persona)}`)));
  assert.equal(requiredPairs.size, 12, 'scope must contain 12 distinct question/persona cases');
  const seen = new Set();
  assert.equal(lessons.length, c.scope.required_lessons,
    `QUALIFIED requires ${c.scope.required_lessons} recorded lessons, found ${lessons.length}`);
  assert.equal(failed.length, 0,
    `QUALIFIED requires every lesson assessed pass; failing/unassessed: ${failed.map(l => l.id || '?').join(', ')}`);
  assert.equal(passed.length, c.scope.required_lessons,
    `only ${passed.length}/${c.scope.required_lessons} lessons carry a pass assessment`);
  // Each lesson must cite a preserved transcript, so a verdict is auditable.
  for (const lesson of lessons) {
    const transcriptFile = evidencePath(lesson.transcript);
    const transcriptHash = sha256(transcriptFile);
    assert.equal(lesson.transcript_sha256, transcriptHash, 'transcript content hash changed');
    const transcript = JSON.parse(readFileSync(transcriptFile, 'utf8'));
    const pair = `${transcript.question_id}/${canonicalPersona(transcript.persona)}`;
    assert.ok(requiredPairs.has(pair) && !seen.has(pair), `unexpected or duplicated lesson: ${pair}`);
    seen.add(pair);
    assert.equal(transcript.locale, c.scope.locale, 'lesson locale differs from scope');
    assert.equal(transcript.completed, true, `${pair}: lesson is incomplete`);
    assert.ok(Array.isArray(transcript.turns) && transcript.turns.length > 0, 'lesson has no turns');
    assert.equal(transcript.maestro?.model, c.ollama_model, 'lesson model differs');
    assert.equal(transcript.maestro?.model_digest, c.pin.digest_sha256, 'lesson digest differs');
    assert.equal(transcript.runtime_sha256, currentRuntime, 'lesson runtime is stale or absent');
    for (const key of ['reasoning_effort', 'tutor_profile']) {
      assert.equal(transcript.maestro?.[key], c.inference_settings[key], `lesson ${key} differs`);
    }
    const cartridgeFile = evidencePath(transcript.cartridge?.path);
    assert.equal(transcript.cartridge?.sha256, sha256(cartridgeFile), 'lesson cartridge is stale');
    const cartridge = JSON.parse(readFileSync(cartridgeFile, 'utf8'));
    assert.equal(cartridge.cartridge_id || cartridge.id, transcript.question_id, 'lesson cartridge identity differs');
    const assessmentFile = evidencePath(lesson.assessment_file);
    assert.equal(lesson.assessment_sha256, sha256(assessmentFile), 'assessment content hash changed');
    const assessment = JSON.parse(readFileSync(assessmentFile, 'utf8'));
    assert.equal(assessment.verdict, 'PASS', 'preserved independent assessment did not pass');
    assert.equal(assessment.transcript_sha256, transcriptHash, 'assessment belongs to a different transcript');
    assert.equal(assessment.question_id, transcript.question_id, 'assessment question differs');
    assert.equal(canonicalPersona(assessment.persona), canonicalPersona(transcript.persona), 'assessment persona differs');
    assert.equal(assessment.assessor?.fresh_session, true, 'assessment independence not recorded');
    assert.equal(assessment.assessor?.given_expected_verdict, false, 'assessor was supplied an expected verdict');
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
