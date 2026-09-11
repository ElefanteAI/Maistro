import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRectangleWorkspace, rectangleModelError, renderWorkspaceResponse } from '../lib/rectangle-math-workspace.js';
import { compileCartridge } from '../lib/cartridge-compiler.js';
const cart=JSON.parse(fs.readFileSync('data/cartridges/sec3/s3q09_rectangle_area.json','utf8'));
const session={conceptStates:Object.fromEntries(Object.keys(cart.concepts).map(id=>[id,'LIT']))};
const before=JSON.stringify({cart,session});
const workspace=createRectangleWorkspace(cart,session);
assert.equal(workspace.known.parameter,'16/9');
const fraction=workspace.execute('fraction_addition');
assert.ok(fraction.calculations.includes('9=81/9'));
assert.ok(fraction.calculations.includes('64/9+9=64/9+81/9'));
assert.ok(workspace.execute('area_routes').calculations.includes('area: (80/9)*(145/9)'));
assert.ok(workspace.execute('area_value').calculations.includes('area=11600/81 ≈ 143.21'));
assert.equal(fraction.creates_learning_evidence,false);
const units=workspace.execute('fraction_units');
assert.match(units.explanation,/One whole contains 9 parts of size 1\/9/);
assert.ok(units.calculations.includes('9=(9)*(9/9)=81/9'));
assert.match(renderWorkspaceResponse(JSON.stringify({action:'fraction_units',question:'How can you now add the equal-sized parts?'}),workspace),/9=\(9\)\*\(9\/9\)=81\/9/);
for (const invalid of [
  {action:'fraction_units',question:'How do you use 9=9/9?'},
  {action:'fraction_units',question:'Nine becomes ninety-ninths. What follows?'},
  {action:'fraction_units',question:'What comes next?',parameter:'73/9'},
  {action:'replace_parameter',question:'What comes next?'},
]) assert.throws(()=>renderWorkspaceResponse(JSON.stringify(invalid),workspace));
assert.throws(()=>renderWorkspaceResponse('Free prose cannot bypass the action contract.',workspace));
assert.throws(()=>renderWorkspaceResponse(JSON.stringify({action:'area_value',question:'What comes next?'}),createRectangleWorkspace(cart,{conceptStates:{}})));
assert.equal(JSON.stringify({cart,session}),before);
const fresh=createRectangleWorkspace(cart,{conceptStates:{}});
assert.equal(fresh.known.parameter,null);
assert.throws(()=>fresh.execute('fraction_addition'));
assert.throws(()=>fresh.execute('area_value'));
assert.throws(()=>workspace.execute('replace_parameter_with_side'));
const variant=structuredClone(cart);
variant.question_id='held_out_rectangle';
variant.mathematical_model.variable='t';
variant.mathematical_model.side_coefficient=7;
variant.mathematical_model.area_coefficients=[21,28];
variant.mathematical_model.perimeter=27;
const other=createRectangleWorkspace(variant,session);
assert.throws(()=>compileCartridge(variant,{strict:false}), /evidence owner/, 'counterfactual coefficients must not silently disagree with unchanged authored evidence');
assert.equal(other.known.parameter,'19/20');
assert.ok(other.execute('fraction_addition').calculations.includes('4=80/20'));
assert.match(other.execute('fraction_units').explanation,/One whole contains 20 parts of size 1\/20/);
assert.ok(other.execute('fraction_units').calculations.includes('4=(4)*(20/20)=80/20'));
assert.ok(other.execute('area_routes').calculations.includes('area: (133/20)*(137/20)'));
assert.ok(other.execute('area_value').calculations.includes('area=18221/400 ≈ 45.55'));
const aligned=structuredClone(variant);
aligned.concepts.solves_for_x.evidence_validations[0].claims[0]={aliases:['t'],expected:19/20,tolerance:0.005};
Object.assign(aligned.concepts.finds_other_side.evidence_validations[0],{expected:'3t+4',variables:['t']});
Object.assign(aligned.concepts.sets_up_perimeter_equation.evidence_validations[0],{expected:'2(3t+4)+2(7t)=27',variables:['t']});
Object.assign(aligned.concepts.simplifies_perimeter_equation.evidence_validations[0],{expected:'20t+8=27',variables:['t']});
Object.assign(aligned.concepts.sets_up_area_substitution.evidence_validations[0],{expected:'18221/400',variables:['t']});
aligned.concepts.computes_numerical_area.numeric_validation.expected=18221/400;
assert.doesNotThrow(()=>compileCartridge(aligned,{strict:false}),'new coefficients with matching mathematical evidence require no engine edit');
const fractional=structuredClone(variant);
Object.assign(fractional.mathematical_model,{side_coefficient:6,area_coefficients:[15,20],perimeter:31});
assert.equal(createRectangleWorkspace(fractional,session).known.parameter,'73/51');
assert.ok(createRectangleWorkspace(fractional,session).execute('area_value').calculations.some(x=>x.startsWith('area=17155/289')));
for(const change of [m=>m.side_coefficient=0,m=>m.area_coefficients=[20],m=>m.kind='unknown',m=>m.concepts.area='missing',m=>m.extra='ignored']) {
 const invalid=structuredClone(cart);change(invalid.mathematical_model);
 assert.ok(rectangleModelError(invalid));assert.throws(()=>compileCartridge(invalid,{strict:false}));
}
assert.match(createRectangleWorkspace(cart,session,'fr').execute('fraction_addition').explanation,/dénominateur/);
console.log('PASS: source-bound rectangle relationships, exact fraction operations, alternate area routes, withheld answers, independent coefficients/symbols, compiler failures and unchanged evidence');
