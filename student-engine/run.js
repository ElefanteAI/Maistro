#!/usr/bin/env node
// ── Student Engine CLI ───────────────────────────────────────
// Usage:
//   node student-engine/run.js                           # Interactive menu
//   node student-engine/run.js --persona lazy --question s3q01
//   node student-engine/run.js --persona all --question s3q01
//   node student-engine/run.js --batch sec3              # All personas × all Sec 3 questions
//   node student-engine/run.js --persona challenger --question s3q05 --provider deepseek
//   node student-engine/run.js --persona lazy --question s3q01 --save
//   node student-engine/run.js --persona lazy --question s3q01 --max-turns 15
//   node student-engine/run.js --persona normal --question s3q01 --locale fr

import { STUDENT_PROVIDERS, runSimulation, runBatch } from './simulator.js';
import { evaluateResults } from './evaluator.js';
import { personas, getPersonaIds } from './personas.js';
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

// ── Save results to disk ─────────────────────────────────────
async function saveResults(results, label) {
  await mkdir(OUTPUT_DIR, { recursive: true });
  const ts = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
  const filename = `sim_${label}_${ts}.json`;
  const filepath = join(OUTPUT_DIR, filename);

  // Build a readable report alongside the raw JSON
  const report = {
    generated: new Date().toISOString(),
    label,
    runs: Array.isArray(results) ? results.map(r => r.summary) : [results.summary],
    full_logs: Array.isArray(results) ? results : [results],
  };

  await writeFile(filepath, JSON.stringify(report, null, 2));
  console.log(`\n📄 Results saved: ${filepath}`);
  return filepath;
}

// ── Print summary table ──────────────────────────────────────
function printSummaryTable(results) {
  const runs = Array.isArray(results) ? results : [results];

  console.log('\n' + '─'.repeat(80));
  console.log('  SIMULATION RESULTS SUMMARY');
  console.log('─'.repeat(80));
  console.log(
    '  Persona'.padEnd(18) +
    'Question'.padEnd(14) +
    'Status'.padEnd(12) +
    'Turns'.padEnd(10) +
    'Concepts'.padEnd(14) +
    'Rate'.padEnd(8) +
    'Survey'
  );
  console.log('─'.repeat(80));

  for (const run of runs) {
    const s = run.summary;
    const status = s.error ? '⚠ ERROR' : s.completed ? '✅ DONE' : '❌ DNF';
    const name = (s.persona_name || s.persona || '?').padEnd(16);
    const qid = (s.cartridge_id || '?').padEnd(12);
    const turns = s.error ? '-' : `${s.turns_used}/${s.max_turns}`;
    const concepts = s.error ? '-' : `${s.final_lit}/${s.total_concepts}`;
    const rate = s.error ? '-' : `${s.completion_rate}%`;
    const survey = s.survey ? `${s.survey.verdict}:${s.survey.overall_score}` : '-';

    console.log(`  ${name}  ${qid}  ${status.padEnd(10)}  ${turns.padEnd(8)}  ${concepts.padEnd(12)}  ${rate.padEnd(6)}  ${survey}`);
  }
  console.log('─'.repeat(80));
}

