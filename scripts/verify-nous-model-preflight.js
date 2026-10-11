/**
 * Bounded tests for the Nous model-availability preflight
 * (scripts/check-nous-model-availability.mjs). Everything runs against a
 * local loopback fake upstream; no real provider is contacted and no
 * credential is used.
 */
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { checkNousModelAvailability, NOUS_MODEL_PREFLIGHT_DEFAULT_BASE_URL } from './check-nous-model-availability.mjs';
import { HERMES_STUDENT_MODEL, HERMES_DEVELOPMENT_TUTOR_MODEL } from '../lib/development-model-roles.js';

let checks = 0;
const equal = (actual, expected, message) => { assert.equal(actual, expected, message); checks++; };

const fakeKey = 'sk-nous-test-not-a-real-credential';
let requestCount = 0;
let listingHandler = null;
const server = createServer((request, response) => {
  requestCount += 1;
  equal(request.method, 'GET', 'preflight uses a read-only model listing');
  if (!/^Bearer /.test(request.headers.authorization || '')) {
    response.writeHead(401, { 'content-type': 'application/json' });
    response.end('{}');
    return;
  }
  listingHandler(request, response);
});
await new Promise(resolveListen => server.listen(0, '127.0.0.1', resolveListen));
const base = `http://127.0.0.1:${server.address().port}/v1`;
const run = (options = {}) => checkNousModelAvailability({ env: { NOUS_API_KEY: fakeKey }, upstreamBaseUrl: base, ...options });
const send = (response, status, body) => {
  response.writeHead(status, { 'content-type': 'application/json' });
  response.end(body);
};

try {
  // Default contract: both pinned models are checked by default, and the
  // default target is the approved production host.
  equal(NOUS_MODEL_PREFLIGHT_DEFAULT_BASE_URL, 'https://inference-api.nousresearch.com/v1',
    'default preflight target is the approved Nous inference host');

  // Both pins listed -> OK.
  listingHandler = (request, response) => send(response, 200,
    JSON.stringify({ data: [{ id: HERMES_STUDENT_MODEL }, { id: HERMES_DEVELOPMENT_TUTOR_MODEL }, { id: 'other/model:free' }] }));
  const ok = await run();
  equal(ok.ok, true, 'both pins listed upstream passes');
  equal(ok.http_status, 200, 'listing HTTP status is recorded');
  equal(ok.listed_model_count, 3, 'listed model count is recorded');
  equal(ok.unavailable.length, 0, 'no unavailable pin remains');

  // r2 failure class: student pin removed upstream -> fail closed, no substitution.
  listingHandler = (request, response) => send(response, 200,
    JSON.stringify({ data: [{ id: HERMES_DEVELOPMENT_TUTOR_MODEL }, { id: 'solar-mini4:free' }] }));
  const missingStudent = await run();
  equal(missingStudent.ok, false, 'removed student pin fails the preflight');
  equal(missingStudent.reason, 'required_model_not_listed', 'removal reason names the missing pins');
  equal(missingStudent.unavailable.includes(HERMES_STUDENT_MODEL), true, 'the missing student pin is reported');
  equal(missingStudent.available.includes(HERMES_DEVELOPMENT_TUTOR_MODEL), true, 'the tutor pin is still reported available');

  // HTTP failure -> fail closed, availability not established.
  listingHandler = (request, response) => send(response, 500, '{}');
  const httpFailure = await run();
  equal(httpFailure.ok, false, 'HTTP 500 fails the preflight');
  equal(httpFailure.reason, 'model_listing_http_500', 'HTTP failure reason is recorded');

  // Invalid JSON -> fail closed.
  listingHandler = (request, response) => send(response, 200, 'not-json');
  const invalidJson = await run();
  equal(invalidJson.ok, false, 'invalid listing JSON fails the preflight');
  equal(invalidJson.reason, 'model_listing_invalid_json', 'invalid JSON reason is recorded');

  // Empty listing -> fail closed.
  listingHandler = (request, response) => send(response, 200, JSON.stringify({ data: [] }));
  const empty = await run();
  equal(empty.ok, false, 'empty listing fails the preflight');
  equal(empty.reason, 'model_listing_empty', 'empty listing reason is recorded');

  // Missing key -> fail closed without any network request.
  const before = requestCount;
  const noKey = await run({ env: {} });
  equal(noKey.ok, false, 'missing API key fails the preflight');
  equal(noKey.reason, 'no_nous_api_key_in_environment', 'missing key reason is recorded');
  equal(requestCount, before, 'no request is made without a key');

  // Unapproved upstream host -> refused before any network request.
  const foreign = await run({ upstreamBaseUrl: 'https://example.com/v1' });
  equal(foreign.ok, false, 'unapproved host fails the preflight');
  equal(foreign.reason, 'upstream_host_not_approved', 'unapproved host reason is recorded');
  equal(requestCount, before, 'no request is made to an unapproved host');

  console.log(`NOUS MODEL PREFLIGHT: GREEN (${checks} checks; fail-closed on missing pin, HTTP failure, invalid listing, missing key and unapproved host; no real provider invoked)`);
} finally {
  await new Promise(resolveClose => server.close(resolveClose));
}
