import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { compileCartridge } from '../lib/cartridge-compiler.js';
import { discoverCartridgeEntries } from '../lib/cartridge-discovery.js';
import {
  AUTHORED_TEACHING_SELECTION_PROMPT,
  buildAuthoredTeachingCatalog,
  learnerAsksExpansionCheck,
  learnerAsksMethodComparison,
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

check('confident misconception does not hide unused clarification from model selection', () => {
  const cart = load('data/cartridges/sec4/s4q02_correlation_ordering.json');
  const lesson = load('data/benchmarks/bank-recordings/diagnostic-20260920-witness/s4q02_misconception.json');
  const turn = lesson.turns.at(-1);
  const session = {conceptStates: turn.state_before.concept_states, history: lesson.turns.slice(0, -1)
    .flatMap(t => [{role: 'user', content: t.submitted_message}, {role: 'assistant', content: t.tutor_response}])};
  const catalog = buildAuthoredTeachingCatalog({cart, session, activeStepId: 'orders_by_strength', studentMessage: turn.submitted_message});
  assert.ok(catalog.some(item => item.id.endsWith('.positive_vs_negative')));
  assert.ok(!catalog.some(item => item.id.endsWith('.absolute_value')), 'already supplied help is not reinstated');
  const transfer = structuredClone(carts[2]);
  transfer.conversation_anchors.clarification_responses = {arbitrary_topic: {
    en: 'A height is perpendicular to the parallel sides.', fr: 'Une hauteur est perpendiculaire aux côtés parallèles.'}};
  assert.ok(buildAuthoredTeachingCatalog({cart: transfer, activeStepId: 'finds_height',
    studentMessage: 'I use the slanted side as the height.'}).some(item => item.id.endsWith('.arbitrary_topic')));
});

check('a support request need not name the internal topic to expose safe clarification', () => {
  const cart = load('data/cartridges/sec4/s4q02_correlation_ordering.json');
  const lesson = load('data/benchmarks/bank-recordings/diagnostic-20260920-close/s4q02_misconception.json');
  const turn = lesson.turns[3];
  const session = {conceptStates: turn.state_before.concept_states, history: lesson.turns.slice(0, 3)
    .flatMap(t => [{role: 'user', content: t.submitted_message}, {role: 'assistant', content: t.tutor_response}])};
  const before = JSON.stringify(session);
  const catalog = buildAuthoredTeachingCatalog({cart, session, activeStepId: 'computes_absolute_values', studentMessage: turn.submitted_message});
  assert.ok(catalog.some(item => item.id.endsWith('.positive_vs_negative')),
    'source-valid explanation must be available for model selection');
  assert.equal(JSON.stringify(session), before, 'catalog availability cannot grant evidence');
  const transfer = structuredClone(carts[2]);
  transfer.conversation_anchors.clarification_responses = {arbitrary_topic: {
    en: 'A height is perpendicular to the parallel sides.', fr: 'Une hauteur est perpendiculaire aux côtés parallèles.'}};
  const heldOut = buildAuthoredTeachingCatalog({cart: transfer, activeStepId: 'finds_height', studentMessage: 'I am confused. Can you explain this?'});
  assert.ok(heldOut.some(item => item.id.endsWith('.arbitrary_topic')));
});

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
check('author planning overview is never emitted without route-owned teaching', () => {
  const cart = carts[0];
  for (const studentMessage of [
    'I expanded both squares. Should I continue term by term, or is there a smarter way?',
    'Why not combine them first and square the trinomial instead?',
    'Why do we have to expand each bracket separately first? Would multiplying first and squaring the result be faster?',
    'Is the separate-expansion method less error-prone, or is it just the familiar path?',
    'What is the advantage: fewer sign errors, or is the other method only more familiar?',
  ]) {
    assert.equal(learnerAsksMethodComparison(studentMessage), true, studentMessage);
    const catalog = buildAuthoredTeachingCatalog({ cart, activeStepId: 'multiplies_trinomials', studentMessage });
    assert.ok(catalog.length > 0, studentMessage);
    assert.equal(catalog.some(item => item.id === 'strategy_overview'), false, studentMessage);
    assert.equal(catalog.some(item => item.text === cart.strategy_overview.en), false, studentMessage);
  }
});
check('explicit method comparison keeps verified route explanation', () => {
  const cart = carts[0];
  const session = { history: [{ role: 'user', content: 'My shortcut is valid: (12x² - 11x + 2)²' }] };
  const message = 'Is the separate-expansion method less error-prone, or is it just familiar?';
  const catalog = buildAuthoredTeachingCatalog({ cart, session, activeStepId: 'multiplies_trinomials', studentMessage: message });
  assert.deepEqual(catalog.map(item => item.id), ['solution_routes.product_then_square.teaching_explanation']);
  assert.match(catalog[0].text, /Neither catches sign errors automatically/i);
});
check('arbitrary strategy overview never becomes comparison support', () => {
  const cart = structuredClone(carts[1]);
  cart.strategy_overview = { en: 'DISTRACTORS TEST WHETHER THE STUDENT CAN PLAN.', fr: 'Les distracteurs testent la planification.' };
  const catalog = buildAuthoredTeachingCatalog({ cart, activeStepId: 'understands_strategy',
    studentMessage: 'Which method is better, and why?' });
  assert.equal(catalog.some(item => item.text.includes('DISTRACTORS TEST')), false);
});
check('expansion check without a full redo uses route-owned checking support', () => {
  const cart = carts[0];
  const message = 'Is there a way to check my trinomial expansion without redoing the whole thing?';
  assert.equal(learnerAsksExpansionCheck(message), true);
  const session = { history: [{ role: 'user', content: 'My route starts with (12x² - 11x + 2)².' }] };
  const catalog = buildAuthoredTeachingCatalog({ cart, session, activeStepId: 'collects_like_terms', studentMessage: message });
  assert.deepEqual(catalog.map(item => item.id), ['solution_routes.product_then_square.teaching_explanation']);
  assert.match(catalog[0].text, /substitute x = 0 or 1/i);
});
check('mere method language without a comparison does not divert teaching', () => {
  assert.equal(learnerAsksMethodComparison('I will use this method now.'), false);
  assert.equal(learnerAsksMethodComparison('Do I multiply these out term by term?'), false);
});
check('a middle-term why-question returns the square explanation only', () => {
  const catalog = buildAuthoredTeachingCatalog({ cart: carts[0], activeStepId: 'expands_first_square',
    studentMessage: "Can you explain why (4x-1)^2 really has that -8x middle term? Where does it come from?" });
  assert.deepEqual(catalog.map(item => item.id), ['conversation_anchors.clarification_responses.square_binomial']);
  assert.match(catalog[0].text, /two cross-products/i);
});
check('a sign-check question returns the matching source-owned explanation only', () => {
  const catalog = buildAuthoredTeachingCatalog({ cart: carts[0], activeStepId: 'multiplies_trinomials',
    studentMessage: 'Did I handle the signs right, especially −8x × (−12x) = +96x²?' });
  assert.deepEqual(catalog.map(item => item.id), ['conversation_anchors.clarification_responses.sign_errors']);
  assert.match(catalog[0].text, /negative times a negative is positive/i);
});
check('verified alternative does not offer a compulsory canonical restart', () => {
  const cart = carts[0];
  const first = 'I use (12x² - 11x + 2)² instead. Is that valid?';
  const catalog = buildAuthoredTeachingCatalog({ cart, activeStepId: 'expands_first_square', studentMessage: first });
  assert.ok(catalog.length > 0);
  assert.ok(catalog.every(item => item.kind.startsWith('alternative_route_')));
  const session = { history: [{ role: 'user', content: first }, { role: 'assistant', content: cart.strategy_overview.en }] };
  for (const studentMessage of [
    'Is there actually a reason to prefer the other method, or is it just habit?',
    'My squared result is B. Is the other method safer because of sign errors, or only more familiar?',
  ]) {
    const followUp = buildAuthoredTeachingCatalog({ cart, session, activeStepId: 'multiplies_trinomials', studentMessage });
    assert.deepEqual(followUp.map(item => item.id), ['solution_routes.product_then_square.teaching_explanation']);
    assert.match(followUp[0].text, /Neither catches sign errors automatically/);
    assert.match(followUp[0].text, /exponent 2/);
    assert.match(followUp[0].text, /does not turn U²V³ into \(UV\)²/);
  }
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
