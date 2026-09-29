#!/usr/bin/env node

import assert from 'node:assert/strict';
import fs from 'node:fs';

import { compileCartridgeBank } from '../lib/cartridge-compiler.js';
import { discoverCartridgeEntries } from '../lib/cartridge-discovery.js';
import { conceptHasEvidence, evidenceRequiresNumeric, isAnswerConceptId } from '../lib/concept-evidence.js';
import { pick, pickArray } from '../lib/i18n.js';
import {
  evidenceValidationSpecs,
  authoredEvidenceExamples,
  evidenceValidatorCapability,
  matchesStructuralEvidence,
} from '../lib/evidence-validator-registry.js';

const OUTPUT_JSON = 'docs/generated/capability-coverage.json';
const OUTPUT_MARKDOWN = 'docs/generated/capability-coverage.md';
const NEGATIVE_SAMPLES = {
  en: 'The weather is pleasant today.',
  fr: 'La météo est agréable aujourd’hui.',
};
const PROPORTION_CAPABILITIES = {
  sine_law: 'trigonometric_relationship',
  trig_ratio: 'trigonometric_relationship',
  product_formula: 'measurement_formula',
  solve_relation: 'equation_equivalence',
};
const RATIONAL_CAPABILITIES = {
  factored_fraction: 'rational_forms',
};

function productionEntries() {
  return discoverCartridgeEntries();
}

function validatorsFor(concept, conceptId) {
  const validators = [];
  if (isAnswerConceptId(conceptId)) validators.push('final_answer_match');
  for (const spec of concept.evidence_validations || []) validators.push(`structural:${spec.type}`);
  if (concept.proportion_validation?.type) {
    validators.push(`proportion:${concept.proportion_validation.type}`);
  }
  if (concept.rational_form_validation?.type) {
    validators.push(`rational:${concept.rational_form_validation.type}`);
  }
  if (concept.numeric_validation) validators.push('numeric');
  if (concept.validation_pattern) validators.push('pattern');
  if (concept.evidence_keywords) validators.push('keywords');
  return validators;
}

function mathematicalCapability(cartridge, conceptId, concept) {
  if (isAnswerConceptId(conceptId)) return 'answer_selection';
  for (const spec of evidenceValidationSpecs(concept)) {
    const capability = evidenceValidatorCapability(spec.type);
    if (capability) return capability;
  }
  const proportionType = concept.proportion_validation?.type;
  if (proportionType && PROPORTION_CAPABILITIES[proportionType]) {
    return PROPORTION_CAPABILITIES[proportionType];
  }
  const rationalType = concept.rational_form_validation?.type;
  if (rationalType && RATIONAL_CAPABILITIES[rationalType]) {
    return RATIONAL_CAPABILITIES[rationalType];
  }
  if (concept.numeric_validation) return 'numeric_identity';
  if (concept.validation_pattern) return 'pattern_contract';
  const topic = pick(cartridge.concept_tag, 'en').value || cartridge.question_type || 'general_reasoning';
  return `language_manual: ${topic}`;
}

function acceptedPositive(concept, cartridge, conceptId, locale) {
  return [...authoredEvidenceExamples(concept, locale), ...pickArray(concept.evidence_keywords, locale).value].find(sample => conceptHasEvidence(
    concept,
    String(sample),
    locale,
    { cart: cartridge, conceptId },
  )) || null;
}

function contradictionBehavior(concept, conceptId) {
  const behaviors = [];
  if (isAnswerConceptId(conceptId)) behaviors.push('final_answer_contradiction');
  if (concept.misconceptions && Object.keys(concept.misconceptions).length > 0) {
    behaviors.push('misconception_guard');
  }
  return behaviors.length > 0 ? behaviors.join('+') : 'shared_claim_guard';
}

function equivalentFormBehavior(concept) {
  if (Array.isArray(concept.evidence_validations) && concept.evidence_validations.length) return 'structural_parser';
  if (concept.rational_form_validation) return 'factor_multiset';
  if (concept.proportion_validation) return 'structural_parser';
  if (concept.numeric_validation) return 'numeric_normalization';
  if (concept.validation_pattern) return 'regex';
  return 'unicode_keyword_normalization';
}

