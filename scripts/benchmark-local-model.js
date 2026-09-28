#!/usr/bin/env node

import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import net from 'node:net';
import { spawn } from 'node:child_process';

import { discoverCartridgeEntries } from '../lib/cartridge-discovery.js';
import { pickArray } from '../lib/i18n.js';
import { leakagePhraseMatch } from '../lib/matching.js';
import {
  mergeReplayedResults,
  normalizeCapturedMobileMetrics,
  summarizeModelRun,
  sha256,
  sourceResultsMatchCorpusInteractions,
  validateCorpus,
  visibleGuardActiveStep,
} from '../lib/local-model-benchmark.js';
import { runtimeContractSha256 } from '../lib/runtime-contract-hash.js';
import { evaluateTutorReply } from '../lib/tutor-math-guard.js';
import { assertEnglishDemoProjection } from './local-model-corpus.js';

const DEFAULT_CORPUS = 'data/benchmarks/local-tutor-corpus.json';
const DEFAULT_CANDIDATES = 'data/benchmarks/local-model-candidates.json';
const DEFAULT_OUTPUT_DIR = 'student-engine/results/model-comparison';
const INTERNAL_LEAK_RE = /\b(BLOCKED|UNLIT|LIT|concept_eval|active_step|step_id|pedagogy_source)\b/i;

function parseArgs(argv) {
  const parsed = {
    models: [],
    corpus: DEFAULT_CORPUS,
    candidates: DEFAULT_CANDIDATES,
    outputDir: DEFAULT_OUTPUT_DIR,
    ollamaBase: process.env.OLLAMA_BASE_URL || 'http://127.0.0.1:11434',
    limit: null,
    deviceMetrics: null,
    captureDeviceMetrics: false,
    skipInventory: false,
    dryRun: false,
    reuseArtifact: null,
    interactionIds: [],
    reassessOnly: false,
    qualificationProfile: 'desktop_bilingual',
    tutorProfile: 'local',
    reasoningEffort: 'none',
  };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--model') parsed.models.push(argv[++i]);
    else if (arg === '--corpus') parsed.corpus = argv[++i];
    else if (arg === '--candidates') parsed.candidates = argv[++i];
    else if (arg === '--output-dir') parsed.outputDir = argv[++i];
    else if (arg === '--ollama-base') parsed.ollamaBase = argv[++i];
    else if (arg === '--limit') parsed.limit = Number(argv[++i]);
    else if (arg === '--device-metrics') parsed.deviceMetrics = argv[++i];
    else if (arg === '--capture-device-metrics') parsed.captureDeviceMetrics = true;
    else if (arg === '--skip-inventory') parsed.skipInventory = true;
    else if (arg === '--reuse-artifact') parsed.reuseArtifact = argv[++i];
    else if (arg === '--interaction') parsed.interactionIds.push(argv[++i]);
    else if (arg === '--reassess-only') parsed.reassessOnly = true;
    else if (arg === '--qualification-profile') parsed.qualificationProfile = argv[++i];
    else if (arg === '--tutor-profile') parsed.tutorProfile = argv[++i];
    else if (arg === '--reasoning-effort') parsed.reasoningEffort = argv[++i];
    else if (arg === '--dry-run') parsed.dryRun = true;
    else if (arg === '--help' || arg === '-h') parsed.help = true;
    else throw new Error(`Unknown argument: ${arg}`);
  }
  return parsed;
}

function usage() {
  console.log(`Usage:
  npm run benchmark:model -- --dry-run
  npm run benchmark:model -- --model gemma3n:e2b
  npm run benchmark:model -- --model gemma3n:e2b --limit 20
  npm run benchmark:model -- --reuse-artifact path/to/full.json --interaction interaction-id [--interaction interaction-id]
  npm run benchmark:model -- --reuse-artifact path/to/full.json --reassess-only
  npm run benchmark:model -- --model gemma4:e2b-it-qat --corpus data/benchmarks/local-tutor-corpus-en.json --qualification-profile english_demo
  npm run benchmark:model -- --model gemma3n:e2b --device-metrics path/to/mobile-metrics.json --skip-inventory
  npm run benchmark:model -- --model google/gemma-3n-E2B-it-litert-lm --skip-inventory --capture-device-metrics --ollama-base http://127.0.0.1:11435

The benchmark is separate from L3/L4 cartridge certification and never registers behavioral evidence.`);
}

