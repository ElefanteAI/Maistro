import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { compileCartridge } from '../lib/cartridge-compiler.js';
import {
  acceptedSolutionCompletion,
  assessSolutionCompletion,
  isLessonComplete,
  snapshotSolutionCompletion,
  solutionCompletionContractError,
  solutionRouteTeachingContext,
} from '../lib/solution-completion.js';
import {
  numericResultAssertionStatus,
  numericValueIsResult,
  statesExpectedNumericResult,
} from '../lib/numeric-result-evidence.js';
import { buildInitialSession } from '../lib/session-fixture.js';

const cart = JSON.parse(readFileSync('data/cartridges/sec4/s4q17_trapezoid_area.json', 'utf8'));
const lesson = JSON.parse(readFileSync(
  'data/benchmarks/lessons/s4q17_normal_2026-09-12T22-20-47-874Z.json',
  'utf8',
));
const misconceptionLesson = JSON.parse(readFileSync(
  'data/benchmarks/lessons/s4q17_misconception_2026-09-13T00-41-43-104Z.json',
  'utf8',
));
const t1 = lesson.turns[0].submitted_message;
const t2 = lesson.turns[1].submitted_message;
const initialTutor = lesson.start.attempt.json.response;

let checks = 0;
function check(name, run) {
  run();
  checks += 1;
  console.log(`  ok  ${name}`);
}

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

function observedPrefix() {
  return [
    { role: 'assistant', content: initialTutor },
    { role: 'user', content: t1 },
    { role: 'assistant', content: lesson.turns[0].tutor_response },
  ];
}

function heldOutCart() {
  return {
    question_id: 'science_transfer_41',
    question_type: 'science',
    problem_text: { en: 'Calculate the sample total.', fr: 'Calcule le total de l’échantillon.' },
    diagram: null,
    diagram_visible: false,
    final_answer: '42 units',
    concept_order: ['finds_sample_mass', 'finds_sample_total'],
    concepts: {
      finds_sample_mass: {
        numeric_validation: {
          expected: 10, tolerance: 0.1,
          required_keywords: { en: ['sample mass'], fr: ['masse de l’échantillon'] },
        },
      },
      finds_sample_total: {
        numeric_validation: {
          expected: 42, tolerance: 0.1,
          required_keywords: { en: ['sample total'], fr: ['total de l’échantillon'] },
        },
      },
    },
    solution_routes: [{
      id: 'measured_numeric_route',
      label: { en: 'Measured numeric route', fr: 'Démarche numérique mesurée' },
      completion_explanation: { en: 'The requested results are verified.', fr: 'Les résultats demandés sont vérifiés.' },
      evidence_requirements: [
        { type: 'concept_numeric_result', concept_id: 'finds_sample_mass', required_form: 'numeric_result' },
        {
          type: 'concept_numeric_result', concept_id: 'finds_sample_total',
          required_form: 'numeric_result', required_current: true,
        },
      ],
    }],
  };
}

console.log('1. DECLARED HEADING BINDING');

check('Q17 numeric route contract references existing concept validators', () => {
  assert.equal(solutionCompletionContractError(cart), null);
  assert.deepEqual(cart.solution_routes[0].evidence_requirements.map(item => item.concept_id), [
    'finds_bd', 'finds_height', 'computes_area',
  ]);
  assert.ok(cart.solution_routes[0].evidence_requirements.every(item => item.expected === undefined));
});

check('saved area heading owns only its adjacent declared A rows', () => {
  const area = cart.concepts.computes_area;
  assert.equal(statesExpectedNumericResult(t2, area), true);
  assert.equal(numericValueIsResult(t2, area), true);
  assert.equal(numericResultAssertionStatus(t2, area), 'verified');
});

check('removing the declared continuation alias reproduces the saved failure', () => {
  const area = clone(cart.concepts.computes_area);
  delete area.numeric_validation.continuation_aliases;
  assert.equal(statesExpectedNumericResult(t2, area), false);
});

