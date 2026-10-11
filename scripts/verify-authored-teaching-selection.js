import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { compileCartridge } from '../lib/cartridge-compiler.js';
import { evaluateTutorReply } from '../lib/tutor-math-guard.js';
import { discoverCartridgeEntries } from '../lib/cartridge-discovery.js';
import { authoredSolutionRouteSupport, learnerRequestsRouteComparison, solutionCompletionContractError } from '../lib/solution-completion.js';
import { authoredClarificationTeachingContext, buildTutorPrompt, matchedAuthoredClarifications } from '../lib/tutor-prompt.js';
import { classifyStudentMove } from '../lib/student-move-classifier.js';
import { redactPreMasteryLeakage } from '../lib/leakage-redaction.js';
import { matchedIdentityClarification, matchedMisconceptionEquations } from '../lib/misconception-equation-evidence.js';
import {
  AUTHORED_TEACHING_SELECTION_PROMPT,
  NO_RELEVANT_AUTHORED_SUPPORT_ID,
  authoredTeachingSelectionPrompt,
  buildAuthoredTeachingCatalog,
  hasAuthoredOpenConcernSupport,
  learnerAsksExpansionCheck,
  learnerAsksMethodComparison,
  parseAuthoredTeachingSelection,
  previouslyDeliveredDirectConcern,
  renderAuthoredTeachingSelection,
  selectAuthoredTeachingCandidate,
  sourceGroundedConcernCandidate,
  usesAuthoredTeachingSelection,
} from '../lib/authored-teaching-selection.js';

const load = path => JSON.parse(readFileSync(path, 'utf8'));
const carts = [
  load('data/cartridges/sec3/s3q02_polynomial_expansion.json'),
  load('data/cartridges/sec4/s4q06_sine_law.json'),
  load('data/cartridges/sec4/s4q17_trapezoid_area.json'),
  load('data/cartridges/sec4/s4q11_cosine_law.json'),
  load('data/cartridges/sec3/s3q15_water_tank.json'),
];
let checks = 0;
const check = (name, fn) => { fn(); checks += 1; console.log(`ok ${name}`); };

check('a sourced quantity-origin question outranks a generic route comparison without revealing future arithmetic', () => {
  const geometry = carts[2];
  const fresh = load('data/benchmarks/lessons/s4q17_challenger_2026-09-25T05-10-26-483Z.json');
  const turn = fresh.turns[4];
  const session = { history: fresh.turns.slice(0, 4).flatMap(item => [
    { role: 'user', content: item.submitted_message }, { role: 'assistant', content: item.tutor_response },
  ]), conceptStates: turn.state_before.concept_states };
  const selected = sourceGroundedConcernCandidate({ cart: geometry, session,
    activeStepId: turn.active_step_id, studentMessage: turn.submitted_message, locale: 'en' });
  assert.equal(selected?.id, 'concepts.sets_angle_d_sine_law.formula_explanation');
  assert.match(selected.text, /sin\(D\)\/AB = sin\(135°\)\/73/);
  assert.match(selected.text, /directly from the sine law[\s\S]*inverse sine/);
  assert.doesNotMatch(selected.text, /28\.54|29\.25/);
  const tank = load('data/cartridges/sec3/s3q15_water_tank.json');
  const unfinishedTankReply = 'From the 6-hour mark, 14 940 L remain.\n0 = 14 940 − 10t\n10t = 14 940\nt = [value to compute]';
  const unfinishedVerdict = evaluateTutorReply(unfinishedTankReply, {
    cart: tank, activeStepId: 'solves_remaining_time', locale: 'en',
  });
  assert.ok(unfinishedVerdict.failures.some(failure => failure.code === 'incomplete_tutor_placeholder'),
    'an unfinished answer placeholder must not be shown as tutoring');
  assert.equal(evaluateTutorReply('From the 6-hour mark, 14 940 L remain. So t = 1 494 hours.', {
    cart: tank, activeStepId: 'solves_remaining_time', locale: 'en',
  }).failures.some(failure => failure.code === 'incomplete_tutor_placeholder'), false,
  'complete mathematical text remains deliverable');
  const transfer = sourceGroundedConcernCandidate({ cart: tank,
    session: { history: [], conceptStates: {} }, activeStepId: 'finds_water_at_6h',
    studentMessage: 'Where did 14,940 liters come from?', locale: 'en' });
  assert.equal(transfer?.id, 'concepts.finds_water_at_6h.formula_explanation');
  const checkOnly = sourceGroundedConcernCandidate({ cart: geometry,
    session: { history: [], conceptStates: {} }, activeStepId: 'finds_bc_and_ab',
    studentMessage: 'Is 28.54° the correct value for D?', locale: 'en' });
  assert.equal(checkOnly?.kind, undefined, 'a correctness check is not a provenance question');
});

check('a classified numeric prerequisite can select its source correction without a rigid full noun phrase', () => {
  const tank = load('data/cartridges/sec3/s3q15_water_tank.json');
  const message = 'So remaining is 15,000 - 10 = 14,990 liters. Then 14,990 / 10 = 1,499 more hours.';
  // The correction explains the accumulated 60 L drain, which the delivery
  // guard treats as unfocused for the active step until the concept is earned
  // (same earned-state modeling as verify-source-range-claims.js).
  const selected = sourceGroundedConcernCandidate({ cart: tank,
    session: { history: [], conceptStates: { finds_water_at_6h: 'LIT' } }, activeStepId: 'finds_water_at_6h',
    numericMismatchOwnerId: 'finds_water_at_6h', studentMessage: message, locale: 'en' });
  assert.equal(selected?.id, 'concepts.finds_water_at_6h.numeric_validation.feedback_if_wrong');
  assert.match(selected.text, /10 L\/hour × 6 hours = 60 L/);
  const timeOnly = sourceGroundedConcernCandidate({ cart: tank,
    session: { history: [], conceptStates: { solves_remaining_time: 'LIT' } }, activeStepId: 'solves_remaining_time',
    numericMismatchOwnerId: 'solves_remaining_time',
    studentMessage: 'The remaining time is 1,499 hours.', locale: 'en' });
  assert.notEqual(timeOnly?.conceptId, 'finds_water_at_6h');
});

