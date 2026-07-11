#!/usr/bin/env node

import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import fs from 'node:fs';

import { compileCartridgeBank } from '../lib/cartridge-compiler.js';

const CAPABILITY_MATRIX = 'docs/generated/capability-coverage.json';
const L1_CERTIFICATION = 'docs/generated/l1-certification.json';
const L2_REPLAYS = 'docs/generated/l2-replays.json';
const SOURCE_CERTIFICATION = 'data/certification/source-certification.json';
const OUTPUT_JSON = 'docs/generated/cartridge-certification.json';
const OUTPUT_MARKDOWN = 'docs/generated/cartridge-certification.md';
const SEC3_BOOKLET = 'Documentation/Secondary3/Sec 3 Math Booklet.pdf';
const SEC3_SOLUTIONS = 'Documentation/Secondary3/Sec 3 Math Solutions.docx';
const SEC4_SOURCE_DIR = 'Documentation/Secondary4';

function productionEntries() {
  return ['sec3', 'sec4'].flatMap((level) => fs.readdirSync(`data/cartridges/${level}`)
    .filter(name => name.endsWith('.json'))
    .sort()
    .map((name) => {
      const source = `data/cartridges/${level}/${name}`;
      return {
        cartridge: JSON.parse(fs.readFileSync(source, 'utf8')),
        source,
        level,
      };
    }));
}

function sourceInventory() {
  const sec4Files = fs.readdirSync(SEC4_SOURCE_DIR);
  const sec4Booklets = sec4Files.filter(name => (
    /\.(pdf|docx)$/i.test(name) && !/solution/i.test(name)
  ));
  const sec4Solutions = sec4Files.filter(name => /solution/i.test(name));
  return {
    sec3: {
      booklet_files: fs.existsSync(SEC3_BOOKLET) ? [SEC3_BOOKLET] : [],
      solution_files: fs.existsSync(SEC3_SOLUTIONS) ? [SEC3_SOLUTIONS] : [],
    },
    sec4: {
      booklet_files: sec4Booklets.map(name => `${SEC4_SOURCE_DIR}/${name}`),
      solution_files: sec4Solutions.map(name => `${SEC4_SOURCE_DIR}/${name}`),
    },
  };
}

function capabilityByCartridge() {
  assert.ok(fs.existsSync(CAPABILITY_MATRIX), `${CAPABILITY_MATRIX} is missing`);
  const matrix = JSON.parse(fs.readFileSync(CAPABILITY_MATRIX, 'utf8'));
  const grouped = new Map();
  for (const concept of matrix.concepts || []) {
    if (!grouped.has(concept.cartridge)) grouped.set(concept.cartridge, []);
    grouped.get(concept.cartridge).push(concept);
  }
  return { matrix, grouped };
}

function l1ByCartridge(entries) {
  assert.ok(fs.existsSync(L1_CERTIFICATION), `${L1_CERTIFICATION} is missing`);
  const report = JSON.parse(fs.readFileSync(L1_CERTIFICATION, 'utf8'));
  const cartridgeIds = new Set(entries.map(entry => entry.cartridge.question_id));
  const grouped = new Map();
  for (const row of report.cartridges || []) {
    assert.ok(cartridgeIds.has(row.cartridge_id), `L1 certification references unknown cartridge: ${row.cartridge_id}`);
    assert.ok(!grouped.has(row.cartridge_id), `L1 certification duplicates cartridge: ${row.cartridge_id}`);
    grouped.set(row.cartridge_id, row);
  }
  assert.equal(grouped.size, entries.length, 'L1 certification must cover every cartridge');
  assert.equal(report.summary?.passed, entries.length, 'L1 certification must pass every cartridge');
  return grouped;
}