function boundaryBehavior(concept) {
  if (concept.numeric_validation) return 'numeric_tolerance';
  if (concept.validation_pattern) return 'regex_boundary';
  return 'keyword_boundary';
}

function replyGuard(concept) {
  const guards = ['shared_claim_guard'];
  if (concept.prompt_boundary) guards.push('prompt_boundary');
  if (concept.misconceptions && Object.keys(concept.misconceptions).length > 0) {
    guards.push('misconception_correction');
  }
  if (concept.requires_choice_letter === true) guards.push('choice_letter_required');
  return guards.join('+');
}

function equationHasNumericSides(spec) {
  if (spec?.type !== 'equation_equivalence') return false;
  const sides = String(spec.expected || '').split('=');
  if (sides.length !== 2) return false;
  const numericLiteral = /(?:^|[^A-Za-z0-9_])[+-]?\d+(?:\.\d+)?(?=$|[^A-Za-z0-9_])/;
  return sides.every(side => numericLiteral.test(side));
}

function validateConceptContract(cartridge, conceptId, concept, source, issues) {
  const label = `${cartridge.question_id}:${conceptId}`;
  const keywords = concept.evidence_keywords;
  for (const locale of ['en', 'fr']) {
    if (!Array.isArray(keywords?.[locale]) || keywords[locale].length === 0) {
      issues.push(`${source}: ${label} must declare non-empty evidence_keywords.${locale}`);
    }
    if (Array.isArray(concept.evidence_validations) && concept.evidence_validations.length > 0) {
      const executableSample = [...authoredEvidenceExamples(concept, locale), ...(keywords?.[locale] || [])].find(sample => matchesStructuralEvidence(
        concept,
        String(sample),
        { requiresNumeric: evidenceRequiresNumeric(concept) },
      ));
      if (!executableSample) {
        issues.push(`${source}: ${label} evidence_validations have no executable ${locale} authored sample`);
      }
    }
  }

  const proportionType = concept.proportion_validation?.type;
  if (concept.proportion_validation && !PROPORTION_CAPABILITIES[proportionType]) {
    issues.push(`${source}: ${label} has unsupported proportion_validation.type: ${proportionType || 'missing'}`);
  }
  const rationalType = concept.rational_form_validation?.type;
  if (concept.rational_form_validation && !RATIONAL_CAPABILITIES[rationalType]) {
    issues.push(`${source}: ${label} has unsupported rational_form_validation.type: ${rationalType || 'missing'}`);
  }
  if (concept.numeric_validation) {
    const expected = Number(concept.numeric_validation.expected);
    const tolerance = Number(concept.numeric_validation.tolerance ?? 0);
    if (!Number.isFinite(expected) || !Number.isFinite(tolerance) || tolerance < 0) {
      issues.push(`${source}: ${label} numeric_validation requires finite expected and non-negative tolerance`);
    }
  }
  const evidenceSpecs = evidenceValidationSpecs(concept);
  const typedQuantities = evidenceSpecs.some(spec => spec.type === 'quantity_claims'
    && spec.claims?.length > 0 && spec.claims.every(claim => Number.isFinite(claim.expected)
      && Number.isFinite(claim.tolerance ?? 0) && (claim.tolerance ?? 0) >= 0));
  const typedNumericEquation = evidenceSpecs.some(equationHasNumericSides);
  if (concept.evidence_requires_numeric === true && !concept.numeric_validation
    && !typedQuantities && !typedNumericEquation) {
    issues.push(`${source}: ${label} requires numeric evidence without numeric_validation or a typed numeric result`);
  }
  if (concept.validation_pattern) {
    try {
      new RegExp(concept.validation_pattern);
    } catch {
      issues.push(`${source}: ${label} has invalid validation_pattern`);
    }
  }
}

