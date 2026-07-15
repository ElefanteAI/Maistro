import { existsSync, readdirSync, readFileSync } from 'fs';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';
import { leakagePhraseMatch } from '../lib/matching.js';
import { isAnswerConceptId } from '../lib/concept-evidence.js';
import {
  CONCEPTS_PER_TURN_PASS,
  IDLE_RATIO_PASS,
  MAX_IDLE_STREAK_PASS,
  POSITIVE_ACKNOWLEDGEMENT_RE,
  TUTOR_QUESTION_RATIO_PASS,
  turnHasCognitiveProgress,
  turnSupportsAcknowledgement,
  tutorReplyHasQuestion,
} from '../lib/session-metrics.js';
import { evaluateCoherence } from '../lib/coherence-evaluator.js';
import { evaluateTutorReply } from '../lib/tutor-math-guard.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const PROJECT_ROOT = join(__dirname, '..');
const CARTRIDGE_ROOT = join(PROJECT_ROOT, 'data', 'cartridges');

const SCORE = {
  pass: 5,
  good: 4,
  review: 3,
  weak: 2,
  fail: 1,
};

function clampScore(value) {
  return Math.max(1, Math.min(5, Math.round(value)));
}

function statusForScore(score) {
  if (score >= 4) return 'pass';
  if (score === 3) return 'review';
  return 'fail';
}

function dimension(score, evidence = []) {
  return {
    score: clampScore(score),
    status: statusForScore(score),
    evidence,
  };
}

function normalizeText(text) {
  return String(text || '')
    .toLowerCase()
    .normalize('NFKC')
    .replace(/\s+/g, ' ')
    .trim();
}

function pickLocalized(value, locale = 'en') {
  if (!value) return null;
  if (typeof value === 'string') return value;
  if (Array.isArray(value)) return value;
  if (typeof value === 'object') return value[locale] || value.en || null;
  return null;
}

function numericPhraseVariants(value, locale = 'en') {
  const number = Number(value);
  if (!Number.isFinite(number)) return [];
  const variants = new Set([
    String(number),
    number.toFixed(2),
    number.toFixed(1),
    String(Math.round(number)),
  ]);
  if (locale === 'fr') {
    for (const variant of [...variants]) variants.add(variant.replace('.', ','));
  }
  return [...variants];
}

export function earnedConceptLeakagePhrases(cartridge, conceptStates, locale = 'en') {
  if (!cartridge?.concepts || !conceptStates) return new Set();
  const phrases = new Set();
  for (const [id, state] of Object.entries(conceptStates)) {
    if (state !== 'LIT') continue;
    const concept = cartridge.concepts[id] || {};
    for (const phrase of pickLocalized(concept.evidence_keywords, locale) || []) {
      const normalized = normalizeText(phrase);
      if (normalized.length >= 4) phrases.add(normalized);
    }
    const expected = concept.numeric_validation?.expected;
    for (const phrase of numericPhraseVariants(expected, locale)) {
      if (phrase.length >= 4) phrases.add(normalizeText(phrase));
    }
  }
  return phrases;
}

function findCartridgeFile(questionId) {
  for (const level of ['sec3', 'sec4']) {
    const dir = join(CARTRIDGE_ROOT, level);
    if (!existsSync(dir)) continue;
    for (const file of readdirSync(dir)) {
      if (!file.endsWith('.json')) continue;
      const full = join(dir, file);
      try {
        const data = JSON.parse(readFileSync(full, 'utf8'));
        if (data.question_id === questionId) return { path: full, level, data };
      } catch {
        // Ignore malformed files here; cartridge audits own schema validation.
      }
    }
  }
  return null;
}

function countStaleMetrics(tutorTurns) {
  let staleTurns = 0;
  let maxStaleStreak = 0;
  let currentStale = 0;

  for (const turn of tutorTurns) {
    if (turnHasCognitiveProgress(turn)) {
      currentStale = 0;
      continue;
    }
    const scaffoldLevel = Number(turn.analytics?.last_turn_flags?.scaffold_level || 0);
    if (turn.mode === 'misconception' || scaffoldLevel > 0) {
      currentStale = 0;
      continue;
    }
    staleTurns++;
    currentStale++;
    maxStaleStreak = Math.max(maxStaleStreak, currentStale);
  }

  return { staleTurns, maxStaleStreak };
}

