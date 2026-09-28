#!/usr/bin/env node

import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import fs from 'node:fs';

import { compileCartridgeBank } from '../lib/cartridge-compiler.js';
import { discoverCartridgeEntries } from '../lib/cartridge-discovery.js';
import { runtimeContractSha256 } from '../lib/runtime-contract-hash.js';
import { behavioralCartridgeSha256 } from '../lib/behavioral-cartridge-hash.js';

const CAPABILITY_MATRIX = 'docs/generated/capability-coverage.json';
const L1_CERTIFICATION = 'docs/generated/l1-certification.json';
const L2_REPLAYS = 'docs/generated/l2-replays.json';
const L3_CERTIFICATION = 'data/certification/l3-certification.json';
const L4_CERTIFICATION = 'data/certification/l4-certification.json';
const SOURCE_CERTIFICATION = 'data/certification/source-certification.json';
const OUTPUT_JSON = 'docs/generated/cartridge-certification.json';
const OUTPUT_MARKDOWN = 'docs/generated/cartridge-certification.md';
const SEC3_BOOKLET = 'Documentation/Secondary3/Sec 3 Math Booklet.pdf';
const SEC3_SOLUTIONS = 'Documentation/Secondary3/Sec 3 Math Solutions.docx';
const SEC4_SOURCE_DIR = 'Documentation/Secondary4';

function productionEntries() {
  return discoverCartridgeEntries();
}

function sourceInventory(sourceCertification) {
  const certifiedPaths = Object.keys(sourceCertification.source_hashes || {});
  const sec4Files = certifiedPaths.filter(path => path.startsWith(`${SEC4_SOURCE_DIR}/`));
  const sec4Booklets = sec4Files.filter(path => (
    /\.(pdf|docx)$/i.test(path) && !/solution/i.test(path)
  ));
  const sec4Solutions = sec4Files.filter(path => /solution/i.test(path));
  return {
    sec3: {
      booklet_files: certifiedPaths.includes(SEC3_BOOKLET) ? [SEC3_BOOKLET] : [],
      solution_files: certifiedPaths.includes(SEC3_SOLUTIONS) ? [SEC3_SOLUTIONS] : [],
    },
    sec4: {
      booklet_files: sec4Booklets,
      solution_files: sec4Solutions,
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
      assert.equal(replay.progression_quality?.stale_turns, 0, `${row.cartridge_id}:${replay.locale} L2 contains stale turns`);
      assert.equal(
        replay.progression_quality?.active_evidence_mismatches,
        0,
        `${row.cartridge_id}:${replay.locale} L2 contains active/evidence mismatches`,
      );
      assert.ok(
        replay.progression_quality?.concepts_per_turn >= 1,
        `${row.cartridge_id}:${replay.locale} L2 progression is below one concept per turn`,
      );
    }
    grouped.set(row.cartridge_id, row);
  }
  assert.equal(grouped.size, entries.length, 'L2 replays must cover every cartridge');
  assert.equal(report.summary?.cartridges, entries.length, 'L2 replay cartridge summary is stale');
  assert.equal(report.summary?.passed, entries.length, 'L2 replays must pass every cartridge');
  assert.equal(report.summary?.locales, 2, 'L2 replays must declare two locales');
  assert.equal(report.summary?.replay_runs, entries.length * 4, 'L2 replays must execute each locale twice');
  assert.equal(report.summary?.progression_quality?.stale_turns, 0, 'L2 summary contains stale turns');
  assert.equal(
    report.summary?.progression_quality?.active_evidence_mismatches,
    0,
    'L2 summary contains active/evidence mismatches',
  );
  assert.ok(report.summary?.progression_quality?.minimum_concepts_per_turn >= 1, 'L2 summary progression is inefficient');
  assert.ok(report.summary?.progression_quality?.blocked_misconception_probes > 0, 'L2 misconception probes are missing');
  assert.ok(
    report.summary?.progression_quality?.accepted_correction_evidence_probes > 0,
    'L2 corrective-evidence routing probes are missing',
  );
  return grouped;
}

