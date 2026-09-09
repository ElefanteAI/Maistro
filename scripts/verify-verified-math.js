import assert from 'node:assert/strict';
import { discoverCartridgeEntries } from '../lib/cartridge-discovery.js';
import { buildMathReference, renderVerifiedMath } from '../lib/verified-math.js';

const ref = { variables: { x: 16 / 9 }, sources: [
  { id: 'r0', expression: '4*x+9' },
  { id: 'r1', expression: '5*x' },
] };
const render = value => renderVerifiedMath(JSON.stringify(value), ref);
let checks = 0;
const ok = value => { checks++; assert.equal(render(value).ok, true, JSON.stringify(value)); };
const bad = value => { checks++; assert.equal(render(value).ok, false, JSON.stringify(value)); };

ok({ reply: 'Calculate [[a]].', math: [{ id: 'a', source: 'r0', form: 'value' }] });
ok({ reply: 'One equivalent form is [[a]].', math: [{ id: 'a', source: 'r0', form: 'steps', steps: ['4*x + 9'] }] });
ok({ reply: 'Keep this idea in mind.', math: [] });
ok({ reply: 'What is the next step?', math: [] });
bad({ reply: 'Calculate [[a]] and 73/9.', math: [{ id: 'a', source: 'r0', form: 'value' }] });
bad({ reply: 'Calculate [[a]].', math: [{ id: 'a', source: 'r0', form: 'steps', steps: ['64/9 + 9 = 73/9'] }] });
bad({ reply: 'Calculate [[a]].', math: [{ id: 'a', source: 'r0', form: 'value', steps: ['4*x + 9 = 73/9'] }] });
bad({ reply: 'Calculate [[a]].', math: [{ id: 'a', source: 'r0', form: 'expression', steps: ['process.exit()'] }] });
bad({ reply: 'Calculate [[a]].', math: [{ id: 'a', source: 'missing', form: 'expression' }] });
bad({ reply: 'Calculate [[a]].', math: [{ id: 'a', source: 'r0', form: 'expression' }, { id: 'b', source: 'r0', form: 'expression' }] });
bad({ reply: 'Calculate [[a]].', math: [{ id: 'a', source: 'r0', form: 'expression', steps: ['4*x + 8'] }] });
bad({ reply: 'Calculate [[a]].', math: [{ id: 'a', source: 'r0', form: 'value', steps: ['1/0'] }] });
bad({ reply: 'Calculate [[a]].', math: [{ id: 'a', source: 'r0', form: 'steps', steps: ['64/9 + 9', '73/9'] }] });
ok({ reply: 'The exact result is [[a]].', math: [{ id: 'a', source: 'r0', form: 'steps', steps: ['64/9 + 9', '145/9'] }] });
ok({ reply: 'The decimal result is [[a]].', math: [{ id: 'a', source: 'r1', form: 'value' }] });
assert.equal(render({ reply: 'The result is [[a]].', math: [{ id: 'a', source: 'r0', form: 'value' }] }).reply, 'The result is 16.1111111111.'); checks++;
bad({ reply: 'The result is [[a]] and [[b]].', math: [{ id: 'a', source: 'r0', form: 'value' }] });
const unknownRef = { variables: {}, sources: [{ id: 'u', expression: 'y+1' }] };
checks++; assert.equal(renderVerifiedMath(JSON.stringify({ reply: 'Value [[a]].', math: [{ id: 'a', source: 'u', form: 'value' }] }), unknownRef).ok, false);
const unsetRef = { variables: {}, sources: [{ id: 'u', expression: 'x+1' }] };
checks++; assert.equal(renderVerifiedMath(JSON.stringify({ reply: 'Value [[a]].', math: [{ id: 'a', source: 'u', form: 'value' }] }), unsetRef).ok, false);

const s3q09 = discoverCartridgeEntries().find(entry => entry.cartridge?.question_id === 's3q09')?.cartridge;
assert.ok(s3q09, 'real s3q09 cartridge is discoverable');
const session = { conceptStates: Object.fromEntries(Object.keys(s3q09.concepts || {}).map(id => [id, 'LIT'])) };
const active = 'computes_numerical_area';
const before = JSON.stringify(session);
const realReference = buildMathReference(s3q09, session, active, 'en');
checks++; assert.ok(Array.isArray(realReference.sources) && realReference.sources.length > 0);
checks++; assert.equal(JSON.stringify(session), before, 'reference construction is read-only');

// Known boundary diagnostics: the old plain-text guard accepts prose carrying
// guessed operands; verified delivery must require slots for every number.
checks++; assert.equal(render({ reply: 'Multiply 5 by 16/9, then calculate (80/9) × (73/9)?', math: [] }).ok, false);

console.log(`verified math regression: ${checks} checks passed; real s3q09 reference is read-only`);
