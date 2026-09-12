import assert from 'node:assert/strict';
import { buildTutorDebrief, buildSessionInsightSnapshot, createSessionAnalytics } from '../lib/session-analytics.js';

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
console.log('TUTOR DEBRIEF: GREEN (evidence, support, uncertainty, unassessed, locale, privacy and resume)');