function l2ByCartridge(entries) {
  assert.ok(fs.existsSync(L2_REPLAYS), `${L2_REPLAYS} is missing`);
  const report = JSON.parse(fs.readFileSync(L2_REPLAYS, 'utf8'));
  const entriesById = new Map(entries.map(entry => [entry.cartridge.question_id, entry]));
  const grouped = new Map();
  for (const row of report.cartridges || []) {
    const entry = entriesById.get(row.cartridge_id);
    assert.ok(entry, `L2 replay references unknown cartridge: ${row.cartridge_id}`);
    assert.ok(!grouped.has(row.cartridge_id), `L2 replay duplicates cartridge: ${row.cartridge_id}`);
    assert.equal(row.status, 'PASS', `${row.cartridge_id} L2 replay must pass`);
    assert.equal(
      row.concept_count,
      entry.cartridge.concept_order.length,
      `${row.cartridge_id} L2 concept count is stale`,
    );
    assert.deepEqual(
      row.replays?.map(replay => replay.locale).sort(),
      ['en', 'fr'],
      `${row.cartridge_id} L2 replay must cover English and French exactly once`,
    );
    for (const replay of row.replays) {
      assert.equal(replay.total_concepts, row.concept_count, `${row.cartridge_id}:${replay.locale} L2 total is stale`);
      assert.equal(replay.final_lit, row.concept_count, `${row.cartridge_id}:${replay.locale} L2 graph is incomplete`);
      assert.equal(replay.turns, replay.transcript?.length, `${row.cartridge_id}:${replay.locale} L2 transcript is incomplete`);
    }
    grouped.set(row.cartridge_id, row);
  }
  assert.equal(grouped.size, entries.length, 'L2 replays must cover every cartridge');
  assert.equal(report.summary?.cartridges, entries.length, 'L2 replay cartridge summary is stale');
  assert.equal(report.summary?.passed, entries.length, 'L2 replays must pass every cartridge');
  assert.equal(report.summary?.locales, 2, 'L2 replays must declare two locales');
  assert.equal(report.summary?.replay_runs, entries.length * 4, 'L2 replays must execute each locale twice');
  return grouped;
}

function loadSourceCertification(entries) {
  assert.ok(fs.existsSync(SOURCE_CERTIFICATION), `${SOURCE_CERTIFICATION} is missing`);
  const manifest = JSON.parse(fs.readFileSync(SOURCE_CERTIFICATION, 'utf8'));
  const cartridgeIds = new Set(entries.map(entry => entry.cartridge.question_id));
  for (const [path, expectedHash] of Object.entries(manifest.source_hashes || {})) {
    assert.ok(fs.existsSync(path), `certification source is missing: ${path}`);
    const actualHash = createHash('sha256').update(fs.readFileSync(path)).digest('hex');
    assert.equal(actualHash, expectedHash, `certification source hash changed: ${path}`);
  }
  for (const cartridgeId of Object.keys(manifest.cartridges || {})) {
    assert.ok(cartridgeIds.has(cartridgeId), `source certification references unknown cartridge: ${cartridgeId}`);
    const record = manifest.cartridges[cartridgeId];
    if (record.adjudication) {
      assert.equal(record.adjudication.status, 'APPROVED', `${cartridgeId} adjudication must be APPROVED`);
      assert.equal(record.prompt_options_diagram?.status, 'PASS', `${cartridgeId} adjudication requires a passing prompt comparison`);
      assert.equal(record.solution_math?.status, 'FAIL', `${cartridgeId} adjudication requires an explicit solution failure`);
      assert.ok(record.adjudication.rationale, `${cartridgeId} adjudication requires a rationale`);
      assert.ok(fs.existsSync(record.adjudication.decision_record), `${cartridgeId} adjudication decision record is missing`);
      assert.ok(
        Array.isArray(record.adjudication.evidence_artifacts)
          && record.adjudication.evidence_artifacts.length > 0,
        `${cartridgeId} adjudication requires evidence artifacts`,
      );
      for (const artifact of record.adjudication.evidence_artifacts) {
        assert.ok(fs.existsSync(artifact), `${cartridgeId} adjudication artifact is missing: ${artifact}`);
      }
    }
  }
  return manifest;
}

