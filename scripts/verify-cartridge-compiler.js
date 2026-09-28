#!/usr/bin/env node

import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { compileCartridge, compileCartridgeBank } from '../lib/cartridge-compiler.js';
import { discoverCartridgeEntries } from '../lib/cartridge-discovery.js';
import { conceptHasEvidence } from '../lib/concept-evidence.js';
import { buildCartridgeFromBlueprint } from '../lib/cartridge-blueprint.js';
import { orderedSourceValues, sourceCollectionError, sourceSumMatches } from '../lib/source-collection.js';
import { resolveSourceSelection, validateSourceGrouping } from '../lib/source-selection.js';
import { quantityTaskContextError, resolveQuantityTaskContext } from '../lib/quantity-task-context.js';
import { quantityRelationSpecError, resolveQuantityRelations } from '../lib/quantity-relations.js';
import { auditCartridge } from './i18n/audit.js';

const fixtures = JSON.parse(fs.readFileSync('scripts/fixtures/cartridge-compiler-cases.json', 'utf8'));

function productionEntries() {
  return discoverCartridgeEntries();
}

assert.doesNotThrow(() => compileCartridge(fixtures.valid, { source: 'fixture:valid' }));
assert.doesNotThrow(() => compileCartridge({ ...fixtures.valid, teaching_delivery: 'authored_selection' }));
assert.throws(() => compileCartridge({ ...fixtures.valid, teaching_delivery: 'unchecked_prose' }), /teaching_delivery/);
{
  const expanded = JSON.parse(fs.readFileSync(new URL('../data/cartridges/sec3/s3q02_polynomial_expansion.json', import.meta.url)));
  expanded.concepts[expanded.concept_order[0]].evidence_validations = [
    { type: 'expression_equivalence', expected: '25*z^2-30*z+9', variables: ['z'], required_form: 'expanded' },
  ];
  assert.doesNotThrow(() => compileCartridge(expanded, { source: 'fixture:expanded-expression', strict: true }));
  expanded.concepts[expanded.concept_order[0]].evidence_validations[0].required_form = 'guess_expansion';
  assert.throws(() => compileCartridge(expanded, { strict: true }), /required_form is unsupported/);
}
assert.throws(
  () => compileCartridge(fixtures.valid, { source: 'fixture:strict', strict: true }),
  (error) => error instanceof Error && error.message.includes('cartridge_version must be a non-empty string'),
  'strict authoring contract rejects incomplete cartridges',
);

{
  const geometry = JSON.parse(fs.readFileSync(new URL('../data/cartridges/sec4/s4q17_trapezoid_area.json', import.meta.url)));
  assert.doesNotThrow(() => compileCartridge(geometry, { source: 'fixture:cosine-law-contract' }));
  const invalid = structuredClone(geometry);
  invalid.concepts.finds_bd.misconception_math[0].included_angle_vertex = 'Z';
  assert.throws(() => compileCartridge(invalid, { source: 'fixture:cosine-law-invalid' }), /included_angle_vertex/);
  const ambiguous = structuredClone(geometry);
  ambiguous.concepts.finds_bd.misconception_math[0].side_aliases.AD = ['86 cos 55'];
  assert.throws(() => compileCartridge(ambiguous, { source: 'fixture:cosine-law-alias' }), /ambiguous/);
}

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
// SDD-C1: optional support is not mandatory, but declared support must be
// usable in both locales before the server admits a cartridge.
for (const supportKind of ['clarification', 'recovery']) {
  const withSupport = (value) => {
    const cart = structuredClone(strictBase);
    if (supportKind === 'clarification') cart.conversation_anchors.clarification_responses = { term: value };
    else cart.concepts.start.recovery_scaffold = value;
    return cart;
  };
  assert.doesNotThrow(() => compileCartridge(withSupport({ en: 'A useful explanation.', fr: 'Une explication utile.' }), { strict: true }));
  for (const malformed of ['bare text', { en: 'Explanation.' }, { en: 'Explanation.', fr: '' }, { en: 'TODO', fr: 'À compléter.' }]) {
    assert.throws(() => compileCartridge(withSupport(malformed), { strict: true }),
      /clarification_responses|recovery_scaffold/, `${supportKind}: malformed declared teaching support was admitted`);
  }
}
const malformedClarificationMap = structuredClone(strictBase);
malformedClarificationMap.conversation_anchors.clarification_responses = [];
assert.throws(() => compileCartridge(malformedClarificationMap, { strict: true }), /clarification_responses/);
const malformedClarificationTriggers = structuredClone(strictBase);
malformedClarificationTriggers.conversation_anchors.clarification_responses = {
  scale: { en: 'Scale explanation.', fr: 'Explication d’échelle.', trigger_phrases: { en: ['more water'] } },
};
assert.throws(() => compileCartridge(malformedClarificationTriggers, { strict: true }), /trigger_phrases\.fr/,
  'trigger phrases require both supported locales');
