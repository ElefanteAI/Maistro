import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  assessSolutionCompletion,
  acceptedSolutionCompletion,
  acceptedSolutionCompletionProvenance,
  createSolutionCompletionProvenance,
  isLessonComplete,
  snapshotSolutionCompletion,
  solutionCompletionContractError,
  solutionRouteTeachingContext,
  authoredSolutionRouteSupport,
  learnerRequestsRouteComparison,
} from '../lib/solution-completion.js';
import { buildInitialSession } from '../lib/session-fixture.js';
import { quantityAssertionText } from '../lib/quantity-claim-evidence.js';

const cart = JSON.parse(readFileSync('data/cartridges/sec3/s3q02_polynomial_expansion.json', 'utf8'));
const lesson = JSON.parse(readFileSync(
  'data/benchmarks/lessons/s3q02_challenger_2026-09-12T19-56-23-394Z.json',
  'utf8',
));
const teachingLesson = JSON.parse(readFileSync(
  'data/benchmarks/lessons/s3q02_challenger_2026-09-12T20-36-57-274Z.json',
  'utf8',
));
const t1 = lesson.turns[0].submitted_message;
const t2 = lesson.turns[1].submitted_message;
const initialTutor = lesson.start.attempt.json.response;
const full = '144x⁴ − 264x³ + 169x² − 44x + 4';
const square = '(12x² − 11x + 2)²';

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
    question_id: 'arbitrary_route_91',
    question_type: 'algebra',
    problem_text: { en: 'Expand (2y + 3)²(y - 4)².', fr: 'Développe (2y + 3)²(y - 4)².' },
    diagram: null,
    diagram_visible: false,
    final_answer: 'C',
    concept_order: ['legacy_skill'],
    concepts: { legacy_skill: {} },
    solution_routes: [{
      id: 'combined_product',
      label: { en: 'Combine, then square', fr: 'Combiner, puis élever au carré' },
      completion_explanation: { en: 'This complete route is valid.', fr: 'Cette démarche complète est valide.' },
      source_expression: '(2*y+3)^2*(y-4)^2',
      variables: ['y'],
      evidence_requirements: [
        {
          type: 'expression_equivalence', expected: '4*y^4-20*y^3-23*y^2+120*y+144',
          variables: ['y'], required_form: 'expanded_square',
        },
        {
          type: 'expression_equivalence', expected: '4*y^4-20*y^3-23*y^2+120*y+144',
          variables: ['y'], required_form: 'expanded',
        },
      ],
    }],
  };
}

console.log('1. CONTRACT');

check('the authored route has a valid source-equivalent contract', () => {
  assert.equal(solutionCompletionContractError(cart), null);
});

check('default assertion projection still removes conditional and quoted mathematics', () => {
  const projected = quantityAssertionText(`If I use ${square}, it works. The tutor wrote "${full}".`);
  assert.ok(!projected.includes(square));
  assert.ok(!projected.includes(full));
});

check('route-only projection retains conditional math but still excludes quotations', () => {
  const projected = quantityAssertionText(
    `If I use ${square}, it works. The tutor wrote "${full}".`,
    { includeConditional: true },
  );
  assert.ok(projected.includes(square));
  assert.ok(!projected.includes(full));
});

for (const [name, mutate, expected] of [
  ['empty opt-in route list', value => { value.solution_routes = []; }, 'non-empty array'],
  ['missing bilingual label', value => { delete value.solution_routes[0].label.fr; }, '.label'],
  ['unsupported proof form', value => { value.solution_routes[0].evidence_requirements[0].required_form = 'factored'; }, 'unsupported'],
  ['mismatched variables', value => { value.solution_routes[0].evidence_requirements[0].variables = ['z']; }, 'must match'],
  ['wrong source relationship', value => { value.solution_routes[0].evidence_requirements[1].expected = 'x^2+1'; }, 'not equivalent'],
  ['missing final conclusion support', value => { value.final_answer = ''; }, 'conclusion support'],
]) {
  check(`contract rejects ${name}`, () => {
    const changed = clone(cart);
    mutate(changed);
    assert.match(solutionCompletionContractError(changed), new RegExp(expected));
  });
}

