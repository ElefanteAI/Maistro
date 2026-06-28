#!/usr/bin/env node
// Build Sec 4 open-questions registry from saved full-batch artifacts.
// Stable-green questions (green in every analyzed batch) are listed by ID only.
// Open questions get per-cartridge batch feedback rows.

import { readFileSync, readdirSync, writeFileSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..', '..');
const RESULTS_DIR = join(ROOT, 'student-engine', 'results');
const REGISTRY_DOC = join(ROOT, 'docs', 'debug', 'sec4-english-open-questions-registry.md');
const BATCH_RE = /^sim_batch_sec4_en_.+\.json$/;
const BATCH_STAMP_RE = /(\d{4}-\d{2}-\d{2}T\d{2}-\d{2}-\d{2})/;
const CORE_PERSONAS = ['lazy', 'challenger', 'normal'];

const GREEN_PROOFS = {
  's4q01/targeted lazy': 'sim_lazy_s4q01_en_2026-06-27T20-29-11.json',
  's4q01/core': 'sim_s4q01_en_lazy-challenger-normal_2026-06-27T20-29-42.json',
  's4q02/targeted lazy': 'sim_lazy_s4q02_en_2026-06-27T18-37-17.json',
  's4q02/core': 'sim_s4q02_en_all_2026-06-27T18-37-44.json',
  's4q03/targeted lazy': 'sim_lazy_s4q03_en_2026-06-27T20-40-38.json',
  's4q03/targeted normal': 'sim_normal_s4q03_en_2026-06-27T20-40-48.json',
  's4q03/core': 'sim_s4q03_en_lazy-challenger-normal_2026-06-27T20-43-53.json',
  's4q04/targeted lazy': 'sim_lazy_s4q04_en_2026-06-27T19-05-54.json',
  's4q04/core': 'sim_s4q04_en_all_2026-06-27T19-09-27.json',
  's4q06/targeted challenger': 'sim_challenger_s4q06_en_2026-06-27T20-48-53.json',
  's4q06/targeted normal': 'sim_normal_s4q06_en_2026-06-27T20-48-54.json',
  's4q06/core': 'sim_s4q06_en_lazy-challenger-normal_2026-06-27T20-49-24.json',
  's4q07/targeted lazy': 'sim_lazy_s4q07_en_2026-06-27T21-11-26.json',
  's4q07/targeted challenger': 'sim_challenger_s4q07_en_2026-06-27T21-12-40.json',
  's4q07/targeted normal': 'sim_normal_s4q07_en_2026-06-27T21-09-51.json',
  's4q07/core': 'sim_s4q07_en_lazy-challenger-normal_2026-06-27T21-11-49.json',
  's4q08/targeted lazy': 'sim_lazy_s4q08_en_2026-06-27T23-07-41.json',
  's4q08/targeted challenger': 'sim_challenger_s4q08_en_2026-06-27T23-05-24.json',
  's4q08/targeted normal': 'sim_normal_s4q08_en_2026-06-27T23-01-46.json',
  's4q08/core': 'sim_s4q08_en_lazy-challenger-normal_2026-06-27T23-08-03.json',
  's4q09/targeted lazy': 'sim_lazy_s4q09_en_2026-06-27T23-29-49.json',
  's4q09/targeted challenger': 'sim_challenger_s4q09_en_2026-06-27T23-29-47.json',
  's4q09/targeted normal': 'sim_normal_s4q09_en_2026-06-27T23-29-50.json',
  's4q09/core': 'sim_s4q09_en_lazy-challenger-normal_2026-06-27T23-29-23.json',
  's4q10/targeted lazy': 'sim_lazy_s4q10_en_2026-06-28T15-36-31.json',
  's4q11/core': 'sim_s4q11_en_all_2026-06-27T00-22-47.json',
  's4q17/lazy hammer': 'sim_s4q17_en_lazy_x5_2026-06-23T15-27-26.json',
  's4q18/lazy hammer': 'sim_s4q18_en_lazy_x5_2026-06-23T14-48-38.json',
  's4q19/challenger hammer': 'sim_s4q19_en_challenger_x5_2026-06-23T20-29-21.json',
  's4q21/targeted lazy': 'sim_lazy_s4q21_en_2026-06-26T23-11-53.json',
  's4q21/core': 'sim_s4q21_en_all_2026-06-26T23-13-58.json',
  's4q24/lazy hammer': 'sim_s4q24_en_lazy_x5_2026-06-23T15-04-29.json',
  's4q24/challenger hammer': 'sim_s4q24_en_challenger_x5_2026-06-23T20-40-20.json',
  's4q26/normal hammer': 'sim_s4q26_en_normal_x5_2026-06-23T20-06-54.json',
  's4q26/lazy hammer': 'sim_s4q26_en_lazy_x5_2026-06-23T21-53-36.json',
};

const DEEP_DIVE = {
  s4q07: 'docs/debug/s4q07-source-conflict-2026-06-04.md',
  s4q17: 'docs/debug/s4q17-lazy-root-cause-log.md',
};

function loadBatches() {
  const raw = readdirSync(RESULTS_DIR)
    .filter(name => BATCH_RE.test(name))
    .map(name => {
      const path = join(RESULTS_DIR, name);
      const data = JSON.parse(readFileSync(path, 'utf8'));
      const stamp = name.replace('sim_batch_sec4_en_', '').replace('.json', '');
      const sortStamp = name.match(BATCH_STAMP_RE)?.[1] || stamp;
      return { name, path, stamp, sortStamp, data };
    })
    .sort((a, b) => a.sortStamp.localeCompare(b.sortStamp) || a.name.localeCompare(b.name));

  // Filter invalid/partial batches (per strategy: completed ratio + runtime errors)
  // Skip artifacts from bad runs (e.g. serverless partials) so they don't become 'latest_batch'.
  // Relaxed to >=0.80 to include best-available full-attempt gates (e.g. 68/81 0-err) as latest reference
  // while still excluding true partials (<50% or high rt_err). 81/81 target will exceed 0.95 when achieved.
  const valid = raw.filter(b => {
    const d = b.data;
    if (!d || !Array.isArray(d.runs)) return false;
    const total = d.runs.length;
    if (total === 0) return false;
    const completed = d.runs.filter(r => r.completed && !r.error).length;
    const rtErr = (d.runtime_errors || 0) + (d.runs.filter(r => r.error).length);
    if (completed / total < 0.80) return false;
    if (rtErr > 5) return false;
    return true;
  });

  return valid;
}

function runIsGreen(run) {
  if (run.error) return false;
  if (!run.completed) return false;
  if (run.survey?.verdict !== 'pass') return false;
  const lit = Number(run.final_lit);
  const total = Number(run.total_concepts);
  if (!Number.isFinite(lit) || !Number.isFinite(total) || lit !== total) return false;
  return true;
}

function summarizeBatch(batch) {
  const byQuestion = new Map();
  for (const run of batch.data.runs || []) {
    const q = run.cartridge_id;
    if (!q) continue;
    if (!byQuestion.has(q)) byQuestion.set(q, []);
    byQuestion.get(q).push(run);
  }

  const perQuestion = {};
  for (const [q, runs] of byQuestion.entries()) {
    const issues = runs
      .filter(r => !runIsGreen(r))
      .map(r => ({
        persona: r.persona,
        verdict: r.survey?.verdict || (r.error ? 'error' : 'dnf'),
        concepts: `${r.final_lit ?? '-'}/${r.total_concepts ?? '-'}`,
        error: r.error || null,
      }));
    perQuestion[q] = {
      green: issues.length === 0 && runs.length === CORE_PERSONAS.length,
      completed: runs.filter(r => r.completed && !r.error).length,
      total: runs.length,
      issues,
    };
  }
  return perQuestion;
}

function buildRegistry(batches) {
  const questions = new Set();
  const matrix = new Map();

  for (const batch of batches) {
    const summary = summarizeBatch(batch);
    for (const [q, state] of Object.entries(summary)) {
      questions.add(q);
      if (!matrix.has(q)) {
        matrix.set(q, { batchHits: [], latest: null });
      }
      const entry = matrix.get(q);
      entry.batchHits.push({
        stamp: batch.stamp,
        artifact: batch.name,
        green: state.green,
        issues: state.issues,
      });
      entry.latest = {
        stamp: batch.stamp,
        artifact: batch.name,
        green: state.green,
        issues: state.issues,
      };
    }
  }

  const stable = [];
  const open = [];

  for (const q of [...questions].sort()) {
    const entry = matrix.get(q);
    const greenCount = entry.batchHits.filter(hit => hit.green).length;
    const totalBatches = entry.batchHits.length;
    const alwaysGreen = entry.batchHits.every(hit => hit.green);
    const record = {
      cartridge_id: q,
      green_batches: greenCount,
      total_batches: totalBatches,
      latest: entry.latest,
      deep_dive: DEEP_DIVE[q] || null,
      proof_slices: Object.entries(GREEN_PROOFS)
        .filter(([slice]) => slice.startsWith(`${q}/`))
        .map(([slice, artifact]) => ({ slice, artifact })),
    };
    if (alwaysGreen) stable.push(record);
    else open.push(record);
  }

  return {
    generated: new Date().toISOString(),
    batch_count: batches.length,
    latest_batch: batches.at(-1)?.name || null,
    stable,
    open,
  };
}

function formatIssueList(issues) {
  if (!issues?.length) return '—';
  return issues.map(i => `${i.persona}:${i.verdict} (${i.concepts})`).join('; ');
}

function renderMarkdown(registry) {
  const lines = [];
  lines.push('<!-- REGISTRY:START -->');
  lines.push('');
  lines.push(`_Generated: ${registry.generated}_`);
  lines.push('');
  lines.push(`- Full batches analyzed: **${registry.batch_count}**`);
  lines.push(`- Latest batch artifact: \`${registry.latest_batch}\``);
  lines.push(`- Stable green cartridges: **${registry.stable.length}/27**`);
  lines.push(`- Open cartridges: **${registry.open.length}/27**`);
  lines.push('');
  lines.push('## Stable green — do not document per batch');
  lines.push('');
  lines.push('These cartridges were green (3/3 core personas, full concept mastery, pass-level evaluation) in **every** saved full Sec 4 batch. No per-question batch notes required unless a future batch regresses.');
  lines.push('');
  lines.push(registry.stable.map(s => s.cartridge_id).join(', ') || '_none_');
  lines.push('');
  lines.push('## Open registry — batch feedback per question');
  lines.push('');
  lines.push('| Cartridge | Green batches | Latest batch issue | Hammer / targeted proof | Deep dive | Next action |');
  lines.push('|---|---:|---|---|---|---|');

  for (const q of registry.open) {
    const proof = q.proof_slices.length
      ? q.proof_slices.map(s => `\`${s.slice}\` → \`${s.artifact}\``).join('<br>')
      : '—';
    const deep = q.deep_dive
      ? `[log](${q.deep_dive.replace(/^docs\/debug\//, '')})`
      : '—';
    const next = q.latest.green
      ? 'Stable in latest batch; keep on watch until consecutive full gates stay green'
      : (q.proof_slices.length
        ? 'Proof recorded; run fresh full `81/81` gate to close bank-wide'
        : 'Run targeted `-p <persona> -q <id> --trials 5 --save`; append debug entry on structural root cause');
    lines.push(`| ${q.cartridge_id} | ${q.green_batches}/${q.total_batches} | ${formatIssueList(q.latest.issues)} | ${proof} | ${deep} | ${next} |`);
  }

  lines.push('');
  lines.push('## Latest batch failures only');
  lines.push('');
  const latestOpen = registry.open.filter(q => !q.latest.green);
  if (!latestOpen.length) {
    lines.push('_No open cartridges failed the latest saved full batch._');
  } else {
    for (const q of latestOpen) {
      lines.push(`- **${q.cartridge_id}** (\`${q.latest.artifact}\`): ${formatIssueList(q.latest.issues)}`);
    }
  }
  lines.push('');
  lines.push('<!-- REGISTRY:END -->');
  return lines.join('\n');
}

function upsertRegistryDoc(generatedBlock) {
  const header = readFileSync(REGISTRY_DOC, 'utf8');
  const start = '<!-- REGISTRY:START -->';
  const end = '<!-- REGISTRY:END -->';
  const startIdx = header.indexOf(start);
  const endIdx = header.indexOf(end);
  if (startIdx < 0 || endIdx < 0 || endIdx < startIdx) {
    throw new Error(`Markers missing in ${REGISTRY_DOC}`);
  }
  const suffix = header.slice(endIdx + end.length).replace(/^\n+/, '\n\n');
  const updated = `${header.slice(0, startIdx)}${generatedBlock}${suffix}`;
  writeFileSync(REGISTRY_DOC, updated);
}

function main() {
  const write = process.argv.includes('--write');
  const batches = loadBatches();
  if (!batches.length) {
    console.error('No Sec 4 full-batch artifacts found.');
    process.exit(1);
  }
  const registry = buildRegistry(batches);
  const markdown = renderMarkdown(registry);

  if (write) {
    upsertRegistryDoc(markdown);
    console.log(`Updated ${REGISTRY_DOC}`);
    console.log(`Stable: ${registry.stable.length}; Open: ${registry.open.length}`);
    return;
  }

  console.log(markdown);
  console.error(`\nStable: ${registry.stable.length}; Open: ${registry.open.length}`);
  console.error('Use --write to update the registry doc.');
}

main();
