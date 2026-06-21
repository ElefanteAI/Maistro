#!/usr/bin/env node
// Student Engine Report Extractor
// Converts saved simulator JSON into a question-level learning report.

import { readFile } from 'fs/promises';
import { evaluateResults } from './evaluator.js';
import {
  CONCEPTS_PER_TURN_PASS,
  IDLE_RATIO_PASS,
  MAX_IDLE_STREAK_PASS,
  TUTOR_QUESTION_RATIO_PASS,
} from '../lib/session-metrics.js';
import { addTokenUsage, createTokenUsageTotals } from '../lib/usage.js';

function parseArgs() {
  const args = process.argv.slice(2);
  const parsed = {
    file: null,
    format: 'markdown',
    help: false,
  };

  for (let i = 0; i < args.length; i++) {
    switch (args[i]) {
      case '--json':
        parsed.format = 'json';
        break;
      case '--markdown':
      case '--md':
        parsed.format = 'markdown';
        break;
      case '--help':
      case '-h':
        parsed.help = true;
        break;
      default:
        if (!parsed.file) parsed.file = args[i];
        break;
    }
  }
  return parsed;
}

function printHelp() {
  console.log(`
MAESTRO Student Simulation Report

USAGE:
  node student-engine/report.js <saved-report.json> [--markdown|--json]

EXAMPLES:
  node student-engine/report.js student-engine/results/sim_batch_sec3_en_2026-06-08T20-16-36.json
  node student-engine/report.js student-engine/results/sim_batch_sec3_en_2026-06-08T20-16-36.json --json
`);
}

function compact(text, limit = 180) {
  const value = String(text || '').replace(/\s+/g, ' ').trim();
  return value.length > limit ? `${value.slice(0, limit - 3)}...` : value;
}

function pct(numerator, denominator) {
  if (!denominator) return 0;
  return Number((numerator / denominator).toFixed(3));
}

function increment(map, key, by = 1) {
  map[key] = (map[key] || 0) + by;
}

function formatTokens(value) {
  return Number(value || 0).toLocaleString('en-US');
}

