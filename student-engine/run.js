#!/usr/bin/env node
// ── Student Engine CLI ───────────────────────────────────────
// Usage:
//   node student-engine/run.js                           # Interactive menu
//   node student-engine/run.js --persona lazy --question s3q01
//   node student-engine/run.js --persona all --question s3q01
//   node student-engine/run.js --batch sec3              # All personas × all Sec 3 questions
//   node student-engine/run.js --persona expanded --question s3q01 --trials 3
//   node student-engine/run.js --persona challenger --question s3q05 --provider deepseek
//   node student-engine/run.js --persona lazy --question s3q01 --save
//   node student-engine/run.js --persona lazy --question s3q01 --max-turns 15
//   node student-engine/run.js --persona normal --question s3q01 --locale fr

import { STUDENT_PROVIDERS, runSimulation, runBatch } from './simulator.js';
import { evaluateResults } from './evaluator.js';
import { personas, getPersonaIds, PERSONA_GROUPS } from './personas.js';
import { summarizeTokenUsage } from '../lib/usage.js';
import { writeFile, mkdir } from 'fs/promises';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const PROJECT_ROOT = join(__dirname, '..');
const OUTPUT_DIR = join(PROJECT_ROOT, 'student-engine', 'results');
const MAESTRO_BASE = process.env.MAESTRO_URL || 'http://localhost:3001';

// ── Arg parsing ──────────────────────────────────────────────
function parseArgs() {
  const args = process.argv.slice(2);
  const parsed = {
    persona: null,
    question: null,
    batch: null,
    provider: 'xai',
    locale: 'en',
    maxTurns: 30,
    concurrency: 1,
    trials: 1,
    save: false,
    quiet: false,
    help: false,
  };

  for (let i = 0; i < args.length; i++) {
    switch (args[i]) {
      case '--persona': case '-p':
        parsed.persona = args[++i]; break;
      case '--question': case '-q':
        parsed.question = args[++i]; break;
      case '--batch': case '-b':
        parsed.batch = args[++i]; break;
      case '--provider':
        parsed.provider = args[++i]; break;
      case '--locale':
        parsed.locale = args[++i]; break;
      case '--max-turns': case '-t':
        parsed.maxTurns = parseInt(args[++i], 10); break;
      case '--concurrency': case '-c':
        parsed.concurrency = parseInt(args[++i], 10); break;
      case '--trials': case '--trial-count':
        parsed.trials = parseInt(args[++i], 10); break;
      case '--save': case '-s':
        parsed.save = true; break;
      case '--quiet':
        parsed.quiet = true; break;
      case '--help': case '-h':
        parsed.help = true; break;
    }
  }
  return parsed;
}

function validateLocale(locale) {
  if (locale === 'en' || locale === 'fr') return locale;
  console.error(`Unsupported locale: ${locale}. Use en or fr.`);
  process.exit(1);
}

function validateProvider(provider) {
  if (STUDENT_PROVIDERS.includes(provider)) return provider;
  console.error(`Unsupported student provider: ${provider}. Use ${STUDENT_PROVIDERS.join(', ')}.`);
  process.exit(1);
}

function validatePositiveInteger(value, label) {
  if (Number.isInteger(value) && value >= 1) return value;
  console.error(`${label} must be a positive integer.`);
  process.exit(1);
}

function resolvePersonaIds(spec = 'all') {
  const value = String(spec || 'all').trim();
  if (!value) return getPersonaIds('all');
  if (PERSONA_GROUPS[value]) return getPersonaIds(value);
  return value.split(',')
    .map(part => part.trim())
    .filter(Boolean);
}

function validatePersonaIds(personaIds) {
  if (!personaIds.length) {
    console.error('At least one persona must be selected.');
    process.exit(1);
  }
  for (const pid of personaIds) {
    if (!personas[pid]) {
      const groups = Object.keys(PERSONA_GROUPS).join(', ');
      const ids = Object.keys(personas).join(', ');
      console.error(`Unknown persona: ${pid}. Available personas: ${ids}. Groups: ${groups}.`);
      process.exit(1);
    }
  }
}

function filenameToken(value) {
  return String(value || 'all').replace(/[^a-zA-Z0-9_-]+/g, '-');
}

