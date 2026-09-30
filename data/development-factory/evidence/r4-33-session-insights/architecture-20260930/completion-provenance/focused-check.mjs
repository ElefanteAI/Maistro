import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { assessSolutionCompletion, createSolutionCompletionProvenance, snapshotSolutionCompletion } from '../../../../../../lib/solution-completion.js';
import { buildInitialSession } from '../../../../../../lib/session-fixture.js';
import { buildTutorDebrief, buildSessionInsightSnapshot, createSessionAnalytics } from '../../../../../../lib/session-analytics.js';

const cart = JSON.parse(readFileSync('data/cartridges/sec3/s3q02_polynomial_expansion.json', 'utf8'));
const lesson = JSON.parse(readFileSync('data/benchmarks/lessons/s3q02_challenger_2026-09-19T04-10-23-738Z.json', 'utf8'));
const history = [
  { role: 'assistant', content: lesson.start.attempt.json.response },
  { role: 'user', content: lesson.turns[0].submitted_message },
  { role: 'assistant', content: lesson.turns[0].tutor_response },
];
const live = buildInitialSession(cart);
live.history = history;
live.solutionCompletion = assessSolutionCompletion(cart, live, lesson.turns[1].submitted_message, 'en');
assert.ok(live.solutionCompletion);
live.solutionCompletionProvenance = createSolutionCompletionProvenance(
  live.solutionCompletion, 5, '2026-09-30T18:00:00.000Z');
live.analytics = createSessionAnalytics();
live.analytics.events = [
  { type: 'teaching_support', turn: 3, route_id: live.solutionCompletion.route_id,
    source_id: `solution_routes.${live.solutionCompletion.route_id}.teaching_explanation`,
    source_sha256: live.solutionCompletion.source_sha256, contract_sha256: live.solutionCompletion.contract_sha256 },
  { type: 'verified_solution_completion', turn: 5, route_id: live.solutionCompletionProvenance.route_id,
    source_sha256: live.solutionCompletionProvenance.source_sha256,
    contract_sha256: live.solutionCompletionProvenance.contract_sha256,
    proof_sha256: live.solutionCompletionProvenance.proof_sha256 },
];
const debrief = buildTutorDebrief(live, cart, 'en');
assert.equal(debrief.solution_completion.original_turn, 5);
assert.equal(debrief.solution_completion.accepted_at, '2026-09-30T18:00:00.000Z');
assert.equal(debrief.support[0].subsequent_solution_evidence_turn, 5);

const saved = snapshotSolutionCompletion(cart, live);
const reopened = { ...buildInitialSession(cart), history: [], solutionCompletion: saved,
  solutionCompletionProvenance: saved.provenance, analytics: createSessionAnalytics() };
assert.deepEqual(snapshotSolutionCompletion(cart, reopened), saved, 'repeated snapshot keeps original provenance identity and chronology');
assert.equal(buildTutorDebrief(reopened, cart, 'en').solution_completion.original_turn, 5);
assert.equal(buildSessionInsightSnapshot(reopened, { sessionId: 'focused', cartridgeId: cart.question_id,
  cart, timestamp: '2026-10-01T00:00:00.000Z' }).completed_at, '2026-09-30T18:00:00.000Z');

const legacyReceipt = snapshotSolutionCompletion(cart, { history: [], solutionCompletion: live.solutionCompletion });
const legacy = { ...reopened, solutionCompletion: legacyReceipt };
delete legacy.solutionCompletionProvenance;
legacy.analytics.events = [{ type: 'teaching_support', turn: 3, route_id: live.solutionCompletion.route_id,
  source_id: `solution_routes.${live.solutionCompletion.route_id}.teaching_explanation` }];
assert.equal(buildTutorDebrief(legacy, cart, 'en').solution_completion.original_turn, undefined);
assert.equal(buildTutorDebrief(legacy, cart, 'en').support[0].subsequent_solution_evidence_status, 'help_source_unconfirmed');
assert.equal(buildSessionInsightSnapshot(legacy, { sessionId: 'legacy', cartridgeId: cart.question_id,
  cart, timestamp: '2026-10-01T00:00:00.000Z' }).completed_at, null);

const earlier = structuredClone(live);
earlier.analytics.events = [
  { type: 'teaching_support', turn: 3, route_id: live.solutionCompletion.route_id,
    source_id: `solution_routes.${live.solutionCompletion.route_id}.teaching_explanation`,
    source_sha256: live.solutionCompletion.source_sha256, contract_sha256: live.solutionCompletion.contract_sha256 },
  { type: 'verified_solution_completion', turn: 2, route_id: live.solutionCompletionProvenance.route_id,
    source_sha256: live.solutionCompletionProvenance.source_sha256,
    contract_sha256: live.solutionCompletionProvenance.contract_sha256,
    proof_sha256: live.solutionCompletionProvenance.proof_sha256 },
];
assert.equal(buildTutorDebrief(earlier, cart, 'en').support[0].subsequent_solution_evidence_turn, undefined);
const unrelated = structuredClone(live);
unrelated.analytics.events[1].route_id = 'other_route';
assert.equal(buildTutorDebrief(unrelated, cart, 'en').support[0].subsequent_solution_evidence_turn, undefined);
const tamperedTurn = structuredClone(live);
tamperedTurn.analytics.events[1].turn = 6;
assert.equal(buildTutorDebrief(tamperedTurn, cart, 'en').support[0].subsequent_solution_evidence_turn, undefined);
const changedHelpSource = structuredClone(live);
changedHelpSource.analytics.events[0].source_sha256 = 'f'.repeat(64);
assert.equal(buildTutorDebrief(changedHelpSource, cart, 'en').support[0].subsequent_solution_evidence_turn, undefined);
const sourceChanged = structuredClone(cart);
sourceChanged.solution_routes[0].source_expression += ' ';
assert.equal(buildTutorDebrief(live, sourceChanged, 'en').solution_completion, null);

const open = { ...reopened, openConcernPending: true };
const openSnapshot = buildSessionInsightSnapshot(open, { sessionId: 'open', cartridgeId: cart.question_id, cart,
  timestamp: '2026-10-01T00:00:00.000Z' });
assert.equal(openSnapshot.session_complete, false);
assert.equal(openSnapshot.completed_at, null);
assert.equal(openSnapshot.open_concern_pending, true);
console.log('completion provenance focused checks: PASS (chronology, matching later proof, negative chronology/identity, legacy unknown, open concern, privacy)');