function verifyHashManifest(hashes, label) {
  for (const [path, expectedHash] of Object.entries(hashes || {})) {
    assert.match(expectedHash, /^[a-f0-9]{64}$/, `${label} hash is invalid: ${path}`);
    if (fs.existsSync(path)) {
      const actualHash = createHash('sha256').update(fs.readFileSync(path)).digest('hex');
      assert.equal(actualHash, expectedHash, `${label} hash changed: ${path}`);
    }
  }
}

function loadSourceCertification(entries) {
  assert.ok(fs.existsSync(SOURCE_CERTIFICATION), `${SOURCE_CERTIFICATION} is missing`);
  const manifest = JSON.parse(fs.readFileSync(SOURCE_CERTIFICATION, 'utf8'));
  const cartridgeIds = new Set(entries.map(entry => entry.cartridge.question_id));
  verifyHashManifest(manifest.source_hashes, 'certification source');
  verifyHashManifest(manifest.evidence_hashes, 'certification evidence');
  for (const cartridgeId of Object.keys(manifest.cartridges || {})) {
    assert.ok(cartridgeIds.has(cartridgeId), `source certification references unknown cartridge: ${cartridgeId}`);
    const record = manifest.cartridges[cartridgeId];
    for (const comparison of [record.prompt_options_diagram, record.solution_math]) {
      assert.ok(comparison?.source, `${cartridgeId} source comparison requires a source path`);
      assert.ok(
        manifest.source_hashes?.[comparison.source],
        `${cartridgeId} source comparison is not bound to a certified source hash: ${comparison.source}`,
      );
    }
    if (record.adjudication) {
      assert.ok(
        ['APPROVED', 'INVALIDATED'].includes(record.adjudication.status),
        `${cartridgeId} adjudication must be APPROVED or INVALIDATED`,
      );
      if (record.adjudication.status === 'INVALIDATED') {
        assert.ok(record.adjudication.invalidated_on, `${cartridgeId} invalidated adjudication requires a date`);
        assert.ok(record.adjudication.invalidation_reason, `${cartridgeId} invalidated adjudication requires a reason`);
      }
      const comparisonStatuses = [
        record.prompt_options_diagram?.status,
        record.solution_math?.status,
      ];
      assert.ok(
        comparisonStatuses.every(status => ['PASS', 'FAIL'].includes(status)),
        `${cartridgeId} adjudication requires completed prompt and solution comparisons`,
      );
      assert.ok(
        comparisonStatuses.includes('FAIL'),
        `${cartridgeId} adjudication requires at least one explicit source failure`,
      );
      assert.ok(record.adjudication.rationale, `${cartridgeId} adjudication requires a rationale`);
      assert.ok(fs.existsSync(record.adjudication.decision_record), `${cartridgeId} adjudication decision record is missing`);
      assert.ok(
        Array.isArray(record.adjudication.evidence_artifacts)
          && record.adjudication.evidence_artifacts.length > 0,
        `${cartridgeId} adjudication requires evidence artifacts`,
      );
      for (const artifact of record.adjudication.evidence_artifacts) {
        assert.ok(
          manifest.evidence_hashes?.[artifact],
          `${cartridgeId} adjudication artifact is not bound to a certified evidence hash: ${artifact}`,
        );
      }
    }
  }
  return manifest;
}

