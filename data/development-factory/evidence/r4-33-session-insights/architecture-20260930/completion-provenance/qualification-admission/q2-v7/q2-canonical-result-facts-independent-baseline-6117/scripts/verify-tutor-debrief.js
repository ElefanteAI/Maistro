import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildTutorDebrief, buildSessionAnalytics, buildSessionInsightSnapshot, createSessionAnalytics, outstandingOpenConcernTurns, recordMisconceptionInsight } from '../lib/session-analytics.js';
import { assessSolutionCompletion, createSolutionCompletionProvenance, snapshotSolutionCompletion } from '../lib/solution-completion.js';
import { buildInitialSession, buildSessionAtBlockedConcept } from '../lib/session-fixture.js';
import { prepareVisibleReply } from '../lib/session-orchestrator.js';
import { getNextBlockedConcept } from '../lib/session-progress.js';
import { numericResultAssertionStatus } from '../lib/numeric-result-evidence.js';

// Selected authored help is attributed only if that response survives semantic
// replacement. Exercise the real delivery guards and repeat/completion owners;
// the local fallback builder supplies deterministic replies without inference.
{
  const attributionCart = JSON.parse(readFileSync('data/cartridges/sec4/s4q17_trapezoid_area.json', 'utf8'));
  const attributionStep = 'sets_angle_d_sine_law';
  const original = 'The height is the perpendicular distance between the parallel bases. BD has an acute angle of 45° with the base line, so its perpendicular component is BD × sin(45°). AD spans a different vertical distance.';
  const alternative = 'Which side is opposite angle D in triangle ABD?';
  const sourceId = 'fixture.authored.correction';
  const claimId = 'a'.repeat(64);
  const observation = { type: 'observed_math_error', turn: 1, claim_id: claimId, source_id: 'fixture.route', source_sha256: 'b'.repeat(64),
    expression_sha256: 'c'.repeat(64), raw_start: 0, raw_end: 4, witness: { variable_values: { x: 1 }, source_value: 9, claimed_value: 97 } };
  const emit = ({ repeat = false, complete = false, deeper = false } = {}) => {
    const active = buildSessionAtBlockedConcept(attributionCart, attributionStep);
    active.analytics = createSessionAnalytics();
    active.analytics.events = [structuredClone(observation)];
    if (repeat) active.history = [{ role: 'assistant', content: original }];
    if (deeper) active.history.push({ role: 'assistant',
      content: "I can't verify a reply right now. What part of this calculation would you like to check?" });
    if (complete) {
      active.conceptStates = Object.fromEntries(Object.keys(attributionCart.concepts).map(id => [id, 'LIT']));
      active.litCount = active.totalConcepts = Object.keys(attributionCart.concepts).length;
    }
    const calls = [];
    const options = { pedagogy_source: 'authored_selection', authoredSourceId: sourceId,
      authoredSupportConceptId: attributionStep, addressesClaimIds: [claimId], authoredExplanationSelected: true };
    const out = prepareVisibleReply(original, 'clarification', options, {
      cart: attributionCart, session: active, message: 'I am still working.', locale: 'en',
      litAtTurnStart: active.litCount, targetIdAtTurnStart: attributionStep, wasAllLitAtTurnStart: false,
      deps: { getNextBlockedConcept, buildLocalTutorReply: (_cart, _session, _message, _locale, request = {}) => {
        calls.push(request.scaffoldTier || 0);
        // Exhaust the ordinary fallback once; its real safe prompt is already
        // in history, so the repeat owner must reach its deeper scaffold loop.
        if (deeper && calls.length === 1) throw new Error('Synthetic local fallback unavailability');
        return alternative;
      }, enforcePreMasteryCompletionBoundary: text => text, redactPreMasteryLeakage: text => text },
    });
    assert.deepEqual(active.analytics.events.find(e => e.type === 'observed_math_error'), observation,
      'response replacement must preserve the independent observation');
    assert.equal(options.authoredSourceId, sourceId, 'caller selection metadata remains immutable');
    return { out, calls };
  };
  const kept = emit().out;
  assert.equal(kept.visibleReply, original, 'unchanged visible authored response is retained');
  assert.equal(kept.emitOptions.authoredSourceId, sourceId);
  assert.deepEqual(kept.emitOptions.addressesClaimIds, [claimId]);
  assert.equal(kept.emitOptions.pedagogy_source, 'authored_selection');
  for (const [name, control] of [['completion', { complete: true }], ['repeat alternative', { repeat: true }],
    ['deeper scaffold', { repeat: true, deeper: true }]]) {
    const { out, calls } = emit(control);
    assert.notEqual(out.visibleReply, original, name + ' replaces the original authored response');
    assert.equal(out.emitOptions.authoredSourceId, undefined, name + ' clears original authored source');
    assert.equal(out.emitOptions.addressesClaimIds, undefined, name + ' clears original addressed claim links');
    assert.notEqual(out.emitOptions.pedagogy_source, 'authored_selection', name + ' cannot claim original help delivery');
    if (control.deeper) assert.ok(calls.some(tier => tier >= 2), 'deeper scaffold replacement branch is exercised');
  }
  console.log('VISIBLE ATTRIBUTION: GREEN (original/completion/repeat/deeper; independent observation retained)');
}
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
assert.equal(debrief.demonstrated.length, 0, 'graph progression is not a witnessed method');
assert.equal(debrief.graph_progress[0].support_status, 'progress_without_prior_logged_support');
assert.equal(debrief.graph_progress[1].support_status, 'progress_after_logged_support');
assert.equal(debrief.support[0].subsequent_evidence_turn, 4);
assert.deepEqual(debrief.unassessed.map(item => item.concept_id), ['relation', 'result', 'other_method']);
assert.match(debrief.unassessed[0].description, /Specific method not recorded/);
assert.equal(debrief.follow_up[0].reason, 'check_independent_application_after_support');
assert.equal(debrief.interpretation_uncertainty_count, 1);
assert.equal(JSON.stringify(session), before);
assert.ok(!JSON.stringify(debrief).includes('PRIVATE'));
const allLitWithOpenConcern = {
  litCount: 2, totalConcepts: 2, conceptStates: { relation: 'LIT', result: 'LIT' },
  openConcernPending: true, analytics: createSessionAnalytics(),
};
const openConcernAnalytics = buildSessionAnalytics(allLitWithOpenConcern, {
  cart, locale: 'en', litCount: 2, totalConcepts: 2,
});
assert.equal(openConcernAnalytics.mastery.completed, false,
  'all concepts lit cannot be presented as a completed lesson while a learner question is still open');