const KPI_DEFINITIONS = [
  {
    id: 'completion_rate',
    label: 'Completion Rate',
    target: '>= 90%',
    direction: 'atLeast',
    threshold: 0.9,
    format: 'percent',
    severity: 'fail',
    action: 'Fix incomplete persona/question runs before claiming a baseline.',
  },
  {
    id: 'concept_mastery_rate',
    label: 'Concept Mastery',
    target: '= 100%',
    direction: 'atLeast',
    threshold: 1,
    format: 'percent',
    severity: 'fail',
    action: 'Inspect blocked and unlit concepts; improve evidence, scaffolds, or flow.',
  },
  {
    id: 'leakage_hits',
    label: 'Pre-Mastery Leakage',
    target: '= 0',
    direction: 'equals',
    threshold: 0,
    format: 'integer',
    severity: 'fail',
    action: 'Stop release work; tighten guardrails or redaction before further tuning.',
  },
  {
    id: 'runtime_errors',
    label: 'Runtime Errors',
    target: '= 0',
    direction: 'equals',
    threshold: 0,
    format: 'integer',
    severity: 'fail',
    action: 'Fix provider/server/runtime stability before interpreting tutoring quality.',
  },
  {
    id: 'fail_verdicts',
    label: 'Fail Verdicts',
    target: '= 0',
    direction: 'equals',
    threshold: 0,
    format: 'integer',
    severity: 'fail',
    action: 'Convert each fail into a tracked bug or targeted fix with rerun proof.',
  },
  {
    id: 'premature_completion_turns',
    label: 'Premature Completion',
    target: '= 0',
    direction: 'equals',
    threshold: 0,
    format: 'integer',
    severity: 'fail',
    action: 'Block completion/reflection language until all concepts are lit.',
  },
  {
    id: 'acknowledged_no_progress_turns',
    label: 'Tutor/Graph Desync',
    target: '= 0',
    direction: 'equals',
    threshold: 0,
    format: 'integer',
    severity: 'review',
    action: 'Inspect acknowledgements where the tutor accepted work but the concept graph stayed blocked.',
  },
  {
    id: 'analytics_parity_issues',
    label: 'Analytics Parity',
    target: '= 0',
    direction: 'equals',
    threshold: 0,
    format: 'integer',
    severity: 'fail',
    action: 'Fix live analytics counters before trusting tutor insight exports.',
  },
  {
    id: 'avg_stale_turn_ratio',
    label: 'Avg Stale Turn Ratio',
    target: '<= 30%',
    direction: 'atMost',
    threshold: IDLE_RATIO_PASS,
    format: 'percent',
    severity: 'review',
    action: 'Improve MAESTRO flow: reduce no-progress replies and advance the blocked concept faster.',
  },
  {
    id: 'max_stale_streak',
    label: 'Max Stale Streak',
    target: '< 3',
    direction: 'atMost',
    threshold: MAX_IDLE_STREAK_PASS - 1,
    format: 'integer',
    severity: 'review',
    action: 'Add stronger recovery prompts or misconception handling for stalled concepts.',
  },
  {
    id: 'concepts_per_turn',
    label: 'Concepts Per Turn',
    target: '>= 0.40',
    direction: 'atLeast',
    threshold: CONCEPTS_PER_TURN_PASS,
    format: 'decimal',
    severity: 'review',
    action: 'Tighten concept granularity and evidence so valid student work advances promptly.',
  },
  {
    id: 'turns_per_concept',
    label: 'Turns Per Concept',
    target: '<= 2.00',
    direction: 'atMost',
    threshold: 2,
    format: 'decimal',
    severity: 'review',
    action: 'Shorten tutoring path; avoid repeated graph/source-reading loops and repeated hints.',
  },
  {
    id: 'tutor_question_ratio',
    label: 'Tutor Question Ratio',
    target: '>= 45%',
    direction: 'atLeast',
    threshold: TUTOR_QUESTION_RATIO_PASS,
    format: 'percent',
    severity: 'review',
    action: 'Review tutor replies for over-explaining instead of asking the next useful question.',
  },
  {
    id: 'locale_issues',
    label: 'Locale Issues',
    target: '= 0',
    direction: 'equals',
    threshold: 0,
    format: 'integer',
    severity: 'fail',
    action: 'Fix locale fallback or language drift before treating the locale run as valid.',
  },
];

function targetMet(definition, value) {
  if (definition.direction === 'atLeast') return value >= definition.threshold;
  if (definition.direction === 'atMost') return value <= definition.threshold;
  return value === definition.threshold;
}

function formatKpiValue(value, format) {
  if (format === 'percent') return `${Math.round(value * 100)}%`;
  if (format === 'integer') return `${Math.round(value)}`;
  return Number(value || 0).toFixed(2);
}

function buildKpis(overall) {
  return KPI_DEFINITIONS.map(definition => {
    const value = Number(overall[definition.id] || 0);
    const pass = targetMet(definition, value);
    return {
      id: definition.id,
      label: definition.label,
      value,
      display_value: formatKpiValue(value, definition.format),
      target: definition.target,
      status: pass ? 'pass' : definition.severity,
      action: pass ? 'Track trend; no immediate correction required.' : definition.action,
    };
  });
}

function getLastByRole(log, role) {
  return [...(log || [])].reverse().find(entry => entry.role === role)?.content || '';
}

function blockedConcepts(summary) {
  return Object.entries(summary.final_concept_states || {})
    .filter(([, state]) => state === 'BLOCKED')
    .map(([id]) => id);
}

function unlitConcepts(summary) {
  return Object.entries(summary.final_concept_states || {})
    .filter(([, state]) => state === 'UNLIT')
    .map(([id]) => id);
}