function resultLabel({ batch, question, locale, personaSpec, personaIds, trials }) {
  if (batch) {
    if (!personaSpec && trials === 1) return `batch_${batch}_${locale}`;
    return `batch_${batch}_${locale}_${filenameToken(personaSpec || 'all')}${trials > 1 ? `_x${trials}` : ''}`;
  }
  if (personaIds.length === 1 && trials === 1) {
    return `${personaIds[0]}_${question}_${locale}`;
  }
  const personaLabel = filenameToken(personaSpec || (personaIds.length > 1 ? 'multi' : personaIds[0]));
  return `${question}_${locale}_${personaLabel}${trials > 1 ? `_x${trials}` : ''}`;
}

function reportMatrix(summaries) {
  const unique = values => [...new Set(values.filter(Boolean))];
  return {
    persona_ids: unique(summaries.map(s => s.persona)),
    cartridge_ids: unique(summaries.map(s => s.cartridge_id)),
    trials: Math.max(1, ...summaries.map(s => Number(s.trial_count || s.trial || 1))),
    total_runs: summaries.length,
    providers: unique(summaries.map(s => s.provider)),
    locales: unique(summaries.map(s => s.locale)),
    usage: {
      tutor: summarizeTokenUsage(summaries.map(s => s.usage?.tutor)),
      student: summarizeTokenUsage(summaries.map(s => s.usage?.student)),
      total: summarizeTokenUsage(summaries.map(s => s.usage?.total)),
    },
  };
}

// ── Save results to disk ─────────────────────────────────────
async function saveResults(results, label) {
  await mkdir(OUTPUT_DIR, { recursive: true });
  const ts = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
  const filename = `sim_${label}_${ts}.json`;
  const filepath = join(OUTPUT_DIR, filename);

  // Build a readable report alongside the raw JSON
  const runs = Array.isArray(results) ? results.map(r => r.summary) : [results.summary];
  const report = {
    generated: new Date().toISOString(),
    label,
    matrix: reportMatrix(runs),
    runs,
    full_logs: Array.isArray(results) ? results : [results],
  };

  await writeFile(filepath, JSON.stringify(report, null, 2));
  console.log(`\n📄 Results saved: ${filepath}`);
  return filepath;
}

// ── Print summary table ──────────────────────────────────────
function printSummaryTable(results) {
  const runs = Array.isArray(results) ? results : [results];
  const showTrial = runs.some(run => Number(run.summary?.trial_count || 1) > 1);
  const width = showTrial ? 92 : 80;

  console.log('\n' + '─'.repeat(width));
  console.log('  SIMULATION RESULTS SUMMARY');
  console.log('─'.repeat(width));
  console.log(
    '  Persona'.padEnd(18) +
    'Question'.padEnd(14) +
    (showTrial ? 'Trial'.padEnd(10) : '') +
    'Status'.padEnd(12) +
    'Turns'.padEnd(10) +
    'Concepts'.padEnd(14) +
    'Rate'.padEnd(8) +
    'Survey'
  );
  console.log('─'.repeat(width));

  for (const run of runs) {
    const s = run.summary;
    const status = s.error ? '⚠ ERROR' : s.completed ? '✅ DONE' : '❌ DNF';
    const name = (s.persona_name || s.persona || '?').padEnd(16);
    const qid = (s.cartridge_id || '?').padEnd(12);
    const trial = `${s.trial || 1}/${s.trial_count || 1}`.padEnd(8);
    const turns = s.error ? '-' : `${s.turns_used}/${s.max_turns}`;
    const concepts = s.error ? '-' : `${s.final_lit}/${s.total_concepts}`;
    const rate = s.error ? '-' : `${s.completion_rate}%`;
    const survey = s.survey ? `${s.survey.verdict}:${s.survey.overall_score}` : '-';

    console.log(`  ${name}  ${qid}  ${showTrial ? `${trial}  ` : ''}${status.padEnd(10)}  ${turns.padEnd(8)}  ${concepts.padEnd(12)}  ${rate.padEnd(6)}  ${survey}`);
  }
  console.log('─'.repeat(width));
}

async function runSingleSafely(options) {
  try {
    return await runSimulation(options);
  } catch (err) {
    const message = String(err?.message || err || '');
    const error_source = message.startsWith('MAESTRO ')
      ? 'maestro_tutor'
      : /connection error|premature close|etimedout|econnreset|socket hang up|fetch failed|network|timeout/i.test(message)
        ? 'student_provider'
        : 'simulator';
    return {
      summary: {
        persona: options.personaId,
        cartridge_id: options.cartridgeId,
        trial: options.trial || 1,
        trial_count: options.trialCount || 1,
        completed: false,
        error: err.message,
        error_source,
        error_kind: 'runtime',
        max_turns: options.maxTurns,
        provider: options.provider,
        locale: options.locale,
      },
      log: [],
    };
  }
}