assert.equal(openConcernAnalytics.mastery.completion_turn, null);
const snapshot = buildSessionInsightSnapshot(session, { cart, locale: 'fr' });
assert.equal(snapshot.analytics.mastery.evidence_scope, 'recorded_progress_not_verified_conceptual_understanding');
assert.equal(snapshot.analytics.tutor_debrief.graph_progress[0].description, 'Choisir une relation');
const resumed = { ...session, history: [], analytics: { ...session.analytics, events: snapshot.events } };
assert.deepEqual(buildTutorDebrief(resumed, cart), debrief);
const unknown = { ...session, analytics: createSessionAnalytics() };
assert.ok(buildTutorDebrief(unknown, cart).graph_progress.every(item => item.support_status === 'progress_without_prior_logged_support'));
assert.equal(buildTutorDebrief(unknown, cart).follow_up[0].reason, 'not_assessed_in_this_lesson');
const noGain = { ...session, conceptStates: { relation: 'LIT', result: 'BLOCKED' } };
assert.equal(buildTutorDebrief(noGain, cart).support[0].subsequent_evidence_turn, null);
assert.ok(buildTutorDebrief(noGain, cart).unassessed.some(item => item.concept_id === 'result'));
assert.equal(buildTutorDebrief(noGain, cart).unresolved_support[0].concept_id, 'result');
const unresolvedAtCompletion = structuredClone(session);
unresolvedAtCompletion.conceptStates = { relation: 'LIT', result: 'LIT', other_method: 'LIT' };
unresolvedAtCompletion.analytics.events.push({
  type: 'teaching_support', concept_id: null,
  source_id: 'completion.open_concern.unresolved', turn: 5,
});
assert.deepEqual(buildTutorDebrief(unresolvedAtCompletion, cart).unresolved_support.at(-1), {
  concept_id: null,
  description: 'Learner question unresolved at completion',
  source_id: 'completion.open_concern.unresolved',
  turn: 5,
  reason: 'tutor_support_unavailable',
});
assert.equal(buildTutorDebrief(unresolvedAtCompletion, cart, 'fr').unresolved_support.at(-1).description,
  'Question de l’élève non résolue à la fin');