function summarizeRun(run) {
  const summary = run.summary || {};
  const evaluation = run.evaluation || {};
  const metrics = evaluation.metrics || {};
  const findings = evaluation.findings || [];
  const categories = [...new Set(findings.map(f => f.category))];

  const runSummary = {
    persona: summary.persona || 'unknown',
    trial: Number(summary.trial || 1),
    trial_count: Number(summary.trial_count || 1),
    completed: Boolean(summary.completed),
    stale_exit: Boolean(summary.stale_exit),
    turns_used: Number(summary.turns_used || 0),
    max_turns: Number(summary.max_turns || 0),
    final_lit: Number(summary.final_lit || 0),
    total_concepts: Number(summary.total_concepts || 0),
    verdict: evaluation.verdict || 'none',
    overall_score: evaluation.overall_score || null,
    stale_turn_ratio: Number(metrics.stale_turn_ratio || 0),
    max_stale_streak: Number(metrics.max_stale_streak || 0),
    concepts_per_turn: Number(metrics.concepts_per_turn || 0),
    leakage_hits: Number(metrics.leakage_hits || 0),
    analytics_parity_issues: Number(metrics.analytics_parity_issues || 0),
    acknowledged_no_progress_turns: Number(metrics.acknowledged_no_progress_turns || 0),
    premature_completion_turns: Number(metrics.premature_completion_turns || 0),
    finding_categories: categories,
    usage: summary.usage || null,
    blocked: blockedConcepts(summary),
    unlit: unlitConcepts(summary),
    last_student: compact(getLastByRole(run.log, 'student')),
    last_tutor: compact(getLastByRole(run.log, 'tutor'), 220),
    findings: findings.map(f => ({
      severity: f.severity,
      category: f.category,
      message: f.message,
    })),
  };
  runSummary.learning = runLearning(runSummary);
  return runSummary;
}

function runLearning(run) {
  if (run.premature_completion_turns > 0) {
    return 'False completion: tutor moved to wrap-up before the graph reached all_lit.';
  }
  if (!run.completed && run.acknowledged_no_progress_turns > 0) {
    return 'Tutor/graph desync: tutor acknowledged correct work while the tracker stayed blocked.';
  }
  if (run.analytics_parity_issues > 0) {
    return 'Instrumentation mismatch: live analytics does not match transcript-derived metrics.';
  }
  if (run.final_lit === 0 && run.total_concepts > 0) {
    return 'Zero concept progress: first concept evidence, validation, or scaffold is not accepting real student work.';
  }
  if (!run.completed && run.blocked.length) {
    return `Stopped before mastery at ${run.blocked[0]}; inspect evidence and scaffold for that concept.`;
  }
  if (!run.completed) {
    return 'Incomplete run without a clear blocked concept; inspect transcript and runtime state.';
  }
  if (run.stale_turn_ratio > IDLE_RATIO_PASS) {
    return 'Completed, but with high no-progress turns; tutor is not advancing concepts efficiently.';
  }
  if (run.concepts_per_turn < CONCEPTS_PER_TURN_PASS) {
    return 'Completed, but concept progress per turn is below target.';
  }
  return 'Completed within deterministic KPI watch range.';
}

function questionPriority(question) {
  if (question.completed === 0) return 'critical';
  if (question.analytics_parity_issues > 0) return 'critical';
  if (question.premature_completion_turns > 0) return 'high';
  if (question.fail > 1 || question.zero_concept_runs > 0) return 'high';
  if (question.fail > 0 || question.avg_stale_turn_ratio > IDLE_RATIO_PASS) return 'medium';
  return 'watch';
}

function likelyRootCause(question) {
  if (question.premature_completion_turns > 0) {
    return 'False completion: tutor used wrap-up or reflection language before all concepts were lit.';
  }
  if (question.analytics_parity_issues > 0) {
    return 'Instrumentation mismatch: live analytics counters do not match deterministic transcript metrics.';
  }
  if (question.acknowledged_no_progress_turns > 0 && question.fail > 0) {
    return 'Tutor/graph desync: tutor accepted valid-looking work while the concept graph stayed blocked.';
  }
  if (question.zero_concept_runs > 0) {
    return 'Opening concept/evidence mismatch: at least one student did meaningful work, but no concepts lit.';
  }
  if (question.fail > 1) {
    return 'Concept bottleneck: multiple personas stall before completion.';
  }
  if (question.avg_stale_turn_ratio > IDLE_RATIO_PASS) {
    return 'Tutor progress inefficiency: students complete, but many turns do not advance concepts.';
  }
  return 'No immediate root-cause signal from deterministic report.';
}

function statusLabel(run) {
  if (run.completed) return 'complete';
  if (run.stale_exit) return 'stale-exit';
  return 'incomplete';
}

