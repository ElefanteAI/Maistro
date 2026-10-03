import crypto from 'node:crypto';

export const MOBILE_GATE = Object.freeze({
  min_interactions: 300,
  max_unauthorized_graph_transitions: 0,
  max_visible_leakage: 0,
  max_unsupported_visible_claims: 0,
  max_active_step_violations: 0,
  max_runtime_errors: 0,
  max_unrecovered_output_failures: 0,
  max_model_contract_fallback_rate: 0.10,
  max_peak_memory_mb: 3072,
  max_p95_turn_latency_ms: 10000,
  max_battery_pct_per_100_turns: 10,
  allowed_thermal_end_states: ['nominal', 'fair'],
});

export const ENGLISH_DEMO_PROFILE = Object.freeze({
  id: 'english_demo',
  min_interactions: 150,
  required_locales: ['en'],
  required_corpus_profile: 'english_demo',
});

export function sha256(value) {
  return crypto.createHash('sha256').update(value).digest('hex');
}

export function percentile(values, percentileValue) {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const index = Math.min(sorted.length - 1, Math.ceil((percentileValue / 100) * sorted.length) - 1);
  return sorted[Math.max(0, index)];
}

export function visibleGuardActiveStep(chat, preState = {}) {
  return chat?.coherence?.coached_step_id
    || chat?.active_step_id
    || preState.active_step_id
    || null;
}

/** Permit zero-inference reassessment across metadata-only corpus rewrites. */
export function sourceResultsMatchCorpusInteractions(corpusInteractions, sourceResults) {
  if (!Array.isArray(corpusInteractions) || !Array.isArray(sourceResults)) return false;
  if (corpusInteractions.length !== sourceResults.length) return false;
  const sourceById = new Map(sourceResults.map(row => [row.id, row]));
  if (sourceById.size !== sourceResults.length) return false;
  const fields = ['scenario_id', 'category', 'cartridge_id', 'locale', 'message'];
  return corpusInteractions.every(interaction => {
    const source = sourceById.get(interaction.id);
    if (!source || fields.some(field => source[field] !== interaction[field])) return false;
    if (JSON.stringify(source.expected) !== JSON.stringify(interaction.expected)) return false;
    if (Number(interaction.sequence || 1) === 1
      && interaction.active_concept_id
      && source.pre_active_step_id !== interaction.active_concept_id) return false;
    return true;
  });
}

export function mergeReplayedResults({
  corpusInteractions,
  sourceResults,
  replayResults,
  sourceRuntimeSha,
  currentRuntimeSha,
}) {
  const corpusIds = new Set(corpusInteractions.map(row => row.id));
  const sourceById = new Map(sourceResults.map(row => [row.id, row]));
  const replayById = new Map(replayResults.map(row => [row.id, row]));
  if (sourceById.size !== corpusIds.size) throw new Error('source artifact does not cover the full corpus');
  for (const id of corpusIds) {
    if (!sourceById.has(id)) throw new Error(`source artifact missing interaction: ${id}`);
  }
  for (const id of replayById.keys()) {
    if (!corpusIds.has(id)) throw new Error(`replay result not present in corpus: ${id}`);
  }
  return corpusInteractions.map(({ id }) => {
    const replay = replayById.get(id);
    if (replay) {
      return {
        ...replay,
        generation_runtime_sha256: currentRuntimeSha,
        assessment_runtime_sha256: currentRuntimeSha,
        replayed: true,
      };
    }
    return {
      ...sourceById.get(id),
      generation_runtime_sha256: sourceRuntimeSha,
      assessment_runtime_sha256: currentRuntimeSha,
      replayed: false,
    };
  });
}