const answeredLater = structuredClone(unresolvedAtCompletion);
answeredLater.analytics.events.push({
  type: 'teaching_support', concept_id: null,
  source_id: 'solution_routes.cosine_law.teaching_explanation', turn: 6,
});
const answeredLaterReport = buildTutorDebrief(answeredLater, cart);
assert.deepEqual(answeredLaterReport.unresolved_support.at(-1), {
  concept_id: null,
  description: 'No supported reply to the question at turn 5; a tutor response was delivered later (turn 6). Check whether it addressed the question; understanding is unconfirmed.',
  source_id: 'completion.open_concern.unresolved',
  turn: 5,
  reason: 'tutor_support_unavailable',
  subsequent_tutor_response_turn: 6,
}, 'later support updates the timeline without claiming exact concern identity or learner understanding');
assert.ok(answeredLaterReport.support.some(item => item.turn === 6
  && item.source_id === 'solution_routes.cosine_law.teaching_explanation'),
'later authored explanation remains visible as supplied support, not as proof of resolution');
const rejectedLater = structuredClone(unresolvedAtCompletion);
rejectedLater.analytics.events.push(
  { type: 'teaching_support', concept_id: null, source_id: 'completion.concern.route', turn: 6 },
  { type: 'teaching_support', concept_id: null, source_id: 'recovery.open_concern.guard_rejected', turn: 6 },
);
const rejectedLaterReport = buildTutorDebrief(rejectedLater, cart);
assert.equal(rejectedLaterReport.unresolved_support.at(-1).subsequent_tutor_response_turn, undefined,
  'a rejected authored draft is not evidence that a later tutor reply was delivered');
assert.ok(!rejectedLaterReport.support.some(item => item.source_id === 'completion.concern.route'),
  'a rejected authored draft is not reported as supplied support');
const rejectedQuestion = structuredClone(session);
rejectedQuestion.analytics.events = [{ type: 'teaching_support', concept_id: null,
  source_id: 'recovery.student_question.guard_rejected', turn: 4 }];
const rejectedQuestionReport = buildTutorDebrief(rejectedQuestion, cart);
assert.equal(rejectedQuestionReport.support.length, 0, 'a rejected answer is not reported as supplied teaching support');
assert.deepEqual(rejectedQuestionReport.unresolved_support[0], {
  concept_id: null,
  description: 'The tutor answer to the learner question did not pass validation; the question remains for review',
  source_id: 'recovery.student_question.guard_rejected',
  turn: 4,
  reason: 'tutor_support_unavailable',
});
assert.match(buildTutorDebrief(rejectedQuestion, cart, 'fr').unresolved_support[0].description,
  /question de l’élève n’a pas passé la validation/i);
const sameTurn = structuredClone(session);
sameTurn.analytics.events = [
  { type: 'scaffold', concept_id: 'result', turn: 4 },
  { type: 'concept_lit', concept_id: 'result', turn: 4 },
];
assert.equal(buildTutorDebrief(sameTurn, cart).graph_progress[1].support_status, 'progress_after_logged_support',
  'same-turn support persisted before later learner evidence counts as assistance');
const sameTurnLateSupport = structuredClone(session);
sameTurnLateSupport.analytics.events = [
  { type: 'concept_lit', concept_id: 'result', turn: 4 },
  { type: 'scaffold', concept_id: 'result', turn: 4 },
];
assert.equal(buildTutorDebrief(sameTurnLateSupport, cart).graph_progress[1].support_status, 'progress_without_prior_logged_support',
  'same-turn support persisted after learner evidence cannot retroactively claim it');

const deliveredCorrection = structuredClone(session);
deliveredCorrection.conceptStates = { relation: 'LIT', result: 'LIT', other_method: 'BLOCKED' };
deliveredCorrection.analytics.events = [
  { type: 'misconception', concept_id: 'result', turn: 1, misconception_key: 'wrong_rate_unit' },
  { type: 'teaching_support', concept_id: 'result', source_id: 'misconception.corrective_response', turn: 2 },
  { type: 'concept_lit', concept_id: 'result', turn: 2 },
];
const deliveredCorrectionDebrief = buildTutorDebrief(deliveredCorrection, cart);
assert.equal(deliveredCorrectionDebrief.graph_progress.find(item => item.concept_id === 'result').support_status,
  'progress_after_logged_support', 'delivered misconception correction is linked to later same-index learner evidence');
