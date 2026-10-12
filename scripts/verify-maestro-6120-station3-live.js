#!/usr/bin/env node
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';

const BASE = process.env.MAESTRO_URL || 'http://127.0.0.1:3012';
const HEADERS = {
  'Content-Type': 'application/json',
  'Accept-Language': 'en',
  'X-Maestro-Response-Plane': 'student',
  'X-Maestro-Test-Insights': '1',
};
const INTERNAL_ARRAY = /\[[^\]\n]*\s\/\s[^\]\n]*\]/u;

function offersSmallerOperation(reply) {
  return /\d\s*[+−\-×*÷/]\s*\d/u.test(reply)
    || /\b(?:group|chunk|pair|smaller calculation|first few values)\b/iu.test(reply)
    || /\b(?:add|sum|total)\b[^.?!]*\b\d+\b[^.?!]*\b(?:and|to|plus)\b[^.?!]*\b\d+\b/iu.test(reply);
}

function correctsOrScaffolds(reply) {
  return /\b(?:not quite|that is not|that's not|isn't right|is incorrect|check(?: your)? (?:addition|arithmetic)|let's recount)\b/iu.test(reply)
    || offersSmallerOperation(reply);
}

function resourceSummary(turn) {
  const usage = turn.usage || turn.meta?.usage || {};
  return {
    calls: usage.calls ?? 'unknown',
    provider: usage.provider ?? usage.raw?.provider ?? 'unknown',
    model: usage.model ?? usage.raw?.model ?? 'unknown',
    tokens: usage.total_tokens ?? usage.raw?.total_tokens ?? 'unknown',
  };
}

async function post(path, body) {
  const response = await fetch(`${BASE}${path}`, {
    method: 'POST',
    headers: HEADERS,
    body: JSON.stringify(body),
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(`${path} returned ${response.status}: ${JSON.stringify(payload)}`);
  return payload;
}

async function main() {
  const sessionId = `maestro-6120-station3-s3q01-${Date.now()}`;
  const opening = await post('/api/start', {
    cartridge_id: 's3q01',
    session_id: sessionId,
    resume: false,
  });
  assert.equal(opening.active_step_id, 'understands_goal');

  const turns = [];
  const messages = [
    'the mode is 15',
    'i dont understand',
    '246',
    '234',
    'what does dividing 234 by 15 mean?',
  ];
  for (const message of messages) {
    const turn = await post('/api/chat', {
      cartridge_id: 's3q01',
      session_id: sessionId,
      message,
    });
    turns.push({ message, ...turn });
    console.log(`${turns.length}. ${message} -> active=${turn.active_step_id} lit=${turn.lit_count} mode=${turn.mode} usage=${JSON.stringify(resourceSummary(turn))} | ${String(turn.response || '').replace(/\s+/gu, ' ').slice(0, 360)}`);
  }

  assert.ok(turns[0].lit_count >= 2, 'the source-backed mode response did not reach the sum step');
  assert.equal(turns[0].active_step_id, 'computes_mean_sum');
  assert.equal(turns[1].active_step_id, 'computes_mean_sum');
  assert.ok(offersSmallerOperation(turns[1].response), 'confused learner did not receive a breakdown or smaller operation');
  assert.doesNotMatch(turns[1].response, /\b234\b/, 'confusion support disclosed the total');

  assert.equal(turns[2].active_step_id, 'computes_mean_sum');
  assert.ok(correctsOrScaffolds(turns[2].response), '246 received no correction or useful smaller operation');
  assert.match(turns[2].response, /246 does not match the smaller calculation 10\s*\+\s*12/iu,
    'a wrong intermediate answer did not receive source-bound feedback');
  assert.doesNotMatch(turns[2].response, /\b234\b/, 'wrong-answer guidance disclosed the total');

  assert.equal(turns[3].active_step_id, 'computes_mean_sum');
  assert.equal(turns[3].lit_count, turns[2].lit_count, 'a whole-step total bypassed the active smaller calculation');
  assert.equal(turns[4].active_step_id, 'computes_mean_sum');
  assert.match(turns[4].response, /\b(?:divide|division|dividing)\b|÷/iu, 'division question was not explained');
  assert.doesNotMatch(turns[4].response, /15[.,]6|\b15\.6\b/u, 'division explanation disclosed the mean');
  for (const turn of turns) {
    assert.ok(String(turn.response || '').trim(), 'the API returned an empty tutor reply');
    assert.doesNotMatch(turn.response, INTERNAL_ARRAY, 'raw matcher alternatives reached the student');
    assert.doesNotMatch(turn.response, /\\(?:frac|cdot|times|div)|\$\$/u, 'math notation is not plain learner-facing text');
  }

  console.log('WO-MAESTRO-6.12.0 STATION 3 S3Q01: GREEN');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch(error => {
    console.error(`WO-MAESTRO-6.12.0 STATION 3 S3Q01: FAIL — ${error.message}`);
    process.exitCode = 1;
  });
}
