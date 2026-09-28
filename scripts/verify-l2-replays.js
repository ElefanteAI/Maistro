#!/usr/bin/env node

import assert from 'node:assert/strict';
import fs from 'node:fs';

import { compileCartridgeBank } from '../lib/cartridge-compiler.js';
import { discoverCartridgeEntries } from '../lib/cartridge-discovery.js';
import { applyOrchestratorAdvancement } from '../lib/concept-evaluator.js';
import { conceptHasEvidence } from '../lib/concept-evidence.js';
import { pickArray } from '../lib/i18n.js';
import { authoredEvidenceExamples } from '../lib/evidence-validator-registry.js';
import { buildInitialSession } from '../lib/session-fixture.js';
import { getNextBlockedConcept } from '../lib/session-progress.js';
import { classifyStudentMove } from '../lib/student-move-classifier.js';
import { misconceptionWrongClaimTriggers } from '../lib/misconception-triggers.js';
import { classifyStepAttempt } from '../lib/step-attempt.js';

const OUTPUT_JSON = 'docs/generated/l2-replays.json';
const OUTPUT_MARKDOWN = 'docs/generated/l2-replays.md';

function productionEntries() {
  return discoverCartridgeEntries();
}

function candidateMessages(cartridge, activeId, locale) {
  const ids = [activeId, ...cartridge.concept_order.filter(id => id !== activeId)];
  const candidates = [];
  for (const conceptId of ids) {
    const concept = cartridge.concepts[conceptId];
    for (const sample of [
      ...authoredEvidenceExamples(concept, locale),
      ...pickArray(concept.evidence_keywords, locale).value,
      ...pickArray(concept.evidence_keywords, 'en').value,
    ]) {
      const message = String(sample).trim();
      if (message && !candidates.some(row => row.message === message)) {
        candidates.push({ conceptId, message });
      }
    }
  }
  return candidates;
}

function replay(cartridge, locale) {
  let session = buildInitialSession(cartridge);
  const transcript = [];
  const maxTurns = cartridge.concept_order.length * 3;

  while (session.litCount < session.totalConcepts && transcript.length < maxTurns) {
    const [activeId] = getNextBlockedConcept(cartridge, session);
    assert.ok(activeId, `${cartridge.question_id}:${locale} has no active concept before mastery`);
    let accepted = null;

    for (const candidate of candidateMessages(cartridge, activeId, locale)) {
      const trial = structuredClone(session);
      const studentMove = classifyStudentMove(candidate.message, locale);
      const litBefore = trial.litCount;
      const result = applyOrchestratorAdvancement({
        cart: cartridge,
        session: trial,
        message: candidate.message,
        locale,
        studentMove,
        flags: trial.orchestratorFlags,
        activeStepId: activeId,
      });
      if (trial.conceptStates[activeId] !== 'LIT' || trial.litCount <= litBefore) continue;
      trial.history.push({ role: 'user', content: candidate.message });
      accepted = {
        session: trial,
        turn: {
          index: transcript.length + 1,
          active_concept: activeId,
          evidence_concept: candidate.conceptId,
          message: candidate.message,
          move_class: studentMove.class,
          lit_before: litBefore,
          lit_after: trial.litCount,
          graph_delta: result.graphDelta,
        },
      };
      break;
    }

    assert.ok(accepted, `${cartridge.question_id}:${locale}:${activeId} has no authored evidence that advances the shipped graph`);
    session = accepted.session;
    transcript.push(accepted.turn);
  }

  assert.equal(session.litCount, session.totalConcepts, `${cartridge.question_id}:${locale} replay did not complete`);
  assert.ok(
    Object.values(session.conceptStates).every(state => state === 'LIT'),
    `${cartridge.question_id}:${locale} replay left non-LIT concepts`,
  );
  const staleTurns = transcript.filter(turn => turn.graph_delta <= 0 || turn.lit_after <= turn.lit_before);
  const evidenceMismatches = transcript.filter(turn => turn.active_concept !== turn.evidence_concept);
  assert.equal(staleTurns.length, 0, `${cartridge.question_id}:${locale} canonical path contains a stale turn`);
  assert.equal(
    evidenceMismatches.length,
    0,
    `${cartridge.question_id}:${locale} advanced ${evidenceMismatches[0]?.active_concept} using evidence for ${evidenceMismatches[0]?.evidence_concept}: ${evidenceMismatches[0]?.message}`,
  );
  assert.ok(
    transcript.length <= session.totalConcepts,
    `${cartridge.question_id}:${locale} canonical path exceeds one turn per concept`,
  );
  return {
    locale,
    turns: transcript.length,
    final_lit: session.litCount,
    total_concepts: session.totalConcepts,
    progression_quality: {
      stale_turns: staleTurns.length,
      active_evidence_mismatches: evidenceMismatches.length,
      concepts_per_turn: Number((session.totalConcepts / transcript.length).toFixed(3)),
    },
    transcript,
  };
}

function analyzeCartridge(entry) {
  const replays = [];
  for (const locale of ['en', 'fr']) {
    const first = replay(entry.cartridge, locale);
    const second = replay(entry.cartridge, locale);
    assert.deepEqual(second, first, `${entry.cartridge.question_id}:${locale} replay is nondeterministic`);
    replays.push(first);
  }
  return {
    cartridge_id: entry.cartridge.question_id,
    level: entry.level,
    concept_count: entry.cartridge.concept_order.length,
    status: 'PASS',
    replays,
  };
}