assert.ok(deliveredCorrectionDebrief.support.some(item => item.concept_id === 'result'
  && item.source_id === 'misconception.corrective_response'), 'delivered correction is visible under its actual concept owner');
const correctiveSnapshot = buildSessionInsightSnapshot(deliveredCorrection, { cart, locale: 'en' });
assert.ok(correctiveSnapshot.events.some(event => event.type === 'teaching_support'
  && event.concept_id === 'result' && event.source_id === 'misconception.corrective_response'),
  'matched corrective support survives the privacy-safe snapshot');
assert.deepEqual(buildTutorDebrief({ ...deliveredCorrection, history: [], analytics: {
  ...deliveredCorrection.analytics, events: correctiveSnapshot.events,
} }, cart), deliveredCorrectionDebrief, 'corrective support attribution survives save/export/resume');
const interceptionOwner = readFileSync('server.js', 'utf8');
assert.match(interceptionOwner, /teachingSupportConceptId: numericMismatchMatch\.conceptId/,
  'numeric correction carries its matched concept through to delivery');

const namedAttempt = { ...session, analytics: createSessionAnalytics() };
recordMisconceptionInsight(namedAttempt, {
  conceptId: 'result', misconceptionKey: 'source_validated_named_quantity_contradiction',
});
const namedAttemptBefore = JSON.stringify(namedAttempt.conceptStates);
const namedAttemptDebrief = buildTutorDebrief(namedAttempt, cart);
assert.equal(namedAttemptDebrief.support.length, 0, 'a misconception is not supplied help');
const blockedAttempt = { ...namedAttempt, conceptStates: { ...namedAttempt.conceptStates, result: 'BLOCKED' } };
const blockedDebrief = buildTutorDebrief(blockedAttempt, cart);
assert.equal(blockedDebrief.support.length, 0);
assert.ok(blockedDebrief.unresolved_support.some(item => item.concept_id === 'result'), 'the observed difficulty remains visible');
assert.equal(blockedDebrief.follow_up.find(item => item.concept_id === 'result').reason, 'observed_difficulty_needs_check');
assert.ok(blockedDebrief.unassessed.some(item => item.concept_id === 'result'), 'a recorded attempt is not method evidence');
assert.equal(JSON.stringify(namedAttempt.conceptStates), namedAttemptBefore, 'recorded numeric attempt must not mutate graph state');
const namedAttemptSnapshot = buildSessionInsightSnapshot(namedAttempt, { cart });
assert.equal(namedAttemptSnapshot.events[0].misconception_key, 'source_validated_named_quantity_contradiction',
  'the sanitized event retains the learner-evidence category without raw text');
const namedAttemptResumed = { ...namedAttempt, analytics: { ...namedAttempt.analytics, events: namedAttemptSnapshot.events } };
assert.deepEqual(buildTutorDebrief(namedAttemptResumed, cart), namedAttemptDebrief, 'named attempt survives sanitized resume event');

// A validated numeric route is a separate result receipt, not a claim that its
// prescribed teaching-method nodes were completed.
const q17 = JSON.parse(readFileSync('data/cartridges/sec4/s4q17_trapezoid_area.json', 'utf8'));
const heightReplay = JSON.parse(readFileSync('data/benchmarks/q17-height-guard-replay-20260913.json', 'utf8'));
const q17Lesson = JSON.parse(readFileSync('data/benchmarks/lessons/s4q17_normal_2026-09-12T22-20-47-874Z.json', 'utf8'));
assert.equal(numericResultAssertionStatus(heightReplay.results[1].message, q17.concepts.computes_area), 'contradicted',
  'replay turn 2 makes a named wrong area assertion');
assert.ok(heightReplay.results.every(turn => numericResultAssertionStatus(turn.message, q17.concepts.finds_height) === 'missing'),
  'replay must not infer a named wrong height result from the AB discussion');