check('an open concern routes to relationship support without treating a question as an error claim', () => {
  const tank = load('data/cartridges/sec3/s3q15_water_tank.json');
  const studentMessage = 'The full duration is 1500 hours and the check was after 6 hours. If I divide 1500 ÷ 6 = 250, what does that tell me? Is it a rate?';
  const context = { cart: tank, session: { history: [], conceptStates: {} },
    activeStepId: 'understands_situation', studentMessage, locale: 'en', focusConcern: true };
  const catalog = buildAuthoredTeachingCatalog(context);
  const selected = catalog[0];
  assert.equal(selected?.id, 'conversation_anchors.clarification_responses.duration_ratio',
    'the current question selects its direct authored clarification, not an incidental misconception card');
  assert.match(selected.text, /unitless count of 6-hour intervals in the FULL duration/);
  assert.match(selected.text, /250 − 1 = 249 intervals REMAIN\. Multiply that count by 6 h to express the remaining duration/);
  assert.doesNotMatch(selected.text, /1,494/,
    'the open-concern explanation teaches the relationship without repeating the unearned final value');
  assert.match(selected.text, /250 × 6 h instead gives the full 1,500 h/);
  assert.equal(selected.conceptId, 'solves_remaining_time',
    'candidate carries its cartridge-owned learning concept');
  const productiveMove = classifyStudentMove(studentMessage, 'en');
  assert.equal(productiveMove.class, 'productive', 'the mixed correct-work/question turn is classified as productive');
  const directContext = authoredClarificationTeachingContext(tank, context.session, 'en', context.activeStepId,
    { latestMessage: studentMessage, studentMove: productiveMove, openConcern: true });
  assert.equal(directContext?.topic, 'duration_ratio',
    'the explicit concern retains directly matched support despite the productive move classification');
  assert.equal(directContext?.conceptId, 'solves_remaining_time',
    'the matched explanation retains its authored concept owner for Tutor reporting');
  assert.equal(evaluateTutorReply(selected.text, { cart: tank, activeStepId: 'understands_situation',
    session: context.session, studentMessage, locale: 'en', requireActiveQuestion: false }).allow, true,
  'the source-owned correction must pass the same delivery math guard before selection');
  assert.equal(buildAuthoredTeachingCatalog({ ...context, studentMessage: 'The total duration is 1500 hours.' })
    .some(item => item.id === selected.id), false,
  'non-question work must not inflate the catalog with every possible misconception');
  const b17 = load('data/benchmarks/lessons/s3q15_misconception_2026-09-25-b17.json');
  const mixedTurn = b17.turns[0].submitted_message;
  const mixedCatalog = buildAuthoredTeachingCatalog({ ...context, studentMessage: mixedTurn });
  assert.ok(mixedCatalog.some(item => item.id === selected.id),
    'a longer mixed answer-plus-question must retain matching cartridge support despite unrelated direct-anchor matches');
  assert.ok(mixedCatalog.length <= 24, 'the student-facing selector catalog remains bounded');
  const liveMixedQuestion = 'So I worked out the water-left way: after 6 hours at 10 L/hr, 60 L has drained, so 15,000 - 60 = 14,940 L is left. At 10 L/hr that\'s 14,940 ÷ 10 = 1,494 more hours. But then I tried another approach: the total time to empty the full tank is 15,000 ÷ 10 = 1,500 hours. If I divide the total duration by the elapsed interval, 1,500 ÷ 6 = 250. That gives a completely different number. Is dividing total duration by elapsed time a valid way to find the remaining time? Because 250 hours feels like it could make sense as a rate, but it does not match 1,494.';
  const scopedCatalog = buildAuthoredTeachingCatalog({ ...context,
    studentMessage: liveMixedQuestion, focusConcern: true });
  assert.ok(scopedCatalog.some(item => item.id === 'conversation_anchors.clarification_responses.duration_ratio'),
    'the exact duration-ratio clarification is available from the learner’s mathematical relation');
  assert.ok(!scopedCatalog.some(item => item.kind === 'misconception'),
    'an open question does not authorize selection of an unasserted misconception');
  assert.match(AUTHORED_TEACHING_SELECTION_PROMPT, /incidental mismatch replace the requested explanation/i,
    'the selector contract prioritizes the explicit question over a separate numeric mismatch');
  assert.equal(scopedCatalog[0].id, 'conversation_anchors.clarification_responses.duration_ratio',
    'the concern-specific relationship outranks a keyword-similar calculation correction');
  const firstTurnFromLiveFailure = load('data/benchmarks/lessons/s3q15_misconception_2026-09-25T22-09-26-521Z.json')
    .turns[0].submitted_message;
  const firstTurnCatalog = buildAuthoredTeachingCatalog({ ...context,
    studentMessage: firstTurnFromLiveFailure, focusConcern: true });
  assert.ok(firstTurnCatalog.some(item => item.id === 'conversation_anchors.clarification_responses.duration_ratio'),
    'a real complete-work-plus-question turn receives the source-grounded relation support');
  assert.ok(!firstTurnCatalog.some(item => item.kind === 'misconception'),
    'correct arithmetic and a question about its meaning are not labelled an error');
  assert.equal(buildAuthoredTeachingCatalog({ ...context,
    session: { history: [], conceptStates: {}, analytics: { events: [{ type: 'teaching_support',
      source_id: 'completion.concern.authored_selection', authored_source_id: 'conversation_anchors.clarification_responses.duration_ratio' }] } },
    studentMessage: firstTurnFromLiveFailure, focusConcern: true }).some(item => item.id === 'conversation_anchors.clarification_responses.duration_ratio'), false,
  'delivered help is tracked by its actual authored source id despite the generic concern event label');
  const plainLanguageConcern = buildAuthoredTeachingCatalog({ ...context,
    studentMessage: 'What does this 250 ratio represent if it is not the time left? Is there a meaningful physical quantity here?',
    focusConcern: true });
  assert.ok(plainLanguageConcern.some(item => item.id === 'conversation_anchors.clarification_responses.duration_ratio'),
    'natural wording that omits a formula still receives the meaning-level source explanation');
  const noOwner = buildAuthoredTeachingCatalog({ ...context,
    studentMessage: 'I am not sure what this question is asking.', focusConcern: true });
  assert.equal(noOwner.some(item => item.kind === 'misconception'), false,
    'when cartridge ownership is unclear, do not offer unrelated misconception cards');
  const unrelated = sourceGroundedConcernCandidate({ cart: tank,
    session: { history: [], conceptStates: {} }, activeStepId: 'understands_situation',
    studentMessage: 'Why is the tank losing 10 litres each hour?', locale: 'en' });
  assert.notEqual(unrelated?.id, 'concepts.finds_total_time.misconceptions.duration_ratio_as_rate');
  const french = buildAuthoredTeachingCatalog({ cart: tank,
    session: { history: [], conceptStates: {} }, activeStepId: 'understands_situation',
    studentMessage: 'Pourquoi diviserais-je la durée totale par le temps écoulé? Est-ce un taux moyen?', locale: 'fr' })
    .find(item => item.id === selected.id);
  assert.ok(french, 'French natural-language questions also expose the paired source explanation');
  assert.match(french.text, /250 − 1 = 249 intervalles RESTENT\. Multiplie ce compte par 6 h/);
});

check('a challenged generalization receives concise source facts and explicit quantity roles', () => {
  const tank = load('data/cartridges/sec3/s3q15_water_tank.json');
  const studentMessage = 'Can total time divided by elapsed time ever equal the remaining time? Your 1 L per hour claim seems wrong.';
  // The duration_ratio clarification cites the full-duration result, so the
  // delivery guard requires the duration concepts to be earned before it is
  // selectable at this active step (same earned-state modeling as above).
  const catalog = buildAuthoredTeachingCatalog({ cart: tank, session: { history: [], conceptStates: { solves_remaining_time: 'LIT', finds_total_time: 'LIT' } },
    activeStepId: 'solves_remaining_time', studentMessage, locale: 'en', focusConcern: true });
  const support = catalog.find(item => item.id === 'conversation_anchors.clarification_responses.duration_ratio');
  assert.ok(support, 'a generalized question about the ratio matches the source-owned explanation');
  assert.match(support.text, /250 − 1 = 249 intervals REMAIN/);
  assert.match(support.text, /250 × 6 h instead gives the full 1,500 h/);
  assert.match(support.text, /the drain rate does not change that/);
  const prompt = buildTutorPrompt(tank, { history: [], conceptStates: {} }, 'en', 'solves_remaining_time', {
    openConcern: true, latestMessage: studentMessage, openConcernSourceOptions: [support],
  });
  assert.match(prompt, /re-check it against the source and units/);
  assert.match(prompt, /plainly correct the tutor if it was wrong/);
  assert.match(prompt, /total 6-hour intervals = 250/);
  assert.match(prompt, /elapsed 6-hour intervals = 1/);
  assert.match(prompt, /remaining 6-hour intervals = 249/);
  assert.match(prompt, /never substitute a total for a remaining value/);
});

check('a wrong quantity claim selects its source-owned correction after a different correction was delivered', () => {
  // s3q02 retired its concept-level misconception cards (support moved to
  // conversation anchors and the problem contract), so this contract is
  // verified on s4q17, whose authored wrong-claim keys remain live.
  const geometry = carts[2];
  const concept = geometry.concepts.finds_bc_and_ab;
  const firstCorrection = concept.misconceptions['right angle at C'].en;
  const selected = sourceGroundedConcernCandidate({ cart: geometry,
    session: { history: [{ role: 'assistant', content: firstCorrection }], conceptStates: {} },
    activeStepId: 'finds_bc_and_ab', studentMessage: 'OK, and AB = 86 / cos55.', locale: 'en' });
  assert.equal(selected?.id, 'concepts.finds_bc_and_ab.misconceptions.AB = 86 / cos55');
  assert.match(selected.text, /AC = 86 is the hypotenuse/);
  const again = sourceGroundedConcernCandidate({ cart: geometry,
    session: { history: [{ role: 'assistant', content: concept.misconceptions['BC = 86 tan55'].en }], conceptStates: {} },
    activeStepId: 'finds_bc_and_ab', studentMessage: 'I still get BC = 86 tan55.', locale: 'en' });
  assert.equal(again, null, 'a correction already delivered is not re-selected for the same claim');
});

check('an authored square-binomial explanation stays selectable for an identity question', () => {
  // The identity-question hard routing was retired with the s3q02
  // misconception cards; the authored cross-products explanation now reaches
  // the learner through the selectable teaching catalog (compiled cartridge).
  const compiled = compileCartridge(load('data/cartridges/sec3/s3q02_polynomial_expansion.json'), 'en');
  const lesson = load('data/benchmarks/lessons/s3q02_misconception_2026-09-25T02-25-46-546Z.json');
  const session = { history: lesson.turns.slice(0, 2)
    .flatMap(turn => [{ role: 'user', content: turn.submitted_message }, { role: 'assistant', content: turn.tutor_response }]),
    conceptStates: lesson.turns[2].state_before.concept_states };
  const catalog = buildAuthoredTeachingCatalog({ cart: compiled, session,
    activeStepId: 'identifies_answer', studentMessage: lesson.turns[2].submitted_message, locale: 'en', focusConcern: true });
  const support = catalog.find(item => item.id === 'concepts.expands_first_square.formula_explanation');
  assert.ok(support, 'the square-binomial cross-products explanation remains in the selectable catalog');
  assert.match(support.text, /cross-products/);
});