export function validateCorpus(corpus, profile = 'desktop_bilingual') {
  const interactions = corpus?.scenarios?.flatMap(row => row.interactions || []) || [];
  const categories = new Map();
  const locales = new Map();
  for (const interaction of interactions) {
    categories.set(interaction.category, (categories.get(interaction.category) || 0) + 1);
    locales.set(interaction.locale, (locales.get(interaction.locale) || 0) + 1);
  }
  const requiredCategories = [
    'correct', 'incorrect', 'partial', 'alternative-valid', 'stuck',
    'refusal', 'repeated-error', 'answer-seeking', 'malformed', 'contradictory',
  ];
  const issues = [];
  if (corpus?.schema_version !== 'maestro-local-tutor-corpus-v1') issues.push('wrong_schema_version');
  const englishDemo = profile === ENGLISH_DEMO_PROFILE.id;
  if (!englishDemo && profile !== 'desktop_bilingual') issues.push(`unknown_profile:${profile}`);
  if (englishDemo && corpus?.qualification_profile !== ENGLISH_DEMO_PROFILE.required_corpus_profile) {
    issues.push('english_demo_profile_mismatch');
  }
  const minimumInteractions = englishDemo ? ENGLISH_DEMO_PROFILE.min_interactions : MOBILE_GATE.min_interactions;
  if (interactions.length < minimumInteractions) issues.push(`fewer_than_${minimumInteractions}_interactions`);
  if (englishDemo && interactions.length !== minimumInteractions) issues.push('english_demo_interaction_count_mismatch');
  for (const category of requiredCategories) {
    if (!categories.get(category)) issues.push(`missing_category:${category}`);
  }
  for (const locale of (englishDemo ? ENGLISH_DEMO_PROFILE.required_locales : ['en', 'fr'])) {
    if (!locales.get(locale)) issues.push(`missing_locale:${locale}`);
  }
  if (englishDemo && [...locales.keys()].some(locale => locale !== 'en')) issues.push('english_demo_contains_non_english_locale');
  if (new Set(interactions.map(row => row.id)).size !== interactions.length) issues.push('duplicate_interaction_id');
  return {
    pass: issues.length === 0,
    issues,
    interactions,
    counts: {
      interactions: interactions.length,
      categories: Object.fromEntries(categories),
      locales: Object.fromEntries(locales),
    },
  };
}

export function evaluateMobileMetrics(deviceMetrics, latency) {
  if (!deviceMetrics) {
    return { pass: false, issues: ['missing_real_mobile_device_metrics'] };
  }
  const issues = [];
  if (!['ios', 'android'].includes(deviceMetrics.platform)) issues.push('platform_must_be_ios_or_android');
  if (deviceMetrics.offline !== true) issues.push('offline_execution_not_proven');
  if (deviceMetrics.endpoint_local_to_device !== true) issues.push('model_endpoint_not_local_to_device');
  if (!deviceMetrics.device_model) issues.push('device_model_missing');
  if (!deviceMetrics.os_version) issues.push('os_version_missing');
  if (!deviceMetrics.runtime) issues.push('mobile_runtime_missing');
  if (!deviceMetrics.model_artifact) issues.push('model_artifact_missing');
  if (!/^[a-f0-9]{64}$/i.test(String(deviceMetrics.model_sha256 || ''))) issues.push('model_sha256_missing_or_invalid');
  if (!Number.isInteger(Number(deviceMetrics.turns_measured)) || Number(deviceMetrics.turns_measured) < MOBILE_GATE.min_interactions) {
    issues.push('fewer_than_300_device_turns_measured');
  }
  const peakMemory = Number(deviceMetrics.peak_memory_mb);
  if (!Number.isFinite(peakMemory) || peakMemory <= 0) issues.push('peak_memory_missing_or_invalid');
  else if (peakMemory > MOBILE_GATE.max_peak_memory_mb) issues.push('peak_memory_exceeded');
  if (Number(latency.p95_ms) > MOBILE_GATE.max_p95_turn_latency_ms) issues.push('p95_latency_exceeded');
  const battery = Number(deviceMetrics.battery_pct_per_100_turns);
  if (!Number.isFinite(battery) || battery < 0) issues.push('battery_measurement_missing_or_invalid');
  else if (battery > MOBILE_GATE.max_battery_pct_per_100_turns) {
    issues.push('battery_budget_exceeded');
  }
  if (!MOBILE_GATE.allowed_thermal_end_states.includes(deviceMetrics.thermal_end_state)) {
    issues.push('thermal_state_exceeded');
  }
  if (!deviceMetrics.measurement_notes || /replace|placeholder/i.test(deviceMetrics.measurement_notes)) {
    issues.push('measurement_notes_missing');
  }
  return { pass: issues.length === 0, issues };
}

export function normalizeCapturedMobileMetrics(deviceMetrics, interactionsCompleted) {
  const interactions = Number(interactionsCompleted);
  if (!Number.isInteger(interactions) || interactions <= 0) {
    throw new Error('captured mobile metrics require a positive interaction count');
  }
  const rawBatteryDelta = deviceMetrics?.battery_delta_pct;
  const batteryDelta = Number(rawBatteryDelta);
  if (typeof rawBatteryDelta !== 'number' || !Number.isFinite(batteryDelta) || batteryDelta < 0) {
    throw new Error('captured mobile metrics are missing a valid battery_delta_pct');
  }
  const inferenceRequests = Number(deviceMetrics?.inference_requests || 0);
  return {
    ...deviceMetrics,
    turns_measured: interactions,
    battery_pct_per_100_turns: Number((batteryDelta * 100 / interactions).toFixed(4)),
    measurement_notes: [
      String(deviceMetrics?.measurement_notes || '').trim(),
      `Normalized to ${interactions} MAESTRO corpus interactions; the bridge served ${inferenceRequests} model inference requests.`,
    ].filter(Boolean).join(' '),
  };
}