async function runSingleSafely(options) {
  try {
    return await runSimulation(options);
  } catch (err) {
    return {
      summary: {
        persona: options.personaId,
        cartridge_id: options.cartridgeId,
        completed: false,
        error: err.message,
        max_turns: options.maxTurns,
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
  --persona, -p <id>     Persona: lazy, challenger, normal, or "all"
  --question, -q <id>    Question cartridge ID (e.g., s3q01, s3q05)
  --batch, -b <level>    Run all personas against all questions for level (sec3)
  --provider <id>        Student LLM provider: xai (default), deepseek, or ollama
  --locale <en|fr>       Tutor/student locale for the run (default: en)
  --max-turns, -t <n>    Max conversation turns (default: 30)
  --concurrency, -c <n>  Parallel simulations (default: 1 = sequential)
  --save, -s             Save results to student-engine/results/
  --quiet                Suppress turn-by-turn output (show summary only)
  --help, -h             Show this help

EXAMPLES:
  # Single run: lazy student on S3 Q1
  node student-engine/run.js -p lazy -q s3q01

  # All 3 personas on one question
  node student-engine/run.js -p all -q s3q01 --save

  # Full Sec 3 batch (all personas × all 20 questions)
  node student-engine/run.js --batch sec3 --save --quiet

  # Parallel batch — 8 simulations at once
  node student-engine/run.js --batch sec3 --save --quiet -c 8

  # Challenger on geometry, using DeepSeek Flash
  node student-engine/run.js -p challenger -q s3q05 --provider deepseek

  # French locale probe
  node student-engine/run.js -p normal -q s3q01 --locale fr

PERSONAS:
  lazy        Malik — minimal effort, disengaged, wants shortcuts
  challenger  Yasmine — smart, questioning, pushes back, seeks WHY
  normal      Thomas — average, follows along, honest mistakes, learns

REQUIREMENTS:
  MAESTRO server must be running (npm start)
`);
}

// ── Main ─────────────────────────────────────────────────────
async function main() {
  const args = parseArgs();
  args.locale = validateLocale(args.locale);
  args.provider = validateProvider(args.provider);

  if (args.help) {
    printHelp();
    process.exit(0);
  }

  // Health check
  const health = await checkHealth();
  console.log(`\n✅ MAESTRO server connected (${health.cartridges_loaded} cartridges, provider: ${health.provider})`);

  // ── Batch mode
  if (args.batch) {
    const level = args.batch;
    const cartridgeIds = await fetchCartridgeIds(level, args.locale);
    if (!cartridgeIds.length) {
      console.error(`No cartridges found for level: ${level}`);
      process.exit(1);
    }
    const totalSims = getPersonaIds().length * cartridgeIds.length;
    const effectiveConcurrency = args.concurrency;
    console.log(`\n🚀 Batch: ${getPersonaIds().length} personas × ${cartridgeIds.length} questions = ${totalSims} simulations (locale: ${args.locale}, concurrency: ${effectiveConcurrency})`);

    const progressCb = args.quiet ? (done, total, pid, cid, summary) => {
      const status = summary.error ? '⚠ ERR' : summary.completed ? '✅' : '❌';
      const pct = Math.round((done / total) * 100);
      process.stdout.write(`\r  Progress: ${done}/${total} (${pct}%) — last: ${pid} × ${cid} ${status}`);
      if (done === total) console.log();
    } : null;

    const results = evaluateResults(await runBatch({
      cartridgeIds,
      personaIds: getPersonaIds(),
      maxTurns: args.maxTurns,
      provider: args.provider,
      locale: args.locale,
      verbose: !args.quiet,
      concurrency: effectiveConcurrency,
      onProgress: progressCb,
    }));

    printSummaryTable(results);
    if (args.save) await saveResults(results, `batch_${level}_${args.locale}`);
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

  const personaIds = args.persona === 'all' ? getPersonaIds() : [args.persona];

  // Validate persona
  for (const pid of personaIds) {
    if (!personas[pid]) {
      console.error(`Unknown persona: ${pid}. Available: ${getPersonaIds().join(', ')}`);
      process.exit(1);
    }
  }

  if (personaIds.length > 1) {
    // Multi-persona on one question
    const results = evaluateResults(await runBatch({
      cartridgeIds: [args.question],
      personaIds,
      maxTurns: args.maxTurns,
      provider: args.provider,
      locale: args.locale,
      verbose: !args.quiet,
    }));
    printSummaryTable(results);
    if (args.save) await saveResults(results, `${args.question}_${args.locale}_all`);
  } else {
    // Single run
    const result = evaluateResults(await runSingleSafely({
      personaId: personaIds[0],
      cartridgeId: args.question,
      maxTurns: args.maxTurns,
      provider: args.provider,
      locale: args.locale,
      verbose: !args.quiet,
    }));
    printSummaryTable(result);
    if (args.save) await saveResults(result, `${personaIds[0]}_${args.question}_${args.locale}`);
  }
}

main().catch(err => {
  console.error('\n💥 Fatal:', err.message);
  process.exit(1);
});