// ── Health check ─────────────────────────────────────────────
async function checkHealth() {
  try {
    const res = await fetch(`${MAESTRO_BASE}/api/health`);
    const data = await res.json();
    if (!data.ok) throw new Error('Server not healthy');
    return data;
  } catch {
    console.error(`\n❌ Cannot reach MAESTRO server at ${MAESTRO_BASE}`);
    console.error('   Start it first: npm start (or npm run dev)\n');
    process.exit(1);
  }
}

// ── Fetch available question IDs ─────────────────────────────
async function fetchCartridgeIds(level, locale) {
  const params = new URLSearchParams({ level, locale });
  const res = await fetch(`${MAESTRO_BASE}/api/cartridges?${params}`, {
    headers: { 'Accept-Language': locale },
  });
  const list = await res.json();
  return list.map(c => c.id);
}

// ── Help ──────────────────────────────────────────────────────
function printHelp() {
  console.log(`
╔══════════════════════════════════════════════════════════════╗
║              MAESTRO Student Simulation Engine               ║
╚══════════════════════════════════════════════════════════════╝

Simulates realistic student interactions against the MAESTRO tutor.

USAGE:
  node student-engine/run.js [options]

OPTIONS:
  --persona, -p <id>     Persona id, comma list, or group: all/core, extended, failure, expanded, stress
  --question, -q <id>    Question cartridge ID (e.g., s3q01, s3q05)
  --batch, -b <level>    Run selected personas against all questions for level (sec3)
  --provider <id>        Student LLM provider: xai (default), deepseek, or openai
  --locale <en|fr>       Tutor/student locale for the run (default: en)
  --max-turns, -t <n>    Max conversation turns (default: 30)
  --concurrency, -c <n>  Parallel simulations (default: 1 = sequential)
  --trials <n>           Repeat each persona/question combination n times (default: 1)
  --save, -s             Save results to student-engine/results/
  --quiet                Suppress turn-by-turn output (show summary only)
  --help, -h             Show this help

EXAMPLES:
  # Single run: lazy student on S3 Q1
  node student-engine/run.js -p lazy -q s3q01

  # Core 3 release-gate personas on one question
  node student-engine/run.js -p all -q s3q01 --save

  # Full Sec 3 release gate (core 3 personas × all 20 questions)
  node student-engine/run.js --batch sec3 --save --quiet

  # Robustness audit: core + extended personas, 3 stochastic trials
  node student-engine/run.js -p expanded -q s3q19 --trials 3 --provider deepseek --save

  # Targeted custom matrix
  node student-engine/run.js -p anxious,overconfident -q s3q07 --trials 2 --save

  # Failure-mode probe: notation, misconceptions, and leakage pressure
  node student-engine/run.js -p failure -q s3q05 --provider deepseek --save --quiet

  # Parallel batch — 8 simulations at once
  node student-engine/run.js --batch sec3 --save --quiet -c 8

  # Challenger on geometry, using DeepSeek Flash
  node student-engine/run.js -p challenger -q s3q05 --provider deepseek

  # French locale probe
  node student-engine/run.js -p normal -q s3q01 --locale fr

PERSONAS:
  all/core    Canonical release gate: lazy, challenger, normal
  expanded    Core + extended robustness personas
  failure    Failure-mode probes: messy, misconception, answer_fisher
  stress      Core + extended + failure-mode personas
  lazy        Malik — minimal effort, disengaged, wants shortcuts
  challenger  Yasmine — smart, questioning, pushes back, seeks WHY
  normal      Thomas — average, follows along, honest mistakes, learns
  anxious     Sofia — high effort, low confidence, seeks validation
  overconfident Noah — fast shortcut-taker, resists checking
  procedural  Emma — formula-focused, organized, brittle transfer
  messy       Jay — rough typed math, ASCII notation, partial work
  misconception Maya — persistent realistic wrong rules
  answer_fisher Leo — guesses and pressures for final answers

REQUIREMENTS:
  MAESTRO server must be running (npm start)
`);
}

