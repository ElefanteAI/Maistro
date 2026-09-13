import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildTutorDebrief, buildSessionInsightSnapshot, createSessionAnalytics } from '../lib/session-analytics.js';
import { assessSolutionCompletion, snapshotSolutionCompletion } from '../lib/solution-completion.js';
import { buildInitialSession } from '../lib/session-fixture.js';

const cart = { concepts: {
  relation: { description: { en: 'Choose a relationship', fr: 'Choisir une relation' } },
  result: { description: { en: 'Calculate the result', fr: 'Calculer le résultat' } },
  other_method: { description: { en: 'Use another method', fr: 'Utiliser une autre méthode' } },
} };
const session = { litCount: 2, totalConcepts: 3,
  conceptStates: { relation: 'LIT', result: 'LIT', other_method: 'BLOCKED' },
  history: [{ role: 'user', content: 'PRIVATE LEARNER MESSAGE' }], analytics: createSessionAnalytics() };
session.analytics.events = [
  { type: 'concept_lit', concept_id: 'relation', turn: 1 },
  { type: 'misconception', concept_id: 'result', turn: 2 },
  { type: 'scaffold', concept_id: 'result', scaffold_level: 2, turn: 3 },
  { type: 'concept_lit', concept_id: 'result', turn: 4 },
];
session.analytics.tutorUncertainty = 1;
const before = JSON.stringify(session);
const debrief = buildTutorDebrief(session, cart);
assert.equal(debrief.demonstrated[0].support_status, 'independence_unassessed');
assert.equal(debrief.demonstrated[1].support_status, 'evidence_after_logged_support');
assert.equal(debrief.support[1].subsequent_evidence_turn, 4);
assert.deepEqual(debrief.unassessed.map(item => item.concept_id), ['other_method']);
assert.equal(debrief.follow_up[0].reason, 'check_independent_application_after_support');
assert.equal(debrief.interpretation_uncertainty_count, 1);
assert.equal(JSON.stringify(session), before);
assert.ok(!JSON.stringify(debrief).includes('PRIVATE'));
const snapshot = buildSessionInsightSnapshot(session, { cart, locale: 'fr' });
assert.equal(snapshot.analytics.tutor_debrief.demonstrated[0].description, 'Choisir une relation');
const resumed = { ...session, history: [], analytics: { ...session.analytics, events: snapshot.events } };
assert.deepEqual(buildTutorDebrief(resumed, cart), debrief);
const unknown = { ...session, analytics: createSessionAnalytics() };
assert.ok(buildTutorDebrief(unknown, cart).demonstrated.every(item => item.support_status === 'independence_unassessed'));
assert.equal(buildTutorDebrief(unknown, cart).follow_up[0].reason, 'not_assessed_in_this_lesson');
const noGain = { ...session, conceptStates: { relation: 'LIT', result: 'BLOCKED' } };
assert.equal(buildTutorDebrief(noGain, cart).support[0].subsequent_evidence_turn, null);
assert.ok(!buildTutorDebrief(noGain, cart).unassessed.some(item => item.concept_id === 'result'));
assert.equal(buildTutorDebrief(noGain, cart).unresolved_support[0].concept_id, 'result');
const sameTurn = structuredClone(session);
sameTurn.analytics.events = [
  { type: 'scaffold', concept_id: 'result', turn: 4 },
  { type: 'concept_lit', concept_id: 'result', turn: 4 },
];
assert.equal(buildTutorDebrief(sameTurn, cart).support[0].subsequent_evidence_turn, null);
assert.equal(buildTutorDebrief(sameTurn, cart).demonstrated[1].support_status, 'independence_unassessed');

// A validated numeric route is a separate result receipt, not a claim that its
// prescribed teaching-method nodes were completed.
const q17 = JSON.parse(readFileSync('data/cartridges/sec4/s4q17_trapezoid_area.json', 'utf8'));
const q17Lesson = JSON.parse(readFileSync('data/benchmarks/lessons/s4q17_normal_2026-09-12T22-20-47-874Z.json', 'utf8'));
const routeHistory = [
  { role: 'assistant', content: q17Lesson.start.attempt.json.response },
  { role: 'user', content: q17Lesson.turns[0].submitted_message },
  { role: 'assistant', content: q17Lesson.turns[0].tutor_response },
];
const routeSession = buildInitialSession(q17);
routeSession.history = routeHistory;
routeSession.analytics = createSessionAnalytics();
routeSession.solutionCompletion = assessSolutionCompletion(q17, routeSession, q17Lesson.turns[1].submitted_message, 'en');
assert.ok(routeSession.solutionCompletion, 'saved Q17 numeric route must produce an accepted receipt');
const routeBefore = JSON.stringify(routeSession);
const routeDebrief = buildTutorDebrief(routeSession, q17, 'en');
assert.deepEqual(routeDebrief.verified_solution_results, [
  { concept_id: 'finds_bd', quantity_label: 'BD' },
  { concept_id: 'finds_height', quantity_label: 'height' },
  { concept_id: 'computes_area', quantity_label: 'area' },
]);
assert.equal(routeDebrief.follow_up.length, 0, 'accepted route with no logged support must not invent unused-method weakness');
assert.ok(routeDebrief.unassessed.length > 0, 'literal method states remain unassessed');
assert.equal(JSON.stringify(routeSession), routeBefore, 'debrief must not mutate route or graph state');
assert.ok(!JSON.stringify(routeDebrief).includes(q17Lesson.turns[1].submitted_message), 'debrief must not expose raw learner route text');
const noReceipt = { ...routeSession, solutionCompletion: null };
assert.deepEqual(buildTutorDebrief(noReceipt, q17).verified_solution_results, [], 'expected values require an accepted receipt');
const resumedRoute = { ...routeSession, history: [], solutionCompletion: snapshotSolutionCompletion(q17, routeSession) };
assert.deepEqual(buildTutorDebrief(resumedRoute, q17).verified_solution_results, routeDebrief.verified_solution_results,
  'compact accepted receipt must preserve result projection after resume');
const changedSource = structuredClone(q17);
changedSource.concepts.finds_bd.numeric_validation.expected = 30;
assert.deepEqual(buildTutorDebrief(routeSession, changedSource).verified_solution_results, [],
  'source change must invalidate receipt-bound results');
console.log('TUTOR DEBRIEF: GREEN (evidence, support, uncertainty, unassessed, locale, privacy and resume)');
