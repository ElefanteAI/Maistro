#!/usr/bin/env node

import assert from 'node:assert/strict';
import fs from 'node:fs';

import { compileCartridgeBank } from '../lib/cartridge-compiler.js';
import { discoverCartridgeEntries } from '../lib/cartridge-discovery.js';
import {
  conceptHasEvidence,
  finalAnswerLetter,
  studentMatchesFinalAnswer,
} from '../lib/concept-evidence.js';
import { pick, pickArray } from '../lib/i18n.js';
import { keywordMatch, numericValueMatch } from '../lib/matching.js';
import { evidenceValidationSpecs, authoredEvidenceExamples } from '../lib/evidence-validator-registry.js';
import { quantityClaimsEvidence } from '../lib/quantity-claim-evidence.js';

const OUTPUT_JSON = 'docs/generated/l1-certification.json';
const OUTPUT_MARKDOWN = 'docs/generated/l1-certification.md';
const NEGATIVE_SAMPLES = {
  en: 'The weather is pleasant today.',
  fr: 'La météo est agréable aujourd’hui.',
};

function productionEntries() {
  return discoverCartridgeEntries();
}

function acceptedSamples(concept, cartridge, conceptId, locale) {
  const explanation = String(pick(concept.formula_explanation, locale).value || '');
  const candidates = [...new Set([
    ...authoredEvidenceExamples(concept, locale),
    ...pickArray(concept.evidence_keywords, locale).value,
    explanation,
    // A teacher reference may contain separate alternative methods. Exercise
    // its existing complete lines too; never truncate a student's assertion or
    // require an algebra parser to understand every method simultaneously.
    ...explanation.split(/\r?\n/),
  ].map(sample => String(sample || '').trim()).filter(Boolean))];
  return candidates.filter(sample => conceptHasEvidence(
    concept,
    String(sample),
    locale,
    { cart: cartridge, conceptId },
  ));
}

function boundaryMutation(sample) {
  const text = String(sample).trim();
  return `x${text}x`;
}

function keywordBoundaryProbe(concept, locale) {
  const keywords = pickArray(concept.evidence_keywords, locale).value;
  for (const keyword of keywords) {
    const mutation = boundaryMutation(keyword);
    if (!keywordMatch(mutation, keyword)) return { keyword, mutation };
  }
  return null;
}

function numericBoundaryProbe(spec) {
  const expected = Number(spec.expected);
  const tolerance = Number(spec.tolerance ?? 0);
  const epsilon = Math.max(Math.abs(expected) * 1e-9, tolerance * 1e-6, 1e-7);
  const insideDelta = tolerance > 0 ? tolerance * 0.999 : 0;
  const inside = [expected - insideDelta, expected + insideDelta];
  const outside = [expected - tolerance - epsilon, expected + tolerance + epsilon];
  return {
    expected,
    tolerance,
    inside,
    outside,
    pass: inside.every(value => numericValueMatch(String(value), expected, tolerance))
      && outside.every(value => !numericValueMatch(String(value), expected, tolerance)),
  };
}

function patternBoundaryProbe(concept, cartridge) {
  if (!concept.validation_pattern) return null;
  const pattern = new RegExp(concept.validation_pattern);
  const candidates = new Set([
    finalAnswerLetter(cartridge) || '',
    'A',
    'B',
    'C',
    'D',
    'a = 9, b = 7, c = 15',
    'a = 9, b = 15, c = 7',
    ...pickArray(concept.evidence_keywords, 'en').value,
    ...pickArray(concept.evidence_keywords, 'fr').value,
  ]);
  for (const candidate of candidates) {
    if (!candidate || !pattern.test(candidate)) continue;
    pattern.lastIndex = 0;
    const mutations = [
      boundaryMutation(candidate),
      candidate.replace(/\b([A-Za-z])\b/, (_, token) => `${token}${token}`),
      candidate.replace(/(?<!\d)\d+(?!\d)/, value => `${value}9`),
    ];
    for (const mutation of mutations) {
      if (!pattern.test(mutation)) return { sample: candidate, mutation };
      pattern.lastIndex = 0;
    }
  }
  return null;
}

function wrongAnswerProbe(cartridge) {
  const letter = finalAnswerLetter(cartridge);
  if (letter) {
    const letters = ['A', 'B', 'C', 'D'];
    const wrongLetter = letters.find(candidate => candidate !== letter.toUpperCase());
    return `Option ${wrongLetter} is the answer.`;
  }
  return 'The final answer is 999999.';
}

