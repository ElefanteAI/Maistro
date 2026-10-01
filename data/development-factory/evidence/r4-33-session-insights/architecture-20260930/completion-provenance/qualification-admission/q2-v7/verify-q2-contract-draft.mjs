import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { compileCartridge, compileCartridgeBank, problemContractV7Error, normalizeProblemContractV7 } from '../../../../../../../../lib/cartridge-compiler.js';
import { discoverCartridgeEntries } from '../../../../../../../../lib/cartridge-discovery.js';
import { readPath, TRANSLATABLE_FIELDS, NON_TRANSLATABLE_CONTRACTS } from '../../../../../../../../scripts/i18n/lib.js';
import { matchedAuthoredClarifications } from '../../../../../../../../lib/tutor-prompt.js';
import { assessSolutionRouteTurn, boundSolutionPathEntries } from '../../../../../../../../lib/solution-completion.js';
import { sourceGroundedConcernCandidate } from '../../../../../../../../lib/authored-teaching-selection.js';

const here = new URL('.', import.meta.url);
const draft = JSON.parse(fs.readFileSync(new URL('q2-contract-draft.json', here), 'utf8'));
const source = JSON.parse(fs.readFileSync(new URL('../../../../../../../../data/cartridges/sec3/s3q02_polynomial_expansion.json', here), 'utf8'));
assert.equal(problemContractV7Error(draft), null, 'six-section author contract validates');
const legacySource = structuredClone(source);
delete legacySource.problem_contract;
assert.equal(normalizeProblemContractV7(legacySource), legacySource, 'legacy source without explicit author contract remains untouched');

const authored = { ...source, problem_contract: draft };
const normalized = normalizeProblemContractV7(authored, 'problem-contract-draft');
assert.equal(normalized.cartridge_version, '7.0.0');
assert.equal(normalized.final_answer, 'B');
assert.equal(normalized.problem_text.en.includes('D) 144x⁴ − 264x³ + 169x² + 44x + 4'), true);
assert.equal(normalized.solution_routes.length, 1);
assert.equal(normalized.solution_routes[0].evidence_requirements[0].expected, draft.mathematical_problem.expanded_result);
assert.equal(normalized.math_relationships.find(item => item.id === 'first_square').output, '16*x^2-8*x+1');
assert.deepEqual(new Set(normalized.solution_routes[0].relationships.map(item => item.id)), new Set(draft.mathematical_problem.relationships.map(item => item.id)));
assert.equal(normalized.solution_routes[0].relationships.find(item => item.id === 'product_first').origin, 'authored_extension');
assert.equal(normalized.solution_routes[0].evidence_requirements[0].teaching_prompt.en, draft.assessment.help.en);
assert.equal(normalized.conversation_anchors.clarification_responses.support_01.trigger_phrases.en.length, 2);
assert.equal(normalized.concepts.expands_first_square.evidence_validations[0].expected, '16*x^2-8*x+1');
assert.equal(normalized.concepts.expands_second_square.evidence_validations[0].expected, '9*x^2-12*x+4');
assert.equal(normalized.concepts.multiplies_binomials.evidence_validations[0].expected, '12*x^2-11*x+2');
const connectedPath = boundSolutionPathEntries(normalized, 'collects_like_terms', 'en');
assert.deepEqual(connectedPath[0].source_ids, ['solution_path.2', 'solution_path.3']);
assert.ok(connectedPath[0].text.indexOf('Each of the three terms') < connectedPath[0].text.indexOf('Add coefficients only within the same power'));
const inferredPathContract = structuredClone(draft);
delete inferredPathContract.learning_objectives.observations.find(item => item.concept_id === 'collects_like_terms').support_transformation_ids;
const inferredPath = boundSolutionPathEntries(normalizeProblemContractV7({ ...source, problem_contract: inferredPathContract }), 'collects_like_terms', 'en');
assert.deepEqual(inferredPath[0].source_ids, ['solution_path.3'], 'preceding teaching support is never inferred when not authored');
const invalidPathContract = structuredClone(draft);
invalidPathContract.learning_objectives.observations.find(item => item.concept_id === 'collects_like_terms').support_transformation_ids = ['product_first', 'full_source'];
assert.match(problemContractV7Error(invalidPathContract), /must reference official source transformations/);
const reversedPathContract = structuredClone(draft);
reversedPathContract.learning_objectives.observations.find(item => item.concept_id === 'collects_like_terms').support_transformation_ids = ['full_source', 'multiply_trinomials'];
assert.match(problemContractV7Error(reversedPathContract), /must end with the observation transformation_id/);
assert.doesNotThrow(() => compileCartridge(authored, { source: 'q2-contract-draft', strict: true }));
assert.equal(NON_TRANSLATABLE_CONTRACTS.find(item => item.field === 'problem_contract').validate(authored), null);

for (const [message, id] of [
  ['Why can U²V² be rewritten as (UV)²?', 'support_01'],
  ['How do the two methods compare?', 'support_02'],
  ['Does one numerical value prove the polynomials are identical?', 'support_03'],
]) {
  assert.deepEqual(matchedAuthoredClarifications(normalized, message, 'en').map(item => item.topic), [id], `${message} selects its authored support`);
}
for (const [message, id] of [
  ['Pourquoi peut-on réécrire U²V² sous la forme (UV)² ?', 'support_01'],
  ['Comment comparer les deux méthodes ?', 'support_02'],
  ['Tester x = 2 prouve-t-il l’identité ?', 'support_03'],
]) {
  assert.deepEqual(matchedAuthoredClarifications(normalized, message, 'fr').map(item => item.topic), [id], `${message} selects its French authored support`);
}
for (const message of ['Why is the middle term negative?', 'How do negative signs work?', 'Can you explain the sign of the constant?']) {
  assert.deepEqual(matchedAuthoredClarifications(normalized, message, 'en'), [], `${message} does not select an unrelated support`);
}