check('T4 preserves conjunction subjects and reports only standalone owned wrong results', () => {
  const t4 = misconceptionLesson.turns[3].submitted_message;
  assert.equal(numericResultAssertionStatus(t4, cart.concepts.finds_bc_and_ab), 'missing',
    'BC in “angle between BD and BC” must not become an orphaned scalar subject');
  assert.notEqual(numericResultAssertionStatus(t4, cart.concepts.finds_ab), 'contradicted',
    'AB = 49.45 remains within the declared 0.5 tolerance');
  assert.equal(numericResultAssertionStatus(t4, cart.concepts.finds_bd), 'contradicted');
  assert.equal(numericResultAssertionStatus(t4, cart.concepts.finds_height), 'missing',
    'the unsupported h = BD sin 45 chain is not promoted to a learner-error verdict');
});

check('T5 contextual values remain distinct from standalone scalar claims', () => {
  const t5 = misconceptionLesson.turns[4].submitted_message;
  assert.equal(numericResultAssertionStatus(t5, cart.concepts.finds_bc_and_ab), 'missing');
  assert.notEqual(numericResultAssertionStatus(t5, cart.concepts.finds_ab), 'contradicted');
  assert.equal(numericResultAssertionStatus(t5, cart.concepts.finds_bd), 'contradicted',
    'an independent source-symbol equation remains owned after explanatory prose');
  assert.equal(numericResultAssertionStatus(t5, cart.concepts.finds_height), 'missing');
  assert.equal(numericResultAssertionStatus('BD = 113.55 cm.', cart.concepts.finds_bd), 'contradicted');
  assert.equal(numericResultAssertionStatus('h = 80.3 cm.', cart.concepts.finds_height), 'contradicted');
  assert.equal(numericResultAssertionStatus('The trapezoid height is h ≈ 80.3 cm.', cart.concepts.finds_height), 'contradicted');
  assert.equal(numericResultAssertionStatus('AB + BD = 113.55', cart.concepts.finds_bd), 'missing');
  assert.equal(numericResultAssertionStatus('The angle between BD and BC is 45', cart.concepts.finds_bc_and_ab), 'missing');
});

check('numeric assertion ownership remains source-bound and conservative', () => {
  const renamed = clone(cart.concepts.finds_bc_and_ab);
  renamed.numeric_validation.required_keywords.en = ['renamed BC'];
  assert.equal(numericResultAssertionStatus('BC = 40 cm.', renamed), 'missing',
    'a value for another named quantity cannot become this node\'s contradiction');
  assert.equal(numericResultAssertionStatus('In triangle ABC, its height is 49.33.', cart.concepts.finds_height), 'missing',
    'a contextual possessive height is not the source-owned trapezoid-height subject');
  for (const message of [
    'Did you get BC = 40 cm?',
    'The tutor wrote "BC = 40 cm."',
    'If BC = 40 cm, would that work?',
  ]) {
    assert.equal(numericResultAssertionStatus(message, cart.concepts.finds_bc_and_ab), 'missing');
  }
  assert.equal(numericResultAssertionStatus('The sample total is 34 units.', heldOutCart().concepts.finds_sample_total), 'contradicted',
    'a definite owned scalar remains a contradiction across question domains');
});

for (const [name, message] of [
  ['bare global A alias', 'A ≈ 1660 cm²'],
  ['blank line boundary', 'The area of trapezoid BCED:\n\nA ≈ 1660 cm²'],
  ['unrelated heading', 'The perimeter of trapezoid BCED:\nA ≈ 1660 cm²'],
  ['quoted heading and result', 'The notes say "The area of trapezoid BCED:\nA ≈ 1660 cm²".'],
  ['conditional heading and result', 'If the area of trapezoid BCED:\nA ≈ 1660 cm², then maybe it works.'],
]) {
  check(`does not bind ${name}`, () => {
    assert.notEqual(numericResultAssertionStatus(message, cart.concepts.computes_area), 'verified');
  });
}

console.log('\n2. SAVED ROUTE AND LIFECYCLE');

check('saved T1 alone is incomplete', () => {
  assert.equal(assessSolutionCompletion(cart, { history: [] }, t1, 'en'), null);
});