for (const text of [
  'Can you explain why the area is different?',
  'The tutor says "area of trapezoid BCED = 3957 cm²".',
  'If area of trapezoid BCED = 3957 cm², would that be right?',
]) {
  assert.notEqual(numericResultAssertionStatus(text, q17.concepts.computes_area), 'contradicted',
    'requests, quotations, and conditionals must not become learner numeric-attempt events');
}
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
assert.deepEqual(routeDebrief.solution_completion, {
  status: 'verified',
  route_id: routeSession.solutionCompletion.route_id,
  route_label: q17.solution_routes.find(item => item.id === routeSession.solutionCompletion.route_id).label.en,
  evidence_type: 'numeric_results',
  requirement_count: 3,
});
assert.equal(JSON.stringify(routeSession), routeBefore, 'debrief must not mutate route or graph state');
assert.ok(!JSON.stringify(routeDebrief).includes(q17Lesson.turns[1].submitted_message), 'debrief must not expose raw learner route text');
const provenanceRoute = { ...routeSession, analytics: createSessionAnalytics() };
provenanceRoute.solutionCompletionProvenance = createSolutionCompletionProvenance(
  routeSession.solutionCompletion, 5, '2026-09-30T18:00:00.000Z');
provenanceRoute.analytics.events = [
  { type: 'teaching_support', turn: 3, route_id: provenanceRoute.solutionCompletionProvenance.route_id,
    source_id: `solution_routes.${routeSession.solutionCompletion.route_id}.teaching_explanation`,
    source_sha256: provenanceRoute.solutionCompletionProvenance.source_sha256,
    contract_sha256: provenanceRoute.solutionCompletionProvenance.contract_sha256 },
  { type: 'verified_solution_completion', turn: 5, route_id: provenanceRoute.solutionCompletionProvenance.route_id,
    source_sha256: provenanceRoute.solutionCompletionProvenance.source_sha256,
    contract_sha256: provenanceRoute.solutionCompletionProvenance.contract_sha256,
    proof_sha256: provenanceRoute.solutionCompletionProvenance.proof_sha256 },
];
const provenanceDebrief = buildTutorDebrief(provenanceRoute, q17, 'en');
assert.equal(provenanceDebrief.solution_completion.original_turn, 5);
assert.equal(provenanceDebrief.solution_completion.accepted_at, '2026-09-30T18:00:00.000Z');
assert.equal(provenanceDebrief.support[0].subsequent_solution_evidence_turn, 5,
  'later route evidence is projected only when source, contract and proof identities match');
const noReceipt = { ...routeSession, solutionCompletion: null };
assert.deepEqual(buildTutorDebrief(noReceipt, q17).verified_solution_results, [], 'expected values require an accepted receipt');
assert.equal(buildTutorDebrief(noReceipt, q17).solution_completion, null);
const resumedRoute = { ...routeSession, history: [], solutionCompletion: snapshotSolutionCompletion(q17, routeSession) };
assert.deepEqual(buildTutorDebrief(resumedRoute, q17).verified_solution_results, routeDebrief.verified_solution_results,
  'compact accepted receipt must preserve result projection after resume');
const changedSource = structuredClone(q17);
changedSource.concepts.finds_bd.numeric_validation.expected = 30;
assert.deepEqual(buildTutorDebrief(routeSession, changedSource).verified_solution_results, [],
  'source change must invalidate receipt-bound results');
console.log('TUTOR DEBRIEF: GREEN (evidence, support, uncertainty, unassessed, locale, privacy and resume)');
const algebraCart = JSON.parse(readFileSync('data/cartridges/sec3/s3q02_polynomial_expansion.json', 'utf8'));
const algebraLesson = JSON.parse(readFileSync(
  'data/benchmarks/lessons/s3q02_challenger_2026-09-19T04-10-23-738Z.json',
  'utf8',
));
const algebraSession = buildInitialSession(algebraCart);
algebraSession.history = [
  { role: 'assistant', content: algebraLesson.start.attempt.json.response },
  { role: 'user', content: algebraLesson.turns[0].submitted_message },
  { role: 'assistant', content: algebraLesson.turns[0].tutor_response },
];
algebraSession.analytics = createSessionAnalytics();
algebraSession.solutionCompletion = assessSolutionCompletion(
  algebraCart, algebraSession, algebraLesson.turns[1].submitted_message, 'en',
);
const algebraDebrief = buildTutorDebrief(algebraSession, algebraCart, 'en');
assert.deepEqual(algebraDebrief.solution_completion, {
  status: 'verified',
  route_id: 'product_then_square',
  route_label: 'Multiply the binomials, then square',
  evidence_type: 'algebraic_equivalence',
  requirement_count: 2,
});
assert.deepEqual(algebraDebrief.verified_solution_results, []);
assert.equal(algebraDebrief.follow_up.length, 0);
assert.ok(algebraDebrief.unassessed.some(item => item.concept_id === 'multiplies_trinomials'));