check('an attempted wrong quantity receives a source-owned correction, not an unearned answer', () => {
  const geometry = carts[2];
  const lesson = load('data/benchmarks/lessons/s4q17_challenger_2026-09-25T02-30-58-098Z.json');
  const message = lesson.turns[7].submitted_message;
  const session = { history: [], conceptStates: lesson.turns[7].state_before.concept_states };
  const context = { cart: geometry, session, activeStepId: 'finds_bc_and_ab', studentMessage: message, locale: 'en' };
  const selected = sourceGroundedConcernCandidate(context);
  assert.equal(selected?.id, 'concepts.finds_bc_and_ab.numeric_validation.feedback_if_wrong');
  assert.match(selected.text, /70\.45/);
  assert.equal(evaluateTutorReply(selected.text, context).allow, true);
  assert.equal(redactPreMasteryLeakage(selected.text, geometry,
    { ...session, litCount: 1, totalConcepts: 9 }, 'en', { studentMessage: message }), selected.text);
  assert.notEqual(redactPreMasteryLeakage(selected.text, geometry,
    { ...session, litCount: 1, totalConcepts: 9 }, 'en', { studentMessage: 'What is BC?' }), selected.text);
  assert.ok(evaluateTutorReply(selected.text, { ...context, studentMessage: 'What is BC?' }).failures
    .some(failure => failure.code === 'blocked_active_step_answer_reveal'));
  assert.equal(evaluateTutorReply(selected.text.replace('70.45', '71.45'), context).allow, false);
  const tank = load('data/cartridges/sec3/s3q15_water_tank.json');
  const tankLesson = load('data/benchmarks/lessons/s3q15_misconception_2026-09-25T02-28-12-290Z.json');
  // The remaining-time feedback cites the drained 60 L, which the delivery
  // guard treats as unfocused until the concept is earned (earned-state
  // modeling, as above).
  assert.equal(sourceGroundedConcernCandidate({ cart: tank, session: { history: [], conceptStates: { solves_remaining_time: 'LIT' } },
    activeStepId: 'solves_remaining_time', studentMessage: tankLesson.turns[1].submitted_message,
    locale: 'en' })?.id, 'concepts.solves_remaining_time.numeric_validation.feedback_if_wrong');
});

check('shared concern priority gives a unit correction before generic rate recovery', () => {
  const cart = load('data/cartridges/sec3/s3q15_water_tank.json');
  const replay = load('data/benchmarks/bank-recordings/expert-preview-local-gemma4-20260924-a11/s3q15_packaged_replay.json');
  const message = replay.turns[9].student;
  // The unit-correction feedback references the computed remaining time, so
  // the delivery guard requires the active concept to be earned first
  // (earned-state modeling, as above).
  const context = { cart, session: { history: [], conceptStates: { solves_remaining_time: 'LIT' } },
    activeStepId: 'solves_remaining_time', studentMessage: message, locale: 'en' };
  const selected = sourceGroundedConcernCandidate(context);
  assert.equal(selected?.id, 'concepts.solves_remaining_time.misconceptions.multiply_rate_for_time');
  assert.match(selected.text, /L ÷ \(L\/hour\) = hours/);
  assert.equal(sourceGroundedConcernCandidate({ ...context,
    session: { history: [{ role: 'assistant', content: selected.text }], conceptStates: { solves_remaining_time: 'LIT' } } })?.id, undefined,
  'already delivered correction must not create an identical loop');
  assert.equal(sourceGroundedConcernCandidate({ ...context,
    studentMessage: 'I do not multiply the remaining water by the rate.' })?.id, undefined,
  'rejected wrong operation is not a learner misconception');
});

check('duration-unit follow-up is grounded in cartridge support, not a free-form unit rule', () => {
  const cart = carts[4];
  const firstTurn = 'I worked out the water left after 6 hours: 15000 - (10 × 6) = 15000 - 60 = 14940 liters. Then to empty that, it\'s 14940 ÷ 10 = 1494 more hours. But I tried another way: the total time to empty the full tank is 15000 ÷ 10 = 1500 hours. If I divide that total by the 6 hours already passed, I get 1500 ÷ 6 = 250. Is that 250 hours a valid answer for how many more hours are needed, or is the 1494 hours the right one? Which method is correct?';
  const message = 'Is there a quick check to know whether dividing two time quantities gives time or a dimensionless count?';
  const firstTurnMatches = matchedAuthoredClarifications(cart, firstTurn, 'en');
  assert.ok(firstTurnMatches.some(item => item.topic === 'duration_ratio'),
    'the recorded first-turn ratio question binds to the cartridge explanation');
  const focused = buildAuthoredTeachingCatalog({ cart, session: { history: [], conceptStates: {} },
    activeStepId: 'understands_situation', studentMessage: firstTurn, locale: 'en', focusConcern: true });
  assert.deepEqual(focused.map(item => item.id), [
    'conversation_anchors.clarification_responses.duration_ratio',
  ], 'a direct concern selects its clarification, not an unrelated division-error card');
  const liveTurn = 'So I worked out: after 6 hours, 10 × 6 = 60 L has drained, leaving 15,000 − 60 = 14,940 L in the tank. Then 14,940 ÷ 10 = 1,494 hours more to empty. But I also thought of another way — the total time to empty a full tank would be 15,000 ÷ 10 = 1,500 hours. Since 6 hours have already passed, can I just do 1,500 ÷ 6 = 250 hours for the remaining time? Is that ratio method valid, or does it give a different (wrong) answer compared to the water-left calculation?';
  const liveTurnCatalog = buildAuthoredTeachingCatalog({ cart,
    session: { history: [{ role: 'user', content: liveTurn }], conceptStates: {} },
    activeStepId: 'solves_remaining_time', studentMessage: liveTurn, locale: 'en', focusConcern: true });
  assert.deepEqual(liveTurnCatalog.map(item => item.id), [
    'conversation_anchors.clarification_responses.duration_ratio',
  ], 'a specific ratio concern outranks the broad valid-route comparison in a mixed answer-plus-question turn');
  const naturalVariant = 'I worked out that the water-left method gives 14,940 ÷ 10 = 1,494 hours. I also tried total duration over elapsed interval and got 250. Is the ratio/dividing-the-total-by-elapsed way valid for remaining time, or only the water-left calculation?';
  const variantCatalog = buildAuthoredTeachingCatalog({ cart,
    session: { history: [{ role: 'user', content: naturalVariant }], conceptStates: {} },
    activeStepId: 'solves_remaining_time', studentMessage: naturalVariant, locale: 'en', focusConcern: true });
  assert.deepEqual(variantCatalog.map(item => item.id), [
    'conversation_anchors.clarification_responses.duration_ratio',
  ], 'cartridge-owned term groups recognize a paraphrased multi-part ratio question without exact-phrase lists');
  const coincidenceQuestion = 'Is there any special case where dividing total duration by elapsed time gives the remaining time directly, if the numbers happen to match?';
  const coincidenceCatalog = buildAuthoredTeachingCatalog({ cart,
    session: { history: [{ role: 'user', content: coincidenceQuestion }], conceptStates: {} },
    activeStepId: 'solves_remaining_time', studentMessage: coincidenceQuestion, locale: 'en', focusConcern: true });
  assert.deepEqual(coincidenceCatalog.map(item => item.id), [
    'conversation_anchors.clarification_responses.duration_ratio',
  ], 'the natural special-case question stays with cartridge-owned dimensional teaching');
  const matches = matchedAuthoredClarifications(cart, message, 'en');
  assert.ok(matches.some(item => item.topic === 'duration_ratio'),
    'plain-language dimensional-analysis questions select the authored concept');
  const prompt = buildTutorPrompt(cart, { history: [], conceptStates: {} }, 'en', 'solves_remaining_time', {
    latestMessage: message,
    studentMove: classifyStudentMove(message, 'en'),
    openConcern: true,
  });
  assert.match(prompt, /RELEVANT AUTHORED EXPLANATIONS/);
  assert.match(prompt, /1,500 h ÷ 6 h = 250[\s\S]*250 − 1 = 249 intervals REMAIN[\s\S]*250 × 6 h instead gives the full 1,500 h/);
  assert.match(prompt, /remaining 6-hour intervals = 249/);
  assert.match(prompt, /do not contradict or relabel their relationships/);
  const french = matchedAuthoredClarifications(cart,
    'Pourquoi les unités s’annulent quand on divise deux durées?', 'fr');
  assert.ok(french.some(item => item.topic === 'duration_ratio'),
    'the same content capability is available in French');
  assert.ok(!matchedAuthoredClarifications(cart,
    'Why divide the remaining liters by the hourly drain rate?', 'en')
    .some(item => item.topic === 'duration_ratio'),
  'the duration-ratio clarification does not hijack the distinct water-over-rate calculation');
});

check('cartridge-owned bilingual intent cues select the right explanation for quantity scaling', () => {
  const tank = load('data/cartridges/sec3/s3q15_water_tank.json');
  const English = matchedAuthoredClarifications(tank,
    'I understand 100 L takes 10 hours, but why does dividing a big number work when more water means more time?', 'en');
  assert.ok(English.some(item => item.topic === 'quantity_scaling'));
  const French = matchedAuthoredClarifications(tank,
    'Pourquoi plus d’eau demande plus de temps si le débit reste fixe?', 'fr');
  assert.ok(French.some(item => item.topic === 'quantity_scaling'));
  const unrelated = matchedAuthoredClarifications(tank,
    'What does the six-hour check tell us?', 'en');
  assert.equal(unrelated.some(item => item.topic === 'quantity_scaling'), false);
});