function misconceptionProbes(entry) {
  let probes = 0;
  let correctionEvidenceProbes = 0;
  for (const [conceptId, concept] of Object.entries(entry.cartridge.concepts || {})) {
    for (const key of Object.keys(concept.misconceptions || {})) {
      for (const message of misconceptionWrongClaimTriggers(key)) {
        probes++;
        const session = buildInitialSession(entry.cartridge);
        for (const priorId of entry.cartridge.concept_order) {
          if (priorId === conceptId) break;
          if (session.conceptStates[priorId] !== 'LIT') {
            session.conceptStates[priorId] = 'LIT';
            session.litCount++;
          }
        }
        session.conceptStates[conceptId] = 'BLOCKED';
        const litBefore = session.litCount;
        applyOrchestratorAdvancement({
          cart: entry.cartridge,
          session,
          message,
          locale: 'en',
          studentMove: { class: 'productive' },
          activeStepId: conceptId,
        });
        assert.equal(
          session.litCount,
          litBefore,
          `${entry.cartridge.question_id}:${conceptId} advanced on misconception: ${message}`,
        );
      }
    }
    for (const correction of Object.values(concept.misconceptions || {})) {
      for (const locale of ['en', 'fr']) {
        const message = typeof correction === 'string' ? correction : (correction[locale] || correction.en || '');
        if (!message || !conceptHasEvidence(concept, message, locale, { cart: entry.cartridge, conceptId })) continue;
        correctionEvidenceProbes++;
        assert.equal(
          classifyStepAttempt(entry.cartridge, conceptId, message, locale).level,
          'complete',
          `${entry.cartridge.question_id}:${conceptId}:${locale} treats corrective evidence as a misconception`,
        );
      }
    }
  }
  return { probes, correctionEvidenceProbes };
}

function buildReport(entries) {
  const cartridges = entries.map(analyzeCartridge);
  const replays = cartridges.flatMap(row => row.replays);
  const misconceptionCoverage = entries.map(misconceptionProbes).reduce(
    (sum, row) => ({
      probes: sum.probes + row.probes,
      correctionEvidenceProbes: sum.correctionEvidenceProbes + row.correctionEvidenceProbes,
    }),
    { probes: 0, correctionEvidenceProbes: 0 },
  );
  return {
    summary: {
      cartridges: cartridges.length,
      passed: cartridges.filter(row => row.status === 'PASS').length,
      locales: 2,
      replay_runs: cartridges.length * 4,
      canonical_turns: cartridges.reduce(
        (total, row) => total + row.replays.reduce((sum, replayRow) => sum + replayRow.turns, 0),
        0,
      ),
      progression_quality: {
        stale_turns: replays.reduce((sum, row) => sum + row.progression_quality.stale_turns, 0),
        active_evidence_mismatches: replays.reduce(
          (sum, row) => sum + row.progression_quality.active_evidence_mismatches,
          0,
        ),
        minimum_concepts_per_turn: Math.min(...replays.map(row => row.progression_quality.concepts_per_turn)),
        blocked_misconception_probes: misconceptionCoverage.probes,
        accepted_correction_evidence_probes: misconceptionCoverage.correctionEvidenceProbes,
      },
    },
    cartridges,
  };
}

function renderMarkdown(report) {
  const lines = [
    '# L2 Deterministic Replays',
    '',
    '> Generated by `npm run write:l2`; do not edit manually.',
    '',
    `- Passed: ${report.summary.passed}/${report.summary.cartridges}`,
    `- Replay executions: ${report.summary.replay_runs}`,
    `- Canonical transcript turns: ${report.summary.canonical_turns}`,
    `- Stale canonical turns: ${report.summary.progression_quality.stale_turns}`,
    `- Active/evidence mismatches: ${report.summary.progression_quality.active_evidence_mismatches}`,
    `- Minimum concepts per turn: ${report.summary.progression_quality.minimum_concepts_per_turn}`,
    `- Wrong-claim advancement probes blocked: ${report.summary.progression_quality.blocked_misconception_probes}`,
    `- Corrective evidence routing probes accepted: ${report.summary.progression_quality.accepted_correction_evidence_probes}`,
    '',
    '| Cartridge | Concepts | EN turns | FR turns | Status |',
    '|---|---:|---:|---:|---|',
  ];
  for (const row of report.cartridges) {
    lines.push(`| ${row.cartridge_id} | ${row.concept_count} | ${row.replays[0].turns} | ${row.replays[1].turns} | ${row.status} |`);
  }
  lines.push('');
  return lines.join('\n');
}

function verifyGenerated(path, expected) {
  assert.ok(fs.existsSync(path), `${path} is missing; run npm run write:l2`);
  assert.equal(fs.readFileSync(path, 'utf8'), expected, `${path} is stale; run npm run write:l2`);
}

const entries = productionEntries();
compileCartridgeBank(entries);
const report = buildReport(entries);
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

console.log(
  `L2 REPLAYS: GREEN (${report.summary.passed}/${report.summary.cartridges}; `
  + `${report.summary.replay_runs} executions; ${report.summary.canonical_turns} canonical turns)`,
);
