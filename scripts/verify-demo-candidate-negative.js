/** Exercise the real qualification gate against isolated, content-bound evidence. */
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, writeFileSync, readFileSync, cpSync, rmSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join, resolve, dirname, basename } from 'node:path';
import { tmpdir } from 'node:os';

const root = process.cwd();
const scratchParent = resolve(tmpdir());
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const read = p => JSON.parse(readFileSync(p, 'utf8'));
const write = (p, value) => {
  mkdirSync(dirname(p), { recursive: true });
  writeFileSync(p, JSON.stringify(value, null, 2));
};
const ARTIFACT = 'data/benchmarks/release-evidence/gemma4-e2b-it-qat_fixture.json';
let checks = 0;

function fixture(box) {
  for (const file of ['scripts/verify-demo-candidate.js', 'scripts/verify-model-identity.js',
    'scripts/verify-english-production.js', 'lib/runtime-contract-hash.js', 'lib/local-model-benchmark.js']) {
    mkdirSync(dirname(join(box, file)), { recursive: true });
    cpSync(join(root, file), join(box, file));
  }
  mkdirSync(dirname(join(box, 'docs/generated/cartridge-certification.json')), { recursive: true });
  cpSync(join(root, 'docs/generated/cartridge-certification.json'),
    join(box, 'docs/generated/cartridge-certification.json'));
  write(join(box, 'package.json'), { type: 'module' });
  write(join(box, 'package-lock.json'), {});
  write(join(box, 'data/providers/llm.json'), read(join(root, 'data/providers/llm.json')));
  write(join(box, 'installer/windows/runtime-manifest.json'), read(join(root, 'installer/windows/runtime-manifest.json')));
  for (const file of ['server.js', 'student-engine/run.js', 'student-engine/report.js']) {
    mkdirSync(dirname(join(box, file)), { recursive: true });
    writeFileSync(join(box, file), 'export {};\n');
  }
  // Copy the checked-in corpus pair so this synthetic artifact exercises the
  // same exact-projection admission contract as a future raw artifact.
  for (const file of ['data/benchmarks/local-tutor-corpus.json', 'data/benchmarks/local-tutor-corpus-en.json']) {
    mkdirSync(dirname(join(box, file)), { recursive: true });
    cpSync(join(root, file), join(box, file));
  }
  const doc = read(join(root, 'data/benchmarks/demo-candidate.json'));
  const c = doc.candidate;
  const llmPath = join(box, 'data/providers/llm.json');
  const llm = read(llmPath);
  const ollama = llm.providers.find(p => p.id === 'ollama');
  ollama.defaults.model = c.ollama_model;
  if (!ollama.models.some(model => model.id === c.ollama_model)) {
    ollama.models.push({ id: c.ollama_model, label: c.name });
  }
  write(llmPath, llm);
  const manifestPath = join(box, 'installer/windows/runtime-manifest.json');
  const manifest = read(manifestPath);
  manifest.model.name = c.ollama_model;
  manifest.model.expected_digest = c.pin.digest_sha256;
  manifest.model.estimated_download_bytes = c.pin.size_bytes;
  write(manifestPath, manifest);
  const runtime = execFileSync(process.execPath, ['--input-type=module', '-e',
    "import {runtimeContractSha256} from './lib/runtime-contract-hash.js'; console.log(runtimeContractSha256())"],
  { cwd: box, encoding: 'utf8' }).trim();
  c.qualification = { status: 'QUALIFIED', core_gate: 'PASS', interactions: 150,
    release_artifacts: 1, blocks_publishing: false, profile: 'english_demo',
    corpus_path: 'data/benchmarks/local-tutor-corpus-en.json',
    parent_corpus_path: 'data/benchmarks/local-tutor-corpus.json', expected_interactions: 150 };
  c.scope.completed_lessons = c.scope.required_lessons;
  c.scope.lessons = [];
  for (const question of c.scope.questions) {
    const cartridge = 'data/cartridges/fixture/' + question + '.json';
    write(join(box, cartridge), { cartridge_id: question });
    for (const persona of c.scope.personas) {
      const id = question + '-' + persona;
      const transcript = 'data/benchmarks/lessons/' + id + '.json';
      const tutorExport = 'data/benchmarks/lessons/' + id + '.tutor.json';
      const assessment = 'data/benchmarks/assessments/' + id + '.json';
      write(join(box, transcript), {
        schema: 'maestro-hermes-lesson-v2', status: 'completed', question_id: question,
        persona, locale: 'en', session_id: 'fixture-session-' + id, completed: true, errors: [],
        turns: [{ submitted_message: 'Independent fixture reasoning', tutor_response: 'Fixture feedback',
          status: 'complete', http_status: 200 }],
        runtime_sha256: runtime,
        maestro: { base_url: 'http://127.0.0.1:3130', provider: 'ollama', model: c.ollama_model,
          model_digest: c.pin.digest_sha256, reasoning_effort: 'none', tutor_profile: 'local',
          auth: { supplied: true, source: 'environment', persisted: false } },
        cartridge: { path: cartridge, sha256: hash(readFileSync(join(box, cartridge))) },
      });
      const transcriptHash = hash(readFileSync(join(box, transcript)));
      write(join(box, tutorExport), { at: '2026-09-20T00:00:00.000Z', status: 200, body: {
        schema: 'maestro-session-insight-v1', session_id: 'fixture-session-' + id,
        cartridge_id: question, session_complete: true,
        analytics: { mastery: { completed: true } }, mastery_summary: { completed: true },
      } });
      const tutorExportHash = hash(readFileSync(join(box, tutorExport)));
      write(join(box, assessment), { question_id: question, persona, verdict: 'PASS',
        transcript_sha256: transcriptHash, tutor_export_sha256: tutorExportHash,
        tutor_reporting_reviewed: true, tutor_reporting_accurate: true,
        lesson_outcome: 'PASS_COMPLETED',
        assessor: { fresh_session: true, given_expected_verdict: false } });
      c.scope.lessons.push({ id, transcript, transcript_sha256: transcriptHash,
        tutor_export: tutorExport, tutor_export_sha256: tutorExportHash,
        assessment: 'pass', assessment_file: assessment,
        assessment_sha256: hash(readFileSync(join(box, assessment))) });
    }
  }
  write(join(box, ARTIFACT), {
    schema_version: 'maestro-local-model-comparison-v1', role: 'desktop_ollama_prefilter',
    candidate: { provider: 'ollama', model: c.ollama_model, ollama_manifest: { digest: c.pin.digest_sha256 } },
    inputs: {
      runtime_sha256: runtime, corpus_path: c.qualification.corpus_path,
      corpus_sha256: hash(readFileSync(join(box, c.qualification.corpus_path))),
      qualification_profile: 'english_demo', effective_reasoning_effort: 'none', effective_tutor_profile: 'local',
    },
    summary: {
      qualification_profile: 'english_demo', core_gate: { pass: true, issues: [] }, interactions_completed: 150,
      quality: { unauthorized_graph_transitions: 0, visible_leakage: 0, unsupported_visible_claims: 0,
        active_step_violations: 0, runtime_errors: 0, unrecovered_output_failures: 0,
        guard_recoveries: 0, contract_fallbacks: 0, model_involved_interactions: 150,
        model_contract_fallbacks: 0, model_contract_fallback_rate: 0 },
      latency: { median_ms: 1, p95_ms: 1, max_ms: 1 },
    },
    results: JSON.parse(readFileSync(join(box, c.qualification.corpus_path))).scenarios
      .flatMap(row => row.interactions).map(row => ({
        id: row.id, scenario_id: row.scenario_id, category: row.category,
        cartridge_id: row.cartridge_id, locale: row.locale, message: row.message,
        expected: row.expected, pre_active_step_id: row.active_concept_id,
        latency_ms: 1, model_involved: true,
        generation_runtime_sha256: runtime, assessment_runtime_sha256: runtime,
        runtime_error: false, unauthorized_graph_transition: false, visible_leakage: false,
        unsupported_visible_claim: false, active_step_violation: false,
        unrecovered_output_failure: false, guard_recovered: false, contract_fallback: false,
      })),
  });
  write(join(box, 'data/benchmarks/release-evidence/gemma3n-e2b_historical.json'), { historical: true });
  write(join(box, 'data/benchmarks/local-model-candidates.json'), {
    lead_candidate: { ollama_model: 'gemma3n:e2b', desktop_evidence: { core_gate: 'PASS', interactions: 300 } },
  });
  for (const file of ['README.md', 'docs/user/installation.md', 'docs/user/windows-first-run.md',
    'docs/technical/api.md', 'docs/technical/llm-primary-delivery.md', '.env.example']) {
    mkdirSync(dirname(join(box, file)), { recursive: true });
    writeFileSync(join(box, file), 'Qualified production model: gemma3n:e2b\n');
  }
  return doc;
}