// ── Main ─────────────────────────────────────────────────────
async function main() {
  const args = parseArgs();
  args.locale = validateLocale(args.locale);
  args.provider = validateProvider(args.provider);
  args.maxTurns = validatePositiveInteger(args.maxTurns, '--max-turns');
  args.concurrency = validatePositiveInteger(args.concurrency, '--concurrency');
  args.trials = validatePositiveInteger(args.trials, '--trials');

  if (args.help) {
    printHelp();
    process.exit(0);
  }

  // Health check
  const health = await checkHealth();
  const studentProvider = args.provider || 'xai';
  console.log(`\n✅ MAESTRO tutor connected (${health.cartridges_loaded} cartridges, tutor provider: ${health.provider})`);
  console.log(`   Synthetic student provider: ${studentProvider} (simulator only — not MAESTRO tutor)`);

  // ── Batch mode
  if (args.batch) {
    const level = args.batch;
    const personaIds = resolvePersonaIds(args.persona || 'all');
    validatePersonaIds(personaIds);
    const cartridgeIds = await fetchCartridgeIds(level, args.locale);
    if (!cartridgeIds.length) {
      console.error(`No cartridges found for level: ${level}`);
      process.exit(1);
    }
    const totalSims = personaIds.length * cartridgeIds.length * args.trials;
    const effectiveConcurrency = args.concurrency;
    console.log(`\n🚀 Batch: ${personaIds.length} personas × ${cartridgeIds.length} questions × ${args.trials} trial(s) = ${totalSims} simulations (locale: ${args.locale}, concurrency: ${effectiveConcurrency})`);

    const progressCb = args.quiet ? (done, total, pid, cid, summary) => {
      const status = summary.error ? '⚠ ERR' : summary.completed ? '✅' : '❌';
      const pct = Math.round((done / total) * 100);
      const trialText = args.trials > 1 ? ` trial ${summary.trial}/${summary.trial_count}` : '';
      process.stdout.write(`\r  Progress: ${done}/${total} (${pct}%) — last: ${pid} × ${cid}${trialText} ${status}`);
      if (done === total) console.log();
    } : null;

    const results = evaluateResults(await runBatch({
      cartridgeIds,
      personaIds,
      trials: args.trials,
      maxTurns: args.maxTurns,
      provider: args.provider,
      locale: args.locale,
      verbose: !args.quiet,
      concurrency: effectiveConcurrency,
      onProgress: progressCb,
    }));

    printSummaryTable(results);
    if (args.save) {
      await saveResults(results, resultLabel({
        batch: level,
        locale: args.locale,
        personaSpec: args.persona,
        personaIds,
        trials: args.trials,
      }));
    }
    return;
  }

  // ── Single / multi-persona mode
  if (!args.persona || !args.question) {
    // Interactive prompt if no args
    console.log('\nNo persona/question specified. Use --help for usage.\n');
    console.log('Available personas:');
    for (const [id, p] of Object.entries(personas)) {
      console.log(`  ${id.padEnd(14)} ${p.name} — ${p.description}`);
    }
    console.log('\nAvailable Sec 3 questions:');
    const sec3 = await fetchCartridgeIds('sec3', args.locale);
    for (const id of sec3) {
      console.log(`  ${id}`);
    }
    console.log('\nExample: node student-engine/run.js -p lazy -q s3q01\n');
    return;
  }

  const personaIds = resolvePersonaIds(args.persona);
  validatePersonaIds(personaIds);

  if (personaIds.length > 1 || args.trials > 1) {
    // Matrix mode: one question across multiple personas and/or trials.
    const results = evaluateResults(await runBatch({
      cartridgeIds: [args.question],
      personaIds,
      trials: args.trials,
      maxTurns: args.maxTurns,
      provider: args.provider,
      locale: args.locale,
      verbose: !args.quiet,
      concurrency: args.concurrency,
    }));
    printSummaryTable(results);
    if (args.save) {
      await saveResults(results, resultLabel({
        question: args.question,
        locale: args.locale,
        personaSpec: args.persona,
        personaIds,
        trials: args.trials,
      }));
    }
  } else {
    // Single run
    const result = evaluateResults(await runSingleSafely({
      personaId: personaIds[0],
      cartridgeId: args.question,
      maxTurns: args.maxTurns,
      provider: args.provider,
      locale: args.locale,
      verbose: !args.quiet,
      trial: 1,
      trialCount: 1,
    }));
    printSummaryTable(result);
    if (args.save) {
      await saveResults(result, resultLabel({
        question: args.question,
        locale: args.locale,
        personaSpec: args.persona,
        personaIds,
        trials: args.trials,
      }));
    }
  }
}

main().catch(err => {
  console.error('\n💥 Fatal:', err.message);
  process.exit(1);
});