function loadL3Certification(entries, currentRuntimeHash) {
  assert.ok(fs.existsSync(L3_CERTIFICATION), `${L3_CERTIFICATION} is missing`);
  const manifest = JSON.parse(fs.readFileSync(L3_CERTIFICATION, 'utf8'));
  const entriesById = new Map(entries.map(entry => [entry.cartridge.question_id, entry]));
  verifyHashManifest(manifest.evidence_hashes, 'L3 evidence');
  const grouped = new Map();
  for (const [cartridgeId, rawRecord] of Object.entries(manifest.cartridges || {})) {
    const entry = entriesById.get(cartridgeId);
    assert.ok(entry, `L3 certification references unknown cartridge: ${cartridgeId}`);
    assert.ok(['PASS', 'FAIL', 'STALE_AFTER_CARTRIDGE_CHANGE', 'STALE_AFTER_RUNTIME_CHANGE'].includes(rawRecord.status), `${cartridgeId} L3 status is invalid`);
    assert.ok(!grouped.has(cartridgeId), `L3 certification duplicates cartridge: ${cartridgeId}`);
    assert.ok(manifest.evidence_hashes?.[rawRecord.artifact], `${cartridgeId} L3 artifact is not hash-bound`);
    const currentCartridgeHash = behavioralCartridgeSha256(entry.source);
    let record = rawRecord;
    if (['PASS', 'FAIL'].includes(rawRecord.status) && rawRecord.cartridge_sha256 !== currentCartridgeHash) {
      record = {
        ...rawRecord,
        previous_status: rawRecord.status,
        status: 'STALE_AFTER_CARTRIDGE_CHANGE',
        current_cartridge_sha256: currentCartridgeHash,
        invalidation_reason: 'Cartridge content changed after this behavioral artifact was recorded.',
      };
    } else if (['PASS', 'FAIL'].includes(rawRecord.status) && rawRecord.runtime_sha256 !== currentRuntimeHash) {
      record = {
        ...rawRecord,
        previous_status: rawRecord.status,
        status: 'STALE_AFTER_RUNTIME_CHANGE',
        current_runtime_sha256: currentRuntimeHash,
        invalidation_reason: 'Shared tutor or behavioral-evaluation runtime changed after this artifact was recorded.',
      };
    } else if (rawRecord.status === 'STALE_AFTER_CARTRIDGE_CHANGE'
      && rawRecord.current_cartridge_sha256 !== currentCartridgeHash) {
      record = {
        ...rawRecord,
        previous_current_cartridge_sha256: rawRecord.current_cartridge_sha256,
        current_cartridge_sha256: currentCartridgeHash,
        invalidation_reason: 'Cartridge content changed again after this artifact was already stale.',
      };
    } else if (rawRecord.status === 'STALE_AFTER_RUNTIME_CHANGE'
      && rawRecord.current_runtime_sha256 !== currentRuntimeHash) {
      record = {
        ...rawRecord,
        previous_current_runtime_sha256: rawRecord.current_runtime_sha256,
        current_runtime_sha256: currentRuntimeHash,
        invalidation_reason: 'Shared runtime changed again after this artifact was already stale.',
      };
    }
    if (record.status === 'PASS' || record.status === 'FAIL') {
      assert.equal(record.cartridge_sha256, currentCartridgeHash, `${cartridgeId} L3 tested cartridge is stale`);
      assert.equal(record.runtime_sha256, currentRuntimeHash, `${cartridgeId} L3 tested runtime is stale`);
      if (record.status === 'FAIL') assert.ok(record.failure, `${cartridgeId} failed L3 requires a failure summary`);
    } else {
      if (record.status === 'STALE_AFTER_CARTRIDGE_CHANGE') {
        assert.equal(record.current_cartridge_sha256, currentCartridgeHash, `${cartridgeId} L3 stale cartridge marker is stale`);
      } else {
        assert.equal(record.current_runtime_sha256, currentRuntimeHash, `${cartridgeId} L3 stale runtime marker is stale`);
      }
      assert.ok(record.invalidation_reason, `${cartridgeId} stale L3 requires an invalidation reason`);
    }
    assert.equal(record.runs, 1, `${cartridgeId} L3 requires exactly one targeted run`);
    if (record.status === 'PASS') {
      assert.equal(record.completed, 1, `${cartridgeId} L3 targeted run must complete`);
      assert.equal(record.survey_passed, 1, `${cartridgeId} L3 survey must pass`);
    } else if (record.status === 'FAIL') {
      assert.ok(record.completed < 1 || record.survey_passed < 1, `${cartridgeId} failed L3 lacks a failed condition`);
    }
    if (fs.existsSync(record.artifact)) {
      const report = JSON.parse(fs.readFileSync(record.artifact, 'utf8'));
      if (record.status === 'PASS' || record.status === 'FAIL') {
        assert.equal(report.tutor_runtime_sha256, record.runtime_sha256, `${cartridgeId} L3 artifact lacks matching tutor-runtime proof`);
        assert.equal(report.cartridge_sha256?.[cartridgeId], record.cartridge_sha256, `${cartridgeId} L3 artifact lacks matching cartridge-content proof`);
      }
      assert.equal(report.matrix?.total_runs, 1, `${cartridgeId} L3 artifact must contain one run`);
      assert.equal(report.runs?.length, 1, `${cartridgeId} L3 artifact must contain one run summary`);
      const run = report.runs[0];
      assert.equal(run.cartridge_id, cartridgeId, `${cartridgeId} L3 artifact cartridge mismatch`);
      assert.equal(run.persona, record.persona, `${cartridgeId} L3 artifact persona mismatch`);
      assert.equal(run.locale, record.locale, `${cartridgeId} L3 artifact locale mismatch`);
      assert.equal(run.provider, record.student_provider, `${cartridgeId} L3 artifact provider mismatch`);
      if (record.status === 'PASS') {
        assert.equal(run.completed, true, `${cartridgeId} L3 run did not complete`);
        assert.equal(run.stale_exit, false, `${cartridgeId} L3 run exited stale`);
        assert.equal(run.final_lit, entry.cartridge.concept_order.length, `${cartridgeId} L3 concepts are incomplete`);
        assert.equal(run.total_concepts, entry.cartridge.concept_order.length, `${cartridgeId} L3 concept total is stale`);
        assert.equal(run.survey?.verdict, 'pass', `${cartridgeId} L3 survey did not pass`);
      } else if (record.status === 'FAIL') {
        assert.ok(run.completed !== true || run.survey?.verdict !== 'pass', `${cartridgeId} failed L3 artifact lacks a failed condition`);
      }
    }
    grouped.set(cartridgeId, record);
  }
  return grouped;
}

