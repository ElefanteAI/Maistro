#!/usr/bin/env node
import assert from 'node:assert/strict';

const BASE = process.env.MAESTRO_URL || process.env.MAESTRO_BASE_URL || 'http://127.0.0.1:3001';
const HEADERS = {
  'Content-Type': 'application/json',
  'Accept-Language': 'en',
  'X-Maestro-Response-Plane': 'student',
  'X-Maestro-Test-Insights': '1',
};
const RAW_RECOVERY = 'what total do you get when you add all 15 data values?';
const INTERNAL_LANGUAGE = /\b(?:concept ids?|lit|blocked|guard codes?|wrong mc option affirmation|prompt boundary|pedagogy_source)\b/i;

function fingerprint(value) {
  return String(value || '').toLowerCase().replace(/\s+/g, ' ').trim();
}

async function post(path, body) {
  const response = await fetch(`${BASE}${path}`, {
    method: 'POST',
    headers: HEADERS,
    body: JSON.stringify(body),
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(`${path} → ${response.status}: ${JSON.stringify(payload)}`);
  return payload;
}

async function main() {
  const sessionId = `s3q01-recovery-${Date.now()}`;
  const opening = await post('/api/start', {
    cartridge_id: 's3q01',
    session_id: sessionId,
    resume: false,
  });
  assert.equal(opening.active_step_id, 'understands_goal');

  const messages = [
    'i need help what is mode?',
    'the mode is 15',
    'i am not sure.',
    'i dont know',
    'i dont know',
    '60',
    '60',
    'WHAT THE FUCK ARE YOU TALKING ABOUT? WHAT IS MODE!!',
    'YOU ALREADY ASKED THAT!',
  ];
  const turns = [];
  for (const message of messages) {
    const turn = await post('/api/chat', {
      cartridge_id: 's3q01',
      session_id: sessionId,
      message,
    });
    turns.push(turn);
    const summary = fingerprint(turn.response).slice(0, 500);
    console.log(
      `${turns.length}. ${message} → lit=${turn.lit_count} step=${turn.active_step_id} `
      + `mode=${turn.mode} source=${turn.pedagogy_source} kind=${turn.kind} `
      + `guards=${(turn.guard_failures || []).join(',') || '-'} | ${summary}`,
    );
  }

  assert.equal(turns[0].mode, 'clarification', 'explicit definition request did not take the clarification route');
  assert.equal(turns[0].lit_count, 0, 'asking what a term means must not prove mastery');
  assert.match(turns[0].response, /mode is the value that appears most often/i);
  assert.ok(turns[1].lit_count >= 2, 'correct mode evidence did not advance the authored graph');
  assert.equal(turns[1].active_step_id, 'computes_mean_sum');
  assert.equal(turns[2].move_class, 'idle', 'generic uncertainty did not enter the help path');

  const noProgressReplies = turns.slice(2, 5).map(turn => fingerprint(turn.response));
  assert.equal(new Set(noProgressReplies).size, noProgressReplies.length, 'consecutive no-progress turns repeated one teaching action');
  for (let index = 1; index < turns.length; index += 1) {
    assert.notEqual(
      fingerprint(turns[index].response),
      fingerprint(turns[index - 1].response),
      `turn ${index + 1} repeated the immediately previous tutor response`,
    );
  }
  for (const turn of turns) {
    assert.doesNotMatch(turn.response, INTERNAL_LANGUAGE, 'student-visible reply exposed internal orchestration language');
    assert.doesNotMatch(turn.response, /what math line proves it/i, 'fallback became a generic non-teaching prompt');
  }

  for (const turn of turns.slice(5, 7)) {
    assert.notEqual(fingerprint(turn.response), RAW_RECOVERY, 'wrong numeric attempt fell back to the raw repeated question');
  }
  assert.doesNotMatch(
    turns[6].response,
    /\b(?:right track|correct|great start|good start|almost there)\b/i,
    'repeated wrong number received misleading praise',
  );
  assert.ok(
    turns.slice(5, 7).some(turn => /\b234\b|\b64\b|\b76\b|\b94\b|chunk|group/i.test(turn.response)),
    'wrong numeric attempt received neither a correction nor a smaller calculation scaffold',
  );
  assert.equal(turns[7].mode, 'clarification', 'frustration hid the student’s explicit vocabulary question');
  assert.match(turns[7].response, /mode is the value that appears most often/i);
  assert.notEqual(fingerprint(turns[8].response), RAW_RECOVERY, 'repetition complaint emitted the same raw recovery question');
  assert.ok(
    !fingerprint(turns[8].response).includes(RAW_RECOVERY),
    'repetition complaint wrapped the same mathematical request in an apology',
  );
  assert.match(
    turns[8].response,
    /\d\s*[+−\-×*÷/]\s*\d|\b(?:group|chunk|pair|table|diagram|smaller calculation)\b/i,
    'repetition complaint did not receive a changed representation or smaller operation',
  );

  console.log('S3Q01 MULTI-TURN RECOVERY: GREEN');
}

main().catch((error) => {
  console.error(`S3Q01 MULTI-TURN RECOVERY: FAIL — ${error.message}`);
  process.exit(1);
});