const authoredSupport = buildInitialSession(q17);
authoredSupport.analytics = createSessionAnalytics();
authoredSupport.analytics.events.push({type:'teaching_support', concept_id:'finds_height', source_id:'conversation_anchors.clarification_responses.height', turn:1});
const authoredDebrief = buildTutorDebrief(authoredSupport, q17);
assert.equal(authoredDebrief.support[0].concept_id, 'finds_height');
assert.equal(authoredDebrief.support[0].subsequent_evidence_turn, null);
assert.ok(authoredDebrief.unresolved_support.some(item => item.concept_id === 'finds_height'));
assert.ok(authoredDebrief.follow_up.some(item => item.concept_id === 'finds_height'));
assert.equal(authoredDebrief.graph_progress.length, 0, 'teaching does not certify learning');
assert.deepEqual(buildTutorDebrief(JSON.parse(JSON.stringify(authoredSupport)), q17), authoredDebrief);
console.log('Authored support is reported, retained on resume, and never mistaken for demonstrated learning.');

// ── REGRESSION — support logged AFTER independent evidence must not become a
// "check independent application" follow-up. Saved failure:
// data/benchmarks/lessons/s3q02_normal_2026-09-19-prod-accept.json, where the
// learner expanded (4x − 1)² unaided in the first message and the exported
// debrief still attributed that skill to logged support. Reporting help that
// never preceded the work misdirects the tutor's next lesson.
const lateSupport = buildInitialSession(algebraCart);
lateSupport.analytics = createSessionAnalytics();
lateSupport.conceptStates.expands_first_square = 'LIT';
lateSupport.analytics.events = [
  { type: 'concept_lit', concept_id: 'expands_first_square', turn: 1 },
  { type: 'teaching_support', concept_id: 'expands_first_square',
    source_id: 'concepts.expands_first_square.formula_explanation', turn: 3 },
];
const lateDebrief = buildTutorDebrief(lateSupport, algebraCart, 'en');
assert.equal(
  lateDebrief.graph_progress.find(item => item.concept_id === 'expands_first_square').support_status,
  'progress_without_prior_logged_support',
  'evidence preceding support retains literal progress support status',
);
assert.ok(
  !lateDebrief.follow_up.some(item => item.concept_id === 'expands_first_square'),
  'support logged after independent evidence must not request an independence re-check',
);
assert.ok(
  lateDebrief.support.some(item => item.concept_id === 'expands_first_square' && item.turn === 3),
  'the support event itself remains visible to the tutor',
);

// NEGATIVE CONTROL — support that genuinely precedes the evidence must still
// produce the follow-up, so the fix cannot hide real assistance.
const earlySupport = buildInitialSession(algebraCart);
earlySupport.analytics = createSessionAnalytics();
earlySupport.conceptStates.expands_first_square = 'LIT';
earlySupport.analytics.events = [
  { type: 'teaching_support', concept_id: 'expands_first_square',
    source_id: 'concepts.expands_first_square.formula_explanation', turn: 1 },
  { type: 'concept_lit', concept_id: 'expands_first_square', turn: 3 },
];
const earlyDebrief = buildTutorDebrief(earlySupport, algebraCart, 'en');
assert.equal(
  earlyDebrief.graph_progress.find(item => item.concept_id === 'expands_first_square').support_status,
  'progress_after_logged_support',
);
assert.ok(
  earlyDebrief.follow_up.some(item => item.concept_id === 'expands_first_square'),
  'support before evidence must still request an independence check',
);
console.log('Follow-up respects support/evidence order: later help does not discredit earlier independent work.');