const withTermTriggers = structuredClone(strictBase);
withTermTriggers.conversation_anchors.clarification_responses = {
  scale: { en: 'Compare rate and time.', fr: 'Compare le taux et le temps.',
    trigger_terms: {
      en: [{ all_of: ['rate'], one_of_each: [['time', 'duration']] }],
      fr: [{ all_of: ['taux'], one_of_each: [['temps', 'durée']] }],
    } },
};
assert.doesNotThrow(() => compileCartridge(withTermTriggers, { strict: true }),
  'bilingual clarification term patterns are valid authored metadata');
const malformedTerms = structuredClone(withTermTriggers);
malformedTerms.conversation_anchors.clarification_responses.scale.trigger_terms.fr[0].one_of_each = [[]];
assert.throws(() => compileCartridge(malformedTerms, { strict: true }), /trigger_terms\.fr\[0\]\.one_of_each\[0\]/,
  'empty French trigger alternatives must be rejected');
const missingTermsLocale = structuredClone(withTermTriggers);
delete missingTermsLocale.conversation_anchors.clarification_responses.scale.trigger_terms.fr;
assert.throws(() => compileCartridge(missingTermsLocale, { strict: true }), /trigger_terms\.fr/,
  'term patterns require both supported locales');
const tankClarifications = JSON.parse(fs.readFileSync(new URL('../data/cartridges/sec3/s3q15_water_tank.json', import.meta.url)));
assert.deepEqual(auditCartridge(tankClarifications), [], 'S3Q15 bilingual replies plus trigger metadata are shape-clean');
const missingFrenchReply = structuredClone(tankClarifications);
missingFrenchReply.conversation_anchors.clarification_responses.rate_vs_total.fr = '';
assert.match(auditCartridge(missingFrenchReply).join('\n'), /rate_vs_total: missing fr/,
  'audit still rejects a missing French clarification reply');
const missingFrenchVariant = structuredClone(tankClarifications);
missingFrenchVariant.conversation_anchors.clarification_responses.rate_vs_total.variants = [{ en: 'Rate explanation.', fr: '' }];
assert.match(auditCartridge(missingFrenchVariant).join('\n'), /rate_vs_total\.variants\[0\]: missing fr/,
  'audit rejects a missing French clarification variant');
if (process.argv.includes('--clarification-only')) {
  console.log('CLARIFICATION METADATA: GREEN (bilingual replies, variants, trigger terms and rejection cases)');
  process.exit(0);
}
assert.doesNotThrow(() => compileCartridge(strictBase, { strict: true }), 'do not require a custom scaffold for every concept');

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

function sourceCollectionFixture(values, sourceText, overrides = {}) {
  const cart = structuredClone(strictBase);
  cart.problem_text = { en: sourceText, fr: sourceText };
  cart.concepts.start.numeric_validation = { expected: values.reduce((sum, value) => sum + value, 0), tolerance: 0 };
  cart.concepts.start.source_collection = {
    operation: 'sum', source_field: 'problem_text', values, ...overrides,
  };
  return cart;
}

const orderedCollection = sourceCollectionFixture([7, -2.5, 14], 'Given 7, -2.5, and 14.', {
  source_field: 'problem_text',
});
const contextClaim = { aliases: ['ordered values'], expected: 18.5,
  task_context: { source_concept: 'start', view: 'whole_ordered_collection' } };
assert.equal(quantityTaskContextError(orderedCollection, { aliases: ['total'], expected: 18.5 }), null);
assert.deepEqual(resolveQuantityTaskContext(orderedCollection, contextClaim), {
  source_concept: 'start', view: 'whole_ordered_collection',
  sourceCollectionSha256: createHash('sha256').update(JSON.stringify([7, -2.5, 14])).digest('hex'),
  sourceDeclarationSha256: createHash('sha256').update(JSON.stringify({
    declaration: orderedCollection.concepts.start.source_collection,
    text: orderedCollection.problem_text,
  })).digest('hex'),
});
const arbitraryContextCart = structuredClone(orderedCollection);
arbitraryContextCart.concepts.arbitrary_source_42 = arbitraryContextCart.concepts.start;
delete arbitraryContextCart.concepts.start;
arbitraryContextCart.concept_order = ['arbitrary_source_42'];
const arbitraryContextClaim = { aliases: ['ordered values'], expected: 18.5,
  task_context: { source_concept: 'arbitrary_source_42', view: 'whole_ordered_collection' } };
