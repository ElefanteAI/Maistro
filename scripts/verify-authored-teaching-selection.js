import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { compileCartridge } from '../lib/cartridge-compiler.js';
import { discoverCartridgeEntries } from '../lib/cartridge-discovery.js';
import {
  AUTHORED_TEACHING_SELECTION_PROMPT,
  buildAuthoredTeachingCatalog,
  parseAuthoredTeachingSelection,
  renderAuthoredTeachingSelection,
  selectAuthoredTeachingCandidate,
  usesAuthoredTeachingSelection,
} from '../lib/authored-teaching-selection.js';

const load = path => JSON.parse(readFileSync(path, 'utf8'));
const carts = [
  load('data/cartridges/sec3/s3q02_polynomial_expansion.json'),
  load('data/cartridges/sec4/s4q06_sine_law.json'),
  load('data/cartridges/sec4/s4q17_trapezoid_area.json'),
];
let checks = 0;
const check = (name, fn) => { fn(); checks += 1; console.log(`ok ${name}`); };

check('strict selector accepts arbitrary catalog id', () => {
  const catalog = [{ id: 'source.path.7', text: 'Explain this safely.' }];
  assert.deepEqual(parseAuthoredTeachingSelection('{"selection_id":"source.path.7"}', catalog)?.id, 'source.path.7');
});
for (const bad of ['{"selection_id":"forged"}', '{"selection_id":"source.path.7","x":1}', 'Here is the answer: {"selection_id":"source.path.7"}', 'not json']) {
  check(`rejects ${bad.slice(0, 18)}`, () => assert.equal(parseAuthoredTeachingSelection(bad, [{ id: 'source.path.7', text: 'x' }]), null));
}
check('renderer preserves authored text and rejects wrong math', () => {
  const catalog = [{ id: 'source.path.7', text: 'The exact source explanation.' }];
  const result = selectAuthoredTeachingCandidate({ output: '{"selection_id":"source.path.7"}', catalog });
  assert.equal(result.text, catalog[0].text);
  assert.equal(selectAuthoredTeachingCandidate({ output: '{"selection_id":"bad"}', catalog }).allowed, false);
});
check('repeat is rejected without session mutation', () => {
  const session = { history: [{ role: 'assistant', content: 'The exact source explanation.' }] };
  const before = JSON.stringify(session);
  const result = selectAuthoredTeachingCandidate({ output: '{"selection_id":"source.path.7"}', catalog: [{ id: 'source.path.7', text: 'The exact source explanation.' }], session });
  assert.equal(result.allowed, false); assert.equal(JSON.stringify(session), before);
});
for (const [index, cart] of carts.entries()) {
  check(`real cartridge ${index + 1} yields helpful bounded catalog`, () => {
    const catalog = buildAuthoredTeachingCatalog({ cart, activeStepId: Object.keys(cart.concepts)[0], studentMessage: 'I am confused. Please explain this.', maxCandidates: 24 });
    assert.ok(catalog.length > 0 && catalog.length <= 24);
    assert.ok(catalog.every(item => item.id && item.text && item.kind));
  });
}
check('alternative route teaching is included only for a verified learner route', () => {
  const cart = carts[0];
  const routeMessage = 'My shortcut is valid: (12x^2 - 11x + 2)^2';
  const matched = buildAuthoredTeachingCatalog({ cart, activeStepId: 'expands_first_square', studentMessage: routeMessage });
  assert.ok(matched.some(item => item.kind === 'alternative_route_teaching_prompt'));
  assert.ok(matched.some(item => item.kind === 'alternative_route_teaching_explanation'));
  const unrelated = buildAuthoredTeachingCatalog({ cart, activeStepId: 'expands_first_square', studentMessage: 'I am confused.' });
  assert.equal(unrelated.some(item => item.kind.startsWith('alternative_route_')), false);
});
check('renderer returns the unchanged catalog entry', () => {
  const entry = { id: 'route.teaching_prompt', text: 'Keep the valid route.', conceptId: 'step', kind: 'alternative_route_teaching_prompt' };
  assert.strictEqual(renderAuthoredTeachingSelection('{"selection_id":"route.teaching_prompt"}', [entry]), entry);
  assert.throws(() => renderAuthoredTeachingSelection('{"selection_id":"route.fake"}', [entry]));
});
assert.match(AUTHORED_TEACHING_SELECTION_PROMPT, /strict JSON/);
check('direct learner topic outranks unrelated graph work and hypothetical mistakes', () => {
  const catalog = buildAuthoredTeachingCatalog({ cart: carts[2], activeStepId: 'sets_angle_d_sine_law',
    studentMessage: 'Why is AB not the height? Does A lie on DE?' });
  assert.equal(catalog.length, 4);
  assert.ok(catalog.every(item => item.id.startsWith('conversation_anchors.clarification_responses.height')));
  assert.ok(catalog.every(item => item.conceptId === 'finds_height'));
});
check('verified alternative does not offer a compulsory canonical restart', () => {
  const catalog = buildAuthoredTeachingCatalog({ cart: carts[0], activeStepId: 'expands_first_square',
    studentMessage: 'I use (12x² - 11x + 2)² instead. Is that valid?' });
  assert.ok(catalog.length > 0);
  assert.ok(catalog.every(item => item.kind.startsWith('alternative_route_')));
});
check('unobserved misconceptions are not offered as if the student made them', () => {
  const catalog = buildAuthoredTeachingCatalog({ cart: carts[1], activeStepId: 'understands_strategy', studentMessage: 'Please help me begin.' });
  assert.ok(catalog.every(item => item.kind !== 'misconception'));
});
check('alternating another reply cannot reset an already-delivered explanation', () => {
  const cart = carts[2], explanation = cart.conversation_anchors.clarification_responses.height.en;
  const catalog = buildAuthoredTeachingCatalog({ cart, activeStepId: 'sets_angle_d_sine_law', studentMessage: 'Why is AB not the height?',
    session: { history: [{ role: 'assistant', content: explanation }, { role: 'user', content: 'I need another explanation.' }, { role: 'assistant', content: 'Continue your calculation.' }] } });
  assert.equal(catalog.length, 3);
  assert.ok(catalog.every(item => item.kind === 'clarification_variant' && item.text !== explanation));
});
for (const strict of [true, false]) check(`metadata errors fail compilation (strict=${strict})`, () => {
  const cart = structuredClone(carts[2]);
  cart.conversation_anchors.clarification_responses.height.concept_id = 'missing';
  assert.throws(() => compileCartridge(cart, { strict }), /concept_id/);
  cart.conversation_anchors.clarification_responses.height.concept_id = 'finds_height';
  delete cart.conversation_anchors.clarification_responses.height.variants[0].fr;
  assert.throws(() => compileCartridge(cart, { strict }), /variants.*fr/);
});
check('known wrong upstream quantity is addressed before a downstream height calculation', () => {
  const catalog = buildAuthoredTeachingCatalog({ cart:carts[2], activeStepId:'sets_angle_d_sine_law', studentMessage:'BD = 113.5 cm. Can I use that to calculate the height?' });
  assert.equal(catalog.length, 1);
  assert.equal(catalog[0].kind, 'numeric_correction');
  assert.equal(catalog[0].conceptId, 'finds_bd');
  assert.ok(!catalog[0].text.includes('29.25'));
});
check('unknown notation is not a definite numeric mistake', () => {
  const catalog = buildAuthoredTeachingCatalog({cart:carts[2],activeStepId:'sets_angle_d_sine_law',studentMessage:'What does the height mean? I have not calculated BD.'});
  assert.ok(catalog.every(item => item.kind !== 'numeric_correction'));
});
check('all discovered cartridges and a new untagged question use the same delivery contract', () => {
  const bank = discoverCartridgeEntries();
  for (const {cartridge} of bank) {
    assert.equal(usesAuthoredTeachingSelection(cartridge), true, cartridge.question_id);
    const unseen = structuredClone(cartridge);
    delete unseen.teaching_delivery;
    unseen.question_id = 'independent_new_question';
    assert.equal(usesAuthoredTeachingSelection(unseen), true);
    compileCartridge(unseen, {strict:true});
  }
  assert.equal(usesAuthoredTeachingSelection({teaching_delivery:'legacy'}), false);
});
check('untagged authored explanations are exact and remain subject to mathematical guards', () => {
  const cart = structuredClone(carts[1]); delete cart.teaching_delivery;
  cart.question_id = 'independent_new_question';
  cart.conversation_anchors.clarification_responses = {};
  const activeStepId = Object.keys(cart.concepts)[0];
  for(const node of Object.values(cart.concepts)){delete node.recovery_scaffold;node.misconceptions={};}
  const text = 'The sine law pairs each side with its opposite angle.';
  cart.concepts[activeStepId].formula_explanation = {en:text,fr:'La loi des sinus associe chaque côté à son angle opposé.'};
  const good = buildAuthoredTeachingCatalog({cart,activeStepId,studentMessage:'Please explain.'});
  assert.ok(good.some(item=>item.kind==='concept_explanation' && item.text===text));
  cart.concepts[activeStepId].formula_explanation.en = '1 + 1 = 3';
  const bad = buildAuthoredTeachingCatalog({cart,activeStepId,studentMessage:'Please explain.'});
  assert.ok(!bad.some(item=>item.kind==='concept_explanation'));
});
console.log(`AUTHORED TEACHING SELECTION: GREEN (${checks} checks)`);
