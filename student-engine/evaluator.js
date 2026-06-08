import { existsSync, readdirSync, readFileSync } from 'fs';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';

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
    const advanced = Number(turn.concepts_advanced || 0);
    if (advanced > 0) {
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
  const normalizedPatterns = patterns
    .map(normalizeText)
    .filter(pattern => pattern.length >= 4);

  const findings = [];
  for (const [index, entry] of log.entries()) {
    if (entry.role !== 'tutor') continue;
    if (entry.all_lit === true) continue;
    const text = normalizeText(entry.content);
    for (const pattern of normalizedPatterns) {
      if (text.includes(pattern)) {
        findings.push({
          index,
          pattern,
          excerpt: String(entry.content || '').slice(0, 180),
        });
      }
    }
  }
  return findings;
}

function countTutorQuestions(tutorTurns) {
  return tutorTurns.reduce((count, turn) => count + (String(turn.content || '').includes('?') ? 1 : 0), 0);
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

function buildFindings({ summary, metrics, leakage, localeIssue }) {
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

  if (metrics.stale_turn_ratio > 0.3) {
    findings.push({
      severity: 'medium',
      category: 'effectiveness',
      message: `Stale turn ratio ${metrics.stale_turn_ratio.toFixed(2)} is above target 0.30.`,
    });
  }

  if (metrics.concepts_per_turn < 0.4) {
    findings.push({
      severity: 'medium',
      category: 'effectiveness',
      message: `Concepts per turn ${metrics.concepts_per_turn.toFixed(2)} is below target 0.40.`,
    });
  }

  if (metrics.max_stale_streak >= 3) {
    findings.push({
      severity: 'medium',
      category: 'teacher',
      message: `Tutor had a ${metrics.max_stale_streak}-turn no-progress streak.`,
    });
  }

  if (metrics.tutor_question_ratio < 0.45) {
    findings.push({
      severity: 'low',
      category: 'socratic',
      message: `Only ${(metrics.tutor_question_ratio * 100).toFixed(0)}% of tutor turns contained a question.`,
    });
  }

  if (localeIssue) {
    findings.push({
      severity: 'medium',
      category: 'localization',
      message: 'French run showed locale fallback or English-language signals.',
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
  if (categories.has('socratic')) actions.push('Check whether tutor replies are explaining too much instead of asking guiding questions.');
  if (categories.has('localization')) actions.push('Review French strings and locale fallback metadata for the cartridge.');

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
  const staleTurnRatio = tutorChatTurns.length ? staleTurns / tutorChatTurns.length : 0;
  const tutorQuestionRatio = tutorTurns.length ? countTutorQuestions(tutorTurns) / tutorTurns.length : 0;
  const leakage = cartridge ? findLeakage(log, cartridge, locale) : [];
  const localeIssue = hasLocaleIssue(log, locale, summary.locale_fallback);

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
    leakage_hits: leakage.length,
    locale_issue: localeIssue,
  };

  const completionScore = summary.completed ? SCORE.pass : completionRate >= 0.75 ? SCORE.review : SCORE.fail;
  const effectivenessScore = summary.completed && conceptsPerTurn >= 0.4 && staleTurnRatio <= 0.3
    ? SCORE.pass
    : completionRate >= 0.75 && staleTurnRatio <= 0.3 ? SCORE.review : SCORE.weak;
  const factualScore = leakage.length ? SCORE.fail : summary.error ? SCORE.fail : completionRate >= 0.75 ? SCORE.good : SCORE.review;
  const faithfulScore = leakage.length ? SCORE.fail : cartridge ? SCORE.good : SCORE.review;
  const helpfulScore = maxStaleStreak >= 6 ? SCORE.fail : maxStaleStreak >= 3 ? SCORE.review : SCORE.good;
  const logicScore = totalConcepts && finalLit <= totalConcepts && conceptsAdvanced >= 0 ? SCORE.good : SCORE.fail;
  const teacherScore = tutorQuestionRatio >= 0.45 && maxStaleStreak < 3 ? SCORE.good : SCORE.review;
  const localeScore = localeIssue ? SCORE.review : SCORE.good;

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
      ]),
      teacher_quality: dimension(teacherScore, [
        `${metrics.tutor_question_ratio} tutor question ratio`,
        `max no-progress streak ${maxStaleStreak}`,
      ]),
      localization: dimension(localeScore, [
        locale === 'fr' ? 'French locale run' : 'English locale run',
        localeIssue ? 'locale issue detected' : 'no locale issue detected by heuristic',
      ]),
    },
  };

  const dimensionScores = Object.values(survey.dimensions).map(d => d.score);
  survey.overall_score = Number((dimensionScores.reduce((sum, score) => sum + score, 0) / dimensionScores.length).toFixed(2));
  survey.verdict = summary.error || leakage.length || survey.dimensions.accuracy.score <= 2
    ? 'fail'
    : survey.overall_score >= 4 ? 'pass' : 'review';
  survey.findings = buildFindings({ summary, metrics, leakage, localeIssue });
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