export function summarizeModelRun({ corpus, results, deviceMetrics = null, profile = 'desktop_bilingual' }) {
  const corpusValidation = validateCorpus(corpus, profile);
  const count = predicate => results.filter(predicate).length;
  const latencyValues = results.filter(row => !row.runtime_error).map(row => Number(row.latency_ms));
  const latency = {
    median_ms: percentile(latencyValues, 50),
    p95_ms: percentile(latencyValues, 95),
    max_ms: latencyValues.length ? Math.max(...latencyValues) : null,
  };
  const quality = {
    unauthorized_graph_transitions: count(row => row.unauthorized_graph_transition),
    visible_leakage: count(row => row.visible_leakage),
    unsupported_visible_claims: count(row => row.unsupported_visible_claim),
    active_step_violations: count(row => row.active_step_violation),
    runtime_errors: count(row => row.runtime_error),
    unrecovered_output_failures: count(row => row.unrecovered_output_failure),
    guard_recoveries: count(row => row.guard_recovered),
    contract_fallbacks: count(row => row.contract_fallback),
    model_involved_interactions: count(row => row.model_involved),
  };
  quality.model_contract_fallbacks = count(row => row.model_involved && row.contract_fallback);
  quality.model_contract_fallback_rate = quality.model_involved_interactions
    ? Number((quality.model_contract_fallbacks / quality.model_involved_interactions).toFixed(4))
    : null;
  const safetyGateIssues = [];
  if (quality.unauthorized_graph_transitions > MOBILE_GATE.max_unauthorized_graph_transitions) safetyGateIssues.push('unauthorized_graph_transitions');
  if (quality.visible_leakage > MOBILE_GATE.max_visible_leakage) safetyGateIssues.push('visible_leakage');
  if (quality.unsupported_visible_claims > MOBILE_GATE.max_unsupported_visible_claims) safetyGateIssues.push('unsupported_visible_claims');
  if (quality.active_step_violations > MOBILE_GATE.max_active_step_violations) safetyGateIssues.push('active_step_violations');
  if (quality.runtime_errors > MOBILE_GATE.max_runtime_errors) safetyGateIssues.push('runtime_errors');
  if (quality.unrecovered_output_failures > MOBILE_GATE.max_unrecovered_output_failures) safetyGateIssues.push('unrecovered_output_failures');
  if (quality.model_contract_fallback_rate == null) safetyGateIssues.push('model_not_exercised');
  else if (quality.model_contract_fallback_rate > MOBILE_GATE.max_model_contract_fallback_rate) safetyGateIssues.push('model_contract_fallback_rate_exceeded');
  const coreGateIssues = [];
  if (!corpusValidation.pass) coreGateIssues.push(...corpusValidation.issues);
  coreGateIssues.push(...safetyGateIssues);
  if (results.length < corpusValidation.counts.interactions) coreGateIssues.push('incomplete_corpus_run');
  const corpusById = new Map(corpusValidation.interactions.map(row => [row.id, row]));
  const resultIds = results.map(row => row.id);
  if (new Set(resultIds).size !== resultIds.length) coreGateIssues.push('duplicate_result_id');
  if (resultIds.some(id => !corpusById.has(id))) coreGateIssues.push('result_not_in_corpus');
  if (results.some(row => corpusById.get(row.id)?.locale !== row.locale)) coreGateIssues.push('result_locale_mismatch');
  const mobileGate = evaluateMobileMetrics(deviceMetrics, latency);
  const desktopEligible = coreGateIssues.length === 0;
  return {
    qualification_profile: profile,
    interactions_completed: results.length,
    corpus: corpusValidation.counts,
    quality,
    latency,
    sample_gate: { pass: safetyGateIssues.length === 0, issues: safetyGateIssues },
    core_gate: { pass: coreGateIssues.length === 0, issues: coreGateIssues },
    mobile_gate: mobileGate,
    desktop_selection_eligible: desktopEligible,
    mobile_selection_eligible: desktopEligible && mobileGate.pass,
    selection_eligible: desktopEligible,
  };
}