function certificationRecord(entry, capabilities, l1Certification, l2Replays, inventory, sourceCertification) {
  const { cartridge, level } = entry;
  const source = inventory[level];
  const sourceRecord = sourceCertification.cartridges?.[cartridge.question_id] || null;
  const promptVerified = sourceRecord?.prompt_options_diagram?.status === 'PASS';
  const promptFailed = sourceRecord?.prompt_options_diagram?.status === 'FAIL';
  const solutionVerified = sourceRecord?.solution_math?.status === 'PASS';
  const solutionFailed = sourceRecord?.solution_math?.status === 'FAIL';
  const sourceDefectAdjudicated = sourceRecord?.adjudication?.status === 'APPROVED';
  const hasBooklet = source.booklet_files.length > 0;
  const hasSolutions = source.solution_files.length > 0;
  const conceptRows = capabilities.get(cartridge.question_id) || [];
  const l1Record = l1Certification.get(cartridge.question_id) || null;
  const l2Record = l2Replays.get(cartridge.question_id) || null;
  const conceptIds = new Set(conceptRows.map(row => row.concept_id));
  const deterministicConcepts = conceptRows.filter(row => row.deterministic_coverage === 'covered').length;
  const missingConcepts = cartridge.concept_order.filter(id => !conceptIds.has(id));
  const staticPass = missingConcepts.length === 0 && deterministicConcepts === cartridge.concept_order.length;
  const sourceStatus = promptVerified
    ? 'PASS_VERIFIED'
    : (promptFailed
      ? 'FAIL_VERIFIED'
    : (hasBooklet
      ? 'AVAILABLE_UNVERIFIED'
      : (level === 'sec4' ? 'BLOCKED_MISSING_BOOKLET' : 'MISSING_BOOKLET')));
  const solutionStatus = solutionVerified
    ? 'PASS_VERIFIED'
    : (solutionFailed
      ? 'FAIL_VERIFIED'
      : (hasSolutions ? 'AVAILABLE_UNVERIFIED' : 'MISSING'));
  const l0Status = staticPass && promptVerified && solutionVerified
    ? 'PASS'
    : (staticPass && promptVerified && solutionFailed && sourceDefectAdjudicated
      ? 'PASS_ADJUDICATED_SOURCE_DEFECT'
    : (promptFailed || solutionFailed
      ? 'FAIL_SOURCE_COMPARISON'
    : (staticPass && hasBooklet && hasSolutions
      ? 'PENDING_SOURCE_COMPARISON'
      : (sourceStatus.startsWith('BLOCKED') ? sourceStatus : 'INCOMPLETE'))));
  const l1EvidenceStatus = staticPass ? 'PASS_POSITIVE_NEGATIVE' : 'INCOMPLETE';
  const l1Pass = l1Record?.status === 'PASS'
    && l1Record.concept_count === cartridge.concept_order.length;
  const l2Pass = l2Record?.status === 'PASS'
    && l2Record.concept_count === cartridge.concept_order.length;
  const overallStatus = sourceStatus.startsWith('BLOCKED') ? 'BLOCKED' : 'PENDING';

  return {
    cartridge_id: cartridge.question_id,
    level,
    concept_count: cartridge.concept_order.length,
    l0: {
      status: l0Status,
      schema_graph: 'PASS',
      language_static: staticPass ? 'PASS' : 'FAIL',
      source_prompt_options_diagram: sourceStatus,
      source_solution: solutionStatus,
      adjudication: sourceRecord?.adjudication || null,
      source_evidence: sourceRecord,
      missing_capability_concepts: missingConcepts,
    },
    l1: {
      status: staticPass && l1Pass ? 'PASS' : 'INCOMPLETE',
      positive_negative: l1EvidenceStatus,
      deterministic_concepts: `${deterministicConcepts}/${cartridge.concept_order.length}`,
      boundary_equivalent_contradiction: l1Pass ? 'PASS_EXECUTABLE' : 'INCOMPLETE',
      evidence: l1Record,
    },
    l2: {
      status: l2Pass ? 'PASS' : 'INCOMPLETE',
      artifact: l2Record ? {
        path: L2_REPLAYS,
        locales: l2Record.replays.map(replay => ({
          locale: replay.locale,
          turns: replay.turns,
          final_lit: replay.final_lit,
        })),
        deterministic_executions: l2Record.replays.length * 2,
      } : null,
    },
    l3: {
      status: 'PENDING_TARGETED_FAILING_PERSONA',
      artifact: null,
    },
    l4: {
      status: 'PENDING_LAZY_NORMAL_CHALLENGER',
      artifact: null,
    },
    overall_status: overallStatus,
  };
}

function buildReport(entries) {
  const inventory = sourceInventory();
  const { matrix, grouped } = capabilityByCartridge();
  const l1Certification = l1ByCartridge(entries);
  const l2Replays = l2ByCartridge(entries);
  const sourceCertification = loadSourceCertification(entries);
  const expectedConcepts = entries.reduce(
    (total, entry) => total + entry.cartridge.concept_order.length,
    0,
  );
  assert.equal(matrix.summary?.concepts, expectedConcepts, 'capability matrix must cover every compiled concept');
  assert.equal(matrix.summary?.unsupported, 0, 'capability matrix must have zero unsupported concepts');
  const cartridges = entries.map(entry => certificationRecord(
    entry,
    grouped,
    l1Certification,
    l2Replays,
    inventory,
    sourceCertification,
  ));
  const certified = cartridges.filter(row => row.overall_status === 'CERTIFIED').length;
  const blocked = cartridges.filter(row => row.overall_status === 'BLOCKED').length;
  const pending = cartridges.length - certified - blocked;
  return {
    summary: {
      cartridges: cartridges.length,
      certified,
      pending,
      blocked,
      l0_source_verified: cartridges.filter(row => row.l0.status === 'PASS').length,
      l0_source_adjudicated: cartridges.filter(
        row => row.l0.status === 'PASS_ADJUDICATED_SOURCE_DEFECT',
      ).length,
      l0_cleared: cartridges.filter(row => row.l0.status.startsWith('PASS')).length,
      l1_verified: cartridges.filter(row => row.l1.status === 'PASS').length,
      l2_verified: cartridges.filter(row => row.l2.status === 'PASS').length,
      sec3_booklet: inventory.sec3.booklet_files.length > 0 ? 'available_unverified' : 'missing',
      sec3_solutions: inventory.sec3.solution_files.length > 0 ? 'available_unverified' : 'missing',
      sec4_booklet: inventory.sec4.booklet_files.length > 0 ? 'available_unverified' : 'missing',
      sec4_solutions: inventory.sec4.solution_files.length > 0 ? 'available_unverified' : 'missing',
    },
    source_inventory: inventory,
    cartridges,
  };
}

