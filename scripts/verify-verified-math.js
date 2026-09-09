import assert from 'node:assert/strict';
import { discoverCartridgeEntries } from '../lib/cartridge-discovery.js';
import { buildMathReference, validateNaturalMath, verifiedMathPrompt } from '../lib/verified-math.js';
import { hasFalseArithmetic } from '../lib/tutor-math-guard.js';
import { evaluateMathExpression } from '../lib/algebraic-equivalence.js';

const cart = discoverCartridgeEntries().find(x => x.cartridge.question_id === 's3q09').cartridge;
const session = { conceptStates: Object.fromEntries(Object.keys(cart.concepts).map(id => [id, 'LIT'])) };
const before = JSON.stringify(session);
const reference = buildMathReference(cart, session, 'computes_numerical_area');
let checks = 0;
const check = (text, expected, ref = reference) => {
  checks++;
  assert.equal(validateNaturalMath(text, ref).ok && !hasFalseArithmetic(text), expected, text);
};
for (const text of [
  'What is 16.11 times 8.333?',
  'I meant the side length (5 times 16/9, which is about 8.33). What is the product?',
  'Multiply 5 by 16/9, then multiply that result by 4x + 9. What do you get when you calculate (80/9) × (73/9)?',
  '4(16/9)+9 = 64/9+9 = 73/9',
  '2(3+4) = 2*3+4 = 10', '2+3*4 = 20', '-(8-3)=5',
  '4(16/9)+9 = 145/9. The other side is 8.333.',
]) check(text, false);
for (const text of [
  '5 times 16/9 is about 8.89. What is the other side?',
  'The side is 145/9. What is (80/9)*(145/9)?',
  '4(16/9)+9 = 64/9+9 = 145/9',
  'The area is approximately 143. What method did you use?',
  'Area measures the space inside; perimeter measures the distance around. Which side length is given?',
  'The value is 8.89, not 8.333. Which lengths must we multiply?',
]) check(text, true);
check('Write the result as one fraction, then explain your method.', true);
check('16/9+81/9 = 97/9', true, { variables: {}, sources: [{ expression: '16/9+81/9' }] });
check('When you add a whole number like 9 to a fraction, you must convert the whole number into a fraction with the same denominator before combining them. For example, 9 becomes 81/9, so 16/9 + 81/9 = 97/9. What is the sum of 16/9 and 9?', true);
const shorthandCart = { concepts: { active: { evidence_validations: [
  { type: 'expression_equivalence', expected: '20x^2/5x+45x/5x' },
  { type: 'quantity_claims', claims: [{ aliases: ['x'], expected: 2 }] },
] } } };
const shorthandRef = buildMathReference(shorthandCart, { conceptStates: { active: 'LIT' } }, 'active');
checks++; assert.ok(!shorthandRef.sources.some(source => source.expression.includes('/5x')));
const explicitCart = structuredClone(shorthandCart);
explicitCart.concepts.active.evidence_validations[0].expected = '(20x^2)/(5x)+(45x)/(5x)';
const explicitRef = buildMathReference(explicitCart, { conceptStates: { active: 'LIT' } }, 'active');
checks++; assert.ok(explicitRef.sources.some(source => source.expression === '(20x^2)/(5x)+(45x)/(5x)'));
const variableRef = buildMathReference({ problem_text: { en: 'x = 2.' }, concepts: { active: { evidence_validations: [{ type: 'quantity_claims', claims: [{ aliases: ['x'], expected: 2 }] }] } } }, { conceptStates: { active: 'LIT' } }, 'active');
checks++; assert.equal(variableRef.variables.x, 2);
const conflictCart = { problem_text: { en: 'A rectangle.' }, concepts: {
  first: { evidence_validations: [{ type: 'quantity_claims', claims: [{ aliases: ['x'], expected: 16 / 9 }] }] },
  second: { evidence_validations: [{ type: 'quantity_claims', claims: [{ aliases: ['x'], expected: 8.333 }] }] },
} };
const conflictRef = buildMathReference(conflictCart, { conceptStates: { first: 'LIT', second: 'LIT' } }, 'second');
checks++; assert.equal(Object.hasOwn(conflictRef.variables, 'x'), false);
for (const [expression, value] of [['7*(13/11)-2', 69/11], ['3*(5/8)+4', 47/8], ['2*(3+4)', 14], ['2+3*4',14], ['-(8-3)',-5]]) {
  checks++; assert.ok(Math.abs(evaluateMathExpression(expression)-value) < 1e-10);
  const ref = { variables:{}, sources:[{expression}, {expression:String(value)}] };
  check(`The calculated value is ${value}.`, true, ref);
  check(`The calculated value is ${value+0.5}.`, false, ref);
}
for (const expression of ['1/0', 'process.exit()', 'x+1', '2;3']) { checks++; assert.throws(()=>evaluateMathExpression(expression)); }
checks++; assert.equal(JSON.stringify(session), before);
checks++; assert.equal(reference.variables.x,16/9);
checks++; assert.match(verifiedMathPrompt(reference), /5x = 8\.88888888889/);
console.log(`PASS: ${checks} mathematical calculation/provenance checks; independent numbers, original failure classes and unchanged evidence`);