for (const message of [
  '(4x-1)^2 = (4x-1)(3x-2)',
  '(16x^2-8x+1)^2 = (12x^2-11x+2)^2',
]) {
  const assessment = assessSolutionRouteTurn(normalized, message, [], 'en', 1);
  const contradiction = assessment.claims.find(claim => claim.assessment === 'contradicted'
    && ['whole_result', 'relationship'].includes(claim.ownership) && claim.provenance === 'independent');
  assert.ok(contradiction, `${message} is independently contradicted`);
  const correction = sourceGroundedConcernCandidate({
    cart: normalized, session: { history: [{ role: 'user', content: message }], analytics: { events: [] } },
    activeStepId: null, studentMessage: message, locale: 'en', mathAssessment: assessment,
  });
  assert.ok(correction, `${message} reaches guarded authored correction`);
  assert.match(correction.id, /^solution_routes\.verified_result\.expression_mismatch\.0$/);
  assert.equal(correction.assessmentClaimId, contradiction.id);
}

for (const field of TRANSLATABLE_FIELDS.filter(field => field.startsWith('problem_contract.'))) {
  for (const { value, breadcrumb } of readPath(authored, field)) {
    assert.equal(typeof value?.en, 'string', `${breadcrumb}.en is present`);
    assert.equal(typeof value?.fr, 'string', `${breadcrumb}.fr is present`);
  }
}

const rawEntries = JSON.parse(fs.readFileSync(new URL('../../../../../../../../data/cartridges/sec3/s3q02_polynomial_expansion.json', here), 'utf8'));
assert.equal(rawEntries.question_id, 's3q02');
const legacyBank = structuredClone(source);
delete legacyBank.problem_contract;
assert.doesNotThrow(() => compileCartridgeBank([{ cartridge: legacyBank, source: 'legacy-q2' }], { strict: true }));
const serverSource = fs.readFileSync(new URL('../../../../../../../../server.js', here), 'utf8');
assert.match(serverSource, /const compiledCartridges = compileCartridgeBank\(entries\);[\s\S]*?for \(const \[index, entry\] of entries\.entries\(\)\)[\s\S]*?const cartridge = compiledCartridges\[index\];/, 'the live server cache consumes its index-matched normalized compiler result');
const temporaryBank = fs.mkdtempSync(path.join(os.tmpdir(), 'maestro-q2-v7-contract-'));
try {
  fs.mkdirSync(path.join(temporaryBank, 'sec3'));
  fs.writeFileSync(path.join(temporaryBank, 'sec3', 's3q02.json'), JSON.stringify(authored));
  const discovered = discoverCartridgeEntries(temporaryBank)[0].cartridge;
  assert.equal(discovered.solution_routes[0].evidence_requirements[0].expected, draft.mathematical_problem.expanded_result);
  assert.equal(discovered.solution_routes[0].relationships.find(item => item.id === 'product_first').origin, 'authored_extension');
} finally {
  fs.rmSync(temporaryBank, { recursive: true, force: true });
}

const heldOut = structuredClone(authored);
heldOut.question_id = 'heldout-q9';
delete heldOut.final_answer;
delete heldOut.solution_routes;
heldOut.problem_contract.identity_source.question_id = 'heldout-q9';
heldOut.problem_contract.mathematical_problem = {
  source_expression: '(2*x+1)^2*(x-3)^2',
  expanded_result: '4*x^4-20*x^3+13*x^2+30*x+9',
  variables: ['x'], equivalence_contract: 'polynomial_equivalence', required_form: 'expanded',
  matching_choice_id: 'choice-z',
  displayed_problem: { en: 'Expand the expression.', fr: 'Développe l’expression.' },
  choices: [
    { id: 'choice-y', expression: '4*x^4-20*x^3+13*x^2+30*x-9', display: { en: 'Choice Y', fr: 'Choix Y' } },
    { id: 'choice-z', expression: '4*x^4-20*x^3+13*x^2+30*x+9', display: { en: 'Choice Z', fr: 'Choix Z' } },
  ],
  relationships: [{ id: 'whole_result', role: 'source_result', input: '(2*x+1)^2*(x-3)^2', output: '4*x^4-20*x^3+13*x^2+30*x+9', source_reference: 'held-out synthetic contract', origin: 'source_solution', variables: ['x'] }],
};
heldOut.problem_contract.learning_objectives.observations = [];
heldOut.problem_contract.transformations.items = [{
  id: 'whole_result', relationship_id: 'whole_result', origin: 'source_solution',
  before: { en: '(2x+1)²(x−3)²', fr: '(2x+1)²(x−3)²' },
  after: { en: '4x⁴−20x³+13x²+30x+9', fr: '4x⁴−20x³+13x²+30x+9' },
  justification: { en: 'Expand and collect like terms.', fr: 'Développe et regroupe les termes semblables.' },
  help: { en: 'Collect terms with matching powers.', fr: 'Regroupe les termes de mêmes puissances.' },
}];
const heldOutNormalized = normalizeProblemContractV7(heldOut, 'held-out');
assert.equal(heldOutNormalized.question_id, 'heldout-q9');
assert.equal(heldOutNormalized.final_answer, 'choice-z');
assert.equal(heldOutNormalized.solution_routes[0].evidence_requirements[0].expected, '4*x^4-20*x^3+13*x^2+30*x+9');
console.log('Q2 contract draft: PASS (six sections, derived engine view, bilingual leaves, legacy passthrough)');