check('result-only numeric requirements do not manufacture method teaching context', () => {
  assert.equal(solutionRouteTeachingContext(cart, { history: observedPrefix() }, t2, 'en'), null);
});

let receipt;
check('saved current T2 completes without graph mastery or state mutation', () => {
  const session = buildInitialSession(cart);
  session.history = observedPrefix();
  const before = JSON.stringify(session);
  receipt = assessSolutionCompletion(cart, session, t2, 'en');
  assert.ok(receipt);
  assert.equal(receipt.route_id, 'source_owned_numeric_solution');
  assert.deepEqual(receipt.witnesses.map(item => item.history_index), [3, 3, 3]);
  assert.equal(JSON.stringify(session), before);
  assert.equal(session.litCount, 0);
  assert.ok(Object.values(session.conceptStates).every(state => state !== 'LIT'));
});

check('receipt validates before and after current learner turn commit', () => {
  assert.ok(acceptedSolutionCompletion(cart, { history: observedPrefix(), solutionCompletion: receipt }));
  const history = [...observedPrefix(), { role: 'user', content: t2 }];
  assert.ok(acceptedSolutionCompletion(cart, { history, solutionCompletion: receipt }));
  assert.equal(isLessonComplete(cart, {
    history, solutionCompletion: receipt, litCount: 3, totalConcepts: 9,
  }), true);
});

check('historical intermediates compose only with current final proof', () => {
  const history = [
    { role: 'user', content: 'BD ≈ 29.26 cm.' },
    { role: 'assistant', content: 'What perpendicular height follows?' },
    { role: 'user', content: 'The trapezoid height h ≈ 20.69 cm.' },
    { role: 'assistant', content: 'Now state the requested area.' },
  ];
  const current = 'The area of trapezoid BCED is about 1660 cm².';
  const composed = assessSolutionCompletion(cart, { history }, current, 'en');
  assert.ok(composed);
  assert.deepEqual(composed.witnesses.map(item => item.history_index), [0, 2, 4]);
  assert.equal(assessSolutionCompletion(cart, {
    history: [...history, { role: 'user', content: current }],
  }, 'Does that seem right?', 'en'), null);
});

let snapshot;
check('compact snapshot is deterministic, text-free and stable after resume', () => {
  snapshot = snapshotSolutionCompletion(cart, { history: [], solutionCompletion: receipt });
  const second = snapshotSolutionCompletion(cart, { history: [], solutionCompletion: clone(snapshot) });
  assert.deepEqual(second, snapshot);
  assert.ok(acceptedSolutionCompletion(cart, { history: [], solutionCompletion: clone(snapshot) }));
  assert.ok(acceptedSolutionCompletion(cart, {
    history: [{ role: 'user', content: 'Can we review the diagram?' }],
    solutionCompletion: clone(snapshot),
  }));
  const serialized = JSON.stringify(snapshot);
  assert.ok(!serialized.includes(t1));
  assert.ok(!serialized.includes(t2));
  assert.ok(!/"(?:message|prior_assistant_messages)"/.test(serialized));
});

console.log('\n3. NEGATIVE AND SUPERSESSION BOUNDARIES');

for (const [name, history, message] of [
  ['missing intermediate', [], 'The area of trapezoid BCED is 1660 cm².'],
  ['wrong BD', [], 'BD = 40 cm. Height = 20.69 cm. Area of trapezoid BCED = 1660 cm².'],
  ['wrong height', [], 'BD = 29.26 cm. Height = 24 cm. Area of trapezoid BCED = 1660 cm².'],
  ['wrong final', [], 'BD = 29.26 cm. Height = 20.69 cm. Area of trapezoid BCED = 1700 cm².'],
  ['wrong numeric chain followed by the expected final', [],
    'BD = 29.26 cm. Height = 20.69 cm. Area = 100 + 60 = 1500; area of trapezoid BCED = 1660 cm².'],
  ['copied results', [{ role: 'assistant', content: 'BD = 29.26 cm; height = 20.69 cm; area of trapezoid BCED = 1660 cm².' }],
    'BD = 29.26 cm; height = 20.69 cm; area of trapezoid BCED = 1660 cm².'],
  ['quoted results', [], 'The tutor wrote "BD = 29.26 cm; height = 20.69 cm; area of trapezoid BCED = 1660 cm²."'],
  ['conditional results', [], 'If BD = 29.26 cm and height = 20.69 cm, then area of trapezoid BCED = 1660 cm².'],
]) {
  check(`rejects ${name}`, () => {
    assert.equal(assessSolutionCompletion(cart, { history }, message, 'en'), null);
  });
}

