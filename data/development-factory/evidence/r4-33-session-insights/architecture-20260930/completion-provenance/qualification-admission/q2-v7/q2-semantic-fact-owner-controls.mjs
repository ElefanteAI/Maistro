import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { boundSemanticFactAssistance } from '../../../../../../../../lib/tutor-claim-guard.js';
import { evaluateTutorReply } from '../../../../../../../../lib/tutor-math-guard.js';
import { validateBoundInquiryInterpretation } from '../../../../../../../../lib/interpretation-clarification.js';
import { assessSolutionRouteTurn } from '../../../../../../../../lib/solution-completion.js';

const root = fileURLToPath(new URL('../../../../../../../../', import.meta.url));
const evidence = new URL('./', import.meta.url);
const cartPath = root + 'data/cartridges/sec3/s3q02_polynomial_expansion.json';
const base = JSON.parse(await readFile(cartPath, 'utf8'));
const message = 'For the second square I got (3x − 2)(3x − 2) = 9x² + 12x + 4. Is the middle term’s sign right?';
const quote = message;
const turn = 3;
const requestId = 'semantic-fact-owner';
const interpretation = (scope = 'current_own', text = message) => validateBoundInquiryInterpretation(
  JSON.stringify({ inquiry_scope: scope, learner_quote: text, reply: 'Yes, the middle term is positive 12x.' }),
  { message: text, turn, turnRequestId: requestId, locale: 'en' });
const resolve = (cart = structuredClone(base), scope = 'current_own', text = message) =>
  boundSemanticFactAssistance(cart, interpretation(scope, text), {
    message: text, turn, turnRequestId: requestId,
    contextualMathCandidates: assessSolutionRouteTurn(cart, text, [], 'en', turn).claims, locale: 'en',
  });
const records = [];
const record = (id, actual, expected, detail = null) => {
  const pass = actual === expected;
  records.push({ id, pass, actual, expected, ...(detail ? { detail } : {}) });
};

const valid = resolve();
record('whole-natural-quote-selects-unassessed-help-topic', Boolean(valid), true, valid);
record('typed-source-math-only-is-rendered', valid?.mathematicalFact === '(3*x-2)^2 = 9*x^2-12*x+4', true, valid?.mathematicalFact);
const wrongDisplay = structuredClone(base);
wrongDisplay.problem_contract.transformations.items.find(item => item.id === 'second_square').after.en = '(3x − 2)(3x − 2) = 9x² + 12x + 4';
const wrongDisplayResult = resolve(wrongDisplay);
record('wrong-source-display-is-rejected-not-emitted', wrongDisplayResult?.displayStatus === 'rejected_unassessed'
  && !wrongDisplayResult.correction.includes('9x² + 12x + 4'), true, wrongDisplayResult);
const finalGuard = valid ? evaluateTutorReply(valid.correction, { cart: base, activeStepId: 'expands_second_square', studentMessage: message, locale: 'en' }) : null;
record('final-tutor-guard-allows-canonical-source-fact', finalGuard?.allow, true, finalGuard);
record('no-learner-verdict-fields', valid && !('requestedRelation' in valid) && !('assessment' in valid), true, valid);
record('complete-learner-quote-remains-unassessed', valid && !('learnerVerdict' in valid) && !('adoption' in valid), true, valid);

const badDisplay = structuredClone(base);
badDisplay.problem_contract.transformations.items.find(item => item.id === 'second_square').after.en = 'cos(0) + (3x − 2)(3x − 2) = 9x² − 12x + 4';
const badDisplayResult = resolve(badDisplay);
record('unsupported-mixed-display-is-rejected-and-not-rendered', badDisplayResult?.displayStatus === 'rejected_unassessed'
  && !badDisplayResult.correction.includes('cos(0)'), true, badDisplayResult);

const unsupportedSource = structuredClone(base);
unsupportedSource.problem_contract.mathematical_problem.relationships.find(item => item.id === 'second_square').input = 'cos(0) + (3*x-2)^2';
record('unsupported-complete-source-input-abstains', resolve(unsupportedSource), null);
const falseSource = structuredClone(base);
falseSource.problem_contract.mathematical_problem.relationships.find(item => item.id === 'second_square').output = '9*x^2+12*x+4';
record('false-source-pair-abstains', resolve(falseSource), null);

