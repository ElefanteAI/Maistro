#!/usr/bin/env node
// Deterministic, zero-provider checks for hermes-qualification-batch.mjs.
// The factory coordinator runs this once and retains its complete output.
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync, readFileSync, cpSync, copyFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { resolve, join, basename, dirname, relative } from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import {
  executeAuthorizedQualificationBatch,
  validateQualificationAuthorization,
  loadCandidate,
  createFactoryCheckpoint,
  settleFactoryExecutionBeforeLockRelease,
  runHermesQualificationBatch,
} from './hermes-qualification-batch.mjs';
import { openDevelopmentFactoryLedger } from '../lib/development-factory-ledger.js';
import { intakeDevelopmentFactoryTask, markDevelopmentFactoryTaskReady } from '../lib/development-factory-queue.js';

const hash = value => createHash('sha256').update(value).digest('hex');
const personas = ['lazy', 'normal', 'challenger', 'misconception'];
const questions = Array.from({ length: 24 }, (_, index) => `S4Q${String(index + 1).padStart(2, '0')}`);
const config = {
  HERMES_MODEL: 'mock/no-provider', MAX_HERMES_TURNS: 14,
  NOUS_INFERENCE_HOSTS: ['mock.invalid'], CARTS: Object.fromEntries(questions.map(q => [q, `cartridges/${q}.json`])),
  normalizePersona(persona) { return personas.includes(persona) ? { canonical: persona } : null; },
};
const pin = { scope: { questions, personas, required_lessons: 96 } };
const authorization = {
  schema: 'maestro-hermes-run-authorization-v1', status: 'ACTIVE',
  requested_limits: {
    provider: 'nous', model: config.HERMES_MODEL, cases: 96, max_attempts_per_case: 1,
    concurrency: 1, max_turns_per_case: 14, max_hermes_invocations: 1344,
    max_upstream_requests: 1344, upstream_host: 'mock.invalid', max_cost_usd: 0,
    toolsets: [], safe_mode: true, configured_fallbacks: false, failure_action: 'retain; no retry',
  },
  data_scope: {
    sends: ['public problem text', 'public diagram accessibility description', 'public response options', 'full visible student and tutor message history', 'synthetic persona instructions and applicable misconception cue'],
    excludes: ['learner identity', 'answer key', 'private solution or concept graph', 'tutor-only analytics'],
  },
  cases: questions.flatMap(question => personas.map(persona => ({ question, persona, max_attempts: 1, cartridge_sha256: 'a'.repeat(64) }))),
};

function fixture(overrides = {}) {
  const root = mkdtempSync(join(tmpdir(), 'maestro-hermes-batch-'));
  const evidenceRoot = join(root, 'canonical-evidence');
  mkdirSync(evidenceRoot);
  const authPath = join(root, 'authorization.json');
  writeFileSync(authPath, '{}');
  let lessonCalls = 0;
  let exportCalls = 0;
  let lastRecord = null;
  const runLesson = async (options, deps) => {
    lessonCalls += 1;
    const record = overrides.recordFor?.(options, lessonCalls) || {
      status: 'completed', completed: true,
      question_id: options.questionId,
      session_id: `session-${lessonCalls}`, cartridge_id: options.questionId,
      state: { session_complete: true, all_lit: true },
      turns: Array.from({ length: 14 }, () => ({
        learner_generation: { request_meter: { upstream_requests_started: 1, blocked_local_retries: 0 } },
        chat_attempts: [{}],
      })), errors: [],
    };
    lastRecord = record;
    writeFileSync(options.outputPath, `${JSON.stringify(record)}\n`);
    deps.onCheckpoint(record, options.outputPath);
    if (overrides.failAfterCheckpoint) throw new Error(overrides.failAfterCheckpoint);
    return { record, outputPath: options.outputPath };
  };
  const fetchImpl = async url => {
    exportCalls += 1;
    const current = overrides.exportFor?.(url, exportCalls);
    const sessionId = new URL(url).searchParams.get('session_id');
    const cartridgeId = new URL(url).searchParams.get('cartridge_id');
    const body = current?.body || {
      schema: 'maestro-session-insight-v1', session_id: sessionId, cartridge_id: cartridgeId,
      session_complete: lastRecord?.completed === true,
      analytics: { mastery: { completed: lastRecord?.completed === true } },
      mastery_summary: { completed: lastRecord?.completed === true },
    };
    return { status: current?.status ?? 200, async text() { return typeof body === 'string' ? body : JSON.stringify(body); } };
  };
  return {
    root, evidenceRoot, authPath, runLesson, fetchImpl,
    counts: () => ({ lessonCalls, exportCalls }),
    clean: () => rmSync(root, { recursive: true, force: true }),
  };
}