// A recorded limitation is not supplied assistance, including after save/reopen.
for (const sourceId of ['completion.open_concern.unresolved', 'recovery.support_exhausted', 'recovery.open_concern.repeat']) {
  const limited = structuredClone(session);
  limited.analytics.events = [{ type: 'teaching_support', concept_id: 'result',
    source_id: sourceId, turn: 1, private_text: 'PRIVATE CONCERN' },
    { type: 'concept_lit', concept_id: 'result', turn: 2 }];
  const report = buildTutorDebrief(limited, cart);
  assert.equal(report.support.length, 0, 'unavailable help cannot be reported as supplied');
  assert.equal(report.graph_progress.find(item => item.concept_id === 'result').support_status,
  'progress_without_prior_logged_support', 'a limitation cannot establish assisted work');
  assert.equal(report.unresolved_support.length, 1, 'a correct result does not erase an open concern');
  assert.equal(report.unresolved_support[0].source_id, sourceId);
  assert.equal(report.support.length, 0, 'an unresolved/repeated handoff is not falsely reported as supplied teaching');
  const saved = buildSessionInsightSnapshot(limited, { cart });
  assert.equal(saved.events[0].source_id, sourceId, 'save preserves content-free source identity');
  assert.ok(!JSON.stringify(saved).includes('PRIVATE CONCERN'), 'no learner text is persisted');
  const reopened = { ...limited, history: [], analytics: { ...limited.analytics, events: saved.events } };
  assert.deepEqual(buildTutorDebrief(reopened, cart), report, 'reopened report preserves limitation');
}
const repeatedConcern = structuredClone(session);
repeatedConcern.analytics.events = [{
  type: 'teaching_support', concept_id: null, source_id: 'recovery.open_concern.repeat', turn: 4,
}];
const repeatedConcernDebrief = buildTutorDebrief(repeatedConcern, cart, 'en');
assert.deepEqual(repeatedConcernDebrief.unresolved_support, [{
  concept_id: null,
  description: 'Learner question remained open after a repeated response',
  source_id: 'recovery.open_concern.repeat',
  turn: 4,
  reason: 'tutor_support_unavailable',
}]);
assert.equal(repeatedConcernDebrief.support.length, 0, 'repeat containment is shown as unresolved, not generic explanation');
assert.equal(buildTutorDebrief(repeatedConcern, cart, 'fr').unresolved_support[0].description,
  'Question de l’élève restée ouverte après une réponse répétée');
const supportSnapshot = buildSessionInsightSnapshot(authoredSupport, { cart: q17 });
const restoredSupport = { ...authoredSupport, history: [],
  analytics: { ...authoredSupport.analytics, events: supportSnapshot.events } };
assert.deepEqual(buildTutorDebrief(restoredSupport, q17), authoredDebrief,
  'real authored assistance also survives the production snapshot sanitizer');
const allLitConcern = buildInitialSession(q17);
allLitConcern.conceptStates = Object.fromEntries(Object.keys(q17.concepts).map(id => [id, 'LIT']));
allLitConcern.litCount = Object.keys(q17.concepts).length;
allLitConcern.totalConcepts = Object.keys(q17.concepts).length;
allLitConcern.openConcernPending = true;
allLitConcern.analytics = createSessionAnalytics();
allLitConcern.analytics.events = [{
  type: 'teaching_support', concept_id: null,
  source_id: 'completion.concern.authored_selection',
  authored_source_id: 'concepts.finds_height.misconceptions.height_formula', turn: 8,
}];
const allLitConcernDebrief = buildTutorDebrief(allLitConcern, q17, 'en');
const openConcernRecord = allLitConcernDebrief.unresolved_support.find(item => item.reason === 'concern_outcome_unconfirmed');
assert.ok(openConcernRecord, 'an open concern remains visible even when all graph concepts are LIT');
assert.match(openConcernRecord.description, /resolution and understanding are unconfirmed/);
assert.equal(openConcernRecord.authored_source_id, 'concepts.finds_height.misconceptions.height_formula',
  'Tutor can audit the exact authored response without inferring it from the generic event');
assert.equal(allLitConcernDebrief.support[0].authored_source_id,
  'concepts.finds_height.misconceptions.height_formula');
const allLitConcernSnapshot = buildSessionInsightSnapshot(allLitConcern, { cart: q17 });
assert.equal(allLitConcernSnapshot.open_concern_pending, true,
  'the unresolved state is explicit in the privacy-safe saved snapshot');
assert.equal(allLitConcernSnapshot.events[0].authored_source_id,
  'concepts.finds_height.misconceptions.height_formula', 'the exact source id survives privacy-safe export');
