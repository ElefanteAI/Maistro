import OpenAI from 'openai';
import { HERMES_DEVELOPMENT_TUTOR_MODEL } from './development-model-roles.js';

export const HERMES_DEV_PROVIDER = 'hermes_dev';
export const HERMES_DEV_MODEL = HERMES_DEVELOPMENT_TUTOR_MODEL;
export function hermesDevelopmentAvailable() {
  return process.env.MAESTRO_DEVELOPMENT_TUTOR === 'hermes'
    && Boolean(process.env.MAESTRO_DEV_NOUS_KEY && process.env.MAESTRO_DEV_RUN_AUTHORIZATION);
}

/** The server supplies a process-local capability minted by the synthetic
 * admission owner. No HTTP value can stand in for that capability. */
export function createHermesDevelopmentClient({ assertAdmission, capability, transport } = {}) {
  return { chat: { completions: { create: async (payload, options = {}) => {
    if (!hermesDevelopmentAvailable() || typeof assertAdmission !== 'function') throw new Error('development_unavailable');
    assertAdmission(capability);
    const allowed = new Set(['model', 'messages', 'temperature', 'max_tokens', 'response_format', 'stop', 'top_p', 'seed']);
    if (payload.model !== HERMES_DEV_MODEL || Object.keys(payload).some(key => !allowed.has(key))
      || !Array.isArray(payload.messages) || payload.messages.some(message =>
        !['system', 'user', 'assistant', 'developer'].includes(message.role) || typeof message.content !== 'string'
        || Object.keys(message).some(key => !['role', 'content'].includes(key)))) throw new Error('development_request_contract');
    // Fixed destination, no provider fallback and no automatic SDK retry.
    const client = transport || new OpenAI({ apiKey: process.env.MAESTRO_DEV_NOUS_KEY,
      baseURL: 'https://inference-api.nousresearch.com/v1', timeout: 75000, maxRetries: 0 });
    const result = await client.chat.completions.create(payload, { ...options, maxRetries: 0 });
    const message = result.choices?.[0]?.message;
    if (result.model !== HERMES_DEV_MODEL || typeof message?.content !== 'string' || message.tool_calls || message.function_call) {
      throw new Error('development_response_contract');
    }
    return result;
  } } } };
}
