#!/usr/bin/env node
// Scan student-engine/results JSON artifacts and refresh the test-run manifest section.
// Usage:
//   node scripts/simulator/document_test_runs.js --write
//   node scripts/simulator/document_test_runs.js --since 2026-06-23
//   node scripts/simulator/document_test_runs.js --write --since 2026-06-23

import { readFileSync, readdirSync, writeFileSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..', '..');
const RESULTS_DIR = join(ROOT, 'student-engine', 'results');
const MANIFEST = join(ROOT, 'docs', 'generated', 'sec4-test-run-log.md');
const START = '<!-- TEST_RUNS:START -->';
const END = '<!-- TEST_RUNS:END -->';

function parseArgs() {
  const args = process.argv.slice(2);
  const parsed = { write: false, since: null };
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--write') parsed.write = true;
    if (args[i] === '--since') parsed.since = args[++i];
  }
  return parsed;
}

function inferCommand(summary, matrix, file) {
  const persona = matrix?.persona_ids?.join(',') || summary?.persona || '?';
  const cartridge = summary?.cartridge_id || matrix?.cartridge_ids?.[0] || '?';
  const trials = matrix?.trials || summary?.trial_count || 1;
  const batch = file.includes('batch_sec4') ? ' --batch sec4'
    : file.includes('batch_sec3') ? ' --batch sec3'
      : '';
  const question = batch ? '' : ` -q ${cartridge}`;
  const personaFlag = batch ? '' : ` -p ${persona}`;
  const trialsFlag = trials > 1 ? ` --trials ${trials}` : '';
  return `node student-engine/run.js${personaFlag}${question}${batch} --locale en --provider deepseek --save --quiet${trialsFlag}`;
}

function classifyFailure(run) {
  const s = run.summary || run;
  if (s.error) {
    if (/connection error|premature close|timeout|fetch failed/i.test(String(s.error))) {
      return 'student_provider';
    }
    return 'runtime';
  }
  const log = run.log || [];
  const offTopic = log.some(e => e.role === 'student' && /white bread|shoelace thing|2w \+ 60 = 480/i.test(e.content || ''));
  if (offTopic) return 'student_persona_drift';
  return 'graph_or_flow';
}

function isNonGreenSummary(summary) {
  const verdict = summary?.survey?.verdict;
  return Boolean(summary?.error)
    || !summary?.completed
    || (verdict && verdict !== 'pass')
    || (
      summary?.final_lit != null
      && summary?.total_concepts != null
      && summary.final_lit !== summary.total_concepts
    );
}

function summarizeFile(file) {
  const data = JSON.parse(readFileSync(join(RESULTS_DIR, file), 'utf8'));
  const runs = (data.full_logs || []).map(r => ({ summary: r.summary, log: r.log }));
  const summaries = runs.length ? runs.map(r => r.summary) : (data.runs || []);
  const matrix = data.matrix || {};
  const fails = summaries.filter(isNonGreenSummary);
  const conceptsLit = summaries.reduce((a, s) => a + (s.final_lit || 0), 0);
  const conceptsTotal = summaries.reduce((a, s) => a + (s.total_concepts || 0), 0);
  const stamp = (file.match(/(\d{4}-\d{2}-\d{2}T\d{2}-\d{2}-\d{2})/) || [])[1] || '';
  const date = stamp.slice(0, 10);
  const first = summaries[0] || {};
  const classification = fails.length
    ? [...new Set(runs.filter((_, i) => {
      const s = summaries[i];
      return isNonGreenSummary(s);
    }).map(r => classifyFailure(r)))].join(', ')
    : 'pass';
  return {
    file,
    date,
    stamp,
    label: data.label || '',
    command: inferCommand(first, matrix, file),
    runs: summaries.length,
    completed: summaries.filter(s => s.completed && !s.error).length,
    fails: fails.length,
    concepts: `${conceptsLit}/${conceptsTotal}`,
    status: fails.length ? 'FAIL' : 'PASS',
    classification,
    fail_detail: fails.map(s => `${s.persona || '?'} t${s.trial || 1} ${s.final_lit ?? '-'}/${s.total_concepts ?? '-'} ${s.survey?.verdict || s.error || 'dnf'}`).join('; '),
    purpose: file.includes('batch_') ? 'full_gate'
      : ((matrix.trials || first.trial_count || 1) > 1 ? 'hammer'
        : (summaries.length > 1 ? 'multi_persona' : 'targeted')),
  };
}

function renderTable(rows) {
  const lines = [];
  lines.push(START);
  lines.push('');
  lines.push(`_Generated: ${new Date().toISOString()}_`);
  lines.push('');
  lines.push(`Rows: **${rows.length}**`);
  lines.push('');
  lines.push('| UTC stamp | Purpose | Status | Runs | Concepts | Classification | Artifact | Fail detail |');
  lines.push('|---|---|---|---:|---|---|---|');
  for (const row of rows) {
    lines.push(`| ${row.stamp || '—'} | ${row.purpose} | ${row.status} | ${row.completed}/${row.runs} | ${row.concepts} | ${row.classification} | \`${row.file}\` | ${row.fail_detail || '—'} |`);
  }
  lines.push('');
  lines.push('### Commands (unique)');
  lines.push('');
  const commands = [...new Map(rows.map(r => [r.command, r])).values()];
  for (const row of commands) {
    lines.push(`- \`${row.command}\` → latest \`${row.file}\` (${row.status})`);
  }
  lines.push('');
  lines.push(END);
  return lines.join('\n');
}

function main() {
  const { write, since } = parseArgs();
  const files = readdirSync(RESULTS_DIR)
    .filter(f => f.startsWith('sim_') && f.endsWith('.json'))
    .filter(f => !since || f.includes(since.replace(/-/g, '-').slice(0, 10)))
    .sort();
  const rows = files.map(summarizeFile).sort((a, b) => (a.stamp || '').localeCompare(b.stamp || ''));
  const block = renderTable(rows);
  if (!write) {
    console.log(block);
    console.error(`\n${rows.length} artifacts. Use --write to update ${MANIFEST}`);
    return;
  }
  const header = readFileSync(MANIFEST, 'utf8');
  const startIdx = header.indexOf(START);
  const endIdx = header.indexOf(END);
  if (startIdx < 0 || endIdx < 0) throw new Error(`Markers missing in ${MANIFEST}`);
  const rawSuffix = header.slice(endIdx + END.length);
  const suffix = rawSuffix.trim() ? rawSuffix.replace(/^\n+/, '\n\n') : '\n';
  const updated = `${header.slice(0, startIdx)}${block}${suffix}`;
  writeFileSync(MANIFEST, updated);
  console.log(`Updated ${MANIFEST} (${rows.length} rows)`);
}

main();