function markdownCell(value) {
  return String(value ?? '').replace(/\|/g, '\\|').replace(/\s+/g, ' ').trim();
}

function renderMarkdown(report) {
  const { summary } = report;
  const lines = [
    '# Cartridge Certification Registry',
    '',
    '> Generated by `npm run write:certifications`; do not edit manually.',
    `> Registry currency is not release clearance. \`npm run gate:certifications\` fails until all ${summary.cartridges} cartridges are certified.`,
    '',
    `- Certified: ${summary.certified}/${summary.cartridges}`,
    `- Pending: ${summary.pending}/${summary.cartridges}`,
    `- Blocked: ${summary.blocked}/${summary.cartridges}`,
    `- L0 exact source match: ${summary.l0_source_verified}/${summary.cartridges}`,
    `- L0 adjudicated source defects: ${summary.l0_source_adjudicated}/${summary.cartridges}`,
    `- L0 cleared: ${summary.l0_cleared}/${summary.cartridges}`,
    `- L1 executable: ${summary.l1_verified}/${summary.cartridges}`,
    `- L2 deterministic replay: ${summary.l2_verified}/${summary.cartridges}`,
    `- Sec 3 booklet: ${summary.sec3_booklet}`,
    `- Sec 3 solutions: ${summary.sec3_solutions}`,
    `- Sec 4 booklet: ${summary.sec4_booklet}`,
    `- Sec 4 solutions: ${summary.sec4_solutions}`,
    '',
    '| Cartridge | L0 decision | L0 prompt / solution | L0 static | L1 evidence | L1 remaining | L2 | L3 | L4 | Overall |',
    '|---|---|---|---|---|---|---|---|---|---|',
  ];
  for (const row of report.cartridges) {
    lines.push(`| ${[
      row.cartridge_id,
      row.l0.status,
      `${row.l0.source_prompt_options_diagram} / ${row.l0.source_solution}`,
      `${row.l0.schema_graph}+${row.l0.language_static}`,
      `${row.l1.positive_negative} (${row.l1.deterministic_concepts})`,
      row.l1.boundary_equivalent_contradiction,
      row.l2.status,
      row.l3.status,
      row.l4.status,
      row.overall_status,
    ].map(markdownCell).join(' | ')} |`);
  }
  lines.push('');
  return lines.join('\n');
}

function verifyGenerated(path, expected) {
  assert.ok(fs.existsSync(path), `${path} is missing; run npm run write:certifications`);
  assert.equal(fs.readFileSync(path, 'utf8'), expected, `${path} is stale; run npm run write:certifications`);
}

const entries = productionEntries();
compileCartridgeBank(entries);
const report = buildReport(entries);
assert.ok(report.summary.cartridges > 0, 'certification registry must not be empty');
assert.equal(
  report.summary.certified + report.summary.pending + report.summary.blocked,
  report.summary.cartridges,
  'every cartridge must have one overall certification status',
);

const json = `${JSON.stringify(report, null, 2)}\n`;
const markdown = renderMarkdown(report);
if (process.argv.includes('--write')) {
  fs.mkdirSync('docs/generated', { recursive: true });
  fs.writeFileSync(OUTPUT_JSON, json);
  fs.writeFileSync(OUTPUT_MARKDOWN, markdown);
} else {
  verifyGenerated(OUTPUT_JSON, json);
  verifyGenerated(OUTPUT_MARKDOWN, markdown);
}

if (process.argv.includes('--require-green')) {
  assert.equal(
    report.summary.certified,
    report.summary.cartridges,
    `release blocked: ${report.summary.certified}/${report.summary.cartridges} certified`,
  );
}

console.log(
  `CERTIFICATION REGISTRY: CURRENT (${report.summary.certified}/${report.summary.cartridges} certified; `
  + `${report.summary.pending} pending; ${report.summary.blocked} blocked)`,
);