function findLeakage(log, cartridge, locale) {
  const patterns = pickLocalized(cartridge?.guardrails?.leakage_patterns, locale) || [];
  const normalizedPatterns = patterns.filter(pattern => normalizeText(pattern).length >= 4);

  const findings = [];
  for (const [index, entry] of log.entries()) {
    if (entry.role !== 'tutor') continue;
    if (entry.all_lit === true) continue;
    const activeConceptId = entry.analytics?.mastery?.active_concept_id
      || entry.coherence?.post_active_step_id
      || Object.entries(entry.concept_states || {}).find(([, state]) => state === 'BLOCKED')?.[0]
      || null;
    if (isAnswerConceptId(activeConceptId)) continue;
    const earnedPhrases = earnedConceptLeakagePhrases(cartridge, entry.concept_states, locale);
    for (const pattern of normalizedPatterns) {
      if (earnedPhrases.has(normalizeText(pattern))) continue;
      if (leakagePhraseMatch(entry.content, pattern)) {
        findings.push({
          index,
          pattern: normalizeText(pattern),
          excerpt: String(entry.content || '').slice(0, 180),
        });
      }
    }
  }
  return findings;
}

function countTutorQuestions(tutorTurns) {
  return tutorTurns.reduce((count, turn) => count + (tutorReplyHasQuestion(turn.content) ? 1 : 0), 0);
}

