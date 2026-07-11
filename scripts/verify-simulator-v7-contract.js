#!/usr/bin/env node
import assert from 'node:assert/strict';
import fs from 'node:fs';

import { prepareVisibleReply } from '../lib/session-orchestrator.js';
import {
  isDesyncReply,
  turnHasCognitiveProgress,
  turnSupportsAcknowledgement,
} from '../lib/session-metrics.js';
import { tutorFallbackViolatesV7Contract } from '../student-engine/simulator.js';

const serverSource = fs.readFileSync('server.js', 'utf8');
const orchestratorSource = fs.readFileSync('lib/session-orchestrator.js', 'utf8');
assert.doesNotMatch(serverSource, /MAESTRO_ORCHESTRATOR|USE_ORCHESTRATOR|runLegacyLlmTurn/);
assert.doesNotMatch(orchestratorSource, /flags\.useOrchestrator|runLegacyLlmTurn/);

assert.equal(tutorFallbackViolatesV7Contract({
  mode: 'ollama',
  pedagogy_source: 'validated_llm',
}), false);

assert.equal(tutorFallbackViolatesV7Contract({
  mode: 'local-fallback',
  pedagogy_source: 'cartridge',
  all_lit: false,
}), true);

assert.equal(tutorFallbackViolatesV7Contract({
  mode: 'local-fallback',
  kind: 'mastery_close',
  all_lit: true,
}), false);

assert.equal(tutorFallbackViolatesV7Contract({
  mode: 'local-fallback',
  pedagogy_source: 'misconception',
  all_lit: false,
}), false);

assert.equal(tutorFallbackViolatesV7Contract({
  mode: 'guardrail',
  pedagogy_source: 'contract_guard',
  all_lit: false,
}), false);

const s4q18 = JSON.parse(fs.readFileSync('data/cartridges/sec4/s4q18_triangle_areas.json', 'utf8'));
const session = {
  conceptStates: Object.fromEntries(s4q18.concept_order.map((id) => {
    if (['sets_up_jnp_sine_ratio', 'area_JNP', 'area_VTS'].includes(id)) return [id, 'LIT'];
    if (id === 'sum_group_1') return [id, 'BLOCKED'];
    return [id, 'UNLIT'];
  })),
  litCount: 3,
  totalConcepts: s4q18.concept_order.length,
};
const prepared = prepareVisibleReply(
  'Since you are working with triangle JPV, recall that segment PV = 90 cm.',
  'ollama',
  { pedagogy_source: 'validated_llm' },
  {
    cart: s4q18,
    session,
    message: 'what next?',
    locale: 'en',
    litAtTurnStart: 3,
    targetIdAtTurnStart: 'sum_group_1',
    wasAllLitAtTurnStart: false,
    deps: {
      getNextBlockedConcept: () => ['sum_group_1', s4q18.concepts.sum_group_1],
      buildLocalTutorReply: () => 'LOCAL CARTRIDGE FALLBACK SHOULD NOT EMIT',
      enforcePreMasteryCompletionBoundary: (reply) => reply,
      redactPreMasteryLeakage: (reply) => reply,
    },
  },
);
assert.equal(prepared.replyMode, 'guardrail');
assert.equal(prepared.emitOptions.pedagogy_source, 'contract_guard');
assert.ok(prepared.emitOptions.guard_failures.includes('tutor_teaches_side_value_misconception'));
assert.equal(prepared.visibleReply.includes('LOCAL CARTRIDGE'), false);

const prematureClose = prepareVisibleReply(
  'Great work! You used sine law, cosine law, and triangle area formulas to compare the sums step by step.',
  'ollama',
  { pedagogy_source: 'validated_llm' },
  {
    cart: s4q18,
    session,
    message: 'thanks, see you next time',
    locale: 'en',
    litAtTurnStart: 3,
    targetIdAtTurnStart: 'sum_group_1',
    wasAllLitAtTurnStart: false,
    deps: {
      getNextBlockedConcept: () => ['sum_group_1', s4q18.concepts.sum_group_1],
      buildLocalTutorReply: () => 'LOCAL CARTRIDGE FALLBACK SHOULD NOT EMIT',
      enforcePreMasteryCompletionBoundary: (reply) => reply,
      redactPreMasteryLeakage: (reply) => reply,
    },
  },
);
assert.equal(prematureClose.replyMode, 'guardrail');
assert.ok(prematureClose.emitOptions.guard_failures.includes('premastery_reply_without_question'));
assert.match(prematureClose.visibleReply, /\?/);

const partialTurn = {
  concepts_advanced: 0,
  coherence: {
    cognitive_progress: true,
    acknowledgement_supported: true,
    attempt_level: 'partial',
  },
};
assert.equal(turnHasCognitiveProgress(partialTurn), true);
assert.equal(turnSupportsAcknowledgement(partialTurn), true);
const misconceptionTurn = {
  concepts_advanced: 0,
  coherence: {
    cognitive_progress: true,
    acknowledgement_supported: false,
    attempt_level: 'misconception',
  },
};
assert.equal(turnHasCognitiveProgress(misconceptionTurn), true);
assert.equal(turnSupportsAcknowledgement(misconceptionTurn), false);
assert.equal(isDesyncReply('Exactly right. What value do you get?', 0, false, true), false);
assert.equal(isDesyncReply('Exactly right. What value do you get?', 0, false, false), true);

console.log('SIMULATOR V7 CONTRACT: GREEN');
