#!/usr/bin/env node
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { classifyStepAttempt, findRelevantStepAttempt } from '../lib/step-attempt.js';
import { evaluateTutorReply } from '../lib/tutor-math-guard.js';
import { buildSessionAtBlockedConcept } from '../lib/session-fixture.js';

const BASE = process.env.MAESTRO_URL || 'http://127.0.0.1:3012';
const HEADERS = {
  'Content-Type': 'application/json',
  'Accept-Language': 'en',
  'X-Maestro-Response-Plane': 'student',
  'X-Maestro-Test-Insights': '1',
};
const steps = [
  ['understands_goal', 'We must find the height and parallel sides to compute the trapezoid area.'],
  ['finds_bc_and_ab', 'BC = 86 × sin(55°) ≈ 70.45 cm.'],
  ['finds_ab', 'AB = 86 × cos(55°) ≈ 49.33 cm.'],
  ['sets_angle_d_sine_law', 'In triangle ABD, AB is opposite angle D and AD = 73 is opposite 135°, so sin(D)/49.33 = sin(135°)/73.'],
  ['computes_sin_d', 'sin(D) = 49.33 × sin(135°) / 73 ≈ 0.478.'],
  ['finds_angle_d', 'D = arcsin(0.478) ≈ 28.54°.'],
  ['finds_bd', 'A = 180° − 135° − 28.54° = 16.46°, and BD = 73 × sin(16.46°) / sin(135°) ≈ 29.25 cm.'],
  ['finds_height', 'sin(45°) = h/BD'],
];
const cart = JSON.parse(readFileSync('data/cartridges/sec4/s4q17_trapezoid_area.json', 'utf8'));
const heightTutorQuestion = 'Checkpoint: AB is perpendicular to BC, BC is parallel to DE, and angle ABD is 135°. Therefore the acute angle between BD and a base is 45°. Write the sine ratio that relates BD, this 45° angle, and the perpendicular height h.';
const heightSetupAttempt = classifyStepAttempt(cart, 'finds_height', steps.at(-1)[1], 'en', {
  session: { history: [{ role: 'assistant', content: heightTutorQuestion }] },
});
assert.equal(heightSetupAttempt.level, 'partial', 'valid height setup must survive an unverified tutor question');
assert.equal(heightSetupAttempt.kind, 'proportion_setup');
const heightTurnSession = buildSessionAtBlockedConcept(cart, 'finds_height');
heightTurnSession.history = [{ role: 'assistant', content: heightTutorQuestion,
  teachingTask: { conceptId: 'finds_bd', kind: 'unverified', scope: 'unverified', question: heightTutorQuestion } }];
const relevantHeightAttempt = findRelevantStepAttempt(cart, heightTurnSession, steps.at(-1)[1], 'en', 'finds_height');
assert.equal(relevantHeightAttempt.conceptId, 'finds_height', 'a BD variable mention must not redirect a height setup to the BD step');
assert.equal(relevantHeightAttempt.attempt.level, 'partial');
assert.equal(relevantHeightAttempt.attempt.kind, 'proportion_setup');
const blockedHeightSession = buildSessionAtBlockedConcept(cart, 'finds_height');
const leakedHeightReply = 'AB ⟂ BC and BC ∥ DE, so BD makes an acute 45° angle with the bases. sin(45°) = h/BD h² = BD² sin²(45°) ≈ 427.7 h = 29.25 sin(45°) ≈ 20.68 cm';
assert.ok(evaluateTutorReply(leakedHeightReply, {
  cart, session: blockedHeightSession, activeStepId: 'finds_height',
  studentMessage: steps.at(-1)[1], locale: 'en', requireActiveQuestion: false,
}).failures.some(item => item.code === 'blocked_active_step_answer_reveal'),
'the active-height disclosure guard must reject an unearned numeric height');

async function post(path, body) {
  const response = await fetch(`${BASE}${path}`, {
    method: 'POST', headers: HEADERS, body: JSON.stringify(body),
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(`${path} returned ${response.status}: ${JSON.stringify(payload)}`);
  return payload;
}

async function main() {
  const sessionId = `maestro-6120-station3-s4q17-${Date.now()}`;
  const opening = await post('/api/start', {
    cartridge_id: 's4q17', session_id: sessionId, resume: false,
  });
  assert.equal(opening.active_step_id, steps[0][0]);

  let turn = null;
  for (let index = 0; index < steps.length; index += 1) {
    const [expectedStep, message] = steps[index];
    const previousActive = index === 0 ? opening.active_step_id : turn.active_step_id;
    assert.equal(previousActive, expectedStep,
      `source-backed sequence reached ${previousActive}, expected ${expectedStep}`);
    turn = await post('/api/chat', {
      cartridge_id: 's4q17', session_id: sessionId, message,
    });
    const guardFailures = turn.guard_failures || [];
    console.log(`${index + 1}. ${expectedStep} -> active=${turn.active_step_id} state=${turn.concept_states?.[expectedStep] ?? 'unknown'} lit=${turn.lit_count} mode=${turn.mode} attempt=${turn.coherence?.attempt_level ?? 'unknown'} kind=${turn.coherence?.attempt_kind ?? 'unknown'} guard_failures=${guardFailures.length} usage=${JSON.stringify(turn.usage || 'unknown')} | ${String(turn.response || '').replace(/\s+/gu, ' ').slice(0, 300)}`);
    assert.ok(String(turn.response || '').trim(), `${expectedStep}: empty tutor reply`);
    assert.notEqual(turn.mode, 'guardrail', `${expectedStep}: valid learner work hit the guardrail`);
    assert.deepEqual(guardFailures, [], `${expectedStep}: tutor response was guard-rejected`);
    assert.doesNotMatch(turn.response, /1659(?:\.15)?|20\.68/u,
      `${expectedStep}: tutor disclosed an unearned height or area`);
    if (expectedStep === 'computes_sin_d') {
      assert.doesNotMatch(turn.response, /\bA\s*=\s*45\s*(?:°\s*)?[-−]\s*D\b/iu,
        'the angle-D guidance must not use the false relation A = 45° − D');
      assert.match(turn.response, /inverse sine|arcsin/iu,
        'the angle-D guidance should use inverse sine');
    }
    if (expectedStep === 'finds_angle_d') {
      assert.match(turn.response, /180\s*°?\s*[-−]\s*135/iu,
        'the BD guidance must derive angle A from the triangle angle sum');
      assert.match(turn.response, /sine law[\s\S]*BD\s*\/\s*sin\s*\(?A/iu,
        'the BD guidance must pair BD with angle A using the sine law');
    }
    if (index < steps.length - 1) {
      assert.equal(turn.active_step_id, steps[index + 1][0],
        `${expectedStep}: expected the next source step to unlock`);
      assert.equal(turn.concept_states?.[expectedStep], 'LIT',
        `${expectedStep}: valid source work was not accepted`);
    }
  }

  assert.equal(turn.active_step_id, 'finds_height', 'height setup must remain on the height step');
  assert.equal(turn.concept_states?.finds_height, 'BLOCKED',
    'a correct intermediate setup must not claim the numeric height is complete');
  assert.equal(turn.coherence?.attempt_level, 'partial',
    'the 45-degree height setup must be accepted as a valid intermediate step');
  assert.equal(turn.coherence?.attempt_kind, 'proportion_setup');
  console.log('WO-MAESTRO-6.12.0 STATION 3 S4Q17 GEOMETRY: GREEN');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch(error => {
    console.error(`WO-MAESTRO-6.12.0 STATION 3 S4Q17 GEOMETRY: FAIL — ${error.message}`);
    process.exitCode = 1;
  });
}