function loadL4Certification(entries, currentRuntimeHash) {
  assert.ok(fs.existsSync(L4_CERTIFICATION), `${L4_CERTIFICATION} is missing`);
  const manifest = JSON.parse(fs.readFileSync(L4_CERTIFICATION, 'utf8'));
  const entriesById = new Map(entries.map(entry => [entry.cartridge.question_id, entry]));
  verifyHashManifest(manifest.evidence_hashes, 'L4 evidence');
  const grouped = new Map();
  for (const [cartridgeId, rawRecord] of Object.entries(manifest.cartridges || {})) {
    const entry = entriesById.get(cartridgeId);
    assert.ok(entry, `L4 certification references unknown cartridge: ${cartridgeId}`);
    assert.ok(['PASS', 'FAIL', 'STALE_AFTER_CARTRIDGE_CHANGE', 'STALE_AFTER_RUNTIME_CHANGE'].includes(rawRecord.status), `${cartridgeId} L4 status is invalid`);
    assert.ok(manifest.evidence_hashes?.[rawRecord.artifact], `${cartridgeId} L4 artifact is not hash-bound`);
    const currentCartridgeHash = behavioralCartridgeSha256(entry.source);
    let record = rawRecord;
    if (['PASS', 'FAIL'].includes(rawRecord.status) && rawRecord.cartridge_sha256 !== currentCartridgeHash) {
      record = {
        ...rawRecord,
        previous_status: rawRecord.status,
        status: 'STALE_AFTER_CARTRIDGE_CHANGE',
        current_cartridge_sha256: currentCartridgeHash,
        invalidation_reason: 'Cartridge content changed after this behavioral artifact was recorded.',
      };
    } else if (['PASS', 'FAIL'].includes(rawRecord.status) && rawRecord.runtime_sha256 !== currentRuntimeHash) {
      record = {
        ...rawRecord,
        previous_status: rawRecord.status,
        status: 'STALE_AFTER_RUNTIME_CHANGE',
        current_runtime_sha256: currentRuntimeHash,
        invalidation_reason: 'Shared tutor or behavioral-evaluation runtime changed after this artifact was recorded.',
      };
    } else if (rawRecord.status === 'STALE_AFTER_CARTRIDGE_CHANGE'
      && rawRecord.current_cartridge_sha256 !== currentCartridgeHash) {
      record = {
        ...rawRecord,
        previous_current_cartridge_sha256: rawRecord.current_cartridge_sha256,
        current_cartridge_sha256: currentCartridgeHash,
        invalidation_reason: 'Cartridge content changed again after this artifact was already stale.',
      };
    } else if (rawRecord.status === 'STALE_AFTER_RUNTIME_CHANGE'
      && rawRecord.current_runtime_sha256 !== currentRuntimeHash) {
      record = {
        ...rawRecord,
        previous_current_runtime_sha256: rawRecord.current_runtime_sha256,
        current_runtime_sha256: currentRuntimeHash,
        invalidation_reason: 'Shared runtime changed again after this artifact was already stale.',
      };
    }
    assert.deepEqual([...record.personas].sort(), ['challenger', 'lazy', 'normal'], `${cartridgeId} L4 personas are incomplete`);
    assert.equal(record.runs, 3, `${cartridgeId} L4 requires exactly three runs`);
    if (record.status === 'PASS') {
      assert.equal(record.cartridge_sha256, currentCartridgeHash, `${cartridgeId} L4 tested cartridge is stale`);
      assert.equal(record.runtime_sha256, currentRuntimeHash, `${cartridgeId} L4 tested runtime is stale`);
      assert.equal(record.completed, 3, `${cartridgeId} passing L4 requires three completions`);
      assert.equal(record.survey_passed, 3, `${cartridgeId} passing L4 requires three passing surveys`);
    } else if (record.status === 'FAIL') {
      assert.equal(record.cartridge_sha256, currentCartridgeHash, `${cartridgeId} L4 tested cartridge is stale`);
      assert.equal(record.runtime_sha256, currentRuntimeHash, `${cartridgeId} L4 tested runtime is stale`);
      assert.ok(record.completed < 3 || record.survey_passed < 3, `${cartridgeId} failed L4 lacks a failed condition`);
      assert.ok(record.failure, `${cartridgeId} failed L4 requires a failure summary`);
    } else {
      if (record.status === 'STALE_AFTER_CARTRIDGE_CHANGE') {
        assert.equal(record.current_cartridge_sha256, currentCartridgeHash, `${cartridgeId} L4 stale cartridge marker is stale`);
      } else {
        assert.equal(record.current_runtime_sha256, currentRuntimeHash, `${cartridgeId} L4 stale runtime marker is stale`);
      }
      assert.ok(record.invalidation_reason, `${cartridgeId} stale L4 requires an invalidation reason`);
    }
    if (fs.existsSync(record.artifact)) {
      const report = JSON.parse(fs.readFileSync(record.artifact, 'utf8'));
      if (record.status === 'PASS' || record.status === 'FAIL') {
        assert.equal(report.tutor_runtime_sha256, record.runtime_sha256, `${cartridgeId} L4 artifact lacks matching tutor-runtime proof`);
        assert.equal(report.cartridge_sha256?.[cartridgeId], record.cartridge_sha256, `${cartridgeId} L4 artifact lacks matching cartridge-content proof`);
      }
      assert.equal(report.matrix?.total_runs, 3, `${cartridgeId} L4 artifact must contain three runs`);
      assert.deepEqual(
        report.runs.map(run => run.persona).sort(),
        ['challenger', 'lazy', 'normal'],
        `${cartridgeId} L4 artifact persona mismatch`,
      );
      assert.ok(report.runs.every(run => run.cartridge_id === cartridgeId), `${cartridgeId} L4 artifact cartridge mismatch`);
      assert.ok(report.runs.every(run => run.locale === record.locale), `${cartridgeId} L4 artifact locale mismatch`);
      assert.ok(report.runs.every(run => run.provider === record.student_provider), `${cartridgeId} L4 artifact provider mismatch`);
      assert.equal(report.runs.filter(run => run.completed).length, record.completed, `${cartridgeId} L4 completion count mismatch`);
      assert.equal(report.runs.filter(run => run.survey?.verdict === 'pass').length, record.survey_passed, `${cartridgeId} L4 survey count mismatch`);
    }
    grouped.set(cartridgeId, record);
  }
  return grouped;
}

