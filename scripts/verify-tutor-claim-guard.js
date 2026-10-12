#!/usr/bin/env node
/**
 * Bank-wide tutor claim guard smoke — declarative validators, not per-question patches.
 */
import { readFileSync, readdirSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import { evaluateTutorReply } from '../lib/tutor-math-guard.js';
import { tutorTeachesListedMisconception } from '../lib/tutor-claim-guard.js';
import { buildCartridgeTemplateReply } from '../lib/step-templates.js';
import { matchesWrongCosineLawSideAssignment } from '../lib/cosine-law-claim.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');

function loadAllCartridges() {
  const carts = [];
  for (const level of ['sec3', 'sec4']) {
    const dir = join(ROOT, 'data', 'cartridges', level);
    for (const file of readdirSync(dir).filter(f => f.endsWith('.json'))) {
      carts.push(JSON.parse(readFileSync(join(dir, file), 'utf8')));
    }
  }
  return carts;
}

const BLOCKED_SAMPLES = [
  { text: 'cos(35°) = BC/86', step: 'finds_bc_and_ab', cartId: 's4q17' },
  { text: '\\[ x^2 \\]', step: null, cartId: null },
  { text: 'multiply all three dimensions', step: 'identifies_base_area', cartId: 's3q05' },
];

function main() {
  const carts = loadAllCartridges();
  const byId = Object.fromEntries(carts.map(c => [c.question_id, c]));
  let fails = 0;

  const s4 = byId.s4q17;
  const g1 = evaluateTutorReply('cos(35°) = BC/86', { cart: s4, activeStepId: 'finds_bc_and_ab', locale: 'en' });
  if (g1.allow) { console.error('FAIL s4q17 cos35 should block'); fails++; }
  else console.log('OK s4q17 blocks cos(35)');

  const s3 = byId.s3q05;
  const g2 = evaluateTutorReply('multiply all three dimensions for surface area', { cart: s3, activeStepId: 'computes_base_area', locale: 'en' });
  if (g2.allow) { console.error('FAIL s3q05 volume confusion should block'); fails++; }
  else console.log('OK s3q05 blocks volume-as-SA');
  const g2fr = evaluateTutorReply(
    "C'est bien noté! Pour développer (4x - 1)², (4x - 1)² = 16x² - 8x + 1. Quelle est la suite?",
    { cart: byId.s3q02, activeStepId: 'understands_strategy', locale: 'fr' },
  );
  if (g2fr.allow) { console.error('FAIL s3q02 French affirmed active-step reveal should block'); fails++; }
  else console.log('OK s3q02 blocks French affirmed active-step reveal');
  const sessionS3q04FindsAd = {
    conceptStates: Object.fromEntries(byId.s3q04.concept_order.map((id) => {
      if (id === 'understands_goal') return [id, 'LIT'];
      if (id === 'finds_AD') return [id, 'BLOCKED'];
      return [id, 'UNLIT'];
    })),
    history: [{ role: 'user', content: 'triangle rectangle' }],
  };
  const g2frBareResult = evaluateTutorReply(
    "Dans le triangle rectangle ABD, AD² = 60² - 48², donc AD = 36 cm. Peux-tu vérifier?",
    {
      cart: byId.s3q04,
      activeStepId: 'finds_AD',
      session: sessionS3q04FindsAd,
      studentMessage: 'triangle rectangle',
      locale: 'fr',
    },
  );
  if (g2frBareResult.allow) { console.error('FAIL s3q04 French bare active result should block'); fails++; }
  else console.log('OK s3q04 blocks French bare active result');
  const g2frExpandedResult = evaluateTutorReply(
    "AD² = 60² - 48² = 1296. Donc, AD = √1296 = 36 cm. Maintenant, peux-tu calculer CD?",
    {
      cart: byId.s3q04,
      activeStepId: 'finds_AD',
      session: sessionS3q04FindsAd,
      studentMessage: 'triangle rectangle',
      locale: 'fr',
    },
  );
  if (g2frExpandedResult.allow) { console.error('FAIL s3q04 expanded concluded result should block'); fails++; }
  else console.log('OK s3q04 blocks expanded concluded result');
  const g2frFactorFallback = evaluateTutorReply(
    'Restons sur la factorisation. Peux-tu factoriser complètement l’expression actuelle ?',
    { cart: byId.s4q05, activeStepId: 'factors_difference_of_squares', locale: 'fr' },
  );
  if (!g2frFactorFallback.allow) { console.error('FAIL French complete-factorization fallback should allow'); fails++; }
  else console.log('OK allows French complete-factorization fallback');
  const invalidHypotenuseArea = evaluateTutorReply(
    "What relationship does the hypotenuse's area determine?",
    { cart: byId.s4q17, activeStepId: 'finds_angle_d', locale: 'en' },
  );
  if (invalidHypotenuseArea.allow) { console.error('FAIL a hypotenuse segment must not have area'); fails++; }
  else console.log('OK blocks segment-as-area language');
  const invalidBdPoint = evaluateTutorReply(
    'How does this determine the position of the BD point?',
    { cart: byId.s4q17, activeStepId: 'finds_bd', locale: 'en' },
  );
  if (invalidBdPoint.allow) { console.error('FAIL a two-letter segment must not be called a point'); fails++; }
  else console.log('OK blocks segment-as-point language');
  const gV7Close = evaluateTutorReply("Excellent work! You have unlocked **all 7 concepts** for this problem.\n\nGreat job! You've mastered all the key concepts for this problem. Click **Next Question** when you're ready to continue.", { cart: s3, activeStepId: null, locale: 'en' });
  if (gV7Close.allow) { console.error('FAIL v7 student contract should block internal all-lit close'); fails++; }
  else console.log('OK v7 blocks internal all-lit close');
  const gV7Math = evaluateTutorReply('The result of dividing 234 by 15 is indeed 15.8, not 15.6.', { cart: byId.s3q01, activeStepId: null, locale: 'en' });
  if (gV7Math.allow) { console.error('FAIL v7 student contract should block false arithmetic'); fails++; }
  else console.log('OK v7 blocks false arithmetic');
  const gS3Q01WrongSum = evaluateTutorReply(
    "You've calculated the sum correctly: 136 + 42 = 178, and then 178 + 36 = 214.",
    { cart: byId.s3q01, activeStepId: 'computes_mean_sum', locale: 'en' },
  );
  if (gS3Q01WrongSum.allow) { console.error('FAIL s3q01 wrong affirmed total should block'); fails++; }
  else console.log('OK s3q01 blocks wrong affirmed total');
  const sessionS3Q01Sum = {
    conceptStates: Object.fromEntries(
      byId.s3q01.concept_order.map(id => [id, id === 'computes_mean_sum' ? 'BLOCKED' : (
        ['understands_goal', 'checks_mode'].includes(id) ? 'LIT' : 'UNLIT'
      )]),
    ),
  };
  const sessionS3Q01Mode = {
    conceptStates: Object.fromEntries(
      byId.s3q01.concept_order.map(id => [id, id === 'checks_mode' ? 'BLOCKED' : (
        id === 'understands_goal' ? 'LIT' : 'UNLIT'
      )]),
    ),
  };
  const gS3Q01ModeToRange = evaluateTutorReply(
    "That's a smart approach! Let's start with the range. What is the difference between the highest and lowest values?",
    { cart: byId.s3q01, activeStepId: 'checks_mode', session: sessionS3Q01Mode, locale: 'en' },
  );
  if (gS3Q01ModeToRange.allow) { console.error('FAIL s3q01 range prompt should block during mode'); fails++; }
  else console.log('OK s3q01 blocks range prompt during mode step');
  const gS3Q01VagueMode = evaluateTutorReply(
    'Are you certain that a comprehensive calculation of all statistics is necessary for this step?',
    { cart: byId.s3q01, activeStepId: 'checks_mode', session: sessionS3Q01Mode, locale: 'en' },
  );
  if (gS3Q01VagueMode.allow) { console.error('FAIL s3q01 vague mode prompt should block'); fails++; }
  else console.log('OK s3q01 blocks vague mode prompt');
  const gS3Q01DownstreamMedian = evaluateTutorReply(
    'Now, what is the median of this ordered list of 15 numbers?',
    { cart: byId.s3q01, activeStepId: 'computes_mean_sum', session: sessionS3Q01Sum, locale: 'en' },
  );
  if (gS3Q01DownstreamMedian.allow) { console.error('FAIL s3q01 downstream median prompt should block during sum'); fails++; }
  else console.log('OK s3q01 blocks median prompt during mean-sum step');
  const gS3Q01BacktracksToMode = evaluateTutorReply(
    'What does the frequency of an item in a dataset signify about the distribution?',
    { cart: byId.s3q01, activeStepId: 'computes_mean_sum', session: sessionS3Q01Sum, locale: 'en' },
  );
  if (gS3Q01BacktracksToMode.allow) { console.error('FAIL s3q01 mode backtrack should block during sum'); fails++; }
  else console.log('OK s3q01 blocks mode backtrack during mean-sum step');
  const gInternalGuardCodes = evaluateTutorReply(
    'What do the guard codes mean here?',
    { cart: byId.s3q01, activeStepId: 'checks_mean_median', locale: 'en' },
  );
  if (gInternalGuardCodes.allow) { console.error('FAIL internal guard-code language should block'); fails++; }
  else console.log('OK blocks internal guard-code language');
  const gInternalFailureLabel = evaluateTutorReply(
    'What does "wrong mc option affirmation" imply about the intended outcome?',
    { cart: byId.s3q01, activeStepId: 'checks_mean_median', locale: 'en' },
  );
  if (gInternalFailureLabel.allow) { console.error('FAIL exposed internal failure label should block'); fails++; }
  else console.log('OK blocks exposed internal failure label');
  const gS3Q01ActiveSum = evaluateTutorReply(
    'Add the three chunk totals. What total do all 15 values make?',
    { cart: byId.s3q01, activeStepId: 'computes_mean_sum', session: sessionS3Q01Sum, locale: 'en' },
  );
  if (!gS3Q01ActiveSum.allow) { console.error('FAIL s3q01 active sum prompt should remain allowed', gS3Q01ActiveSum.failures); fails++; }
  else console.log('OK s3q01 allows active mean-sum prompt');
  const gS3Q01ActiveLabelCorrection = evaluateTutorReply(
    'We are working on: **Work out mean sum**. Add the data in smaller groups. What is 10 + 12?',
    {
      cart: byId.s3q01,
      activeStepId: 'computes_mean_sum',
      session: sessionS3Q01Sum,
      studentMessage: '60',
      locale: 'en',
      requireActiveQuestion: true,
    },
  );
  if (!gS3Q01ActiveLabelCorrection.allow) { console.error('FAIL active-step label must not trip its own prompt boundary', gS3Q01ActiveLabelCorrection.failures); fails++; }
  else console.log('OK active-step label permits a valid sum correction');
  const frenchLabelCart = {
    concepts: {
      computes_moyenne: {
        prompt_boundary: {
          blocked_terms: { en: ['mean'], fr: ['moyenne'] },
          required_term_groups: { en: [['sum'], ['data']], fr: [['somme'], ['données']] },
        },
      },
    },
  };
  const gS3Q01FrenchActiveLabelCorrection = evaluateTutorReply(
    'Nous travaillons sur : **Calculer moyenne**. La somme des données est corrigée. Quelle somme peux-tu écrire pour les données?',
    {
      cart: frenchLabelCart,
      activeStepId: 'computes_moyenne',
      session: { conceptStates: { computes_moyenne: 'BLOCKED' } },
      studentMessage: '60',
      locale: 'fr',
      requireActiveQuestion: true,
    },
  );
  if (!gS3Q01FrenchActiveLabelCorrection.allow) { console.error('FAIL French active-step label must not trip its own prompt boundary', gS3Q01FrenchActiveLabelCorrection.failures); fails++; }
  else console.log('OK French active-step label permits a valid sum correction');
  const gS3Q01WrongAttemptPraise = evaluateTutorReply(
    "You're on the right track! To find the total sum, add all the numbers. What total do you get?",
    {
      cart: byId.s3q01,
      activeStepId: 'computes_mean_sum',
      session: sessionS3Q01Sum,
      studentMessage: '60',
      locale: 'en',
      requireActiveQuestion: true,
    },
  );
  if (gS3Q01WrongAttemptPraise.allow) { console.error('FAIL wrong numeric attempt praise must be rejected'); fails++; }
  else console.log('OK blocks praise for a wrong numeric attempt');
  const gS3Q01InventedRange = evaluateTutorReply(
    'Add the numbers from 10 to 16, then from 17 to 20. What is the sum of the numbers from 10 to 16?',
    {
      cart: byId.s3q01,
      activeStepId: 'computes_mean_sum',
      session: sessionS3Q01Sum,
      studentMessage: 'i dont know',
      locale: 'en',
      requireActiveQuestion: true,
    },
  );
  if (gS3Q01InventedRange.allow) { console.error('FAIL invented consecutive data range must be rejected'); fails++; }
  else console.log('OK blocks an invented consecutive data range');
  const repetitionSession = {
    ...sessionS3Q01Sum,
    history: [
      { role: 'assistant', content: 'What total do you get when you add all 15 data values?' },
      { role: 'user', content: 'i dont know' },
    ],
  };
  const gS3Q01ComplaintRepeat = evaluateTutorReply(
    'You are right. We need the sum of the values. Can you calculate the sum of the numbers?',
    {
      cart: byId.s3q01,
      activeStepId: 'computes_mean_sum',
      session: repetitionSession,
      studentMessage: 'YOU ALREADY ASKED THAT!',
      locale: 'en',
      requireActiveQuestion: true,
    },
  );
  if (gS3Q01ComplaintRepeat.allow) { console.error('FAIL complaint cannot receive the same full-step request in new prose'); fails++; }
  else console.log('OK blocks the same teaching request after a repetition complaint');
  const gS3Q01ComplaintSmaller = evaluateTutorReply(
    'You are right; let us change approach. Try only 10 + 12 + 14 + 14 + 14. What total do these values give?',
    {
      cart: byId.s3q01,
      activeStepId: 'computes_mean_sum',
      session: repetitionSession,
      studentMessage: 'YOU ALREADY ASKED THAT!',
      locale: 'en',
      requireActiveQuestion: true,
    },
  );
  if (!gS3Q01ComplaintSmaller.allow) { console.error('FAIL smaller changed action after complaint should pass', gS3Q01ComplaintSmaller.failures); fails++; }
  else console.log('OK allows a smaller changed teaching action after complaint');
  const gS3Q01TrueDownstreamMean = evaluateTutorReply(
    'Now calculate the mean by dividing 234 by 15. What mean do you get?',
    { cart: byId.s3q01, activeStepId: 'computes_mean_sum', session: sessionS3Q01Sum, locale: 'en' },
  );
  if (gS3Q01TrueDownstreamMean.allow) { console.error('FAIL true downstream mean prompt must remain blocked'); fails++; }
  else console.log('OK true downstream mean prompt remains blocked');
  const gS3Q01VagueMeanMedian = evaluateTutorReply(
    'What do mean and median represent in this context?',
    { cart: byId.s3q01, activeStepId: 'checks_mean_median', locale: 'en' },
  );
  if (!gS3Q01VagueMeanMedian.allow) { console.error('FAIL current-subgoal understanding check must remain teachable'); fails++; }
  else console.log('OK allows a conceptual check without demanding every comparison result');
  const gS3Q01WrongMeanOperation = evaluateTutorReply(
    'How does dividing the values by 15 relate to the mean and median being equal?',
    { cart: byId.s3q01, activeStepId: 'checks_mean_median', locale: 'en' },
  );
  if (gS3Q01WrongMeanOperation.allow) { console.error('FAIL s3q01 imprecise mean operation should block'); fails++; }
  else console.log('OK s3q01 blocks imprecise mean operation');
  const gS3Q01FocusedMeanMedian = evaluateTutorReply(
    'After dividing 234 by 15, what are the mean and median, and are they equal?',
    { cart: byId.s3q01, activeStepId: 'checks_mean_median', locale: 'en' },
  );
  if (!gS3Q01FocusedMeanMedian.allow) { console.error('FAIL s3q01 focused mean-median prompt should allow', gS3Q01FocusedMeanMedian.failures); fails++; }
  else console.log('OK s3q01 allows focused mean-median prompt');
  const gNumericCorrection = evaluateTutorReply(
    'The mean is 234 ÷ 15 = 15.6; the median is 15. Using that correction, what complete result can you write for this step?',
    {
      cart: byId.s3q01,
      activeStepId: 'checks_mean_median',
      studentMessage: '15.4 around...ish',
      locale: 'en',
      requireActiveQuestion: true,
      enforcePromptFocus: false,
    },
  );
  if (!gNumericCorrection.failures.some(f => f.code === 'blocked_active_step_answer_reveal')) { console.error('FAIL deterministic correction must not disclose the unearned answer', gNumericCorrection.failures); fails++; }
  else console.log('OK deterministic copy-back correction is subject to the same disclosure guard');
  const gS3Q01MeanMedian = evaluateTutorReply(
    "You've confirmed that the mean and median are indeed equal, both being 15.",
    {
      cart: byId.s3q01,
      activeStepId: 'checks_iqr',
      studentMessage: "Both are 15, so they're equal.",
      locale: 'en',
    },
  );
  if (gS3Q01MeanMedian.allow) { console.error('FAIL s3q01 upstream mean/median misconception affirmation should block'); fails++; }
  else console.log('OK s3q01 blocks upstream mean/median misconception affirmation');
  const gS3Q01Quartile = evaluateTutorReply(
    'The median of the upper half is indeed 15, so Q3 = 15 and the IQR is 1.',
    {
      cart: byId.s3q01,
      activeStepId: 'checks_range',
      studentMessage: 'Q3 is 15, so the IQR is 1.',
      locale: 'en',
    },
  );
  if (gS3Q01Quartile.allow) { console.error('FAIL s3q01 upstream quartile misconception affirmation should block'); fails++; }
  else console.log('OK s3q01 blocks upstream quartile misconception affirmation');

  const s4q02 = byId.s4q02;
  const g2a1 = evaluateTutorReply(
    'Which correlation is STRONGER: -0.9 or +0.3? Which one tells you the variables are more closely related?',
    { cart: s4q02, activeStepId: 'understands_correlation_strength', locale: 'en' },
  );
  if (!g2a1.allow) { console.error('FAIL s4q02 opener should not count as premature answer-choice prompt'); fails++; }
  else console.log('OK s4q02 allows correlation which-one opener');

  const g2a2 = evaluateTutorReply(
    'Which answer choice matches your result?',
    { cart: s4q02, activeStepId: 'understands_correlation_strength', locale: 'en' },
  );
  if (g2a2.allow) { console.error('FAIL s4q02 early answer-choice prompt should block'); fails++; }
  else console.log('OK s4q02 blocks early answer-choice prompt');

  const s4q06 = byId.s4q06;
  const g2aOrientation = evaluateTutorReply(
    "Let's read the diagram and the answer choices carefully before choosing. Which vertex is named by ∠BAC?",
    { cart: s4q06, activeStepId: 'recalls_sine_law', locale: 'en' },
  );
  if (!g2aOrientation.allow) { console.error('FAIL s4q06 answer-choice orientation should allow a non-choice question'); fails++; }
  else console.log('OK s4q06 allows answer-choice orientation before a non-choice question');

  const g2a3 = evaluateTutorReply(
    'From the diagram: BC = 120 is opposite ∠A, and AC = 128 is opposite ∠B = 126°.',
    { cart: s4q06, activeStepId: 'recalls_sine_law', locale: 'en' },
  );
  if (!g2a3.allow) { console.error('FAIL s4q06 source-valid opposite pairs should allow'); fails++; }
  else console.log('OK s4q06 allows source-valid opposite pairs');

  const s4q17AngleSession = {
    conceptStates: Object.fromEntries(s4.concept_order.map(id => [id, id === 'finds_angle_d' ? 'BLOCKED' : 'UNLIT'])),
    history: [],
  };
  const s4q17CorrectionSession = {
    conceptStates: Object.fromEntries(s4.concept_order.map((id) => [id,
      ['understands_goal', 'finds_bc_and_ab', 'finds_ab'].includes(id) ? 'LIT'
        : id === 'sets_angle_d_sine_law' ? 'BLOCKED' : 'UNLIT'])),
    history: [],
  };
  const s4q17NumericLesson = JSON.parse(readFileSync(join(
    ROOT,
    'data/benchmarks/lessons/s4q17_misconception_2026-09-13T00-41-43-104Z.json',
  ), 'utf8'));
  const numericSessionAt = turn => ({
    conceptStates: { ...(turn.state_after?.concept_states || {}) },
    litCount: turn.state_after?.lit_count,
    totalConcepts: turn.state_after?.total_concepts,
    history: [],
  });
  const wrongHeightAffirmationTurn = s4q17NumericLesson.turns[3];
  const blanketPraiseTurn = s4q17NumericLesson.turns[4];
  const exactWrongHeightAffirmation = evaluateTutorReply(wrongHeightAffirmationTurn.tutor_response, {
    cart: s4,
    activeStepId: wrongHeightAffirmationTurn.active_step_id,
    session: numericSessionAt(wrongHeightAffirmationTurn),
    studentMessage: wrongHeightAffirmationTurn.submitted_message,
    locale: 'en',
  });
  if (exactWrongHeightAffirmation.allow) { console.error('FAIL exact saved wrong-height affirmation should block'); fails++; }
  else console.log('OK blocks exact saved wrong-height affirmation outside the active step');

  const exactBlanketPraise = evaluateTutorReply(blanketPraiseTurn.tutor_response, {
    cart: s4,
    activeStepId: blanketPraiseTurn.active_step_id,
    session: numericSessionAt(blanketPraiseTurn),
    studentMessage: blanketPraiseTurn.submitted_message,
    locale: 'en',
  });
  if (exactBlanketPraise.allow) { console.error('FAIL exact saved blanket praise of wrong numeric work should block'); fails++; }
  else console.log('OK blocks exact saved blanket praise of wrong numeric work');

  const definiteWrongHeight = evaluateTutorReply('The trapezoid height is h \\approx 80.3 cm.', {
    cart: s4,
    activeStepId: 'sets_angle_d_sine_law',
    session: numericSessionAt(blanketPraiseTurn),
    locale: 'en',
  });
  if (definiteWrongHeight.allow) { console.error('FAIL a definite wrong declared height should block outside its active step'); fails++; }
  else console.log('OK blocks a definite wrong declared height outside its active step');

  const negatedWrongResult = evaluateTutorReply(
    'BD \\approx 113.55 cm is not correct; that cosine-law setup pairs the wrong sides.',
    {
      cart: s4,
      activeStepId: 'sets_angle_d_sine_law',
      session: numericSessionAt(blanketPraiseTurn),
      studentMessage: blanketPraiseTurn.submitted_message,
      locale: 'en',
    },
  );
  if (!negatedWrongResult.allow) { console.error('FAIL a correction must not adopt the wrong numeric result', negatedWrongResult.failures); fails++; }
  else console.log('OK allows a negated correction of the wrong declared result');

  const scopedBcAcknowledgement = evaluateTutorReply(
    'BC \\approx 70.45 cm is correct. The BD calculation still needs checking.',
    {
      cart: s4,
      activeStepId: 'sets_angle_d_sine_law',
      session: numericSessionAt(blanketPraiseTurn),
      studentMessage: blanketPraiseTurn.submitted_message,
      locale: 'en',
    },
  );
  if (!scopedBcAcknowledgement.allow) { console.error('FAIL a scoped acknowledgement of the verified BC result should pass', scopedBcAcknowledgement.failures); fails++; }
  else console.log('OK allows a scoped acknowledgement of the verified BC result');

  const blanketWithCorrectBc = evaluateTutorReply(
    'Your calculation is sound. BC \\approx 70.45 cm is correct.',
    {
      cart: s4,
      activeStepId: 'sets_angle_d_sine_law',
      session: numericSessionAt(blanketPraiseTurn),
      studentMessage: blanketPraiseTurn.submitted_message,
      locale: 'en',
    },
  );
  if (blanketWithCorrectBc.allow) { console.error('FAIL a correct BC claim must not launder blanket praise of wrong work'); fails++; }
  else console.log('OK a correct BC claim does not launder blanket praise of wrong work');

  const s4q11GuardCase = byId.s4q11;
  const mixedMethodQuestion = 'Angle BAC is at vertex A, so BC = 9 m is opposite. I have all three sides (7, 9, 15), so can I use the Law of Cosines directly? 81 = 49 + 225 - 2(7)(15)cos A. Is there something wrong with that?';
  const mixedMethodSession = {
    conceptStates: Object.fromEntries(s4q11GuardCase.concept_order.map(id => [id,
      ['understands_goal', 'writes_cosine_law', 'substitutes_values'].includes(id) ? 'LIT'
        : id === 'isolates_cos_a' ? 'BLOCKED' : 'UNLIT'])),
    history: [
      { role: 'assistant', content: 'Which side is opposite angle A?' },
      { role: 'user', content: mixedMethodQuestion },
    ],
  };
  const methodAcknowledgement = evaluateTutorReply(
    'You are correct that you can use the Law of Cosines directly when you know all three side lengths. The cosine law gives the requested angle; the perpendicular route is another way to explore the geometry.',
    { cart: s4q11GuardCase, activeStepId: 'isolates_cos_a', session: mixedMethodSession,
      studentMessage: mixedMethodQuestion, locale: 'en' },
  );
  if (!methodAcknowledgement.allow) { console.error('FAIL method validation must not be mistaken for blanket validation of all work', methodAcknowledgement.failures); fails++; }
  else console.log('OK permits source-safe method acknowledgement beside an open numeric step');

  const otherNamedHeight = evaluateTutorReply('In triangle ABC, its height is 49.33 cm.', {
    cart: s4,
    activeStepId: 'sets_angle_d_sine_law',
    session: numericSessionAt(blanketPraiseTurn),
    locale: 'en',
  });
  if (!otherNamedHeight.allow) { console.error('FAIL another named shape height must not become trapezoid-height contradiction', otherNamedHeight.failures); fails++; }
  else console.log('OK preserves another named shape height');
  // The saved guard preview is truncated after "BD makes an". Complete that
  // source-grounded sentence so this exercises the full reply contract.
  const s4q17CorrectionReconstruction = evaluateTutorReply(
    'You correctly calculated the side lengths of triangle ABC. However, the perpendicular height of the trapezoid is not AB. Instead, the height is the component of BD perpendicular to the bases BC and DE. To find the height, project BD onto the direction perpendicular to the line containing BC. Since \\angle ABC = 90^\\circ and \\angle ABD = 135^\\circ, BD makes an acute 45° angle with the bases. What component of BD gives the height?',
    {
      cart: s4,
      activeStepId: 'sets_angle_d_sine_law',
      session: s4q17CorrectionSession,
      studentMessage: 'The trapezoid height is AB = 49.33 cm, so its area is about 3957 cm².',
      locale: 'en',
    },
  );
  if (!s4q17CorrectionReconstruction.allow) { console.error('FAIL s4q17 source-grounded wrong-height correction should pass full guard', s4q17CorrectionReconstruction.failures); fails++; }
  else console.log('OK s4q17 allows source-grounded wrong-height correction');

  const s4q17BadRepair = evaluateTutorReply(
    'You correctly identified the height of the trapezoid as AB because angle ABC = 90°. What is the height?',
    { cart: s4, activeStepId: 'sets_angle_d_sine_law', session: s4q17CorrectionSession, locale: 'en' },
  );
  if (s4q17BadRepair.allow) { console.error('FAIL s4q17 source-declared trapezoid-height/AB identity should block'); fails++; }
  else console.log('OK s4q17 blocks source-declared trapezoid-height/AB identity');

  const s4q17HeightSession = {
    conceptStates: Object.fromEntries(s4.concept_order.map((id) => [id,
      s4.concept_order.indexOf(id) < s4.concept_order.indexOf('finds_height') ? 'LIT'
        : id === 'finds_height' ? 'BLOCKED' : 'UNLIT'])),
    history: [],
  };
  const s4q17SavedWrongReply = evaluateTutorReply(
    'The height of the trapezoid is the perpendicular distance between the parallel bases BC and DE. Since AB is perpendicular to BC, AB represents this height. The length of BD is needed to find the length of the slanted side AD.\n\nNow, use the relationship: h = BD sine(135°). What is the value of h?',
    { cart: s4, activeStepId: 'finds_height', session: s4q17HeightSession, locale: 'en' },
  );
  if (s4q17SavedWrongReply.allow || !s4q17SavedWrongReply.failures.some(item => item.code === 'source_quantity_identity_contradiction')) {
    console.error('FAIL s4q17 saved AB-as-height reply should block by declared quantity identity', s4q17SavedWrongReply.failures); fails++;
  } else console.log('OK s4q17 blocks saved AB-as-height reply');

  const s4q17HeightOperation = evaluateTutorReply(
    'The trapezoid height is the perpendicular component of BD, so h = BD (sin(45°)). What value do you get?',
    { cart: s4, activeStepId: 'finds_height', session: s4q17HeightSession, locale: 'en' },
  );
  if (!s4q17HeightOperation.allow) { console.error('FAIL s4q17 valid parenthesized height operation should pass', s4q17HeightOperation.failures); fails++; }
  else console.log('OK s4q17 allows parenthesized height operation');

  const s4q17OtherHeight = evaluateTutorReply(
    'In triangle ABC, AB is the height from A to BC. What gives the trapezoid height?',
    { cart: s4, activeStepId: 'finds_height', session: s4q17HeightSession, locale: 'en' },
  );
  if (!s4q17OtherHeight.allow) { console.error('FAIL s4q17 other named height should not become trapezoid-height identity', s4q17OtherHeight.failures); fails++; }
  else console.log('OK s4q17 preserves a different named height');

  const syntheticQuantities = {
    question_type: 'word_problem',
    concept_order: ['finds_width', 'finds_depth'],
    concepts: {
      finds_width: { numeric_validation: { expected: 12, tolerance: 0.1, required_keywords: { en: ['width'], fr: ['largeur'] } } },
      finds_depth: { numeric_validation: { expected: 7, tolerance: 0.1, required_keywords: { en: ['depth'], fr: ['profondeur'] } } },
    },
  };
  const syntheticWrongIdentity = evaluateTutorReply('The width equals the depth.', {
    cart: syntheticQuantities, activeStepId: 'finds_width', locale: 'en',
  });
  if (syntheticWrongIdentity.allow) { console.error('FAIL independent declared quantity identity should transfer'); fails++; }
  else console.log('OK declared quantity identity transfers independently');
  const syntheticCorrectedThenAdopted = evaluateTutorReply(
    'The note says "the width equals the depth", but that is false. In fact, the width equals the depth.',
    { cart: syntheticQuantities, activeStepId: 'finds_width', locale: 'en' },
  );
  if (syntheticCorrectedThenAdopted.allow) { console.error('FAIL later adopted identity must survive quoted/negated exclusion'); fails++; }
  else console.log('OK later adopted identity survives quoted/negated exclusion');
  const syntheticNonAdopted = evaluateTutorReply(
    'The width is not the depth. If the width were the depth, this would be a different problem. What is the width?',
    { cart: syntheticQuantities, activeStepId: 'finds_width', locale: 'en' },
  );
  if (!syntheticNonAdopted.allow) { console.error('FAIL negated/conditional quantity identities should pass', syntheticNonAdopted.failures); fails++; }
  else console.log('OK negated/conditional quantity identities stay non-adopted');

  const s4q17DownstreamBd = evaluateTutorReply(
    'Use the sine law now. Can you find the length of BD?',
    { cart: s4, activeStepId: 'finds_angle_d', session: s4q17AngleSession, locale: 'en' },
  );
  if (s4q17DownstreamBd.allow) { console.error('FAIL s4q17 angle-D step should block downstream BD prompt'); fails++; }
  else console.log('OK s4q17 angle-D step blocks downstream BD prompt');

  const s4q17WrongPairing = evaluateTutorReply(
    'In triangle ABD, sin(D) / BD = sin(135°) / AD. Can you use this to find BD?',
    { cart: s4, activeStepId: 'finds_angle_d', session: s4q17AngleSession, locale: 'en' },
  );
  if (s4q17WrongPairing.allow) { console.error('FAIL s4q17 angle-D step should block downstream wrong sine-law pairing'); fails++; }
  else console.log('OK s4q17 angle-D step blocks downstream wrong sine-law pairing');

  const s4q17InverseSine = evaluateTutorReply(
    'You have sin(D) ≈ 0.478. Which inverse-sine calculation gives angle D?',
    { cart: s4, activeStepId: 'finds_angle_d', session: s4q17AngleSession, locale: 'en' },
  );
  if (!s4q17InverseSine.allow) { console.error('FAIL s4q17 angle-D step should allow inverse-sine prompt', s4q17InverseSine.failures); fails++; }
  else console.log('OK s4q17 angle-D step allows inverse-sine prompt');

  const s4q17InverseSineFr = evaluateTutorReply(
    "Tu as sin(D) ≈ 0,478. Quel calcul de sinus inverse donne l'angle D?",
    { cart: s4, activeStepId: 'finds_angle_d', session: s4q17AngleSession, locale: 'fr' },
  );
  if (!s4q17InverseSineFr.allow) { console.error('FAIL s4q17 French angle-D step should allow inverse-sine prompt', s4q17InverseSineFr.failures); fails++; }
  else console.log('OK s4q17 French angle-D step allows inverse-sine prompt');

  const s4q17BdSession = {
    conceptStates: Object.fromEntries(s4.concept_order.map((id) => {
      if (id === 'finds_bd') return [id, 'BLOCKED'];
      return [id, s4.concept_order.indexOf(id) < s4.concept_order.indexOf('finds_bd') ? 'LIT' : 'UNLIT'];
    })),
  };
  const s4q17BdBacktrack = evaluateTutorReply(
    'We are finding angle D. Does this involve inverse sine?',
    { cart: s4, activeStepId: 'finds_bd', session: s4q17BdSession, locale: 'en' },
  );
  if (s4q17BdBacktrack.allow) { console.error('FAIL s4q17 BD step should block angle-D backtrack'); fails++; }
  else console.log('OK s4q17 BD step blocks angle-D backtrack');
  const s4q17BdFocused = evaluateTutorReply(
    'Using angle A and the sine law, what expression gives BD?',
    { cart: s4, activeStepId: 'finds_bd', session: s4q17BdSession, locale: 'en' },
  );
  if (!s4q17BdFocused.allow) { console.error('FAIL s4q17 focused BD prompt should allow', s4q17BdFocused.failures); fails++; }
  else console.log('OK s4q17 BD step allows focused prompt');
  const s4q17BdRevealAfterAngle = evaluateTutorReply(
    'Angle A = 16.5°. Therefore BD ≈ 29.25 cm. What complete result do you get?',
    {
      cart: s4,
      activeStepId: 'finds_bd',
      session: s4q17BdSession,
      studentMessage: 'A ≈ 16.5°',
      locale: 'en',
    },
  );
  if (s4q17BdRevealAfterAngle.allow) { console.error('FAIL s4q17 angle A must not authorize revealing BD'); fails++; }
  else console.log('OK s4q17 angle A does not authorize revealing BD');

  const gFactorFallback = evaluateTutorReply(
    'Stay on the factors first denominator step. Can you completely factor the current expression?',
    { cart: byId.s4q13, activeStepId: 'factors_first_denominator', locale: 'en' },
  );
  if (!gFactorFallback.allow) { console.error('FAIL factor-step contract fallback should allow complete factorization prompt'); fails++; }
  else console.log('OK allows factor-step contract fallback');

  const g2a4 = evaluateTutorReply(
    'BC = 120 is opposite ∠BCA.',
    { cart: s4q06, activeStepId: 'recalls_sine_law', locale: 'en' },
  );
  if (g2a4.allow) { console.error('FAIL s4q06 wrong BCA opposite-side claim should block'); fails++; }
  else console.log('OK s4q06 blocks wrong BCA opposite-side claim');

  const s4q07 = byId.s4q07;
  const g2a5 = evaluateTutorReply(
    buildCartridgeTemplateReply(s4q07, 'solves_quadratic_equation', 'en'),
    { cart: s4q07, activeStepId: 'solves_quadratic_equation', locale: 'en' },
  );
  if (!g2a5.allow) { console.error(`FAIL s4q07 solve scaffold should not trigger ${g2a5.reason?.code || 'guard block'}`); fails++; }
  else console.log('OK s4q07 allows solve-for-x scaffold');

  const g2a6 = evaluateTutorReply(
    buildCartridgeTemplateReply(s4q07, 'simplifies_inequality', 'en'),
    { cart: s4q07, activeStepId: 'simplifies_inequality', locale: 'en' },
  );
  if (!g2a6.allow) { console.error(`FAIL s4q07 simplification scaffold should not trigger ${g2a6.reason?.code || 'guard block'}`); fails++; }
  else console.log('OK s4q07 allows zero-form simplification scaffold');

  const g2a6b = evaluateTutorReply(
    buildCartridgeTemplateReply(s4q07, 'tests_intervals', 'en'),
    { cart: s4q07, activeStepId: 'tests_intervals', locale: 'en' },
  );
  if (!g2a6b.allow) { console.error(`FAIL s4q07 interval scaffold should not trigger ${g2a6b.reason?.code || 'guard block'}`); fails++; }
  else console.log('OK s4q07 allows x=0 interval scaffold');

  const g2a7 = evaluateTutorReply(
    'The answer is A.',
    { cart: s4q07, activeStepId: 'identifies_answer', locale: 'en' },
  );
  if (g2a7.allow) { console.error('FAIL s4q07 wrong answer A claim should block'); fails++; }
  else console.log('OK s4q07 blocks wrong answer A claim');

  const g2a8 = evaluateTutorReply(
    'A is the interval BETWEEN the roots. Testing x = 0 gives −2, which is not ≥ 0, so the solution is outside the roots.',
    { cart: s4q07, activeStepId: 'identifies_answer', locale: 'en' },
  );
  if (!g2a8.allow) { console.error(`FAIL s4q07 correction for option A should allow, got ${g2a8.reason?.code || 'guard block'}`); fails++; }
  else console.log('OK s4q07 allows option A correction');

  const s4q08 = byId.s4q08;
  const g2a9 = evaluateTutorReply(
    'The points appear to be trending downward as x increases, so the correlation is negative.',
    { cart: s4q08, activeStepId: 'understands_goal', locale: 'en' },
  );
  if (g2a9.allow) { console.error('FAIL s4q08 downward/negative tutor claim should block'); fails++; }
  else console.log('OK s4q08 blocks downward/negative tutor claim');

  const g2a10 = evaluateTutorReply(
    'The source pattern trends upward overall, not downward. Direction first: positive.',
    { cart: s4q08, activeStepId: 'understands_goal', locale: 'en' },
  );
  if (!g2a10.allow) { console.error(`FAIL s4q08 upward correction should allow, got ${g2a10.reason?.code || 'guard block'}`); fails++; }
  else console.log('OK s4q08 allows upward direction correction');

  const g2a11 = evaluateTutorReply(
    buildCartridgeTemplateReply(s4q08, 'identifies_answer', 'en'),
    { cart: s4q08, activeStepId: 'identifies_answer', locale: 'en' },
  );
  if (!g2a11.allow) { console.error(`FAIL s4q08 final scaffold should not trigger ${g2a11.reason?.code || 'guard block'}`); fails++; }
  else console.log('OK s4q08 allows final choice scaffold');

  const s4q09 = byId.s4q09;
  const g2a12 = evaluateTutorReply(
    'We have the hypotenuse (AB = 5 cm) and need to find the opposite side (BD). Which trigonometric ratio involves the opposite side?',
    { cart: s4q09, activeStepId: 'identifies_sides', locale: 'en' },
  );
  if (g2a12.allow) { console.error('FAIL s4q09 AB-as-hypotenuse tutor claim should block'); fails++; }
  else console.log('OK s4q09 blocks AB-as-hypotenuse tutor claim');

  const g2a13 = evaluateTutorReply(
    'Good thinking. Since sine is opposite over hypotenuse, use sin(31°) = BD / 5.',
    { cart: s4q09, activeStepId: 'selects_tangent_ratio', locale: 'en' },
  );
  if (g2a13.allow) { console.error('FAIL s4q09 sine tutor claim should block on tangent step'); fails++; }
  else console.log('OK s4q09 blocks sine tutor claim on tangent step');

  const g2a14 = evaluateTutorReply(
    buildCartridgeTemplateReply(s4q09, 'selects_tangent_ratio', 'en'),
    { cart: s4q09, activeStepId: 'selects_tangent_ratio', locale: 'en' },
  );
  if (!g2a14.allow) { console.error(`FAIL s4q09 tangent scaffold should allow, got ${g2a14.reason?.code || 'guard block'}`); fails++; }
  else console.log('OK s4q09 allows tangent scaffold');

  const g2a15 = evaluateTutorReply(
    buildCartridgeTemplateReply(s4q09, 'identifies_answer', 'en'),
    { cart: s4q09, activeStepId: 'identifies_answer', locale: 'en' },
  );
  if (!g2a15.allow) { console.error(`FAIL s4q09 final choice scaffold should allow, got ${g2a15.reason?.code || 'guard block'}`); fails++; }
  else console.log('OK s4q09 allows final choice scaffold');

  const s4q18 = byId.s4q18;
  const g2aNumericLoop = evaluateTutorReply(
    'Exactly. Without solving it, what does that equation tell you about which side is the hypotenuse?',
    {
      cart: s4q18,
      activeStepId: 'sets_up_jnp_sine_ratio',
      studentMessage: 'sin(70°) = 64 / JP, so JP = 64 / sin(70°).',
      locale: 'en',
    },
  );
  if (g2aNumericLoop.allow) { console.error('FAIL valid setup must route to the missing numeric value'); fails++; }
  else console.log('OK valid setup rejects a repeated non-numeric checkpoint');
  for (const reply of [
    'What value do you need to solve for JP?',
    'Now that you have JP, what do you need to do to calculate the area of triangle JNP?',
  ]) {
    const guard = evaluateTutorReply(reply, {
      cart: s4q18,
      activeStepId: 'sets_up_jnp_sine_ratio',
      studentMessage: 'sin(70°) = NP / JP, so JP = NP / sin(70°).',
      locale: 'en',
    });
    if (guard.allow) { console.error('FAIL numeric completion must reject meta or downstream calculation prompts'); fails++; }
  }
  const g2aNumericNudge = evaluateTutorReply(
    'Your setup is correct. What numerical value do you get when you calculate it?',
    {
      cart: s4q18,
      activeStepId: 'sets_up_jnp_sine_ratio',
      studentMessage: 'sin(70°) = 64 / JP, so JP = 64 / sin(70°).',
      locale: 'en',
    },
  );
  if (!g2aNumericNudge.allow) { console.error('FAIL numeric completion prompt should pass', g2aNumericNudge.failures); fails++; }
  else console.log('OK valid setup routes to numeric completion');
  const wrongActiveAreaSetup = 'Area(JNP) = (1/2) * NP * JP = 2048 / sin(70°).';
  if (shouldPreferComputeNudge(s4q18.concepts.area_JNP, wrongActiveAreaSetup, s4q18, 'area_JNP')) {
    console.error('FAIL upstream proportion must not validate an incorrect active product formula'); fails++;
  }
  const validActiveAreaSetup = 'Area(JNP) = (1/2) * JP * NP * sin(20°).';
  if (!shouldPreferComputeNudge(s4q18.concepts.area_JNP, validActiveAreaSetup, s4q18, 'area_JNP')) {
    console.error('FAIL valid active product formula must route to numeric completion'); fails++;
  }
  for (const reply of [
    'What is the numerical value of the area of triangle JPV?',
    'What is the angle opposite JV in triangle JPV, and what is the length of its opposite side?',
  ]) {
    const guard = evaluateTutorReply(reply, { cart: s4q18, activeStepId: 'area_JNP', locale: 'en' });
    if (guard.allow) { console.error('FAIL active step must reject future graph entity prompts'); fails++; }
  }
  const g2b = evaluateTutorReply(
    'We have PV ≈ 48.11 cm, JP ≈ 68.11 cm, and the included angle is VJP ≈ 44.63°.',
    { cart: s4q18, activeStepId: 'sets_up_jpv_path', locale: 'en' },
  );
  if (g2b.allow) { console.error('FAIL s4q18 VJP included-angle claim should block'); fails++; }
  else console.log('OK s4q18 blocks VJP as included angle');

  const g2c = evaluateTutorReply(
    'Use VP² = VS² + SP², so VP = sqrt(13000) ≈ 114 cm.',
    { cart: s4q18, activeStepId: 'sets_up_jpv_path', locale: 'en' },
  );
  if (g2c.allow) { console.error('FAIL s4q18 PV Pythagorean shortcut should block'); fails++; }
  else console.log('OK s4q18 blocks PV Pythagorean shortcut');

  const g2c0a = evaluateTutorReply(
    'Since you are working with triangle JPV, recall that segment PV = 90 cm, which is one of the legs.',
    { cart: s4q18, activeStepId: 'sum_group_1', locale: 'en' },
  );
  if (g2c0a.allow) { console.error('FAIL s4q18 premature PV=90 side-transfer claim should block'); fails++; }
  else console.log('OK s4q18 blocks premature PV=90 side-transfer claim');

  const g2c0b = evaluateTutorReply(
    'You have correctly identified that PV = VS = 90 cm.',
    { cart: s4q18, activeStepId: 'sum_group_1', locale: 'en' },
  );
  if (g2c0b.allow) { console.error('FAIL s4q18 chained PV=VS=90 side-transfer claim should block'); fails++; }
  else console.log('OK s4q18 blocks chained PV=VS=90 side-transfer claim');

  const g2c0c = evaluateTutorReply(
    'PV is not the 90 cm side; VS is 90 cm. Find PV with the cosine law first: PV ≈ 48.11 cm.',
    { cart: s4q18, activeStepId: 'sum_group_1', locale: 'en' },
  );
  if (!g2c0c.allow) { console.error('FAIL s4q18 PV=90 correction should pass', g2c0c.failures); fails++; }
  else console.log('OK s4q18 allows PV=90 correction');

  const g2c0d = evaluateTutorReply(
    'In triangle JPV, the 96° angle at vertex V is opposite to side JV.',
    { cart: s4q18, activeStepId: 'sum_group_1', locale: 'en' },
  );
  if (g2c0d.allow) { console.error('FAIL s4q18 wrong JPV opposite-side claim should block'); fails++; }
  else console.log('OK s4q18 blocks wrong JPV opposite-side claim');

  const g2c0e = evaluateTutorReply(
    'In triangle JPV, the 96° angle at vertex V is opposite to side JP.',
    { cart: s4q18, activeStepId: 'sum_group_1', locale: 'en' },
  );
  if (!g2c0e.allow) { console.error('FAIL s4q18 correct JPV opposite-side claim should pass', g2c0e.failures); fails++; }
  else console.log('OK s4q18 allows correct JPV opposite-side claim');

  const g2c0f = evaluateTutorReply(
    'You have correctly identified JP as the base and NP as the height, since there is a right angle at N.',
    { cart: s4q18, activeStepId: 'area_JNP', locale: 'en' },
  );
  if (g2c0f.allow) { console.error('FAIL s4q18 JP hypotenuse-as-base claim should block'); fails++; }
  else console.log('OK s4q18 blocks JP hypotenuse-as-base claim');

  const g2c0g = evaluateTutorReply(
    'JP is the hypotenuse, so do not use JP and NP as perpendicular base and height.',
    { cart: s4q18, activeStepId: 'area_JNP', locale: 'en' },
  );
  if (!g2c0g.allow) { console.error('FAIL s4q18 hypotenuse/base-height correction should pass', g2c0g.failures); fails++; }
  else console.log('OK s4q18 allows hypotenuse/base-height correction');

  const g2c0g2 = evaluateTutorReply(
    "Since you have a right angle at T, one of the legs is VT = 45 cm. To find the other leg (VS), use the 30° angle at S.",
    { cart: s4q18, activeStepId: 'area_VTS', locale: 'en' },
  );
  if (g2c0g2.allow) { console.error('FAIL s4q18 VS hypotenuse-as-leg claim should block'); fails++; }
  else console.log('OK s4q18 blocks VS hypotenuse-as-leg claim');

  const g2c0g3 = evaluateTutorReply(
    'VS is the hypotenuse, not the other leg. Since VT = 45 is opposite 30°, VS = 90.',
    { cart: s4q18, activeStepId: 'area_VTS', locale: 'en' },
  );
  if (!g2c0g3.allow) { console.error('FAIL s4q18 VS hypotenuse correction should pass', g2c0g3.failures); fails++; }
  else console.log('OK s4q18 allows VS hypotenuse correction');

  const s4q18BadVtsStudent = 'So sin(60°) = VT/VS. So VS = 45 / sin(60°). Sin(60°) is about 0.8660, so VS ≈ 51.96 cm.';
  const g2c0g3b = evaluateTutorReply(
    "You've correctly set up the sine ratio to find VS. Now, what's the next step in calculating the area of triangle VTS?",
    { cart: s4q18, activeStepId: 'area_VTS', studentMessage: s4q18BadVtsStudent, locale: 'en' },
  );
  if (g2c0g3b.allow) { console.error('FAIL s4q18 affirmed student VTS misconception should block'); fails++; }
  else console.log('OK s4q18 blocks affirmed student VTS misconception');

  const g2c0g3c = evaluateTutorReply(
    'Careful: the 60° angle is at V, so VT is not opposite 60°. Use the 30° angle at S: sin(30°) = VT/VS.',
    { cart: s4q18, activeStepId: 'area_VTS', studentMessage: s4q18BadVtsStudent, locale: 'en' },
  );
  if (!g2c0g3c.allow) { console.error('FAIL s4q18 corrected student VTS misconception should pass', g2c0g3c.failures); fails++; }
  else console.log('OK s4q18 allows corrected student VTS misconception');

  const g2c0g4 = evaluateTutorReply(
    "You've correctly identified the included angle between NP and JP as 90°, which means sin(90°) is indeed 1.",
    { cart: s4q18, activeStepId: 'area_JNP', locale: 'en' },
  );
  if (g2c0g4.allow) { console.error('FAIL s4q18 wrong JNP product-formula angle should block'); fails++; }
  else console.log('OK s4q18 blocks wrong JNP product-formula angle');

  const g2c0g5 = evaluateTutorReply(
    'The included angle between JP and NP is 20°, not 90°, so use (64)(68.11)sin(20°)/2.',
    { cart: s4q18, activeStepId: 'area_JNP', locale: 'en' },
  );
  if (!g2c0g5.allow) { console.error('FAIL s4q18 JNP product-angle correction should pass', g2c0g5.failures); fails++; }
  else console.log('OK s4q18 allows JNP product-angle correction');

  const sessionS4q18AreaJnp = {
    conceptStates: Object.fromEntries(s4q18.concept_order.map((id) => {
      if (id === 'sets_up_jnp_sine_ratio') return [id, 'LIT'];
      if (id === 'area_JNP') return [id, 'BLOCKED'];
      return [id, 'UNLIT'];
    })),
  };
  const g2c0h = evaluateTutorReply(
    'Area(JNP) is approximately 2048 cm².',
    { cart: s4q18, activeStepId: 'area_JNP', session: sessionS4q18AreaJnp, locale: 'en' },
  );
  if (g2c0h.allow) { console.error('FAIL s4q18 wrong Area(JNP) numeric affirmation should block'); fails++; }
  else console.log('OK s4q18 blocks wrong Area(JNP) numeric affirmation');

  const g2c0i = evaluateTutorReply(
    '2048 is too large for Area(JNP); use the included 20° angle to get about 745.44.',
    { cart: s4q18, activeStepId: 'area_JNP', session: sessionS4q18AreaJnp, locale: 'en' },
  );
  if (!g2c0i.allow) { console.error('FAIL s4q18 wrong-number correction should pass', g2c0i.failures); fails++; }
  else console.log('OK s4q18 allows wrong-number correction');

  const sessionS4q18AfterAreaJnp = {
    conceptStates: Object.fromEntries(s4q18.concept_order.map((id) => {
      if (['sets_up_jnp_sine_ratio', 'area_JNP'].includes(id)) return [id, 'LIT'];
      if (id === 'area_VTS') return [id, 'BLOCKED'];
      return [id, 'UNLIT'];
    })),
  };
  const g2c0j = evaluateTutorReply(
    'You got the area of triangle JNP as about 745.44 cm².',
    { cart: s4q18, activeStepId: 'area_VTS', session: sessionS4q18AfterAreaJnp, locale: 'en' },
  );
  if (!g2c0j.allow) { console.error('FAIL s4q18 correct Area(JNP) numeric affirmation should pass', g2c0j.failures); fails++; }
  else console.log('OK s4q18 allows correct Area(JNP) numeric affirmation');

  const sessionS4q18Group1 = {
    conceptStates: Object.fromEntries(s4q18.concept_order.map((id) => {
      if (['sets_up_jnp_sine_ratio', 'area_JNP', 'area_VTS'].includes(id)) return [id, 'LIT'];
      if (id === 'sum_group_1') return [id, 'BLOCKED'];
      return [id, 'UNLIT'];
    })),
  };
  const g2c0k = evaluateTutorReply(
    "You're thinking about finding the area of triangle VPS next. Since you have PS = 70 cm and angle V is 96°, what's the relationship between this angle and another side VS?",
    { cart: s4q18, activeStepId: 'sum_group_1', session: sessionS4q18Group1, locale: 'en' },
  );
  if (g2c0k.allow) { console.error('FAIL s4q18 downstream VPS prompt should block while sum_group_1 active'); fails++; }
  else console.log('OK s4q18 blocks downstream VPS prompt while sum_group_1 active');

  const g2c0l = evaluateTutorReply(
    "Don't start triangle VPS yet. First, what is Area(JNP) + Area(VTS) for group 1?",
    { cart: s4q18, activeStepId: 'sum_group_1', session: sessionS4q18Group1, locale: 'en' },
  );
  if (!g2c0l.allow) { console.error('FAIL s4q18 group-1 redirect should pass', g2c0l.failures); fails++; }
  else console.log('OK s4q18 allows group-1 redirect before VPS');

  const genericPromptBoundaryCart = {
    ...s4q18,
    question_id: 'fixture_prompt_boundary',
    concepts: {
      ...s4q18.concepts,
      sum_group_1: {
        ...s4q18.concepts.sum_group_1,
        prompt_boundary: {
          blocked_terms: {
            en: ['future region'],
            fr: ['étape différée'],
          },
        },
      },
    },
  };
  const g2c0m = evaluateTutorReply(
    'What is the area of the future region?',
    { cart: genericPromptBoundaryCart, activeStepId: 'sum_group_1', session: sessionS4q18Group1, locale: 'en' },
  );
  if (g2c0m.allow) { console.error('FAIL declarative prompt boundary should block for any cartridge ID'); fails++; }
  else console.log('OK declarative prompt boundary is cartridge-ID agnostic');

  const g2c0n = evaluateTutorReply(
    "Peux-tu commencer l'étape différée?",
    { cart: genericPromptBoundaryCart, activeStepId: 'sum_group_1', session: sessionS4q18Group1, locale: 'fr' },
  );
  if (g2c0n.allow) { console.error('FAIL French prompt boundary should match accented terms'); fails++; }
  else console.log('OK declarative prompt boundary matches French accented terms');

  const s4q11 = byId.s4q11;
  const g2c1 = evaluateTutorReply(
    'AC (length 15) is opposite to angle A, so it is actually a.',
    { cart: s4q11, activeStepId: 'writes_cosine_law', locale: 'en' },
  );
  if (g2c1.allow) { console.error('FAIL s4q11 AC-opposite-angle-A claim should block'); fails++; }
  else console.log('OK s4q11 blocks wrong AC opposite-angle-A claim');

  const g2c2 = evaluateTutorReply(
    "You correctly identified BC as opposite to ∠BAC, but it's actually AC.",
    { cart: s4q11, activeStepId: 'writes_cosine_law', locale: 'en' },
  );
  if (g2c2.allow) { console.error('FAIL s4q11 actually-AC opposite claim should block'); fails++; }
  else console.log('OK s4q11 blocks actually-AC opposite claim');

  const g2c3 = evaluateTutorReply(
    'BC (9 m) is opposite ∠BAC; AB = 7 and AC = 15 are the other two sides.',
    { cart: s4q11, activeStepId: 'writes_cosine_law', locale: 'en' },
  );
  if (!g2c3.allow) { console.error('FAIL s4q11 correct BC-opposite claim should allow'); fails++; }
  else console.log('OK s4q11 allows correct BC opposite-angle claim');

  const g2c4 = evaluateTutorReply(
    'What are the values for sides b (7 m) and c (15 m)?',
    { cart: s4q11, activeStepId: 'writes_cosine_law', locale: 'en' },
  );
  if (!g2c4.allow) { console.error('FAIL s4q11 authored b/c setup question should allow'); fails++; }
  else console.log('OK s4q11 allows authored b/c setup question');

  const g2c4b = evaluateTutorReply(
    'What are the values of b and c in the Cosine Law formula?',
    { cart: s4q11, activeStepId: 'writes_cosine_law', locale: 'en' },
  );
  if (!g2c4b.allow) { console.error('FAIL s4q11 b/c values question should allow before substitution'); fails++; }
  else console.log('OK s4q11 allows b/c values before substitution');

  const g2c4c = evaluateTutorReply(
    'If BC = 9 m is a, then which of the remaining sides should be b?',
    { cart: s4q11, activeStepId: 'writes_cosine_law', locale: 'en' },
  );
  if (!g2c4c.allow) { console.error('FAIL s4q11 one side assignment should allow before substitution'); fails++; }
  else console.log('OK s4q11 allows one side assignment before substitution');

  const g2c5 = evaluateTutorReply(
    'What full equation do you get when you substitute a = 9, b = 7, and c = 15 into the cosine law?',
    { cart: s4q11, activeStepId: 'writes_cosine_law', locale: 'en' },
  );
  if (!g2c5.allow) { console.error('FAIL s4q11 full-equation cosine-law prompt should allow'); fails++; }
  else console.log('OK s4q11 allows full-equation cosine-law prompt');

  const g2c6 = evaluateTutorReply(
    'Which one of the remaining sides should be assigned to b and which one to c?',
    { cart: s4q11, activeStepId: 'substitutes_values', locale: 'en' },
  );
  if (!g2c6.allow) { console.error('FAIL s4q11 b/c substitution subtask should allow'); fails++; }
  else console.log('OK s4q11 allows b/c substitution subtask');

  const g2c6b = evaluateTutorReply(
    'Which two sides will you use in the cosine law equation as b and c, and what are their lengths?',
    { cart: s4q11, activeStepId: 'writes_cosine_law', locale: 'en' },
  );
  if (!g2c6b.allow) { console.error('FAIL s4q11 source side-pair question should allow'); fails++; }
  else console.log('OK s4q11 allows source side-pair question');

  const g2c6c = evaluateTutorReply(
    'Which two sides are being used for **b** and **c** in this specific equation?',
    { cart: s4q11, activeStepId: 'substitutes_values', locale: 'en' },
  );
  if (!g2c6c.allow) { console.error('FAIL s4q11 markdown side-assignment question should allow'); fails++; }
  else console.log('OK s4q11 allows markdown side-assignment question');

  const g2c7 = evaluateTutorReply(
    'What form will we use for the cosine law: a² = b² + c² − 2bc·cos(A) or a² = b² + c² + 2bc·cos(A)?',
    { cart: s4q11, activeStepId: 'writes_cosine_law', locale: 'en' },
  );
  if (g2c7.allow) { console.error('FAIL s4q11 plus/minus formula-choice prompt should block'); fails++; }
  else console.log('OK s4q11 blocks plus/minus formula-choice prompt');

  const g2c8 = evaluateTutorReply(
    'Now consider the sides adjacent and hypotenuse of this angle.',
    { cart: s4q11, activeStepId: 'understands_goal', locale: 'en' },
  );
  if (g2c8.allow) { console.error('FAIL s4q11 unsupported hypotenuse claim should block'); fails++; }
  else console.log('OK s4q11 blocks unsupported hypotenuse claim');

  const g2c8b = evaluateTutorReply(
    'In triangle JNP, N is a right angle, so JP is the hypotenuse and sin(70°) = 64/JP.',
    { cart: s4q18, activeStepId: 'sets_up_jnp_sine_ratio', locale: 'en' },
  );
  if (!g2c8b.allow) { console.error('FAIL s4q18 source-valid hypotenuse claim should pass', g2c8b.failures); fails++; }
  else console.log('OK s4q18 allows source-valid JP hypotenuse claim');

  const g2c9 = evaluateTutorReply(
    'In the cosine law equation a² = b² + c² − 2bc·cos(A), which side length should be squared and used as a²?',
    { cart: s4q11, activeStepId: 'isolates_cos_a', locale: 'en' },
  );
  if (g2c9.allow) { console.error('FAIL s4q11 stale setup prompt during isolation should block'); fails++; }
  else console.log('OK s4q11 blocks stale setup prompt during isolation');

  const g2c10 = evaluateTutorReply(
    'In the already-substituted cosine law, what are the values of a², b² and c²?',
    { cart: s4q11, activeStepId: 'isolates_cos_a', locale: 'en' },
  );
  if (g2c10.allow) { console.error('FAIL s4q11 completed squared-side setup should not be requested again'); fails++; }
  else console.log('OK s4q11 blocks repeating completed squared-side setup');

  const g2c10b = evaluateTutorReply(
    'Now isolate cos(A) by moving the constant term: what is 274 - 81?',
    { cart: s4q11, activeStepId: 'isolates_cos_a', locale: 'en' },
  );
  if (!g2c10b.allow) { console.error('FAIL s4q11 source-supported isolation subtraction should allow'); fails++; }
  else console.log('OK s4q11 allows source-supported isolation subtraction');

  const g2c11 = evaluateTutorReply(
    'From 81 = 274 - 210cos(A), isolate cos(A) and give its value.',
    { cart: s4q11, activeStepId: 'isolates_cos_a', locale: 'en' },
  );
  if (!g2c11.allow) { console.error('FAIL s4q11 direct isolation prompt should allow'); fails++; }
  else console.log('OK s4q11 allows direct isolation prompt');

  const g2c12 = evaluateTutorReply(
    'Now simplify the fraction: what is 193 divided by 210?',
    { cart: s4q11, activeStepId: 'applies_inverse_cosine', locale: 'en' },
  );
  if (g2c12.allow) { console.error('FAIL s4q11 inverse-cosine fraction microstep should block'); fails++; }
  else console.log('OK s4q11 blocks inverse-cosine fraction microstep');

  const g2c13 = evaluateTutorReply(
    'Apply inverse cosine to 0.919 to find angle A.',
    { cart: s4q11, activeStepId: 'applies_inverse_cosine', locale: 'en' },
  );
  if (!g2c13.allow) { console.error('FAIL s4q11 direct inverse-cosine prompt should allow'); fails++; }
  else console.log('OK s4q11 allows direct inverse-cosine prompt');

  const sessionS4q18AfterVps = {
    conceptStates: Object.fromEntries(s4q18.concept_order.map((id) => {
      if (id === 'sets_up_jpv_path') return [id, 'BLOCKED'];
      if (['identifies_jpv_included_angle', 'area_JPV', 'compares_totals'].includes(id)) return [id, 'UNLIT'];
      return [id, 'LIT'];
    })),
  };
  const g2d = evaluateTutorReply(
    "We've compared the two sums. Well done! You've completed the comparison. Would you like to move on to another one?",
    { cart: s4q18, activeStepId: 'sets_up_jpv_path', session: sessionS4q18AfterVps, locale: 'en' },
  );
  if (g2d.allow) { console.error('FAIL s4q18 premature move-on should block before all concepts are lit'); fails++; }
  else console.log('OK blocks premature move-on before mastery');

  const g2e = evaluateTutorReply(
    "We are not done yet. Let's finish the current step. What can you write next?",
    { cart: s4q18, activeStepId: 'sets_up_jpv_path', session: sessionS4q18AfterVps, locale: 'en' },
  );
  if (!g2e.allow) { console.error('FAIL corrective pre-mastery redirect should allow'); fails++; }
  else console.log('OK allows corrective pre-mastery redirect');

  const g2f = evaluateTutorReply(
    'What is the measure of angle VSJ in triangle VPS?',
    { cart: s4q18, activeStepId: 'area_VPS', locale: 'en' },
  );
  if (g2f.allow) { console.error('FAIL s4q18 angle VSJ in VPS should block'); fails++; }
  else console.log('OK s4q18 blocks angle VSJ in VPS');

  const g2g = evaluateTutorReply(
    'Now find angle JPV with 180 - (90 + 44.63).',
    { cart: s4q18, activeStepId: 'identifies_jpv_included_angle', locale: 'en' },
  );
  if (g2g.allow) { console.error('FAIL s4q18 90-degree JPV angle sum should block'); fails++; }
  else console.log('OK s4q18 blocks 90-degree JPV angle sum');

  const g2h = evaluateTutorReply(
    'The included angle between sides JP and PV is VJP.',
    { cart: s4q18, activeStepId: 'sets_up_jpv_path', locale: 'en' },
  );
  if (g2h.allow) { console.error('FAIL s4q18 VJP-as-included-angle wording should block'); fails++; }
  else console.log('OK s4q18 blocks VJP-as-included-angle wording');

  const g2i = evaluateTutorReply(
    'Use A = JP × PV × sin(44.63°) / 2 for Area JPV.',
    { cart: s4q18, activeStepId: 'identifies_jpv_included_angle', locale: 'en' },
  );
  if (g2i.allow) { console.error('FAIL s4q18 sin44.63 area-angle prompt should block'); fails++; }
  else console.log('OK s4q18 blocks sin44.63 as area angle');

  const g2j = evaluateTutorReply(
    'You correctly found Area JPV is about 1150 cm².',
    { cart: s4q18, activeStepId: 'area_JPV', locale: 'en' },
  );
  if (g2j.allow) { console.error('FAIL s4q18 Area JPV 1150 affirmation should block'); fails++; }
  else console.log('OK s4q18 blocks Area JPV 1150 affirmation');

  const g2j2 = evaluateTutorReply(
    'The area of triangle JPV is indeed ≈ 1151 cm². Now, can you add it to Area(VPS)?',
    { cart: s4q18, activeStepId: 'area_JPV', locale: 'en' },
  );
  if (g2j2.allow) { console.error('FAIL s4q18 explicit wrong Area JPV claim should block without praise keyword'); fails++; }
  else console.log('OK s4q18 blocks explicit wrong Area JPV claim without praise keyword');

  const g2j3 = evaluateTutorReply(
    'The area of triangle JPV is not 1151 cm². Recheck the included angle at P; what angle should you use?',
    { cart: s4q18, activeStepId: 'area_JPV', locale: 'en' },
  );
  if (!g2j3.allow) { console.error('FAIL s4q18 wrong-area correction should pass', g2j3.failures); fails++; }
  else console.log('OK s4q18 allows explicit wrong-area correction');

  const g2k = evaluateTutorReply(
    'There is another angle given for triangle JPV: 60° at V.',
    { cart: s4q18, activeStepId: 'sum_group_1', locale: 'en' },
  );
  if (g2k.allow) { console.error('FAIL s4q18 60-at-V-in-JPV claim should block'); fails++; }
  else console.log('OK s4q18 blocks 60-at-V-in-JPV claim');

  const g2l = evaluateTutorReply(
    'Now that we have the areas of triangles VPS and JPV, calculate Group 2.',
    { cart: s4q18, activeStepId: 'identifies_jpv_included_angle', locale: 'en' },
  );
  if (g2l.allow) { console.error('FAIL s4q18 premature Area JPV availability should block'); fails++; }
  else console.log('OK s4q18 blocks premature Area JPV availability');

  const g2m = evaluateTutorReply(
    'TS ≈ 25.57, so Area VTS ≈ 0.5 × 45 × 25.57 = 575.3.',
    { cart: s4q18, activeStepId: 'area_VTS', locale: 'en' },
  );
  if (g2m.allow) { console.error('FAIL s4q18 wrong VTS tangent area should block'); fails++; }
  else console.log('OK s4q18 blocks wrong VTS tangent area');

  const g3 = evaluateTutorReply('Use \\[ a^2 - b^2 \\]', { cart: s4, activeStepId: 'understands_goal', locale: 'en' });
  if (g3.allow) { console.error('FAIL latex should block'); fails++; }
  else console.log('OK latex blocked');

  const sessionSinDUnlit = {
    conceptStates: Object.fromEntries(
      s4.concept_order.map((id) => [id, id === 'computes_sin_d' ? 'BLOCKED' : 'LIT']),
    ),
  };
  sessionSinDUnlit.conceptStates.sets_angle_d_sine_law = 'LIT';
  sessionSinDUnlit.conceptStates.computes_sin_d = 'BLOCKED';

  const g4 = evaluateTutorReply(
    'Great work — you found sin(D) ≈ 0.478 exactly.',
    { cart: s4, activeStepId: 'computes_sin_d', session: sessionSinDUnlit, locale: 'en' },
  );
  if (g4.allow) { console.error('FAIL premature sin(D) affirmation should block'); fails++; }
  else console.log('OK blocks premature sin(D) affirmation when computes_sin_d unlit');

  const g5 = evaluateTutorReply(
    '119.867 is very close to sin^-1(0.478).',
    { cart: s4, activeStepId: 'finds_angle_d', locale: 'en' },
  );
  if (g5.allow) { console.error('FAIL inverse-sine reciprocal confusion should block'); fails++; }
  else console.log('OK blocks inverse-sine reciprocal confusion (119.867)');

  const g6 = evaluateTutorReply(
    'Angle D = 151.5° is correct for this triangle.',
    { cart: s4, activeStepId: 'finds_angle_d', locale: 'en' },
  );
  if (g6.allow) { console.error('FAIL second obtuse angle should block'); fails++; }
  else console.log('OK blocks obtuse D when diagram already has 135°');

  const g7 = evaluateTutorReply(
    'Next, compute sin(D) ≈ 0.478 from your proportion.',
    { cart: s4, activeStepId: 'computes_sin_d', session: sessionSinDUnlit, locale: 'en' },
  );
  if (!g7.failures.some(f => f.code === 'blocked_active_step_answer_reveal')) { console.error('FAIL an instructional verb must not disguise a supplied numeric answer'); fails++; }
  else console.log('OK blocks supplied sin(D) answer even without praise');

	  const s4q05 = byId.s4q05;
	  const g7b = evaluateTutorReply(
	    'Welcome! **Look at 25x² - 16. Both 25x² and 16 are perfect squares. What factoring method applies here?**',
	    { cart: s4q05, activeStepId: 'understands_goal', locale: 'en' },
	  );
	  if (!g7b.allow) { console.error('FAIL perfect-squares wording should not count as praise'); fails++; }
	  else console.log('OK allows perfect-squares opening wording');

	  const g8 = evaluateTutorReply(
	    'Your original simplification is indeed equivalent to option D: (5x - 4)/(3x + 1).',
	    { cart: s4q05, activeStepId: 'identifies_answer', locale: 'en' },
  );
  if (g8.allow) { console.error('FAIL wrong MC option D affirmation should block'); fails++; }
  else console.log('OK blocks wrong MC option affirmation');

  const sessionS4q05BeforeAnswer = {
    conceptStates: Object.fromEntries(
      s4q05.concept_order.map((id) => [id, id === 'identifies_answer' ? 'UNLIT' : 'LIT']),
    ),
  };
  sessionS4q05BeforeAnswer.conceptStates.factors_second_denominator = 'BLOCKED';
  const g9 = evaluateTutorReply(
    'Correct — option C matches the simplified expression.',
    {
      cart: s4q05,
      activeStepId: 'factors_second_denominator',
      session: sessionS4q05BeforeAnswer,
      locale: 'en',
    },
  );
  if (g9.allow) { console.error('FAIL premature correct MC option should block before answer step'); fails++; }
  else console.log('OK blocks premature correct MC option affirmation');

  const sessionS4q05Factoring = {
    conceptStates: Object.fromEntries(s4q05.concept_order.map((id) => {
      if (id === 'cancels_common_factors' || id === 'identifies_answer') return [id, 'UNLIT'];
      if (id === 'factors_second_denominator') return [id, 'BLOCKED'];
      return [id, 'LIT'];
    })),
  };
  const g9b = evaluateTutorReply(
    'Now, look at the answer choices again. Which one matches?',
    {
      cart: s4q05,
      activeStepId: 'factors_second_denominator',
      session: sessionS4q05Factoring,
      locale: 'en',
    },
  );
  if (g9b.allow) { console.error('FAIL premature answer-choice prompt should block before answer step'); fails++; }
  else console.log('OK blocks premature answer-choice prompt');

  const s4q03 = byId.s4q03;
  const sessionS4q03TestingOptions = {
    conceptStates: {
      understands_perfect_square: 'LIT',
      knows_test_condition: 'LIT',
      tests_options: 'BLOCKED',
      identifies_answer: 'UNLIT',
    },
  };
  const g9b2 = evaluateTutorReply(
    'A) x² − 10x − 25\nB) x² − 10x + 25\nC) x² + 10x − 25\nD) x² − 25\n\nWhich remaining trinomial has 25 = 5² and a middle term of 10x in magnitude?',
    {
      cart: s4q03,
      activeStepId: 'tests_options',
      session: sessionS4q03TestingOptions,
      locale: 'en',
    },
  );
  if (!g9b2.allow) { console.error('FAIL option-testing prompt should allow on tests_options'); fails++; }
  else console.log('OK allows option-testing prompt on tests_options');

  const s4q04 = byId.s4q04;
  const g9b3 = evaluateTutorReply(
    'Match your interval to the actual answer choices:\n\nA) The function increases over its entire domain.\nB) The function increases over [-2, -1].\nC) The function increases over ]-1, 2[.\nD) The function increases over [-1, 2].\n\nWhich letter matches the interval you found?',
    { cart: s4q04, activeStepId: 'identifies_answer', locale: 'en' },
  );
  if (!g9b3.allow) { console.error('FAIL s4q04 neutral answer-choice listing should not teach wrong C'); fails++; }
  else console.log('OK allows s4q04 neutral answer-choice listing');

  const g9c = evaluateTutorReply(
    'You see any common factors that can be canceled out?',
    {
      cart: s4q05,
      activeStepId: 'factors_second_denominator',
      session: sessionS4q05Factoring,
      locale: 'en',
    },
  );
  if (g9c.allow) { console.error('FAIL premature cancellation prompt should block during factoring'); fails++; }
  else console.log('OK blocks premature cancellation prompt during factoring');

  const g9c2 = evaluateTutorReply(
    'Now that you have factored all four parts, what can be canceled out between the numerators and denominators to simplify the expression?',
    {
      cart: s4q05,
      activeStepId: 'factors_second_denominator',
      session: sessionS4q05Factoring,
      locale: 'en',
    },
  );
  if (g9c2.allow) { console.error('FAIL premature canceled-out prompt should block during factoring'); fails++; }
  else console.log('OK blocks premature canceled-out prompt during factoring');

  const g9dBlocked = evaluateTutorReply(
    'For 5x² + 6x - 8, which two numbers multiply to -40 and add to 6?',
    {
      cart: s4q05,
      activeStepId: 'factors_second_denominator',
      session: sessionS4q05Factoring,
      locale: 'en',
    },
  );
  if (!g9dBlocked.allow) { console.error('FAIL authored product-sum factoring question should allow'); fails++; }
  else console.log('OK allows authored product-sum factoring question');

  const g9d = evaluateTutorReply(
    'What is the complete factored form of 5x² + 6x - 8?',
    {
      cart: s4q05,
      activeStepId: 'factors_second_denominator',
      session: sessionS4q05Factoring,
      locale: 'en',
    },
  );
  if (!g9d.allow) { console.error('FAIL complete factoring prompt should allow'); fails++; }
  else console.log('OK allows complete factoring prompt');

  const sessionS4q05DiffSquares = {
    conceptStates: Object.fromEntries(s4q05.concept_order.map((id) => {
      if (id === 'understands_goal') return [id, 'LIT'];
      if (id === 'factors_difference_of_squares') return [id, 'BLOCKED'];
      return [id, 'UNLIT'];
    })),
  };
  const g9d2 = evaluateTutorReply(
    'What are the values of a and b in this case?',
    {
      cart: s4q05,
      activeStepId: 'factors_difference_of_squares',
      session: sessionS4q05DiffSquares,
      locale: 'en',
    },
  );
  if (!g9d2.allow) { console.error('FAIL difference-of-squares components question should allow'); fails++; }
  else console.log('OK allows difference-of-squares components question');

  const g9d3 = evaluateTutorReply(
    'Can you express 16 as a square?',
    {
      cart: s4q05,
      activeStepId: 'factors_difference_of_squares',
      session: sessionS4q05DiffSquares,
      locale: 'en',
    },
  );
  if (!g9d3.allow) { console.error('FAIL recognizing an authored square should allow'); fails++; }
  else console.log('OK allows recognizing an authored square');

  const g9d4 = evaluateTutorReply(
    'Can you factor this expression into two binomials?',
    {
      cart: s4q05,
      activeStepId: 'factors_second_denominator',
      session: sessionS4q05Factoring,
      locale: 'en',
    },
  );
  if (!g9d4.allow) { console.error('FAIL direct factor-expression prompt should allow'); fails++; }
  else console.log('OK allows direct factor-expression prompt');

  const s4q24 = byId.s4q24;
  const sessionS4q24SimplifiesB = {
    conceptStates: Object.fromEntries(s4q24.concept_order.map((id) => {
      if (id === 'simplifies_b') return [id, 'BLOCKED'];
      if (id === 'multiplies_and_cancels' || id === 'solves_equation') return [id, 'UNLIT'];
      return [id, 'LIT'];
    })),
  };
  const g9d5 = evaluateTutorReply(
    'Now, let us look at A × B. What is the product of the simplified expressions for A and B?',
    {
      cart: s4q24,
      activeStepId: 'simplifies_b',
      session: sessionS4q24SimplifiesB,
      locale: 'en',
    },
  );
  if (g9d5.allow) { console.error('FAIL downstream A x B prompt should block while B simplification is active'); fails++; }
  else console.log('OK blocks downstream product prompt while rational simplification is active');

  const g9d6 = evaluateTutorReply(
    'What is B as one simplified factored fraction?',
    {
      cart: s4q24,
      activeStepId: 'simplifies_b',
      session: sessionS4q24SimplifiesB,
      locale: 'en',
    },
  );
  if (!g9d6.allow) { console.error('FAIL active rational simplification prompt should allow'); fails++; }
  else console.log('OK allows active rational simplification prompt');

  const g9d7 = evaluateTutorReply(
    'After cancelling the common factor, keep the remaining numerator fully factored. What is B as one simplified factored fraction?',
    {
      cart: s4q24,
      activeStepId: 'simplifies_b',
      session: sessionS4q24SimplifiesB,
      locale: 'en',
    },
  );
  if (!g9d7.allow) { console.error('FAIL active rational numerator hint should allow'); fails++; }
  else console.log('OK allows active rational numerator hint');

  const g9d7b = evaluateTutorReply(
    'What common factor can you cancel from the numerator and denominator of B?',
    {
      cart: s4q24,
      activeStepId: 'simplifies_b',
      session: sessionS4q24SimplifiesB,
      locale: 'en',
    },
  );
  if (!g9d7b.allow) { console.error('FAIL authored rational cancellation operation should allow'); fails++; }
  else console.log('OK allows authored rational cancellation operation');

  const sessionS4q24SimplifiesA = {
    conceptStates: Object.fromEntries(s4q24.concept_order.map((id) => {
      if (id === 'simplifies_a') return [id, 'BLOCKED'];
      if (id === 'factors_b_numerator' || id === 'factors_b_denominator' || id === 'simplifies_b' || id === 'multiplies_and_cancels' || id === 'solves_equation') return [id, 'UNLIT'];
      return [id, 'LIT'];
    })),
  };
  const g9d8 = evaluateTutorReply(
    'B still needs to be factored. What is the complete factored form of 2x³ − 11x² + 5x?',
    {
      cart: s4q24,
      activeStepId: 'simplifies_a',
      session: sessionS4q24SimplifiesA,
      locale: 'en',
    },
  );
  if (g9d8.allow) { console.error('FAIL downstream B prompt should block while A simplification is active'); fails++; }
  else console.log('OK blocks downstream B prompt while A simplification is active');

  const g9d9 = evaluateTutorReply(
    'What is A in simplified form?',
    {
      cart: s4q24,
      activeStepId: 'simplifies_a',
      session: sessionS4q24SimplifiesA,
      locale: 'en',
    },
  );
  if (!g9d9.allow) { console.error('FAIL active A simplification prompt should allow'); fails++; }
  else console.log('OK allows active A simplification prompt');

  const sessionS4q24Solves = {
    conceptStates: Object.fromEntries(s4q24.concept_order.map((id) => [id, id === 'solves_equation' ? 'BLOCKED' : 'LIT'])),
  };
  const g9d10 = evaluateTutorReply(
    'Now multiply both sides of the equation by x to clear the fraction. What does the resulting equation look like?',
    {
      cart: s4q24,
      activeStepId: 'solves_equation',
      session: sessionS4q24Solves,
      locale: 'en',
    },
  );
  // The authored equation is 4(x−5)/x = −1 (x is nonzero). Clearing its
  // denominator is legitimate teaching, not disclosure of the final value.
  if (!g9d10.allow) { console.error('FAIL source-valid algebra operation should allow', g9d10.failures); fails++; }
  else console.log('OK allows source-valid algebra operation');

  const g9d10b = evaluateTutorReply(
    'What operation do you need to perform on both sides of the equation to isolate x?',
    {
      cart: s4q24,
      activeStepId: 'solves_equation',
      session: sessionS4q24Solves,
      locale: 'en',
    },
  );
  if (!g9d10b.allow) { console.error('FAIL active isolate-x operation question should allow', g9d10b.failures); fails++; }
  else console.log('OK allows active isolate-x operation question');

  const g9d11 = evaluateTutorReply(
    'Use your equation to isolate x. What value of x do you get?',
    {
      cart: s4q24,
      activeStepId: 'solves_equation',
      session: sessionS4q24Solves,
      locale: 'en',
    },
  );
  if (!g9d11.allow) { console.error('FAIL final-value solve prompt should allow'); fails++; }
  else console.log('OK allows final-value solve prompt');

  const sessionS4q24Product = {
    conceptStates: Object.fromEntries(s4q24.concept_order.map((id) => {
      if (id === 'multiplies_and_cancels') return [id, 'BLOCKED'];
      if (id === 'solves_equation') return [id, 'UNLIT'];
      return [id, 'LIT'];
    })),
  };
  const g9d12 = evaluateTutorReply(
    'Yes, 80/17 is the final answer.',
    {
      cart: s4q24,
      activeStepId: 'multiplies_and_cancels',
      session: sessionS4q24Product,
      locale: 'en',
    },
  );
  if (g9d12.allow) { console.error('FAIL wrong 80/17 product path should block'); fails++; }
  else console.log('OK blocks wrong 80/17 product path');

  const g9e = evaluateTutorReply(
    'You correctly identified those numbers, which led you to factor the expression as (x+2)(5x-4).',
    {
      cart: s4q05,
      activeStepId: 'factors_second_denominator',
      session: sessionS4q05Factoring,
      locale: 'en',
    },
  );
  if (g9e.allow) { console.error('FAIL blocked active-step answer reveal should block'); fails++; }
  else console.log('OK blocks active-step answer reveal');

  const sessionS4q05Cancellation = {
    conceptStates: Object.fromEntries(s4q05.concept_order.map((id) => {
      if (id === 'identifies_answer') return [id, 'UNLIT'];
      if (id === 'cancels_common_factors') return [id, 'BLOCKED'];
      return [id, 'LIT'];
    })),
  };
  const g9e2 = evaluateTutorReply(
    'What common factors can be canceled from the numerator and denominator?',
    {
      cart: s4q05,
      activeStepId: 'cancels_common_factors',
      session: sessionS4q05Cancellation,
      locale: 'en',
    },
  );
  if (!g9e2.allow) { console.error('FAIL common-factor question should allow before requiring the remainder'); fails++; }
  else console.log('OK allows identifying common factors before the remainder');

  const g9e3 = evaluateTutorReply(
    'Can you identify a common factor in the numerator and denominator?',
    {
      cart: s4q05,
      activeStepId: 'cancels_common_factors',
      session: sessionS4q05Cancellation,
      locale: 'en',
    },
  );
  if (!g9e3.allow) { console.error('FAIL grammatical yes-no form should not prohibit a useful factor question'); fails++; }
  else console.log('OK allows a useful factor question in yes-no form');

	  const g9e4 = evaluateTutorReply(
	    'Which common factors cancel, and what remaining fraction is left?',
	    {
	      cart: s4q05,
      activeStepId: 'cancels_common_factors',
      session: sessionS4q05Cancellation,
      locale: 'en',
    },
  );
	  if (!g9e4.allow) { console.error('FAIL complete cancellation prompt should allow'); fails++; }
	  else console.log('OK allows complete cancellation prompt');

	  const g9e4b = evaluateTutorReply(
	    "We are working on: **Cancels common factors**. Let's check one idea: Only identical factors cancel. (5x+4) does not match a denominator factor, so it stays in the numerator. Which common factors cancel, and what remaining fraction is left?",
	    {
	      cart: s4q05,
	      activeStepId: 'cancels_common_factors',
	      session: sessionS4q05Cancellation,
	      locale: 'en',
	    },
	  );
	  if (!g9e4b.allow) { console.error('FAIL cancellation correction with complete prompt should allow'); fails++; }
	  else console.log('OK allows cancellation correction with complete prompt');

	  const g9e5 = evaluateTutorReply(
    'Is that really a factorization of 5x² + 6x - 8?',
    {
      cart: s4q05,
      activeStepId: 'cancels_common_factors',
      session: sessionS4q05Cancellation,
      locale: 'en',
    },
  );
  if (g9e5.allow) { console.error('FAIL refactor prompt on cancellation step should block'); fails++; }
  else console.log('OK blocks refactor prompt on cancellation step');

  const g9f = evaluateTutorReply(
    'The simplified expression is indeed (5x - 4)/(3x + 1).',
    {
      cart: s4q05,
      activeStepId: 'cancels_common_factors',
      session: sessionS4q05Cancellation,
      locale: 'en',
    },
  );
  if (g9f.allow) { console.error('FAIL wrong cancellation leftover should block'); fails++; }
  else console.log('OK blocks wrong cancellation leftover affirmation');

	  const g9g = evaluateTutorReply(
	    'The simplified expression is indeed 1/(3x+1).',
	    {
	      cart: s4q05,
      activeStepId: 'cancels_common_factors',
      session: sessionS4q05Cancellation,
      locale: 'en',
    },
  );
	  if (g9g.allow) { console.error('FAIL over-cancelled leftover should block'); fails++; }
	  else console.log('OK blocks over-cancelled leftover affirmation');

	  const g9g2 = evaluateTutorReply(
	    'Now we have the simplified fraction: 1/(x+2).',
	    {
	      cart: s4q05,
	      activeStepId: 'cancels_common_factors',
	      session: sessionS4q05Cancellation,
	      locale: 'en',
	    },
	  );
	  if (g9g2.allow) { console.error('FAIL over-cancelled 1/(x+2) leftover should block'); fails++; }
	  else console.log('OK blocks over-cancelled 1/(x+2) leftover affirmation');

	  const g9h = evaluateTutorReply(
    'You simplified correctly to (5x+4)/[(x+5)(3x+1)].',
    {
      cart: s4q05,
      activeStepId: 'cancels_common_factors',
      session: sessionS4q05Cancellation,
      locale: 'en',
    },
  );
  if (g9h.allow) { console.error('FAIL missed x+5 cancellation leftover should block'); fails++; }
  else console.log('OK blocks missed x+5 cancellation leftover affirmation');

  const sessionS4q05Answer = {
    conceptStates: Object.fromEntries(s4q05.concept_order.map((id) => [id, id === 'identifies_answer' ? 'BLOCKED' : 'LIT'])),
  };
  const g10 = evaluateTutorReply(
    'Correct — option C matches the simplified expression.',
    { cart: s4q05, activeStepId: 'identifies_answer', session: sessionS4q05Answer, locale: 'en' },
  );
  if (!g10.allow) { console.error('FAIL correct MC option should allow on answer step'); fails++; }
  else console.log('OK allows correct MC option on answer step');

  const g11 = evaluateTutorReply(
    'A) (3x - 1)/(5x + 4) B) (3x + 1)/(5x + 4) C) (5x + 4)/(3x + 1) D) (5x - 4)/(3x + 1). Which one matches?',
    { cart: s4q05, activeStepId: 'identifies_answer', session: sessionS4q05Answer, locale: 'en' },
  );
  if (!g11.allow) { console.error('FAIL neutral option listing should allow'); fails++; }
  else console.log('OK allows neutral MC option listing');

  // R30 regression: the tutor judged BD/height calculations before the learner
  // had supplied either calculation. A valid route may be confirmed; unseen
  // numerical work may not be.
  const r30UnshownWork = 'I can get AB first; law of cosines gives me BD, then h = BD sin 45°. Is my order less messy?';
  const r30UnshownPraise = 'Your BD calculation and height h = BD sin 45° are both correct.';
  const r30GeometrySession = {
    conceptStates: Object.fromEntries(s4.concept_order.map(id => [
      id,
      ['understands_goal', 'finds_bc_and_ab', 'finds_ab'].includes(id) ? 'LIT'
        : id === 'sets_angle_d_sine_law' ? 'BLOCKED' : 'UNLIT',
    ])),
    history: [{ role: 'user', content: r30UnshownWork }],
  };
  const r30Unearned = evaluateTutorReply(r30UnshownPraise, {
    cart: s4,
    activeStepId: 'sets_angle_d_sine_law',
    session: r30GeometrySession,
    studentMessage: r30UnshownWork,
    locale: 'en',
  });
  if (r30Unearned.allow) { console.error('FAIL unshown BD/height calculations cannot be affirmed'); fails++; }
  else console.log('OK blocks affirmative judgement of unshown numerical work');

  const r30RouteOnly = evaluateTutorReply(
    'Your AB → BD → height route is valid; I can verify the calculation once you show the value.',
    { cart: s4, activeStepId: 'sets_angle_d_sine_law', session: r30GeometrySession, studentMessage: r30UnshownWork, locale: 'en' },
  );
  if (!r30RouteOnly.allow) { console.error('FAIL valid route explanation should remain allowed'); fails++; }
  else console.log('OK a valid route may be confirmed without judging unshown results');

  // R31 regression: the learner supplied a numerically substituted but
  // structurally wrong Law-of-Cosines equation. A correct route does not make
  // that equation valid; this must be rejected before tutor praise is emitted.
  const r31WrongCosineLaw = 'My Law of Cosines on triangle ABD — AB = 86 cos 55°, AD = 73, included angle 135° — gives BD² = (86 cos 55°)² + 73² - 2(86 cos 55°)(73) cos 135°, which is direct arithmetic, not a quadratic I have to isolate. I get BD ≈ 113.5 and h ≈ 80.3 cm.';
  const r31GeometrySession = {
    conceptStates: Object.fromEntries(s4.concept_order.map(id => [id, id === 'finds_bd' ? 'BLOCKED' : 'UNLIT'])),
    history: [{ role: 'user', content: r31WrongCosineLaw }],
  };
  const r31FalseValidation = evaluateTutorReply('Your Law of Cosines setup is valid.', {
    cart: s4, activeStepId: 'finds_bd', session: r31GeometrySession,
    studentMessage: r31WrongCosineLaw, locale: 'en',
  });
  if (r31FalseValidation.allow) { console.error('FAIL R31 wrong side assignment cannot be validated'); fails++; }
  else console.log('OK blocks validation of R31 wrong Law-of-Cosines side assignment');
  const r31Correction = evaluateTutorReply('Your written setup is not valid: the 135° angle is between AB and BD, so AD is the opposite side.', {
    cart: s4, activeStepId: 'finds_bd', session: r31GeometrySession,
    studentMessage: r31WrongCosineLaw, locale: 'en',
  });
  if (!r31Correction.allow) { console.error('FAIL source-grounded correction of R31 side roles should remain allowed'); fails++; }
  else console.log('OK allows a direct correction of the R31 wrong side assignment');
  const r31CorrectSymbolicLaw = 'AD² = AB² + BD² − 2 AB BD cos(135°).';
  if (tutorTeachesListedMisconception(r31CorrectSymbolicLaw, s4, 'finds_bd', 'en')) {
    console.error('FAIL correct symbolic Law-of-Cosines roles were classified as the misconception'); fails++;
  } else console.log('OK preserves the correct symbolic Law-of-Cosines side assignment');
  const r31CorrectSubstitutedLaw = '73² = (86 cos 55°)² + BD² − 2(86 cos 55°)(BD)cos(135°).';
  if (tutorTeachesListedMisconception(r31CorrectSubstitutedLaw, s4, 'finds_bd', 'en')) {
    console.error('FAIL correct substituted Law-of-Cosines roles were classified as the misconception'); fails++;
  } else console.log('OK preserves the correct substituted Law-of-Cosines side assignment');

  // R33: the coordinate equation determines h, not the active BC result.
  // Discussing the valid alternate route must pass without lighting BC; an
  // explicit wrong BC claim, including in the same reply, must still fail.
  const r33HeightRouteReply = 'The coordinate equation is a valid route to the height: 2h² + 2(86 cos 55°)h + (86 cos 55°)² − 73² = 0. Its positive root gives h.';
  const r33HeightRouteCheck = evaluateTutorReply(r33HeightRouteReply, {
    cart: s4, activeStepId: 'finds_bc_and_ab', locale: 'en',
  });
  if (!r33HeightRouteCheck.allow) { console.error('FAIL R33 valid h-route must not be compared as a BC answer', r33HeightRouteCheck.failures); fails++; }
  else console.log('OK R33 valid coordinate route is not misbound to active BC');
  const r33WrongBc = evaluateTutorReply('BC = 72 cm.', {
    cart: s4, activeStepId: 'finds_bc_and_ab', locale: 'en',
  });
  if (r33WrongBc.allow) { console.error('FAIL R33 explicit wrong BC claim must remain blocked'); fails++; }
  else console.log('OK R33 explicit wrong BC result remains blocked');
  const r33Mixed = evaluateTutorReply('Your coordinate equation for h is valid, and BC = 72 cm is also correct.', {
    cart: s4, activeStepId: 'finds_bc_and_ab', locale: 'en',
  });
  if (r33Mixed.allow) { console.error('FAIL R33 correct alternate route must not hide wrong BC'); fails++; }
  else console.log('OK R33 wrong BC remains blocked beside valid route reasoning');
  if (tutorTeachesListedMisconception(`The incorrect equation is “${r31WrongCosineLaw}”; I know the side roles are wrong.`, s4, 'finds_bd', 'en')) {
    console.error('FAIL quoted/rejected equation must not be classified as an adopted misconception'); fails++;
  } else console.log('OK ignores a quoted formula the learner explicitly rejects');
  const transferredCosineLaw = {
    key: 'EG^2 = EF^2 + FG^2',
    type: 'cosine_law_side_roles',
    triangle: 'EFG',
    included_angle_vertex: 'F',
    included_angle_degrees: 120,
    side_aliases: { EF: ['12 cos 30'], FG: ['5'], EG: [] },
  };
  if (!matchesWrongCosineLawSideAssignment('FG² = (12 cos 30°)² + EG² − 2(12 cos 30°)(EG)cos(120°).', transferredCosineLaw)) {
    console.error('FAIL generic cosine-law side-role validator did not transfer to a new triangle'); fails++;
  } else console.log('OK generic cosine-law side-role validator transfers to a new triangle');
  if (matchesWrongCosineLawSideAssignment('EG² = EF² + FG² − 2 EF FG cos(120°).', transferredCosineLaw)) {
    console.error('FAIL transferred correct cosine-law relation was rejected'); fails++;
  } else console.log('OK transferred correct cosine-law relation remains accepted');

  const r30WrongBdNotation = 'AB = 49.3 cm. BD² = 73² + 49.3² − 2(73)(49.3)cos 135°, so BD ≈ 113.4 cm.';
  if (!tutorTeachesListedMisconception(r30WrongBdNotation, s4, 'finds_bd', 'en')) {
    console.error('FAIL authored BD = 113.4 misconception should recognize approximate notation'); fails++;
  } else console.log('OK recognizes the authored wrong BD result written with ≈');
  if (tutorTeachesListedMisconception('BD ≈ 29.25 cm is the sine-law result.', s4, 'finds_bd', 'en')) {
    console.error('FAIL approximate notation must not blur the correct BD result with the wrong misconception'); fails++;
  } else console.log('OK approximate-notation matching keeps the correct BD result distinct');
  if (tutorTeachesListedMisconception('BD is not approximately 113.4 cm; that value is wrong.', s4, 'finds_bd', 'en')) {
    console.error('FAIL a negated approximate wrong result must remain a correction, not an adopted misconception'); fails++;
  } else console.log('OK negated approximate misconception remains a correction');

  const s3q15 = byId.s3q15;
  const waterTankStudent = 'The tank is full and drains at 10 L per hour; the worker checks after six hours. What relationship should I use next?';
  const waterTankSession = {
    conceptStates: Object.fromEntries(s3q15.concept_order.map(id => [
      id,
      ['understands_goal', 'finds_water_at_6h'].includes(id) ? 'LIT'
        : id === 'solves_remaining_time' ? 'BLOCKED' : 'UNLIT',
    ])),
    history: [{ role: 'user', content: waterTankStudent }],
  };
  const waterTankUnearned = evaluateTutorReply('Your calculation of the total time is correct.', {
    cart: s3q15,
    activeStepId: 'solves_remaining_time',
    session: waterTankSession,
    studentMessage: waterTankStudent,
    locale: 'en',
  });
  if (waterTankUnearned.allow) { console.error('FAIL shared unshown-work judgment guard should transfer to S3Q15'); fails++; }
  else console.log('OK unshown numerical-work judgment guard transfers to S3Q15');

  const waterTankMixedTurn = 'I worked out the water left after 6 hours: 15000 - (10 × 6) = 15000 - 60 = 14940 liters. Then 14940 ÷ 10 = 1494 more hours to empty. But I am wondering about a different approach: the total time to empty the whole tank from full is 15000 ÷ 10 = 1500 hours. If 6 hours have passed, could I just do 1500 ÷ 6 = 250 hours remaining? Is that a valid way to get the remaining time, or does it not work here?';
  const waterTankOwnWorkAcknowledgement = evaluateTutorReply(
    'Your 1,494-hour result follows from the water remaining divided by the drain rate. The ratio 1,500 hours ÷ 6 hours has no hour unit, so it is not the remaining duration. To find the time left, subtract the six elapsed hours from the full duration, or divide the remaining water by 10 L/hour.',
    { cart: s3q15, activeStepId: 'understands_situation', session: { conceptStates: {} },
      studentMessage: waterTankMixedTurn, locale: 'en' },
  );
  if (!waterTankOwnWorkAcknowledgement.allow) {
    console.error('FAIL guard should allow source-consistent acknowledgement of results verified in the same learner turn', waterTankOwnWorkAcknowledgement.failures);
    fails++;
  } else console.log('OK verified alternative-route results can be acknowledged without graph credit');
  const waterTankUnearnedFuture = evaluateTutorReply(
    'Your remaining time is 1494 hours.',
    { cart: s3q15, activeStepId: 'solves_remaining_time',
      session: { conceptStates: { solves_remaining_time: 'BLOCKED' } },
      studentMessage: 'I am not sure how to start.', locale: 'en' },
  );
  if (!waterTankUnearnedFuture.failures.some(failure => failure.code === 'blocked_active_step_answer_reveal')) {
    console.error('FAIL allowing acknowledgement of learner-owned work must not permit an unearned future answer', waterTankUnearnedFuture.failures);
    fails++;
  } else console.log('OK unsubmitted future answer remains blocked');

  const verifiedBdSession = {
    conceptStates: Object.fromEntries(s4.concept_order.map(id => [id, id === 'finds_bd' ? 'LIT' : 'UNLIT'])),
    history: [{ role: 'user', content: 'BD = 29.25 cm' }],
  };
  const verifiedBdConfirmation = evaluateTutorReply('Your BD calculation is correct.', {
    cart: s4, activeStepId: 'finds_bd', session: verifiedBdSession,
    studentMessage: 'BD = 29.25 cm', locale: 'en',
  });
  if (!verifiedBdConfirmation.allow) { console.error('FAIL evidenced BD result may be confirmed'); fails++; }
  else console.log('OK allows confirmation when the numerical result is already evidenced');

  const quantityContext = { cart: s3q15, activeStepId: 'understands_situation',
    session: { conceptStates: {} }, studentMessage: 'I think 14990 liters remain.', locale: 'en' };
  const quantityCases = [
    ['Since you have 14,990 liters remaining, how many more hours will it take?', true],
    ['The tank has 14,940 liters remaining.', false],
    ['You do not have 14,990 liters remaining.', false],
    ['If you had 14,990 liters remaining, that would change the answer.', false],
  ];
  for (const [reply, shouldBlock] of quantityCases) {
    const blocked = evaluateTutorReply(reply, quantityContext).failures
      .some(failure => failure.code === 'wrong_numeric_affirmation');
    if (blocked !== shouldBlock) { console.error(`FAIL grouped quantity claim: ${reply}`); fails++; }
  }
  if (!fails) console.log('OK wrong grouped quantity blocked; correct, negated and hypothetical controls preserved');
  const analogy = evaluateTutorReply(
    'In a separate bucket example, 5 L/hour for 4 hours gives 20 L added. The rate remains 5 L/hour; 20 L is the accumulated amount. In this tank, 10 L/hour for 6 hours gives 60 L drained.',
    { ...quantityContext, activeStepId: 'finds_water_at_6h',
      studentMessage: 'Why does 5 L/hour for 4 hours make 20 L?' },
  );
  if (analogy.failures.some(failure => failure.code === 'wrong_numeric_affirmation')) {
    console.error('FAIL a correct separate rate analogy was bound to the source quantity'); fails++;
  } else console.log('OK a correct separate rate analogy stays available');

  // R7 live Gemma4 regression: the model called 250 hours the total time after
  // dividing 1,500 hours by 6 hours. The same result is valid only as a count
  // of six-hour intervals; bind tutor claims to the cartridge's quantity role.
  const tankAfterVerifiedRoute = {
    conceptStates: Object.fromEntries(s3q15.concept_order.map(id => [id, id === 'writes_linear_rule' ? 'BLOCKED' : 'LIT'])),
  };
  const wrongIntervalMeaning = evaluateTutorReply(
    'In this case, 1500 divided by 6 gives you the total time it takes to empty the tank if you started counting from the moment the tank was full, which is 250 hours. This number represents the total time from the start until the tank is empty.',
    { cart: s3q15, session: tankAfterVerifiedRoute, studentMessage: 'Is 1500 ÷ 6 = 250 the remaining time?', locale: 'en', requireActiveQuestion: false },
  );
  if (!wrongIntervalMeaning.failures.some(failure => failure.code === 'wrong_numeric_affirmation')) {
    console.error('FAIL R7 must reject 250 as total-time quantity'); fails++;
  } else console.log('OK R7 wrong 250-as-time claim is rejected');
  const correctIntervalMeaning = evaluateTutorReply(
    'The full duration is 1,500 hours. The dimensionless 250 counts six-hour intervals in that duration; it is not a duration or remaining time.',
    { cart: s3q15, session: tankAfterVerifiedRoute, studentMessage: 'Is 1500 ÷ 6 = 250 the remaining time?', locale: 'en', requireActiveQuestion: false },
  );
  if (!correctIntervalMeaning.allow) { console.error(`FAIL R7 correct interval count was rejected: ${JSON.stringify(correctIntervalMeaning.failures)}`); fails++; }
  else console.log('OK correct 250-interval explanation remains allowed');
  const wrongRemainingCount = evaluateTutorReply(
    'There are 250 remaining 6-hour intervals.',
    { cart: s3q15, activeStepId: 'solves_remaining_time', session: tankAfterVerifiedRoute,
      studentMessage: 'How many intervals remain?', locale: 'en', requireActiveQuestion: false },
  );
  if (!wrongRemainingCount.failures.some(failure => failure.code === 'wrong_numeric_affirmation'
    && failure.concept_id === 'solves_remaining_time')) {
    console.error('FAIL a total interval count cannot be asserted as the remaining interval count'); fails++;
  } else console.log('OK total and remaining interval counts are separately guarded');
  const correctRoleCounts = evaluateTutorReply(
    'There are 250 total 6-hour intervals. One interval elapsed, so 249 intervals remain.',
    { cart: s3q15, activeStepId: 'solves_remaining_time', session: tankAfterVerifiedRoute,
      studentMessage: 'How many intervals remain?', locale: 'en', requireActiveQuestion: false },
  );
  if (!correctRoleCounts.allow) { console.error(`FAIL correct total/remaining interval roles rejected: ${JSON.stringify(correctRoleCounts.failures)}`); fails++; }
  else console.log('OK correct total and remaining interval claims both pass');

  let withDiagram = 0;
  let withMisconceptions = 0;
  for (const cart of carts) {
    if (cart.diagram?.description) withDiagram++;
    if (Object.values(cart.concepts || {}).some(c => c.misconceptions && Object.keys(c.misconceptions).length)) {
      withMisconceptions++;
    }
  }
  console.log(`Coverage: ${carts.length} cartridges, ${withDiagram} with diagram.description, ${withMisconceptions} with misconceptions`);

  if (fails) process.exit(1);
  console.log('TUTOR CLAIM GUARD: GREEN');
}

main();
