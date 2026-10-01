import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const root = process.cwd();
const load = relative => import(pathToFileURL(join(root, relative)).href);
const [
  { assessSolutionCompletion, acceptedSolutionCompletion, solutionCompletionContractError,
    assessSolutionRouteTurn, boundSolutionPathEntries, snapshotSolutionCompletion },
  { buildInitialSession },
  { proposeConceptDeltas },
  { getNextBlockedConcept },
  { classifyStudentMove },
  { compileCartridge },
  { validateHermesRequestedLimits },
] = await Promise.all([
  load('lib/solution-completion.js'), load('lib/session-fixture.js'),
  load('lib/concept-evaluator.js'), load('lib/session-progress.js'),
  load('lib/student-move-classifier.js'), load('lib/cartridge-compiler.js'),
  load('scripts/hermes-config.mjs'),
]);
const cart = compileCartridge(JSON.parse(readFileSync(join(root, 'data/cartridges/sec3/s3q02_polynomial_expansion.json'), 'utf8')));
const source = '(4x-1)^2*(3x-2)^2';
const correct = '144x^4-264x^3+169x^2-44x+4';
const wrong = '144x^4+264x^3-169x^2-44x+4';
let checks = 0;
const failures = [];
function check(name, fn) {
  try { fn(); checks += 1; console.log(`ok ${name}`); }
  catch (error) { failures.push({ name, message: error.message }); console.error(`FAIL ${name}: ${error.message}`); }
}
function historyWith(message) {
  const session = buildInitialSession(cart);
  session.history.push({ role: 'assistant', content: 'Compute the whole result.' },
    { role: 'user', content: message }, { role: 'assistant', content: 'Which choice matches?' });
  return session;
}
function choiceReceipt(message) {
  return assessSolutionCompletion(cart, historyWith(message), 'B', 'en');
}
function storedReceipt(message) {
  const session = historyWith(message);
  session.solutionCompletion = assessSolutionCompletion(cart, session, 'B', 'en');
  session.history.push({ role: 'user', content: 'B' });
  return session;
}

function advance(message) {
  const session = buildInitialSession(cart);
  const [activeStepId] = getNextBlockedConcept(cart, session);
  const studentMove = classifyStudentMove(message, 'en');
  const result = proposeConceptDeltas(cart, session, message, 'en', {
    activeStepId, moveClass: studentMove.class, message, locale: 'en',
  });
  return { session, result };
}

check('strict compilation', () => { compileCartridge(cart); });
check('topic words do not earn math credit', () => {
  const { session } = advance('first square; square it; x cubed terms');
  assert.equal(session.conceptStates.expands_first_square, 'BLOCKED');
});
check('first square evidence owns first-square node', () => {
  const { result } = advance('(4x-1)^2 = 16x^2-8x+1');
  assert.ok(result.some(proposal => proposal.concept_id === 'expands_first_square' && proposal.to === 'LIT'));
});
check('second square may be demonstrated before first', () => {
  const { result } = advance('(3x-2)^2 = 9x^2-12x+4');
  assert.ok(result.some(proposal => proposal.concept_id === 'expands_second_square' && proposal.to === 'LIT'));
  assert.ok(!result.some(proposal => proposal.concept_id === 'expands_first_square' && proposal.to === 'LIT'));
});
check('alternative product stays its own concept', () => {
  const { result } = advance('(4x-1)*(3x-2) = 12x^2-11x+2');
  assert.ok(result.some(proposal => proposal.concept_id === 'multiplies_binomials' && proposal.to === 'LIT'));
  assert.ok(!result.some(proposal => proposal.concept_id === 'expands_first_square' && proposal.to === 'LIT'));
});
check('equivalent notation preserves first-square evidence', () => {
  const { result } = advance('(4x-1)^2 = 1 + 16x^2 - 8x');
  assert.ok(result.some(proposal => proposal.concept_id === 'expands_first_square' && proposal.to === 'LIT'));
});
check('quoted work is not graph credit', () => {
  const { result } = advance('My tutor said "(4x-1)^2 = 16x^2-8x+1".');
  assert.ok(!result.some(proposal => proposal.concept_id === 'expands_first_square' && proposal.to === 'LIT'));
});
check('hypothetical work is not graph credit', () => {
  const { result } = advance('If (4x-1)^2 = 16x^2-8x+1, then maybe I can continue.');
  assert.ok(!result.some(proposal => proposal.concept_id === 'expands_first_square' && proposal.to === 'LIT'));
});
check('unsupported syntax does not earn graph credit', () => {
  const { result } = advance('The result is mystery(x).');
  assert.ok(!result.some(proposal => proposal.to === 'LIT'));
});

