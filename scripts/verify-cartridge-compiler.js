#!/usr/bin/env node

import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { compileCartridge, compileCartridgeBank } from '../lib/cartridge-compiler.js';
import { discoverCartridgeEntries } from '../lib/cartridge-discovery.js';
import { conceptHasEvidence } from '../lib/concept-evidence.js';
import { buildCartridgeFromBlueprint } from '../lib/cartridge-blueprint.js';

const fixtures = JSON.parse(fs.readFileSync('scripts/fixtures/cartridge-compiler-cases.json', 'utf8'));

function productionEntries() {
  return discoverCartridgeEntries();
}

assert.doesNotThrow(() => compileCartridge(fixtures.valid, { source: 'fixture:valid' }));
assert.throws(
  () => compileCartridge(fixtures.valid, { source: 'fixture:strict', strict: true }),
  (error) => error instanceof Error && error.message.includes('cartridge_version must be a non-empty string'),
  'strict authoring contract rejects incomplete cartridges',
);

const strictBase = {
  cartridge_version: 'test',
  question_id: 'strict_fixture',
  question_type: 'algebra',
  question_title: { en: 'Title', fr: 'Titre' },
  problem_text: { en: 'Problem', fr: 'Problème' },
  strategy_overview: { en: 'Strategy', fr: 'Stratégie' },
  final_answer: '1',
  solution_path: [{ en: 'Solve.', fr: 'Résous.' }],
  conversation_anchors: { intro_hook: { en: 'Begin?', fr: 'Commence?' } },
  guardrails: { leakage_patterns: { en: ['answer is 1'], fr: ['réponse 1'] } },
  concept_order: ['start'],
  concepts: {
    start: {
      depends_on: [],
      description: { en: 'Starts', fr: 'Commence' },
      evidence_keywords: { en: ['start'], fr: ['commence'] },
      formula_explanation: { en: 'Use the relation.', fr: 'Utilise la relation.' },
    },
  },
};
const blueprintCartridge = buildCartridgeFromBlueprint({
  blueprint_version: 1,
  level: 'sec5',
  question_id: 's5q01_blueprint',
  question_type: 'algebra',
  title: { en: 'Blueprint question', fr: 'Question modèle' },
  problem: { en: 'Find x.', fr: 'Trouve x.' },
  strategy: { en: 'Build and solve one equation.', fr: 'Construis et résous une équation.' },
  final_answer: 'x = 3',
  solution_path: [{ en: 'Solve x + 2 = 5.', fr: 'Résous x + 2 = 5.' }],
  intro_hook: { en: 'What equation do you see?', fr: 'Quelle équation vois-tu?' },
  leakage_patterns: { en: ['x = 3'], fr: ['x = 3'] },
  steps: [
    {
      id: 'sets_equation',
      description: { en: 'writes x + 2 = 5', fr: 'écrit x + 2 = 5' },
      evidence: { en: ['x + 2 = 5'], fr: ['x + 2 = 5'] },
      explanation: { en: 'Use x + 2 = 5.', fr: 'Utilise x + 2 = 5.' },
      evidence_validations: [{ type: 'equation_equivalence', expected: 'x + 2 = 5', variables: ['x'] }],
    },
    {
      id: 'solves_x',
      description: { en: 'solves x = 3', fr: 'résout x = 3' },
      evidence: { en: ['x = 3'], fr: ['x = 3'] },
      explanation: { en: 'Subtract 2.', fr: 'Soustrais 2.' },
      evidence_validations: [{ type: 'equation_equivalence', expected: 'x = 3', variables: ['x'] }],
    },
  ],
}, { source: 'fixture:blueprint' });
assert.deepEqual(blueprintCartridge.concept_order, ['sets_equation', 'solves_x']);
assert.deepEqual(blueprintCartridge.concepts.solves_x.depends_on, ['sets_equation']);
assert.equal(blueprintCartridge.concepts.sets_equation.state, 'BLOCKED');
assert.equal(blueprintCartridge.concepts.solves_x.state, 'UNLIT');
const discoveryRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'maestro-cartridges-'));
try {
  fs.mkdirSync(path.join(discoveryRoot, 'sec5'));
  fs.writeFileSync(path.join(discoveryRoot, 'sec5', 's5q01.json'), JSON.stringify({
    ...strictBase,
    question_id: 's5q01',
  }));
  const discovered = discoverCartridgeEntries(discoveryRoot);
  assert.equal(discovered.length, 1, 'arbitrary level discovery count');
  assert.equal(discovered[0].level, 'sec5', 'arbitrary level name');
  assert.doesNotThrow(() => compileCartridgeBank(discovered));
} finally {
  fs.rmSync(discoveryRoot, { recursive: true, force: true });
}
assert.doesNotThrow(() => compileCartridge(strictBase, { source: 'fixture:strict-valid', strict: true }));
const unifiedEvidenceNode = {
  ...strictBase.concepts.start,
  evidence_validations: [{
    type: 'product_formula',
    factors: ['1/2', 'base', 'height'],
    result: 'area',
  }],
};
assert.equal(
  conceptHasEvidence(unifiedEvidenceNode, 'area = 1/2 * base * height'),
  true,
  'unified structural evidence validator executes through the canonical dispatcher',
);
const equivalenceNode = {
  ...strictBase.concepts.start,
  evidence_validations: [{ type: 'expression_equivalence', expected: 'x^2 + 2x + 1', variables: ['x'] }],
};
assert.equal(conceptHasEvidence(equivalenceNode, '(x + 1)²'), true, 'equivalent factored form accepted');
assert.equal(conceptHasEvidence(equivalenceNode, 'x² + 2x - 1'), false, 'non-equivalent expression rejected');
const equationNode = {
  ...strictBase.concepts.start,
  evidence_validations: [{ type: 'equation_equivalence', expected: '2x + 4 = 10', variables: ['x'] }],
};
assert.equal(conceptHasEvidence(equationNode, 'x + 2 = 5'), true, 'proportional equation rearrangement accepted');
assert.equal(conceptHasEvidence(equationNode, 'x + 3 = 5'), false, 'non-equivalent equation rejected');
const quantityNode = {
  ...strictBase.concepts.start,
  evidence_validations: [{
    type: 'quantity_claims',
    claims: [
      { aliases: ['q1'], expected: 14 },
      { aliases: ['q3'], expected: 18 },
      { aliases: ['iqr', 'éiq'], expected: 4 },
    ],
  }],
};
assert.equal(conceptHasEvidence(quantityNode, 'Q1 = 14, Q3 = 18, so IQR = 4'), true, 'complete quantity claim set accepted');
assert.equal(conceptHasEvidence(quantityNode, 'Q1 = 14 and Q3 = 18'), false, 'incomplete quantity claim set rejected');
const arithmeticNode = {
  ...strictBase.concepts.start,
  numeric_validation: {
    expected: 4,
    tolerance: 0,
    required_keyword_groups: [['q1'], ['q3']],
  },
  evidence_requires_numeric: true,
  evidence_validations: [{
    type: 'arithmetic_relation',
    operator: 'subtract',
    operands: [18, 14],
    result: 4,
    context_aliases: ['iqr', 'éiq'],
  }],
};
assert.equal(conceptHasEvidence(arithmeticNode, 'IQR = 18 − 14 = 4'), true, 'arithmetic relation supplies structural numeric proof');
assert.equal(conceptHasEvidence(arithmeticNode, 'IQR = 14 − 18 = 4'), false, 'subtraction operand order is enforced');
assert.equal(conceptHasEvidence(arithmeticNode, 'range = 18 − 14 = 4'), false, 'arithmetic relation requires declared context');
const relationNode = {
  ...strictBase.concepts.start,
  evidence_validations: [{ type: 'relation_equivalence', expected: '2x + 4 >= 10', variables: ['x'] }],
};
assert.equal(conceptHasEvidence(relationNode, 'x ≥ 3'), true, 'equivalent inequality accepted');
assert.equal(conceptHasEvidence(relationNode, 'x > 3'), false, 'strict boundary drift rejected');
assert.throws(
  () => compileCartridge({ ...strictBase, question_type: 'TODO' }, { source: 'fixture:placeholder', strict: true }),
  /unresolved authoring placeholder/,
  'strict authoring contract rejects scaffold placeholders',
);
assert.throws(
  () => compileCartridge({
    ...strictBase,
    concepts: { start: { ...strictBase.concepts.start, proportion_validation: { type: 'question_specific_magic' } } },
  }, { source: 'fixture:unsupported-validator', strict: true }),
  /proportion_validation.type is unsupported/,
  'strict authoring contract rejects runtime-unknown validators',
);

for (const fixture of fixtures.invalid_cartridges) {
  assert.throws(
    () => compileCartridge(fixture.cartridge, { source: `fixture:${fixture.name}` }),
    (error) => error instanceof Error && error.message.includes(fixture.error),
    fixture.name,
  );
}

assert.throws(
  () => compileCartridgeBank(fixtures.duplicate_identity.map((cartridge, index) => ({
    cartridge,
    source: `fixture:duplicate_identity:${index + 1}`,
  })), { strict: false }),
  (error) => error instanceof Error && error.message.includes('duplicate question_id: fixture_duplicate_id'),
  'duplicate cartridge identity',
);

const compiledBank = compileCartridgeBank(productionEntries());
assert.ok(compiledBank.length > 0, 'cartridge bank must not be empty');
const compiledConcepts = compiledBank.reduce(
  (total, cartridge) => total + cartridge.concept_order.length,
  0,
);

console.log(`CARTRIDGE COMPILER: GREEN (${compiledBank.length} cartridges, ${compiledConcepts} concepts)`);