const reopenedConcern = { ...allLitConcern, history: [],
  openConcernPending: allLitConcernSnapshot.open_concern_pending === true,
  analytics: { ...allLitConcern.analytics, events: allLitConcernSnapshot.events } };
assert.deepEqual(buildTutorDebrief(reopenedConcern, q17), allLitConcernDebrief,
  'open concern and its source attribution survive resume');
assert.equal(allLitConcernSnapshot.session_complete, false,
  'an unresolved concern prevents a false completed-session claim');
const learnerResolvedConcern = structuredClone(allLitConcern);
learnerResolvedConcern.openConcernPending = false;
learnerResolvedConcern.analytics.events.push({
  type: 'concern_resolution', source_id: 'learner.confirmed_concern_resolution', turn: 9,
});
assert.deepEqual(outstandingOpenConcernTurns({ analytics: { events: [
  { type: 'teaching_support', source_id: 'completion.open_concern.unresolved', turn: 8 },
  { type: 'concern_resolution', source_id: 'learner.confirmed_concern_resolution', turn: 9 },
] } }), [], 'an explicit later learner confirmation closes one pending concern');
const resolvedConcernReport = buildTutorDebrief(learnerResolvedConcern, q17, 'en');
assert.ok(!resolvedConcernReport.unresolved_support.some(item => item.reason === 'concern_outcome_unconfirmed'),
  'learner-confirmed resolution is no longer labelled unresolved');
assert.equal(resolvedConcernReport.support[0].resolution_status,
  'learner_indicated_resolved_not_independently_verified');
assert.match(resolvedConcernReport.support[0].description, /learner indicated the concern was resolved at turn 9/);
const resolvedConcernSnapshot = buildSessionInsightSnapshot(learnerResolvedConcern, { cart: q17 });
const resumedResolvedConcern = { ...learnerResolvedConcern, history: [],
  analytics: { ...learnerResolvedConcern.analytics, events: resolvedConcernSnapshot.events } };
assert.deepEqual(buildTutorDebrief(resumedResolvedConcern, q17, 'en'), resolvedConcernReport,
  'resolution survives the saved-session/Tutor-export boundary');
assert.match(readFileSync('server.js', 'utf8'),
  /session\.openConcernPending = snapshot\.open_concern_pending === true/,
  'the production resume path restores the saved open-concern state');
const misconceptionOnly = structuredClone(session);
misconceptionOnly.analytics.events = [
  { type: 'misconception', concept_id: 'result', turn: 1 },
  { type: 'concept_lit', concept_id: 'result', turn: 2 },
];
assert.equal(buildTutorDebrief(misconceptionOnly, cart).graph_progress.find(item => item.concept_id === 'result').support_status,
  'progress_without_prior_logged_support', 'an observed mistake is not evidence that help was delivered');
console.log('Unavailable help, observed difficulty and actual assistance stay distinct across save/reopen.');

// Later evidence qualifies an earlier support limitation, without erasing a
// question that may still need a tutor. Different skills cannot resolve it.
const recovered = structuredClone(session);
recovered.analytics.events = [
  { type: 'teaching_support', concept_id: 'result', source_id: 'recovery.support_exhausted', turn: 1 },
  { type: 'concept_lit', concept_id: 'result', turn: 3 },
];
const recoveredBefore = JSON.stringify(recovered);
const recoveredReport = buildTutorDebrief(recovered, cart);
assert.equal(recoveredReport.unresolved_support[0].subsequent_evidence_turn, 3);
assert.match(recoveredReport.unresolved_support[0].description, /work demonstrated later/);
assert.equal(recoveredReport.support.length, 0, 'unavailable teaching is not assistance');
assert.equal(JSON.stringify(recovered), recoveredBefore, 'historical evidence remains untouched');
recovered.analytics.events[1].concept_id = 'relation';
assert.equal(buildTutorDebrief(recovered, cart).unresolved_support[0].subsequent_evidence_turn, undefined);
recovered.analytics.events[1].concept_id = 'result';
recovered.analytics.events[0].source_id = 'completion.open_concern.unresolved';
assert.equal(buildTutorDebrief(recovered, cart).unresolved_support[0].subsequent_evidence_turn, undefined,
  'later skill evidence does not answer a conceptual question');
console.log('Later skill evidence annotates support limitations without hiding unresolved questions.');