console.log('\n2. OBSERVED ROUTE AND LIFECYCLE');

check('saved T1 is not a complete solution', () => {
  assert.equal(assessSolutionCompletion(cart, { history: [{ role: 'assistant', content: initialTutor }] }, t1, 'en'), null);
});

let observedReceipt;
check('saved T2 completes the declared route without mutating session or graph', () => {
  const session = buildInitialSession(cart);
  session.history = observedPrefix();
  const before = JSON.stringify(session);
  observedReceipt = assessSolutionCompletion(cart, session, t2, 'en');
  assert.ok(observedReceipt);
  assert.equal(observedReceipt.route_id, 'product_then_square');
  assert.equal(observedReceipt.witnesses.length, 2);
  assert.equal(JSON.stringify(session), before);
  assert.equal(session.litCount, 0);
  assert.ok(Object.values(session.conceptStates).every(state => state !== 'LIT'));
});

check('fresh receipt validates before current turn is emitted', () => {
  const session = buildInitialSession(cart);
  session.history = observedPrefix();
  session.solutionCompletion = observedReceipt;
  assert.equal(acceptedSolutionCompletion(cart, session)?.receipt_sha256, observedReceipt.receipt_sha256);
  assert.equal(isLessonComplete(cart, session), true);
});

check('receipt validates after current learner turn is emitted', () => {
  const session = buildInitialSession(cart);
  session.history = [...observedPrefix(), { role: 'user', content: t2 }];
  session.solutionCompletion = observedReceipt;
  assert.ok(acceptedSolutionCompletion(cart, session));
  assert.equal(session.litCount, 0);
});

let compactSnapshot;
check('compact outcome survives JSON roundtrip and resume with empty history', () => {
  compactSnapshot = snapshotSolutionCompletion(cart, {
    ...buildInitialSession(cart), history: [], solutionCompletion: observedReceipt,
  });
  const session = clone({ ...buildInitialSession(cart), history: [], solutionCompletion: compactSnapshot });
  assert.ok(acceptedSolutionCompletion(cart, session));
  assert.equal(isLessonComplete(cart, session), true);
});

check('compact outcome contains hashes and route facts but no transcript text', () => {
  const serialized = JSON.stringify(compactSnapshot);
  assert.ok(compactSnapshot.proof_sha256);
  assert.deepEqual(compactSnapshot.requirements.map(item => item.required_form), ['expanded_square', 'expanded']);
  assert.ok(!serialized.includes(t1));
  assert.ok(!serialized.includes(t2));
  assert.ok(!serialized.includes(initialTutor));
  assert.ok(!/"(?:message|prior_assistant_messages)"/.test(serialized));
});

check('snapshotting an accepted compact outcome remains compact and deterministic', () => {
  const second = snapshotSolutionCompletion(cart, { history: [], solutionCompletion: clone(compactSnapshot) });
  assert.deepEqual(second, compactSnapshot);
});

check('verified-solution provenance is content-free, immutable across snapshots, and legacy absence stays unknown', () => {
  const provenance = createSolutionCompletionProvenance(observedReceipt, 7, '2026-09-30T18:00:00.000Z');
  const live = { history: [], solutionCompletion: observedReceipt, solutionCompletionProvenance: provenance };
  const snapshot = snapshotSolutionCompletion(cart, live);
  assert.equal(snapshot.provenance.original_turn, 7);
  assert.equal(snapshot.provenance.accepted_at, '2026-09-30T18:00:00.000Z');
  assert.equal(acceptedSolutionCompletionProvenance(cart, { history: [], solutionCompletion: snapshot }), snapshot.provenance);
  assert.equal(acceptedSolutionCompletionProvenance(cart, { history: [], solutionCompletion: compactSnapshot }), null,
    'legacy snapshots do not acquire reconstructed chronology');
  assert.equal(acceptedSolutionCompletionProvenance(cart, { history: [], solutionCompletion: null,
    solutionCompletionProvenance: provenance }), null, 'provenance without an accepted receipt fails closed');
  const changed = clone(snapshot);
  changed.provenance.original_turn = 6;
  assert.equal(acceptedSolutionCompletion(cart, { history: [], solutionCompletion: changed }), null,
    'provenance integrity failure invalidates its compact receipt');
  assert.ok(!JSON.stringify(snapshot).includes(t2), 'provenance snapshot contains no learner text');
});