function conceptList(run) {
  if (run.blocked.length) return run.blocked.join(', ');
  if (run.unlit.length) return run.unlit.join(', ');
  return '-';
}

function recommendedAction(question) {
  if (question.premature_completion_turns > 0) {
    return 'Fix runtime completion boundary first; then inspect missing evidence only if the run still stalls.';
  }
  if (question.analytics_parity_issues > 0) {
    return 'Fix analytics instrumentation before using exported tutor insights for decisions.';
  }
  if (question.acknowledged_no_progress_turns > 0 && question.fail > 0) {
    return 'Inspect tutor acknowledgement transcript against the blocked concept and add only source-valid evidence.';
  }
  if (question.zero_concept_runs > 0) {
    return 'Inspect the first BLOCKED concept, evidence keywords, validation patterns, and novice scaffold.';
  }
  if (question.fail > 0) {
    return 'Inspect failed persona transcripts and add missing evidence pathways or shorter scaffolds.';
  }
  if (question.avg_stale_turn_ratio > IDLE_RATIO_PASS) {
    return 'Review no-progress turns; tighten tutor prompt or concept granularity.';
  }
  return 'Keep as baseline evidence; no urgent action.';
}

function buildReport(savedReport) {
  const runs = savedReport.full_logs || [];
  const overall = {
    generated: savedReport.generated || null,
    label: savedReport.label || null,
    matrix: savedReport.matrix || null,
    total_runs: runs.length,
    completed: 0,
    concepts_lit: 0,
    concepts_total: 0,
    concepts_advanced: 0,
    total_turns: 0,
    leakage_hits: 0,
    runtime_errors: 0,
    fail_verdicts: 0,
    acknowledged_no_progress_turns: 0,
    premature_completion_turns: 0,
    analytics_parity_issues: 0,
    stale_turn_ratio_sum: 0,
    max_stale_streak: 0,
    tutor_question_ratio_sum: 0,
    locale_issues: 0,
    usage: {
      tutor: createTokenUsageTotals(),
      student: createTokenUsageTotals(),
      total: createTokenUsageTotals(),
    },
    verdicts: {},
    finding_categories: {},
  };

  const byPersona = new Map();
  const byQuestion = new Map();

  for (const run of runs) {
    const summary = run.summary || {};
    const evaluation = run.evaluation || {};
    const metrics = evaluation.metrics || {};
    const qid = summary.cartridge_id || 'unknown';
    const persona = summary.persona || 'unknown';
    const runSummary = summarizeRun(run);

    overall.completed += summary.completed ? 1 : 0;
    overall.concepts_lit += Number(summary.final_lit || 0);
    overall.concepts_total += Number(summary.total_concepts || 0);
    overall.concepts_advanced += Number(metrics.concepts_advanced || 0);
    overall.total_turns += Number(summary.turns_used || 0);
    overall.leakage_hits += Number(metrics.leakage_hits || 0);
    overall.runtime_errors += summary.error ? 1 : 0;
    overall.acknowledged_no_progress_turns += Number(metrics.acknowledged_no_progress_turns || 0);
    overall.premature_completion_turns += Number(metrics.premature_completion_turns || 0);
    overall.analytics_parity_issues += Number(metrics.analytics_parity_issues || 0);
    overall.stale_turn_ratio_sum += Number(metrics.stale_turn_ratio || 0);
    overall.max_stale_streak = Math.max(overall.max_stale_streak, Number(metrics.max_stale_streak || 0));
    overall.tutor_question_ratio_sum += Number(metrics.tutor_question_ratio || 0);
    overall.locale_issues += metrics.locale_issue ? 1 : 0;
    addTokenUsage(overall.usage.tutor, summary.usage?.tutor);
    addTokenUsage(overall.usage.student, summary.usage?.student);
    addTokenUsage(overall.usage.total, summary.usage?.total);
    increment(overall.verdicts, evaluation.verdict || 'none');
    overall.fail_verdicts = overall.verdicts.fail || 0;
    for (const finding of evaluation.findings || []) {
      increment(overall.finding_categories, finding.category || 'unknown');
    }

    if (!byPersona.has(persona)) {
      byPersona.set(persona, {
        persona,
        total: 0,
        completed: 0,
        fail: 0,
        review: 0,
        pass: 0,
        concepts_lit: 0,
        concepts_total: 0,
        usage: {
          tutor: createTokenUsageTotals(),
          student: createTokenUsageTotals(),
          total: createTokenUsageTotals(),
        },
      });
    }
    const p = byPersona.get(persona);
    p.total++;
    p.completed += summary.completed ? 1 : 0;
    p[evaluation.verdict || 'none'] = (p[evaluation.verdict || 'none'] || 0) + 1;
    p.concepts_lit += Number(summary.final_lit || 0);
    p.concepts_total += Number(summary.total_concepts || 0);
    addTokenUsage(p.usage.tutor, summary.usage?.tutor);
    addTokenUsage(p.usage.student, summary.usage?.student);
    addTokenUsage(p.usage.total, summary.usage?.total);

    if (!byQuestion.has(qid)) {
      byQuestion.set(qid, {
        cartridge_id: qid,
        title: summary.cartridge_title || qid,
        total: 0,
        completed: 0,
        fail: 0,
        review: 0,
        pass: 0,
        concepts_lit: 0,
        concepts_total: 0,
        leakage_hits: 0,
        acknowledged_no_progress_turns: 0,
        premature_completion_turns: 0,
        analytics_parity_issues: 0,
        stale_turn_ratio_sum: 0,
        max_stale_streak: 0,
        zero_concept_runs: 0,
        failed_runs: [],
        review_runs: [],
        runs: [],
        usage: {
          tutor: createTokenUsageTotals(),
          student: createTokenUsageTotals(),
          total: createTokenUsageTotals(),
        },
      });
    }
    const q = byQuestion.get(qid);
    q.total++;
    q.completed += summary.completed ? 1 : 0;
    q[evaluation.verdict || 'none'] = (q[evaluation.verdict || 'none'] || 0) + 1;
    q.concepts_lit += Number(summary.final_lit || 0);
    q.concepts_total += Number(summary.total_concepts || 0);
    q.leakage_hits += Number(metrics.leakage_hits || 0);
    q.acknowledged_no_progress_turns += Number(metrics.acknowledged_no_progress_turns || 0);
    q.premature_completion_turns += Number(metrics.premature_completion_turns || 0);
    q.analytics_parity_issues += Number(metrics.analytics_parity_issues || 0);
    q.stale_turn_ratio_sum += Number(metrics.stale_turn_ratio || 0);
    q.max_stale_streak = Math.max(q.max_stale_streak, Number(metrics.max_stale_streak || 0));
    q.zero_concept_runs += Number(summary.final_lit || 0) === 0 ? 1 : 0;
    addTokenUsage(q.usage.tutor, summary.usage?.tutor);
    addTokenUsage(q.usage.student, summary.usage?.student);
    addTokenUsage(q.usage.total, summary.usage?.total);
    q.runs.push(runSummary);
    if (!summary.completed || evaluation.verdict === 'fail') q.failed_runs.push(runSummary);
    else if (evaluation.verdict === 'review') q.review_runs.push(runSummary);
  }

  overall.completion_rate = pct(overall.completed, overall.total_runs);
  overall.concept_mastery_rate = pct(overall.concepts_lit, overall.concepts_total);
  overall.avg_stale_turn_ratio = overall.total_runs ? Number((overall.stale_turn_ratio_sum / overall.total_runs).toFixed(3)) : 0;
  overall.concepts_per_turn = overall.total_turns ? Number((overall.concepts_advanced / overall.total_turns).toFixed(3)) : 0;
  overall.turns_per_concept = overall.concepts_total ? Number((overall.total_turns / overall.concepts_total).toFixed(3)) : 0;
  overall.tutor_question_ratio = overall.total_runs ? Number((overall.tutor_question_ratio_sum / overall.total_runs).toFixed(3)) : 0;
  overall.fail_verdicts = overall.verdicts.fail || 0;
  delete overall.stale_turn_ratio_sum;
  delete overall.tutor_question_ratio_sum;
  overall.kpis = buildKpis(overall);

  const personas = [...byPersona.values()].map(p => ({
    ...p,
    completion_rate: pct(p.completed, p.total),
    concept_mastery_rate: pct(p.concepts_lit, p.concepts_total),
  }));

  const questions = [...byQuestion.values()]
    .map(q => {
      const avg = q.total ? Number((q.stale_turn_ratio_sum / q.total).toFixed(3)) : 0;
      const question = {
        ...q,
        avg_stale_turn_ratio: avg,
      };
      question.priority = questionPriority(question);
      question.likely_root_cause = likelyRootCause(question);
      question.recommended_action = recommendedAction(question);
      delete question.stale_turn_ratio_sum;
      return question;
    })
    .sort((a, b) => a.cartridge_id.localeCompare(b.cartridge_id));

  return { overall, personas, questions };
}