check('cartridge-owned elapsed-time cues select remaining-time teaching without hijacking water-at-check questions', () => {
  const tank = load('data/cartridges/sec3/s3q15_water_tank.json');
  const totalVsRemaining = matchedAuthoredClarifications(tank,
    'If I divide by 10, that gives total time from the start, not the more hours after the check?', 'en');
  assert.ok(totalVsRemaining.some(item => item.topic === 'remaining_time'));
  const French = matchedAuthoredClarifications(tank,
    'Est-ce le temps total depuis le début ou les heures de plus après la vérification?', 'fr');
  assert.ok(French.some(item => item.topic === 'remaining_time'));
  const checkQuantity = matchedAuthoredClarifications(tank,
    'Where did 14,940 litres at the six-hour check come from?', 'en');
  assert.equal(checkQuantity.some(item => item.topic === 'remaining_time'), false);
});

check('rate-as-total misconception routes to its own source-grounded cartridge correction', () => {
  const tank = load('data/cartridges/sec3/s3q15_water_tank.json');
  const message = "The rate is 10 liters per hour, so that's how much drains — I just take the rate as the amount. I didn't use the 6 hours at all.";
  const matched = matchedAuthoredClarifications(tank, message, 'en');
  assert.ok(matched.some(item => item.topic === 'rate_vs_total'));
  const candidate = sourceGroundedConcernCandidate({ cart: tank,
    session: { history: [], conceptStates: {} }, activeStepId: 'understands_situation',
    studentMessage: message, locale: 'en' });
  assert.equal(candidate?.id, 'concepts.understands_situation.misconceptions.rate_as_total_amount');
  assert.match(candidate.text, /did not double-count the six hours; it left out five of them/);
  const French = matchedAuthoredClarifications(tank,
    "Le taux lui-même me donne la quantité; je n'ai pas utilisé les six heures.", 'fr');
  assert.ok(French.some(item => item.topic === 'rate_vs_total'));
  assert.equal(matchedAuthoredClarifications(tank, 'What does the six-hour check tell us?', 'en')
    .some(item => item.topic === 'rate_vs_total'), false);
});

