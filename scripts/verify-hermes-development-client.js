import assert from 'node:assert/strict';
import { createHermesDevelopmentClient, HERMES_DEV_MODEL } from '../lib/hermes-development.js';
import { resolveTutorProvider } from '../lib/tutor-profile.js';
const saved = { ...process.env };
let calls = 0, checks = 0;
const cap = {};
const response = { model: HERMES_DEV_MODEL, choices: [{ message: { content: '{"selection_id":"test"}' } }], usage: { prompt_tokens: 10, completion_tokens: 5 } };
const payload = { model: HERMES_DEV_MODEL, messages: [{ role: 'user', content: 'Synthetic prompt' }] };
const transport = { chat: { completions: { create: async sent => { calls++; assert.deepEqual(sent, payload); return structuredClone(response); } } } };
const assertAdmission = value => { if (value !== cap) throw new Error('missing capability'); };
try {
  delete process.env.MAESTRO_DEVELOPMENT_TUTOR;
  await assert.rejects(createHermesDevelopmentClient({ assertAdmission, capability: cap, transport }).chat.completions.create(payload)); checks++;
  process.env.MAESTRO_DEVELOPMENT_TUTOR = 'hermes'; process.env.MAESTRO_DEV_NOUS_KEY = 'fake-test-only'; process.env.MAESTRO_DEV_RUN_AUTHORIZATION = 'fake-test-only';
  await assert.rejects(createHermesDevelopmentClient({ assertAdmission, capability: {}, transport }).chat.completions.create(payload)); checks++;
  const client = createHermesDevelopmentClient({ assertAdmission, capability: cap, transport });
  for (const bad of [{ ...payload, tools: [] }, { ...payload, model: 'different' }, { ...payload, messages: [{ role: 'tool', content: 'x' }] }]) {
    await assert.rejects(client.chat.completions.create(bad)); checks++;
  }
  assert.equal(calls, 0); checks++;
  assert.deepEqual(await client.chat.completions.create(payload), response); checks++;
  for (const wrong of [{ ...response, model: 'wrong' }, { choices: [] }, { ...response, choices: [{ message: { content: 'x', tool_calls: [{}] } }] }]) {
    await assert.rejects(createHermesDevelopmentClient({ assertAdmission, capability: cap,
      transport: { chat: { completions: { create: async () => wrong } } } }).chat.completions.create(payload)); checks++;
  }
  const deps = { isProviderAvailable: () => false, LOCAL_PROVIDER_ID: 'ollama' };
  assert.equal(resolveTutorProvider({ headers: { 'x-maestro-tutor-profile': 'local' } }, deps).providerId, 'ollama'); checks++;
  const dev = resolveTutorProvider({ headers: { 'x-maestro-tutor-profile': 'development' } }, deps);
  assert.equal(dev.providerId, 'hermes_dev'); assert.equal(dev.degraded, true); checks++;
  console.log(`HERMES DEVELOPMENT CLIENT: GREEN (${checks} checks; fake transport only)`);
} finally {
  for (const name of ['MAESTRO_DEVELOPMENT_TUTOR', 'MAESTRO_DEV_NOUS_KEY', 'MAESTRO_DEV_RUN_AUTHORIZATION']) {
    if (saved[name] === undefined) delete process.env[name]; else process.env[name] = saved[name];
  }
}
