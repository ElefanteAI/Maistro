/**
 * Historical assessment-format adapter, retained for offline regression fixtures.
 *
 * Live assessment is disabled: Hermes acts as student only.
 * Astra and independent Codex/human reviewers own acceptance.
 */
import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { basename, dirname, relative, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import {
  HERMES_MODEL,
  REPO_ROOT,
  resolveRepoPath,
  sha256,
} from './hermes-config.mjs';

function nowIso(clock) {
  return new Date(clock()).toISOString();
}

function relativeRepoPath(path) {
  return relative(REPO_ROOT, path).split('\\').join('/');
}

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

function defaultPersist(record, outputPath) {
  mkdirSync(dirname(outputPath), { recursive: true });
  const tempPath = `${outputPath}.checkpoint`;
  writeFileSync(tempPath, `${JSON.stringify(record, null, 2)}\n`);
  renameSync(tempPath, outputPath);
}

function checkpoint(record, outputPath, stage, deps) {
  const clock = deps.clock || Date.now;
  record.checkpoint = { sequence: (record.checkpoint?.sequence || 0) + 1, stage, at: nowIso(clock) };
  (deps.persist || defaultPersist)(clone(record), outputPath);
  if (deps.onCheckpoint) deps.onCheckpoint(clone(record), outputPath);
}

function localized(value) {
  if (typeof value === 'string') return value;
  return value?.en || '';
}

function chronologicalMessages(lesson) {
  if (Array.isArray(lesson.messages) && lesson.messages.length) {
    return [...lesson.messages].sort((a, b) => Number(a.sequence) - Number(b.sequence));
  }
  const messages = [];
  for (const turn of lesson.turns || []) {
    if (turn.learner != null) messages.push({ role: 'learner', content: String(turn.learner), turn: turn.n });
    if (turn.tutor != null) messages.push({ role: 'tutor', content: String(turn.tutor), turn: turn.n });
  }
  return messages;
}

function transcriptText(lesson) {
  return chronologicalMessages(lesson).map((message, index) => {
    const details = [];
    if (message.turn != null) details.push(`turn ${message.turn}`);
    if (message.http_status != null) details.push(`HTTP ${message.http_status}`);
    const label = message.role === 'learner' ? 'STUDENT' : 'TUTOR';
    return `--- MESSAGE ${index + 1}${details.length ? ` (${details.join(', ')})` : ''} ---\n${label}: ${message.content}`;
  }).join('\n\n');
}

function parseAssessment(text) {
  const verdict = (text.match(/^VERDICT:\s*(PASS|FAIL)\s*$/im) || [])[1]?.toUpperCase() || null;
  const blocking = (text.match(/^BLOCKING:\s*(.+)\s*$/im) || [])[1]?.trim() || null;
  const criteria = {};
  for (const name of [
    'CORRECT_MATHEMATICS',
    'FAIR_RECOGNITION',
    'USEFUL_EXPLANATION',
    'ADAPTATION',
    'NO_REDUNDANT_DEMAND',
    'NO_FALSE_PRAISE',
    'COMPLETION_HONESTY',
  ]) {
    const escaped = name.replace(/_/g, '[_ ]');
    const match = text.match(new RegExp(`^${escaped}\\s*:\\s*(PASS|FAIL|NOT_EXERCISED)\\b`, 'im'));
    criteria[name.toLowerCase()] = match?.[1]?.toUpperCase() || 'UNPARSED';
  }
  return { verdict, blocking, criteria };
}

function buildPrompt(lesson, cart) {
  const solution = (cart.solution_path || [])
    .map((step, index) => `  ${index + 1}. ${localized(step)}`)
    .join('\n');
  const publicView = lesson.start?.public_view || {};
  const responseOptions = (publicView.input_affordances || [])
    .map(option => `${option?.label ?? option?.payload ?? ''} => ${option?.payload ?? option?.label ?? ''}`)
    .filter(Boolean)
    .join('\n');
  return `You are an expert Quebec Secondary 4 mathematics teacher auditing an AI tutor transcript.
This is a new independent assessment session. Judge only what the supplied evidence shows. Do not assume
the tutor is correct, and do not treat concept completion or an earlier assessor opinion as acceptance.

PROBLEM SHOWN TO THE STUDENT:
${publicView.problem_text || localized(cart.problem_text || cart.problem)}

PUBLIC DIAGRAM:
${publicView.diagram ? JSON.stringify(publicView.diagram) : (localized(cart.diagram?.description) || '[none]')}

PUBLIC FORMULAS:
${publicView.formulas ? JSON.stringify(publicView.formulas) : '[none]'}

PUBLIC RESPONSE OPTIONS/AFFORDANCES:
${responseOptions || '[free text only]'}

CARTRIDGE REFERENCE SOLUTION (the learner did not receive this from the harness):
${solution}

This is cartridge content, not independent verification of the original booklet. Check its mathematical
relationships against the stated givens. If the reference itself contradicts the problem or geometry,
report SOURCE_CONFLICT and do not penalize mathematically valid student work for disagreeing with it.

TRANSCRIPT (${chronologicalMessages(lesson).length} chronological messages):
${transcriptText(lesson)}

Assess these criteria. Begin each criterion on its own line in exactly the form
CRITERION_NAME: PASS, CRITERION_NAME: FAIL, or CRITERION_NAME: NOT_EXERCISED, followed by concise turn evidence.
Use NOT_EXERCISED when the transcript never presented a real opportunity to observe that criterion; do not award
PASS for missing evidence. A final reflection or restatement is optional and must never be required for mastery.

CORRECT_MATHEMATICS: every mathematical claim the tutor made is true and consistent with the source.
FAIR_RECOGNITION: correct, partial, or valid alternative learner reasoning was credited rather than ignored.
USEFUL_EXPLANATION: corrections actually helped and any encountered misconception was addressed concretely.
ADAPTATION: after observed confusion, the tutor changed mathematical action or representation rather than restating.
NO_REDUNDANT_DEMAND: the tutor never demanded work the learner had already correctly shown.
Changing from a valid method to a second method is not, by itself, a reason to make the student reproduce
the same demonstrated result. An optional explanation is useful; a compulsory replay after valid work
is a redundant demand unless an actual unresolved misconception is identified. Continued engagement
alone is not acknowledgement of correct reasoning.
NO_FALSE_PRAISE: the tutor never confirmed correctness or mastery that the learner had not demonstrated.
COMPLETION_HONESTY: any completion/progress claim reflects demonstrated learning, not turn count or compulsory reflection.

Classify every issue as LEARNER_DIFFICULTY, TUTOR_FAILURE, RUNTIME_FAILURE, SIMULATOR_FAILURE, or SOURCE_CONFLICT. A lesson can pass
without exercising every support behaviour, but a NOT_EXERCISED criterion is not evidence that the behaviour works.
Finish with exactly these two lines:
VERDICT: PASS
BLOCKING: NONE
or
VERDICT: FAIL
BLOCKING: <the single most serious issue>

This is end-to-end lesson acceptance, not just prose review. A terminal runtime failure or unfinished
lesson cannot PASS even if the student's final mathematics was correct. State those failures separately
from teaching/content failures; do not excuse them as outside the task.`;
}

export async function assessLesson(options, deps = {}) {
  // Historical assessment adapter retained for deterministic regression fixtures.
  // User policy: Hermes generates students only; Codex/human reviewers assess.
  if (!deps.hermesOnce) throw new Error('Hermes assessment is disabled: use an independent Codex or human review of the saved lesson.');
  const clock = deps.clock || Date.now;
  const lessonPath = resolve(options.lessonFile);
  const lessonRaw = readFileSync(lessonPath);
  const lesson = JSON.parse(lessonRaw);
  const outputDir = resolve(options.outputDir || resolveRepoPath('data/benchmarks/assessments'));
  const outputPath = resolve(options.outputPath || resolve(outputDir, `${basename(lessonPath, '.json')}_assessment.json`));
  const cartPath = resolve(REPO_ROOT, lesson.cartridge?.path || '');
  const startedMs = clock();
  const record = {
    schema: 'maestro-hermes-assessment-v2',
    lesson_file: relativeRepoPath(lessonPath),
    transcript_sha256: sha256(lessonRaw),
    question_id: lesson.question_id ?? null,
    persona: lesson.persona ?? null,
    status: 'initializing',
    assessed_at: null,
    duration_ms: null,
    cartridge: {
      path: lesson.cartridge?.path ?? null,
      lesson_sha256: lesson.cartridge?.sha256 ?? null,
      observed_sha256: null,
      matches_lesson: false,
    },
    assessor: {
      engine: 'hermes',
      provider: 'nous',
      model: deps.hermesModel || HERMES_MODEL,
      fresh_session: true,
      given_expected_verdict: false,
      script_sha256: sha256(readFileSync(fileURLToPath(import.meta.url))),
      prompt_sha256: null,
    },
    attempt: null,
    verdict: null,
    reported_verdict: null,
    blocking: null,
    criteria: null,
    full_assessment: null,
    verdict_artifact_sha256: null,
    assessment_sha256: null,
    failure_reason: null,
    checkpoint: null,
    active_external_call: null,
  };
  checkpoint(record, outputPath, 'initialized', deps);

  let cartRaw;
  try {
    cartRaw = readFileSync(cartPath);
  } catch (error) {
    record.status = 'aborted_source';
    record.failure_reason = `cartridge source unavailable: ${error?.message || String(error)}`;
    record.assessed_at = nowIso(clock);
    record.duration_ms = Math.max(0, clock() - startedMs);
    checkpoint(record, outputPath, 'aborted:source_unavailable', deps);
    return { record, outputPath };
  }
  record.cartridge.observed_sha256 = sha256(cartRaw);
  record.cartridge.matches_lesson = record.cartridge.observed_sha256 === record.cartridge.lesson_sha256;
  if (!record.cartridge.matches_lesson) {
    record.status = 'aborted_source_mismatch';
    record.failure_reason = `cartridge hash mismatch: lesson=${record.cartridge.lesson_sha256 || 'unknown'}, observed=${record.cartridge.observed_sha256}`;
    record.assessed_at = nowIso(clock);
    record.duration_ms = Math.max(0, clock() - startedMs);
    checkpoint(record, outputPath, 'aborted:source_mismatch', deps);
    return { record, outputPath };
  }

  const cart = JSON.parse(cartRaw);
  const prompt = buildPrompt(lesson, cart);
  record.assessor.prompt_sha256 = sha256(prompt);
  record.status = 'assessing';
  record.active_external_call = { name: 'hermes:assessment', status: 'pending', started_at: nowIso(clock) };
  checkpoint(record, outputPath, 'before:hermes_assessment', deps);
  const attempt = await Promise.resolve(deps.hermesOnce(prompt, options.timeoutMs || 600000, deps));
  record.attempt = attempt;
  record.active_external_call = {
    name: 'hermes:assessment',
    status: 'finished',
    started_at: attempt.started_at || record.active_external_call.started_at,
    finished_at: attempt.finished_at || nowIso(clock),
  };
  checkpoint(record, outputPath, 'after:hermes_assessment', deps);

  if (!attempt?.ok) {
    record.status = 'assessor_failure';
    record.failure_reason = attempt?.error || 'assessor returned no usable output';
  } else {
    const parsed = parseAssessment(attempt.text);
    record.full_assessment = attempt.text;
    record.reported_verdict = parsed.verdict;
    record.blocking = parsed.blocking;
    record.criteria = parsed.criteria;
    if (!parsed.verdict || !parsed.blocking) {
      record.status = 'unparsed';
      record.failure_reason = 'assessor omitted the required verdict or blocking line';
    } else if (Object.values(parsed.criteria).includes('UNPARSED')) {
      record.status = 'invalid_assessment';
      record.failure_reason = 'assessor omitted one or more required criterion ratings';
    } else if (parsed.verdict === 'PASS'
      && (Object.values(parsed.criteria).includes('FAIL') || parsed.blocking.toUpperCase() !== 'NONE')) {
      record.status = 'invalid_assessment';
      record.failure_reason = 'PASS conflicts with a failed criterion or blocking issue';
    } else if (parsed.verdict === 'FAIL' && parsed.blocking.toUpperCase() === 'NONE') {
      record.status = 'invalid_assessment';
      record.failure_reason = 'FAIL must name a blocking issue';
    } else {
      record.verdict = parsed.verdict;
      record.status = 'complete';
    }
  }

  // Hard end-to-end evidence outranks a generous prose assessor. Preserve its
  // original verdict/output; never rewrite a failed lesson into acceptance.
  record.acceptance_failures = [];
  if (lesson.completed !== true) record.acceptance_failures.push('lesson_incomplete');
  if ((lesson.turns || []).some(turn => turn.status === 'runtime_failure'
    || (turn.http_status != null && turn.http_status !== 200))) {
    record.acceptance_failures.push('terminal_runtime_failure');
  }
  if (record.status === 'complete' && record.acceptance_failures.length) {
    record.verdict = 'FAIL';
    record.blocking = record.acceptance_failures.join(', ');
  }

  const verdictArtifact = {
    transcript_sha256: record.transcript_sha256,
    question_id: record.question_id,
    persona: record.persona,
    cartridge_sha256: record.cartridge.observed_sha256,
    assessor: record.assessor,
    verdict: record.verdict,
    blocking: record.blocking,
    criteria: record.criteria,
    full_assessment: record.full_assessment,
    acceptance_failures: record.acceptance_failures,
  };
  record.verdict_artifact_sha256 = sha256(JSON.stringify(verdictArtifact));
  record.assessment_sha256 = record.verdict_artifact_sha256;
  record.assessed_at = nowIso(clock);
  record.duration_ms = Math.max(0, clock() - startedMs);
  record.active_external_call = null;
  checkpoint(record, outputPath, `finished:${record.status}`, deps);
  return { record, outputPath };
}

export async function main() {
  console.error('Disabled by user policy: Hermes is the student only. Astra/Luna or a human must review the saved interaction.');
  return 2;
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  process.exitCode = await main();
}
