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
  for (const file of ['scripts/verify-demo-candidate.js', 'lib/runtime-contract-hash.js']) {
    mkdirSync(dirname(join(box, file)), { recursive: true });
    cpSync(join(root, file), join(box, file));
  }
  write(join(box, 'package.json'), { type: 'module' });
  write(join(box, 'package-lock.json'), {});
  write(join(box, 'data/providers/llm.json'), read(join(root, 'data/providers/llm.json')));
  write(join(box, 'installer/windows/runtime-manifest.json'), read(join(root, 'installer/windows/runtime-manifest.json')));
  for (const file of ['server.js', 'student-engine/run.js', 'student-engine/report.js']) {
    mkdirSync(dirname(join(box, file)), { recursive: true });
    writeFileSync(join(box, file), 'export {};\n');
  }
  const corpusPath = join(box, 'data/benchmarks/local-tutor-corpus.json');
  write(corpusPath, { fixture: true });
  const runtime = execFileSync(process.execPath, ['--input-type=module', '-e',
    "import {runtimeContractSha256} from './lib/runtime-contract-hash.js'; console.log(runtimeContractSha256())"],
  { cwd: box, encoding: 'utf8' }).trim();
  const doc = read(join(root, 'data/benchmarks/demo-candidate.json'));
  const c = doc.candidate;
  c.qualification = { status: 'QUALIFIED', core_gate: 'PASS', interactions: 300,
    release_artifacts: 1, blocks_publishing: false };
  c.scope.completed_lessons = 12;
  c.scope.lessons = [];
  for (const question of c.scope.questions) {
    const cartridge = 'data/cartridges/fixture/' + question + '.json';
    write(join(box, cartridge), { cartridge_id: question });
    for (const persona of c.scope.personas) {
      const id = question + '-' + persona;
      const transcript = 'data/benchmarks/lessons/' + id + '.json';
      const assessment = 'data/benchmarks/assessments/' + id + '.json';
      write(join(box, transcript), {
        question_id: question, persona, locale: 'en', completed: true,
        turns: [{ learner: 'Independent fixture reasoning', tutor: 'Fixture feedback' }],
        runtime_sha256: runtime,
        maestro: { model: c.ollama_model, model_digest: c.pin.digest_sha256,
          reasoning_effort: 'none', tutor_profile: 'local' },
        cartridge: { path: cartridge, sha256: hash(readFileSync(join(box, cartridge))) },
      });
      const transcriptHash = hash(readFileSync(join(box, transcript)));
      write(join(box, assessment), { question_id: question, persona, verdict: 'PASS',
        transcript_sha256: transcriptHash,
        assessor: { fresh_session: true, given_expected_verdict: false } });
      c.scope.lessons.push({ id, transcript, transcript_sha256: transcriptHash,
        assessment: 'pass', assessment_file: assessment,
        assessment_sha256: hash(readFileSync(join(box, assessment))) });
    }
  }
  write(join(box, ARTIFACT), {
    schema_version: 'maestro-local-model-comparison-v1', role: 'desktop_ollama_prefilter',
    candidate: { provider: 'ollama', model: c.ollama_model, ollama_manifest: { digest: c.pin.digest_sha256 } },
    inputs: { runtime_sha256: runtime, corpus_sha256: hash(readFileSync(corpusPath)) },
    summary: { core_gate: { pass: true }, interactions_completed: 300 },
    results: Array.from({ length: 300 }, (_, id) => ({ id })),
  });
  write(join(box, 'data/benchmarks/release-evidence/gemma3n-e2b_historical.json'), { historical: true });
  return doc;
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
function scenario(name, mutate = () => {}, accepted = false) {
  const box = mkdtempSync(join(scratchParent, 'maestro-candidate-gate-'));
  try {
    const doc = fixture(box);
    mutate(doc, box);
    write(join(box, 'data/benchmarks/demo-candidate.json'), doc);
    let success = false;
    try {
      execFileSync(process.execPath, ['scripts/verify-demo-candidate.js'],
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
for (const gate of ['FAIL', 'ERROR', 'NOT_RUN']) {
  scenario('qualification ' + gate, d => { d.candidate.qualification.core_gate = gate; });
}
scenario('failed benchmark', artifactMutation(a => { a.summary.core_gate.pass = false; }));
scenario('wrong model', artifactMutation(a => { a.candidate.model = 'other'; }));
scenario('missing digest', artifactMutation(a => { delete a.candidate.ollama_manifest.digest; }));
scenario('wrong digest', artifactMutation(a => { a.candidate.ollama_manifest.digest = 'f'.repeat(64); }));
scenario('stale runtime', artifactMutation(a => { a.inputs.runtime_sha256 = 'a'.repeat(64); }));
scenario('stale corpus', artifactMutation(a => { a.inputs.corpus_sha256 = 'b'.repeat(64); }));
scenario('missing runtime', artifactMutation(a => { delete a.inputs.runtime_sha256; }));
scenario('zero interactions', artifactMutation(a => { a.summary.interactions_completed = 0; }));
scenario('missing actual results', artifactMutation(a => { a.results = []; }));
scenario('completed but failed label', d => { d.candidate.scope.lessons[0].assessment = 'fail'; });
scenario('only eleven lessons', d => { d.candidate.scope.lessons.pop(); });
scenario('duplicate case', d => { d.candidate.scope.lessons[1] = { ...d.candidate.scope.lessons[0] }; });
scenario('outside-scope question', lessonMutation(l => { l.question_id = 's3q01'; }));
scenario('incomplete transcript', lessonMutation(l => { l.completed = false; }));
scenario('empty transcript', lessonMutation(l => { l.turns = []; }));
scenario('stale lesson runtime', lessonMutation(l => { l.runtime_sha256 = 'c'.repeat(64); }));
scenario('changed inference', lessonMutation(l => { l.maestro.reasoning_effort = 'high'; }));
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
console.log('CANDIDATE EVIDENCE: ' + checks + '/' + checks + ' contract checks passed (no model calls)');