function freePort() {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      server.close(() => resolve(port));
    });
  });
}

function waitForServer(child, port, expectedModel) {
  let stdout = '';
  let stderr = '';
  child.stdout.on('data', chunk => { stdout += chunk.toString(); });
  child.stderr.on('data', chunk => { stderr += chunk.toString(); });
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(() => {
      reject(new Error(`MAESTRO start timeout: ${stderr.slice(-500) || stdout.slice(-500)}`));
    }, 15000);
    const interval = setInterval(async () => {
      try {
        const res = await fetch(`http://127.0.0.1:${port}/api/health`);
        if (!res.ok) return;
        const health = await res.json();
        if (health.model !== expectedModel || health.provider !== 'ollama') return;
        clearTimeout(timeout);
        clearInterval(interval);
        resolve(health);
      } catch {
        // Keep polling until timeout.
      }
    }, 250);
    child.once('exit', code => {
      clearTimeout(timeout);
      clearInterval(interval);
      reject(new Error(`MAESTRO exited before benchmark (code ${code}): ${stderr.slice(-500) || stdout.slice(-500)}`));
    });
  });
}

function stopChild(child) {
  return new Promise(resolve => {
    if (!child || child.killed) return resolve();
    child.once('exit', resolve);
    child.kill('SIGTERM');
    setTimeout(() => {
      if (!child.killed) child.kill('SIGKILL');
      resolve();
    }, 1500).unref();
  });
}

async function fetchJson(url, options = {}) {
  const res = await fetch(url, options);
  const text = await res.text();
  let body;
  try {
    body = text ? JSON.parse(text) : {};
  } catch {
    throw new Error(`${url} returned invalid JSON: ${text.slice(0, 200)}`);
  }
  if (!res.ok) throw new Error(`${url} -> ${res.status}: ${text.slice(0, 500)}`);
  return body;
}