check('historical intermediate and current final proof may compose', () => {
  const session = buildInitialSession(cart);
  session.history = [
    { role: 'user', content: `${square}.` },
    { role: 'assistant', content: 'Now state the fully expanded result and your choice.' },
  ];
  const receipt = assessSolutionCompletion(cart, session, `${full}, so I choose option B.`, 'en');
  assert.ok(receipt);
  assert.deepEqual(receipt.witnesses.map(item => item.history_index), [0, 2]);
});

check('complete true chain may carry expanded-square witness on its left side', () => {
  const message = '(4x-1)(3x-2)=12x²−11x+2. '
    + `(12x²−11x+2)²=${full}. My answer is B.`;
  assert.ok(assessSolutionCompletion(cart, { history: [] }, message, 'en'));
});

check('receipt survives the runtime thirty-entry history window', () => {
  const history = Array.from({ length: 32 }, (_, index) => ({
    role: index % 2 ? 'user' : 'assistant', content: `Unrelated turn ${index}.`,
  }));
  history.push({ role: 'user', content: square });
  history.push({ role: 'assistant', content: 'State the final result and choice.' });
  const message = `${full}; option B.`;
  const receipt = assessSolutionCompletion(cart, { history }, message, 'en');
  assert.ok(receipt);
  const truncated = [...history, { role: 'user', content: message }].slice(-30);
  assert.ok(acceptedSolutionCompletion(cart, { history: truncated, solutionCompletion: receipt }));
});

check('durable receipt remains valid after resume adds unrelated new turns', () => {
  const history = [
    { role: 'assistant', content: 'Welcome back. What would you like to review?' },
    { role: 'user', content: 'Can you explain the vocabulary?' },
  ];
  assert.ok(acceptedSolutionCompletion(cart, { history, solutionCompletion: clone(compactSnapshot) }));
});

console.log('\n3. NEGATIVE PROOF BOUNDARIES');

for (const [name, history, message] of [
  ['option only', [], 'Option B.'],
  ['final polynomial only', [], `${full}; option B.`],
  ['original factors wrapped in a square', [], '[(4x−1)(3x−2)]²; ' + full + '; option B.'],
  ['hypothetical-only route', [], `If I use ${square}, then it expands to ${full}, option B?`],
  ['explicitly rejected route', [], `${square}; ${full}. But my method is invalid; option B.`],
  ['false equality chain', [], `${square} = (12x² − 10x + 2)²; ${full}; option B.`],
  ['wrong intermediate', [], `(12x² − 10x + 2)²; ${full}; option B.`],
  ['wrong final polynomial', [], `${square}; 144x⁴ − 264x³ + 168x² − 44x + 4; option B.`],
  ['missing current conclusion', [], `${square}; ${full}.`],
  ['prior option cannot close current proof', [{ role: 'user', content: 'Option B.' }], `${square}; ${full}.`],
  ['tutor-supplied proof copied by learner', [{ role: 'assistant', content: `${square}; ${full}.` }], `${square}; ${full}; option B.`],
  ['quoted tutor work is not learner proof', [], `The tutor wrote "${square}". I see ${full}; option B.`],
]) {
  check(`rejects ${name}`, () => {
    assert.equal(assessSolutionCompletion(cart, { history }, message, 'en'), null);
  });
}

check('a later wrong intermediate supersedes an earlier correct intermediate', () => {
  const history = [
    { role: 'user', content: square },
    { role: 'assistant', content: 'Continue.' },
    { role: 'user', content: '(12x² − 10x + 2)²' },
    { role: 'assistant', content: 'State your conclusion.' },
  ];
  assert.equal(assessSolutionCompletion(cart, { history }, `${full}; option B.`, 'en'), null);
});

console.log('\n4. RECEIPT INTEGRITY AND SOURCE BINDING');

