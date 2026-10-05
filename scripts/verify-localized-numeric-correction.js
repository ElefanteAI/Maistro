import assert from 'node:assert/strict';
import fs from 'node:fs';
import { pick } from '../lib/i18n.js';
import { findNumericMismatchFeedback } from '../lib/concept-evidence.js';
import { formatInterceptorReply } from '../lib/interceptor-reply.js';
import { sourceGroundedConcernCandidate } from '../lib/authored-teaching-selection.js';
import { evaluateTutorReply } from '../lib/tutor-math-guard.js';
import { redactPreMasteryLeakage } from '../lib/leakage-redaction.js';
import { stripInternalTrackerLanguage } from '../lib/matching.js';

const cart = JSON.parse(fs.readFileSync(new URL(
  '../data/cartridges/sec3/s3q01_statistics_distribution.json', import.meta.url), 'utf8'));
for (const [locale, wrong, correct] of [
  ['en', 'I think the answer is A: The mode is 14.', 'The mode is 15.'],
  ['fr', 'Je pense que la réponse est A : le mode est 14.', 'Le mode est 15.'],
]) {
  const node = cart.concepts.checks_mode;
  const feedback = findNumericMismatchFeedback(node, wrong, locale,
    { cart, targetId: 'checks_mode' });
  assert.equal(feedback, node.numeric_validation.feedback_if_wrong[locale]);
  const reply = formatInterceptorReply(cart, node, 'checks_mode', feedback,
    locale, { kind: 'numeric_mismatch' });
  assert.ok(reply.includes(feedback));
  assert.ok(!reply.includes('[object Object]'));
  assert.equal(findNumericMismatchFeedback(node, correct, locale,
    { cart, targetId: 'checks_mode' }), null);
  const session = {
    conceptStates: Object.fromEntries(Object.keys(cart.concepts).map(id => [id, 'BLOCKED'])),
    history: [], analytics: { events: [] }, litCount: 0,
    totalConcepts: Object.keys(cart.concepts).length,
  };
  const before = JSON.stringify(session);
  const context = { cart, session, activeStepId: 'checks_mode', studentMessage: wrong, locale };
  const candidate = sourceGroundedConcernCandidate({ ...context, numericMismatchOwnerId: 'checks_mode' });
  assert.equal(candidate?.kind, 'numeric_correction');
  assert.equal(candidate?.conceptId, 'checks_mode');
  assert.equal(candidate?.id, 'concepts.checks_mode.numeric_validation.feedback_if_wrong');
  assert.equal(candidate?.text, feedback);
  assert.equal(evaluateTutorReply(feedback, context).allow, true);
  assert.equal(redactPreMasteryLeakage(feedback, cart, session, locale,
    { studentMessage: wrong }), feedback);
  const displayed = stripInternalTrackerLanguage(feedback);
  assert.equal(evaluateTutorReply(displayed, context).allow, true);
  assert.equal(redactPreMasteryLeakage(displayed, cart, session, locale,
    { studentMessage: wrong }), displayed);
  for (const allowedText of new Set([feedback, displayed])) {
    for (const unattempted of ['', locale === 'fr' ? 'Je ne sais pas.' : 'I do not know.']) {
      assert.equal(evaluateTutorReply(allowedText, { ...context, studentMessage: unattempted }).allow, false);
    }
    assert.equal(evaluateTutorReply(allowedText, { ...context,
      studentMessage: locale === 'fr' ? 'La moyenne est 14.' : 'The mean is 14.' }).allow, false);
    const appendedAnswer = allowedText + (locale === 'fr' ? ' La réponse est D.' : ' The answer is D.');
    assert.equal(evaluateTutorReply(appendedAnswer, context).allow, false);
    assert.notEqual(redactPreMasteryLeakage(appendedAnswer, cart, session, locale,
      { studentMessage: wrong }), appendedAnswer);
  }
  assert.equal(evaluateTutorReply(locale === 'fr' ? 'Le mode est 15.' : 'The mode is 15.', context).allow, false);
  assert.equal(JSON.stringify(session), before, 'Correction selection must not award learning credit');
}

const geometricCart = JSON.parse(fs.readFileSync(new URL(
  '../data/cartridges/sec4/s4q17_trapezoid_area.json', import.meta.url), 'utf8'));
const geometricNode = geometricCart.concepts.finds_height;
const geometricWrong = 'height = BD * sin(angle BDE). angle BDE is 28.54. sin is about 0.477. times 29.25 is 13.96, so height is 14 cm.';
for (const locale of ['en', 'fr']) {
  const authored = geometricNode.numeric_validation.feedback_if_wrong;
  const legacyNode = { ...geometricNode, numeric_validation: {
    ...geometricNode.numeric_validation, feedback_if_wrong: pick(authored, locale).value,
  } };
  const context = { cart: geometricCart, targetId: 'finds_height' };
  assert.equal(findNumericMismatchFeedback(geometricNode, geometricWrong, locale, context),
    pick(authored, locale).value);
  assert.equal(findNumericMismatchFeedback(legacyNode, geometricWrong, locale, context),
    pick(authored, locale).value);
}
console.log('PASS localized numeric corrections: Q1 EN/FR source selection, exact-text guard/redactor, no-attempt/wrong-owner/final-answer negatives, unchanged learning credit, geometry transfer and legacy strings');
