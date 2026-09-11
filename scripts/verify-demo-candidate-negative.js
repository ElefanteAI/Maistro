/**
 * Negative-case exercise for the strengthened candidate-qualification gate.
 *
 * The orchestrator observed that the previous gate accepted any core result other
 * than NOT_RUN (including FAIL) and trusted filenames and `completed_lessons: 12`
 * rather than passed assessments. This harness constructs forged QUALIFIED states
 * in a scratch directory and asserts the gate REJECTS each one.
 *
 * If any case is admitted, the gate does not keep its stated promise.
 */
import { mkdirSync, writeFileSync, rmSync, cpSync, existsSync, readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';

const NODE = process.execPath;
const SANDBOX = 'tmp/gate-sandbox';
const cases = [];

function runGate() {
  try {
    const out = execFileSync(NODE, ['scripts/verify-demo-candidate.js'], {
      cwd: SANDBOX, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'],
    });
    return { exit: 0, out };
  } catch (err) {
    return { exit: err.status ?? 1, out: `${err.stdout || ''}${err.stderr || ''}` };
  }
}

function scenario(name, mutate, { mustReject = true } = {}) {
  rmSync(SANDBOX, { recursive: true, force: true });
  mkdirSync(join(SANDBOX, 'scripts'), { recursive: true });
  mkdirSync(join(SANDBOX, 'data/benchmarks/release-evidence'), { recursive: true });
  mkdirSync(join(SANDBOX, 'data/providers'), { recursive: true });
  mkdirSync(join(SANDBOX, 'installer/windows'), { recursive: true });
  cpSync('scripts/verify-demo-candidate.js', join(SANDBOX, 'scripts/verify-demo-candidate.js'));
  cpSync('data/providers/llm.json', join(SANDBOX, 'data/providers/llm.json'));
  cpSync('installer/windows/runtime-manifest.json', join(SANDBOX, 'installer/windows/runtime-manifest.json'));
  // Retired-model artifacts must exist for the preservation check.
  for (const f of ['gemma3n-e2b_2026-09-05T18-19-48-369Z.json']) {
    const src = join('data/benchmarks/release-evidence', f);
    if (existsSync(src)) cpSync(src, join(SANDBOX, 'data/benchmarks/release-evidence', f));
  }
  const doc = JSON.parse(readFileSync('data/benchmarks/demo-candidate.json', 'utf8'));
  mutate(doc, SANDBOX);
  writeFileSync(join(SANDBOX, 'data/benchmarks/demo-candidate.json'), JSON.stringify(doc, null, 2));

  const { exit, out } = runGate();
  const rejected = exit !== 0;
  const pass = mustReject ? rejected : !rejected;
  cases.push({ name, pass, rejected });
  const reason = (out.match(/AssertionError[^\n]*?:\s*([^\n]{0,120})/) || [])[1]
    || (out.match(/rejected \(([^)]{0,90})/) || [])[1] || '';
  console.log(`  ${pass ? 'ok  ' : 'FAIL'} ${mustReject ? 'rejects' : 'accepts'}: ${name}`);
  if (reason && pass && mustReject) console.log(`         reason: ${reason.trim()}`);
}

const ARTIFACT = 'gemma4-e2b-it-qat_2026-09-11T00-00-00-000Z.json';
const PIN = '07ea59a474013479c8b6b802bef095c40e964a1d776ba02f264c0e30e1aede0c';

function qualify(doc, { gate = 'PASS', model = 'gemma4:e2b-it-qat', digest = PIN,
  hashes = true, interactions = 300, lessons = 12, assessment = 'pass', transcripts = true } = {}, box) {
  doc.candidate.qualification = {
    status: 'QUALIFIED', core_gate: gate, interactions, release_artifacts: 1, blocks_publishing: false,
  };
  doc.candidate.scope.completed_lessons = lessons;
  doc.candidate.scope.lessons = Array.from({ length: lessons }, (_, i) => {
    const id = `lesson-${i + 1}`;
    const transcript = `data/benchmarks/lessons/${id}.json`;
    if (transcripts) {
      mkdirSync(join(box, 'data/benchmarks/lessons'), { recursive: true });
      writeFileSync(join(box, transcript), '{}');
    }
    return { id, assessment: i === 0 ? assessment : 'pass', transcript };
  });
  const artifact = {
    model, core_gate: gate, interactions, model_digest: digest,
    ...(hashes ? { runtime_sha256: 'a'.repeat(64), corpus_sha256: 'b'.repeat(64) } : {}),
  };
  writeFileSync(join(box, 'data/benchmarks/release-evidence', ARTIFACT), JSON.stringify(artifact));
}

console.log('\nNEGATIVE CASES — each forged QUALIFIED state must be REJECTED\n');

scenario('core_gate = FAIL', (d, b) => qualify(d, { gate: 'FAIL' }, b));
scenario('core_gate = ERROR', (d, b) => qualify(d, { gate: 'ERROR' }, b));
scenario('core_gate = NOT_RUN', (d, b) => qualify(d, { gate: 'NOT_RUN' }, b));
scenario('artifact filename right, contents are a different model', (d, b) => qualify(d, { model: 'gemma3n:e2b' }, b));
scenario('stale evidence: digest does not match the pin', (d, b) => qualify(d, { digest: 'f'.repeat(64) }, b));
scenario('stale evidence: runtime/corpus hashes absent', (d, b) => qualify(d, { hashes: false }, b));
scenario('zero interactions', (d, b) => qualify(d, { interactions: 0 }, b));
scenario('completed but one lesson FAILED', (d, b) => qualify(d, { assessment: 'fail' }, b));
scenario('completed but one lesson unassessed', (d, b) => qualify(d, { assessment: 'review' }, b));
scenario('only 11 of 12 lessons recorded', (d, b) => qualify(d, { lessons: 11 }, b));
scenario('lesson cites a missing transcript', (d, b) => qualify(d, { transcripts: false }, b));
scenario('completed_lessons=12 but no lesson records at all', (d, b) => {
  qualify(d, {}, b);
  d.candidate.scope.lessons = [];
  d.candidate.scope.completed_lessons = 12;
});
scenario('empty artifact file with a correct-looking name', (d, b) => {
  qualify(d, {}, b);
  writeFileSync(join(b, 'data/benchmarks/release-evidence', ARTIFACT), '{}');
});

console.log('\nPOSITIVE CONTROL — a fully valid QUALIFIED state must be ACCEPTED\n');
scenario('complete, content-verified evidence', (d, b) => qualify(d, {}, b), { mustReject: false });

rmSync(SANDBOX, { recursive: true, force: true });
const failed = cases.filter(c => !c.pass);
console.log(`\n${cases.length - failed.length}/${cases.length} gate behaviors correct`);
if (failed.length) {
  console.log('INCORRECT:');
  for (const f of failed) console.log(`  - ${f.name}`);
  process.exit(1);
}
console.log('CANDIDATE GATE NEGATIVE CASES: ALL CORRECT');
