#!/usr/bin/env node
/**
 * Completion-close regression (Fix 2).
 *
 * Owner: lib/completion-close.js, wired in server.js `buildLocalTutorReply`.
 * Class: FC-01/FC-09 — the tutor's closing turn disagreed with the learner's actual
 *        state: 16 of 17 completed lessons in the frozen transfer batch ended with one
 *        canned sentence, every one of them over a turn that still carried a question
 *        (15) or a stated doubt (1).
 *
 * Source evidence (frozen, not acceptance):
 * data/benchmarks/bank-recordings/unified-transfer-20260913-run2/
 *   s3q15_normal_1789336642502.json          T2  "Could you clarify which one the question is asking for?"
 *   s4q06_low_engagement_1789337219809.json  T7  "so A ≈ 49°, that's choice A, right?"
 *   s4q06_challenger_1789337342272.json      T6  "…or is it just the more familiar textbook move?"
 *   s4q17_challenger_1789338067672.json      T12 "…a perpendicular-drop decomposition you're holding back…?"
 *   s4q02_misconception_1789336246640.json   T6  "my instinct keeps telling me…"
 *
 * Invariants:
 *  1. Confirmation over correct work → confirm and finish; no new teaching cycle.
 *  2. A question or stated doubt → acknowledge it; never close silently over it.
 *  3. Plain correct final answer → the unchanged canned close.
 *  4. An answer contradicting the source key is never confirmed.
 *
 * Deterministic. No server, no provider, no network.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  buildCompletionClose,
  buildOpenConcernRouteState,
  classifyCompletionTurn,
  learnerConfirmsConcernResolved,
  shouldTutorHandleOpenConcern,
} from '../lib/completion-close.js';
import { reconcileAnswerStepEvidence } from '../lib/concept-evidence.js';
import { buildInitialSession } from '../lib/session-fixture.js';
import { buildTutorDebrief } from '../lib/session-analytics.js';
import {
  isLessonComplete,
  learnerRequestsRouteComparison,
  authoredSolutionRouteSupport,
} from '../lib/solution-completion.js';
import { classifyLearnerIntent } from '../lib/student-move-classifier.js';
import { evaluateTutorReply, tutorReplyRequiresActiveQuestion } from '../lib/tutor-math-guard.js';
import { buildTutorGuardRepairPrompt } from '../lib/tutor-prompt.js';
import { completionConcernPrompt } from '../lib/session-orchestrator.js';
import { hasAuthoredOpenConcernSupport } from '../lib/authored-teaching-selection.js';

const root = new URL('../', import.meta.url);
{
  const lesson = JSON.parse(readFileSync(new URL('data/benchmarks/bank-recordings/diagnostic-20260920-collection/s4q02_misconception.json', root), 'utf8'));
  assert.equal(classifyCompletionTurn({message: lesson.turns[2].submitted_message}), 'open_concern',
    'an early right? must not mask the later why/how concern');
  assert.equal(classifyCompletionTurn({message: 'The area is 40, right? Why do we divide by two?'}), 'open_concern');
  assert.equal(classifyCompletionTurn({message: 'The area is 40, right? Is that correct?'}), 'confirm');
  const s3q15R5 = JSON.parse(readFileSync(new URL(
    'data/benchmarks/bank-recordings/expert-preview-local-gemma4-20260926-s3q15-recovery-r5/s3q15_misconception.json', root), 'utf8'));
  assert.equal(classifyCompletionTurn({message: s3q15R5.turns[1].submitted_message}), 'open_concern',
    'a why-question about the interval count still requires explanation');
  assert.equal(classifyCompletionTurn({message: s3q15R5.turns[2].submitted_message}), 'confirm',
    'a correct restatement asking whether it is the key distinction should be confirmed, not re-taught');
  assert.equal(classifyCompletionTurn({message: s3q15R5.turns[3].submitted_message}), 'open_concern',
    'a new why-question in a transfer example still requires explanation');
  assert.equal(classifyCompletionTurn({
    message: '1500 ÷ 6 = 250 hours remaining. Is that the key distinction?', contradictsFinal: true,
  }), 'open_concern', 'a wrong claim cannot become a confirmation just because it asks about the key distinction');
  assert.equal(classifyCompletionTurn({message: '1494 hours is right, or am I still missing something about the question?'}), 'open_concern',
    'a confirmation followed by a missing-understanding concern stays open');
  assert.equal(classifyCompletionTurn({message: 'The remaining time is 1494 hours, but I am still not 100% sure because it feels like the tank should take 1500 hours.'}), 'open_concern',
    'correct work with quantified uncertainty must not silently complete the lesson');
  assert.equal(classifyCompletionTurn({message: 'The remaining time is 1494 hours; I am sure this is the time after the six-hour check.'}), 'plain',
    'certainty alongside correct work remains eligible for ordinary completion');
  assert.equal(learnerConfirmsConcernResolved('I think the units check is what I needed. I am satisfied with 1494 hours now. Thanks.'), true,
    'an explicit learner confirmation can close an open concern');
  assert.equal(learnerConfirmsConcernResolved('I understand now, but I am still unsure why hours divided by hours is not time.'), false,
    'a remaining doubt must keep the concern open');
  assert.equal(learnerConfirmsConcernResolved('That makes sense — 250 counts six-hour blocks in the total, and I am confident now that I understand why 1,494 hours remain.'), true,
    'a learner may confirm understanding while explaining the reason in the same message');
  assert.equal(learnerConfirmsConcernResolved('That makes sense, but why does the ratio not give remaining hours?'), false,
    'a genuine follow-up question is not mistaken for resolution');
  assert.equal(learnerConfirmsConcernResolved('Je comprends maintenant, ça répond à ma question.' , 'fr'), true,
    'explicit French confirmation is recognized');
  assert.equal(classifyCompletionTurn({message: 'Il reste 1494 heures, mais je ne suis pas sûr à 100 %.'}), 'open_concern',
    'French quantified uncertainty is also preserved');
  const cart = JSON.parse(readFileSync(new URL('data/cartridges/sec4/s4q02_correlation_ordering.json', root), 'utf8'));
  const current = buildInitialSession(cart);
  for (const id of cart.concept_order) current.conceptStates[id] = 'LIT';
  current.turnCount = 3;
  const reply = buildCompletionClose({kind: 'open_concern', cart, session: current,
    message: lesson.turns[2].submitted_message, locale: 'en', plainClose: 'Your calculation is correct.'});
  assert.match(reply, /smallest.*strongest/s, 'the actual concern must not disappear');
  const brief = buildTutorDebrief(current, cart, 'en');
  assert.equal(brief.graph_progress.length, 4, 'all four literal graph progress items are retained');
  assert.equal(brief.demonstrated.length, 0, 'graph progress does not claim a specific demonstrated method');
  assert.ok(brief.unresolved_support.length > 0, 'the coexisting concern remains visible to the tutor');
}
const load = rel => JSON.parse(readFileSync(new URL(rel, root), 'utf8'));
const s3q02 = load('data/cartridges/sec3/s3q02_polynomial_expansion.json');
const s3q15 = load('data/cartridges/sec3/s3q15_water_tank.json');
const s4q02 = load('data/cartridges/sec4/s4q02_correlation_ordering.json');
const s4q17 = load('data/cartridges/sec4/s4q17_trapezoid_area.json');
const s4q06 = load('data/cartridges/sec4/s4q06_sine_law.json');
const allLitStates = cart => Object.fromEntries((cart.concept_order || Object.keys(cart.concepts)).map(id => [id, 'LIT']));
const session = (cart, states) => {
  const conceptStates = { ...states };
  return {
    conceptStates,
    litCount: Object.values(conceptStates).filter(s => s === 'LIT').length,
    totalConcepts: Object.keys(conceptStates).length,
    history: [],
    turnCount: 6,
  };
};
const CANNED = 'Complete. You reasoned through the full problem.';
const RESTART_MARKERS = /(?:\?|what is the next|now try|we are working on|let's keep going|give it a try|checkpoint)/i;
let checks = 0;
const ok = label => { console.log(`ok ${label}`); checks++; };

{
  const closeCopy = 'INTERNAL_CLOSE_COPY_92f1: a verified route; no more questions';
  const latest = 'The total divided by elapsed time gives 250. Why does that not give the remaining duration?';
  const prompt = completionConcernPrompt({
    problem_text: { en: 'A tank drains at a constant rate.' },
    diagram: { description: { en: 'Capacity and rate are labelled.' } },
  }, 'en', {
    label: { en: 'remaining-water route' },
    completion_explanation: { en: closeCopy },
  }, latest);
  assert.ok(prompt.includes(latest), 'the exact latest learner concern is made explicit in the answer context');
  assert.ok(prompt.includes('A verified solution is not an answer to a new student concern'));
  assert.ok(prompt.includes('remaining-water route'), 'supported route identity remains available as context');
  assert.ok(!prompt.includes(closeCopy), 'closing prose must not be fed back as answer material');
  assert.ok(!prompt.includes('INTERNAL COMPLETION COPY'), 'the concern prompt must not contain completion-copy payload');
  assert.ok(prompt.includes('Capacity and rate are labelled.'), 'the source problem and diagram remain available');
  ok('mixed-intent contract: verified-close text is separated from latest-concern teaching');
}

// Packaged a8: a full correct solution coexisted with a question about a
// previously recorded misconception. s3q02 no longer authors that correction
// at concept level (the support moved to conversation anchors), so the close
// must contain the concern honestly instead of guessing; the same
// retrospective shape still resolves where authored support exists (s4q06).
{
  const saved = load('data/benchmarks/bank-recordings/expert-preview-local-gemma4-20260924-a8/s3q02_saved_replay.json');
  const message = saved.turns[4].student;
  const sess = session(s3q02, allLitStates(s3q02));
  sess.analytics = { events: [{ turn: 1, type: 'misconception',
    concept_id: 'understands_strategy', misconception_key: 'square_each_term' }] };
  const reply = buildCompletionClose({ kind: 'open_concern', cart: s3q02, session: sess, message, locale: 'en' });
  assert.match(reply, /cannot yet give a supported explanation/i,
    'a recorded misconception without authored support is contained, never guessed');
  assert.match(String(sess.analytics.events.at(-1).source_id), /completion\.open_concern\.unresolved/);
  assert.equal(sess.openConcernPending, true,
    'the unresolved close must arm the completion hold');
  ok('saved final turn with unauthored misconception support is contained without erasing correct work');

  const resolved = session(s4q06, allLitStates(s4q06));
  resolved.analytics = { events: [{ turn: 1, type: 'misconception',
    concept_id: 'applies_inverse_sine', misconception_key: 'BCA ≈ 49°' }] };
  const resolvedMessage = 'I get choice A. So maybe my original rule was wrong?';
  const resolvedReply = buildCompletionClose({ kind: 'open_concern', cart: s4q06, session: resolved,
    message: resolvedMessage, locale: 'en' });
  assert.match(resolvedReply, /Yes — that earlier idea was the error/i);
  assert.match(String(resolved.analytics.events.at(-1).source_id), /applies_inverse_sine\.misconceptions/);
  assert.equal(evaluateTutorReply(resolvedReply, { cart: s4q06, activeStepId: null,
    session: resolved, studentMessage: resolvedMessage, locale: 'en', enforcePromptFocus: false }).allow, true,
  'the sourced close must survive the same student-delivery guard');
  ok('a recorded misconception with authored support resolves at completion');

  const transfer = session(s3q15, allLitStates(s3q15));
  transfer.analytics = { events: [{ turn: 1, type: 'misconception',
    concept_id: 'understands_situation', misconception_key: 'exponential_model' }] };
  const transferred = buildCompletionClose({ kind: 'open_concern', cart: s3q15, session: transfer,
    message: 'I now see that the tank loses 10 L each hour. Was my original exponential idea wrong?', locale: 'en' });
  assert.match(transferred, /fixed 10 L each hour/i);
  ok('the same referential concern rule transfers to a different concept and domain');

  const unrelated = session(s4q06, allLitStates(s4q06));
  unrelated.analytics = { events: [{ turn: 1, type: 'misconception',
    concept_id: 'applies_inverse_sine', misconception_key: 'BCA ≈ 49°' }] };
  const unrelatedReply = buildCompletionClose({ kind: 'open_concern', cart: s4q06, session: unrelated,
    message: 'I found B. Why is the second route faster?', locale: 'en' });
  assert.doesNotMatch(unrelatedReply, /middle letter names the angle/i);
  ok('an unrelated new question never receives the old misconception explanation');

  const earlierTurn = session(s3q02, allLitStates(s3q02));
  earlierTurn.analytics = { events: [{ turn: 1, type: 'misconception',
    concept_id: 'understands_strategy', misconception_key: 'square_each_term' }] };
  const thirdTurnReply = buildCompletionClose({ kind: 'open_concern', cart: s3q02,
    session: earlierTurn, message: saved.turns[2].student, locale: 'en' });
  assert.doesNotMatch(thirdTurnReply, /^Yes — that earlier idea was the error/i,
    'a question about FOIL and a separate first-step question cannot be fused into retrospective intent');
  ok('saved earlier turn does not steal the later retrospective correction');
}

{
  const repair = buildTutorGuardRepairPrompt({ locale: 'en', activeStepId: 'expands_first_square',
    openConcern: true, failureCodes: ['blocked_future_step_answer_reveal'] });
  assert.match(repair, /Answer the learner.s mathematical question first/);
  assert.match(repair, /follow-up question is optional/);
  assert.doesNotMatch(repair, /ask ONE useful question|Do not praise, confirm any answer/);
  assert.match(repair, /Do not affirm wrong or unverified work/);
  const ordinary = buildTutorGuardRepairPrompt({ locale: 'en', activeStepId: 'expands_first_square' });
  assert.match(ordinary, /ask ONE useful question/,
    'ordinary step repair retains its existing next-action contract');
  ok('guard repair preserves a mathematical open question instead of forcing an ordinary step prompt');
}

// R24 T3: a question about whether parallel sides share a height was misrouted
// as a solution-route comparison because "formula" and "another step" appeared
// in different parts of the same turn. Explicit route comparisons must remain eligible.
{
  const geometryMessage = 'So if DE is parallel to BC along the x-axis and D = (−h, −h), then the height of the trapezoid is just h ≈ 20.68 cm, and the area is (BC + DE)/2 × h = (70.45 + 90)/2 × 20.68 ≈ 1610 cm². But wait — does DE actually sit at y = −h, or is E somewhere else? Can I just assume D and E share the same y-coordinate because DE ∥ BC, or do I need to locate E first with another step?';
  const routeQuestion = 'In what situation is the Law of Cosines a better choice than the coordinate method?';
  assert.equal(learnerRequestsRouteComparison(geometryMessage, 'en'), false,
    'R24 regression: unrelated geometry concern must not select the stored method-comparison explanation');
  assert.equal(authoredSolutionRouteSupport(s4q17, geometryMessage, 'en'), null,
    'R24 regression: no route explanation should be injected for the latest geometric concern');
  assert.equal(learnerRequestsRouteComparison(routeQuestion, 'en'), true,
    'positive control: explicit technique comparison still selects route support');
  assert.ok(authoredSolutionRouteSupport(s4q17, routeQuestion, 'en'),
    'positive control: matching source-owned route explanation remains available');
  assert.equal(learnerRequestsRouteComparison(
    'Does the y-coordinate of E have to match D, or can it be different?', 'en',
  ), false, 'negative control: coordinate vocabulary alone is not a solution-method request');
  assert.equal(learnerRequestsRouteComparison(
    'Do I need to calculate the height first before using the area formula?', 'en',
  ), false, 'negative control: task sequencing is not a route comparison');
  ok('R24 route-intent boundary: latest question owns method routing');
}

{
  const routeTurns = [
    'I can use the cosine rule in triangle ABD. Why begin with the right triangle first? Could that be slower?',
    'I would find AB with cosine, then BD. Could you show me where my route costs extra steps?',
    'If cosine law and coordinates give the same quadratic, where does the standard order save a step?',
    'We have all three sides. Why read the diagram step by step if I can go straight to the cosine rule?',
    'Why identify the opposite side first? Can I just go straight to the cosine law?',
    'But why are we starting with the opposite side? Couldn’t we just use the Law of Cosines directly on the three sides?',
  ];
  for (const message of routeTurns) {
    assert.equal(learnerRequestsRouteComparison(message, 'en'), true,
      'natural route-order challenge must retain the earlier named method');
  }
  assert.equal(learnerRequestsRouteComparison(
    'I used cosine earlier. Is the height 30 cm?', 'en',
  ), false, 'an ordinary numeric check is not a method comparison');
  assert.equal(learnerRequestsRouteComparison(
    'How do I use the cosine law?', 'en',
  ), false, 'a request to explain one method is not automatically a route comparison');
  assert.equal(learnerRequestsRouteComparison(
    'On a peut aller directement à la loi des cosinus, pourquoi avancer pas à pas?', 'fr',
  ), true, 'a named direct route versus staged teaching is recognized in French');
  assert.equal(learnerRequestsRouteComparison(
    'Pourquoi identifier le côté opposé en premier? Puis-je utiliser directement la loi des cosinus?', 'fr',
  ), true, 'a question about a required first step versus direct application is recognized in French');
  assert.equal(learnerRequestsRouteComparison(
    'My law-of-cosines step gives BD, then h = BD sin 45°. Your coordinate setup reaches the same quadratic. Is going through BD first less reliable than going through h directly?', 'en',
  ), true, 'a comparative question retains a named method from the preceding work');
  assert.equal(learnerRequestsRouteComparison(
    'I used the coordinate setup. Is the height 20.7 cm?', 'en',
  ), false, 'method vocabulary must not turn a result check into a route debate');
  ok('route-cost questions carry named method across adjacent sentences');
}

{
  const pending = session(s3q15, allLitStates(s3q15));
  pending.openConcernPending = true;
  assert.equal(isLessonComplete(s3q15, pending), false,
    'an unresolved learner concern prevents completion even when every concept is lit');
  const noSupport = session(s3q15, allLitStates(s3q15));
  buildCompletionClose({ kind: 'open_concern', cart: s3q15, session: noSupport,
    message: 'Can you explain why this question matters to a learner?', locale: 'en' });
  assert.equal(noSupport.openConcernPending, true,
    'recording an honest no-support limitation must arm the completion hold');
  assert.equal(isLessonComplete(s3q15, noSupport), false,
    'all-lit work cannot override the hold created by an unanswered concern');
  ok('open concern blocks completion state');
}

{
  const unresolvedMath = '15,000 − 60 = 14,940 and 14,940 ÷ 10 = 1,494, but I still do not understand why six hours drains 60 L instead of 10 L once.';
  assert.equal(classifyCompletionTurn({ message: unresolvedMath, locale: 'en' }), 'open_concern',
    'a correct result and an explicit unresolved concept remain separate payloads');
  const orchestrator = readFileSync(new URL('lib/session-orchestrator.js', root), 'utf8');
  assert.match(orchestrator, /A verified solution is not an answer to a new student concern/,
    'the live open-concern prompt must keep answer verification separate from the question still being asked');
  assert.match(orchestrator, /if \(emitOptions\.openConcernTurn\) projectLearnerQuestionPending\(session\);/,
    'a same-turn explanation must not be treated as learner confirmation');
  assert.match(orchestrator, /session\.openConcernPending === true[\s\S]{0,120}earlyCompletionKind !== 'open_concern'[\s\S]{0,200}learnerConfirmsConcernResolved\(message, locale\)/,
    'a later concern-free learner turn may release the hold without a compulsory reflection interview');
  ok('mixed verified result plus unresolved rate concept stays open through reply');
}

// ── POSITIVE 1 — an explicit confirmation request confirms and finishes ─────────
{
  const turning = "sin A = 120 × sin(126°) / 128 ≈ 0.758. so A ≈ 49°, that's choice A, right? idk if im even doing this right but yeah that seems to match.";
  assert.equal(classifyCompletionTurn({ message: turning, locale: 'en' }), 'confirm',
    'a confirmation request over correct work must be classified as confirm');
  const reply = buildCompletionClose({ kind: 'confirm', locale: 'en', plainClose: CANNED });
  assert.equal(RESTART_MARKERS.test(reply), false,
    `REGRESSION: the confirmation close must not restart teaching: ${reply}`);
  assert.match(reply, /correct/i, 'confirmation close must actually confirm');
  ok('positive: confirmation over correct work confirms and finishes');
}

// ── POSITIVE 1b — completion must answer a specific mathematical check ───────
{
  const turning = 'My full expansion matches option B. Did I handle the signs right, especially −8x × (−12x) = +96x²?';
  assert.equal(classifyCompletionTurn({ message: turning, locale: 'en' }), 'confirm');
  const s3q02 = load('data/cartridges/sec3/s3q02_polynomial_expansion.json');
  const reply = buildCompletionClose({
    kind: 'confirm',
    cart: s3q02,
    session: session(s3q02, allLitStates(s3q02)),
    message: turning,
    locale: 'en',
    plainClose: CANNED,
  });
  assert.match(reply, /negative times a negative is positive/i,
    'the close must answer the learner\'s explicit sign question');
  assert.match(reply, /correct and complete/i);
  ok('positive: completion answers the learner sign check before closing');
}

// ── POSITIVE 2 — a concern is answered, or its limitation is stated truthfully ──
{
  const cases = [
    [s3q15, 's3q15', "So if I plug in t = 6: a(6) = 15000 − 10(6) = 14940 liters left after 6 hours. Then 14940 ÷ 10 = 1494 hours, which is also just 15000 ÷ 10. Could you clarify which one the question is asking for?", 'Could you clarify which one'],
    [s4q06, 's4q06', "A = sin⁻¹(0.7585) ≈ 49.3°, so ∠BAC ≈ 49° — that matches option A. But here's what still bugs me: the quadratic route gives me all three sides up front, or is it just the more familiar textbook move?", 'quadratic route gives me all three sides'],
    [s4q17, 's4q17', "(BC + DE) = 160.4 cm, so area ≈ 1652 cm² — but I'm still waiting on the decomposition. is there a perpendicular-drop decomposition you're holding back that I should be seeing instead?", 'perpendicular-drop decomposition'],
    [s4q02, 's4q02', "So if I follow the absolute value ordering, the order is 2, 1, 3, which matches C. But I'm still not fully on board — my instinct keeps telling me that -0.88 should be the strongest.", 'my instinct keeps telling me'],
  ];
  for (const [cart, qid, message, fragment] of cases) {
    const sess = session(cart, allLitStates(cart));
    const kind = classifyCompletionTurn({ message, locale: 'en' });
    assert.equal(kind, 'open_concern', `${qid}: a doubt/question must not close silently`);
    const reply = buildCompletionClose({ kind, cart, session: sess, message, locale: 'en', plainClose: CANNED });
    assert.equal(CANNED === reply, false, `${qid}: the canned close alone is not an answer`);
    assert.equal(/not needed|not required|n'est pas nécessaire/i.test(reply), false,
      `REGRESSION: ${qid} dismissed the learner's question as unnecessary`);
    const recorded = (sess.analytics?.events || []).filter(e => e.type === 'teaching_support');
    assert.equal(recorded.length > 0, true, `${qid}: the unresolved concern must be recorded for the tutor`);
    assert.match(String(recorded[0].source_id), /^completion\.(concern|open_concern)\./,
      `${qid}: recorded support must carry a completion source`);
    assert.ok(reply.includes(fragment) || String(recorded[0].source_id).startsWith('completion.concern.'),
      `REGRESSION: ${qid} neither named the unresolved question nor delivered directly matched authored support: ${reply}`);
  }
  ok('positive: concerns are named and recorded, never dismissed');
}

// ── POSITIVE 3 — method comparisons use route-owned support before closing ─────
{
  // s3q02 retired its route teaching (only verified_expansion remains, with no
  // teaching explanation), so a method-comparison concern there must be
  // contained honestly; the route-owned answer is verified on s4q17, whose
  // authored route teaching remains live.
  const sess = session(s3q02, allLitStates(s3q02));
  sess.history.push({
    role: 'user',
    content: 'I multiply the binomials first and keep the square: (12x² - 11x + 2)².',
  });
  const message = 'B. Is the separate-expansion method actually less error-prone, or is it just the familiar path?';
  const kind = classifyCompletionTurn({ message, locale: 'en' });
  assert.equal(kind, 'open_concern');
  const reply = buildCompletionClose({ kind, cart: s3q02, session: sess, message, locale: 'en', plainClose: CANNED });
  assert.match(reply, /cannot yet give a supported explanation/i,
    'a method comparison without route teaching is contained, never guessed');
  assert.doesNotMatch(reply, /Complete/,
    'an open method concern must not be followed by a completion close');
  assert.match(String(sess.analytics?.events?.at(-1)?.source_id), /completion\.open_concern\.unresolved/);
  ok('a method comparison without route support is contained before completion');

  const routeSess = session(s4q17, allLitStates(s4q17));
  const routeMessage = 'In what situation is the Law of Cosines a better choice than the coordinate method?';
  assert.equal(classifyCompletionTurn({ message: routeMessage, locale: 'en' }), 'open_concern');
  const routeReply = buildCompletionClose({ kind: 'open_concern', cart: s4q17, session: routeSess,
    message: routeMessage, locale: 'en', plainClose: CANNED });
  assert.match(routeReply, /Both methods solve triangle ABD/);
  assert.doesNotMatch(routeReply, /cannot yet give a supported explanation/i);
  assert.doesNotMatch(routeReply, /Complete/,
    'an answered method concern must not be followed by a completion close');
  assert.match(String(routeSess.analytics?.events?.at(-1)?.source_id), /solution_route\.source_owned_numeric_solution/);
  ok('positive: route-owned method comparison is answered before completion');
}

// ── POSITIVE 4 — a final square-identity concern is answered before close ───────
{
  const sess = session(s3q02, allLitStates(s3q02));
  const message = "I get option B, but can you explain why (4x-1)^2 has the -8x middle term?";
  const reply = buildCompletionClose({ kind: 'open_concern', cart: s3q02, session: sess, message, locale: 'en', plainClose: CANNED });
  assert.match(reply, /two cross-products are both −ab/i);
  assert.doesNotMatch(reply, /cannot yet give a supported explanation/i);
  assert.doesNotMatch(reply, /Complete/,
    'an open concept question must not be followed by a completion close');
  ok('positive: final square-identity concern is answered before completion');
}

// ── NEGATIVE — author planning context is not completion teaching ───────────────
{
  const cart = structuredClone(s3q02);
  cart.strategy_overview = { en: 'DISTRACTORS TEST WHETHER THE STUDENT CAN PLAN.', fr: 'Les distracteurs testent la planification.' };
  delete cart.solution_routes;
  const sess = session(cart, allLitStates(cart));
  const message = 'Which method is better, and why?';
  const reply = buildCompletionClose({ kind: 'open_concern', cart, session: sess, message, locale: 'en', plainClose: CANNED });
  assert.doesNotMatch(reply, /DISTRACTORS TEST WHETHER THE STUDENT CAN PLAN/i);
  assert.match(reply, /cannot yet give a supported explanation/i);
  assert.doesNotMatch(reply, /^Complete\./,
    'an unresolved question must not be preceded by a success close that can silence it');
  ok('negative: strategy overview is unavailable when route teaching is absent');
}

// ── POSITIVE 5 — a final checking question gets an actual checking method ───────
{
  // s3q02's expansion-check route teaching was retired with the route redesign
  // (no authored checking method remains); without support the checking
  // question is contained honestly rather than answered with an invented one.
  const sess = session(s3q02, allLitStates(s3q02));
  sess.history.push({ role: 'user', content: 'My route starts with (12x² - 11x + 2)².' });
  const message = 'Is there a way to check the trinomial expansion without redoing the whole thing?';
  const reply = buildCompletionClose({ kind: 'open_concern', cart: s3q02, session: sess, message, locale: 'en', plainClose: CANNED });
  assert.match(reply, /cannot yet give a supported explanation/i,
    'a checking question without authored support is contained, never guessed');
  assert.doesNotMatch(reply, /Complete/,
    'an unanswered checking question must not be silently closed');
  assert.match(String(sess.analytics?.events?.at(-1)?.source_id), /completion\.open_concern\.unresolved/);
  ok('a final checking question without route teaching is contained before completion');
}

// ── POSITIVE 6 — authored support answers the concern when it exists ────────────
{
  const cart = s4q17;
  const sess = session(cart, allLitStates(cart));
  const message = 'I got the area but I still do not see why AB is not the height. Explain why AB does not work as the height of the trapezoid?';
  const reply = buildCompletionClose({ kind: 'open_concern', cart, session: sess, message, locale: 'en', plainClose: CANNED });
  assert.ok(reply.includes('span its two parallel base lines'),
    `REGRESSION: existing authored support was not used: ${reply}`);
  const recorded = (sess.analytics?.events || []).filter(e => e.type === 'teaching_support');
  assert.match(String(recorded[0]?.source_id), /^completion\.concern\./,
    'an authored answer must be recorded with its concern source');
  ok('positive: the concern is answered from existing authored support');
}

// ── Regression: productive work plus a question still receives direct authored support ──
{
  const cart = s3q15;
  const sess = session(cart, allLitStates(cart));
  const message = 'I worked out the water left after 6 hours: 15,000 minus 10 times 6 is 14,940 liters. Then 14,940 divided by 10 gives 1,494 hours more. But total time is 1,500 hours, and 6 hours passed: what does 1,500 divided by 6 = 250 mean? Is that a valid way to find the remaining time?';
  const reply = buildCompletionClose({ kind: 'open_concern', cart, session: sess, message, locale: 'en', plainClose: CANNED });
  assert.match(reply, /1,500 h ÷ 6 h = 250[\s\S]*249 intervals REMAIN[\s\S]*numerals can accidentally coincide/,
    'productive answer-plus-question receives dimensional teaching, including the numerical-coincidence nuance');
  assert.doesNotMatch(reply, /1,494/,
    'the direct explanation does not repeat a final value while its graph concept remains unearned');
  assert.doesNotMatch(reply, /cannot yet give a supported explanation/i);
  const event = sess.analytics?.events?.find(e => e.type === 'teaching_support');
  assert.equal(event?.concept_id, 'solves_remaining_time',
    'support is reported against its authored learning concept, not the first graph node');
  assert.match(String(event?.source_id), /duration_ratio/);
  assert.equal(hasAuthoredOpenConcernSupport([
    { kind: 'clarification', conceptId: 'solves_remaining_time' },
  ]), true, 'direct clarification qualifies as authored concern support');
  ok('regression: productive answer-plus-question keeps directly matched authored support');
}

// ── R21 regression — do not append a numeric completion close to a method answer ──
{
  const recorded = load('data/benchmarks/bank-recordings/expert-preview-dev-20260924-s4q17-challenger-r21/s4q17_challenger_2026-09-24T07-41-44-799Z.json');
  const tutorExport = load('data/benchmarks/bank-recordings/expert-preview-dev-20260924-s4q17-challenger-r21/s4q17_challenger_2026-09-24T07-41-44-799Z.tutor.json');
  const cart = s4q17;
  const message = recorded.messages.at(-2).content;
  const states = recorded.turns.at(-1).state_before.concept_states;
  const sess = session(cart, states);
  sess.history = recorded.messages.slice(0, -1).map(item => ({
    role: item.role === 'learner' ? 'user' : 'assistant',
    content: item.content,
  }));
  sess.solutionCompletion = tutorExport.body.solution_completion;
  const reply = buildCompletionClose({
    kind: 'open_concern', cart, session: sess, message, locale: 'en',
    plainClose: cart.solution_routes[0].completion_explanation.en,
  });
  const candidate = evaluateTutorReply(reply, {
    cart, activeStepId: 'finds_bc_and_ab', session: sess, studentMessage: message,
    requireActiveQuestion: false, locale: 'en',
  });
  assert.equal(candidate.allow, true,
    `R21 authored method explanation should pass without the ordinary numeric close: ${JSON.stringify(candidate.failures)}`);
  assert.match(reply, /Both methods solve triangle ABD[\s\S]*Neither route is inherently better/,
    'route comparison should explain trade-offs without restarting a step the learner already demonstrated');
  assert.doesNotMatch(reply, /AB is missing|first find it in ABC/,
    'route comparison must not erase already demonstrated work');
  assert.doesNotMatch(reply, /1660|This completes the problem/);
  const appendedClose = evaluateTutorReply(`${reply}\n\n${cart.solution_routes[0].completion_explanation.en}`, {
    cart, activeStepId: 'finds_bc_and_ab', session: sess, studentMessage: message,
    requireActiveQuestion: false, locale: 'en',
  });
  assert.ok(!appendedClose.failures.some(failure => failure.code === 'wrong_numeric_affirmation'),
    'a source-valid 1660 cm² estimate must not be misbound as a wrong BC result');
  const falseAreaClose = evaluateTutorReply(`${reply}\n\n${cart.solution_routes[0].completion_explanation.en.replace('1660', '1600')}`, {
    cart, activeStepId: 'finds_bc_and_ab', session: sess, studentMessage: message,
    requireActiveQuestion: false, locale: 'en',
  });
  assert.ok(falseAreaClose.failures.some(failure => failure.code === 'wrong_numeric_affirmation'),
    'a materially wrong source-owned area must still be rejected');
  ok('R21 regression: useful method answer passes delivery guard without the contradictory numeric close');
}

// ── POSITIVE 3 — a plain correct final answer keeps today's close ───────────────
{
  const plain = 'So the area is about 1659 cm squared. Thanks, that matches my work.';
  assert.equal(classifyCompletionTurn({ message: plain, locale: 'en' }), 'plain',
    'a plain correct final answer must stay plain');
  assert.equal(buildCompletionClose({ kind: 'plain', locale: 'en', plainClose: CANNED }), CANNED,
    'plain completion must stay identical to the existing canned close');
  ok('positive: plain correct completion keeps the unchanged close');
}

// ── NEGATIVE 1 — an answer contradicting the source key is never confirmed ──────
{
  const kind = classifyCompletionTurn({ message: 'I think it is option B', locale: 'en', contradictsFinal: true });
  assert.notEqual(kind, 'confirm', 'contradicting answer must never be confirmed');
  const reply = buildCompletionClose({ kind, locale: 'en', plainClose: CANNED });
  assert.equal(/\byes\b/i.test(reply), false, 'REGRESSION: contradicting answer confirmed with "Yes"');
  assert.equal(/your work is correct/i.test(reply), false, 'REGRESSION: contradicting answer praised');
  ok('negative: contradicting answers are not confirmed');
}

// ── NEGATIVE 2 — a bare topic question is not a confirmation request ────────────
{
  for (const message of ['what is a trinomial?', 'why do we take absolute values?', "qu'est-ce qu'un trinôme ?"]) {
    assert.notEqual(classifyCompletionTurn({ message, locale: 'en' }), 'confirm',
      `REGRESSION: "${message}" must not be treated as a confirmation request`);
  }
  ok('negative: topic questions are not confirmations');
}

// ── BREADTH — the rule is content-independent across both levels ────────────────
{
  for (const file of ['s3q15_water_tank.json', 's4q02_correlation_ordering.json', 's4q06_sine_law.json', 's4q17_trapezoid_area.json']) {
    const rel = file.startsWith('s3') ? `data/cartridges/sec3/${file}` : `data/cartridges/sec4/${file}`;
    const cart = JSON.parse(readFileSync(new URL(rel, root), 'utf8'));
    assert.ok(cart.concept_order?.length, `${file} must expose a concept order`);
    assert.equal(classifyCompletionTurn({ message: 'Is that the answer?', locale: 'en' }), 'confirm',
      `${file}: a direct confirmation question is content-independent`);
    assert.equal(classifyCompletionTurn({ message: 'I still do not see why.', locale: 'en' }), 'open_concern',
      `${file}: a stated doubt is content-independent`);
    const fr = buildCompletionClose({ kind: 'open_concern', locale: 'fr', plainClose: 'Terminé.' });
    assert.notEqual(fr, buildCompletionClose({ kind: 'open_concern', locale: 'en', plainClose: 'Terminé.' }),
      `${file}: the close must be localized`);
  }
  ok('breadth: 4 cartridges across both levels, EN + FR');
}

// ── STRUCTURAL — the completion branch consumes the classifier ──────────────────
{
  const source = readFileSync(new URL('server.js', root), 'utf8');
  const branch = source.slice(source.indexOf('const completedRoute = acceptedSolutionCompletion'));
  const completion = branch.slice(0, branch.indexOf('const mcLetter = finalAnswerLetter'));
  assert.ok(completion.includes('classifyCompletionTurn('),
    "completion branch must classify the learner's final turn");
  assert.ok(completion.includes('contradictsFinal: messageContradictsCartFinalOption(cart, message, locale)'),
    'completion branch must refuse to confirm an answer contradicting the source key');
  assert.ok(completion.includes('buildCompletionClose('),
    'completion branch must build the close from the classified kind');
  assert.ok(!/return COPY\.allCompleteClose;/.test(completion),
    'REGRESSION: the unconditional canned close must not return');
  ok('structural: server.js completion branch carries the fix');
  const orchestrator = readFileSync(new URL('lib/session-orchestrator.js', root), 'utf8');
  assert.ok(orchestrator.includes('shouldTutorHandleOpenConcern('),
    'an open concern may reach the configured tutor before either completion or authored-step routing');
  assert.ok(orchestrator.includes("route: 'tutor_llm', reason: 'completion_open_concern'"),
    'the eligible completion concern must take the actual guarded tutor route');
  assert.ok(orchestrator.includes('completionConcernSupport: true'),
    'only a delivered model response is eligible for Tutor support attribution');
  assert.ok(orchestrator.includes('openConcernTurn: true'),
    'every tutor or authored recovery for an open concern must preserve its unresolved-intent state through delivery');
  const rejectedConcernStart = orchestrator.indexOf(
    'if (emitOptions.openConcernTurn || learnerIntent.unresolved_concern === true) {',
  );
  const rejectedConcernEnd = orchestrator.indexOf('return safeFinalContractFallback', rejectedConcernStart);
  assert.ok(rejectedConcernStart >= 0 && rejectedConcernEnd > rejectedConcernStart);
  assert.match(orchestrator.slice(rejectedConcernStart, rejectedConcernEnd), /markLegacyLearnerQuestionPending\(session, true/,
    'a guard-rejected tutor answer must keep a route-complete session open while its question remains unanswered');
  const postAdvanceStart = orchestrator.indexOf('const progressed = applyPreLlmAdvancement();');
  const mixedMisconceptionBranch = orchestrator.slice(
    orchestrator.indexOf("if (clarificationAttempt?.level === 'misconception'", postAdvanceStart),
    orchestrator.indexOf('if (!acceptedSolutionCompletion(cart, session))', postAdvanceStart),
  );
  assert.match(mixedMisconceptionBranch, /&& !completionConcern/,
    'a step-misconception interceptor must not return early and drop a simultaneous open question');
  assert.ok(orchestrator.indexOf('let earlyCompletionReceipt = acceptedSolutionCompletion(cart, session);')
    < orchestrator.indexOf('const clarificationRecovery = selectRepeatedAuthoredClarificationRecovery('),
  'an open concern must be routed before early authored-clarification short-circuits');
  assert.ok(orchestrator.includes('currentTurnSolutionVerified'),
    'an accepted solution conclusion in the current turn must survive an older open-concern hold during preflight');
  assert.ok(orchestrator.includes('acceptedEarlyReceipt?.conclusion?.message === String(message || \'\')'),
    'the early route must bind to the accepted conclusion itself, not a fragile history index');
  assert.ok(orchestrator.includes('if (clarificationRecovery && !completionConcern)'),
    'an eligible learner concern must not be consumed by the earlier clarification path');
  assert.ok(orchestrator.includes("if (clarificationAttempt?.level === 'misconception' && !completionConcern)"),
    'a step-level misconception shortcut must not bypass an explicit learner concern; math assessment remains separate');
  assert.ok(orchestrator.includes('openConcern: true'),
    'in-progress concerns use the same source-grounded tutor prompt without completion claims');
  const generation = orchestrator.slice(orchestrator.indexOf('const promptTurnContext = buildTurnPedagogyContext'));
  assert.match(generation, /if \(authoredSelectionDelivery\) \{\s*const catalog = authoredConcernCatalog\s*\|\|\s*buildAuthoredTeachingCatalog/,
    'the final authored selector must reuse the completion-concern catalog when one was prepared, while ordinary turns build their own');
  assert.ok(orchestrator.includes('!completionConcern || hasAuthoredOpenConcernSupport(catalog)'),
    'a completed concern accepts concept-linked clarification and correction support, not only misconception cards');
  assert.match(orchestrator, /const singleAuthoredChoice = catalog\.length === 1[\s\S]*hasAuthoredOpenConcernSupport\(catalog\)/,
    'one directly matched source explanation is delivered without a redundant model-selection call');
  assert.match(orchestrator, /completionConcernReplyOptions\(completionConcern\)/,
    'an authored answer to a completed concern retains the concern lifecycle metadata for truthful Tutor reporting');
  assert.doesNotMatch(generation, /if \(usesAuthoredTeachingSelection\(cart\)\) \{\s*const catalog = buildAuthoredTeachingCatalog/,
    'REGRESSION: a cartridge declaration alone cannot override the turn route');
  ok('structural: orchestrator routes open concerns before step selection');
}

// ── ROUTING CONTRACT — model answers an open concern; state remains code-owned ──
{
  assert.equal(shouldTutorHandleOpenConcern({ kind: 'open_concern', tutorAvailable: true }), true);
  assert.equal(shouldTutorHandleOpenConcern({ kind: 'confirm', tutorAvailable: true }), false,
    'plain confirmation stays deterministic');
  assert.equal(shouldTutorHandleOpenConcern({ kind: 'plain', tutorAvailable: true }), false,
    'ordinary closing stays deterministic');
  assert.equal(shouldTutorHandleOpenConcern({ kind: 'open_concern', tutorAvailable: false }), false,
    'without a tutor, honest deterministic fallback remains available');
  assert.equal(shouldTutorHandleOpenConcern({ kind: 'open_concern', tutorAvailable: true }), true,
    'an in-progress student concern is routed even before graph completion');
  ok('policy: every classified open concern reaches the available tutor; math state remains server-owned');
}

// An answer to the learner's explicit concern is allowed to be a complete
// explanation; ordinary in-progress step help still owes one next prompt.
{
  assert.equal(tutorReplyRequiresActiveQuestion({ openConcernTurn: true }), false);
  assert.equal(tutorReplyRequiresActiveQuestion({}), true);
  assert.equal(tutorReplyRequiresActiveQuestion({ authoredExplanationSelected: true }), false);
  assert.equal(tutorReplyRequiresActiveQuestion({ completeReply: true }), false);
  const geometry = load('data/cartridges/sec4/s4q17_trapezoid_area.json');
  const session = buildInitialSession(geometry);
  const explanation = 'The Law of Cosines is valid here; the issue is whether the 135° angle is paired with its two adjacent sides.';
  const openConcernGuard = evaluateTutorReply(explanation, {
    cart: geometry, activeStepId: 'finds_bd', session,
    studentMessage: 'Is there a reason the Law of Cosines could give a wrong BD here?',
    requireActiveQuestion: tutorReplyRequiresActiveQuestion({ openConcernTurn: true }),
    locale: 'en',
  });
  assert.equal(openConcernGuard.allow, true, `complete open-concern explanation must remain deliverable: ${JSON.stringify(openConcernGuard.failures)}`);
  const ordinaryStepGuard = evaluateTutorReply(explanation, {
    cart: geometry, activeStepId: 'finds_bd', session,
    studentMessage: 'I am stuck.',
    requireActiveQuestion: tutorReplyRequiresActiveQuestion({}),
    locale: 'en',
  });
  assert.ok(ordinaryStepGuard.failures.some(failure => failure.code === 'premastery_reply_without_question'),
    'ordinary step guidance keeps its next-action boundary');
  const orchestrator = readFileSync('lib/session-orchestrator.js', 'utf8');
  assert.match(orchestrator, /openConcernTurn: Boolean\(completionConcern\)/,
    'the live generated-reply guard must receive the open-concern classification');
  assert.match(orchestrator, /const repairedGuard = evaluateTutorReply\(repairedReply, \{ cart, activeStepId,\s*session: boundInterpretation\?\.resultCloseAuthorized[\s\S]{0,140}studentMessage: message, requireActiveQuestion, locale \}\)/,
    'draft and repaired answers must share the same question policy');
  ok('policy: complete answers to open concerns are not rejected for lacking another question');
}

// ── REGRESSION — do not log a fallback that was only prepared, not delivered ─
{
  let localCloseCalls = 0;
  const priorSupport = { explanations: ['Previously delivered route support'] };
  const active = buildOpenConcernRouteState({
    route: { id: 'route' }, verifiedClose: false, priorSupport,
    buildPlainClose: () => { localCloseCalls += 1; return 'unused'; },
  });
  assert.equal(active.active, true);
  assert.equal(active.plainClose, '');
  assert.equal(active.route, null);
  assert.equal(active.priorSupport, priorSupport);
  assert.equal(localCloseCalls, 0,
    'preparing a completion-only local reply can log support, so it must not run for an in-progress concern');

  const closing = buildOpenConcernRouteState({
    route: { id: 'route' }, verifiedClose: true,
    buildPlainClose: () => { localCloseCalls += 1; return 'verified close'; },
  });
  assert.equal(closing.active, undefined);
  assert.equal(closing.plainClose, 'verified close');
  assert.equal(localCloseCalls, 1, 'the close is built only when it can actually be used');
  ok('regression: active open concerns do not create phantom scaffold evidence');
}

// ── POSITIVE — answer-step evidence reconciliation, bank-wide ───────────────────
{
  const s4q02 = load('data/cartridges/sec4/s4q02_correlation_ordering.json');
  const s3q07 = load('data/cartridges/sec3/s3q07_cone_sphere_volume.json');
  const mismatch = reconcileAnswerStepEvidence({
    cart: s4q02,
    message: "I get 3, 1, and 2 because -0.88 is the smallest number, so B matches the order I found.",
    session: { conceptStates: { identifies_answer: 'UNLIT' } },
    locale: 'en',
  });
  assert.equal(mismatch.kind, 'error_support',
    'a declared wrong order must be treated as an error even when broad keywords also match');
  assert.equal(mismatch.correctLetter, 'C', 'the option owner must supply the correct letter');
  assert.equal(mismatch.prerequisiteId !== null, true, 'the error must route back to its prerequisite');

  const nonnumericMismatch = reconcileAnswerStepEvidence({
    cart: s4q02,
    message: 'My order is 2, 1, and 3, but I think that is option B.',
    session: { conceptStates: { orders_by_strength: 'LIT', identifies_answer: 'BLOCKED' } },
    locale: 'en',
  });
  assert.equal(nonnumericMismatch.kind, 'option_mismatch',
    'a correct nonnumeric prerequisite result with the wrong option must name the mismatch');
  assert.equal(nonnumericMismatch.statesPrerequisiteResult, true,
    'ordinary prerequisite evidence must work without numeric_validation.expected');

  const correct = reconcileAnswerStepEvidence({
    cart: s4q02,
    message: 'The order is 2, 1 and 3, which is option C.',
    session: {}, locale: 'en',
  });
  assert.equal(correct.kind, 'confirm', 'a correct stated result must be confirmed, not treated as confusion');

  // Held-out question through the same shared logic (no question-specific branch).
  const heldOut = reconcileAnswerStepEvidence({
    cart: s3q07,
    message: 'I think the answer is B.',
    session: {}, locale: 'en',
  });
  assert.equal(['error_support', 'confirm'].includes(heldOut.kind), true,
    `held-out question must reconcile through the same logic, got ${heldOut.kind}`);
  ok('positive: answer-step evidence reconciled (s4q02 mismatch/correct + held-out s3q07)');
}

// A separately asked method question must not negate an adopted answer.
{
  const saved = load('data/benchmarks/bank-recordings/preview-20260920-six/s4q06_challenger.json');
  const geometry = load('data/cartridges/sec4/s4q06_sine_law.json');
  for (const turn of saved.messages.filter(item => item.role === 'learner').slice(0, 2)) {
    assert.equal(reconcileAnswerStepEvidence({ cart: geometry, message: turn.content }).kind, 'confirm',
      'complete recorded work plus a separate method concern must keep its adopted answer');
  }
  const transfer = load('data/cartridges/sec4/s4q02_correlation_ordering.json');
  assert.equal(reconcileAnswerStepEvidence({ cart: transfer,
    message: 'My order is 2, 1, 3. I choose option C. Why is my signed-number method wrong?' }).kind, 'confirm');
  for (const message of ['Option C is wrong.', 'Not option C.', 'Option C. That is wrong.',
    'Option C. But wait, that does not feel right.',
    'My order is 2, 1, 3, but I choose option B. Why is that method wrong?']) {
    assert.notEqual(reconcileAnswerStepEvidence({ cart: transfer, message }).kind, 'confirm', message);
  }
  ok('answer ownership: unrelated method questions do not negate choices; actual rejection stays blocked');
}

// The alternative-route path must use the same concern owner as canonical completion.
{
  const geometry = load('data/cartridges/sec4/s4q17_trapezoid_area.json');
  const message = load('scripts/fixtures/arithmetic-claim-binding.json').geometryConcern;
  const session = buildInitialSession(geometry);
  const kind = classifyCompletionTurn({ message, locale: 'en' });
  assert.equal(kind, 'open_concern');
  const reply = buildCompletionClose({ kind, cart: geometry, session, message, locale: 'en', plainClose: 'Your calculated area is verified.' });
  assert.ok(/negative|sign|unresolved|Still open/i.test(reply), 'the sign concern must be answered or honestly retained');
  assert.ok(!reply.includes('Your calculated area is verified.'),
    'an open concern must not append a second generic close to the concern response');
  const orchestrator = readFileSync('lib/session-orchestrator.js', 'utf8');
  assert.ok(orchestrator.includes("kind: 'open_concern', cart, session, message, locale"),
    'unavailable tutor support must still use the shared honest-close owner');
  const unavailableFallback = orchestrator.slice(
    orchestrator.indexOf("if (!deps.isTutorLLMAvailable(req)) {"),
    orchestrator.indexOf("try {\n    let reply;", orchestrator.indexOf("if (!deps.isTutorLLMAvailable(req)) {")),
  );
  assert.match(unavailableFallback, /completionTurnKind === 'open_concern'/,
    'model unavailability must preserve an explicit learner concern');
  assert.match(unavailableFallback, /kind: 'completion_concern_unresolved'/,
    'the fallback must record an unanswered concern instead of restarting an active step');
  assert.ok(unavailableFallback.indexOf("completionTurnKind === 'open_concern'")
    < unavailableFallback.indexOf('buildIdleAwareLocalFallback'),
  'open concerns must be handled before the active-step fallback');
  ok('saved geometry concern uses shared close; live transport remains a separate gate');
}
console.log(`\nCOMPLETION CLOSE: GREEN (${checks} checks)`);
