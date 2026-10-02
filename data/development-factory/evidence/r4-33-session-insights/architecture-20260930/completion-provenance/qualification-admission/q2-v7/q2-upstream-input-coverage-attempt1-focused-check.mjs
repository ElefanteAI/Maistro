import assert from 'node:assert/strict';
import cart from '../../../../../../../../data/cartridges/sec3/s3q02_polynomial_expansion.json' with { type: 'json' };
import lesson from '../../../../../../../../data/benchmarks/lessons/s3q02_normal_2026-10-02T00-55-49-899Z.json' with { type: 'json' };
import { assessSolutionRouteTurn, assessSolutionCompletion } from '../../../../../../../../lib/solution-completion.js';
const p='144x^4-264x^3+169x^2-44x+4';
const results=[];
function run(name,fn){try{results.push({name,status:'PASS',value:fn()});}catch(e){results.push({name,status:'FAIL',error:e.message});}}
run('unknown_math_tail_without_comma_not_dropped',()=>{
 const m='The expanded result is '+p+' which is divided by mystery(x).';
 const a=assessSolutionRouteTurn(cart,m,[],'en',2);
 const c=a.claims.find(x=>x.ownership==='whole_result');
 assert.equal(c?.assessment,'unknown');assert.equal(Boolean(assessSolutionCompletion(cart,{history:[]},m,'en')),false);
 return {assessment:c?.assessment,raw:c?.raw_span};
});
run('unknown_math_tail_with_comma_not_dropped',()=>{
 const m='The expanded result is '+p+', which is divided by mystery(x).';
 const a=assessSolutionRouteTurn(cart,m,[],'en',2);
 const c=a.claims.find(x=>x.ownership==='whole_result');
 assert.equal(c?.assessment,'unknown');assert.equal(Boolean(assessSolutionCompletion(cart,{history:[]},m,'en')),false);
 return {assessment:c?.assessment,raw:c?.raw_span};
});
run('ordinary_option_boundary_remains_supported',()=>{
 const m=lesson.turns[1].submitted_message;
 const receipt=assessSolutionCompletion(cart,{history:[]},m,'en');
 assert.ok(receipt);return {route:receipt.route_id,turn:2};
});
run('unknown_call_tail_without_operation_is_preserved',()=>{
 const m='The expanded result is '+p+' which is mystery(foo).';
 const c=assessSolutionRouteTurn(cart,m,[],'en',2).claims.find(x=>x.ownership==='whole_result');
 assert.equal(c?.assessment,'unknown');return {assessment:c?.assessment,raw:c?.raw_span};
});
console.log(JSON.stringify({results,counts:{pass:results.filter(x=>x.status==='PASS').length,fail:results.filter(x=>x.status==='FAIL').length}},null,2));
if(results.some(x=>x.status!=='PASS'))process.exitCode=1;