function analyzeCartridge(entry, issues) {
  const { cartridge, level, source } = entry;
  let equivalentForms = 0;
  let keywordBoundaries = 0;
  let numericBoundaries = 0;
  let patternBoundaries = 0;

  for (const conceptId of cartridge.concept_order) {
    const concept = cartridge.concepts[conceptId];
    for (const locale of ['en', 'fr']) {
      const label = `${cartridge.question_id}:${conceptId}:${locale}`;
      const accepted = acceptedSamples(concept, cartridge, conceptId, locale);
      if (accepted.length < 2) {
        issues.push(`${source}: ${label} needs two independently accepted authored evidence forms`);
      } else {
        equivalentForms++;
      }
      if (conceptHasEvidence(
        concept,
        NEGATIVE_SAMPLES[locale],
        locale,
        { cart: cartridge, conceptId },
      )) {
        issues.push(`${source}: ${label} accepts unrelated negative evidence`);
      }
      const boundary = keywordBoundaryProbe(concept, locale);
      if (!boundary) {
        issues.push(`${source}: ${label} has no keyword with a protected token boundary`);
      } else {
        keywordBoundaries++;
      }
    }

    if (concept.numeric_validation) {
      const numericBoundary = numericBoundaryProbe(concept.numeric_validation);
      if (!numericBoundary.pass) {
        issues.push(`${source}: ${cartridge.question_id}:${conceptId} fails numeric tolerance boundary probes`);
      } else {
        numericBoundaries++;
      }
    }

    // Typed declarations must retain executable numerical negatives when a
    // cartridge migrates away from legacy numeric_validation. Exercise the
    // real quantity validator, including complete versus partial conjunctions.
    for (const spec of evidenceValidationSpecs(concept).filter(value => value.type === 'quantity_claims')) {
      const assertions = spec.claims.map(claim => `${claim.aliases[0]} = ${claim.expected}`);
      if (!quantityClaimsEvidence(assertions.join('; '), spec, { node: concept })) {
        issues.push(`${source}: ${cartridge.question_id}:${conceptId} rejects declared quantity results`);
      }
      for (const [index, claim] of spec.claims.entries()) {
        const wrong = [...assertions];
        wrong[index] = `${claim.aliases[0]} = ${Number(claim.expected) + Math.max(1, Number(claim.tolerance || 0) * 4)}`;
        const partial = assertions.filter((_, position) => position !== index);
        if (quantityClaimsEvidence(wrong.join('; '), spec, { node: concept })
          || quantityClaimsEvidence(partial.join('; '), spec, { node: concept })) {
          issues.push(`${source}: ${cartridge.question_id}:${conceptId} accepts wrong or missing quantity ${index}`);
        } else numericBoundaries++;
      }
    }

    if (concept.validation_pattern) {
      const patternBoundary = patternBoundaryProbe(concept, cartridge);
      if (!patternBoundary) {
        issues.push(`${source}: ${cartridge.question_id}:${conceptId} has no executable regex boundary probe`);
      } else {
        patternBoundaries++;
      }
    }
  }

  const contradiction = wrongAnswerProbe(cartridge);
  if (studentMatchesFinalAnswer(cartridge, contradiction, 'en')) {
    issues.push(`${source}: ${cartridge.question_id} accepts contradictory final-answer evidence`);
  }

  return {
    cartridge_id: cartridge.question_id,
    level,
    concept_count: cartridge.concept_order.length,
    status: 'PASS',
    positive_negative: `${cartridge.concept_order.length * 2}/${cartridge.concept_order.length * 2}`,
    equivalent_forms: `${equivalentForms}/${cartridge.concept_order.length * 2}`,
    keyword_boundaries: `${keywordBoundaries}/${cartridge.concept_order.length * 2}`,
    numeric_boundaries: numericBoundaries,
    pattern_boundaries: patternBoundaries,
    contradiction_probe: contradiction,
  };
}