function run(f, overrides = {}) {
  return executeAuthorizedQualificationBatch({
    taskId: 'R5-07-hermes-batch-adapter-repair', manifest: authorization,
    authorizationPath: f.authPath, batchPath: null, pin, expectedRuntimeSha256: '0'.repeat(64),
    config, baseUrl: 'http://127.0.0.1:1', evidenceRoot: f.evidenceRoot, runId: 'mock-attempt',
  }, {
    runLesson: f.runLesson, fetchImpl: f.fetchImpl, tutorToken: 'mock-token-never-persist',
    persist(path, value) { writeFileSync(path, `${JSON.stringify(value, null, 2)}\n`); },
    onCheckpoint: overrides.onCheckpoint,
    signal: overrides.signal,
  });
}

async function main() {
  const started = Date.now();
  assert.equal(validateQualificationAuthorization(authorization, config, pin).length, 96);
  const badMatrix = structuredClone(authorization);
  badMatrix.cases[0].question = questions[1];
  assert.throws(() => validateQualificationAuthorization(badMatrix, config, pin), /duplicate_case|candidate_matrix_mismatch/);

  const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
  const candidateRoot = resolve(repoRoot, '.qualification-clean');
  const expectedHead = '2381a6c448e700634342f40deb5c5ea3d94b2c0b';
  const expectedRuntime = 'b4a6dd655ea220bccfc8478f17206ded6bf763f085ce7387061acbf2db7b9d29';
  const expectedLesson = 'd12bcfa189267a392714e266c66999ebb8a9dc402015651754f0b982b2c43046';
  const expectedOverlay = '44977006f0429cc5a228821737582ad2ea292f2628cda313e41d53ba20a9366b';
  const expectedHarness = '2e61088e5c99212aea704c820484d3c62d98d848b9450125b5546db2afe9c219';
  const expectedModelDigest = '07ea59a474013479c8b6b802bef095c40e964a1d776ba02f264c0e30e1aede0c';
  const candidate = await loadCandidate(candidateRoot);
  const previousCwd = process.cwd();
  let candidatePin;
  let candidateRuntime;
  try {
    process.chdir(candidateRoot);
    candidatePin = candidate.loadCandidatePin();
    candidateRuntime = candidate.runtimeContractSha256();
  } finally { process.chdir(previousCwd); }
  const candidateHead = execFileSync('git', ['-c', `safe.directory=${candidateRoot}`, 'rev-parse', 'HEAD'], {
    cwd: candidateRoot, encoding: 'utf8',
  }).trim();
  const candidateStatus = execFileSync('git', ['-c', `safe.directory=${candidateRoot}`, 'status', '--short'], {
    cwd: candidateRoot, encoding: 'utf8',
  }).trim();
  const candidateLessonSha256 = hash(readFileSync(resolve(candidateRoot, 'scripts/hermes-lesson.mjs')));
  const overlaySha256 = hash(readFileSync(resolve(repoRoot, 'scripts/hermes-lesson.mjs')));
  const harnessSha256 = candidate.hermesLessonHarnessSha256();
  assert.equal(candidateHead, expectedHead);
  assert.equal(candidateStatus, '');
  assert.equal(candidateLessonSha256, expectedLesson);
  assert.equal(overlaySha256, expectedOverlay);
  assert.equal(harnessSha256, expectedHarness);
  assert.equal(candidate.hermesLessonHarnessSha256(), expectedHarness);
  assert.equal(candidateRuntime, expectedRuntime);
  assert.equal(candidatePin.model, 'gemma4:e2b-it-qat');
  assert.equal(candidatePin.model_digest, expectedModelDigest);
  assert.equal(candidatePin.model_digest.length, 64);
  assert.equal(candidatePin.reasoning_effort, 'none');
  assert.equal(candidatePin.tutor_profile, 'local');
  assert.equal(candidatePin.locale, 'en');

  const candidateQuestions = candidatePin.scope.questions;
  const candidatePersonas = candidatePin.scope.personas;
  const candidateAuthorization = {
    schema: 'maestro-hermes-run-authorization-v1', status: 'ACTIVE',
    requested_limits: {
      provider: 'nous', model: candidate.HERMES_MODEL, cases: 96, max_attempts_per_case: 1,
      concurrency: 1, max_turns_per_case: candidate.MAX_HERMES_TURNS,
      max_hermes_invocations: 96 * candidate.MAX_HERMES_TURNS,
      max_upstream_requests: 96 * candidate.MAX_HERMES_TURNS,
      upstream_host: candidate.NOUS_INFERENCE_HOSTS[0], max_cost_usd: 0,
      toolsets: [], safe_mode: true, configured_fallbacks: false, failure_action: 'retain; no retry',
    },
    data_scope: authorization.data_scope,
    cases: candidateQuestions.flatMap(question => candidatePersonas.map(persona => ({
      question,
      persona,
      max_attempts: 1,
      cartridge_sha256: hash(readFileSync(resolve(candidateRoot, candidate.CARTS[question]))),
    }))),
  };
  assert.equal(validateQualificationAuthorization(candidateAuthorization, candidate, candidatePin).length, 96);
  const wrongCandidateMatrix = structuredClone(candidateAuthorization);
  wrongCandidateMatrix.cases[0].question = candidateQuestions[1];
  assert.throws(() => validateQualificationAuthorization(wrongCandidateMatrix, candidate, candidatePin), /duplicate_case|candidate_matrix_mismatch/);
  const expandedConfig = { ...candidate, CARTS: { ...candidate.CARTS, S4Q25: 'data/cartridges/S4Q25.json' } };
  const uniqueOutOfMatrix = structuredClone(candidateAuthorization);
  uniqueOutOfMatrix.cases[0].question = 'S4Q25';
  assert.throws(() => validateQualificationAuthorization(uniqueOutOfMatrix, expandedConfig, candidatePin), /candidate_matrix_mismatch/);

  const positive = fixture();
  try {
    const result = await run(positive);
    assert.equal(result.batch.status, 'all_cases_recorded');
    assert.equal(result.batch.qualification, false);
    assert.equal(result.batch.cases.length, 96);
    assert.deepEqual(positive.counts(), { lessonCalls: 96, exportCalls: 96 });
    assert.equal(result.batch.observed_hermes_invocations, 1344);
    assert.equal(result.batch.observed_hermes_upstream_requests, 1344);
    assert.equal(result.batch.observed_tutor_chat_requests, 1344);
    assert(result.batch.cases.every(item => item.qualification === false && item.session_complete === true && item.all_lit === true));
    assert(result.evidencePaths.every(path => path.startsWith(positive.evidenceRoot)));
    assert(!JSON.stringify(result).includes('mock-token-never-persist'));
  } finally { positive.clean(); }

  const pendingCall = fixture({
    failAfterCheckpoint: 'mock interruption after pending Hermes checkpoint',
    recordFor: (options, index) => ({
      status: 'running', completed: false,
      question_id: options.questionId, session_id: `pending-session-${index}`, cartridge_id: options.questionId,
      active_external_call: { name: 'hermes_student_inference', status: 'pending', started_at: '2026-09-30T00:00:00.000Z' },
      state: { session_complete: false, all_lit: false }, turns: [], errors: [],
    }),
  });
  const pendingCheckpoints = [];
  try {
    await assert.rejects(run(pendingCall, {
      onCheckpoint: (record, path) => pendingCheckpoints.push({ record, path }),
    }), /mock interruption after pending Hermes checkpoint/);
    assert.equal(pendingCall.counts().lessonCalls, 1);
    assert.equal(pendingCall.counts().exportCalls, 0);
    const pending = pendingCheckpoints.find(item => item.record.active_external_call?.status === 'pending');
    assert(pending, 'pending external call checkpoint must reach the factory callback');
    assert(pending.record.paths.every(path => path.startsWith(pendingCall.evidenceRoot)));
    assert(pending.record.paths.includes(pending.path));
    assert.equal(basename(pending.path).replace(/\.json$/i, ''), hash(readFileSync(pending.path)));
    const forwarded = createFactoryCheckpoint({
      active_external_call: pending.record.active_external_call,
      paths: pending.record.paths,
      stage: pending.record.stage,
      activeCase: pending.record.activeCase,
    });
    assert.equal(forwarded.record.active_external_call.status, 'pending');
    assert.deepEqual(forwarded.record.paths, pending.record.paths);
    assert.equal(forwarded.path, pending.path);
  } finally { pendingCall.clean(); }

  let callbackStarted = false;
  let finishCallback;
  let signalCallbackStarted;
  let releaseCount = 0;
  const callbackStartedSignal = new Promise(resolveStarted => { signalCallbackStarted = resolveStarted; });
  const callbackGate = new Promise(resolveCallback => { finishCallback = resolveCallback; });
  let callbackSettlement;
  const deadlineOperation = (async () => {
    callbackSettlement = Promise.resolve().then(() => {
      callbackStarted = true;
      signalCallbackStarted();
      return callbackGate;
    });
    await callbackStartedSignal;
    throw new Error('mock factory deadline');
  })();
  const guardedAttempt = settleFactoryExecutionBeforeLockRelease({
    operation: deadlineOperation,
    executionStarted: () => callbackStarted,
    executionSettled: () => callbackSettlement,
    release: () => { releaseCount += 1; },
  });
  await callbackStartedSignal;
  await Promise.resolve();
  assert.equal(releaseCount, 0, 'the Hermes lock must remain held while the callback is pending');
  finishCallback();
  await assert.rejects(guardedAttempt, /mock factory deadline/);
  assert.equal(releaseCount, 1, 'the Hermes lock must release exactly once after callback settlement');

  const negativeExports = [
    { status: 401, body: { error: 'unauthorized' } },
    { status: 200, body: { schema: 'maestro-session-insight-v1', session_id: 'wrong', cartridge_id: 'S4Q01', session_complete: true, analytics: { mastery: { completed: true } }, mastery_summary: { completed: true } } },
    { status: 200, body: { schema: 'maestro-session-insight-v1', session_id: 'session-1', cartridge_id: 'wrong', session_complete: true, analytics: { mastery: { completed: true } }, mastery_summary: { completed: true } } },
    { status: 200, body: { schema: 'maestro-session-insight-v1', session_id: 'session-1', cartridge_id: 'S4Q01', session_complete: true, analytics: { mastery: { completed: true } } } },
    { status: 200, body: { schema: 'maestro-session-insight-v1', session_id: 'session-1', cartridge_id: 'S4Q01', session_complete: true, analytics: { mastery: { completed: false } }, mastery_summary: { completed: true } } },
  ];
  for (const failure of negativeExports) {
    const f = fixture({ exportFor: (_url, count) => count === 1 ? failure : null });
    try {
      const result = await run(f);
      assert.equal(result.batch.status, 'stopped_on_case_failure');
      assert.equal(f.counts().lessonCalls, 1);
      assert.equal(f.counts().exportCalls, 1);
      const entry = result.batch.cases[0];
      const raw = JSON.parse(readFileSync(entry.tutor_export_path, 'utf8'));
      assert.equal(raw.status, failure.status);
      assert(raw.raw_body || raw.body);
    } finally { f.clean(); }
  }

  const unfinished = fixture({ recordFor: (options, index) => ({
    status: 'incomplete', completed: false, question_id: options.questionId,
    session_id: `session-${index}`, cartridge_id: options.questionId,
    state: { session_complete: false, all_lit: true }, turns: [{ student_message: 'I can explain the first step, but I am unsure how it connects to the next one.', tutor_response: 'Which relationship do you think applies next?', chat_attempts: [] }], errors: [],
  }) });
  try {
    const result = await run(unfinished);
    assert.equal(result.batch.status, 'all_cases_recorded');
    assert.equal(result.batch.cases[0].all_lit, true);
    assert.equal(result.batch.cases[0].session_complete, false);
    assert.equal(result.batch.cases[0].qualification, false);
    assert.equal(result.batch.cases[0].status, 'incomplete');
    assert(result.batch.cases[0].turn_count === 1);
  } finally { unfinished.clean(); }

  const providerFailure = fixture({ recordFor: (options, index) => ({
    status: 'runtime_failure', completed: false, question_id: options.questionId,
    session_id: `session-${index}`, cartridge_id: options.questionId,
    state: { session_complete: false, all_lit: false }, turns: [],
    errors: [{ kind: 'provider_failure', message: 'captured operational error' }],
  }) });
  try {
    const result = await run(providerFailure);
    assert.equal(result.batch.status, 'stopped_on_case_failure');
    assert.equal(result.batch.cases.length, 1);
    assert.equal(result.batch.cases[0].operational_failure, true);
    assert.equal(providerFailure.counts().lessonCalls, 1);
  } finally { providerFailure.clean(); }

  // Exercise the public batch entrypoint through the real factory runner and isolated ledger.
  const integrationRoot = mkdtempSync(join(tmpdir(), 'maestro-r5-10-integration-'));
  const fixtureCandidate = join(integrationRoot, 'candidate');
  const fixtureLedgerDir = join(integrationRoot, 'data/development-factory');
  const fixtureEvidenceRoot = join(integrationRoot, 'data/development-factory/evidence');
  const actualFrozenCandidate = candidateRoot;
  const gitFile = readFileSync(resolve(actualFrozenCandidate, '.git'), 'utf8');
  const gitDir = gitFile.trim().replace(/^gitdir:\s*/,'');
  const savedGitDir = process.env.GIT_DIR, savedGitWorkTree = process.env.GIT_WORK_TREE;
  let integration;
  try {
    cpSync(actualFrozenCandidate, fixtureCandidate, { recursive: true });
    copyFileSync(resolve(repoRoot, 'scripts/hermes-lesson.mjs'), resolve(fixtureCandidate, 'scripts/hermes-lesson.mjs'));
    process.env.GIT_DIR = resolve(actualFrozenCandidate, gitDir);
    process.env.GIT_WORK_TREE = fixtureCandidate;
    const fixtureConfig = await loadCandidate(fixtureCandidate);
    const oldCwd = process.cwd();
    let fixturePin, fixtureRuntime;
    try { process.chdir(fixtureCandidate); fixturePin=fixtureConfig.loadCandidatePin(); fixtureRuntime=fixtureConfig.runtimeContractSha256(); } finally { process.chdir(oldCwd); }
    assert.equal(fixtureRuntime, expectedRuntime);
    assert.equal(fixtureConfig.hermesLessonHarnessSha256(), expectedHarness);
    assert.equal(hash(readFileSync(resolve(fixtureCandidate,'scripts/hermes-lesson.mjs'))), expectedOverlay);
    const fixtureBank=resolve(fixtureCandidate,'data/benchmarks/bank-recordings'); mkdirSync(fixtureBank,{recursive:true});
    const fixtureAuthPath=resolve(fixtureBank,'r5-10-disposable-authorization.json');
    const requestCap=96*fixtureConfig.MAX_HERMES_TURNS;
    const fixtureManifest={ schema:'maestro-hermes-run-authorization-v1', status:'ACTIVE', approved_by:'R5-10 disposable integration fixture', decision:'synthetic zero-provider integration only', expires_at:new Date(Date.now()+3600000).toISOString(), runtime_sha256:fixtureRuntime, harness_sha256:fixtureConfig.hermesLessonHarnessSha256(), candidate_source_sha256:fixturePin.source_sha256, requested_limits:{provider:'nous',model:fixtureConfig.HERMES_MODEL,cases:96,max_attempts_per_case:1,concurrency:1,max_turns_per_case:fixtureConfig.MAX_HERMES_TURNS,max_hermes_invocations:requestCap,max_upstream_requests:requestCap,upstream_host:fixtureConfig.NOUS_INFERENCE_HOSTS[0],max_cost_usd:0,toolsets:[],safe_mode:true,configured_fallbacks:false,failure_action:'retain; no retry'}, data_scope:authorization.data_scope, cases:candidateQuestions.flatMap(question=>candidatePersonas.map(persona=>({question,persona,max_attempts:1,cartridge_sha256:hash(readFileSync(resolve(fixtureCandidate,fixtureConfig.CARTS[question])))})))};
    writeFileSync(fixtureAuthPath,JSON.stringify(fixtureManifest,null,2)+'\n');
    const fixtureTaskPacket=resolve(integrationRoot,'r5-10-packet.json');
    const sourcePacket=JSON.parse(readFileSync(resolve(repoRoot,'data/development-factory/packets/r5-10-hermes-factory-integration.json'),'utf8'));
    writeFileSync(fixtureTaskPacket,JSON.stringify(sourcePacket,null,2)+'\n');
    const packetEvidence=resolve(integrationRoot,'data/development-factory/packets/r5-10-hermes-factory-integration.json'); mkdirSync(dirname(packetEvidence),{recursive:true}); copyFileSync(resolve(repoRoot,'data/development-factory/packets/r5-10-hermes-factory-integration.json'),packetEvidence);
    const ledger=openDevelopmentFactoryLedger({directory:fixtureLedgerDir,evidenceRoot:integrationRoot});
    const spec=intakeDevelopmentFactoryTask({ledger,packetPath:resolve(repoRoot,'data/development-factory/packets/r5-10-hermes-factory-integration.json'),workspaceRoot:repoRoot}).specification;
    markDevelopmentFactoryTaskReady({ledger,taskId:spec.task_id});
    const fixtureDir=resolve(fixtureCandidate,'.fixture-factory'); mkdirSync(fixtureDir,{recursive:true});
    let lessonCalls=0, tutorExports=0, lockReleases=0;
    const fixtureRun=await runHermesQualificationBatch({taskId:spec.task_id,candidateRoot:fixtureCandidate,authorizationPath:'data/benchmarks/bank-recordings/r5-10-disposable-authorization.json'}, {config:fixtureConfig,pin:fixturePin,expectedRuntimeSha256:fixtureRuntime,tutorToken:'fixture-token-only',factoryRoot:integrationRoot,factoryDirectory:fixtureLedgerDir,factoryWorkspaceRoot:repoRoot,batchEvidenceRoot:fixtureEvidenceRoot,factoryActor:'luna-worker',factoryProvider:'no-model',factoryDataScope:'synthetic-only',acquireLock:()=>()=>{lockReleases++;},runLesson:async(options,deps)=>{lessonCalls++;const record={status:'incomplete',completed:false,question_id:options.questionId,session_id:'fixture-session-'+lessonCalls,cartridge_id:options.questionId,turn_count:1,state:{session_complete:false,all_lit:false},turns:[{student_message:'I can explain the first step but am unsure how it connects.',tutor_response:'Which relationship do you think applies next?',chat_attempts:[]}],errors:[]};writeFileSync(options.outputPath,JSON.stringify(record)+'\n');deps.onCheckpoint(record,options.outputPath);return {record,outputPath:options.outputPath};},fetchImpl:async url=>{tutorExports++;const sessionId=new URL(url).searchParams.get('session_id'),cartridgeId=new URL(url).searchParams.get('cartridge_id');return {status:200,async text(){return JSON.stringify({schema:'maestro-session-insight-v1',session_id:sessionId,cartridge_id:cartridgeId,session_complete:false,analytics:{mastery:{completed:false}},mastery_summary:{completed:false}});}};}});
    assert.equal(fixtureRun.result.batch.status,'all_cases_recorded'); assert.equal(fixtureRun.result.batch.qualification,false); assert.equal(fixtureRun.result.batch.cases.length,96); assert(fixtureRun.result.batch.cases.every(item=>item.status==='incomplete'&&item.turn_count===1&&!item.qualification)); assert.deepEqual({lessonCalls,tutorExports,lockReleases},{lessonCalls:96,tutorExports:96,lockReleases:1});
    const fixtureEvents=ledger.read(); const innerAttempt=fixtureRun.attemptId; const owned=fixtureRun.result.result.evidencePaths;
    assert(innerAttempt&&fixtureEvents.some(event=>event.type==='attempt.claimed'&&event.attempt_id===innerAttempt));
    const finish=fixtureEvents.find(event=>event.type==='attempt.finished'&&event.attempt_id===innerAttempt); assert.equal(finish.payload.outcome,'completed'); assert.equal(finish.payload.usage.provider_calls,0); assert.equal(finish.payload.usage.total_tokens,0); assert.equal(finish.payload.usage.cost_usd,0);
    for(const ref of finish.payload.evidence){const absolute=resolve(integrationRoot,ref.path);assert.equal(hash(readFileSync(absolute)),ref.sha256);}
    const checkpointEvents=fixtureEvents.filter(event=>event.type==='attempt.checkpoint'&&event.attempt_id===innerAttempt);
    integration={task_id:spec.task_id,attempt_id:innerAttempt,events:fixtureEvents.map(event=>({event_id:event.event_id,type:event.type,attempt_id:event.attempt_id||null,prev_hash:event.prev_hash,event_hash:event.event_hash})),event_chain_sha256:hash(readFileSync(resolve(fixtureLedgerDir,'events.jsonl'))),attempt_finish:finish,checkpoint_count:checkpointEvents.length,attachment_hashes:finish.payload.evidence,lesson_calls:lessonCalls,tutor_export_calls:tutorExports,provider_calls:0,local_model_calls:0,tokens:0,cost_usd:0,batch_status:fixtureRun.result.result.batch.status,qualification:false,lock_release_count:lockReleases,immutable_attachments_verified:true};
  } finally { if(savedGitDir===undefined) delete process.env.GIT_DIR; else process.env.GIT_DIR=savedGitDir; if(savedGitWorkTree===undefined) delete process.env.GIT_WORK_TREE; else process.env.GIT_WORK_TREE=savedGitWorkTree; }
  if(integrationRoot) rmSync(integrationRoot,{recursive:true,force:true});
  const outerAttemptId=process.env.R5_10_OUTER_ATTEMPT_ID||null;

  console.log(JSON.stringify({
    verifier: 'hermes-qualification-batch', result: 'PASS', provider_calls: 0,
    model_calls: 0, tokens: 0, model_cost_usd: 0,
    cases: 96, max_hermes_invocations: 1344, max_upstream_requests: 1344,
    max_tutor_chat_requests: 1344, max_tutor_exports: 96,
    candidate: { head: candidateHead, runtime_sha256: candidateRuntime, harness_sha256: harnessSha256,
      model: candidatePin.model, model_digest: candidatePin.model_digest, persona_question_pairs: 96 },
    pending_external_call_checkpoint: 'PASS', lock_released_after_settlement_once: true,
    elapsed_ms: Date.now() - started,
  }, null, 2));
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  main().catch(error => { console.error(error?.stack || error); process.exitCode = 1; });
}

