#!/usr/bin/env node
/**
 * Universal bank hygiene: strip answer-leaking evidence_keywords from opening concepts.
 *
 * Targets the first concept in concept_order (understands_goal, understands_strategy, …).
 * Removes keywords that are:
 *   - bare MC option letters (A/B/C/D)
 *   - full MC answer polynomials (x² + …x + …)
 *   - identical to final_answer or solution_path fragments
 *
 * Usage:
 *   node scripts/sanitize_opening_evidence.js --dry-run
 *   node scripts/sanitize_opening_evidence.js --write
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { sanitizeOpeningEvidence, openingConceptId } from '../lib/evidence-hygiene.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const CARTRIDGE_ROOT = path.join(ROOT, 'data', 'cartridges');
const SECTIONS = ['sec3', 'sec4'];

const args = new Set(process.argv.slice(2));
const write = args.has('--write');
const dryRun = args.has('--dry-run') || !write;

if (!dryRun && !write) {
  console.error('Specify --dry-run or --write');
  process.exit(1);
}

function listCartridges(section) {
  const dir = path.join(CARTRIDGE_ROOT, section);
  return fs.readdirSync(dir)
    .filter((name) => name.endsWith('.json'))
    .sort()
    .map((name) => path.join(dir, name));
}

function loadCartridge(filePath) {
  return JSON.parse(fs.readFileSync(filePath, 'utf8'));
}

function writeCartridge(filePath, cartridge) {
  fs.writeFileSync(filePath, `${JSON.stringify(cartridge, null, 2)}\n`, 'utf8');
}

const sectionTotals = Object.fromEntries(SECTIONS.map((s) => [s, 0]));
const cartridgeResults = [];

for (const section of SECTIONS) {
  for (const filePath of listCartridges(section)) {
    const cartridge = loadCartridge(filePath);
    const before = JSON.stringify(cartridge.concepts?.[openingConceptId(cartridge)]?.evidence_keywords ?? {});
    const result = sanitizeOpeningEvidence(cartridge);
    const after = JSON.stringify(cartridge.concepts?.[result.conceptId]?.evidence_keywords ?? {});
    const changed = before !== after;
    const removedCount = result.removed.length;

    if (removedCount > 0) {
      sectionTotals[section] += removedCount;
      cartridgeResults.push({
        section,
        file: path.basename(filePath),
        questionId: cartridge.question_id,
        conceptId: result.conceptId,
        removedCount,
        removed: result.removed,
        keptCounts: result.keptCounts,
        changed,
        filePath,
        cartridge: changed ? cartridge : null,
      });
    }

    if (write && changed) {
      writeCartridge(filePath, cartridge);
    }
  }
}

cartridgeResults.sort((a, b) => b.removedCount - a.removedCount);

const totalRemoved = SECTIONS.reduce((sum, s) => sum + sectionTotals[s], 0);
const cartridgesTouched = cartridgeResults.filter((r) => r.changed).length;

console.log(`\n=== sanitize_opening_evidence ${dryRun ? '(DRY RUN)' : '(WRITE)'} ===\n`);
console.log(`Cartridges scanned: ${SECTIONS.reduce((n, s) => n + listCartridges(s).length, 0)}`);
console.log(`Cartridges with removals: ${cartridgeResults.length}`);
if (write) console.log(`Cartridges written: ${cartridgesTouched}`);
console.log(`\nKeywords removed by section:`);
for (const section of SECTIONS) {
  console.log(`  ${section}: ${sectionTotals[section]}`);
}
console.log(`  TOTAL: ${totalRemoved}`);

if (cartridgeResults.length > 0) {
  console.log('\nTop 5 worst cartridges (most keywords removed):');
  for (const row of cartridgeResults.slice(0, 5)) {
    console.log(`  ${row.questionId} (${row.file}) — ${row.removedCount} removed from ${row.conceptId}`);
    const byReason = {};
    for (const item of row.removed) {
      byReason[item.reason] = (byReason[item.reason] || 0) + 1;
    }
    console.log(`    reasons: ${Object.entries(byReason).map(([k, v]) => `${k}=${v}`).join(', ')}`);
    console.log(`    kept: en=${row.keptCounts.en ?? 0}, fr=${row.keptCounts.fr ?? 0}`);
    for (const item of row.removed.slice(0, 8)) {
      console.log(`    - [${item.locale}] (${item.reason}) ${JSON.stringify(item.keyword)}`);
    }
    if (row.removed.length > 8) {
      console.log(`    … and ${row.removed.length - 8} more`);
    }
  }
} else {
  console.log('\nNo opening evidence keywords matched removal rules.');
}

if (dryRun && cartridgesTouched > 0) {
  console.log(`\nRe-run with --write to apply ${totalRemoved} removal(s) across ${cartridgesTouched} cartridge(s).`);
}