assert.doesNotThrow(() => compileCartridge(arbitraryContextCart, { strict: false }));
assert.doesNotThrow(() => compileCartridge(arbitraryContextCart, { strict: true }));
assert.equal(resolveQuantityTaskContext(arbitraryContextCart, arbitraryContextClaim).source_concept, 'arbitrary_source_42');
for (const [name, context, expected] of [
  ['unknown concept', { source_concept: 'does_not_exist', view: 'whole_ordered_collection' }, /missing concept/],
  ['missing source', { source_concept: 'start', view: 'whole_ordered_collection' }, /source concept start/],
  ['unknown field', { source_concept: 'start', view: 'whole_ordered_collection', extra: true }, /unknown field/],
  ['unknown view', { source_concept: 'start', view: 'subset' }, /view/],
  ['missing fields', {}, /source_concept/],
]) {
  const invalid = structuredClone(orderedCollection);
  if (name === 'missing source') delete invalid.concepts.start.source_collection;
  const claim = { aliases: ['values'], expected: 18.5, task_context: context };
  assert.match(quantityTaskContextError(invalid, claim), expected, name);
  assert.equal(resolveQuantityTaskContext(invalid, claim), null, `${name}: invalid context resolved`);
  for (const strict of [false, true]) {
    const candidate = structuredClone(invalid);
    candidate.concepts.start.evidence_validations = [{ type: 'quantity_claims', claims: [claim] }];
    delete candidate.concepts.start.numeric_validation;
    assert.throws(() => compileCartridge(candidate, { source: `fixture:task-context-${name}`, strict }), /task_context/,
      `${name}: malformed context admitted in ${strict ? 'strict' : 'nonstrict'} mode`);
  }
}
const changedContextSource = sourceCollectionFixture([7, -2.5, 15], 'Given 7, -2.5, and 15.');
for (const strict of [false, true]) {
  const ambiguous = structuredClone(orderedCollection);
  delete ambiguous.concepts.start.numeric_validation;
  delete ambiguous.concepts.start.source_collection;
  ambiguous.concepts.start.evidence_validations = [{ type: 'quantity_claims', claims: [
    { aliases: ['Reading', 'repère'], expected: 4 }, { aliases: [' reading '], expected: 7 },
  ] }];
  assert.throws(() => compileCartridge(ambiguous, { strict }), /alias.*multiple quantities/);
  ambiguous.concepts.start.evidence_validations[0].claims[1].aliases = ['other reading', 'autre repère'];
  assert.doesNotThrow(() => compileCartridge(ambiguous, { strict }));
}
changedContextSource.concepts.start.numeric_validation.expected = 19.5;
const changedContext = resolveQuantityTaskContext(changedContextSource, contextClaim);
assert.notEqual(changedContext.sourceCollectionSha256,
  resolveQuantityTaskContext(orderedCollection, contextClaim).sourceCollectionSha256,
  'changed source collection must produce a changed fingerprint');
assert.doesNotThrow(() => compileCartridge(orderedCollection, { source: 'fixture:source-collection', strict: false }));
assert.deepEqual(orderedSourceValues(orderedCollection, orderedCollection.concepts.start), [7, -2.5, 14]);
const frenchDecimalComma = sourceCollectionFixture([7, -2.5, 14], 'Données : 7, -2,5 et 14.');
frenchDecimalComma.problem_text.en = 'Given 7, -2.5, and 14.';
assert.doesNotThrow(() => compileCartridge(frenchDecimalComma, { source: 'fixture:source-collection-decimal-comma', strict: false }));
const decimalRoundoff = sourceCollectionFixture([0.1, 0.2], 'Given 0.1 + 0.2.');
decimalRoundoff.problem_text.fr = 'Données : 0,1 + 0,2.';
assert.doesNotThrow(
  () => compileCartridge(decimalRoundoff, { source: 'fixture:source-collection-decimal-roundoff', strict: false }),
  'machine floating-point roundoff must not reject an authored decimal total',
);
assert.equal(sourceSumMatches([0.1, 0.2], 0.3), true, 'decimal roundoff is allowed by the shared sum predicate');
assert.equal(sourceSumMatches([0.1, 0.2], 0.3001), false, 'materially wrong decimal totals remain rejected');
assert.equal(sourceSumMatches([0.1, Number.NaN], 0.1), false, 'non-finite source values are rejected by the shared sum predicate');
assert.equal(sourceSumMatches([1e-16, 0], 0), false, 'tiny nonzero sums are not rounded to zero');