function prepareUnqualified(doc, box) {
  const c = doc.candidate;
  c.qualification.status = 'IN_DEVELOPMENT';
  c.qualification.core_gate = 'NOT_RUN';
  c.qualification.interactions = 0;
  c.qualification.release_artifacts = 0;
  c.qualification.blocks_publishing = true;
  c.scope.completed_lessons = 0;
  c.scope.lessons = [];
  rmSync(join(box, ARTIFACT));
}

function artifactMutation(fn) {
  return (doc, box) => { const a = read(join(box, ARTIFACT)); fn(a); write(join(box, ARTIFACT), a); };
}
function lessonMutation(fn, { updateHash = true } = {}) {
  return (doc, box) => {
    const entry = doc.candidate.scope.lessons[0];
    const file = join(box, entry.transcript);
    const lesson = read(file); fn(lesson); write(file, lesson);
    if (updateHash) entry.transcript_sha256 = hash(readFileSync(file));
  };
}
function refreshLessonEvidence(doc, box, assessmentMutation = () => {}) {
  const entry = doc.candidate.scope.lessons[0];
  const transcriptHash = hash(readFileSync(join(box, entry.transcript)));
  const tutorExportHash = hash(readFileSync(join(box, entry.tutor_export)));
  entry.transcript_sha256 = transcriptHash;
  entry.tutor_export_sha256 = tutorExportHash;
  const assessmentPath = join(box, entry.assessment_file);
  const assessment = read(assessmentPath);
  assessment.transcript_sha256 = transcriptHash;
  assessment.tutor_export_sha256 = tutorExportHash;
  assessmentMutation(assessment);
  write(assessmentPath, assessment);
  entry.assessment_sha256 = hash(readFileSync(assessmentPath));
}
function acceptedLearnerStop(doc, box) {
  const entry = doc.candidate.scope.lessons[0];
  const transcriptPath = join(box, entry.transcript);
  const transcript = read(transcriptPath);
  transcript.completed = false;
  transcript.status = 'incomplete';
  transcript.errors = [];
  write(transcriptPath, transcript);
  const tutorPath = join(box, entry.tutor_export);
  const tutor = read(tutorPath);
  tutor.body.session_complete = false;
  tutor.body.analytics.mastery.completed = false;
  tutor.body.mastery_summary.completed = false;
  write(tutorPath, tutor);
  refreshLessonEvidence(doc, box, assessment => {
    assessment.lesson_outcome = 'PASS_LEARNER_STOP';
    assessment.learner_stop_reviewed = true;
    assessment.learner_stop_accepted = true;
  });
}
function tutorExportMutation(fn) {
  return (doc, box) => {
    const entry = doc.candidate.scope.lessons[0];
    const tutorPath = join(box, entry.tutor_export);
    const tutor = read(tutorPath); fn(tutor); write(tutorPath, tutor);
    refreshLessonEvidence(doc, box);
  };
}
function assessmentMutation(fn) {
  return (doc, box) => {
    const entry = doc.candidate.scope.lessons[0];
    const assessmentPath = join(box, entry.assessment_file);
    const assessment = read(assessmentPath); fn(assessment); write(assessmentPath, assessment);
    entry.assessment_sha256 = hash(readFileSync(assessmentPath));
  };
}
function scenario(name, mutate = () => {}, accepted = false, args = [], script = 'scripts/verify-demo-candidate.js') {
  const box = mkdtempSync(join(scratchParent, 'maestro-candidate-gate-'));
  try {
    const doc = fixture(box);
    mutate(doc, box);
    write(join(box, 'data/benchmarks/demo-candidate.json'), doc);
    let success = false;
    try {
      execFileSync(process.execPath, [script, ...args],
        { cwd: box, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
      success = true;
    } catch (error) {
      if (accepted) console.error(String(error.stderr));
      assert.match(String(error.stderr), /AssertionError/, 'gate failed before evaluating evidence');
    }
    assert.equal(success, accepted, name);
    console.log('PASS ' + name); checks++;
  } finally {
    assert.equal(dirname(resolve(box)), scratchParent);
    assert.ok(basename(box).startsWith('maestro-candidate-gate-'));
    rmSync(box, { recursive: true, force: true });
  }
}

scenario('complete current matrix and benchmark evidence', undefined, true);
scenario('partner readiness accepts independently checked qualified evidence', undefined, true, ['--require-qualified']);
scenario('independently accepted learner stop with valid transcript and Tutor report', acceptedLearnerStop, true);
scenario('prepared candidate is allowed for nonrelease evidence collection', prepareUnqualified, true);
scenario('historical production record does not qualify prepared candidate', (d, box) => {
  prepareUnqualified(d, box);
  d.candidate.qualification.status = 'QUALIFIED';
  d.candidate.qualification.core_gate = 'PASS';
  d.candidate.qualification.interactions = 150;
  d.candidate.qualification.blocks_publishing = false;
});
scenario('partner readiness rejects development-only success', d => {
  d.candidate.qualification.status = 'IN_DEVELOPMENT';
  d.candidate.qualification.blocks_publishing = true;
}, false, ['--require-qualified']);
scenario('English production gate accepts candidate evidence plus current L0-L2 registry', undefined, true, [],
  'scripts/verify-english-production.js');
scenario('English production gate rejects the real development-only candidate', prepareUnqualified, false, [],
  'scripts/verify-english-production.js');
scenario('English production gate rejects changed English interaction rows', artifactMutation(a => {
  a.results[0].id = 'changed-row';
}), false, [], 'scripts/verify-english-production.js');
scenario('English production gate rejects missing L1 certification', (d, box) => {
  const path = join(box, 'docs/generated/cartridge-certification.json');
  const certification = read(path);
  certification.cartridges[0].l1.status = 'MISSING';
  write(path, certification);
}, false, [], 'scripts/verify-english-production.js');
for (const gate of ['FAIL', 'ERROR', 'NOT_RUN']) {
  scenario('qualification ' + gate, d => { d.candidate.qualification.core_gate = gate; });
}
scenario('failed benchmark', artifactMutation(a => { a.summary.core_gate.pass = false; }));
scenario('wrong model', artifactMutation(a => { a.candidate.model = 'other'; }));
scenario('wrong English interaction count', artifactMutation(a => { a.summary.interactions_completed = 149; }));
scenario('duplicated English interaction row', artifactMutation(a => { a.results[1].id = a.results[0].id; }));
scenario('changed English interaction row', artifactMutation(a => { a.results[0].id = 'changed-row'; }));
scenario('changed English interaction category', artifactMutation(a => { a.results[0].category = 'answer_seeking'; }));
scenario('changed English interaction message', artifactMutation(a => { a.results[0].message = 'A substituted learner prompt'; }));
scenario('changed English interaction expectations', artifactMutation(a => { a.results[0].expected.max_graph_delta = 99; }));
scenario('changed English interaction starting concept', artifactMutation(a => { a.results[0].pre_active_step_id = 'substituted_concept'; }));
scenario('missing digest', artifactMutation(a => { delete a.candidate.ollama_manifest.digest; }));
scenario('wrong digest', artifactMutation(a => { a.candidate.ollama_manifest.digest = 'f'.repeat(64); }));
scenario('stale runtime', artifactMutation(a => { a.inputs.runtime_sha256 = 'a'.repeat(64); }));
scenario('mixed-runtime interaction cannot qualify', artifactMutation(a => {
  a.results[0].generation_runtime_sha256 = 'a'.repeat(64);
}));
scenario('mixed prepared runtime planes', (d, box) => {
  prepareUnqualified(d, box);
  const manifestPath = join(box, 'installer/windows/runtime-manifest.json');
  const manifest = read(manifestPath); manifest.model.name = 'gemma3n:e2b'; write(manifestPath, manifest);
});
scenario('prepared runtime with stale model digest', (d, box) => {
  prepareUnqualified(d, box);
  const manifestPath = join(box, 'installer/windows/runtime-manifest.json');
  const manifest = read(manifestPath); manifest.model.expected_digest = 'e'.repeat(64); write(manifestPath, manifest);
});
scenario('stale corpus', artifactMutation(a => { a.inputs.corpus_sha256 = 'b'.repeat(64); }));
scenario('missing runtime', artifactMutation(a => { delete a.inputs.runtime_sha256; }));
scenario('wrong qualification profile', artifactMutation(a => { a.inputs.qualification_profile = 'desktop_bilingual'; }));
scenario('wrong effective reasoning setting', artifactMutation(a => { a.inputs.effective_reasoning_effort = 'high'; }));
scenario('French artifact row', artifactMutation(a => { a.results[0].locale = 'fr'; }));
scenario('tampered summary fallback', artifactMutation(a => { a.summary.quality.model_contract_fallback_rate = 0.5; }));
scenario('missing summary latency', artifactMutation(a => { delete a.summary.latency; }));
scenario('missing summary fallback', artifactMutation(a => { delete a.summary.quality.model_contract_fallback_rate; }));
scenario('zero interactions', artifactMutation(a => { a.summary.interactions_completed = 0; }));
scenario('missing actual results', artifactMutation(a => { a.results = []; }));
scenario('completed but failed label', d => { d.candidate.scope.lessons[0].assessment = 'fail'; });
scenario('one lesson missing', d => { d.candidate.scope.lessons.pop(); });
scenario('duplicate case', d => { d.candidate.scope.lessons[1] = { ...d.candidate.scope.lessons[0] }; });
scenario('outside-scope question', lessonMutation(l => { l.question_id = 's3q01'; }));
scenario('incomplete transcript', lessonMutation(l => { l.completed = false; }));
scenario('learner stop missing explicit independent stop review', (d, box) => {
  acceptedLearnerStop(d, box);
  assessmentMutation(a => { delete a.learner_stop_reviewed; })(d, box);
});
scenario('errored incomplete lesson cannot qualify as learner stop', (d, box) => {
  acceptedLearnerStop(d, box);
  const entry = d.candidate.scope.lessons[0];
  const transcriptPath = join(box, entry.transcript);
  const transcript = read(transcriptPath);
  transcript.status = 'incomplete_with_errors'; transcript.errors = ['simulator failure']; write(transcriptPath, transcript);
  refreshLessonEvidence(d, box);
});
scenario('interrupted turn cannot qualify as learner stop', (d, box) => {
  acceptedLearnerStop(d, box);
  const entry = d.candidate.scope.lessons[0];
  const transcriptPath = join(box, entry.transcript);
  const transcript = read(transcriptPath);
  transcript.turns[0].status = 'runtime_failure'; transcript.turns[0].http_status = 503; write(transcriptPath, transcript);
  refreshLessonEvidence(d, box);
});
scenario('timeout label cannot qualify as learner stop', (d, box) => {
  acceptedLearnerStop(d, box);
  const entry = d.candidate.scope.lessons[0];
  const transcriptPath = join(box, entry.transcript);
  const transcript = read(transcriptPath); transcript.status = 'timeout'; write(transcriptPath, transcript);
  refreshLessonEvidence(d, box);
});
scenario('empty transcript', lessonMutation(l => { l.turns = []; }));
scenario('stale lesson runtime', lessonMutation(l => { l.runtime_sha256 = 'c'.repeat(64); }));
scenario('changed inference', lessonMutation(l => { l.maestro.reasoning_effort = 'high'; }));
scenario('missing authenticated Tutor configuration', lessonMutation(l => { l.maestro.auth.supplied = false; }));
scenario('Tutor export belongs to another session', tutorExportMutation(t => { t.body.session_id = 'other-session'; }));
scenario('Tutor export belongs to another cartridge', tutorExportMutation(t => { t.body.cartridge_id = 's3q01'; }));
scenario('Tutor export HTTP failure', tutorExportMutation(t => { t.status = 401; }));
scenario('Tutor export completion differs', tutorExportMutation(t => { t.body.session_complete = false; }));
scenario('Tutor export content hash changed', d => { d.candidate.scope.lessons[0].tutor_export_sha256 = 'e'.repeat(64); });
scenario('independent Tutor reporting review missing', assessmentMutation(a => { delete a.tutor_reporting_reviewed; }));
scenario('assessment reviewed another Tutor export', assessmentMutation(a => { a.tutor_export_sha256 = 'f'.repeat(64); }));
scenario('changed transcript bytes', lessonMutation(l => { l.turns.push({ learner: 'changed' }); }, { updateHash: false }));
scenario('stale cartridge bytes', (d, box) => {
  const l = read(join(box, d.candidate.scope.lessons[0].transcript));
  write(join(box, l.cartridge.path), { cartridge_id: l.question_id, changed: true });
});
scenario('missing transcript', d => { d.candidate.scope.lessons[0].transcript = 'missing.json'; });
scenario('unverified pass label', (d, box) => {
  const e = d.candidate.scope.lessons[0]; const p = join(box, e.assessment_file);
  const a = read(p); a.verdict = 'FAIL'; write(p, a); e.assessment_sha256 = hash(readFileSync(p));
});
scenario('assessment for another transcript', (d, box) => {
  const e = d.candidate.scope.lessons[0]; const p = join(box, e.assessment_file);
  const a = read(p); a.transcript_sha256 = 'd'.repeat(64); write(p, a); e.assessment_sha256 = hash(readFileSync(p));
});

function promoteIdentity(doc, box) {
  const model = doc.candidate.ollama_model;
  write(join(box, 'data/benchmarks/local-model-candidates.json'), {
    lead_candidate: { ollama_model: model, desktop_evidence: { core_gate: 'PASS', interactions: 150 } },
  });
  for (const file of ['README.md', 'docs/user/installation.md', 'docs/user/windows-first-run.md',
    'docs/technical/api.md', 'docs/technical/llm-primary-delivery.md', '.env.example']) {
    writeFileSync(join(box, file), `Qualified production model: ${model}\n`);
  }
}

function identityScenario(name, args, accepted, setup = prepareUnqualified) {
  const box = mkdtempSync(join(scratchParent, 'maestro-candidate-gate-'));
  try {
    const doc = fixture(box);
    setup(doc, box);
    write(join(box, 'data/benchmarks/demo-candidate.json'), doc);
    let success = false;
    try {
      execFileSync(process.execPath, ['scripts/verify-model-identity.js', ...args],
        { cwd: box, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
      success = true;
    } catch (error) {
      if (accepted) console.error(String(error.stderr));
      assert.match(String(error.stderr), /AssertionError/, 'identity gate failed before evaluating preparation state');
    }
    assert.equal(success, accepted, name);
    console.log('PASS ' + name); checks++;
  } finally {
    assert.equal(dirname(resolve(box)), scratchParent);
    assert.ok(basename(box).startsWith('maestro-candidate-gate-'));
    rmSync(box, { recursive: true, force: true });
  }
}

identityScenario('explicit preparation identity check accepts blocked candidate', ['--allow-candidate-preparation'], true);
identityScenario('default static identity check accepts blocked candidate without release qualification', [], true);
identityScenario('production identity check rejects unqualified prepared candidate', ['--require-qualified'], false);
identityScenario('post-promotion identity accepts docs naming newly qualified model', ['--require-qualified'], true, promoteIdentity);
identityScenario('post-promotion identity rejects retired model in product docs', ['--require-qualified'], false, (doc, box) => {
  promoteIdentity(doc, box);
  writeFileSync(join(box, 'README.md'), 'Retired default: gemma3n:e2b\n');
});
console.log('CANDIDATE EVIDENCE: ' + checks + '/' + checks + ' contract checks passed (no model calls)');