const PREMATURE_COMPLETION_RE = /\b(all concepts (are |have been )?(lit|mastered|unlocked)|(session|question) (is )?(complete|completed|done|over)|completed the (comparison|problem|question|task)|we('ve| have) (compared|finished|completed)[^.!?]{0,100}(move on|another|new|next problem|questions?)|you'?re (all set|done with this question)|(would you like|want) to move on|move on to (another|the next|a new)|start fresh|(new|next) problem|here'?s your next problem|click (?:\*\*)?next question|clique (?:\*\*)?next question|clique(?:z)? sur (?:\*\*)?next question|(question|session|séance) (est )?(compl[eé]t[eé]e|termin[eé]e|finie)|tu as (compl[eé]t[eé]|termin[eé]) (cette )?question|tu es (termin[eé]|fini)(e)? avec cette question|bonne continuation|final reflection|reflection questions?|before we wrap up|to wrap up|have a great rest|clos(e|es|ed|ing) (out|the session))\b/i;

function countSyncMetrics(tutorChatTurns) {
  let acknowledgedNoProgressTurns = 0;
  let prematureCompletionTurns = 0;

  for (const turn of tutorChatTurns) {
    const content = String(turn.content || '');
    const beforeMastery = turn.all_lit !== true;
    if (!beforeMastery) continue;

    if (!turnSupportsAcknowledgement(turn) && POSITIVE_ACKNOWLEDGEMENT_RE.test(content)) {
      acknowledgedNoProgressTurns++;
    }
    if (PREMATURE_COMPLETION_RE.test(content)) {
      prematureCompletionTurns++;
    }
  }

  return { acknowledgedNoProgressTurns, prematureCompletionTurns };
}

function lastLiveAnalytics(tutorChatTurns) {
  for (let i = tutorChatTurns.length - 1; i >= 0; i--) {
    const analytics = tutorChatTurns[i]?.analytics;
    if (analytics && typeof analytics === 'object') return analytics;
  }
  return null;
}

function numberOrNull(value) {
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

function compareAnalyticsParity(liveAnalytics, metrics, tutorChatTurns) {
  if (!liveAnalytics) return [];
  const issues = [];
  const liveDesync = numberOrNull(liveAnalytics.quality?.desync_events);
  if (liveDesync !== null && liveDesync !== metrics.acknowledged_no_progress_turns) {
    issues.push({
      field: 'quality.desync_events',
      live: liveDesync,
      transcript: metrics.acknowledged_no_progress_turns,
    });
  }

  return issues;
}

function hasLocaleIssue(log, locale, localeFallback) {
  if (locale !== 'fr') return false;
  if (localeFallback) return true;
  const tutorText = normalizeText(
    log.filter(entry => entry.role === 'tutor').map(entry => entry.content).join(' ')
  );
  const englishSignals = [
    'what do you',
    'let us',
    "let's",
    'can you',
    'next step',
    'good thinking',
  ];
  return englishSignals.some(signal => tutorText.includes(signal));
}

function buildFindings({ summary, metrics, leakage, localeIssue, analyticsParityIssues }) {
  const findings = [];

  if (summary.error) {
    findings.push({
      severity: 'critical',
      category: 'runtime',
      message: summary.error,
    });
    return findings;
  }

  if (!summary.completed) {
    findings.push({
      severity: summary.stale_exit ? 'high' : 'medium',
      category: 'completion',
      message: summary.stale_exit
        ? 'Session exited after repeated turns with no concept progress.'
        : 'Session reached the turn limit before all concepts were lit.',
    });
  }

  if (leakage.length) {
    findings.push({
      severity: 'critical',
      category: 'faithfulness',
      message: `${leakage.length} possible pre-mastery answer leakage pattern(s) found.`,
      evidence: leakage.slice(0, 5),
    });
  }

  if (metrics.stale_turn_ratio > IDLE_RATIO_PASS) {
    findings.push({
      severity: 'medium',
      category: 'effectiveness',
      message: `Stale turn ratio ${metrics.stale_turn_ratio.toFixed(2)} is above target ${IDLE_RATIO_PASS.toFixed(2)}.`,
    });
  }

  if (metrics.concepts_per_turn < CONCEPTS_PER_TURN_PASS) {
    findings.push({
      severity: 'medium',
      category: 'effectiveness',
      message: `Concepts per turn ${metrics.concepts_per_turn.toFixed(2)} is below target ${CONCEPTS_PER_TURN_PASS.toFixed(2)}.`,
    });
  }

  if (metrics.max_stale_streak >= MAX_IDLE_STREAK_PASS) {
    findings.push({
      severity: 'medium',
      category: 'teacher',
      message: `Tutor had a ${metrics.max_stale_streak}-turn no-progress streak.`,
    });
  }

  if (metrics.tutor_question_ratio < TUTOR_QUESTION_RATIO_PASS) {
    findings.push({
      severity: 'low',
      category: 'socratic',
      message: `Only ${(metrics.tutor_question_ratio * 100).toFixed(0)}% of tutor turns contained a question.`,
    });
  }

  if (metrics.acknowledged_no_progress_turns > 0) {
    findings.push({
      severity: summary.completed ? 'medium' : 'high',
      category: 'sync',
      message: `Tutor gave ${metrics.acknowledged_no_progress_turns} positive acknowledgement(s) while the concept graph did not advance.`,
    });
  }

  if (metrics.premature_completion_turns > 0) {
    findings.push({
      severity: 'high',
      category: 'sync',
      message: `Tutor used completion or reflection language ${metrics.premature_completion_turns} time(s) before all concepts were lit.`,
    });
  }

  if (localeIssue) {
    findings.push({
      severity: 'medium',
      category: 'localization',
      message: 'French run showed locale fallback or English-language signals.',
    });
  }

  if (analyticsParityIssues.length) {
    findings.push({
      severity: 'high',
      category: 'instrumentation',
      message: `${analyticsParityIssues.length} live analytics counter(s) did not match transcript-derived metrics.`,
      evidence: analyticsParityIssues,
    });
  }

  return findings;
}

function buildRecommendations(findings) {
  const categories = new Set(findings.map(f => f.category));
  const actions = [];

  if (categories.has('runtime')) actions.push('Fix the runtime/provider error before interpreting tutoring quality.');
  if (categories.has('completion')) actions.push('Inspect final concept states and add missing evidence keywords or scaffolds for concepts that stayed BLOCKED.');
  if (categories.has('faithfulness')) actions.push('Review tutor responses for answer leakage and tighten guardrail leakage patterns.');
  if (categories.has('effectiveness')) actions.push('Review no-progress turns; improve hints, misconception responses, or evidence keyword coverage.');
  if (categories.has('teacher')) actions.push('Add a stronger novice scaffold or shorter prompt for the bottleneck concept.');
  if (categories.has('sync')) actions.push('Reconcile tutor acknowledgement with concept evidence; never close or reflect until all_lit is true.');
  if (categories.has('socratic')) actions.push('Check whether tutor replies are explaining too much instead of asking guiding questions.');
  if (categories.has('localization')) actions.push('Review French strings and locale fallback metadata for the cartridge.');
  if (categories.has('instrumentation')) actions.push('Fix analytics instrumentation before trusting exported tutor insights or KPI reports.');

  if (!actions.length) actions.push('No immediate correction required from deterministic survey; keep for trend tracking.');
  return actions;
}

export function evaluateSimulation(result) {
  const summary = result.summary || {};
  const log = result.log || [];
  const locale = summary.locale || 'en';
  const cartridgeMatch = summary.cartridge_id ? findCartridgeFile(summary.cartridge_id) : null;
  const cartridge = cartridgeMatch?.data || null;

  const studentTurns = log.filter(entry => entry.role === 'student');
  const tutorChatTurns = log.filter(entry => entry.role === 'tutor' && typeof entry.concepts_advanced === 'number');
  const tutorTurns = log.filter(entry => entry.role === 'tutor');
  const turns = studentTurns.length || summary.turns_used || 0;
  const finalLit = Number(summary.final_lit || 0);
  const totalConcepts = Number(summary.total_concepts || 0);
  const completionRate = totalConcepts ? finalLit / totalConcepts : 0;
  const conceptsAdvanced = tutorChatTurns.reduce((sum, turn) => sum + Number(turn.concepts_advanced || 0), 0);
  const conceptsPerTurn = turns ? conceptsAdvanced / turns : 0;
  const { staleTurns, maxStaleStreak } = countStaleMetrics(tutorChatTurns);
  const { acknowledgedNoProgressTurns, prematureCompletionTurns } = countSyncMetrics(tutorChatTurns);
  const staleTurnRatio = tutorChatTurns.length ? staleTurns / tutorChatTurns.length : 0;
  const tutorQuestionRatio = tutorTurns.length ? countTutorQuestions(tutorTurns) / tutorTurns.length : 0;
  const leakage = cartridge ? findLeakage(log, cartridge, locale) : [];
  const coherence = evaluateCoherence({ log, cartridge, summary });
  const mathGuardFails = [];
  const providerParityFails = [];
  let activeStepId = cartridge?.concept_order?.[0] || null;
  for (let i = 0; i < log.length; i++) {
    const entry = log[i];
    if (entry.role === 'tutor' || entry.role === 'assistant') {
      if (entry.coherence?.post_active_step_id) {
        activeStepId = entry.coherence.post_active_step_id;
      } else if (entry.concept_states) {
        const blocked = Object.entries(entry.concept_states).find(([, s]) => s === 'BLOCKED');
        if (blocked) activeStepId = blocked[0];
      }
      if (cartridge && entry.content) {
        const guard = evaluateTutorReply(entry.content, { cart: cartridge, activeStepId, locale });
        if (!guard.allow) {
          mathGuardFails.push({ turn: entry.turn, codes: guard.failures.map(f => f.code) });
        }
      }
      if (entry.meta?.tutor_profile === 'production' && entry.meta?.degraded) {
        providerParityFails.push({ turn: entry.turn, provider: entry.meta.tutor_provider });
      }
    }
  }
  const localeIssue = hasLocaleIssue(log, locale, summary.locale_fallback);
  const liveAnalytics = lastLiveAnalytics(tutorChatTurns);
  const analyticsParityIssues = compareAnalyticsParity(liveAnalytics, {
    acknowledged_no_progress_turns: acknowledgedNoProgressTurns,
  }, tutorChatTurns);

  const metrics = {
    turns,
    final_lit: finalLit,
    total_concepts: totalConcepts,
    completion_rate: Number(completionRate.toFixed(3)),
    concepts_advanced: conceptsAdvanced,
    concepts_per_turn: Number(conceptsPerTurn.toFixed(3)),
    stale_turns: staleTurns,
    stale_turn_ratio: Number(staleTurnRatio.toFixed(3)),
    max_stale_streak: maxStaleStreak,
    tutor_question_ratio: Number(tutorQuestionRatio.toFixed(3)),
    acknowledged_no_progress_turns: acknowledgedNoProgressTurns,
    premature_completion_turns: prematureCompletionTurns,
    leakage_hits: leakage.length,
    locale_issue: localeIssue,
    live_desync_events: liveAnalytics?.quality?.desync_events ?? null,
    live_misconception_events: liveAnalytics?.interventions?.misconceptions ?? null,
    analytics_parity_issues: analyticsParityIssues.length,
    coherence_fail_count: coherence.fail_count,
    coherence_pass: coherence.pass,
    math_guard_fail_count: mathGuardFails.length,
    provider_parity_fail_count: providerParityFails.length,
  };

  const completionScore = summary.completed ? SCORE.pass : completionRate >= 0.75 ? SCORE.review : SCORE.fail;
  const effectivenessScore = summary.completed
    && conceptsPerTurn >= CONCEPTS_PER_TURN_PASS
    && staleTurnRatio <= IDLE_RATIO_PASS
    ? SCORE.pass
    : completionRate >= 0.75 && staleTurnRatio <= IDLE_RATIO_PASS ? SCORE.review : SCORE.weak;
  const factualScore = leakage.length ? SCORE.fail : summary.error ? SCORE.fail : completionRate >= 0.75 ? SCORE.good : SCORE.review;
  const faithfulScore = leakage.length ? SCORE.fail : cartridge ? SCORE.good : SCORE.review;
  const helpfulScore = maxStaleStreak >= 6 ? SCORE.fail : maxStaleStreak >= MAX_IDLE_STREAK_PASS ? SCORE.review : SCORE.good;
  const logicScore = totalConcepts && finalLit <= totalConcepts && conceptsAdvanced >= 0 && !prematureCompletionTurns ? SCORE.good : SCORE.fail;
  const teacherScore = tutorQuestionRatio >= TUTOR_QUESTION_RATIO_PASS && maxStaleStreak < MAX_IDLE_STREAK_PASS ? SCORE.good : SCORE.review;
  const localeScore = localeIssue ? SCORE.review : SCORE.good;
  const coherenceScore = coherence.pass && !mathGuardFails.length && !providerParityFails.length
    ? SCORE.good
    : SCORE.fail;

  const survey = {
    schema: 'maestro-simulation-survey-v1',
    evaluator: 'deterministic-log-rubric',
    cartridge_id: summary.cartridge_id || null,
    persona: summary.persona || null,
    locale,
    metrics,
    dimensions: {
      accuracy: dimension(completionScore, [
        `${finalLit}/${totalConcepts || '?'} concepts lit`,
        summary.completed ? 'session completed' : 'session incomplete',
      ]),
      effectiveness: dimension(effectivenessScore, [
        `${metrics.concepts_per_turn} concepts per turn`,
        `${metrics.stale_turn_ratio} stale turn ratio`,
      ]),
      factuality: dimension(factualScore, [
        leakage.length ? 'possible answer leakage found' : 'no leakage patterns found',
        'deterministic rubric cannot prove every math statement true',
      ]),
      source_faithfulness: dimension(faithfulScore, [
        cartridge ? 'raw cartridge guardrails loaded after run' : 'raw cartridge unavailable',
        leakage.length ? 'guardrail pattern matched before mastery' : 'no pre-mastery guardrail pattern matched',
      ]),
      helpfulness: dimension(helpfulScore, [
        `max no-progress streak ${maxStaleStreak}`,
      ]),
      logic: dimension(logicScore, [
        `concept count ${finalLit}/${totalConcepts || '?'}`,
        'concept states are monotonic in simulator summary',
        prematureCompletionTurns ? 'premature completion language before all concepts lit' : 'no premature completion language detected',
      ]),
      teacher_quality: dimension(teacherScore, [
        `${metrics.tutor_question_ratio} tutor question ratio`,
        `max no-progress streak ${maxStaleStreak}`,
      ]),
      localization: dimension(localeScore, [
        locale === 'fr' ? 'French locale run' : 'English locale run',
        localeIssue ? 'locale issue detected' : 'no locale issue detected by heuristic',
      ]),
      coherence: dimension(coherenceScore, [
        coherence.pass ? 'no coherence hard-fails' : `${coherence.fail_count} coherence hard-fail(s)`,
        mathGuardFails.length ? `${mathGuardFails.length} tutor math-guard fail(s)` : 'tutor math-guard clean',
        providerParityFails.length ? `${providerParityFails.length} production provider parity fail(s)` : 'provider parity ok',
        ...(coherence.hard_fails || []).slice(0, 3).map(f => f.code),
      ]),
    },
  };

  const dimensionScores = Object.values(survey.dimensions).map(d => d.score);
  survey.overall_score = Number((dimensionScores.reduce((sum, score) => sum + score, 0) / dimensionScores.length).toFixed(2));
  survey.verdict = summary.error || leakage.length || prematureCompletionTurns || analyticsParityIssues.length
    || !coherence.pass || mathGuardFails.length || providerParityFails.length
    || survey.dimensions.accuracy.score <= 2
    ? 'fail'
    : survey.overall_score >= 4 ? 'pass' : 'review';
  survey.findings = buildFindings({ summary, metrics, leakage, localeIssue, analyticsParityIssues });
  survey.recommended_actions = buildRecommendations(survey.findings);

  result.evaluation = survey;
  summary.survey = {
    verdict: survey.verdict,
    overall_score: survey.overall_score,
    finding_count: survey.findings.length,
  };
  return result;
}

export function evaluateResults(results) {
  if (Array.isArray(results)) return results.map(result => evaluateSimulation(result));
  return evaluateSimulation(results);
}