const duplicate = structuredClone(base);
duplicate.problem_contract.mathematical_problem.relationships.push({ ...duplicate.problem_contract.mathematical_problem.relationships.find(item => item.id === 'second_square'), id: 'duplicate-second-square' });
duplicate.problem_contract.transformations.items.push({ ...duplicate.problem_contract.transformations.items.find(item => item.id === 'second_square'), id: 'duplicate-second-square', relationship_id: 'duplicate-second-square' });
record('duplicate-topic-authority-abstains', resolve(duplicate), null);
record('noncurrent-scope-does-not-select-help', resolve(structuredClone(base), 'reported_noncurrent'), null);
record('stale-turn-binding-does-not-select-help', boundSemanticFactAssistance(base, interpretation(), {
  message, turn: 2, turnRequestId: requestId, activeStepId: 'expands_second_square', locale: 'en',
}), null);

const wholeMessage = 'I multiplied (4x−1)²(3x−2)² and got 144x⁴−264x³+169x²−44x+4. Is that the final expression?';
const wholeCandidates = assessSolutionRouteTurn(base, wholeMessage, [], 'en', turn).claims;
record('whole-problem-topic-does-not-disclose-local-answer', boundSemanticFactAssistance(base, interpretation('current_own', wholeMessage), {
  message: wholeMessage, turn, turnRequestId: requestId, contextualMathCandidates: wholeCandidates, locale: 'en',
}), null);

const multiTopic = 'I expanded (4x−1)² to 16x²−8x+1, and (3x−2)² to 9x²−12x+4. Can you help?';
record('multiple-current-math-topics-abstain', resolve(structuredClone(base), 'current_own', multiTopic), null);

const heldout = structuredClone(base);
const heldRelation = heldout.problem_contract.mathematical_problem.relationships.find(item => item.id === 'second_square');
heldRelation.input = '(5*y-3)^2'; heldRelation.output = '25*y^2-30*y+9'; heldRelation.variables = ['y'];
const heldTransform = heldout.problem_contract.transformations.items.find(item => item.id === 'second_square');
heldTransform.before = { en: '(5y − 3)²', fr: '(5y − 3)²' };
heldTransform.after = { en: '(5y − 3)(5y − 3) = 25y² − 30y + 9', fr: '(5y − 3)(5y − 3) = 25y² − 30y + 9' };
heldout.concepts.expands_second_square.evidence_validations[0].expected = '25*y^2-30*y+9';
const heldMessage = 'For the second square I got (5y − 3)(5y − 3) = 25y² + 30y + 9. Is the middle term’s sign right?';
const held = resolve(heldout, 'current_own', heldMessage);
record('heldout-different-variable-source-pair', held?.mathematicalFact === '(5*y-3)^2 = 25*y^2-30*y+9', true, held);

const mathCandidate = assessSolutionRouteTurn(base, message, [], 'en', turn);
record('learner-claim-assessment-remains-unknown', mathCandidate.claims.some(item => item.assessment === 'unknown'), true,
  mathCandidate.claims.map(item => ({ assessment: item.assessment, ownership: item.ownership, raw_span: item.raw_span })));

const files = ['lib/tutor-claim-guard.js', 'lib/session-orchestrator.js'];
const sha256 = async path => createHash('sha256').update(await readFile(root + path)).digest('hex');
const result = {
  requirement_id: 'R4-Q2-SEMANTIC-FACT-ASSISTANCE', attempt: 1,
  source_hashes: Object.fromEntries(await Promise.all(files.map(async path => [path, await sha256(path)]))),
  counts: { executed: records.length, passed: records.filter(item => item.pass).length, failed: records.filter(item => !item.pass).length },
  records, fake_provider_calls: 0, real_provider_calls: 0, external_calls: 0, cost_usd: 0,
};
await writeFile(new URL('./q2-semantic-fact-owner-controls-result.json', evidence), JSON.stringify(result, null, 2) + '\n');
console.log(JSON.stringify(result, null, 2));
