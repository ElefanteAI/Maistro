#!/usr/bin/env node
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';

const BASE = process.env.MAESTRO_URL || process.env.MAESTRO_BASE_URL || 'http://127.0.0.1:3001';
const HEADERS = {
  'Content-Type': 'application/json',
  'Accept-Language': 'en',
  'X-Maestro-Response-Plane': 'student',
  'X-Maestro-Test-Insights': '1',
};
const RAW_RECOVERY = 'what total do you get when you add all 15 data values?';
const INTERNAL_LANGUAGE = /\b(?:concept ids?|lit|blocked|guard codes?|wrong mc option affirmation|prompt boundary|pedagogy_source)\b/i;

export const S3Q01_RECOVERY_MESSAGES = [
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

// These checks inspect visible teaching, independently of production guard flags.
export function teachingSurfaceIssues(reply) {
  const text = String(reply || '');
  const issues = [];
  if (!text.trim()) issues.push('empty_reply');
  if (INTERNAL_LANGUAGE.test(text)
    || /\b(?:premastery\s+reply|active[_ ]step|required\s+term\s+groups)\b/i.test(text)) {
    issues.push('internal_teaching_language');
  }
  for (const [bracket] of text.matchAll(/\[[^\]\n]+\]/g)) {
    if (bracket.split(/\s+\/\s+/).length >= 3) issues.push('matcher_alternatives_in_reply');
  }
  if (/what math line proves it/i.test(text)) issues.push('generic_non_teaching_prompt');
  return issues;
}

export function asksWholeSumAgain(reply) {
  const questions = String(reply || '').match(/[^.!?]*\?/g) || [];
  return questions.some(question => /\b(?:all\s+(?:the\s+)?15|all\s+(?:the\s+)?(?:data\s+)?(?:values|numbers))\b/i.test(question)
    && /\b(?:add|sum|total)\b/i.test(question));
}

// A "smaller operation" may be symbolic (`10 + 12`) or worded (`add 10 and 12`,
// `the sum of 10 and 12`, `the first two numbers`). Accept all of them: the
// separate `asksWholeSumAgain` check still rejects a paraphrased whole-sum
// demand, so a stale request cannot pass through this helper.
export function offersSmallerOperation(reply) {
  const text = String(reply || '');
  if (/\d\s*[+−\-×*÷/]\s*\d/.test(text)) return true;
  if (/\b(?:group|chunk|pair|table|diagram|smaller calculation)\b/i.test(text)) return true;
  if (/\bfirst\s+two\s+(?:numbers|values)\b/i.test(text)) return true;
  // "<add|sum|total> ... <number> ... <and|to|plus> ... <number>" in one clause.
  return /\b(?:add(?:ing)?|sum|total)\b[^.?!]*\b\d+\b[^.?!]*\b(?:and|to|plus)\b[^.?!]*\b\d+\b/i.test(text);
}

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

  const messages = S3Q01_RECOVERY_MESSAGES;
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
    assert.deepEqual(teachingSurfaceIssues(turn.response), [], 'student-visible reply violated the teaching contract');
    assert.doesNotMatch(turn.response, /\b234\b/, 'tutor supplied the full sum before the learner earned it');
  }
  for (const turn of turns.slice(2)) {
    assert.equal(turn.lit_count, turns[1].lit_count, 'uncertainty, wrong arithmetic, or clarification received mastery credit');
    assert.equal(turn.active_step_id, 'computes_mean_sum', 'recovery left the unearned sum step');
  }

  for (const turn of turns.slice(5, 7)) {
    assert.notEqual(fingerprint(turn.response), RAW_RECOVERY, 'wrong numeric attempt fell back to the raw repeated question');
    assert.equal(asksWholeSumAgain(turn.response), false, 'wrong attempt received another whole-sum question');
  }
  assert.doesNotMatch(
    turns[6].response,
    /\b(?:right track|correct|great start|good start|almost there)\b/i,
    'repeated wrong number received misleading praise',
  );
  // Intent: a wrong numeric attempt must get a correction OR a smaller
  // calculation.
  const correctsOrScaffolds = (reply) => {
    const text = String(reply || '');
    const corrects = /\b(?:not quite|that is not|that's not|isn't right|is incorrect|check(?: your)? (?:addition|arithmetic)|let's recount)\b/i.test(text);
    return corrects || offersSmallerOperation(text);
  };
  assert.ok(
    turns.slice(5, 7).some(turn => correctsOrScaffolds(turn.response)),
    'wrong numeric attempt received neither a correction nor a smaller calculation scaffold',
  );
  assert.equal(turns[7].mode, 'clarification', 'frustration hid the student’s explicit vocabulary question');
  assert.match(turns[7].response, /mode is the value that appears most often/i);
  assert.notEqual(fingerprint(turns[8].response), RAW_RECOVERY, 'repetition complaint emitted the same raw recovery question');
  assert.ok(
    !fingerprint(turns[8].response).includes(RAW_RECOVERY),
    'repetition complaint wrapped the same mathematical request in an apology',
  );
  // A changed representation may be worded rather than symbolic. The
  // `asksWholeSumAgain` check below still rejects a paraphrased whole-sum demand.
  assert.ok(
    offersSmallerOperation(turns[8].response),
    'repetition complaint did not receive a changed representation or smaller operation',
  );
  assert.equal(asksWholeSumAgain(turns[8].response), false, 'complaint received a paraphrased whole-sum request');

  console.log('S3Q01 MULTI-TURN RECOVERY: GREEN');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((error) => {
    console.error(`S3Q01 MULTI-TURN RECOVERY: FAIL — ${error.message}`);
    process.exitCode = 1;
  });
}