function analyzeBank(entries) {
  const issues = [];
  const concepts = [];

  for (const { cartridge, source } of entries) {
    const dependents = Object.fromEntries(cartridge.concept_order.map(id => [id, []]));
    for (const dependentId of cartridge.concept_order) {
      for (const dependencyId of cartridge.concepts[dependentId].depends_on) {
        dependents[dependencyId].push(dependentId);
      }
    }

    for (const implication of cartridge.evidence_implications || []) {
      const childId = implication?.child || implication?.childId;
      const parentId = implication?.parent || implication?.parentId;
      if (!cartridge.concepts[childId] || !cartridge.concepts[parentId]) {
        issues.push(`${source}: invalid evidence implication ${parentId || 'missing'} <- ${childId || 'missing'}`);
      }
    }

    for (const conceptId of cartridge.concept_order) {
      const concept = cartridge.concepts[conceptId];
      validateConceptContract(cartridge, conceptId, concept, source, issues);
      const positiveEn = acceptedPositive(concept, cartridge, conceptId, 'en');
      const positiveFr = acceptedPositive(concept, cartridge, conceptId, 'fr');
      const negativeEnRejected = !conceptHasEvidence(
        concept,
        NEGATIVE_SAMPLES.en,
        'en',
        { cart: cartridge, conceptId },
      );
      const negativeFrRejected = !conceptHasEvidence(
        concept,
        NEGATIVE_SAMPLES.fr,
        'fr',
        { cart: cartridge, conceptId },
      );
      if (!positiveEn) issues.push(`${source}: ${cartridge.question_id}:${conceptId} has no accepted English positive evidence`);
      if (!positiveFr) issues.push(`${source}: ${cartridge.question_id}:${conceptId} has no accepted French positive evidence`);
      if (!negativeEnRejected) issues.push(`${source}: ${cartridge.question_id}:${conceptId} accepts unrelated English evidence`);
      if (!negativeFrRejected) issues.push(`${source}: ${cartridge.question_id}:${conceptId} accepts unrelated French evidence`);

      const validators = validatorsFor(concept, conceptId);
      const languageManual = validators.every(validator => validator === 'keywords');
      const deterministicCovered = Boolean(positiveEn && positiveFr && negativeEnRejected && negativeFrRejected);
      concepts.push({
        cartridge: cartridge.question_id,
        concept_id: conceptId,
        mathematical_capability: mathematicalCapability(cartridge, conceptId, concept),
        evidence_validators: validators,
        positive_evidence: { en: positiveEn, fr: positiveFr },
        negative_evidence: NEGATIVE_SAMPLES,
        contradiction_behavior: contradictionBehavior(concept, conceptId),
        equivalent_form_behavior: equivalentFormBehavior(concept),
        boundary_behavior: boundaryBehavior(concept),
        tolerance_behavior: concept.numeric_validation
          ? `${concept.numeric_validation.expected} +/- ${concept.numeric_validation.tolerance ?? 0}`
          : 'not_applicable',
        reply_guard: replyGuard(concept),
        dependent_concepts: dependents[conceptId],
        deterministic_coverage: deterministicCovered ? 'covered' : 'unsupported',
        behavioral_coverage: 'pending_individual_certification',
        current_status: deterministicCovered
          ? (languageManual ? 'justified_language_manual' : 'deterministic_covered')
          : 'unsupported',
      });
    }
  }

  const languageManual = concepts.filter(row => row.current_status === 'justified_language_manual').length;
  const deterministicCovered = concepts.filter(row => row.deterministic_coverage === 'covered').length;
  return {
    summary: {
      cartridges: entries.length,
      concepts: concepts.length,
      deterministic_covered: deterministicCovered,
      structured_or_answer_covered: concepts.length - languageManual,
      justified_language_manual: languageManual,
      unsupported: concepts.length - deterministicCovered,
      behavioral_status: 'pending_individual_certification',
    },
    concepts,
    issues,
  };
}

function markdownCell(value) {
  return String(value ?? '').replace(/\|/g, '\\|').replace(/\s+/g, ' ').trim();
}

function clipped(value, max = 90) {
  const text = markdownCell(value);
  return text.length > max ? `${text.slice(0, max - 3)}...` : text;
}