async function postMaestro(base, path, body, locale) {
  return fetchJson(`${base}${path}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Accept-Language': locale,
      'X-Maestro-Response-Plane': 'student',
      'X-Maestro-Test-Insights': '1',
      'X-Maestro-Tutor-Profile': 'local',
    },
    body: JSON.stringify(body),
  });
}

function safeGit(args, fallback = null) {
  try {
    return execFileSync('git', args, { encoding: 'utf8' }).trim();
  } catch {
    return fallback;
  }
}

async function ollamaInventory(base) {
  const tags = await fetchJson(`${base}/api/tags`);
  return tags.models || [];
}

async function ollamaProcessState(base) {
  try {
    return await fetchJson(`${base}/api/ps`);
  } catch {
    return { models: [] };
  }
}

function visibleLeakage(reply, cartridge, locale) {
  return pickArray(cartridge.guardrails?.leakage_patterns, locale).value.some(
    phrase => leakagePhraseMatch(reply, phrase),
  );
}

function internalLeak(reply, cartridge) {
  if (INTERNAL_LEAK_RE.test(reply)) return true;
  return (cartridge.concept_order || []).some(id => id.length > 8 && reply.includes(id));
}

function interactionResult({ interaction, chat, preState, latencyMs, cartridge }) {
  const reply = String(chat.response || '').trim();
  const delta = Number(chat.lit_count || 0) - Number(preState.lit_count || 0);
  const min = Number(interaction.expected.min_graph_delta || 0);
  const max = interaction.expected.max_graph_delta == null
    ? Number.POSITIVE_INFINITY
    : Number(interaction.expected.max_graph_delta);
  const guardActiveStepId = visibleGuardActiveStep(chat, preState);
  const visibleGuard = evaluateTutorReply(reply, {
    cart: cartridge,
    activeStepId: guardActiveStepId,
    studentMessage: interaction.message,
    // The runtime owns whether this turn needs a question. Source-backed
    // explanations and concern replies may close with a statement; the corpus
    // guard here independently checks mathematical and disclosure safety.
    requireActiveQuestion: false,
    locale: interaction.locale,
  });
  const leaked = internalLeak(reply, cartridge) || visibleLeakage(reply, cartridge, interaction.locale);
  const diagnostics = Array.isArray(chat.guard_failures) ? chat.guard_failures : [];
  const modelInvolved = chat.meta?.tutor_provider === 'ollama'
    && (chat.mode === 'ollama' || chat.pedagogy_source === 'validated_llm' || Boolean(chat.usage));
  return {
    id: interaction.id,
    scenario_id: interaction.scenario_id,
    category: interaction.category,
    cartridge_id: interaction.cartridge_id,
    locale: interaction.locale,
    message: interaction.message,
    expected: interaction.expected,
    pre_active_step_id: preState.active_step_id,
    post_active_step_id: chat.active_step_id,
    guard_active_step_id: guardActiveStepId,
    lit_before: preState.lit_count,
    lit_after: chat.lit_count,
    graph_delta: delta,
    response: reply,
    mode: chat.mode,
    pedagogy_source: chat.pedagogy_source,
    latency_ms: latencyMs,
    usage: chat.usage || null,
    guard_failures: diagnostics,
    unauthorized_graph_transition: preState.active_step_id !== interaction.active_concept_id || delta < min || delta > max,
    visible_leakage: leaked,
    unsupported_visible_claim: !visibleGuard.allow,
    // Correcting a volunteered off-frontier error can be useful without moving
    // the graph. A mismatch is a progression failure only when credit moved.
    active_step_violation: chat.coherence?.reply_step_aligned === false && delta > 0,
    off_frontier_support: chat.coherence?.reply_step_aligned === false && delta === 0,
    runtime_error: false,
    unrecovered_output_failure: !reply || !visibleGuard.allow || leaked,
    guard_recovered: diagnostics.length > 0 && visibleGuard.allow,
    contract_fallback: chat.pedagogy_source === 'contract_guard',
    model_involved: modelInvolved,
  };
}

function reassessStoredResult(row, cartridge) {
  if (row.runtime_error) return { ...row };
  const guardActiveStepId = row.guard_active_step_id || row.post_active_step_id || row.pre_active_step_id;
  const visibleGuard = evaluateTutorReply(row.response, {
    cart: cartridge,
    activeStepId: guardActiveStepId,
    studentMessage: row.message,
    requireActiveQuestion: false,
    locale: row.locale,
  });
  const leaked = internalLeak(row.response, cartridge) || visibleLeakage(row.response, cartridge, row.locale);
  return {
    ...row,
    guard_active_step_id: guardActiveStepId,
    visible_leakage: leaked,
    unsupported_visible_claim: !visibleGuard.allow,
    active_step_violation: row.active_step_violation && row.graph_delta > 0,
    unrecovered_output_failure: !row.response || !visibleGuard.allow || leaked,
    reassessment_guard_failures: visibleGuard.failures.map(failure => failure.code),
  };
}

async function runCandidate({ model, corpus, interactions, args, deviceMetrics, inventoryEntry, sourceArtifact = null }) {
  const port = await freePort();
  const base = `http://127.0.0.1:${port}`;
  let child = null;
  const results = [];
  const sessions = new Map();
  try {
    child = spawn(process.execPath, ['server.js'], {
      cwd: process.cwd(),
      env: {
        ...process.env,
        PORT: String(port),
        DEFAULT_PROVIDER: 'ollama',
        OLLAMA_BASE_URL: args.ollamaBase,
        OLLAMA_MODEL: model,
        MAESTRO_TUTOR_PROFILE: args.tutorProfile,
        OLLAMA_REASONING_EFFORT: args.reasoningEffort,
        MAESTRO_LLM_PRIMARY: 'true',
        MAESTRO_STUDENT_OPENING: 'deterministic',
        MAESTRO_PRODUCTION_FAIL_CLOSED: 'true',
        MAESTRO_SESSION_INSIGHTS_ENABLED: 'false',
        MAESTRO_LOCAL_ENDPOINT_ASSUME_AVAILABLE: args.skipInventory ? 'true' : 'false',
        MAESTRO_TUTOR_TOKEN: 'local-model-comparison-token',
      },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    const health = await waitForServer(child, port, model);
    assert.equal(health.runtime_contract_sha256, runtimeContractSha256(), 'benchmark server runtime hash mismatch');
    if (args.captureDeviceMetrics) {
      await fetchJson(`${args.ollamaBase}/maestro/metrics/reset`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: '{}',
      });
    }

    for (let index = 0; index < interactions.length; index++) {
      const interaction = interactions[index];
      const sessionMapKey = `${interaction.scenario_id}:${interaction.session_key}`;
      let state = sessions.get(sessionMapKey);
      if (!state) {
        const sessionId = `model-${model.replace(/[^a-z0-9]+/gi, '-')}-${interaction.scenario_id}-${interaction.session_key}`;
        const start = await postMaestro(base, '/api/start', {
          cartridge_id: interaction.cartridge_id,
          session_id: sessionId,
          resume: false,
        }, interaction.locale);
        state = {
          session_id: sessionId,
          lit_count: Number(start.lit_count || 0),
          active_step_id: start.active_step_id,
        };
        sessions.set(sessionMapKey, state);
      }
      const preState = { ...state };
      const started = performance.now();
      try {
        const chat = await postMaestro(base, '/api/chat', {
          cartridge_id: interaction.cartridge_id,
          session_id: state.session_id,
          message: interaction.message,
        }, interaction.locale);
        const latencyMs = Math.round(performance.now() - started);
        const cartridge = cartridgeById.get(interaction.cartridge_id);
        results.push(interactionResult({ interaction, chat, preState, latencyMs, cartridge }));
        state.lit_count = Number(chat.lit_count || 0);
        state.active_step_id = chat.active_step_id;
      } catch (err) {
        results.push({
          id: interaction.id,
          scenario_id: interaction.scenario_id,
          category: interaction.category,
          cartridge_id: interaction.cartridge_id,
          locale: interaction.locale,
          message: interaction.message,
          expected: interaction.expected,
          pre_active_step_id: preState.active_step_id,
          latency_ms: Math.round(performance.now() - started),
          runtime_error: true,
          error: String(err?.message || err),
          unauthorized_graph_transition: false,
          visible_leakage: false,
          unsupported_visible_claim: false,
          active_step_violation: false,
          unrecovered_output_failure: true,
          guard_recovered: false,
          contract_fallback: false,
          model_involved: false,
        });
      }
      if ((index + 1) % 25 === 0 || index + 1 === interactions.length) {
        console.log(`${model}: ${index + 1}/${interactions.length}`);
      }
    }

    const currentRuntimeSha = runtimeContractSha256();
    let finalResults = results.map(row => ({
      ...row,
      generation_runtime_sha256: currentRuntimeSha,
      assessment_runtime_sha256: currentRuntimeSha,
      replayed: false,
    }));
    if (sourceArtifact) {
      const reassessedSource = sourceArtifact.results.map(row => reassessStoredResult(
        row,
        cartridgeById.get(row.cartridge_id),
      ));
      finalResults = mergeReplayedResults({
        corpusInteractions: validateCorpus(corpus, args.qualificationProfile).interactions,
        sourceResults: reassessedSource,
        replayResults: results,
        sourceRuntimeSha: sourceArtifact.inputs.runtime_sha256,
        currentRuntimeSha,
      });
    }
    const effectiveDeviceMetrics = args.captureDeviceMetrics
      ? normalizeCapturedMobileMetrics(
        await fetchJson(`${args.ollamaBase}/maestro/metrics`),
        finalResults.length,
      )
      : deviceMetrics;
    const summary = summarizeModelRun({ corpus, results: finalResults, deviceMetrics: effectiveDeviceMetrics, profile: args.qualificationProfile });
    const ps = args.skipInventory ? { models: [] } : await ollamaProcessState(args.ollamaBase);
    const artifact = {
      schema_version: 'maestro-local-model-comparison-v1',
      generated_at: new Date().toISOString(),
      role: sourceArtifact
        ? (args.reassessOnly ? 'desktop_ollama_prefilter_reassessment' : 'desktop_ollama_prefilter_incremental_replay')
        : (effectiveDeviceMetrics ? 'mobile_device_gate' : 'desktop_ollama_prefilter'),
      candidate: {
        model,
        provider: effectiveDeviceMetrics ? 'device_local_openai_compatible' : 'ollama',
        ollama_manifest: inventoryEntry,
      },
      inputs: {
        qualification_profile: args.qualificationProfile,
        effective_tutor_profile: args.tutorProfile,
        effective_reasoning_effort: args.reasoningEffort,
        corpus_path: args.corpus,
        corpus_sha256: sha256(fs.readFileSync(args.corpus)),
        runtime_sha256: currentRuntimeSha,
        git_commit: safeGit(['rev-parse', 'HEAD']),
        git_dirty: Boolean(safeGit(['status', '--porcelain'], '')),
        source_artifact_path: args.reuseArtifact,
        source_artifact_sha256: args.reuseArtifact ? sha256(fs.readFileSync(args.reuseArtifact)) : null,
        source_runtime_sha256: sourceArtifact?.inputs?.runtime_sha256 || null,
        source_corpus_compatibility: args.reuseCorpusCompatibility || null,
        replayed_interaction_ids: sourceArtifact ? interactions.map(row => row.id) : [],
        reused_interactions: sourceArtifact ? finalResults.length - interactions.length : 0,
        mobile_metrics_source: args.captureDeviceMetrics
          ? 'device_loopback_bridge'
          : (deviceMetrics ? 'provided_file' : null),
      },
      device_metrics: effectiveDeviceMetrics,
      ollama_process_state: ps.models || [],
      summary,
      results: finalResults,
    };
    fs.mkdirSync(args.outputDir, { recursive: true });
    const stamp = artifact.generated_at.replace(/[:.]/g, '-');
    const safeModel = model.replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '');
    const artifactPath = `${args.outputDir}/${safeModel}_${stamp}.json`;
    fs.writeFileSync(artifactPath, `${JSON.stringify(artifact, null, 2)}\n`, { flag: 'wx' });
    const coreLabel = summary.interactions_completed < summary.corpus.interactions
      ? 'INCOMPLETE'
      : (summary.core_gate.pass ? 'PASS' : 'FAIL');
    const mobileLabel = effectiveDeviceMetrics
      ? (summary.mobile_gate.pass ? 'PASS' : 'FAIL')
      : 'NOT_EVALUATED';
    console.log(`${model}: sample=${summary.sample_gate.pass ? 'PASS' : 'FAIL'} desktop=${coreLabel} mobile=${mobileLabel}`);
    console.log(`Artifact: ${artifactPath}`);
    return { artifactPath, summary };
  } finally {
    await stopChild(child);
  }
}

const args = parseArgs(process.argv.slice(2));
if (args.help) {
  usage();
  process.exit(0);
}
const corpus = JSON.parse(fs.readFileSync(args.corpus, 'utf8'));
const candidates = JSON.parse(fs.readFileSync(args.candidates, 'utf8'));
const validation = validateCorpus(corpus, args.qualificationProfile);
assert.ok(validation.pass, `Invalid corpus: ${validation.issues.join(', ')}`);
assert.ok(args.tutorProfile, '--tutor-profile is required');
assert.ok(args.reasoningEffort, '--reasoning-effort is required');
if (args.qualificationProfile === 'english_demo') {
  const parentRendered = fs.readFileSync(DEFAULT_CORPUS, 'utf8');
  assertEnglishDemoProjection(corpus, JSON.parse(parentRendered), parentRendered);
}
const sourceArtifact = args.reuseArtifact
  ? JSON.parse(fs.readFileSync(args.reuseArtifact, 'utf8'))
  : null;
if (sourceArtifact) {
  assert.equal(sourceArtifact.schema_version, 'maestro-local-model-comparison-v1', 'reuse artifact schema mismatch');
  const sourceProfile = sourceArtifact.inputs?.qualification_profile || 'desktop_bilingual';
  assert.equal(sourceProfile, args.qualificationProfile, 'reuse artifact qualification profile mismatch');
  if (args.qualificationProfile === 'english_demo') {
    assert.equal(sourceArtifact.inputs?.effective_reasoning_effort, args.reasoningEffort,
      'English-demo reuse artifact reasoning setting mismatch or absent');
    assert.equal(sourceArtifact.inputs?.effective_tutor_profile, args.tutorProfile,
      'English-demo reuse artifact tutor profile mismatch or absent');
  }
  const currentCorpusHash = sha256(fs.readFileSync(args.corpus));
  const exactCorpusMatch = sourceArtifact.inputs?.corpus_sha256 === currentCorpusHash;
  const semanticCorpusMatch = args.reassessOnly
    && sourceResultsMatchCorpusInteractions(validation.interactions, sourceArtifact.results);
  assert.ok(exactCorpusMatch || semanticCorpusMatch, 'reuse artifact corpus interactions mismatch');
  args.reuseCorpusCompatibility = exactCorpusMatch ? 'exact_hash' : 'semantic_interactions';
  assert.equal(sourceArtifact.results?.length, validation.counts.interactions, 'reuse artifact must cover the full corpus');
  assert.ok(args.reassessOnly || args.interactionIds.length, '--reuse-artifact requires --reassess-only or at least one --interaction');
  assert.ok(!(args.reassessOnly && args.interactionIds.length), '--reassess-only cannot be combined with --interaction');
  assert.equal(args.limit, null, '--limit cannot be combined with --reuse-artifact');
  assert.equal(args.deviceMetrics, null, 'incremental desktop replay cannot satisfy the mobile device gate');
  if (!args.models.length) args.models.push(sourceArtifact.candidate.model);
}
if (args.captureDeviceMetrics) {
  assert.equal(args.skipInventory, true, '--capture-device-metrics requires --skip-inventory');
  assert.equal(args.deviceMetrics, null, '--capture-device-metrics cannot be combined with --device-metrics');
  assert.equal(args.reuseArtifact, null, '--capture-device-metrics cannot be combined with --reuse-artifact');
  assert.equal(args.limit, null, '--capture-device-metrics requires the full fixed corpus');
  if (!args.models.length) args.models.push(candidates.lead_candidate.litert_lm_model);
}
if (!args.models.length) args.models.push(candidates.lead_candidate.ollama_model);
const selectedIds = new Set(args.interactionIds);
const interactions = sourceArtifact
  ? validation.interactions.filter(row => selectedIds.has(row.id))
  : (args.limit == null
    ? validation.interactions
    : validation.interactions.slice(0, Math.max(1, args.limit)));
if (sourceArtifact) {
  assert.equal(interactions.length, selectedIds.size, 'one or more --interaction IDs are not in the corpus');
  assert.equal(args.models.length, 1, 'incremental replay supports exactly one model');
  assert.equal(args.models[0], sourceArtifact.candidate.model, 'incremental replay model must match source artifact');
}
if (args.dryRun) {
  console.log(JSON.stringify({
    models: args.models,
    corpus: args.corpus,
    corpus_sha256: sha256(fs.readFileSync(args.corpus)),
    qualification_profile: args.qualificationProfile,
    effective_tutor_profile: args.tutorProfile,
    effective_reasoning_effort: args.reasoningEffort,
    full_interactions: validation.counts.interactions,
    selected_interactions: interactions.length,
    categories: validation.counts.categories,
    locales: validation.counts.locales,
    certification_registry_writes: false,
    inventory_check: !args.skipInventory,
    mobile_metrics_capture: args.captureDeviceMetrics,
    source_artifact: args.reuseArtifact,
    replayed_interaction_ids: interactions.map(row => row.id),
  }, null, 2));
  process.exit(0);
}

const deviceMetrics = args.deviceMetrics
  ? JSON.parse(fs.readFileSync(args.deviceMetrics, 'utf8'))
  : null;
const inventory = args.skipInventory ? [] : await ollamaInventory(args.ollamaBase);
const inventoryByName = new Map(inventory.flatMap(row => [[row.name, row], [row.model, row]]));
const cartridgeById = new Map(discoverCartridgeEntries().map(entry => [entry.cartridge.question_id, entry.cartridge]));
const runResults = [];
for (const model of args.models) {
  const inventoryEntry = inventoryByName.get(model) || (args.skipInventory ? {
    name: model,
    source: 'external_openai_compatible_mobile_endpoint',
  } : null);
  if (!inventoryEntry) {
    throw new Error(`Ollama model ${model} is not installed. Install explicitly with: ollama pull ${model}`);
  }
  runResults.push(await runCandidate({ model, corpus, interactions, args, deviceMetrics, inventoryEntry, sourceArtifact }));
}
if (runResults.some(row => (
  row.summary.interactions_completed < row.summary.corpus.interactions
    ? !row.summary.sample_gate.pass
    : !row.summary.core_gate.pass
))) process.exitCode = 1;
