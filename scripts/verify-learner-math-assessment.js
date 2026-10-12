import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {assessLearnerMathTurn} from '../lib/learner-math-assessment.js';

const cart=JSON.parse(await readFile(new URL('../data/cartridges/sec3/s3q02_polynomial_expansion.json',import.meta.url),'utf8'));
const route=cart.solution_routes.find(r=>r.id==='product_then_square');
const declaration={id:route.id,source_id:'solution_routes.'+route.id+'.source_expression',source_expression:route.source_expression,
  variables:route.variables,requirements:route.evidence_requirements};
const retained=JSON.parse(await readFile(new URL('../data/development-factory/evidence/r4-33-session-insights/attempt-2-20260930/escalation.json',import.meta.url),'utf8')).original_claim;
const source='(4x−1)²(3x−2)²', product='12x²−11x+2', correct='144x⁴−264x³+169x²−44x+4', wrong='144x⁴−264x³+169x²+44x+4';
const history=[{role:'assistant',content:'Problem: '+source}];
const assess=(message,decl=declaration,options={})=>assessLearnerMathTurn({message,declarations:[decl],history,turn:1,...options});
const errors=r=>r.claims.filter(c=>r.observed_errors.includes(c.id));
const one=r=>{assert.equal(errors(r).length,1); return errors(r)[0];};
const positive=r=>assert.ok(r.claims.some(c=>c.assessment==='validated' && c.ownership==='whole_result'),'must parse and validate source-owned meaning');
const unknown=r=>{assert.equal(r.observed_errors.length,0); assert.ok(r.claims.length,'negative must preserve parsed payload');};
const results=[];
function check(name,fn){try{fn();results.push({name,status:'PASS'});}catch(error){results.push({name,status:'FAIL',error:error.stack});}}
function frozen(v){if(v && typeof v==='object'){assert.ok(Object.isFrozen(v));Object.values(v).forEach(frozen);}}
check('exact retained original, product/source positives, one whole quartic, one component',()=>{
  const r=assess(retained),c=one(r);
  assert.equal(c.raw_span,wrong); assert.equal(retained.slice(c.raw_start,c.raw_end),wrong);
  assert.equal(c.role,'adopted');assert.equal(c.provenance,'independent');assert.equal(c.syntax,'supported');assert.equal(c.ownership,'whole_result');
  assert.deepEqual(c.witness,{variable_values:{x:1},claimed_value:97,source_value:9});
  assert.equal(c.antecedent_claim_ids.length,1);
  const antecedent=r.claims.find(p=>p.id===c.antecedent_claim_ids[0]);
  assert.equal(antecedent.raw_span,product);assert.equal(antecedent.assessment,'validated');assert.equal(antecedent.ownership,'intermediate');
  positive(r);assert.ok(r.claims.some(p=>p.ownership==='component'&&p.assessment==='unknown'));frozen(r);
});
check('false direct source equality',()=>assert.equal(one(assess(source+' = '+wrong+'.')).raw_span,wrong));
check('false reversed source equality',()=>assert.equal(one(assess(wrong+' = '+source+'.')).raw_span,wrong));
check('true source equality positive authority',()=>{const r=assess(source+' = '+correct+'.');unknown(r);positive(r);});
check('true reversed source equality',()=>positive(assess(correct+' = '+source+'.')));
check('valid intermediate equality',()=>{
  const r=assess('(4x−1)(3x−2) = '+product+'.');unknown(r);assert.ok(r.claims.some(c=>c.assessment==='validated'&&c.ownership==='intermediate'));
});
check('valid alternative factor grouping',()=>positive(assess('((4*x-1)*(3*x-2))^2 = '+correct+'.')));
check('valid intermediate then square operation',()=>{const r=assess('(4x−1)(3x−2)='+product+'. Squaring it gives '+correct+'.');positive(r);unknown(r);});
check('reversed valid product antecedent',()=>assert.equal(one(assess(product+'=(4x−1)(3x−2). Squaring it gives '+wrong+'.')).antecedent_claim_ids.length,1));
const heldout={id:'heldout_y',source_id:'fixture.source',source_expression:'(2y+3)^2*(y-4)^2',variables:['y'],requirements:[{required_form:'expanded'}]};
const ycorrect='4y^4-20y^3-23y^2+120y+144';
check('different givens positive exact polynomial',()=>{const r=assess(heldout.source_expression+' = '+ycorrect+'.',heldout);positive(r);unknown(r);});
check('different givens genuine contradiction',()=>assert.deepEqual(one(assess(heldout.source_expression+' = 4y^4+20y^3-23y^2+120y+144.',heldout)).witness,{variable_values:{y:1},claimed_value:265,source_value:225}));
check('different givens product operation transfer',()=>positive(assess('(2y+3)(y-4)=2y^2-5y-12. Squaring it gives '+ycorrect+'.',heldout)));
check('brackets unicode operators and powers',()=>positive(assess('[4x−1]²×[3x−2]² = '+correct+'.')));
check('decimal points stay within frames',()=>{
  const d={id:'decimal',source_expression:'(0.5x+1)^2',variables:['x']};
  positive(assess('The given expression is (0.5x+1)^2. Expanding it gives 0.25x^2+x+1.',d));
});
check('French comma decimal preserved',()=>{
  const d={id:'decimal_fr',source_expression:'(0.5x+1)^2',variables:['x']};
  positive(assess('(0,5x+1)^2 = 0,25x^2+x+1.',d,{locale:'fr'}));
});
check('constant division exact identity',()=>{
  const d={id:'fraction',source_expression:'(x/2+1)^2',variables:['x']};
  positive(assess('(x/2+1)^2 = x^2/4+x+1.',d));
});
check('component polynomial is never whole result',()=>{const r=assess('I get +44x for the x term.');unknown(r);assert.ok(r.claims.some(c=>c.ownership==='component'));});
check('quoted false equality reference',()=>{const r=assess('“'+source+' = '+wrong+'.”');unknown(r);assert.ok(r.claims.every(c=>c.role==='reference'));});
check('hypothetical false equality proposed',()=>unknown(assess('If '+source+' = '+wrong+', what follows?')));
check('question false equality proposed',()=>unknown(assess('Is '+source+' = '+wrong+'?')));
check('negated false equality retracted',()=>unknown(assess('It is not true that '+source+' = '+wrong+'.')));
check('separate rejected sentence does not erase adopted work',()=>assert.equal(errors(assess('I did not use that method. '+source+' = '+wrong+'.')).length,1));
const unequal={id:'unequal',source_expression:'(4x-1)^2*(3x-2)^3',variables:['x']};
check('unequal exponents true reasoning',()=>positive(assess(unequal.source_expression+' = (12x^2-11x+2)^2*(3x-2).',unequal)));
check('unequal exponents invalid reasoning source owned',()=>one(assess(unequal.source_expression+' = (12x^2-11x+2)^2.',unequal)));
check('unequal exponents unowned square operation',()=>unknown(assess('(4x-1)(3x-2)=12x^2-11x+2. Squaring it gives (12x^2-11x+2)^2.',unequal)));
check('ambiguous equivalent operand entities unowned',()=>unknown(assess('The product is '+product+'. The other product is (4x-1)(3x-2). Squaring it gives '+wrong+'.')));
check('later operand cannot bind earlier operation',()=>unknown(assess('Squaring it gives '+wrong+'. The product is '+product+'.')));
check('bare quartic has no ownership',()=>unknown(assess('I get '+wrong+'.')));
check('prose before parentheses preserves exact assertion',()=>one(assess('My calculation is '+source+' = '+wrong+'.')));
check('spaced unsupported call cannot become a copular payload',()=>{const r=assess(source+' = foobar ('+wrong+').');unknown(r);assert.ok(r.claims.some(c=>c.syntax==='unsupported'&&c.raw_span.includes('foobar (')));});
check('attached period foreign tail retained',()=>{const r=assess(source+' = '+wrong+'.foreignTail.');unknown(r);assert.ok(r.claims.some(c=>c.syntax==='unsupported'&&c.raw_span.endsWith('.foreignTail')));});
check('locative adverb only trims complete trailing prose',()=>{one(assess(source+' = '+wrong+' here.'));const r=assess(source+' = '+wrong+' here + z.');unknown(r);assert.ok(r.claims.some(c=>c.raw_span.endsWith('here + z')&&c.syntax==='unsupported'));});
check('coordinated conditional scope remains proposed',()=>{const r=assess('If '+source+' = '+wrong+', and '+source+' = '+wrong+'.');unknown(r);assert.ok(r.claims.every(c=>c.role==='proposed'));});
check('coordinated reference scope remains reference',()=>{const r=assess('“'+source+' = '+wrong+'”, so '+source+' = '+wrong+'.');unknown(r);assert.ok(r.claims.every(c=>c.role==='reference'));});
check('independent later sentence escapes conditional scope',()=>one(assess('If '+source+' = '+wrong+', and '+source+' = '+wrong+'. '+source+' = '+wrong+'.')));
check('unsupported attached factorial retained',()=>{const r=assess(source+' = '+wrong+'!');unknown(r);assert.ok(r.claims.some(c=>c.raw_span.endsWith('!')&&c.syntax==='unsupported'));});
for(const [name,text,fragment] of [
 ['unknown function','foobar(x) + 3 = 8.','foobar(x) + 3'],
 ['unknown function RHS',source+' = 144x⁴+foobar(x)+4.','foobar(x)'],
 ['unsupported given assignment','The given expression is mystery(x) + 2.','mystery(x) + 2'],
 ['foreign variable tail',source+' = '+wrong+'+z.','+z'],
 ['unknown identifier tail',source+' = '+wrong+' foreignTail.','foreignTail'],
 ['unsupported operator tail',source+' = '+wrong+'%2.','%2'],
 ['unknown function after prose','There is prose before parentheses (4x−1), with unsupportedTail(x) after it.','unsupportedTail(x)'],
 ['unsupported operation result','(4x-1)(3x-2)='+product+'. Squaring it gives foobar(x)+4.','foobar(x)+4'],
])check(name,()=>{const r=assess(text);unknown(r);assert.ok(r.claims.some(c=>c.syntax==='unsupported'&&c.raw_span.includes(fragment)),'full unsupported payload retained');});
check('unsupported source stays unknown',()=>{
  const r=assess('mystery(x) = '+wrong+'.',{id:'unknown_source',source_expression:'mystery(x)',variables:['x']});unknown(r);assert.ok(r.claims.every(c=>c.assessment==='unknown'));
});
check('copied source usable operand for independent expansion',()=>one(assess('The given expression is '+source+'. Expanding it gives '+wrong+'.')));
check('copied result excludes independent error',()=>{
  const r=assess(source+' = '+wrong+'.',declaration,{history:[...history,{role:'assistant',content:wrong}]});unknown(r);assert.ok(r.claims.some(c=>c.provenance==='tutor_supplied'));
});
check('equivalent notation copied result excluded',()=>{
  const tutor=wrong.replace(/(\d)x/gu,'$1*x').replace(/⁴/gu,'^4').replace(/³/gu,'^3').replace(/²/gu,'^2');
  const r=assess(source+' = ('+wrong+').',declaration,{history:[...history,{role:'assistant',content:tutor}]});unknown(r);assert.ok(r.claims.some(c=>c.provenance==='tutor_supplied'));
});
check('independent new factor to expansion stays eligible',()=>{
  const r=assess(source+' = '+correct+'.',declaration,{history:[...history,{role:'assistant',content:source}]});positive(r);assert.ok(r.claims.some(c=>c.ownership==='whole_result'&&c.provenance==='independent'));
});
check('sample agreement cannot provide positive ownership',()=>{
  const decoy=correct+'+(x-2)(x-3)(x-5)(x-7)';
  const r=assess(decoy+' = '+wrong+'.');unknown(r);assert.ok(r.claims.every(c=>c.assessment!=='validated'));
});
check('sample agreement never proves intermediate antecedent',()=>{
  const r=assess('(4x-1)(3x-2) = '+product+'+(x-2)(x-3)(x-5)(x-7). Squaring it gives '+wrong+'.');unknown(r);
  assert.ok(r.claims.every(c=>c.assessment!=='validated'));
});
check('complete equality counterexample computed beyond old positive samples',()=>one(assess(source+' = '+correct+'+(x-2)(x-3)(x-5)(x-7).')));
check('offsets unchanged after unicode prose',()=>{
  const message='Voilà! '+source+' = '+wrong+'.';const c=one(assess(message));assert.equal(message.slice(c.raw_start,c.raw_end),wrong);
});
check('identity binds turn, source and immutable tree',()=>{
  const a=one(assess(source+' = '+wrong+'.')),b=one(assess(source+' = '+wrong+'.',declaration,{turn:2}));
  assert.notEqual(a.id,b.id);
  const changed={...declaration,source_expression:declaration.source_expression+'+1'};
  const r=assess(changed.source_expression+' = '+wrong+'.',changed);const c=one(r);assert.notEqual(a.source_sha256,c.source_sha256);frozen(r);
  const unowned=assess(source+' = '+wrong+'.',changed);unknown(unowned);
});
console.log(JSON.stringify({verifier:'learner-math-assessment-sol-integration',cases:results.length,status:results.every(r=>r.status==='PASS')?'PASS':'FAIL',results},null,2));
assert.ok(results.every(r=>r.status==='PASS'),'Complete math stopping matrix failed; see all case results above.');
