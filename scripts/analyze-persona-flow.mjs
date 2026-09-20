#!/usr/bin/env node

/*
 * Offline persona-flow analysis. It does not run MAESTRO or Hermes and never
 * claims to predict an unobserved lesson as fact. Horizons are checkpoints for
 * review, not turn limits.
 */
import fs from 'node:fs';
import path from 'node:path';

const HORIZONS = [3, 6, 10, 15];
const outIndex = process.argv.indexOf('--out');
const outputArgument = outIndex >= 0 ? process.argv[outIndex + 1] : null;
const files = process.argv.slice(2).filter((arg, index, args) => {
  const absoluteIndex = index + 2;
  return !arg.startsWith('--') && absoluteIndex !== outIndex + 1;
});
if (!files.length) throw new Error('Usage: node scripts/analyze-persona-flow.mjs <lesson.json> [...]');

const clean = value => String(value || '').replace(/\s+/g, ' ').trim();
const median = values => {
  const sorted = [...values].sort((a, b) => a - b);
  if (!sorted.length) return null;
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
};

function analyzeAt(lesson, horizon) {
  const turns = lesson.turns.filter(turn => Number(turn.n) <= horizon);
  const observed = turns.length;
  const last = turns.at(-1);
  const completionTurn = lesson.turns.find(turn => turn.state_after?.session_complete)?.n ?? null;
  const progressTurns = turns.filter(turn => turn.graph_advanced);
  let noProgressStreak = 0;
  let maxNoProgressStreak = 0;
  for (const turn of turns) {
    noProgressStreak = turn.graph_advanced ? 0 : noProgressStreak + 1;
    maxNoProgressStreak = Math.max(maxNoProgressStreak, noProgressStreak);
  }
  const activeSteps = turns.map(turn => turn.active_step_id).filter(Boolean);
  const activeStep = activeSteps.at(-1) || null;
  let activeStepStreak = 0;
  for (let index = turns.length - 1; index >= 0 && turns[index].active_step_id === activeStep; index--) activeStepStreak++;
  const normalizedReplies = turns.map(turn => clean(turn.tutor_response).toLowerCase()).filter(Boolean);
  const repeatedReplyCount = normalizedReplies.filter((reply, index) => normalizedReplies.indexOf(reply) < index).length;
  const guardFailureCount = turns.reduce((sum, turn) => sum + (turn.guard_failures?.length || 0), 0);
  const state = last?.state_after || {};
  const lit = Number(state.lit_count || 0);
  const total = Number(state.total_concepts || 0);
  const remaining = Math.max(0, total - lit);
  let forecast = { status: 'insufficient_observation', additional_turns: null, reason: null };
  if (completionTurn !== null && completionTurn <= horizon) {
    forecast = { status: 'observed_complete', additional_turns: 0, reason: `completed at turn ${completionTurn}` };
  } else if (observed === horizon) {
    const deltas = progressTurns.map(turn => {
      const before = Number(turn.state_before?.lit_count || 0);
      const after = Number(turn.state_after?.lit_count || 0);
      return Math.max(0, after - before);
    }).filter(Boolean);
    const rate = median(deltas);
    if (maxNoProgressStreak >= 2 || activeStepStreak >= 3 || guardFailureCount > 0) {
      forecast = { status: 'blocked_or_unpredictable', additional_turns: null, reason: 'recent non-progress, repeated active step, or guard intervention' };
    } else if (rate && remaining > 0) {
      forecast = { status: 'bounded_projection', additional_turns: Math.ceil(remaining / rate), reason: `median concepts advanced per progress turn = ${rate}` };
    } else if (remaining === 0) {
      forecast = { status: 'awaiting_completion_signal', additional_turns: null, reason: 'all concepts lit but no completion signal in observed horizon' };
    }
  }
  return {
    horizon,
    observed_turns: observed,
    observed_complete: completionTurn !== null && completionTurn <= horizon,
    completion_turn_if_observed: completionTurn !== null && completionTurn <= horizon ? completionTurn : null,
    lit_concepts: lit,
    total_concepts: total,
    remaining_concepts: remaining,
    active_step: activeStep,
    active_step_streak: activeStepStreak,
    no_progress_streak: noProgressStreak,
    max_no_progress_streak: maxNoProgressStreak,
    progress_turns: progressTurns.length,
    repeated_reply_count: repeatedReplyCount,
    guard_failure_count: guardFailureCount,
    forecast,
  };
}

const reports = files.map(file => {
  const absolute = path.resolve(file);
  const lesson = JSON.parse(fs.readFileSync(absolute, 'utf8'));
  if (!Array.isArray(lesson.turns) || !lesson.turns.length) throw new Error(`${file}: no turns`);
  return {
    schema: 'maestro-persona-flow-analysis-v1',
    source_file: path.relative(process.cwd(), absolute),
    question_id: lesson.question_id || lesson.cartridge_id || null,
    persona: lesson.persona || null,
    locale: lesson.locale || 'en',
    actual_turns: lesson.turns.length,
    actual_completion_turn: lesson.turns.find(turn => turn.state_after?.session_complete)?.n ?? null,
    checkpoints: HORIZONS.map(horizon => analyzeAt(lesson, horizon)),
    interpretation: 'Observed checkpoints are evidence. Forecasts are bounded diagnostics only; repeated/guarded flow is deliberately reported as unpredictable rather than converted into a completion estimate.',
  };
});

const output = { schema: 'maestro-persona-flow-analysis-batch-v1', generated_at: new Date().toISOString(), reports };
if (outputArgument) fs.writeFileSync(outputArgument, JSON.stringify(output, null, 2));
console.log(JSON.stringify(output, null, 2));
