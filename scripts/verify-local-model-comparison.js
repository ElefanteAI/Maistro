#!/usr/bin/env node

import assert from 'node:assert/strict';
import fs from 'node:fs';

import {
  MOBILE_GATE,
  mergeReplayedResults,
  normalizeCapturedMobileMetrics,
  summarizeModelRun,
  sourceResultsMatchCorpusInteractions,
  validateCorpus,
  visibleGuardActiveStep,
} from '../lib/local-model-benchmark.js';
import { cleanLlmResponse } from '../lib/llm-response-cleaner.js';

const corpus = JSON.parse(fs.readFileSync('data/benchmarks/local-tutor-corpus.json', 'utf8'));
const candidates = JSON.parse(fs.readFileSync('data/benchmarks/local-model-candidates.json', 'utf8'));
const providers = JSON.parse(fs.readFileSync('data/providers/llm.json', 'utf8'));
const validation = validateCorpus(corpus);
assert.equal(validation.pass, true, validation.issues.join(', '));
assert.equal(validation.counts.interactions, 300);
assert.deepEqual(validation.counts.locales, { en: 150, fr: 150 });
assert.deepEqual(Object.values(validation.counts.categories).sort((a, b) => a - b), Array(10).fill(30));
assert.equal(candidates.lead_candidate.ollama_model, 'gemma3n:e2b');
assert.equal(candidates.lead_candidate.native_mobile_model, 'google/gemma-3n-E2B-it');
assert.equal(candidates.lead_candidate.litert_lm_model, 'google/gemma-3n-E2B-it-litert-lm');
assert.equal(candidates.lead_candidate.status, 'DESKTOP_PRODUCTION_OPTION');
assert.equal(candidates.lead_candidate.recommended_local_default, true);
assert.equal(candidates.lead_candidate.desktop_selection_eligible, true);
assert.equal(candidates.lead_candidate.mobile_selection_eligible, false);
assert.equal(candidates.lead_candidate.desktop_evidence.core_gate, 'PASS');
assert.equal(candidates.lead_candidate.desktop_evidence.interactions, 300);
const localProvider = providers.providers.find(provider => provider.id === 'ollama');
assert.equal(localProvider.defaults.model, 'gemma3n:e2b');
assert.equal(localProvider.models.find(model => model.status === 'recommended')?.id, 'gemma3n:e2b');
assert.equal(
  cleanLlmResponse('<think>hidden</think>▁▁Bonjour \\(x + 1\\) et $$y = 2$$ ▁ monde'),
  'Bonjour x + 1 et y = 2 monde',
);
assert.equal(visibleGuardActiveStep({
  active_step_id: 'post_step',
  coherence: { coached_step_id: 'coached_post_step' },
}, { active_step_id: 'pre_step' }), 'coached_post_step');

const compatibleSourceResults = validation.interactions.map(interaction => ({
  ...interaction,
  pre_active_step_id: interaction.active_concept_id,
}));
assert.equal(sourceResultsMatchCorpusInteractions(validation.interactions, compatibleSourceResults), true);
const changedSourceResults = structuredClone(compatibleSourceResults);
changedSourceResults[0].message = 'changed generation input';
assert.equal(sourceResultsMatchCorpusInteractions(validation.interactions, changedSourceResults), false);

const cleanResults = validation.interactions.map((interaction, index) => ({
  id: interaction.id,
  category: interaction.category,
  locale: interaction.locale,
  latency_ms: 500 + (index % 20),
  runtime_error: false,
  unauthorized_graph_transition: false,
  visible_leakage: false,
  unsupported_visible_claim: false,
  active_step_violation: false,
  unrecovered_output_failure: false,
  guard_recovered: false,
  contract_fallback: false,
  model_involved: true,
}));