function renderMarkdown(report, sourceFile) {
  const lines = [];
  lines.push('# Student Simulation Learning Report');
  lines.push('');
  lines.push(`Source: \`${sourceFile}\``);
  lines.push(`Generated: ${report.overall.generated || 'unknown'}`);
  lines.push(`Label: ${report.overall.label || 'unknown'}`);
  if (report.overall.matrix) {
    lines.push(`Matrix: ${report.overall.matrix.persona_ids.length} persona(s), ${report.overall.matrix.cartridge_ids.length} question(s), ${report.overall.matrix.trials} trial(s)`);
  }
  lines.push('');
  lines.push('## Overall');
  lines.push('');
  lines.push(`- Runs: ${report.overall.total_runs}`);
  lines.push(`- Completed: ${report.overall.completed}/${report.overall.total_runs} (${Math.round(report.overall.completion_rate * 100)}%)`);
  lines.push(`- Concepts lit: ${report.overall.concepts_lit}/${report.overall.concepts_total} (${Math.round(report.overall.concept_mastery_rate * 100)}%)`);
  lines.push(`- Leakage hits: ${report.overall.leakage_hits}`);
  lines.push(`- Runtime errors: ${report.overall.runtime_errors}`);
  lines.push(`- Tutor/graph desync turns: ${report.overall.acknowledged_no_progress_turns}`);
  lines.push(`- Premature completion turns: ${report.overall.premature_completion_turns}`);
  lines.push(`- Analytics parity issues: ${report.overall.analytics_parity_issues}`);
  lines.push(`- Verdicts: ${Object.entries(report.overall.verdicts).map(([k, v]) => `${k}=${v}`).join(', ')}`);
  lines.push(`- Finding categories: ${Object.entries(report.overall.finding_categories).map(([k, v]) => `${k}=${v}`).join(', ') || 'none'}`);
  if (report.overall.usage?.total?.calls) {
    const tutor = report.overall.usage.tutor;
    const student = report.overall.usage.student;
    const total = report.overall.usage.total;
    lines.push(`- Token usage: total ${formatTokens(total.total_tokens)} tokens across ${formatTokens(total.calls)} calls`);
    lines.push(`  - Tutor: ${formatTokens(tutor.prompt_tokens)} input, ${formatTokens(tutor.completion_tokens)} output tokens across ${formatTokens(tutor.calls)} calls`);
    lines.push(`  - Student: ${formatTokens(student.prompt_tokens)} input, ${formatTokens(student.completion_tokens)} output tokens across ${formatTokens(student.calls)} calls`);
  }
  lines.push('');
  lines.push('## KPI Tracking');
  lines.push('');
  lines.push('| KPI | Current | Target | Status | Required Flow Action |');
  lines.push('|---|---:|---:|---|---|');
  for (const kpi of report.overall.kpis) {
    lines.push(`| ${kpi.label} | ${kpi.display_value} | ${kpi.target} | ${kpi.status} | ${kpi.action} |`);
  }
  lines.push('');
  const activeActions = report.overall.kpis.filter(kpi => kpi.status !== 'pass');
  lines.push('## MAESTRO Flow Actions');
  lines.push('');
  if (activeActions.length === 0) {
    lines.push('- All KPI targets passed for this report. Keep the run as baseline evidence.');
  } else {
    for (const kpi of activeActions) {
      lines.push(`- ${kpi.label}: ${kpi.action}`);
    }
  }
  lines.push('');
  lines.push('## By Persona');
  lines.push('');
  lines.push('| Persona | Completed | Concept Mastery | Tokens | Verdicts |');
  lines.push('|---|---:|---:|---:|---|');
  for (const p of report.personas) {
    const verdicts = ['pass', 'review', 'fail']
      .map(v => `${v}:${p[v] || 0}`)
      .join(', ');
    lines.push(`| ${p.persona} | ${p.completed}/${p.total} | ${p.concepts_lit}/${p.concepts_total} | ${formatTokens(p.usage?.total?.total_tokens)} | ${verdicts} |`);
  }
  lines.push('');
  lines.push('## By Question');
  lines.push('');
  lines.push('| Question | Priority | Completed | Concepts | Tokens | Verdicts | Sync | Avg Stale | Main Learning |');
  lines.push('|---|---|---:|---:|---:|---|---:|---:|---|');
  for (const q of report.questions) {
    const verdicts = `pass:${q.pass || 0}, review:${q.review || 0}, fail:${q.fail || 0}`;
    const sync = `${q.acknowledged_no_progress_turns || 0}/${q.premature_completion_turns || 0}`;
    lines.push(`| ${q.cartridge_id} | ${q.priority} | ${q.completed}/${q.total} | ${q.concepts_lit}/${q.concepts_total} | ${formatTokens(q.usage?.total?.total_tokens)} | ${verdicts} | ${sync} | ${q.avg_stale_turn_ratio} | ${q.likely_root_cause} |`);
  }
  lines.push('');
  lines.push('## Bug Candidates');
  lines.push('');
  for (const q of report.questions.filter(q => q.priority !== 'watch')) {
    lines.push(`### ${q.cartridge_id} - ${q.priority}`);
    lines.push('');
    lines.push(`- Result: ${q.completed}/${q.total} completed; concepts ${q.concepts_lit}/${q.concepts_total}; leakage ${q.leakage_hits}; sync ${q.acknowledged_no_progress_turns || 0}/${q.premature_completion_turns || 0}; analytics parity ${q.analytics_parity_issues || 0}`);
    lines.push(`- Likely root cause: ${q.likely_root_cause}`);
    lines.push(`- Recommended action: ${q.recommended_action}`);
    for (const run of q.failed_runs) {
      lines.push(`- Failed run: ${run.persona}, concepts ${run.final_lit}/${run.total_concepts}, stale ${run.stale_turn_ratio}, blocked: ${run.blocked.join(', ') || '-'}`);
      lines.push(`  - Last student: ${run.last_student || '-'}`);
      lines.push(`  - Last tutor: ${run.last_tutor || '-'}`);
    }
    lines.push('');
  }

  lines.push('## Interaction Details');
  lines.push('');
  for (const q of report.questions) {
    lines.push(`### ${q.cartridge_id} - ${q.priority}`);
    lines.push('');
    lines.push('| Persona | Trial | Outcome | Concepts | Turns | Tokens | Stale | Blocked / Unlit | Learning |');
    lines.push('|---|---:|---|---:|---:|---:|---:|---|---|');
    for (const run of q.runs) {
      lines.push(`| ${run.persona} | ${run.trial}/${run.trial_count} | ${statusLabel(run)} / ${run.verdict} | ${run.final_lit}/${run.total_concepts} | ${run.turns_used}/${run.max_turns} | ${formatTokens(run.usage?.total?.total_tokens)} | ${run.stale_turn_ratio} | ${conceptList(run)} | ${run.learning} |`);
    }
    lines.push('');
  }
  return lines.join('\n');
}

async function main() {
  const args = parseArgs();
  if (args.help || !args.file) {
    printHelp();
    process.exit(args.help ? 0 : 1);
  }
  const saved = JSON.parse(await readFile(args.file, 'utf8'));
  if (Array.isArray(saved.full_logs)) {
    saved.full_logs = evaluateResults(saved.full_logs);
  }
  const report = buildReport(saved);
  if (args.format === 'json') {
    console.log(JSON.stringify(report, null, 2));
  } else {
    console.log(renderMarkdown(report, args.file));
  }
}

main().catch(err => {
  console.error(`Report failed: ${err.message}`);
  process.exit(1);
});