const selectionValues = [7, -2.5, 7, 0.25, 10];
assert.deepEqual(resolveSourceSelection(selectionValues, { kind: 'positions', start: 1, end: 4 }), [1, 2, 3]);
assert.deepEqual(resolveSourceSelection(selectionValues, { kind: 'value', value: 7 }), [0, 2]);
assert.deepEqual(resolveSourceSelection(selectionValues, { kind: 'interval', lower: -2.5, upper: 7 }), [0, 1, 2, 3]);
assert.deepEqual(resolveSourceSelection(selectionValues, { kind: 'interval', lower: -2.5, upper: 7, lower_inclusive: false, upper_inclusive: false }), [3]);
assert.equal(resolveSourceSelection(selectionValues, { kind: 'positions', start: 0, end: 0 }), null);
assert.equal(resolveSourceSelection(selectionValues, { kind: 'value', value: Infinity }), null);
assert.equal(resolveSourceSelection([1, Number.NaN], { kind: 'value', value: 1 }), null);
assert.equal(resolveSourceSelection(selectionValues, { kind: 'value', value: 7, extra: true }), null);
assert.equal(resolveSourceSelection(selectionValues, { kind: 'interval', lower: 8, upper: 7 }), null);
assert.deepEqual(resolveSourceSelection(selectionValues, { kind: 'interval', lower: 7, upper: 7, lower_inclusive: false }), []);
assert.deepEqual(validateSourceGrouping(selectionValues, [
  { selector: { kind: 'value', value: 7 }, claimed_values: [7, 7] },
  { selector: { kind: 'positions', start: 1, end: 2 } },
  { selector: { kind: 'positions', start: 3, end: 5 } },
], 'partition'), {
  ok: true,
  groups: [
    { indices: [0, 2], values: [7, 7] },
    { indices: [1], values: [-2.5] },
    { indices: [3, 4], values: [0.25, 10] },
  ],
  issues: [],
});
assert.equal(validateSourceGrouping(selectionValues, [{ selector: { kind: 'value', value: 99 } }]).ok, false);
assert.equal(validateSourceGrouping(selectionValues, [{ selector: { kind: 'value', value: 7 }, claimed_values: [7] }]).issues[0].code, 'incorrect_group_membership');
const extraMembership = validateSourceGrouping(selectionValues, [{ selector: { kind: 'value', value: 7 }, claimed_values: [7, 7, 8] }]);
assert.deepEqual(extraMembership.issues[0].unexpected_values, [8]);
assert.equal(validateSourceGrouping(selectionValues, [{ selector: { kind: 'value', value: 7 }, claimed_values: [-7, 7] }]).issues[0].code, 'incorrect_group_membership');
assert.equal(validateSourceGrouping(selectionValues, [
  { selector: { kind: 'positions', start: 0, end: 2 } },
  { selector: { kind: 'positions', start: 1, end: 3 } },
]).issues[0].code, 'overlapping_groups');
assert.equal(validateSourceGrouping(selectionValues, [{ selector: { kind: 'positions', start: 0, end: 4 } }], 'partition').issues[0].code, 'incomplete_partition');
assert.equal(validateSourceGrouping(selectionValues, [{ selector: { kind: 'positions', start: 0, end: 1 } }], 'partial').ok, true);
assert.equal(validateSourceGrouping(selectionValues, [{ selector: { kind: 'interval', lower: 7, upper: 7, lower_inclusive: false } }]).issues[0].code, 'invalid_grouping');
assert.equal(validateSourceGrouping(selectionValues, [{ selector: { kind: 'positions', start: 0, end: 1 }, extra: true }]).issues[0].code, 'invalid_grouping');
const unicodeMinus = sourceCollectionFixture([7, -2.5, 14], 'Given 7, −2.5, and 14.');
unicodeMinus.problem_text.fr = 'Données : 7, −2,5 et 14.';
assert.doesNotThrow(
  () => compileCartridge(unicodeMinus, { source: 'fixture:source-collection-unicode-minus', strict: false }),
  'Unicode minus must retain the authored negative sign',
);
const nearNegativeMismatch = structuredClone(orderedCollection);
nearNegativeMismatch.concepts.start.source_collection.values = [7, -2.500000000000001, 14];
assert.throws(
  () => compileCartridge(nearNegativeMismatch, { source: 'fixture:source-collection-near-negative-mismatch', strict: false }),
  /contiguous numerical sequence/,
  'source identity must reject a near-but-different negative value',
);
const overflowingCollection = sourceCollectionFixture([Number.MAX_VALUE, Number.MAX_VALUE], 'Given 1.7976931348623157e308 and 1.7976931348623157e308.');
overflowingCollection.concepts.start.numeric_validation.expected = 1;
assert.throws(
  () => compileCartridge(overflowingCollection, { source: 'fixture:source-collection-overflow', strict: false }),
  /finite aggregate/,
  'non-finite source collection aggregates must be rejected explicitly',
);
const diagramCollection = sourceCollectionFixture([2, 3.5], 'Problem text has no bound values.');
diagramCollection.diagram = { description: { en: 'Diagram labels 2, 3.5.', fr: 'Étiquettes : 2, 3,5.' } };
diagramCollection.concepts.start.source_collection = { operation: 'sum', source_field: 'diagram.description', values: [2, 3.5] };
assert.doesNotThrow(() => compileCartridge(diagramCollection, { source: 'fixture:source-collection-diagram', strict: false }));
assert.equal(sourceCollectionError(strictBase, strictBase.concepts.start), null);
for (const [name, mutate, expected] of [
  ['missing', cart => { cart.problem_text.en = 'Given 7 and 14.'; }, 'contiguous numerical sequence'],
  ['reordered', cart => { cart.problem_text.fr = 'Données : 14, 7, -2,5.'; }, 'contiguous numerical sequence'],
  ['ambiguous', cart => { cart.problem_text.en = '7, -2.5, 14; repeat 7, -2.5, 14.'; }, 'more than one'],
  ['unsupported-operation', cart => { cart.concepts.start.source_collection.operation = 'product'; }, 'operation'],
  ['unsupported-field', cart => { cart.concepts.start.source_collection.source_field = 'answer'; }, 'source_field'],
  ['unknown-field', cart => { cart.concepts.start.source_collection.extra = true; }, 'unknown field'],
  ['inconsistent-total', cart => { cart.concepts.start.numeric_validation.expected = 99; }, 'must match'],
  ['missing-source', cart => { delete cart.problem_text; }, 'source text'],
]) {
  const invalid = structuredClone(orderedCollection);
  mutate(invalid);
  assert.throws(() => compileCartridge(invalid, { source: `fixture:source-collection-${name}`, strict: false }), new RegExp(expected));
  assert.equal(orderedSourceValues(invalid, invalid.concepts.start), null);
}
const multipleContracts = structuredClone(orderedCollection);
multipleContracts.concepts.start.evidence_validations = [{ type: 'quantity_claims', claims: [{ aliases: ['total'], expected: 18.5 }] }];
assert.throws(() => compileCartridge(multipleContracts, { source: 'fixture:source-collection-multiple-contracts', strict: false }), /exactly one numeric result contract/);
const multipleClaims = structuredClone(orderedCollection);
multipleClaims.concepts.start.numeric_validation = undefined;
multipleClaims.concepts.start.evidence_validations = [{ type: 'quantity_claims', claims: [
  { aliases: ['first'], expected: 7 }, { aliases: ['total'], expected: 18.5 },
] }];
assert.throws(() => compileCartridge(multipleClaims, { source: 'fixture:source-collection-multiple-claims', strict: false }), /exactly one result claim/);
const malformedEvidenceValidations = structuredClone(orderedCollection);
malformedEvidenceValidations.concepts.start.evidence_validations = { type: 'quantity_claims' };
assert.throws(
  () => compileCartridge(malformedEvidenceValidations, { source: 'fixture:source-collection-malformed-evidence', strict: false }),
  /evidence_validations must be an array/,
  'malformed evidence_validations must produce a validation error instead of throwing from the accessor',
);
assert.equal(orderedSourceValues(malformedEvidenceValidations, malformedEvidenceValidations.concepts.start), null);

