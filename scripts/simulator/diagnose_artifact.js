#!/usr/bin/env node
/**
 * Offline diagnosis for sim artifacts.
 * Usage: node scripts/simulator/diagnose_artifact.js <path-to-sim-*.json>
 * Prints verdict, stale_ratio, and details for turns with 0 concepts_advanced.
 */
import { readFileSync } from 'fs';
import { evaluateSimulation } from '../../student-engine/evaluator.js';

const file = process.argv[2];
if (!file) {
  console.error('Usage: node scripts/simulator/diagnose_artifact.js <artifact.json>');
  process.exit(1);
}
const artifact = JSON.parse(readFileSync(file, 'utf8'));
const result = artifact.full_logs ? artifact.full_logs[0] : artifact;
const evaluation = evaluateSimulation(result);
console.log('=== DIAGNOSIS for', file);
console.log('verdict:', evaluation.verdict || evaluation.evaluation?.verdict);
console.log('stale_turn_ratio:', evaluation.metrics?.stale_turn_ratio || evaluation.evaluation?.metrics?.stale_turn_ratio);
console.log('findings:', JSON.stringify(evaluation.findings || evaluation.evaluation?.findings, null, 2));
console.log('NOTE: offline gate per strategist/plan, run before edits on s4q10.');

const log = result.log || [];
console.log('\n--- Stale turns (advanced==0) details ---');
log.forEach((t, i) => {
  if (t.role === 'tutor' && (t.concepts_advanced === 0 || t.advanced === 0)) {
    const prev = log[i-1];
    const studentPhrase = prev && prev.role === 'student' ? (prev.content || prev.text || '').replace(/\n/g, ' ').slice(0,120) : 'N/A';
    const active = t.active_concept_id || (t.concept_states ? Object.keys(t.concept_states).find(k => t.concept_states[k] === 'BLOCKED') : 'unknown');
    console.log(`Turn ${i}: active=${active}, student~"${studentPhrase}"`);
  }
});
