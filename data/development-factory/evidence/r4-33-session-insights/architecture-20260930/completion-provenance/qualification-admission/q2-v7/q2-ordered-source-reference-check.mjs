#!/usr/bin/env node
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import {
  buildProblemContractReferenceCatalog,
  parseAuthoredTeachingReferences,
  parseAuthoredTeachingSelection,
  selectAuthoredTeachingReferences,
  usesOrderedProblemContractReferences,
} from '../../../../../../../../lib/authored-teaching-selection.js';

const cart = JSON.parse(await readFile('data/cartridges/sec3/s3q02_polynomial_expansion.json', 'utf8'));
const session = {
  conceptStates: Object.fromEntries(cart.concept_order.map(id => [id, 'BLOCKED'])),
  analytics: { events: [] },
  history: [],
};
const message = 'Can the product-first identity explain why my expansion and the booklet route are equivalent?';
assert.equal(usesOrderedProblemContractReferences(cart), true);
const catalog = buildProblemContractReferenceCatalog({ cart, session, studentMessage: message, locale: 'en', mathAssessment: { claims: [] } });
const byId = new Map(catalog.map(item => [item.id, item]));
const choiceCatalog = buildProblemContractReferenceCatalog({ cart, session,
  studentMessage: 'Compare all coefficients in the displayed choices.', locale: 'en', mathAssessment: { claims: [] } });
assert.equal(choiceCatalog.some(item => item.id.includes('matching_choice') || item.role === 'choice_match'), false,
  'task/result choice material must not enter the explanation catalog');
const first = 'problem_contract.learner_questions.support_01.source_fact';
const spine = 'problem_contract.learner_questions.support_02.source_fact';
const composed = parseAuthoredTeachingReferences(JSON.stringify({ source_ids: [first, spine] }), catalog);
assert.deepEqual(composed.map(item => item.id), [first, spine]);
const selected = selectAuthoredTeachingReferences({ output: JSON.stringify({ source_ids: [first, spine] }), catalog, cart, session, studentMessage: message, locale: 'en' });
assert.equal(selected.allowed, true, selected.reason);
assert.equal(selected.text, `${byId.get(first).text}\n\n${byId.get(spine).text}`);
assert.deepEqual(selected.source_ids, [first, spine]);

assert.equal(parseAuthoredTeachingReferences('{"source_ids":[]}', catalog), null);
assert.equal(parseAuthoredTeachingReferences(JSON.stringify({ source_ids: [first, first] }), catalog), null);
assert.equal(parseAuthoredTeachingReferences(JSON.stringify({ source_ids: ['invented.source'] }), catalog), null);
assert.equal(parseAuthoredTeachingReferences(JSON.stringify({ source_ids: [first], extra: true }), catalog), null);
assert.equal(parseAuthoredTeachingReferences(JSON.stringify({ source_ids: [first, spine, first, spine, first] }), catalog), null);

const transformIds = catalog.filter(item => item.kind === 'source_solution_transformation_explanation');
assert.ok(transformIds.length >= 2);
const orderedPair = transformIds.slice(0, 2);
assert.ok(parseAuthoredTeachingReferences(JSON.stringify({ source_ids: orderedPair.map(item => item.id) }), catalog));
assert.equal(parseAuthoredTeachingReferences(JSON.stringify({ source_ids: orderedPair.slice().reverse().map(item => item.id) }), catalog), null);
assert.equal(catalog.some(item => item.id.includes('product_first') || item.referenceOrigin === 'authored_extension'), false);

const renamed = { ...cart, question_id: 'renamed-and-unrelated' };
assert.ok(buildProblemContractReferenceCatalog({ cart: renamed, session, studentMessage: message, locale: 'fr' }).length > 0);
for (const item of cart.problem_contract.learner_questions.items) {
  assert.equal(typeof item.source_fact.en, 'string');
  assert.equal(typeof item.source_fact.fr, 'string');
  assert.doesNotMatch(item.source_fact.en, /\b(?:use only|keep verified|do not ask|choose the next)\b/i);
  assert.doesNotMatch(item.source_fact.fr, /\b(?:utilise seulement|conserve les étapes|ne les redemande)\b/i);
}
assert.ok(parseAuthoredTeachingSelection(JSON.stringify({ selection_id: catalog[0].id }), catalog));

const repeatedSession = { ...session, history: [{ role: 'assistant', content: selected.text }] };
const repeatCheck = selectAuthoredTeachingReferences({ output: JSON.stringify({ source_ids: [first, spine] }), catalog, cart, session: repeatedSession, studentMessage: message, locale: 'en' });
assert.equal(repeatCheck.allowed, false);
assert.equal(repeatCheck.reason, 'repeated_composed_reply');
const preMasteryLeak = selectAuthoredTeachingReferences({
  output: JSON.stringify({ source_ids: ['fixture.disclosure'] }),
  catalog: [{ id: 'fixture.disclosure', kind: 'learner_question_source_fact',
    text: cart.problem_contract.assessment.correct_solution.en }],
  cart, session, studentMessage: message, locale: 'en',
});
assert.equal(preMasteryLeak.allowed, false, 'whole composed reply must pass disclosure/math guard');
assert.deepEqual(session.conceptStates, Object.fromEntries(cart.concept_order.map(id => [id, 'BLOCKED'])));

console.log(JSON.stringify({ status: 'focused_check_pass', provider_calls: 0,
  checks: ['exact and bounded reference lookup', 'unknown/duplicate/extra/empty rejection',
    'official transformation order', 'authored extension exclusion', 'renamed id compatibility',
    'choice/result task-role exclusion', 'EN/FR neutral source facts', 'legacy selection_id parser', 'whole-composition repeat guard',
    'no evidence-state mutation'] }, null, 2));