const blueprintWithCollection = buildCartridgeFromBlueprint({
  blueprint_version: 1,
  question_id: 's5q01_source_collection_blueprint',
  question_type: 'arithmetic',
  title: { en: 'Collection', fr: 'Collection' },
  problem: { en: 'Use 2, -1.5, and 4.', fr: 'Utilise 2, -1,5 et 4.' },
  strategy: { en: 'Add them.', fr: 'Additionne-les.' },
  final_answer: '4.5',
  solution_path: [{ en: '2 + (-1.5) + 4 = 4.5.', fr: '2 + (-1,5) + 4 = 4,5.' }],
  intro_hook: { en: 'What do you notice?', fr: 'Que remarques-tu?' },
  leakage_patterns: { en: ['answer is 4.5'], fr: ['réponse 4,5'] },
  steps: [{
    id: 'adds_values', description: { en: 'adds values', fr: 'additionne les valeurs' },
    // The compiler requires an executable evidence sample. Include the
    // declared result so the canonical numeric validator can evaluate it;
    // the source_collection contract still owns the operand provenance.
    evidence: { en: ['2 + (-1.5) + 4 = 4.5'], fr: ['La somme de 2, -1,5 et 4 est 4,5.'] },
    explanation: { en: 'Add the values.', fr: 'Additionne les valeurs.' },
    numeric_validation: { expected: 4.5, tolerance: 0 },
    source_collection: { operation: 'sum', source_field: 'problem_text', values: [2, -1.5, 4] },
  }],
}, { source: 'fixture:blueprint-source-collection' });
assert.deepEqual(blueprintWithCollection.concepts.adds_values.source_collection.values, [2, -1.5, 4]);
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
for (const requiredForm of ['zero_side', 'expanded', 'isolated_variable']) {
  const requiredEquation = structuredClone(equationNode);
  requiredEquation.evidence_validations[0].required_form = requiredForm;
  assert.doesNotThrow(() => compileCartridge({ ...strictBase, concepts: { start: requiredEquation } }, { strict: true }));
}
const unsupportedEquationForm = structuredClone(equationNode);
unsupportedEquationForm.evidence_validations[0].required_form = 'anything_equivalent';
assert.throws(() => compileCartridge({ ...strictBase, concepts: { start: unsupportedEquationForm } }, { strict: true }), /required_form is unsupported/);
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
const ambiguousQuantities = structuredClone(quantityNode);
ambiguousQuantities.evidence_validations[0].claims = [
  { aliases: ['length', 'side'], expected: 9 },
  { aliases: ['width', ' SIDE '], expected: 9 },
];
assert.throws(() => compileCartridge({ ...strictBase, concepts: { start: ambiguousQuantities } }, { strict: true }),
  /alias.*multiple quantities/, 'one label must not prove two distinct components');