check('newer wrong intermediate invalidates full receipt while quotations do not', () => {
  const committed = [...observedPrefix(), { role: 'user', content: t2 }];
  assert.equal(acceptedSolutionCompletion(cart, {
    history: [...committed, { role: 'assistant', content: 'Anything else?' }, { role: 'user', content: 'BD = 40 cm.' }],
    solutionCompletion: receipt,
  }), null);
  assert.ok(acceptedSolutionCompletion(cart, {
    history: [...committed, { role: 'assistant', content: 'Anything else?' }, { role: 'user', content: 'The note says "BD = 40 cm."' }],
    solutionCompletion: receipt,
  }));
});

check('newer wrong final invalidates a resumed compact snapshot', () => {
  assert.equal(acceptedSolutionCompletion(cart, {
    history: [{ role: 'user', content: 'Area of trapezoid BCED = 1700 cm².' }],
    solutionCompletion: clone(snapshot),
  }), null);
});

console.log('\n4. SOURCE, CONTRACT, AND TRANSFER');

for (const [name, mutate] of [
  ['problem text', value => { value.problem_text.en += ' changed'; }],
  ['referenced expected value', value => { value.concepts.finds_height.numeric_validation.expected += 0.1; }],
  ['referenced tolerance', value => { value.concepts.finds_bd.numeric_validation.tolerance += 0.1; }],
  ['referenced aliases', value => { value.concepts.computes_area.numeric_validation.required_keywords.en.push('surface'); }],
]) {
  check(`receipt invalidates changed ${name}`, () => {
    const changed = clone(cart);
    mutate(changed);
    assert.equal(acceptedSolutionCompletion(changed, { history: [], solutionCompletion: receipt }), null);
  });
}

for (const [name, mutate, pattern] of [
  ['missing current final', value => { delete value.solution_routes[0].evidence_requirements[2].required_current; }, /current turn/],
  ['arbitrary intermediate as final', value => { value.solution_routes[0].evidence_requirements[2].concept_id = 'finds_bd'; }, /unique|final concept/],
  ['missing numeric validator', value => { delete value.concepts.finds_height.numeric_validation; }, /numeric_validation/],
  ['duplicated numeric expectations in route', value => { value.solution_routes[0].evidence_requirements[0].type = 'quantity_claims'; }, /supported proof type/],
]) {
  check(`compiler rejects ${name}`, () => {
    const changed = clone(cart);
    mutate(changed);
    assert.throws(() => compileCartridge(changed, { strict: false }), pattern);
  });
}

check('strict compiler rejects malformed continuation aliases', () => {
  const changed = clone(cart);
  changed.concepts.computes_area.numeric_validation.continuation_aliases = [];
  assert.throws(() => compileCartridge(changed, { strict: true }), /continuation_aliases/);
});

check('independent nongeometry numeric contract transfers without answer phrases', () => {
  const other = heldOutCart();
  assert.equal(solutionCompletionContractError(other), null);
  const history = [{ role: 'user', content: 'The sample mass is 10 units.' }];
  const otherReceipt = assessSolutionCompletion(other, { history }, 'The sample total is 42 units.', 'en');
  assert.ok(otherReceipt);
  assert.equal(assessSolutionCompletion(other, {
    history: [{ role: 'assistant', content: 'The sample mass is 10 units.' }],
  }, 'The sample mass is 10 units and the sample total is 42 units.', 'en'), null);
});

console.log(`\n${checks}/${checks} numeric solution-completion checks passed.`);