function renderMarkdown(report) {
  const { summary } = report;
  const lines = [
    '# Capability Coverage Matrix',
    '',
    '> Generated by `npm run write:capabilities`; do not edit manually.',
    '',
    `- Cartridges: ${summary.cartridges}`,
    `- Concepts: ${summary.concepts}`,
    `- Deterministic coverage: ${summary.deterministic_covered}/${summary.concepts}`,
    `- Structured/answer coverage: ${summary.structured_or_answer_covered}`,
    `- Explicitly justified language/manual evidence: ${summary.justified_language_manual}`,
    `- Unsupported: ${summary.unsupported}`,
    `- Behavioral coverage: ${summary.behavioral_status}`,
    '',
    '| Cartridge | Concept | Mathematical capability | Validators | Positive EN | Positive FR | Contradiction | Equivalent form | Boundary | Tolerance | Reply guard | Dependents | Deterministic | Behavioral | Status |',
    '|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|',
  ];
  for (const row of report.concepts) {
    lines.push(`| ${[
      row.cartridge,
      row.concept_id,
      row.mathematical_capability,
      row.evidence_validators.join('+'),
      clipped(row.positive_evidence.en),
      clipped(row.positive_evidence.fr),
      row.contradiction_behavior,
      row.equivalent_form_behavior,
      row.boundary_behavior,
      row.tolerance_behavior,
      row.reply_guard,
      row.dependent_concepts.join(', ') || 'none',
      row.deterministic_coverage,
      row.behavioral_coverage,
      row.current_status,
    ].map(markdownCell).join(' | ')} |`);
  }
  lines.push('');
  return lines.join('\n');
}

function verifyGenerated(path, expected) {
  assert.ok(fs.existsSync(path), `${path} is missing; run npm run write:capabilities`);
  assert.equal(fs.readFileSync(path, 'utf8'), expected, `${path} is stale; run npm run write:capabilities`);
}

const entries = productionEntries();
// Numeric capability is a semantic contract, not one legacy field name.
// Keep keyword-only or malformed result declarations inadmissible.
for (const [spec, accepted] of [
  [{ type: 'quantity_claims', claims: [{ aliases: ['rate', 'taux'], expected: 4 }] }, true],
  [{ type: 'quantity_claims', claims: [] }, false],
  [{ type: 'quantity_claims', claims: [{ aliases: ['rate'], expected: 'unknown' }] }, false],
  [{ type: 'equation_equivalence', expected: '81 = 274 - 210*u', variables: ['u'] }, true],
  [{ type: 'equation_equivalence', expected: 'a = b + c', variables: ['a', 'b', 'c'] }, false],
  [null, false],
]) {
  const issues = [];
  validateConceptContract({ question_id: 'numeric-contract' }, 'result', {
    evidence_requires_numeric: true, evidence_keywords: { en: ['rate is 4'], fr: ['taux est 4'] },
    ...(spec ? { evidence_validations: [spec] } : {}),
  }, 'fixture', issues);
  assert.equal(!issues.some(issue => issue.includes('requires numeric evidence')), accepted);
}
compileCartridgeBank(entries);
const report = analyzeBank(entries);
assert.ok(entries.length > 0, 'cartridge bank must not be empty');
assert.equal(
  report.summary.concepts,
  entries.reduce((total, entry) => total + entry.cartridge.concept_order.length, 0),
  'capability matrix must include every compiled concept',
);
assert.deepEqual(report.issues, [], `capability coverage issues:\n${report.issues.join('\n')}`);
assert.equal(report.summary.unsupported, 0, 'unsupported concepts must be zero');

const json = `${JSON.stringify({ summary: report.summary, concepts: report.concepts }, null, 2)}\n`;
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
  `CAPABILITY COVERAGE: GREEN (${report.summary.deterministic_covered}/${report.summary.concepts} deterministic; `
  + `${report.summary.structured_or_answer_covered} structured/answer; `
  + `${report.summary.justified_language_manual} language/manual; ${report.summary.unsupported} unsupported)`,
);
