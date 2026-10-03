const TOKEN_FIELDS = [
  'prompt_tokens',
  'completion_tokens',
  'total_tokens',
  'cached_tokens',
  'cache_miss_tokens',
  'reasoning_tokens',
];

function numberOrZero(value) {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? n : 0;
}

function tokenDetails(...values) {
  return values.find(value => value && typeof value === 'object') || {};
}

export function normalizeTokenUsage(rawUsage, metadata = {}) {
  if (!rawUsage || typeof rawUsage !== 'object') return null;

  const promptDetails = tokenDetails(
    rawUsage.prompt_tokens_details,
    rawUsage.input_tokens_details,
  );
  const completionDetails = tokenDetails(
    rawUsage.completion_tokens_details,
    rawUsage.output_tokens_details,
  );

  const promptTokens = numberOrZero(rawUsage.prompt_tokens ?? rawUsage.input_tokens);
  const completionTokens = numberOrZero(rawUsage.completion_tokens ?? rawUsage.output_tokens);
  const totalTokens = numberOrZero(rawUsage.total_tokens) || promptTokens + completionTokens;
  const cachedTokens = numberOrZero(
    promptDetails.cached_tokens
      ?? rawUsage.prompt_cache_hit_tokens
      ?? rawUsage.cache_hit_tokens
      ?? rawUsage.cached_tokens,
  );
  const explicitMissTokens = rawUsage.prompt_cache_miss_tokens ?? rawUsage.cache_miss_tokens;
  const cacheMissTokens = explicitMissTokens == null
    ? Math.max(0, promptTokens - cachedTokens)
    : numberOrZero(explicitMissTokens);

  return {
    provider: metadata.provider || null,
    model: metadata.model || null,
    source: metadata.source || null,
    calls: 1,
    prompt_tokens: promptTokens,
    completion_tokens: completionTokens,
    total_tokens: totalTokens,
    cached_tokens: cachedTokens,
    cache_miss_tokens: cacheMissTokens,
    reasoning_tokens: numberOrZero(
      completionDetails.reasoning_tokens
        ?? rawUsage.reasoning_tokens,
    ),
    raw: rawUsage,
  };
}

function emptyBucket() {
  return {
    calls: 0,
    prompt_tokens: 0,
    completion_tokens: 0,
    total_tokens: 0,
    cached_tokens: 0,
    cache_miss_tokens: 0,
    reasoning_tokens: 0,
  };
}

export function createTokenUsageTotals() {
  return {
    ...emptyBucket(),
    by_provider: {},
    by_model: {},
    by_source: {},
  };
}

function addFields(target, usage) {
  const hasCallCount = Object.prototype.hasOwnProperty.call(usage, 'calls');
  target.calls += hasCallCount ? numberOrZero(usage.calls) : 1;
  for (const field of TOKEN_FIELDS) {
    target[field] += numberOrZero(usage[field]);
  }
}

function addBucket(container, key, usage) {
  if (!key) return;
  if (!container[key]) container[key] = emptyBucket();
  addFields(container[key], usage);
}

function mergeBuckets(target, source) {
  if (!source || typeof source !== 'object') return;
  for (const [key, usage] of Object.entries(source)) {
    addBucket(target, key, usage);
  }
}

export function addTokenUsage(target, usage) {
  if (!target || !usage) return target;

  addFields(target, usage);

  if (usage.by_provider) mergeBuckets(target.by_provider, usage.by_provider);
  else addBucket(target.by_provider, usage.provider, usage);

  if (usage.by_model) mergeBuckets(target.by_model, usage.by_model);
  else addBucket(target.by_model, usage.model, usage);

  if (usage.by_source) mergeBuckets(target.by_source, usage.by_source);
  else addBucket(target.by_source, usage.source, usage);

  return target;
}

export function summarizeTokenUsage(usages = []) {
  const total = createTokenUsageTotals();
  for (const usage of usages.flat().filter(Boolean)) {
    addTokenUsage(total, usage);
  }
  return total;
}
