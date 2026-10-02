import assert from 'node:assert/strict';
import { hermesOnce, HERMES_MODEL } from '../../../../../../../../scripts/hermes-config.mjs';
const prompt = 'A synthetic public problem prompt';
const providerResponse = overrides => ({
  model: HERMES_MODEL,
  choices: [{ finish_reason: 'stop', message: { content: 'I would expand each term.', ...overrides } }],
  usage: { prompt_tokens: 12, completion_tokens: 9, total_tokens: 21, cost: 0 },
});
async function run(payload) {
  let body;
  const r = await hermesOnce(prompt, 1000, {
    env: { NOUS_API_KEY: 'synthetic-test-key' },
    upstreamBaseUrl: 'https://inference-api.nousresearch.com/v1',
    expectedUpstreamHost: 'inference-api.nousresearch.com',
    startNousRequestMeter: async () => ({ baseUrl: 'http://127.0.0.1:12345/v1', snapshot: () => ({ upstream_host: 'inference-api.nousresearch.com' }), close: async () => {} }),
    fetchImpl: async (_url, options) => { body = JSON.parse(options.body); return { status: 200, ok: true, text: async () => JSON.stringify(payload) }; },
  });
  return { result: r, body };
}
const good = await run(providerResponse({}));
assert.equal(good.result.ok, true);
assert.deepEqual(good.body, { model: HERMES_MODEL, messages: [{ role: 'user', content: prompt }], stream: false, max_tokens: 4096, tags: ['user=maestro-qualification'] });
assert.equal(good.result.provider_usage.cost_usd, 0);
const bads = [
  [providerResponse({}), { choices: [{ finish_reason: 'length', message: { content: 'partial' } }], model: HERMES_MODEL, usage: { cost: 0 } }, /plain student message/],
  [providerResponse({}), { ...providerResponse({}), choices: [{ finish_reason: 'stop', message: { content: 'text', tool_calls: [{}] } }] }, /plain student message/],
  [providerResponse({}), { ...providerResponse({}), choices: [{ finish_reason: 'stop', message: { content: 'text', refusal: 'no' } }] }, /plain student message/],
  [providerResponse({}), { ...providerResponse({}), usage: { prompt_tokens: 2, completion_tokens: 3, total_tokens: 5 } }, /cost was not explicitly zero/],
];
for (const [, payload, errorPattern] of bads) {
  const out = await run(payload);
  assert.equal(out.result.ok, false);
  assert.match(out.result.error, errorPattern);
  assert.equal(out.body.max_tokens, 4096);
}
console.log(JSON.stringify({ positive: { ok: good.result.ok, request_body: good.body, cost_usd: good.result.provider_usage.cost_usd }, negative_controls: bads.map(([, , error]) => String(error)), invocation_count: bads.length + 1 }, null, 2));