check('unproven method comparison reaches guarded source teaching once', () => {
  const cart = carts[2];
  const context = { cart, session: { history: [], conceptStates: {} },
    activeStepId: 'finds_bc_and_ab', locale: 'en',
    studentMessage: 'If h=BD/√2, are the coordinate and cosine-law routes equivalent?' };
  const selected = sourceGroundedConcernCandidate(context);
  assert.equal(selected?.kind, 'alternative_route_teaching_explanation');
  assert.match(selected.text, /same h-quadratic/);
  const afterFirst = { history: [{ role: 'assistant', content: selected.text }], conceptStates: {} };
  const followup = sourceGroundedConcernCandidate({ ...context, session: afterFirst });
  assert.equal(followup?.id, 'solution_routes.source_owned_numeric_solution.teaching_followups.0');
  assert.match(followup.text, /same quadratic/);
  const secondFollowup = sourceGroundedConcernCandidate({ ...context,
    session: { history: [...afterFirst.history, { role: 'assistant', content: followup.text }], conceptStates: {} } });
  assert.equal(secondFollowup?.id, 'solution_routes.source_owned_numeric_solution.teaching_followups.1');
  const visiblyShortened = followup.text.replace(/^You're right to question a speed advantage\.\s*/u, '');
  const afterTransformedDelivery = { history: [...afterFirst.history,
    { role: 'assistant', content: visiblyShortened }], conceptStates: {}, analytics: { events: [
    { type: 'teaching_support', source_id: followup.id, turn: 2 },
  ] } };
  assert.equal(sourceGroundedConcernCandidate({ ...context, session: afterTransformedDelivery })?.id,
    'solution_routes.source_owned_numeric_solution.teaching_followups.1',
    'the delivered source ID must survive visible-text transformations');
  const thirdFollowup = sourceGroundedConcernCandidate({ ...context,
    session: { history: [...afterFirst.history, { role: 'assistant', content: followup.text },
      { role: 'assistant', content: secondFollowup.text }], conceptStates: {} } });
  assert.equal(thirdFollowup?.id, 'solution_routes.source_owned_numeric_solution.teaching_followups.2');
  assert.equal(sourceGroundedConcernCandidate({ ...context,
    session: { history: [...afterFirst.history, { role: 'assistant', content: followup.text },
      { role: 'assistant', content: secondFollowup.text },
      { role: 'assistant', content: thirdFollowup.text }], conceptStates: {} } }), null);
  // A bare result question now matches its authored height clarification
  // (added with the trapezoid anchor set); it must still never receive
  // unrequested route teaching.
  const heightClarification = sourceGroundedConcernCandidate({ ...context, studentMessage: 'What is the height?' });
  assert.equal(heightClarification?.kind, 'clarification',
    'a result question receives its authored clarification, not unrequested route teaching');
  assert.equal(heightClarification?.id, 'conversation_anchors.clarification_responses.height');
});

check('authored contrast corrects a misconception rather than adopting its named trigger', () => {
  const cart = load('data/cartridges/sec3/s3q15_water_tank.json');
  // The correction states the fixed 10 L/hour drain rate, which the delivery
  // guard treats as unfocused until the situation concept is earned
  // (earned-state modeling, as above).
  const context = { cart, session: { history: [], conceptStates: { understands_situation: 'LIT' } },
    activeStepId: 'understands_situation', studentMessage: 'It is exponential: the same proportion each hour.' };
  const correction = cart.concepts.understands_situation.misconceptions.exponential_model.en;
  assert.equal(evaluateTutorReply(correction, context).allow, true);
  assert.ok(buildAuthoredTeachingCatalog(context).some(item => item.id.endsWith('.misconceptions.exponential_model')));
  assert.equal(evaluateTutorReply('Correct, it is exponential.', context).allow, false);
  assert.equal(evaluateTutorReply(`${correction} Correct, this tank is exponential.`, context).allow, false,
    'appending a false endorsement must not inherit authored-correction status');
});

check('correction-role recognition transfers without relaxing arithmetic validation', () => {
  const correction = 'A negative correlation describes direction. Correlation strength depends on magnitude, irrespective of direction.';
  const cart = {concepts: {strength: {misconceptions: {direction_strength: {en: correction, fr: correction}},
    misconception_triggers: {direction_strength: {en: ['negative correlation'], fr: ['negative correlation']}}}}};
  const context = {cart, activeStepId: 'strength', studentMessage: 'Negative correlation always means weaker.'};
  assert.equal(evaluateTutorReply(correction, context).allow, true);
  assert.equal(evaluateTutorReply('Correct, negative correlation always means weaker.', context).allow, false);
  cart.concepts.strength.misconceptions.direction_strength.en = `${correction} 2 + 2 = 5.`;
  const guard = evaluateTutorReply(cart.concepts.strength.misconceptions.direction_strength.en, context);
  assert.ok(guard.failures.some(failure => failure.code === 'student_contract_bad_arithmetic'),
    'even exact authored content remains subject to mathematical verification');
});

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
check('selector can decline an irrelevant source card and preserve the natural tutor path', () => {
  const catalog = [
    { id: 'concepts.remaining_time.misconceptions.multiply_rate', text: 'A multiplication correction.',
      conceptId: 'remaining_time', kind: 'misconception', conceptDescription: 'finds time from remaining water' },
    { id: NO_RELEVANT_AUTHORED_SUPPORT_ID, text: 'No authored response directly addresses the latest learner concern.',
      conceptId: null, kind: 'no_relevant_support', conceptDescription: null },
  ];
  const prompt = authoredTeachingSelectionPrompt(catalog, 'en');
  assert.match(prompt, /exact question or mathematical relation/i);
  assert.match(prompt, /incidental mismatch replace the requested explanation/i);
  assert.match(prompt, /concept=remaining_time; focus=finds time from remaining water/);
  assert.match(prompt, /no-relevant-support option/i);
  assert.equal(parseAuthoredTeachingSelection(
    `{"selection_id":"${NO_RELEVANT_AUTHORED_SUPPORT_ID}"}`, catalog)?.kind, 'no_relevant_support');
  const orchestrator = readFileSync('lib/session-orchestrator.js', 'utf8');
  assert.match(orchestrator, /clarificationAttempt\?\.kind === 'numeric_mismatch' && !completionConcern/,
    'an open concern cannot be preempted by a separate numeric mismatch correction');
  assert.match(orchestrator, /if \(!completionConcern && \(cart\.concept_order/,
    'the bank-wide numeric correction interceptor yields to an explicit open question');
  assert.match(orchestrator, /if \(selected\.id !== NO_RELEVANT_AUTHORED_SUPPORT_ID\)/,
    'declining a poor cartridge match falls through to guarded natural tutor generation instead of forced selection');
  assert.match(orchestrator, /const continuingOpenConcern = Boolean\(teachingQuestion && Number\(teachingQuestion\.turn\) < nextSessionTurn\(session\)\)/,
    'a still-open concern is recognized as a continuation across turns');
  assert.match(orchestrator, /const authoredConcernCatalog = completionConcern\s+\? buildAuthoredTeachingCatalog\([\s\S]{0,180}focusConcern: true/,
    'each concern turn receives a focused catalog, so a fresh direct follow-up remains available without opening the broad misconception catalog');
  assert.match(orchestrator, /const routeConcern = continuingOpenConcern \? null : authoredSolutionRouteSupport/,
    'continuing concerns are not re-routed to another authored method card');
  assert.match(orchestrator, /if \(completionConcern && !continuingOpenConcern && !cart\.problem_contract\)/,
    'a second authored concern card cannot preempt the natural guarded follow-up');
  assert.match(orchestrator, /const singleAuthoredChoice = catalog\.length === 1[\s\S]*hasAuthoredOpenConcernSupport\(catalog\)/,
    'one directly matched source explanation bypasses redundant selection, while an irrelevant catalog can still decline');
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
    // The runtime compiles cartridges before selection: problem-contract
    // cartridges authorize student copy only through the compiled catalog.
    const compiled = compileCartridge(cart, 'en');
    const catalog = buildAuthoredTeachingCatalog({ cart: compiled, activeStepId: Object.keys(compiled.concepts)[0], studentMessage: 'I am confused. Please explain this.', maxCandidates: 24 });
    assert.ok(catalog.length > 0 && catalog.length <= 24);
    assert.ok(catalog.every(item => item.id && item.text && item.kind));
  });
}
check('route teaching is selected only for a verified learner route comparison', () => {
  // s3q02's alternative_route_teaching cards were retired with the route
  // redesign (its catalog no longer differs by route claim); the route
  // boundary is verified on s4q17, whose authored route teaching remains
  // live through the deterministic selection path.
  const geometry = carts[2];
  const context = { cart: geometry, session: { history: [], conceptStates: {} },
    activeStepId: 'finds_bc_and_ab', locale: 'en' };
  const selected = sourceGroundedConcernCandidate({ ...context,
    studentMessage: 'If h=BD/√2, are the coordinate and cosine-law routes equivalent?' });
  assert.equal(selected?.kind, 'alternative_route_teaching_explanation');
  const confused = sourceGroundedConcernCandidate({ ...context, studentMessage: 'I am confused.' });
  assert.notEqual(confused?.kind, 'alternative_route_teaching_explanation',
    'an unrelated confusion must not receive route teaching');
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
  // Compiled cartridge: problem-contract student copy is authorized only
  // through the compiled catalog (as at runtime).
  const cart = compileCartridge(carts[0], 'en');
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
check('explicit method comparison keeps its authored support', () => {
  // s3q02's product_then_square route teaching was retired with the route
  // redesign; the method comparison now keeps its authored learner-question
  // support through the compiled problem contract, never the planning
  // overview.
  const cart = compileCartridge(carts[0], 'en');
  const session = { history: [{ role: 'user', content: 'My shortcut is valid: (12x² - 11x + 2)²' }] };
  const message = 'Is the separate-expansion method less error-prone, or is it just familiar?';
  const catalog = buildAuthoredTeachingCatalog({ cart, session, activeStepId: 'multiplies_trinomials', studentMessage: message });
  assert.ok(catalog.some(item => item.id === 'problem_contract.learner_questions.items.support_02.student_help'),
    'the method comparison keeps its authored learner-question support');
  assert.equal(catalog.some(item => item.id === 'strategy_overview'), false);
  assert.equal(catalog.some(item => item.text === cart.strategy_overview?.en), false);
});
check('S4Q11 distinguishes both perpendicular constructions without rejecting a valid route', () => {
  const cart = carts[3];
  const replay = load('data/benchmarks/lessons/s4q11_challenger_2026-09-25T08-20-30-517Z.json');
  const learnerWork = replay.messages.find(message => message.sequence === 4)?.content;
  assert.ok(learnerWork, 'the frozen A26 learner turn must remain available');
  const routeSupport = authoredSolutionRouteSupport(cart, learnerWork, 'en');
  assert.ok(routeSupport, 'the route question should still receive authored route support');
  const followup = routeSupport.teaching_followups[0];
  assert.ok(followup, 'a concrete perpendicular derivation question may receive the authored calculation follow-up');
  assert.match(followup, /If B is dropped to AC, with AD = x and BD = h, then x² \+ h² = 7²/,
    'the B-to-AC construction must bind its height hypotenuse to AB');
  assert.match(followup, /\(15 − x\)² \+ h² = 9²/,
    'the B-to-AC construction must preserve its own base segment and cosine ratio');
  assert.match(followup, /equating these cancels x² and gives a linear equation/i,
    'the tutor must not mislead the learner into expecting a quadratic for this route');
  assert.match(followup, /cos\(A\) = x\/7/,
    'the direct explanation must connect the perpendicular construction to the verified cosine ratio');
  assert.match(followup, /If C is dropped to line AB, with AD = x and CD = h, then x² \+ h² = 15²/,
    'the alternate construction must use its own hypotenuse and variable');
  assert.match(followup, /equating these gives a different linear equation, with cos\(A\) = x\/15/i,
    'the alternate construction must use its own linear relation and cosine ratio');
  assert.doesNotMatch(followup, /check which|the learner used|never transfer/i,
    'internal author directions and instructions for unmentioned alternatives must not reach the student');
  const frenchFollowup = cart.solution_routes[0].teaching_followups[0].fr;
  assert.ok(frenchFollowup.includes('Il y a deux constructions perpendiculaires différentes') && frenchFollowup.includes('x² + h² = 7²'),
    'the paired locale must stay student-facing and preserve the selected construction');
  assert.ok(frenchFollowup.includes('une équation linéaire') && frenchFollowup.includes('une autre équation linéaire'),
    'the French route explanation must preserve the linear-cancellation correction');
  assert.doesNotMatch(followup, /49\.33|193\/210|23°/,
    'route correction must not reveal missing numeric answers');
  const session = {
    history: replay.messages.filter(message => message.sequence <= 3).map(message => ({
      role: message.role === 'learner' ? 'user' : 'assistant', content: message.content,
    })),
    conceptStates: replay.turns[1].state_after.concept_states,
    analytics: { events: [{ type: 'teaching_support', turn: 1,
      source_id: `solution_routes.${routeSupport.route_id}.teaching_explanation` }] },
  };
  const selected = sourceGroundedConcernCandidate({ cart, session,
    activeStepId: replay.turns[1].active_step_id, studentMessage: learnerWork, locale: 'en' });
  // The deterministic selector now prefers the directly matched authored
  // clarification for this mixed work-plus-route message (clarifications
  // outrank route cards); the corrective route follow-up chain itself stays
  // covered by the s4q17 follow-up checks above.
  assert.equal(selected?.id, 'conversation_anchors.clarification_responses.cosine_law',
    'a mixed work-plus-route concern selects its directly matched authored clarification');
  assert.match(selected.text, /Side a is OPPOSITE to angle A/);
  const genericComparison = authoredSolutionRouteSupport(cart,
    'The cosine law is faster, so why do we need the perpendicular route?', 'en');
  assert.deepEqual(genericComparison.teaching_followups, [],
    'a general route-comparison concern must not select a detailed derivation it did not ask for');
  const challengerTransfer = authoredSolutionRouteSupport(cart,
    'Can you show a real triangle example where the coordinate method beats this perpendicular method?', 'en');
  assert.equal(challengerTransfer?.teaching_followups?.length || 0, 0,
    'asking for a method comparison/example must not select a calculation follow-up');
  assert.equal(authoredSolutionRouteSupport(cart,
    'Why do the x² terms cancel in the perpendicular equations?', 'en')?.teaching_followups.length, 1,
  'explicit algebraic reasoning concern selects the authored derivation detail');
  const invalidIntent = structuredClone(cart);
  invalidIntent.solution_routes[0].teaching_followups[0].intent = 'always_send_every_followup';
  assert.match(solutionCompletionContractError(invalidIntent), /supported optional intent metadata/,
    'the compiler rejects undeclared route-follow-up intent types');
});
check('a repeated route-necessity concern selects the cartridge follow-up, not generic model prose', () => {
  const cart = carts[3];
  const message = 'I get that the perpendicular derivation shows where the formula comes from, but is that really necessary here, or is it just extra work when the cosine rule already does the job in one step?';
  const route = authoredSolutionRouteSupport(cart, message, 'en');
  const expected = cart.solution_routes[0].teaching_followups.find(item => item.intent === 'method_necessity').en;
  assert.deepEqual(route?.teaching_followups, [expected],
    'the route matcher selects only the declared necessity answer for this question');
  const session = {
    history: [
      { role: 'user', content: 'All three sides are known; I used the cosine rule to find cos(A), then arccos.' },
      { role: 'assistant', content: cart.solution_routes[0].teaching_explanation.en },
    ],
    conceptStates: { understands_goal: 'LIT', writes_cosine_law: 'LIT', substitutes_values: 'LIT',
      isolates_cos_a: 'LIT', applies_inverse_cosine: 'BLOCKED', rounds_answer: 'UNLIT' },
    analytics: { events: [{ type: 'teaching_support', turn: 1,
      source_id: 'completion.concern.authored_selection',
      authored_source_id: 'solution_routes.cosine_law_from_three_sides.teaching_explanation' }] },
  };
  const selected = buildAuthoredTeachingCatalog({ cart, session, activeStepId: 'applies_inverse_cosine',
    studentMessage: message, locale: 'en', focusConcern: true });
  // The already-delivered route explanation is not repeated, and the active
  // concept's explanation (which carries the final angle) stays blocked
  // until earned; the natural guarded tutor path handles the concern.
  assert.deepEqual(selected, [],
    'the already-delivered route explanation is not repeated; the unearned answer-revealing explanation stays blocked');
  assert.equal(hasAuthoredOpenConcernSupport([{ kind: 'alternative_route_teaching_followup', conceptId: null }]), true,
    'a directly matched authored route follow-up is valid open-concern support without a concept ID');
  assert.equal(hasAuthoredOpenConcernSupport([{ kind: 'alternative_route_teaching_explanation', conceptId: null }]), false,
    'an unrelated route explanation does not by itself authorize broad concern selection');
  assert.equal(authoredSolutionRouteSupport(cart, 'What does inverse cosine mean?', 'en'), null,
    'a definition question does not select route-necessity support');
});
check('arbitrary strategy overview never becomes comparison support', () => {
  const cart = structuredClone(carts[1]);
  cart.strategy_overview = { en: 'DISTRACTORS TEST WHETHER THE STUDENT CAN PLAN.', fr: 'Les distracteurs testent la planification.' };
  const catalog = buildAuthoredTeachingCatalog({ cart, activeStepId: 'understands_strategy',
    studentMessage: 'Which method is better, and why?' });
  assert.equal(catalog.some(item => item.text.includes('DISTRACTORS TEST')), false);
});
check('expansion check without a full redo keeps its authored checking support', () => {
  // s3q02's product_then_square checking route was retired with the route
  // redesign; the checking question now keeps its authored learner-question
  // support through the compiled problem contract.
  const cart = compileCartridge(carts[0], 'en');
  const message = 'Is there a way to check my trinomial expansion without redoing the whole thing?';
  assert.equal(learnerAsksExpansionCheck(message), true);
  const session = { history: [{ role: 'user', content: 'My route starts with (12x² - 11x + 2)².' }] };
  const catalog = buildAuthoredTeachingCatalog({ cart, session, activeStepId: 'collects_like_terms', studentMessage: message });
  assert.ok(catalog.some(item => item.id === 'problem_contract.learner_questions.items.support_03.student_help'),
    'the checking question keeps its authored substitution-check support');
});
check('mere method language without a comparison does not divert teaching', () => {
  assert.equal(learnerAsksMethodComparison('I will use this method now.'), false);
  assert.equal(learnerAsksMethodComparison('Do I multiply these out term by term?'), false);
});
check('a middle-term why-question keeps the square explanation selectable', () => {
  // The raw square_binomial anchor was folded into the problem contract; the
  // compiled cartridge exposes the cross-products explanation through the
  // first-square concept's formula explanation.
  const compiled = compileCartridge(carts[0], 'en');
  const catalog = buildAuthoredTeachingCatalog({ cart: compiled, session: { history: [], conceptStates: {} },
    activeStepId: 'expands_first_square',
    studentMessage: "Can you explain why (4x-1)^2 really has that -8x middle term? Where does it come from?" });
  const support = catalog.find(item => item.id === 'concepts.expands_first_square.formula_explanation');
  assert.ok(support, 'the cross-products explanation stays selectable for the middle-term question');
  assert.match(support.text, /cross-products/i);
});
check('repeated direct concern routes away from unrelated unused step help', () => {
  const message = 'I expanded it correctly: 144x⁴ − 264x³ + 169x² − 44x + 4, option B. But I still do not understand why the middle term −2ab has to be there. Why does the cross term appear?';
  const priorExplanation = carts[0].conversation_anchors.clarification_responses.square_binomial.en;
  const session = { history: [{ role: 'assistant', content: priorExplanation }] };
  const concern = previouslyDeliveredDirectConcern(carts[0], session, message, 'en');
  assert.deepEqual(concern?.topics, ['square_binomial']);
  assert.equal(concern?.explanations[0], carts[0].conversation_anchors.clarification_responses.square_binomial.en);
  const compiled = compileCartridge(carts[0], 'en');
  const catalog = buildAuthoredTeachingCatalog({ cart: compiled,
    session: { history: [{ role: 'assistant', content: compiled.concepts.expands_first_square.formula_explanation.en }], conceptStates: {} },
    activeStepId: 'expands_first_square', studentMessage: message });
  assert.ok(!catalog.some(item => item.id.endsWith('.square_binomial')),
    'the retired raw anchor is no longer offered through the compiled catalog');
  assert.ok(catalog.some(item => item.id.endsWith('.learner_questions.items.support_02.student_help')),
    'authored problem-contract help remains available after a repeated concern; repeat refusal happens at delivery');
  const orchestrator = readFileSync('lib/session-orchestrator.js', 'utf8');
  assert.match(orchestrator, /previouslyDeliveredDirectConcern\(cart, session, message, locale\)/,
    'the shared turn owner routes this still-open, previously answered direct concern');
  assert.match(orchestrator, /openConcernSupport: completionConcern\.priorSupport\?\.explanations \|\| \[\]/,
    'the tutor receives prior source support to explain responsively rather than select unrelated help');
});
check('repeated-concern routing transfers to another cartridge topic', () => {
  const cart = carts[2];
  const heightSupport = cart.conversation_anchors.clarification_responses.height;
  const session = { history: [heightSupport.en, ...heightSupport.variants.map(item => item.en)]
    .map(content => ({ role: 'assistant', content })) };
  const result = previouslyDeliveredDirectConcern(cart, session,
    'I still do not understand why the height must be perpendicular. Can you explain why?', 'en');
  assert.deepEqual(result?.topics, ['height']);
  const fresh = previouslyDeliveredDirectConcern(cart, { history: [] },
    'I still do not understand why the height must be perpendicular. Can you explain why?', 'en');
  assert.equal(fresh, null, 'unused authored support remains available to the selector');
});
check('a sign-check question keeps the sign-owned transformation support selectable', () => {
  // The raw sign_errors anchor was folded into the problem contract; the
  // compiled cartridge carries sign teaching through the transformation
  // support items.
  const compiled = compileCartridge(carts[0], 'en');
  const catalog = buildAuthoredTeachingCatalog({ cart: compiled, session: { history: [], conceptStates: {} },
    activeStepId: 'multiplies_trinomials',
    studentMessage: 'Did I handle the signs right, especially −8x × (−12x) = +96x²?' });
  const support = catalog.find(item => item.id === 'problem_contract.transformations.items.second_square.teaching_support');
  assert.ok(support, 'the sign-owned transformation support stays selectable');
  assert.match(support.text, /Keep each negative sign attached to its term/i);
});
check('verified strategy work keeps step scaffolds while an out-of-catalog id stays invalid', () => {
  const compiled = compileCartridge(carts[0], 'en');
  const session = { history: [], conceptStates: {} };
  const strategy = 'I can expand the two squares separately, then multiply the trinomials.';
  const catalog = buildAuthoredTeachingCatalog({ cart: compiled, session, activeStepId: 'expands_first_square',
    studentMessage: strategy, locale: 'en', graphProgressedThisTurn: true });
  assert.ok(catalog.some(item => item.id === 'concepts.expands_first_square.recovery_scaffold'));
  assert.equal(parseAuthoredTeachingSelection(
    '{"selection_id":"conversation_anchors.clarification_responses.sign_errors"}', catalog), null,
  'an irrelevant exact source ID is still invalid when it is outside the current catalog');
  const signQuestion = 'Can you check my sign? I wrote −8x × (−12x) = −96x².';
  const correction = buildAuthoredTeachingCatalog({ cart: compiled, session, activeStepId: 'multiplies_binomials',
    studentMessage: signQuestion, locale: 'en', graphProgressedThisTurn: true });
  assert.ok(correction.some(item => item.id === 'problem_contract.transformations.items.second_square.teaching_support'),
    'a real sign concern keeps the sign-owned transformation support');
});
check('verified alternative does not offer a compulsory canonical restart', () => {
  // s3q02's route-teaching cards were retired with the route redesign; the
  // compiled cartridge answers a route claim with authored problem-contract
  // support rather than any forced canonical restart.
  const compiled = compileCartridge(carts[0], 'en');
  const first = 'I use (12x² - 11x + 2)² instead. Is that valid?';
  const catalog = buildAuthoredTeachingCatalog({ cart: compiled, session: { history: [], conceptStates: {} },
    activeStepId: 'expands_first_square', studentMessage: first });
  assert.ok(catalog.length > 0);
  assert.ok(!catalog.some(item => item.id === 'strategy_overview'),
    'the planning overview never becomes route-claim support');
  const session = { history: [{ role: 'user', content: first }, { role: 'assistant', content: compiled.strategy_overview.en }] };
  for (const studentMessage of [
    'Is there actually a reason to prefer the other method, or is it just habit?',
    'My squared result is B. Is the other method safer because of sign errors, or only more familiar?',
  ]) {
    const followUp = buildAuthoredTeachingCatalog({ cart: compiled, session, activeStepId: 'multiplies_trinomials', studentMessage });
    assert.ok(followUp.some(item => item.id === 'problem_contract.learner_questions.items.support_02.student_help'),
      'method-preference follow-ups keep their authored support');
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
  const catalog = buildAuthoredTeachingCatalog({ cart:carts[2], session: { history: [], conceptStates: {} },
    activeStepId:'sets_angle_d_sine_law', studentMessage:'BD = 113.5 cm. Can I use that to calculate the height?' });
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
    // The v7 compiler binds problem_contract identity to the cartridge
    // question_id; keep them in sync when renaming.
    if (unseen.problem_contract?.identity_source) {
      unseen.problem_contract.identity_source.question_id = 'independent_new_question';
    }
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
check('S4Q17 method comparison receives the cartridge-owned valid-route trade-off', () => {
  const cart = carts[2];
  const message = 'Could my coordinate route be more direct than going through BD?';
  const support = authoredSolutionRouteSupport(cart, message, 'en');
  assert.ok(support, 'the declared method-comparison question should select authored route support');
  assert.match(support.teaching_explanation, /sin\(D\)\/AB = sin\(135°\)\/73/,
    'the law-of-sines route must be mathematically explicit');
  assert.match(support.teaching_explanation, /AD²=\(AB\+h\)²\+h²/,
    "the learner's direct-height route must be preserved as valid");
  assert.match(support.teaching_explanation, /\+x toward C and \+y toward A/,
    'the coordinate route must bind signs to an explicit axis convention');
  assert.match(support.teaching_explanation,
    /AD²=AB²\+BD²−2·AB·BD·cos\(135°\)(?:,| is) solved as a quadratic for BD/,
    'the cosine-law route must identify the correct opposite side and unknown');
  assert.match(support.teaching_explanation,
    /AB<AD[\s\S]*BD- and h-quadratics[\s\S]*one positive root/,
    'the route explanation must provide the checked root-sign result, not invite an unverified root-choice claim');
  assert.match(support.teaching_explanation,
    /need AB from ABC[\s\S]*same h-quadratic/,
    'route facts preserve the shared prerequisite without falsely saying already demonstrated AB is missing');
  assert.doesNotMatch(support.teaching_explanation, /AB=86 cos 55°|AB is missing/,
    'a pre-proof explanation cannot reveal a future numeric step or erase already demonstrated work');
  assert.ok(support.teaching_explanation.length < 700,
    'route support should stay concise enough to guide a responsive explanation, not dump the whole solution design');
  assert.doesNotMatch(support.teaching_explanation, /\b(?:do not|must not|scope for|do not infer|accept either route)\b/i,
    'student-facing route knowledge must not mix in internal guard instructions');
  assert.doesNotMatch(support.teaching_explanation, /49\.33|29\.25|20\.68|1660/,
    'pre-proof route support must not reveal target numerical results');
  assert.equal(authoredSolutionRouteSupport(cart, 'What is the height?', 'en'), null,
    'ordinary quantity questions should not be diverted into route comparison');
  const french = authoredSolutionRouteSupport(cart,
    'Ma méthode par coordonnées est-elle aussi valide que celle avec BD, et pourquoi?', 'fr');
  assert.ok(french, 'the paired French route teaching must be selectable');
  assert.match(french.teaching_explanation, /AD²=\(AB\+h\)²\+h²/);
  assert.doesNotMatch(french.teaching_explanation, /49,33|29,25|20,68|1660/,
    'the paired French route teaching must not reveal target numerical results');
  assert.match(french.teaching_explanation, /l’axe x positif vers C et l’axe y positif vers A/,
    'the French coordinate route must preserve the same sign convention');
  assert.match(french.teaching_explanation,
    /AB<AD[\s\S]*équations quadratiques en BD et h[\s\S]*une racine positive/,
    'the French route explanation must carry the same checked root-sign result');
  assert.match(french.teaching_explanation,
    /exigent AB du triangle ABC[\s\S]*la même quadratique/,
    'the French route facts preserve the prerequisite without discarding already demonstrated work');
  assert.ok(french.teaching_explanation.length < 700,
    'French route support should be concise as well');
  const routePrompt = buildTutorPrompt(cart,
    { history: [], conceptStates: {}, litCount: 0, totalConcepts: Object.keys(cart.concepts).length },
    'en', 'finds_bc_and_ab', {
      openConcern: true,
      latestMessage: 'Is my cosine-law method safer than the coordinate route if it has two positive roots?',
    });
  assert.match(routePrompt, /BD- and h-quadratics[\s\S]*one positive root/,
    'the checked root-sign fact must reach the live prompt for a relevant route concern');
  assert.match(routePrompt, /When a learner proposes a method conditionally[\s\S]*Do not call a prerequisite unnecessary while relying on it/,
    'the shared route-concern prompt preserves conditional premises and missing prerequisites');
  const prompt = buildTutorPrompt(cart, { history: [], conceptStates: {}, litCount: 0, totalConcepts: Object.keys(cart.concepts).length },
    'en', 'finds_height', { openConcern: true, latestMessage: 'Could I use DF = DE - BC?' });
  assert.match(prompt, /A sketch is not proof of alignment, equal lengths, perpendicularity, or scale/,
    'the shared prompt must stop treating visual placement as a geometric fact');
  const invalidStudentFormula = 'BD² = AB² + 73² − 2·AB·73·cos 135°';
  const invalidFormulaPrompt = buildTutorPrompt(cart,
    { history: [], conceptStates: {}, litCount: 0, totalConcepts: Object.keys(cart.concepts).length },
    'en', 'finds_bd', { openConcern: true, latestMessage: invalidStudentFormula });
  assert.match(invalidFormulaPrompt, /INCORRECT ATTEMPT/,
    'a learner-substituted wrong cosine-law formula must reach the authored misconception owner');
  assert.match(invalidFormulaPrompt, /The correct cosine-law equation is AD² = AB² \+ BD²/,
    'the prompt must supply the correct included-angle relationship, not merely label the attempt wrong');
  const expandedInvalidFormulaPrompt = buildTutorPrompt(cart,
    { history: [], conceptStates: {}, litCount: 0, totalConcepts: Object.keys(cart.concepts).length },
    'en', 'finds_bd', { openConcern: true,
      latestMessage: 'BD² = AB² + 73² + AB·73√2; then h = BD/√2.' });
  assert.match(expandedInvalidFormulaPrompt, /INCORRECT ATTEMPT/,
    'the trigger must also catch the equivalent expanded form that was actually endorsed live');
  const validStudentFormulaPrompt = buildTutorPrompt(cart,
    { history: [], conceptStates: {}, litCount: 0, totalConcepts: Object.keys(cart.concepts).length },
    'en', 'finds_bd', { openConcern: true,
      latestMessage: 'AD² = AB² + BD² − 2 × AB × BD × cos(135°)' });
  assert.doesNotMatch(validStudentFormulaPrompt, /INCORRECT ATTEMPT/,
    'the same cartridge trigger must not reject the valid included-angle equation');
  for (const question of [
    'Is that quadratic actually unavoidable, or is there a way to get the trapezoid height without solving for BD explicitly?',
    'Is there an alternative relation that gets the height without finding BD?',
    'Do we have to solve for BD, or can another route find the height directly?',
    'Are we expected to solve the law-of-cosines route by hand, or is there a cleaner split?',
    'Is the tutor’s way actually shorter than the alternative route?',
    'Can you show an actual case where this perpendicular-drop setup is harder than the other technique?',
    'Can you show a concrete example where the sine-law catches a mis-step that the coordinate quadratic hides? Is the BD check useful or just a preference?',
  ]) {
    assert.equal(learnerRequestsRouteComparison(question, 'en'), true, question);
    assert.ok(authoredSolutionRouteSupport(cart, question, 'en'), question);
  }
  const declarativeSequenceRequest = 'I’d like to know which sequence is cleaner: calculate BC and AB first, or calculate AB before using triangle ABD.';
  assert.equal(learnerRequestsRouteComparison(declarativeSequenceRequest, 'en'), true,
    'R25 regression: a route-comparison request need not end in a question mark');
  assert.ok(authoredSolutionRouteSupport(cart, declarativeSequenceRequest, 'en'));
  const r26FollowUp = 'If it is purely a sequencing preference, this order may be insurance against forgetting BC. So is the actual advantage just avoiding that omission?';
  assert.equal(learnerRequestsRouteComparison(r26FollowUp, 'en'), true,
    'R26 regression: a direct follow-up may refer back to a method comparison in the immediately preceding clause');
  assert.ok(authoredSolutionRouteSupport(cart, r26FollowUp, 'en'));
  const concernWithoutComparisonSignal = 'Why does the trapezoid have a perpendicular height?';
  assert.equal(learnerRequestsRouteComparison(concernWithoutComparisonSignal, 'en'), false);
  assert.equal(authoredSolutionRouteSupport(cart, concernWithoutComparisonSignal, 'en'), null,
    'a direct height question must not be mistaken for a route comparison');
  const r14Concern = 'Can you show a concrete example where the sine-law catches a mis-step that the coordinate quadratic hides? Is the BD check useful or just a preference?';
  const r14Prompt = buildTutorPrompt(cart,
    { history: [], conceptStates: {}, litCount: 0, totalConcepts: Object.keys(cart.concepts).length },
    'en', 'finds_bd', { openConcern: true, latestMessage: r14Concern });
  assert.match(r14Prompt, /AUTHORITATIVE CARTRIDGE ROUTE SUPPORT/,
    'the observed nuanced route-comparison question must receive the authored route facts');
  for (const question of [
    'What is a quadratic equation?',
    'How do I calculate sin(55°)?',
    'What is the trapezoid height?',
    'What order should I use for the next calculation?',
  ]) assert.equal(learnerRequestsRouteComparison(question, 'en'), false, question);
  const frenchNecessity = 'Est-il nécessaire de résoudre cette équation, ou existe-t-il une autre relation sans calculer BD?';
  assert.ok(authoredSolutionRouteSupport(cart, frenchNecessity, 'fr'), 'French route-necessity questions should receive paired authored support');
const frenchTradeoff = 'Cette démarche est-elle plus difficile qu’une autre méthode?';
  assert.ok(authoredSolutionRouteSupport(cart, frenchTradeoff, 'fr'), 'French route trade-off questions should receive paired authored support');
});
check('S4Q11 recognizes a valid perpendicular derivation and answers why the canonical route was assigned', () => {
  const cart = carts[3];
  const saved = load('data/benchmarks/lessons/s4q11_challenger_2026-09-25T05-51-56-386Z.json');
  const message = saved.turns[0].submitted_message;
  assert.equal(learnerRequestsRouteComparison(message, 'en'), true,
    'the real answer-plus-question turn is a method-comparison request');
  const context = { cart, session: { history: [], conceptStates: {} },
    activeStepId: 'applies_inverse_cosine', studentMessage: message, locale: 'en' };
  const candidate = sourceGroundedConcernCandidate(context);
  assert.equal(candidate?.id, 'solution_routes.cosine_law_from_three_sides.teaching_explanation');
  assert.match(candidate.text, /the cosine law is the direct method[\s\S]*step-by-step prompts are a scaffold, not a requirement[\s\S]*valid route/);
  assert.doesNotMatch(candidate.text, /Your perpendicular setup/,
    'an available route must not be falsely attributed to the learner');
  assert.doesNotMatch(candidate.text, /193\/210|23\.22|23°/,
    'route explanation does not disclose a numeric result the learner has not supplied');
  const guard = evaluateTutorReply(candidate.text, { cart, activeStepId: context.activeStepId,
    session: context.session, studentMessage: message, requireActiveQuestion: false, locale: 'en' });
  assert.equal(guard.allow, true, 'the source-owned explanation remains delivery-guard legal');
  const natural = 'Why do we need the cosine law here? Is the perpendicular route actually messier, or is it just about speed?';
  assert.equal(learnerRequestsRouteComparison(natural, 'en'), true,
    'a natural method-necessity question should not fall through to generic generation');
  assert.equal(learnerRequestsRouteComparison('Why do we need the cosine law formula here?', 'en'), false,
    'a question about one formula must not be diverted into an alternative-route comparison');
  assert.ok(authoredSolutionRouteSupport(cart, natural, 'en'));
  const routePrompt = buildTutorPrompt(cart,
    { history: [{ role: 'assistant', content: candidate.text }], conceptStates: {}, litCount: 2,
      totalConcepts: Object.keys(cart.concepts).length },
    'en', 'isolates_cos_a', { latestMessage: natural, openConcern: true });
  assert.match(routePrompt, /OPEN STUDENT QUESTION — THIS TURN'S PRIORITY/,
    'a route comparison that continues after authored support is exhausted must retain priority in model generation');
  assert.match(routePrompt, /AUTHORITATIVE CARTRIDGE ROUTE SUPPORT/,
    'the same generated reply must still be bounded by the declared route facts');
  assert.match(routePrompt, /Discuss only the problem-specific facts supported here/,
    'the model must not generalize method requirements or invent examples beyond the cartridge support');
  assert.equal(learnerRequestsRouteComparison('What is the cosine law?', 'en'), false,
    'a plain definition request is not method comparison');
  const actualStepQuestion = load('data/benchmarks/lessons/s4q11_challenger_2026-09-25T08-11-30-169Z.json').turns[0].submitted_message;
  // Clarifications now outrank route cards in the deterministic selector; the
  // cosine-law clarification directly answers the opposite-side framing.
  const actualCandidate = sourceGroundedConcernCandidate({ ...context, studentMessage: actualStepQuestion });
  assert.equal(actualCandidate?.id, 'conversation_anchors.clarification_responses.cosine_law',
    'the actual direct-formula-versus-step-order concern selects its matched cosine-law clarification');
  assert.match(actualCandidate.text, /Side a is OPPOSITE to angle A/,
    'the answer connects the cosine law to the opposite-side pairing the learner asked about');
  const firstStepQuestion = load('data/benchmarks/bank-recordings/expert-preview-local-gemma4-20260925-b6-live/s4q11_challenger.json').turns[1].submitted_message;
  assert.equal(learnerRequestsRouteComparison(firstStepQuestion, 'en'), true,
    'the learner question about why side-labeling must precede direct application is classified as a route concern');
  const firstStepCandidate = sourceGroundedConcernCandidate({ ...context, studentMessage: firstStepQuestion });
  assert.equal(firstStepCandidate?.id, 'conversation_anchors.clarification_responses.cosine_law',
    'the first-step concern reaches its matched cosine-law clarification instead of a generic fallback');
});
check('mixed work-plus-question keeps its cartridge support available after the selector declines it', () => {
  const cart = carts[4];
  const message = 'I worked out the water left after 6 hours: 15000 - (10 × 6) = 15000 - 60 = 14940 liters. Then 14940 ÷ 10 = 1494 more hours to empty.\n\nBut I am wondering about a different approach: the total time to empty the whole tank from full is 15000 ÷ 10 = 1500 hours. If 6 hours have passed, could I just do 1500 ÷ 6 = 250 hours remaining? Is that a valid way to get the remaining time, or does it not work here?';
  const catalog = buildAuthoredTeachingCatalog({ cart, session: { history: [], analytics: { events: [] } },
    activeStepId: 'understands_situation', studentMessage: message, locale: 'en', focusConcern: true });
  const ratioSupportIndex = catalog.findIndex(item => item.id
    === 'conversation_anchors.clarification_responses.duration_ratio');
  assert.equal(ratioSupportIndex, 0,
    'the source clarification for the named duration-ratio question is the focused support');
  const prompt = buildTutorPrompt(cart, { history: [], conceptStates: {}, litCount: 0,
    totalConcepts: Object.keys(cart.concepts).length }, 'en', 'understands_situation', {
    latestMessage: message, openConcern: true,
    openConcernSourceOptions: catalog.map(item => ({ id: item.id, text: item.text })),
  });
  assert.match(prompt, /AUTHORITATIVE CLARIFICATION TASK[\s\S]*250 − 1 = 249 intervals REMAIN[\s\S]*250 × 6 h instead gives the full 1,500 h/,
    'natural generation receives the specific source relationship and its total-versus-remaining distinction');
  assert.match(prompt, /total 6-hour intervals = 250[\s\S]*elapsed 6-hour intervals = 1[\s\S]*remaining 6-hour intervals = 249/,
    'source-declared quantity roles are made visible to the tutor prompt');
  assert.match(prompt, /two payloads: validated mathematical work and the current question/,
    'the response contract must keep validated work separate from the open question');
  const ratioExplanation = cart.conversation_anchors.clarification_responses.duration_ratio;
  assert.match(ratioExplanation.en, /250 − 1 = 249 intervals REMAIN[\s\S]*250 × 6 h instead gives the full 1,500 h/,
    'the cartridge distinguishes the total interval count from the remaining interval count');
  assert.match(ratioExplanation.fr, /250 − 1 = 249 intervalles RESTENT[\s\S]*250 × 6 h donne plutôt les 1 500 h totales/,
    'the same source-grounded quantity distinction is available in French');
  assert.match(ratioExplanation.en, /numerals can accidentally coincide:[\s\S]*4 h ÷ 2 h = 2[\s\S]*does not make the ratio a duration/,
    'the source answer distinguishes accidental numeric equality from a dimensionally valid time formula');
  assert.equal(hasAuthoredOpenConcernSupport(catalog), true,
    'a directly matched concept-linked clarification qualifies as safe concern support');
  assert.equal(hasAuthoredOpenConcernSupport([{ kind: 'recovery_scaffold', conceptId: 'understands_situation' }]), false,
    'an unrelated step scaffold cannot masquerade as concern-specific support');
  assert.match(cart.concepts.finds_total_time.misconceptions.duration_ratio_as_rate.en,
    /One interval has elapsed, so 249 remain; 249 × 6 h = 1,494 h/,
    'the misconception correction carries the same correct interval interpretation');
});
console.log(`AUTHORED TEACHING SELECTION: GREEN (${checks} checks)`);
