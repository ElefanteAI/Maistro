#!/usr/bin/env node
import assert from 'node:assert/strict';
import fs from 'node:fs';

import { prepareVisibleReply } from '../lib/session-orchestrator.js';
import { tutorFallbackViolatesV7Contract } from '../student-engine/simulator.js';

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

console.log('SIMULATOR V7 CONTRACT: GREEN');