check('direct whole result plus matching choice completes', () => {
  const message = `${source} = ${correct}. Option B`;
  assert.ok(assessSolutionCompletion(cart, historyWith(message), message, 'en'));
});
check('historical whole result then choice completes without restatement', () => {
  const session = storedReceipt(`${source} = ${correct}.`);
  assert.ok(session.solutionCompletion);
  assert.ok(acceptedSolutionCompletion(cart, session));
});
check('correct result followed by quote then B completes', () => {
  assert.ok(choiceReceipt(`${source} = ${correct}. My tutor said "${wrong}".`));
});
check('correct result followed by intermediate then B completes', () => {
  assert.ok(choiceReceipt(`${source} = ${correct}. The product is (16x^2-8x+1)(9x^2-12x+4).`));
});
check('correct result followed by hypothetical then B completes', () => {
  assert.ok(choiceReceipt(`${source} = ${correct}. If I had got ${wrong}, I would check it.`));
});
check('correct result followed by wrong adopted terminal then B does not complete', () => {
  assert.equal(choiceReceipt(`${source} = ${correct}. My final answer is ${wrong}.`), null);
});
check('historical correct prefix then wrong terminal then B does not complete', () => {
  const session = storedReceipt(`${source} = ${correct}. My final answer is ${wrong}.`);
  assert.equal(session.solutionCompletion, null);
  assert.equal(acceptedSolutionCompletion(cart, session), null);
});
check('same-turn whole result plus correct choice completes', () => {
  const session = historyWith('');
  const learnerMessage = `${source} = ${correct}. My final answer is ${correct}. Option B`;
  assert.ok(assessSolutionCompletion(cart, session, learnerMessage, 'en'));
});
check('correct prefix plus unsupported terminal cannot certify', () => {
  assert.equal(choiceReceipt(`${source} = ${correct}. My final answer is mystery(x).`), null);
});
check('same-turn correct result retains credit with a valid component and reference', () => {
  assert.ok(choiceReceipt(`${source} = ${correct}. Also, (4x-1)^2 = 16x^2-8x+1; this is the first square used above.`));
});
check('same-turn correct result retains credit with valid standalone product', () => {
  assert.ok(choiceReceipt(`${source} = ${correct}. The product is (4x-1)(3x-2) = 12x^2-11x+2.`));
});
check('same-turn correct result retains credit with valid reference', () => {
  assert.ok(choiceReceipt(`${source} = ${correct}. I used the first square (4x-1)^2 = 16x^2-8x+1.`));
});
check('wrong quartic cannot complete', () => { assert.equal(choiceReceipt(`${source} = ${wrong}.`), null); });
check('wrong choice cannot complete', () => {
  const session = historyWith(`${source} = ${correct}.`);
  assert.equal(assessSolutionCompletion(cart, session, 'Option C', 'en'), null);
});
check('substitution alone cannot complete', () => {
  assert.equal(choiceReceipt('When x=1, the expression equals 9.'), null);
});
check('adopted tutor-supplied result records assisted origin', () => {
  const session = buildInitialSession(cart);
  session.history.push({ role: 'assistant', content: `${source} = ${correct}.` },
    { role: 'user', content: `${source} = ${correct}.` }, { role: 'assistant', content: 'Choice?' });
  const receipt = assessSolutionCompletion(cart, session, 'B', 'en');
  assert.equal(receipt?.witnesses[0]?.result_origin, 'assisted');
  assert.ok(acceptedSolutionCompletion(cart, { ...session, solutionCompletion: receipt }));
});
check('quoted whole result cannot complete', () => {
  assert.equal(choiceReceipt(`My tutor said "${source} = ${correct}."`), null);
});
check('hypothetical whole result cannot complete', () => {
  assert.equal(choiceReceipt(`Suppose ${source} = ${correct}.`), null);
});
check('unsupported whole result cannot complete', () => {
  assert.equal(choiceReceipt(`${source} = mystery(x).`), null);
});
check('bare full result plus choice completes', () => {
  assert.ok(choiceReceipt(`${correct}.`));
});
check('answer only supplies no result claim', () => {
  const assessed = assessSolutionRouteTurn(cart, 'B', [], 'en', 1);
  assert.equal(assessed.claims.filter(claim => claim.ownership === 'whole_result').length, 0);
  assert.equal(choiceReceipt('B'), null);
});
check('assisted adoption has typed provenance while quotation is not adopted', () => {
  const assisted = assessSolutionRouteTurn(cart, `${source} = ${correct}.`, [
    { role: 'assistant', content: `${source} = ${correct}.` },
  ], 'en', 2);
  assert.ok(assisted.claims.some(claim => claim.ownership === 'whole_result'
    && claim.result_scope === 'complete_solution' && claim.provenance === 'tutor_supplied'
    && claim.assessment === 'validated'));
  const quoted = assessSolutionRouteTurn(cart, `My tutor wrote "${source} = ${correct}."`, [], 'en', 1);
  assert.ok(!quoted.claims.some(claim => claim.role === 'adopted' && claim.ownership === 'whole_result'));
});
check('persisted snapshot retains result witness origin and bindings', () => {
  const session = historyWith(`${correct}.`);
  session.solutionCompletion = assessSolutionCompletion(cart, session, 'B', 'en');
  const snapshot = snapshotSolutionCompletion(cart, session);
  assert.equal(snapshot.requirements[0].result_origin, 'independent');
  assert.equal(snapshot.requirements[0].result_payload_sha256, session.solutionCompletion.witnesses[0].result_payload_sha256);
  assert.ok(acceptedSolutionCompletion(cart, { solutionCompletion: snapshot }));
});
check('unsupported terminal blocks receipt without manufacturing observed error', () => {
  const turn = assessSolutionRouteTurn(cart, `${source} = ${correct}. My final answer is mystery(x).`, [], 'en', 1);
  assert.equal(turn.observed_errors.length, 0);
  assert.ok(turn.claims.some(claim => claim.result_scope === 'complete_solution' && claim.syntax === 'unsupported'
    && claim.assessment === 'unknown'));
  assert.equal(choiceReceipt(`${source} = ${correct}. My final answer is mystery(x).`), null);
});
check('wrong complete result corrected by later correct result completes', () => {
  const session = buildInitialSession(cart);
  session.history.push({ role: 'assistant', content: 'Compute.' }, { role: 'user', content: `${source} = ${correct}.` },
    { role: 'assistant', content: 'Check it.' }, { role: 'user', content: `${source} = ${wrong}.` },
    { role: 'assistant', content: 'Try again.' }, { role: 'user', content: `${correct}.` },
    { role: 'assistant', content: 'Which choice?' });
  const receipt = assessSolutionCompletion(cart, session, 'B', 'en');
  assert.ok(receipt);
  assert.ok(acceptedSolutionCompletion(cart, { ...session, solutionCompletion: receipt }));
});
check('same-turn coefficient component does not invalidate complete result', () => {
  assert.ok(choiceReceipt(`${source} = ${correct}. The x^3 coefficient is -264.`));
});
check('quoted wrong result does not invalidate complete result', () => {
  assert.ok(choiceReceipt(`${source} = ${correct}. My tutor wrote "${wrong}".`));
});
check('intermediate product does not invalidate complete result', () => {
  assert.ok(choiceReceipt(`${source} = ${correct}. The product is (16x^2-8x+1)(9x^2-12x+4).`));
});
check('unsupported terminal work alone cannot certify', () => {
  assert.equal(choiceReceipt(`${source} = mystery(x).`), null);
});
check('later quote preserves a persisted receipt', () => {
  const session = storedReceipt(`${source} = ${correct}.`);
  session.history.push({ role: 'assistant', content: 'Continue.' }, { role: 'user', content: `My tutor wrote "${wrong}".` });
  assert.ok(acceptedSolutionCompletion(cart, session));
});
check('later intermediate preserves a persisted receipt', () => {
  const session = storedReceipt(`${source} = ${correct}.`);
  session.history.push({ role: 'assistant', content: 'Continue.' },
    { role: 'user', content: 'The product is (16x^2-8x+1)(9x^2-12x+4).' });
  assert.ok(acceptedSolutionCompletion(cart, session));
});
check('later wrong whole result invalidates a persisted receipt', () => {
  const session = storedReceipt(`${source} = ${correct}.`);
  session.history.push({ role: 'assistant', content: 'Continue.' }, { role: 'user', content: `${source} = ${wrong}.` });
  assert.equal(acceptedSolutionCompletion(cart, session), null);
});
check('retained false equality is an independently contradicted whole result', () => {
  const turn = assessSolutionRouteTurn(cart, `${source} = ${wrong}.`, [], 'en', 1);
  assert.ok(turn.claims.some(claim => claim.ownership === 'whole_result' && claim.assessment === 'contradicted'
    && claim.role === 'adopted' && claim.provenance === 'independent'));
});
check('unequal-power whole result is contradicted', () => {
  const turn = assessSolutionRouteTurn(cart, `${source} = 144x^4-264x^3+169x^2-44x^5+4.`, [], 'en', 1);
  assert.ok(turn.claims.some(claim => claim.ownership === 'whole_result' && claim.assessment === 'contradicted'));
});
check('unsupported assessment is unknown, not an error', () => {
  const turn = assessSolutionRouteTurn(cart, `${source} = mystery(x).`, [], 'en', 1);
  assert.equal(turn.observed_errors.length, 0);
  assert.ok(turn.claims.some(claim => claim.syntax === 'unsupported' && claim.assessment === 'unknown'));
});
check('numeric route cannot opt into algebraic result contract', () => {
  const numeric = structuredClone(cart);
  numeric.solution_routes[0].evidence_requirements[0].type = 'concept_numeric_result';
  assert.match(solutionCompletionContractError(numeric), /requires expression_equivalence/);
});
check('connected path binding keeps ordered source IDs in one entry', () => {
  const entries = boundSolutionPathEntries(cart, 'collects_like_terms', 'en');
  assert.equal(entries.length, 1);
  assert.deepEqual(entries[0].source_ids, ['solution_path.2', 'solution_path.3']);
  const distributionIndex = entries[0].text.indexOf(cart.solution_path[2].en);
  const collectionIndex = entries[0].text.indexOf(cart.solution_path[3].en);
  assert.ok(distributionIndex >= 0);
  assert.ok(collectionIndex >= 0);
  assert.ok(distributionIndex < collectionIndex);
});
check('held-out different givens use the generic algebraic proof contract', () => {
  const held = structuredClone(cart);
  held.question_id = 'held_out_completion_route';
  held.solution_routes[0].source_expression = '(2*y+3)^2*(y-4)^2';
  held.solution_routes[0].variables = ['y'];
  held.solution_routes[0].evidence_requirements[0].variables = ['y'];
  held.solution_routes[0].evidence_requirements[0].expected = '4*y^4-20*y^3-23*y^2+120*y+144';
  assert.equal(solutionCompletionContractError(held), null);
  const session = buildInitialSession(held);
  session.history.push({ role: 'assistant', content: 'Expand the full expression.' },
    { role: 'user', content: '(2y+3)^2*(y-4)^2 = 4y^4-20y^3-23y^2+120y+144.' },
    { role: 'assistant', content: 'Which choice?' });
  assert.ok(assessSolutionCompletion(held, session, 'B', 'en'));
});
check('legacy qualification boundary remains exactly 96 cases', () => {
  const cases = Array.from({ length: 96 }, (_, i) => ({ question: `q${i}`, persona: 'normal', max_attempts: 1 }));
  validateHermesRequestedLimits({ cases, requested_limits: { provider: 'nous', model: 'upstage/solar-pro4:free', cases: 96,
    max_attempts_per_case: 1, concurrency: 1, max_turns_per_case: 14, max_hermes_invocations: 1344,
    max_upstream_requests: 1344, max_cost_usd: 0, upstream_host: 'inference-api.nousresearch.com', toolsets: [],
    safe_mode: true, configured_fallbacks: false, failure_action: 'retain; no retry' },
    data_scope: { sends: ['public problem text', 'public diagram accessibility description', 'public response options',
      'full visible student and tutor message history', 'synthetic persona instructions and applicable misconception cue'],
      excludes: ['learner identity', 'answer key', 'private solution or concept graph', 'tutor-only analytics'] } });
});
check('single-activity authorization accepts same activity/hash and distinct canonical personas', () => {
  const cases = ['normal', 'lazy'].map(persona => ({ question: 's3q02', persona, cartridge_sha256: 'a'.repeat(64), max_attempts: 1 }));
  validateHermesRequestedLimits({ purpose: 'single_activity_validation', cases, requested_limits: { provider: 'nous', model: 'upstage/solar-pro4:free', cases: 2,
    max_attempts_per_case: 1, concurrency: 1, max_turns_per_case: 14, max_hermes_invocations: 28,
    max_upstream_requests: 28, max_cost_usd: 0, upstream_host: 'inference-api.nousresearch.com', toolsets: [],
    safe_mode: true, configured_fallbacks: false, failure_action: 'retain; no retry' },
    data_scope: { sends: ['public problem text', 'public diagram accessibility description', 'public response options',
      'full visible student and tutor message history', 'synthetic persona instructions and applicable misconception cue'],
      excludes: ['learner identity', 'answer key', 'private solution or concept graph', 'tutor-only analytics'] } });
});
for (const [name, mutate] of [
  ['cross-question', cases => { cases[1].question = 's3q03'; }],
  ['cross-hash', cases => { cases[1].cartridge_sha256 = 'b'.repeat(64); }],
  ['duplicate-persona', cases => { cases[1].persona = 'normal'; }],
]) check(`single-activity rejects ${name}`, () => {
  const cases = ['normal', 'lazy'].map(persona => ({ question: 's3q02', persona, cartridge_sha256: 'a'.repeat(64), max_attempts: 1 }));
  mutate(cases);
  assert.throws(() => validateHermesRequestedLimits({ purpose: 'single_activity_validation', cases, requested_limits: { provider: 'nous', model: 'upstage/solar-pro4:free', cases: 2,
    max_attempts_per_case: 1, concurrency: 1, max_turns_per_case: 14, max_hermes_invocations: 28,
    max_upstream_requests: 28, max_cost_usd: 0, upstream_host: 'api.nousresearch.com', toolsets: [],
    safe_mode: true, configured_fallbacks: false, failure_action: 'retain; no retry' }, data_scope: { sends: [], excludes: [] } }));
});
check('single-activity rejects unknown purpose', () => {
  assert.throws(() => validateHermesRequestedLimits({ purpose: 'qualification_shortcut', cases: [], requested_limits: {} }), /unsupported.*purpose/);
});
for (const [field, value] of [
  ['provider', 'other'], ['model', 'other'], ['upstream_host', 'example.invalid'], ['toolsets', ['browser']],
  ['safe_mode', false], ['max_cost_usd', 0.01], ['configured_fallbacks', true], ['failure_action', 'retry'],
  ['max_attempts_per_case', 2], ['concurrency', 2], ['max_turns_per_case', 15],
  ['max_hermes_invocations', 15], ['max_upstream_requests', 15],
]) {
  check(`single-activity rejects changed limit ${field}`, () => {
    const cases = [{ question: 's3q02', persona: 'normal', cartridge_sha256: 'a'.repeat(64), max_attempts: 1 }];
    const requested_limits = { provider: 'nous', model: 'upstage/solar-pro4:free', cases: 1, max_attempts_per_case: 1, concurrency: 1,
      max_turns_per_case: 14, max_hermes_invocations: 14, max_upstream_requests: 14, max_cost_usd: 0,
    upstream_host: 'inference-api.nousresearch.com', toolsets: [], safe_mode: true, configured_fallbacks: false, failure_action: 'retain; no retry' };
    requested_limits[field] = value;
    assert.throws(() => validateHermesRequestedLimits({ purpose: 'single_activity_validation', cases, requested_limits,
      data_scope: { sends: ['public problem text', 'public diagram accessibility description', 'public response options', 'full visible student and tutor message history', 'synthetic persona instructions and applicable misconception cue'], excludes: ['learner identity', 'answer key', 'private solution or concept graph', 'tutor-only analytics'] } }));
  });
}
check('single-activity rejects changed data scope', () => {
  const cases = [{ question: 's3q02', persona: 'normal', cartridge_sha256: 'a'.repeat(64), max_attempts: 1 }];
  const limits = { provider: 'nous', model: 'upstage/solar-pro4:free', cases: 1, max_attempts_per_case: 1, concurrency: 1,
    max_turns_per_case: 14, max_hermes_invocations: 14, max_upstream_requests: 14, max_cost_usd: 0,
    upstream_host: 'inference-api.nousresearch.com', toolsets: [], safe_mode: true, configured_fallbacks: false, failure_action: 'retain; no retry' };
  assert.throws(() => validateHermesRequestedLimits({ purpose: 'single_activity_validation', cases, requested_limits: limits,
    data_scope: { sends: [], excludes: [] } }), /data_scope/);
});
console.log(`${failures.length ? 'FAIL' : 'PASS'} ${checks} focused completion-witness checks; ${failures.length} failures; no providers or network used.`);
if (failures.length) process.exitCode = 1;
