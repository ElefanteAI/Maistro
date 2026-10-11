#!/usr/bin/env node
/**
 * Saved-failure-first regression for S3Q02 normal, 2026-09-19.
 *
 * Owning paths:
 * - lib/evidence-provenance.js: mixed demonstrated work + a learner question
 * - lib/concept-evaluator.js: pending downstream evidence reconciliation
 * - lib/authored-teaching-selection.js: source-owned strategy comparison
 *
 * Deterministic: no server, provider, network, or new Hermes slot.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildAuthoredTeachingCatalog } from '../lib/authored-teaching-selection.js';
import { applyOrchestratorAdvancement } from '../lib/concept-evaluator.js';
import { conceptHasEvidence } from '../lib/concept-evidence.js';
import { independentEvidenceText } from '../lib/evidence-provenance.js';
import { adoptedMisconceptionTrigger } from '../lib/misconception-triggers.js';
import { buildInitialSession } from '../lib/session-fixture.js';
import { getNextBlockedConcept } from '../lib/session-progress.js';
import { classifyStudentMove } from '../lib/student-move-classifier.js';
import { matchedAuthoredClarifications } from '../lib/tutor-prompt.js';
import { compileCartridge } from '../lib/cartridge-compiler.js';

const cart = JSON.parse(readFileSync('data/cartridges/sec3/s3q02_polynomial_expansion.json', 'utf8'));
// The v7 problem-contract redesign renamed the concept graph (no more
// understands_strategy / multiplies_trinomials), retired the concept-level
// misconception cards and the product_then_square route (now verified_
// expansion), and moved student-facing support into the compiled problem
// contract. These checks verify the same boundaries on the current graph.
const compiled = compileCartridge(cart, 'en');
const lesson = JSON.parse(readFileSync(
  'data/benchmarks/lessons/s3q02_normal_2026-09-19T02-58-49-189Z.json',
  'utf8',
));
const firstTurn = lesson.turns[0].submitted_message;

let checks = 0;
function check(name, run) {
  run();
  checks += 1;
  console.log(`  ok  ${name}`);
}

function advance(session, message) {
  const [activeStepId] = getNextBlockedConcept(cart, session);
  return applyOrchestratorAdvancement({
    cart,
    session,
    message,
    locale: 'en',
    studentMove: classifyStudentMove(message, 'en'),
    flags: session.orchestratorFlags,
    activeStepId,
  });
}

console.log('1. EXACT SAVED FAILURE');

check('mixed T1 retains its independently demonstrated first square', () => {
  const history = [{ role: 'assistant', content: lesson.start.attempt.json.response }];
  const node = cart.concepts.expands_first_square;
  const independent = independentEvidenceText(node, firstTurn, history, 'en', { learnerCandidate: true });
  assert.equal(conceptHasEvidence(node, independent, 'en', {
    cart, conceptId: 'expands_first_square',
  }), true);
});

check('exact T1 lights the demonstrated first square and stages the answer for its own turn', () => {
  const session = buildInitialSession(cart);
  session.history.push({ role: 'assistant', content: lesson.start.attempt.json.response });
  const result = advance(session, firstTurn);
  assert.equal(session.conceptStates.expands_first_square, 'LIT');
  assert.equal(session.conceptStates.expands_second_square, 'BLOCKED');
  assert.equal(getNextBlockedConcept(cart, session)[0], 'expands_second_square');
  assert.ok(result.graphDelta.some(delta => (
    delta.concept_id === 'expands_first_square' && delta.to === 'LIT'
  )));
  assert.ok(result.graphDelta.some(delta => (
    delta.concept_id === 'identifies_answer' && delta.to === 'PENDING'
  )), 'the option claim is staged as pending downstream evidence, not instant credit');
});

check('opening mixed misconception plus correct first-square work advances to the second square', () => {
  const session = buildInitialSession(cart);
  const result = advance(session, '(4x − 1)² should be 16x² + 1, but distribution gives 16x² − 8x + 1.');
  assert.equal(session.conceptStates.expands_first_square, 'LIT');
  assert.equal(getNextBlockedConcept(cart, session)[0], 'expands_second_square');
  assert.ok(result.graphDelta.some(delta => (
    delta.concept_id === 'expands_first_square' && delta.to === 'LIT'
  )));
});

check('exact T2 reconciles the demonstrated second square and stages the answer', () => {
  const session = buildInitialSession(cart);
  session.history.push({ role: 'assistant', content: lesson.start.attempt.json.response });
  advance(session, firstTurn);
  session.history.push({ role: 'user', content: firstTurn });
  session.history.push({ role: 'assistant', content: lesson.turns[0].tutor_response });
  const result = advance(session, lesson.turns[1].submitted_message);
  assert.equal(session.conceptStates.expands_second_square, 'LIT');
  assert.equal(getNextBlockedConcept(cart, session)[0], 'collects_like_terms');
  assert.ok(result.graphDelta.some(delta => (
    delta.concept_id === 'expands_second_square' && delta.to === 'LIT'
  )));
  assert.ok(result.graphDelta.some(delta => (
    delta.concept_id === 'identifies_answer' && delta.to === 'PENDING'
  )));
});

check('final normal mixed-work turn credits its proven first square despite an unproved next-step question', () => {
  const finalNormal = JSON.parse(readFileSync(
    'data/benchmarks/lessons/s3q02_normal_2026-09-19-prod-accept.json',
    'utf8',
  ));
  const session = buildInitialSession(cart);
  session.history.push({ role: 'assistant', content: finalNormal.start.attempt.json.response });
  advance(session, finalNormal.turns[0].submitted_message);
  assert.equal(session.conceptStates.expands_first_square, 'LIT');
  assert.equal(getNextBlockedConcept(cart, session)[0], 'expands_second_square');
});

check('final polynomial plus correct option resolves collection and answer without another loop', () => {
  const low = JSON.parse(readFileSync(
    'data/benchmarks/lessons/s3q02_lazy_2026-09-19-prod-matrix.json',
    'utf8',
  ));
  const session = buildInitialSession(cart);
  for (const id of ['expands_first_square', 'expands_second_square', 'multiplies_binomials']) session.conceptStates[id] = 'LIT';
  session.conceptStates.collects_like_terms = 'BLOCKED';
  session.conceptStates.identifies_answer = 'UNLIT';
  session.litCount = 3;
  const result = advance(session, low.turns[5].submitted_message);
  assert.equal(session.conceptStates.collects_like_terms, 'LIT');
  assert.equal(session.conceptStates.identifies_answer, 'LIT');
  assert.equal(session.litCount, session.totalConcepts);
  assert.ok(result.graphDelta.some(delta => delta.concept_id === 'collects_like_terms'));
});

check('option-only answer cannot bypass unproved collection', () => {
  const session = buildInitialSession(cart);
  for (const id of ['expands_first_square', 'expands_second_square', 'multiplies_binomials']) session.conceptStates[id] = 'LIT';
  session.conceptStates.collects_like_terms = 'BLOCKED';
  session.conceptStates.identifies_answer = 'UNLIT';
  session.litCount = 3;
  advance(session, 'It is option B, but I have not simplified the polynomial yet.');
  assert.equal(session.conceptStates.collects_like_terms, 'BLOCKED');
  assert.notEqual(session.conceptStates.identifies_answer, 'LIT');
});

check('T1 method question routes to source-owned learner-facing teaching', () => {
  const session = buildInitialSession(cart);
  const catalog = buildAuthoredTeachingCatalog({
    cart: compiled,
    session,
    activeStepId: 'expands_first_square',
    studentMessage: firstTurn,
    locale: 'en',
  });
  const support = catalog.find(candidate => (
    candidate.id === 'concepts.expands_first_square.formula_explanation'
  ));
  assert.ok(support, JSON.stringify(catalog.map(candidate => candidate.id)));
  assert.match(support.text, /cross-products/i);
});

console.log('\n2. NEGATIVE CONTROLS');

check('a question without demonstrated algebra earns no expansion credit', () => {
  const session = buildInitialSession(cart);
  advance(session, 'Should I expand term by term, or is there a smarter way?');
  assert.notEqual(session.conceptStates.expands_first_square, 'LIT');
  assert.notEqual(session.conceptStates.expands_second_square, 'LIT');
});

check('a false first-square assertion cannot be rescued by a method question', () => {
  const session = buildInitialSession(cart);
  advance(session, '(4x - 1)^2 = 16x^2 - 4x + 1. Is there a smarter way?');
  assert.notEqual(session.conceptStates.expands_first_square, 'LIT');
  assert.notEqual(session.pendingConceptEvidence.expands_first_square, true);
});

check('a bare interrogative naming the step remains uncredited', () => {
  const session = buildInitialSession(cart);
  advance(session, 'Should I expand the first square?');
  assert.notEqual(session.conceptStates.expands_first_square, 'LIT');
  assert.notEqual(session.pendingConceptEvidence.expands_first_square, true);
});

check('ordinary non-question work is not diverted to strategy overview', () => {
  const catalog = buildAuthoredTeachingCatalog({
    cart: compiled,
    session: buildInitialSession(cart),
    activeStepId: 'multiplies_binomials',
    studentMessage: 'I will distribute 16x² across the second trinomial now.',
    locale: 'en',
  });
  assert.equal(catalog.some(candidate => candidate.kind === 'strategy_overview'), false);
  assert.ok(catalog.some(candidate => candidate.conceptId === 'multiplies_binomials'));
});

check('saved shortcut conclusion does not light the canonical base-trinomial step', () => {
  const shortcut = JSON.parse(readFileSync(
    'data/benchmarks/lessons/s3q02_challenger_2026-09-19T04-10-23-738Z.json',
    'utf8',
  ));
  const session = buildInitialSession(cart);
  session.history.push({ role: 'assistant', content: shortcut.start.attempt.json.response });
  advance(session, shortcut.turns[0].submitted_message);
  session.history.push({ role: 'user', content: shortcut.turns[0].submitted_message });
  session.history.push({ role: 'assistant', content: shortcut.turns[0].tutor_response });
  const result = advance(session, shortcut.turns[1].submitted_message);
  assert.equal(result.solutionCompletion?.route_id, 'verified_expansion');
  assert.notEqual(session.conceptStates.multiplies_binomials, 'LIT');
  assert.equal(session.pendingConceptEvidence.multiplies_binomials, undefined);
});

check('the base-trinomial step lights from its own complete equivalent evidence', () => {
  const session = buildInitialSession(cart);
  for (const id of ['expands_first_square', 'expands_second_square', 'collects_like_terms', 'identifies_answer']) {
    session.conceptStates[id] = 'LIT';
  }
  session.conceptStates.multiplies_binomials = 'BLOCKED';
  session.litCount = 4;
  advance(session, '(3x − 2)(4x − 1) = 12x² − 11x + 2.');
  assert.equal(session.conceptStates.multiplies_binomials, 'LIT');
});

check('fresh challenger step-count question stays out of author planning and offers guarded support', () => {
  const fresh = JSON.parse(readFileSync(
    'data/benchmarks/lessons/s3q02_challenger_2026-09-19T04-32-55-978Z.json',
    'utf8',
  ));
  const catalog = buildAuthoredTeachingCatalog({
    cart: compiled,
    session: buildInitialSession(cart),
    activeStepId: 'expands_first_square',
    studentMessage: fresh.turns[0].submitted_message,
    locale: 'en',
  });
  assert.ok(catalog.length > 0, 'a difficult method question must retain a legal teaching response');
  assert.equal(catalog.some(candidate => candidate.kind === 'strategy_overview'), false);
  assert.ok(catalog.some(candidate => candidate.kind === 'recovery_scaffold'));
});

check('complete shortcut proof awaiting a clean conclusion does not light the active canonical step', () => {
  const fresh = JSON.parse(readFileSync(
    'data/benchmarks/lessons/s3q02_challenger_2026-09-19T04-38-47-373Z.json',
    'utf8',
  ));
  const session = buildInitialSession(cart);
  session.history.push({ role: 'assistant', content: fresh.start.attempt.json.response });
  advance(session, fresh.turns[0].submitted_message);
  session.history.push({ role: 'user', content: fresh.turns[0].submitted_message });
  session.history.push({ role: 'assistant', content: fresh.turns[0].tutor_response });
  const result = advance(session, fresh.turns[1].submitted_message);
  assert.equal(result.solutionCompletion?.route_id, undefined,
    'a shortcut without a clean conclusion must not claim a verified route');
  assert.notEqual(session.conceptStates.multiplies_binomials, 'LIT');
  assert.equal(session.pendingConceptEvidence.multiplies_binomials, undefined);
});

check('mixed correct work plus a why-question keeps the demonstrated active step', () => {
  const session = buildInitialSession(cart);
  session.conceptStates.expands_first_square = 'BLOCKED';
  session.litCount = 0;
  advance(session, '16x² − 8x + 1 is the expansion, but why is the middle term −8x?');
  assert.equal(session.conceptStates.expands_first_square, 'LIT');
});

check('a pure why-question does not manufacture active-step evidence', () => {
  const session = buildInitialSession(cart);
  session.conceptStates.expands_first_square = 'BLOCKED';
  session.litCount = 0;
  advance(session, 'Why is there a middle term?');
  assert.equal(session.conceptStates.expands_first_square, 'BLOCKED');
});

check('filler word like does not select the like-terms clarification', () => {
  const session = buildInitialSession(cart);
  assert.equal(matchedAuthoredClarifications(compiled, 'but like (4x - 1)^2 = 16x^2 - 8x + 1, right?', 'en')
    .some(item => item.topic === 'like_terms'), false);
  const catalog = buildAuthoredTeachingCatalog({
    cart: compiled,
    session,
    activeStepId: 'expands_second_square',
    studentMessage: 'but like (4x - 1)^2 = 16x^2 - 8x + 1, right?',
    locale: 'en',
  });
  // Eligibility is not selection: unused guarded clarifications may be shown
  // to the model, but incidental filler must not force a direct-topic catalog.
  assert.ok(catalog.some(candidate => candidate.conceptId === 'expands_second_square'));
  assert.ok(catalog.some(candidate => !candidate.id.includes('like_terms')));
});

check('persistent square-each-term wording keeps the source-owned transformation support', () => {
  const session = buildInitialSession(cart);
  const catalog = buildAuthoredTeachingCatalog({
    cart: compiled,
    session,
    activeStepId: 'expands_first_square',
    studentMessage: 'I still think you just square each term.',
    locale: 'en',
  });
  const support = catalog.find(candidate => (
    candidate.id === 'problem_contract.transformations.items.first_square.teaching_support'
  ));
  assert.ok(support, JSON.stringify(catalog.map(candidate => candidate.id)));
  assert.match(support.text, /Write the whole bracket twice/i);
});

console.log(`\nS3Q02 EVIDENCE RECONCILIATION: GREEN (${checks} checks)`);
