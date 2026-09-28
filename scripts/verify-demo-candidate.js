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
 *   - while qualification is incomplete, an aligned runtime may be prepared for
 *     evidence collection, but publishing remains blocked;
 *   - once qualification is claimed, it must be backed by a real artifact, a
 *     passing core gate, preserved results, and 96 distinct assessed lessons.
 *
 * Complements scripts/verify-model-identity.js, which guards the *shipping*
 * plane. This one guards the *candidate* plane.
 */
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { dirname, join, resolve, relative, isAbsolute } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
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
const requireQualified = process.argv.includes('--require-qualified');
// Development integrity may pass while qualification is incomplete. A partner
// build must request readiness explicitly; never interpret that development
// success as permission to distribute an unqualified model.
if (requireQualified) {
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
const localProvider = readJson('data/providers/llm.json').providers.find(provider => provider.id === 'ollama');
assert.equal(localProvider?.request?.reasoning_effort_env, c.inference_settings.reasoning_effort_env,
  'installed local provider must read the candidate reasoning setting');
assert.equal(localProvider?.request?.reasoning_effort_default, c.inference_settings.reasoning_effort,
  'installed local default must match the pinned candidate; otherwise Gemma4 may exhaust visible tokens in reasoning');
ok('installed local request defaults match the pinned candidate reasoning policy');

// 3. The behavioral scope is a frozen, reproducible 24-question sample of the
// 47-question English bank. Anchors are a regression stratum within the sample.
const expectedStrata = [
  { level: 'sec3', domain: 'algebra', population: 7, quota: 4 },
  { level: 'sec3', domain: 'functions_modeling', population: 4, quota: 2 },
  { level: 'sec3', domain: 'geometry_trigonometry', population: 5, quota: 2 },
  { level: 'sec3', domain: 'statistics_probability', population: 4, quota: 2 },
  { level: 'sec4', domain: 'algebra', population: 12, quota: 6 },
  { level: 'sec4', domain: 'functions_modeling', population: 3, quota: 2 },
  { level: 'sec4', domain: 'geometry_trigonometry', population: 8, quota: 4 },
  { level: 'sec4', domain: 'statistics_probability', population: 4, quota: 2 },
];
const sampleRank = (seed, stratum, questionId) => createHash('sha256')
  .update(`${seed}|${stratum}|${questionId}`).digest('hex');
assert.equal(doc.schema_version, 'maestro-demo-candidate-v2', 'candidate matrix schema must be v2');
assert.deepEqual(c.scope.population, { questions: 47, locale: 'en' });
assert.equal(c.scope.sampling.method, 'sha256_rank_within_level_domain_strata');
assert.ok(c.scope.sampling.seed, 'sample seed is required');
assert.equal(c.scope.strata.length, expectedStrata.length, 'all level/domain strata are required');
const selected = [];
for (const expected of expectedStrata) {
  const stratum = c.scope.strata.find(row => row.level === expected.level && row.domain === expected.domain);
  assert.ok(stratum, `missing stratum ${expected.level}/${expected.domain}`);
  assert.equal(stratum.population, expected.population, `population drift in ${expected.level}/${expected.domain}`);
  assert.equal(stratum.quota, expected.quota, `quota drift in ${expected.level}/${expected.domain}`);
  assert.equal(stratum.questions.length, expected.quota, `selection count drift in ${expected.level}/${expected.domain}`);
  const key = `${expected.level}/${expected.domain}`;
  const reranked = [...stratum.questions].sort((a, b) =>
    sampleRank(c.scope.sampling.seed, key, a).localeCompare(sampleRank(c.scope.sampling.seed, key, b)));
  assert.deepEqual(stratum.questions, reranked, `selection order is not reproducible for ${key}`);
  selected.push(...stratum.questions);
}
assert.equal(new Set(selected).size, 24, 'sample must contain 24 distinct questions');
assert.deepEqual(c.scope.questions, selected, 'flattened question matrix differs from strata');
assert.equal(c.scope.questions.filter(id => id.startsWith('s3')).length, 10, 'sample must contain 10 Secondary 3 questions');
assert.equal(c.scope.questions.filter(id => id.startsWith('s4')).length, 14, 'sample must contain 14 Secondary 4 questions');
assert.deepEqual([...c.scope.regression_anchors].sort(), ['s3q02', 's4q06', 's4q17']);
assert.ok(c.scope.regression_anchors.every(id => c.scope.questions.includes(id)), 'all anchors must be in the frozen sample');
assert.equal(c.scope.locale, 'en', 'candidate scope is English-only');
assert.deepEqual(c.scope.personas.map(canonicalPersona).sort(),
  ['challenger', 'lazy', 'misconception', 'normal'], 'candidate persona matrix differs from the authorized four');
assert.equal(c.scope.required_lessons, 96, '24 questions x 4 personas = 96 lessons');
ok('scope = frozen 24-question stratified sample x 4 personas (96 English lessons)');

// Candidate preparation is allowed before qualification so the evidence can be
// collected against the exact runtime that would later be delivered. The two
// runtime configuration planes must move together; this is preparation only,
// never delivery permission.
const llm = readJson('data/providers/llm.json');
const ollama = llm.providers.find(p => p.id === 'ollama');
assert.ok(ollama, 'llm.json must define the ollama provider');
const manifest = readJson('installer/windows/runtime-manifest.json');
assert.equal(ollama.defaults.model, manifest.model?.name,
  `runtime model planes are mixed: llm.json=${ollama.defaults.model}, Windows manifest=${manifest.model?.name}`);
const candidatePrepared = ollama.defaults.model === c.ollama_model;
if (candidatePrepared) {
  assert.ok(ollama.models.some(model => model.id === c.ollama_model),
    `prepared candidate ${c.ollama_model} must be selectable in llm.json`);
  assert.equal(manifest.model.expected_digest, c.pin.digest_sha256,
    'prepared Windows runtime model digest differs from the candidate pin');
  assert.equal(manifest.model.estimated_download_bytes, c.pin.size_bytes,
    'prepared Windows runtime model size differs from the candidate pin');
}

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
    if (doc.results?.some(row => row.generation_runtime_sha256 !== currentRuntime
      || row.assessment_runtime_sha256 !== currentRuntime)) {
      problems.push('one or more interactions were generated or assessed under another runtime');
    }
    const resultIds = doc.results?.map(row => row.id) || [];
    const corpusById = new Map(corpusRows.map(row => [row.id, row]));
    const exactCorpusRows = Array.isArray(doc.results) && doc.results.length === corpusRows.length
      && doc.results.every(result => {
        const source = corpusById.get(result.id);
        return source
          && result.scenario_id === source.scenario_id
          && result.category === source.category
          && result.cartridge_id === source.cartridge_id
          && result.locale === source.locale
          && result.message === source.message
          && isDeepStrictEqual(result.expected, source.expected)
          && result.pre_active_step_id === source.active_concept_id;
      });
    if (new Set(resultIds).size !== q.expected_interactions
      || doc.results?.some(row => row.locale !== 'en')
      || !corpusRows.every(row => resultIds.includes(row.id))
      || !exactCorpusRows) problems.push('artifact results are not the exact English corpus rows');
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
  assert.equal(candidatePrepared, true,
    'QUALIFIED candidate must be the aligned llm.json and Windows runtime model');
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
  assert.equal(requiredPairs.size, c.scope.required_lessons,
    `scope must contain ${c.scope.required_lessons} distinct question/persona cases`);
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
    assert.equal(typeof transcript.completed, 'boolean', `${pair}: lesson completion truth is missing`);
    assert.ok(Array.isArray(transcript.errors) && transcript.errors.length === 0,
      `${pair}: errored or unattested lesson cannot qualify`);
    assert.ok(Array.isArray(transcript.turns) && transcript.turns.length > 0, 'lesson has no turns');
    for (const turn of transcript.turns) {
      assert.ok(typeof turn.submitted_message === 'string' && turn.submitted_message.trim(),
        `${pair}: transcript has an empty learner turn`);
      assert.ok(typeof turn.tutor_response === 'string' && turn.tutor_response.trim(),
        `${pair}: transcript has an empty tutor turn`);
      assert.equal(turn.status, 'complete', `${pair}: transcript contains an interrupted turn`);
      assert.equal(turn.http_status, 200, `${pair}: transcript contains a failed tutor response`);
    }
    assert.equal(transcript.status, transcript.completed ? 'completed' : 'incomplete',
      `${pair}: lesson status does not match completion truth`);
    assert.ok(/^https?:\/\/127\.0\.0\.1:\d+$/.test(transcript.maestro?.base_url || ''),
      `${pair}: local MAESTRO base URL attestation is missing`);
    assert.equal(transcript.maestro?.provider, 'ollama', 'lesson provider differs');
    assert.equal(transcript.maestro?.model, c.ollama_model, 'lesson model differs');
    assert.equal(transcript.maestro?.model_digest, c.pin.digest_sha256, 'lesson digest differs');
    assert.equal(transcript.runtime_sha256, currentRuntime, 'lesson runtime is stale or absent');
    for (const key of ['reasoning_effort', 'tutor_profile']) {
      assert.equal(transcript.maestro?.[key], c.inference_settings[key], `lesson ${key} differs`);
    }
    assert.deepEqual(transcript.maestro?.auth,
      { supplied: true, source: 'environment', persisted: false },
      `${pair}: authenticated Tutor configuration attestation differs`);
    const cartridgeFile = evidencePath(transcript.cartridge?.path);
    assert.equal(transcript.cartridge?.sha256, sha256(cartridgeFile), 'lesson cartridge is stale');
    const cartridge = JSON.parse(readFileSync(cartridgeFile, 'utf8'));
    assert.equal(cartridge.cartridge_id || cartridge.id, transcript.question_id, 'lesson cartridge identity differs');
    const tutorExportFile = evidencePath(lesson.tutor_export);
    const tutorExportHash = sha256(tutorExportFile);
    assert.equal(lesson.tutor_export_sha256, tutorExportHash, 'Tutor export content hash changed');
    const tutorExport = JSON.parse(readFileSync(tutorExportFile, 'utf8'));
    assert.equal(tutorExport.status, 200, 'authenticated Tutor export did not return HTTP 200');
    assert.equal(tutorExport.body?.schema, 'maestro-session-insight-v1', 'Tutor export schema differs');
    assert.equal(tutorExport.body?.session_id, transcript.session_id, 'Tutor export belongs to another session');
    assert.equal(tutorExport.body?.cartridge_id, transcript.question_id, 'Tutor export belongs to another cartridge');
    assert.equal(tutorExport.body?.session_complete, transcript.completed, 'Tutor export session completion differs');
    assert.equal(tutorExport.body?.analytics?.mastery?.completed, transcript.completed,
      'Tutor analytics completion differs from transcript');
    assert.equal(tutorExport.body?.mastery_summary?.completed, transcript.completed,
      'Tutor mastery summary completion differs from transcript');
    const assessmentFile = evidencePath(lesson.assessment_file);
    assert.equal(lesson.assessment_sha256, sha256(assessmentFile), 'assessment content hash changed');
    const assessment = JSON.parse(readFileSync(assessmentFile, 'utf8'));
    assert.equal(assessment.verdict, 'PASS', 'preserved independent assessment did not pass');
    assert.equal(assessment.transcript_sha256, transcriptHash, 'assessment belongs to a different transcript');
    assert.equal(assessment.question_id, transcript.question_id, 'assessment question differs');
    assert.equal(canonicalPersona(assessment.persona), canonicalPersona(transcript.persona), 'assessment persona differs');
    assert.equal(assessment.assessor?.fresh_session, true, 'assessment independence not recorded');
    assert.equal(assessment.assessor?.given_expected_verdict, false, 'assessor was supplied an expected verdict');
    assert.equal(assessment.tutor_export_sha256, tutorExportHash, 'assessment reviewed a different Tutor export');
    assert.equal(assessment.tutor_reporting_reviewed, true, 'independent Tutor reporting review is missing');
    assert.equal(assessment.tutor_reporting_accurate, true, 'independent assessment did not accept Tutor reporting');
    if (transcript.completed) {
      assert.equal(assessment.lesson_outcome, 'PASS_COMPLETED', 'completed lesson outcome was not explicitly accepted');
    } else {
      assert.equal(assessment.lesson_outcome, 'PASS_LEARNER_STOP',
        'incomplete graph requires explicit learner-stop acceptance');
      assert.equal(assessment.learner_stop_reviewed, true, 'learner stop was not independently reviewed');
      assert.equal(assessment.learner_stop_accepted, true, 'independent assessment did not accept the learner stop');
    }
  }
  ok(`qualified: ${verified.length} content-verified artifact(s), ${passed.length}/${lessons.length} lessons passed`);
} else {
  assert.ok(['NOT_RUN', 'IN_DEVELOPMENT'].includes(String(q.status).toUpperCase()),
    `unqualified candidate status must be NOT_RUN or IN_DEVELOPMENT, found ${q.status}`);
  assert.equal(q.blocks_publishing, true,
    'an unqualified candidate must record blocks_publishing:true');
  assert.equal(artifacts.length, Number(q.release_artifacts),
    `release_artifacts says ${q.release_artifacts} but found ${artifacts.length} on disk`);
  // A FAIL or ERROR core gate must never be treated as progress toward shipping.
  assert.ok(!['PASS'].includes(String(q.core_gate).toUpperCase()) || q.blocks_publishing,
    'a PASS core gate on an unqualified candidate must still block publishing');
  if (candidatePrepared) {
    assert.equal(q.status, 'IN_DEVELOPMENT',
      'prepared candidate configuration requires qualification.status=IN_DEVELOPMENT');
    ok(`prepared for qualification (${q.status}, core_gate=${q.core_gate}); publishing remains blocked`);
  } else {
    ok(`unqualified (${q.status}, core_gate=${q.core_gate}) and not configured as the candidate runtime`);
  }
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
