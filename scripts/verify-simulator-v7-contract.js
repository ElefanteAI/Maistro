#!/usr/bin/env node
import assert from 'node:assert/strict';
import fs from 'node:fs';

import { prepareVisibleReply } from '../lib/session-orchestrator.js';
import {
  cognitiveProgressForMove,
  isDesyncReply,
  neutralizeDesyncPraise,
  turnHasCognitiveProgress,
  turnSupportsAcknowledgement,
} from '../lib/session-metrics.js';
import {
  attachPartialRunState,
  buildRuntimeErrorResult,
  maestroRequestTimeoutMs,
  studentProviderRuntimeError,
  tutorFallbackViolatesV7Contract,
} from '../student-engine/simulator.js';
import { selectPreLlmReply } from '../lib/reply-selector.js';
import { earnedConceptLeakagePhrases } from '../student-engine/evaluator.js';
import { graphStallForStep, recordGraphStall } from '../lib/scaffold-escalation.js';
import { messageContradictsCartFinalOption, studentMatchesFinalAnswer } from '../lib/concept-evidence.js';
import { buildMcPickRepair } from '../lib/epistemic-repair.js';

const serverSource = fs.readFileSync('server.js', 'utf8');
const orchestratorSource = fs.readFileSync('lib/session-orchestrator.js', 'utf8');
const simulatorSource = fs.readFileSync('student-engine/simulator.js', 'utf8');
const runnerSource = fs.readFileSync('student-engine/run.js', 'utf8');
const turnBundleSource = fs.readFileSync('lib/turn-bundle.js', 'utf8');
assert.doesNotMatch(serverSource, /MAESTRO_ORCHESTRATOR|USE_ORCHESTRATOR|runLegacyLlmTurn/);
assert.match(serverSource, /affirmedWrong !== correctLetter/);
assert.match(serverSource, /That matches option \$\{mcLetter\}\. Can you confirm option/);
assert.doesNotMatch(orchestratorSource, /flags\.useOrchestrator|runLegacyLlmTurn/);
assert.match(simulatorSource, /attachPartialRunState\(err, log, runMeta\)/);
assert.match(runnerSource, /buildRuntimeErrorResult\(err/);
assert.match(serverSource, /cartridge_behavior_sha256: Object\.fromEntries\(cartridgeBehaviorSha256Cache\)/);
assert.match(runnerSource, /Tutor cartridge mismatch for \$\{cartridgeId\}/);
assert.doesNotMatch(simulatorSource, /await fetch\(url/);
assert.match(simulatorSource, /requestImpl\(target/);
assert.equal(maestroRequestTimeoutMs(undefined), 900000);
assert.equal(maestroRequestTimeoutMs('1200000'), 1200000);
assert.equal(maestroRequestTimeoutMs('invalid'), 900000);
assert.doesNotMatch(simulatorSource, /Fallback for provider\/LLM failure/);
assert.match(orchestratorSource, /graphStall >= 3 && recoveryScaffold/);
assert.match(turnBundleSource, /acknowledgementSupported = conceptDelta > 0/);
assert.doesNotMatch(serverSource, /function advanceConceptsFromLLM|llmJudgmentAllowedForConcept/);
assert.doesNotMatch(serverSource, /CONCEPT EVALUATION \(MANDATORY\)|MUST end your response with the concept_eval block/);
assert.doesNotMatch(orchestratorSource, /advanceConceptsFromLLM|parseConceptEval/);
assert.match(orchestratorSource, /applyOrchestratorAdvancement\(/);
assert.match(orchestratorSource, /stripConceptEval/);
assert.match(
  orchestratorSource,
  /if \(postActiveId && isAnswerConceptId\(postActiveId\)\)/,
  'final-answer repair must remain deterministic even when affect routing selects the LLM',
);

const partialRuntimeLog = [
  {
    turn: 0,
    role: 'tutor',
    content: 'Start here?',
    concept_states: { first: 'BLOCKED', second: 'UNLIT' },
    lit_count: 0,
    total_concepts: 2,
    usage: { provider: 'ollama', prompt_tokens: 10, completion_tokens: 4, total_tokens: 14 },
  },
  {
    turn: 1,
    role: 'student',
    content: 'I can do the first step.',
    usage: { provider: 'deepseek', prompt_tokens: 8, completion_tokens: 6, total_tokens: 14 },
  },
  {
    turn: 2,
    role: 'tutor',
    content: 'Now continue?',
    concept_states: { first: 'LIT', second: 'BLOCKED' },
    lit_count: 1,
    concepts_advanced: 1,
    usage: { provider: 'ollama', prompt_tokens: 12, completion_tokens: 5, total_tokens: 17 },
  },
  {
    turn: 2,
    role: 'student',
    content: 'The provider fails after this line.',
    usage: { provider: 'deepseek', prompt_tokens: 9, completion_tokens: 7, total_tokens: 16 },
  },
];
const partialRuntimeError = attachPartialRunState(
  new Error('MAESTRO /api/chat network: fetch failed'),
  partialRuntimeLog,
  { session_id: 'partial-session', total_concepts: 2, cartridge_id: 'probe' },
);
const partialRuntimeResult = buildRuntimeErrorResult(partialRuntimeError, {
  persona: 'challenger',
  provider: 'deepseek',
  locale: 'en',
  max_turns: 30,
});
assert.equal(partialRuntimeResult.summary.error_source, 'maestro_tutor');
assert.equal(partialRuntimeResult.summary.session_id, 'partial-session');
assert.equal(partialRuntimeResult.summary.turns_used, 2);
assert.equal(partialRuntimeResult.summary.final_lit, 1);
assert.equal(partialRuntimeResult.summary.total_concepts, 2);
assert.deepEqual(partialRuntimeResult.summary.final_concept_states, { first: 'LIT', second: 'BLOCKED' });
assert.equal(partialRuntimeResult.summary.usage.total.total_tokens, 61);
assert.deepEqual(partialRuntimeResult.log, partialRuntimeLog);
assert.notStrictEqual(partialRuntimeResult.log, partialRuntimeLog);

const studentProviderRuntimeResult = buildRuntimeErrorResult(
  attachPartialRunState(
    studentProviderRuntimeError('deepseek', new Error('HTTP 401 Unauthorized')),
    partialRuntimeLog.slice(0, 1),
    { session_id: 'student-provider-session', total_concepts: 2, cartridge_id: 'probe' },
  ),
  { persona: 'challenger', provider: 'deepseek', locale: 'en', max_turns: 30 },
);
assert.equal(studentProviderRuntimeResult.summary.error_source, 'student_provider');
assert.equal(studentProviderRuntimeResult.summary.session_id, 'student-provider-session');
assert.equal(studentProviderRuntimeResult.log.length, 1);

const graphStallSession = {};
assert.equal(recordGraphStall(graphStallSession, 'solve_step', false), 1);
assert.equal(recordGraphStall(graphStallSession, 'solve_step', false), 2);
assert.equal(recordGraphStall(graphStallSession, 'solve_step', false), 3);
assert.equal(graphStallForStep(graphStallSession, 'solve_step'), 3);
assert.equal(recordGraphStall(graphStallSession, 'solve_step', true), 0);
assert.equal(graphStallForStep(graphStallSession, 'solve_step'), 0);
const partialProgressSession = {};
assert.equal(recordGraphStall(partialProgressSession, 'solve_step', false), 1);
assert.equal(recordGraphStall(partialProgressSession, 'solve_step', false), 2);
assert.equal(graphStallForStep(partialProgressSession, 'solve_step'), 2);
assert.equal(recordGraphStall(partialProgressSession, 'solve_step', true), 0);
assert.equal(graphStallForStep(partialProgressSession, 'solve_step'), 0);

const optionTokenCart = {
  final_answer: 'B) 10x² + 18x + 4',
  concepts: {
    identifies_answer: {
      validation_pattern: '^[Bb]$',
      description: { en: 'matches 10x² + 18x + 4 to option B' },
    },
  },
};
const ordinaryArticleMessage = "That's a cleaner way. My answer is 10x² + 18x + 4.";
assert.equal(messageContradictsCartFinalOption(optionTokenCart, ordinaryArticleMessage, 'en'), false);
assert.equal(studentMatchesFinalAnswer(optionTokenCart, ordinaryArticleMessage, 'en'), true);

const s3q01 = JSON.parse(fs.readFileSync('data/cartridges/sec3/s3q01_statistics_distribution.json', 'utf8'));
const s3q01AnswerRepair = buildMcPickRepair(s3q01, 'en');
assert.match(s3q01AnswerRepair, /C\) The interquartile range is 10\./);
assert.match(s3q01AnswerRepair, /D\) The range is 10\./);

assert.equal(tutorFallbackViolatesV7Contract({
  mode: 'ollama',
  pedagogy_source: 'validated_llm',
}), false);

assert.equal(isDesyncReply("You've correctly checked if the point lies on your equation. What did you miss?", 0, false), false);
assert.equal(isDesyncReply("You've correctly calculated the final equation. What comes next?", 0, false), true);

const affectRouteDeps = {
  useAffectRouting: true,
  getNextBlockedConcept: () => ['step', {}],
  buildEpistemicRepairReply: () => 'repair',
  buildDistressScaffoldReply: () => 'scaffold',
  recordEngagementInsight: () => {},
};
for (const studentMove of [
  { class: 'epistemic_challenge', meta: {} },
  { class: 'distress', meta: {} },
]) {
  const route = selectPreLlmReply({
    cart: { concepts: { step: {} } },
    session: { conceptStates: { step: 'BLOCKED' } },
    message: 'help',
    studentMove,
    flags: {},
    deps: affectRouteDeps,
  });
  assert.equal(route.pedagogy_source, 'affect');
  assert.equal(tutorFallbackViolatesV7Contract(route), false);
}

const repeatedDistressRoute = selectPreLlmReply({
  cart: { concepts: { step: {} } },
  session: { conceptStates: { step: 'BLOCKED' } },
  message: 'YOU ALREADY ASKED THAT!',
  studentMove: { class: 'distress', meta: { repetition_complaint: true } },
  flags: {},
  deps: affectRouteDeps,
});
assert.equal(repeatedDistressRoute, null, 'repetition complaints must reach adaptive tutor generation');

const earnedEquationCart = {
  concepts: {
    equation: {
      evidence_keywords: { en: ['y = 2x + 8'], fr: ['y = 2x + 8'] },
    },
  },
};
assert.equal(
  earnedConceptLeakagePhrases(earnedEquationCart, { equation: 'LIT' }, 'en').has('y = 2x + 8'),
  true,
);
assert.equal(
  earnedConceptLeakagePhrases(earnedEquationCart, { equation: 'BLOCKED' }, 'en').has('y = 2x + 8'),
  false,
);

assert.equal(tutorFallbackViolatesV7Contract({
  mode: 'local-fallback',
  pedagogy_source: 'cartridge',
  all_lit: false,
}), true);

assert.equal(tutorFallbackViolatesV7Contract({
  mode: 'local-fallback',
  pedagogy_source: 'cartridge',
  kind: 'graph_stall_recovery',
  all_lit: false,
}), false);

assert.equal(tutorFallbackViolatesV7Contract({
  mode: 'local-fallback',
  pedagogy_source: 'cartridge',
  kind: 'answer_step',
  all_lit: false,
}), false);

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
assert.equal(cognitiveProgressForMove('productive', 'none', 0), true);
assert.equal(cognitiveProgressForMove('answer_pick', 'none', 0), false);
assert.equal(cognitiveProgressForMove('idle', 'partial', 0), true);
assert.equal(cognitiveProgressForMove('productive', 'none', 1), true);
assert.equal(turnSupportsAcknowledgement({ coherence: { acknowledgement_supported: false } }, 0), false);
assert.equal(isDesyncReply('Exactly right. What value do you get?', 0, false, true), false);
assert.equal(isDesyncReply('Exactly right. What value do you get?', 0, false, false), true);
assert.equal(isDesyncReply('Which letter corresponds to the correct statement?', 0, false, false), false);
assert.equal(isDesyncReply("Let's correct this: what exponent should b have?", 0, false, false), false);
assert.equal(isDesyncReply("What's the correct exponent for b?", 0, false, false), false);
assert.equal(isDesyncReply('Now that we have the correct total, divide by 15.', 0, false, false), false);
assert.equal(isDesyncReply("That's correct. What comes next?", 0, false, false), true);
assert.equal(isDesyncReply("Parfait! Quelle est l'étape suivante?", 0, false, false), true);
assert.doesNotMatch(
  neutralizeDesyncPraise("You've correctly combined the x² terms: 160x².\n\nWhat comes next?", 0, false, false),
  /correctly combined/i,
);
assert.equal(
  neutralizeDesyncPraise("You've correctly distributed the constant term. Now combine the terms: What is the sum?", 0, false, false),
  'Now combine the terms: What is the sum?',
);
assert.equal(
  neutralizeDesyncPraise("You're being careful! You've added the x² terms correctly. Now, did we miss another term?", 0, false, false),
  'Now, did we miss another term?',
);
assert.equal(
  neutralizeDesyncPraise("Parfait! Quelle est l'étape suivante?", 0, false, false),
  "Quelle est l'étape suivante?",
);

console.log('SIMULATOR V7 CONTRACT: GREEN');