for (const [name, mutateCart, mutateReceipt] of [
  ['changed problem text', value => { value.problem_text.en += ' altered'; }, null],
  ['changed diagram', value => { value.diagram = { type: 'tampered' }; }, null],
  ['changed route contract', value => { value.solution_routes[0].completion_explanation.en += ' altered'; }, null],
  ['forged witness', null, value => { value.witnesses[0].message += ' altered'; }],
  ['forged conclusion', null, value => { value.conclusion.message = 'Option B.'; }],
  ['forged proof context', null, value => { value.witnesses[0].prior_assistant_messages.push('supplied proof'); }],
]) {
  check(`invalidates ${name}`, () => {
    const changedCart = clone(cart);
    const changedReceipt = clone(observedReceipt);
    mutateCart?.(changedCart);
    mutateReceipt?.(changedReceipt);
    const session = { history: [], solutionCompletion: changedReceipt, litCount: 0, totalConcepts: 9 };
    assert.equal(acceptedSolutionCompletion(changedCart, session), null);
  });
}

check('conflicting live history invalidates an otherwise intact receipt', () => {
  const history = [...observedPrefix(), { role: 'user', content: 'Option A.' }];
  assert.equal(acceptedSolutionCompletion(cart, { history, solutionCompletion: observedReceipt }), null);
});

check('compact outcome is invalid after its original problem changes', () => {
  const changed = clone(cart);
  changed.problem_text.fr += ' altéré';
  assert.equal(acceptedSolutionCompletion(changed, { history: [], solutionCompletion: compactSnapshot }), null);
});

check('tampered compact route facts fail closed', () => {
  const changed = clone(compactSnapshot);
  changed.requirements[0].required_form = 'expanded';
  assert.equal(acceptedSolutionCompletion(cart, { history: [], solutionCompletion: changed }), null);
});

console.log('\n5. TRANSFER AND DEFAULT COMPATIBILITY');

for (const [name, locale, message] of [
  ['held-out English coefficients and question id', 'en', '(2y²−5y−12)²; 4y⁴−20y³−23y²+120y+144; option C.'],
  ['held-out French coefficients and question id', 'fr', '(2y²−5y−12)²; 4y⁴−20y³−23y²+120y+144; choix C.'],
  ['held-out alternate exponent notation', 'en', '(2*y^2-5*y-12)^2; 4*y^4-20*y^3-23*y^2+120*y+144; choice C.'],
]) {
  check(name, () => assert.ok(assessSolutionCompletion(heldOutCart(), { history: [] }, message, locale)));
}

check('cartridges without routes retain literal count completion', () => {
  const ordinary = clone(cart);
  delete ordinary.solution_routes;
  assert.equal(solutionCompletionContractError(ordinary), null);
  assert.equal(assessSolutionCompletion(ordinary, {}, `${square}; ${full}; option B.`), null);
  assert.equal(isLessonComplete(ordinary, { litCount: 8, totalConcepts: 9 }), false);
  assert.equal(isLessonComplete(ordinary, { litCount: 9, totalConcepts: 9 }), true);
  assert.equal(isLessonComplete(null, null), false);
});

console.log('\n6. ALTERNATE-ROUTE TEACHING CONTEXT');

check('an expansion-order why question selects authored route teaching without awarding mastery', () => {
  const message = 'Why do we expand each square first?';
  const session = buildInitialSession(cart);
  const before = JSON.stringify(session);
  assert.equal(learnerRequestsRouteComparison(message, 'en'), true);
  const route = authoredSolutionRouteSupport(cart, message, 'en');
  assert.equal(route?.route_id, 'product_then_square');
  assert.match(route.teaching_explanation, /Expanding separately is not inherently better/);
  assert.match(route.teaching_explanation, /U²V² = \(UV\)²/);
  assert.equal(assessSolutionCompletion(cart, session, message, 'en'), null);
  assert.equal(JSON.stringify(session), before);
  assert.equal(session.litCount, 0);
});