function certificationRecord(entry, capabilities, l1Certification, l2Replays, l3Certification, l4Certification, inventory, sourceCertification) {
  const { cartridge, level } = entry;
  const source = inventory[level];
  const sourceRecord = sourceCertification.cartridges?.[cartridge.question_id] || null;
  const promptVerified = sourceRecord?.prompt_options_diagram?.status === 'PASS';
  const promptFailed = sourceRecord?.prompt_options_diagram?.status === 'FAIL';
  const solutionVerified = sourceRecord?.solution_math?.status === 'PASS';
  const solutionFailed = sourceRecord?.solution_math?.status === 'FAIL';
  const sourceDefectAdjudicated = sourceRecord?.adjudication?.status === 'APPROVED';
  const sourceAdjudicationInvalidated = sourceRecord?.adjudication?.status === 'INVALIDATED';
  const hasBooklet = source.booklet_files.length > 0;
  const hasSolutions = source.solution_files.length > 0;
  const conceptRows = capabilities.get(cartridge.question_id) || [];
  const l1Record = l1Certification.get(cartridge.question_id) || null;
  const l2Record = l2Replays.get(cartridge.question_id) || null;
  const l3Record = l3Certification.get(cartridge.question_id) || null;
  const l4Record = l4Certification.get(cartridge.question_id) || null;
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
  const sourceComparisonsComplete = [promptVerified, promptFailed].includes(true)
    && [solutionVerified, solutionFailed].includes(true);
  const l0Status = sourceAdjudicationInvalidated
    ? 'BLOCKED_SOURCE_CONFLICT'
    : (staticPass && promptVerified && solutionVerified
    ? 'PASS'
    : (staticPass && sourceComparisonsComplete && sourceDefectAdjudicated
      ? 'PASS_ADJUDICATED_SOURCE_DEFECT'
    : (promptFailed || solutionFailed
      ? 'FAIL_SOURCE_COMPARISON'
    : (staticPass && hasBooklet && hasSolutions
      ? 'PENDING_SOURCE_COMPARISON'
      : (sourceStatus.startsWith('BLOCKED') ? sourceStatus : 'INCOMPLETE')))));
  const l1EvidenceStatus = staticPass ? 'PASS_POSITIVE_NEGATIVE' : 'INCOMPLETE';
  const l1Pass = l1Record?.status === 'PASS'
    && l1Record.concept_count === cartridge.concept_order.length;
  const l2Pass = l2Record?.status === 'PASS'
    && l2Record.concept_count === cartridge.concept_order.length;
  const l3Pass = l3Record?.status === 'PASS';
  const l4Pass = l4Record?.status === 'PASS';
  const allGatesPass = l0Status.startsWith('PASS')
    && staticPass
    && l1Pass
    && l2Pass
    && l3Pass
    && l4Pass;
  const overallStatus = l0Status.startsWith('BLOCKED') || sourceStatus.startsWith('BLOCKED')
    ? 'BLOCKED'
    : (allGatesPass ? 'CERTIFIED' : 'PENDING');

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
      status: l3Record?.status === 'PASS'
        ? 'PASS_TARGETED_FAILING_PERSONA'
        : (l3Record?.status === 'FAIL'
          ? 'FAIL_TARGETED_FAILING_PERSONA'
          : (l3Record ? 'STALE_EVIDENCE_REQUIRES_RERUN' : 'PENDING_TARGETED_FAILING_PERSONA')),
      artifact: l3Record || null,
    },
    l4: {
      status: l4Record
        ? (l4Record.status === 'PASS'
          ? 'PASS_LAZY_NORMAL_CHALLENGER'
          : (l4Record.status === 'FAIL' ? 'FAIL_LAZY_NORMAL_CHALLENGER' : 'STALE_EVIDENCE_REQUIRES_RERUN'))
        : 'PENDING_LAZY_NORMAL_CHALLENGER',
      artifact: l4Record || null,
    },
    overall_status: overallStatus,
  };
}

