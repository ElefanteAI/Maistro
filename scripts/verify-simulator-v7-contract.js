#!/usr/bin/env node
import assert from 'node:assert/strict';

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

console.log('SIMULATOR V7 CONTRACT: GREEN');
