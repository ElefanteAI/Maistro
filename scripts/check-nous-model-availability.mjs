/**
 * Fail-closed upstream model-availability preflight for the synthetic
 * development harness (r2 lesson, 2026-10-11 rehearsal: the pinned student
 * model `upstage/solar-pro4:free` had been removed upstream and was only
 * discovered as a run-time 404 after the authorization claim was spent).
 *
 * Run this BEFORE building or approving a Hermes run authorization, with the
 * same `NOUS_API_KEY` environment used by the documented direct metered API
 * transport: `node scripts/check-nous-model-availability.mjs`.
 *
 * Boundaries:
 * - It requests only the zero-cost provider model listing; no cartridge,
 *   conversation or persona data is ever transmitted.
 * - It never prints credentials and never logs the listing body.
 * - It never proposes or applies a model/provider substitution: an
 *   unavailable pin is a hard failure that requires an explicit human model
 *   decision (fail closed, exit code 1).
 * - If availability cannot be established (missing key, network or HTTP
 *   failure, invalid listing), it reports that limitation and fails closed
 *   instead of guessing.
 */
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import { HERMES_STUDENT_MODEL, HERMES_DEVELOPMENT_TUTOR_MODEL } from '../lib/development-model-roles.js';
import { NOUS_INFERENCE_HOSTS } from './nous-request-meter.mjs';

export const NOUS_MODEL_PREFLIGHT_DEFAULT_BASE_URL = 'https://inference-api.nousresearch.com/v1';
const LOOPBACK_HOSTS = new Set(['127.0.0.1', 'localhost', '[::1]']);

export async function checkNousModelAvailability({
  env = process.env,
  fetchImpl = globalThis.fetch,
  upstreamBaseUrl = NOUS_MODEL_PREFLIGHT_DEFAULT_BASE_URL,
  requiredModels = [HERMES_STUDENT_MODEL, HERMES_DEVELOPMENT_TUTOR_MODEL],
  timeoutMs = 20000,
} = {}) {
  const report = {
    checked_at: new Date().toISOString(),
    upstream_base_url: String(upstreamBaseUrl),
    required_models: [...requiredModels],
    api_key_present: false,
    http_status: null,
    listed_model_count: null,
    available: [],
    unavailable: [],
    ok: false,
    reason: null,
  };
  let url;
  try { url = new URL(String(upstreamBaseUrl || '')); }
  catch { report.reason = 'invalid_upstream_base_url'; return report; }
  const loopback = LOOPBACK_HOSTS.has(url.hostname);
  if (url.protocol !== 'https:' && !(loopback && url.protocol === 'http:')) {
    report.reason = 'upstream_must_use_https';
    return report;
  }
  if (!loopback && !NOUS_INFERENCE_HOSTS.includes(url.hostname)) {
    report.reason = 'upstream_host_not_approved';
    return report;
  }
  const apiKey = env.NOUS_API_KEY;
  if (typeof apiKey !== 'string' || !apiKey.trim()) {
    report.reason = 'no_nous_api_key_in_environment';
    return report;
  }
  report.api_key_present = true;
  let response;
  try {
    response = await fetchImpl(`${url.origin}${url.pathname.replace(/\/+$/, '')}/models`, {
      headers: { authorization: `Bearer ${apiKey}`, accept: 'application/json' },
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (error) {
    report.reason = `availability_not_established:${error?.name || 'Error'}`;
    return report;
  }
  report.http_status = Number(response.status) || null;
  if (!response.ok) {
    report.reason = `model_listing_http_${report.http_status ?? 'unknown'}`;
    return report;
  }
  let payload;
  try { payload = JSON.parse(await response.text()); }
  catch { report.reason = 'model_listing_invalid_json'; return report; }
  const listed = new Set();
  for (const entry of Array.isArray(payload?.data) ? payload.data : []) {
    if (entry && typeof entry.id === 'string' && entry.id) listed.add(entry.id);
  }
  report.listed_model_count = listed.size;
  if (listed.size === 0) { report.reason = 'model_listing_empty'; return report; }
  for (const model of requiredModels) (listed.has(model) ? report.available : report.unavailable).push(model);
  if (report.unavailable.length > 0) { report.reason = 'required_model_not_listed'; return report; }
  report.ok = true;
  return report;
}

async function main() {
  const report = await checkNousModelAvailability();
  console.log(JSON.stringify(report, null, 2));
  if (report.ok) {
    console.log('NOUS MODEL AVAILABILITY PREFLIGHT: OK (both pinned models listed upstream; no substitution performed)');
    return 0;
  }
  console.error(`NOUS MODEL AVAILABILITY PREFLIGHT: FAIL (${report.reason}) — availability is not established; do not authorize or start a lesson with the current pins`);
  return 1;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exit(await main());
}