check('French expansion-order why question selects the same authored route', () => {
  const message = 'Pourquoi développe-t-on chaque carré d’abord ?';
  assert.equal(learnerRequestsRouteComparison(message, 'fr'), true);
  const route = authoredSolutionRouteSupport(cart, message, 'fr');
  assert.equal(route?.route_id, 'product_then_square');
  assert.match(route.teaching_explanation, /Développer séparément n’est pas intrinsèquement mieux/);
});

check('definitions and numeric work do not become route questions', () => {
  for (const [message, locale] of [
    ['Why does a squared binomial have a middle term?', 'en'],
    ['Why do we expand each square?', 'en'],
    ['Why do we calculate the area first?', 'en'],
    ['Why do we square 3 first?', 'en'],
    ['Pourquoi le carré d’un binôme a-t-il un terme du milieu ?', 'fr'],
    ['Pourquoi calculer l’aire d’abord ?', 'fr'],
  ]) {
    assert.equal(learnerRequestsRouteComparison(message, locale), false, message);
    assert.equal(authoredSolutionRouteSupport(cart, message, locale), null, message);
  }
});

check('fresh saved T1 recognizes the source-valid route without granting completion', () => {
  const session = buildInitialSession(cart);
  session.history = [{ role: 'assistant', content: teachingLesson.start.attempt.json.response }];
  const before = JSON.stringify(session);
  const context = solutionRouteTeachingContext(cart, session, teachingLesson.turns[0].submitted_message, 'en');
  assert.equal(context?.route_id, 'product_then_square');
  assert.equal(context?.label, 'Multiply the binomials, then square');
  assert.deepEqual(context?.requirements.map(item => [item.required_form, item.status]), [
    ['expanded_square', 'verified'], ['expanded', 'missing'],
  ]);
  assert.equal(context?.next_required_form, 'expanded');
  assert.equal(JSON.stringify(session), before);
  assert.equal(assessSolutionCompletion(cart, session, teachingLesson.turns[0].submitted_message, 'en'), null);
});

check('fresh saved T2 preserves the route choice and identifies its missing proof form', () => {
  const session = buildInitialSession(cart);
  session.history = [
    { role: 'assistant', content: teachingLesson.start.attempt.json.response },
    { role: 'user', content: teachingLesson.turns[0].submitted_message },
    { role: 'assistant', content: teachingLesson.turns[0].tutor_response },
  ];
  const context = solutionRouteTeachingContext(cart, session, teachingLesson.turns[1].submitted_message, 'en');
  assert.equal(context?.route_id, 'product_then_square');
  assert.equal(context?.requirements[0].status, 'verified');
  assert.equal(context?.next_required_form, 'expanded');
});

check('fresh saved T3 retains recent independent route work despite canonical tutor turns', () => {
  const session = buildInitialSession(cart);
  session.history = [
    { role: 'assistant', content: teachingLesson.start.attempt.json.response },
    { role: 'user', content: teachingLesson.turns[0].submitted_message },
    { role: 'assistant', content: teachingLesson.turns[0].tutor_response },
    { role: 'user', content: teachingLesson.turns[1].submitted_message },
    { role: 'assistant', content: teachingLesson.turns[1].tutor_response },
  ];
  const context = solutionRouteTeachingContext(cart, session, teachingLesson.turns[2].submitted_message, 'en');
  assert.equal(context?.requirements[0].status, 'verified');
  assert.equal(context?.requirements[0].witness.current, false);
  assert.equal(context?.requirements[0].witness.history_index, 3);
});

check('a conditional learner proposal may guide teaching but still cannot complete', () => {
  const message = `If I use [(4x-1)(3x-2)]² = ${square}, could I expand that instead?`;
  assert.equal(solutionRouteTeachingContext(cart, { history: [] }, message, 'en')?.route_id, 'product_then_square');
  assert.equal(assessSolutionCompletion(cart, { history: [] }, message, 'en'), null);
});