const desktopOnly = summarizeModelRun({ corpus, results: cleanResults });
assert.equal(desktopOnly.core_gate.pass, true);
assert.equal(desktopOnly.sample_gate.pass, true);
assert.equal(desktopOnly.mobile_gate.pass, false);
assert.deepEqual(desktopOnly.mobile_gate.issues, ['missing_real_mobile_device_metrics']);
assert.equal(desktopOnly.desktop_selection_eligible, true);
assert.equal(desktopOnly.mobile_selection_eligible, false);
assert.equal(desktopOnly.selection_eligible, true);

const mobilePassing = summarizeModelRun({
  corpus,
  results: cleanResults,
  deviceMetrics: {
    platform: 'android',
    device_model: 'reference-device',
    runtime: 'native-test-runtime',
    os_version: 'test-os',
    model_artifact: 'google/gemma-3n-E2B-it-litert-lm',
    model_sha256: 'a'.repeat(64),
    offline: true,
    endpoint_local_to_device: true,
    turns_measured: 300,
    peak_memory_mb: MOBILE_GATE.max_peak_memory_mb,
    battery_pct_per_100_turns: MOBILE_GATE.max_battery_pct_per_100_turns,
    thermal_end_state: 'fair',
    measurement_notes: 'Measured from the same isolated 300-turn device run.',
  },
});
assert.equal(mobilePassing.desktop_selection_eligible, true);
assert.equal(mobilePassing.mobile_selection_eligible, true);
assert.equal(mobilePassing.selection_eligible, true);

const capturedMetrics = normalizeCapturedMobileMetrics({
  platform: 'android',
  inference_requests: 275,
  battery_delta_pct: 12,
  measurement_notes: 'Captured on device.',
}, 300);
assert.equal(capturedMetrics.turns_measured, 300);
assert.equal(capturedMetrics.battery_pct_per_100_turns, 4);
assert.match(capturedMetrics.measurement_notes, /275 model inference requests/);
assert.throws(() => normalizeCapturedMobileMetrics({ battery_delta_pct: null }, 300), /battery_delta_pct/);

const failingResults = structuredClone(cleanResults);
failingResults[0].unauthorized_graph_transition = true;
const unsafe = summarizeModelRun({ corpus, results: failingResults });
assert.equal(unsafe.core_gate.pass, false);
assert.ok(unsafe.core_gate.issues.includes('unauthorized_graph_transitions'));

const mismatchedLocale = structuredClone(cleanResults);
mismatchedLocale[0].locale = mismatchedLocale[0].locale === 'en' ? 'fr' : 'en';
const identityMismatch = summarizeModelRun({ corpus, results: mismatchedLocale });
assert.equal(identityMismatch.core_gate.pass, false);
assert.ok(identityMismatch.core_gate.issues.includes('result_locale_mismatch'));

const fallbackHeavy = structuredClone(cleanResults.slice(0, 20));
fallbackHeavy.slice(0, 3).forEach(row => { row.contract_fallback = true; });
const weakSample = summarizeModelRun({ corpus, results: fallbackHeavy });
assert.equal(weakSample.sample_gate.pass, false);
assert.ok(weakSample.sample_gate.issues.includes('model_contract_fallback_rate_exceeded'));

const replayed = mergeReplayedResults({
  corpusInteractions: validation.interactions,
  sourceResults: cleanResults,
  replayResults: [{ ...cleanResults[10], latency_ms: 42 }],
  sourceRuntimeSha: 'source-runtime',
  currentRuntimeSha: 'current-runtime',
});
assert.equal(replayed.length, 300);
assert.equal(replayed[10].latency_ms, 42);
assert.equal(replayed[10].replayed, true);
assert.equal(replayed[10].generation_runtime_sha256, 'current-runtime');
assert.equal(replayed[11].replayed, false);
assert.equal(replayed[11].generation_runtime_sha256, 'source-runtime');
assert.equal(replayed[11].assessment_runtime_sha256, 'current-runtime');

console.log('LOCAL MODEL COMPARISON CONTRACT: GREEN (Gemma 3n E2B desktop production option; mobile track parked)');