const relationClaims = [
  { aliases: ['alpha'], expected: -2.5 },
  { aliases: ['beta'], expected: 0.2 },
  { aliases: ['gamma'], expected: -2.3, tolerance: 0 },
];
const relationSpec = { type: 'quantity_claims', claims: relationClaims,
  relations: [{ operator: 'add', operands: [0, 1], result: 2 }] };
assert.equal(quantityRelationSpecError(relationSpec), null, 'bounded quantity relation accepts signed decimal arithmetic');
assert.deepEqual(resolveQuantityRelations(relationSpec), [{ operator: 'add', operandIndices: [0, 1], resultIndex: 2,
  operands: [-2.5, 0.2], result: -2.3, tolerance: 0 }]);
for (const [name, mutate, expected] of [
  ['unknown field', spec => { spec.relations[0].extra = true; }, /unknown field/],
  ['invalid reference', spec => { spec.relations[0].operands = [0, 9]; }, /out-of-range/],
  ['repeated index', spec => { spec.relations[0].result = 0; }, /distinct/],
  ['wrong math', spec => { spec.claims[2].expected = 2.3; }, /inconsistent/],
]) {
  const invalid = structuredClone(relationSpec);
  mutate(invalid);
  assert.match(quantityRelationSpecError(invalid), expected, `${name}: relation helper rejects malformed declaration`);
  assert.deepEqual(resolveQuantityRelations(invalid), [], `${name}: invalid relation does not resolve`);
  for (const strict of [false, true]) {
    const candidate = structuredClone(strictBase);
    candidate.concepts.start.evidence_validations = [invalid];
    assert.throws(() => compileCartridge(candidate, { strict }), /quantity_claims.*relations|relation/, `${name}: compiler rejects in ${strict ? 'strict' : 'nonstrict'} mode`);
  }
}
const divideByZero = structuredClone(relationSpec);
divideByZero.relations[0] = { operator: 'divide', operands: [0, 1], result: 2 };
divideByZero.claims[1].expected = 0;
assert.match(quantityRelationSpecError(divideByZero), /divide by zero/);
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