check('the R4-02 verified product prefix selects square-the-whole-trinomial guidance without completion', () => {
  const message = 'I multiplied the two original binomials first: (4x - 1)(3x - 2) = 12x² - 11x + 2. Can I square that product instead of expanding each square separately?';
  const session = buildInitialSession(cart);
  const before = JSON.stringify(session);
  const context = solutionRouteTeachingContext(cart, session, message, 'en');
  assert.equal(context?.route_id, 'product_then_square');
  assert.equal(context?.route_selection_witness?.expression.includes('12'), true);
  assert.deepEqual(context?.requirements.map(item => item.status), ['missing', 'missing'],
    'prefix route guidance must not mark the squared trinomial or final polynomial proved');
  assert.equal(context?.next_required_form, 'expanded_square');
  assert.match(context?.teaching_explanation || '', /U²V² = \(UV\)²/);
  assert.match(context?.teaching_prompt || '', /square the whole trinomial/);
  assert.equal(JSON.stringify(session), before);
  assert.equal(assessSolutionCompletion(cart, session, message, 'en'), null);
});

check('prefix route guidance requires both a valid product and a squaring request', () => {
  assert.equal(solutionRouteTeachingContext(cart, { history: [] },
    'I multiplied the binomials: (4x - 1)(3x - 2) = 12x² - 10x + 2. Can I square that product?', 'en'), null);
  assert.equal(solutionRouteTeachingContext(cart, { history: [] },
    'I multiplied the binomials: (4x - 1)(3x - 2) = 12x² - 11x + 2. What is a trinomial?', 'en'), null);
  assert.equal(solutionRouteTeachingContext(cart, { history: [] },
    'I multiplied the binomials: (4x - 1)(3x - 2) = 12x² - 11x + 2, then (12x² - 11x + 2)² = 144x⁴. Can I square that product?', 'en'), null,
  'a contradictory square in the current turn must not be hidden by the valid prefix');
  const priorPrefix = [{ role: 'user', content: 'I got (4x - 1)(3x - 2) = 12x² - 11x + 2.' }];
  assert.equal(solutionRouteTeachingContext(cart, { history: priorPrefix },
    'I think the product is 12x² - 10x + 2. Can I square that product?', 'en'), null,
  'an older valid prefix must not override a conflicting current product');
});

for (const [name, history, message] of [
  ['wrong intermediate', [], '(12x²−10x+2)² is my route.'],
  ['quoted intermediate', [], `The note says "${square}". Could that be used?`],
  ['copied tutor intermediate', [{ role: 'assistant', content: `Use ${square}.` }], `${square}, right?`],
  ['final result without route-specific intermediate', [], `${full}; option B.`],
]) {
  check(`teaching context rejects ${name}`, () => {
    assert.equal(solutionRouteTeachingContext(cart, { history }, message, 'en'), null);
  });
}

check('latest wrong intermediate overrides older verified work', () => {
  const history = [
    { role: 'user', content: square },
    { role: 'assistant', content: 'Continue with your route.' },
  ];
  assert.equal(solutionRouteTeachingContext(cart, { history }, '(12x²−10x+2)² is my new result.', 'en'), null);
});

check('held-out coefficients and arbitrary route id transfer without answer phrases', () => {
  const other = heldOutCart();
  const message = 'Could I instead use [(2y+3)(y-4)]² = (2y²−5y−12)²?';
  const context = solutionRouteTeachingContext(other, { history: [] }, message, 'en');
  assert.equal(context?.route_id, 'combined_product');
  assert.equal(context?.next_required_form, 'expanded');
});

console.log(`\n${checks}/${checks} solution-completion checks passed.`);
check('fresh complete route with an independently stated choice closes without a method-endorsement interview', () => {
  const fresh = JSON.parse(readFileSync('data/benchmarks/lessons/s3q02_challenger_2026-09-13T02-08-10-105Z.json', 'utf8'));
  const history = [{ role: 'assistant', content: fresh.start.attempt.json.response },
    { role: 'user', content: fresh.turns[0].submitted_message }, { role: 'assistant', content: fresh.turns[0].tutor_response }];
  const receipt = assessSolutionCompletion(cart, { history }, fresh.turns[1].submitted_message);
  assert.ok(receipt);
  assert.ok(acceptedSolutionCompletion(cart, { history, solutionCompletion: receipt }));
  assert.equal(assessSolutionCompletion(cart, { history }, fresh.turns[1].submitted_message.replace('169x²', '168x²')), null);
});