function buildReport(entries) {
  const { matrix, grouped } = capabilityByCartridge();
  const l1Certification = l1ByCartridge(entries);
  const l2Replays = l2ByCartridge(entries);
  const currentRuntimeHash = runtimeContractSha256();
  const l3Certification = loadL3Certification(entries, currentRuntimeHash);
  const l4Certification = loadL4Certification(entries, currentRuntimeHash);
  const sourceCertification = loadSourceCertification(entries);
  const inventory = sourceInventory(sourceCertification);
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
    l3Certification,
    l4Certification,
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
      l3_verified: cartridges.filter(row => row.l3.status === 'PASS_TARGETED_FAILING_PERSONA').length,
      l3_failed: cartridges.filter(row => row.l3.status === 'FAIL_TARGETED_FAILING_PERSONA').length,
      l3_stale: cartridges.filter(row => row.l3.status === 'STALE_EVIDENCE_REQUIRES_RERUN').length,
      l4_verified: cartridges.filter(row => row.l4.status === 'PASS_LAZY_NORMAL_CHALLENGER').length,
      l4_failed: cartridges.filter(row => row.l4.status === 'FAIL_LAZY_NORMAL_CHALLENGER').length,
      l4_stale: cartridges.filter(row => row.l4.status === 'STALE_EVIDENCE_REQUIRES_RERUN').length,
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
    `> Registry currency is not English release clearance. \`npm run gate:certifications\` is the optional exhaustive L0-L4 gate and fails until all ${summary.cartridges} cartridges are certified.`,
    '',
    `- Certified: ${summary.certified}/${summary.cartridges}`,
    `- Pending: ${summary.pending}/${summary.cartridges}`,
    `- Blocked: ${summary.blocked}/${summary.cartridges}`,
    `- L0 exact source match: ${summary.l0_source_verified}/${summary.cartridges}`,
    `- L0 adjudicated source defects: ${summary.l0_source_adjudicated}/${summary.cartridges}`,
    `- L0 cleared: ${summary.l0_cleared}/${summary.cartridges}`,
    `- L1 executable: ${summary.l1_verified}/${summary.cartridges}`,
    `- L2 deterministic replay: ${summary.l2_verified}/${summary.cartridges}`,
    `- L3 targeted failing persona: ${summary.l3_verified}/${summary.cartridges}; ${summary.l3_stale} stale`,
    `- L4 lazy/normal/challenger: ${summary.l4_verified}/${summary.cartridges} passed; ${summary.l4_failed} failed; ${summary.l4_stale} stale`,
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
    `exhaustive certification blocked: ${report.summary.certified}/${report.summary.cartridges} certified`,
  );
}

console.log(
  `CERTIFICATION REGISTRY: CURRENT (${report.summary.certified}/${report.summary.cartridges} certified; `
  + `${report.summary.pending} pending; ${report.summary.blocked} blocked)`,
);