function verifyKnownEvidenceRegressions(entries, issues) {
  const s3q01 = entries.find(entry => entry.cartridge.question_id === 's3q01')?.cartridge;
  const meanSum = s3q01?.concepts?.computes_mean_sum;
  if (!meanSum || conceptHasEvidence(
    meanSum,
    'I can do the whole sum if you want.',
    'en',
    { cart: s3q01, conceptId: 'computes_mean_sum' },
  )) {
    issues.push('s3q01:computes_mean_sum accepts a plan to add as completed numeric evidence');
  }
  const regressions = [
    ['computes_mean_sum', "I got 238. Are you sure it's 234?"],
    ['checks_mean_median', 'The mean is 15.6.'],
    ['checks_mean_median', 'The mean and median are both 15.'],
    ['checks_iqr', 'The IQR is 4.'],
    ['checks_iqr', 'Q3 is 15, so the IQR is 1.'],
    ['checks_range', 'The range is the difference between the maximum and minimum.'],
  ];
  for (const [conceptId, message] of regressions) {
    const concept = s3q01?.concepts?.[conceptId];
    if (!concept || conceptHasEvidence(concept, message, 'en', { cart: s3q01, conceptId })) {
      issues.push(`s3q01:${conceptId} accepts wrong or incomplete numeric evidence: ${message}`);
    }
  }

  // Full authored explanations are useful positive inputs; isolated terms and
  // method names from those explanations must still fail the mastery contract.
  const incompleteAuthoredForms = [
    ['s3q12', 'expands_first_square', { en: '144x²', fr: '144x²' }],
    ['s3q12', 'expands_second_term', { en: '50x³', fr: '50x³' }],
    ['s3q13', 'sets_up_equation', { en: '0.25x', fr: '0,25x' }],
    ['s3q13', 'computes_known_terms', { en: 'sum = 53.7', fr: 'somme = 53,7' }],
    ['s4q13', 'factors_first_denominator', { en: 'x² − 5x − 6', fr: 'x² − 5x − 6' }],
    ['s4q13', 'factors_second_numerator', { en: 'difference of squares', fr: 'différence de carrés' }],
  ];
  for (const [cartridgeId, conceptId, samples] of incompleteAuthoredForms) {
    const cartridge = entries.find(entry => entry.cartridge.question_id === cartridgeId)?.cartridge;
    const concept = cartridge?.concepts?.[conceptId];
    for (const [locale, message] of Object.entries(samples)) {
      if (!concept || conceptHasEvidence(concept, message, locale, { cart: cartridge, conceptId })) {
        issues.push(`${cartridgeId}:${conceptId}:${locale} accepts an incomplete authored form: ${message}`);
      }
    }
  }
}

function buildReport(entries) {
  const issues = [];
  const cartridges = entries.map(entry => analyzeCartridge(entry, issues));
  verifyKnownEvidenceRegressions(entries, issues);
  assert.deepEqual(issues, [], `L1 certification failed:\n${issues.slice(0, 40).join('\n')}`);
  return {
    summary: {
      cartridges: cartridges.length,
      concepts: cartridges.reduce((total, row) => total + row.concept_count, 0),
      passed: cartridges.filter(row => row.status === 'PASS').length,
    },
    cartridges,
  };
}

function renderMarkdown(report) {
  const lines = [
    '# L1 Cartridge Certification',
    '',
    '> Generated by `npm run write:l1`; do not edit manually.',
    '',
    `- Passed: ${report.summary.passed}/${report.summary.cartridges}`,
    `- Concepts exercised: ${report.summary.concepts}`,
    '',
    '| Cartridge | Concepts | Positive/negative | Equivalent forms | Keyword boundaries | Numeric boundaries | Regex boundaries | Contradiction | Status |',
    '|---|---:|---:|---:|---:|---:|---:|---|---|',
  ];
  for (const row of report.cartridges) {
    lines.push(`| ${[
      row.cartridge_id,
      row.concept_count,
      row.positive_negative,
      row.equivalent_forms,
      row.keyword_boundaries,
      row.numeric_boundaries,
      row.pattern_boundaries,
      row.contradiction_probe,
      row.status,
    ].map(value => String(value).replace(/\|/g, '\\|')).join(' | ')} |`);
  }
  lines.push('');
  return lines.join('\n');
}

function verifyGenerated(path, expected) {
  assert.ok(fs.existsSync(path), `${path} is missing; run npm run write:l1`);
  assert.equal(fs.readFileSync(path, 'utf8'), expected, `${path} is stale; run npm run write:l1`);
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

console.log(`L1 CERTIFICATION: GREEN (${report.summary.passed}/${report.summary.cartridges}; ${report.summary.concepts} concepts)`);
