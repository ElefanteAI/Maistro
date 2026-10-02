import assert from 'node:assert/strict';
import fs from 'node:fs';
import { assessSolutionCompletion, assessSolutionRouteTurn } from '../../../../../../../../lib/solution-completion.js';
import { assessLearnerMathTurn } from '../../../../../../../../lib/learner-math-assessment.js';
import { buildMathClaimView } from '../../../../../../../../lib/math-claim-view.js';

const cart=JSON.parse(fs.readFileSync('data/cartridges/sec3/s3q02_polynomial_expansion.json','utf8'));
const run=JSON.parse(fs.readFileSync('data/benchmarks/lessons/s3q02_normal_2026-10-02T00-55-49-899Z.json','utf8'));
const route=cart.solution_routes[0];
const declare=(source,variables=['x'],id='transfer')=>[{...route,id,source_expression:source,variables,source_sha256:'a'.repeat(64),result_scope:'complete_solution'}];
const message=(text,overrides={})=>assessLearnerMathTurn({message:text,history:[],locale:'en',turn:7,declarations:declare(route.source_expression,route.variables),...overrides});

const heldOut={...route,source_expression:'(3y-2)^2',variables:['y'],source_sha256:'b'.repeat(64),id:'heldout-y'};
const heldOutAssessment=assessLearnerMathTurn({message:'9y^2-12y+4 = (3y-2)^2.',turn:3,declarations:[heldOut]});
assert.equal(heldOutAssessment.claims.at(-1)?.assessment,'validated');
assert.equal(heldOutAssessment.claims.at(-1)?.math_view?.normalized_expression,'9y^2-12y+4');

const alternative=message('The original expression is (12x^2-11x+2)^2.');
assert.equal(alternative.claims.at(-1)?.assessment,'validated');
const intermediate=message('A first intermediate is 12x^2-11x+2.');
assert.notEqual(intermediate.claims.at(-1)?.result_scope,'complete_solution');

const quoted=message('The answer is "144x^4-264x^3+169x^2-44x+4".');
const hypothetical=message('If the result were 144x^4-264x^3+169x^2-44x+4, it would be correct.');
const planned=message('I plan to expand to 144x^4-264x^3+169x^2-44x+4.');
assert.ok(quoted.claims.every(claim=>claim.role==='reference'||claim.assessment==='unknown'));
assert.ok(hypothetical.claims.every(claim=>claim.role==='proposed'||claim.assessment==='unknown'));
assert.ok(planned.claims.every(claim=>claim.assessment==='unknown'));

const unequal=message('The final result is 144x^4-264x^3+169x^2-44x+5.');
assert.ok(unequal.claims.some(claim=>claim.assessment==='contradicted'));
const unknowns=['Mystery( x ) + 1','mystery (x) + 1','x^2 + 1!','x^2 + 1 foo (x)','x^2 + 1 tail^','(x+1))^2'];
const unknownViews=unknowns.map(raw=>buildMathClaimView({raw,frame:{start:0,end:raw.length},span:{start:0,end:raw.length},variables:['x']}));
assert.ok(unknownViews.every(view=>!view.complete));

const actualT2=run.turns[1].submitted_message;
const correct='My final result is 144x^4-264x^3+169x^2-44x+4. This matches option B.';
const wrong='My final result is 144x^4-264x^3+169x^2-44x+5. This matches option B.';
const baseHistory=run.messages.slice(0,3).map(item=>({role:item.role==='learner'?'user':'assistant',content:item.content}));
const state={history:baseHistory,conceptStates:run.turns[1].state_before.concept_states,litCount:run.turns[1].state_before.lit_count,totalConcepts:run.turns[1].state_before.total_concepts};
const correctThenWrong=assessSolutionCompletion(cart,{...state,history:[...baseHistory,{role:'user',content:correct}]},wrong,'en');
const wrongThenCorrect=assessSolutionCompletion(cart,{...state,history:[...baseHistory,{role:'user',content:wrong}]},correct,'en');
assert.equal(correctThenWrong,null);assert.equal(wrongThenCorrect?.route_id,'verified_expansion');
const claim=assessSolutionRouteTurn(cart,actualT2,baseHistory,'en',2).claims.find(item=>item.ownership==='whole_result');
assert.ok(claim?.id&&claim?.source_id&&claim?.source_sha256&&claim?.raw_span&&claim?.raw_start<claim.raw_end);
assert.doesNotThrow(()=>JSON.stringify(claim.math_view));
assert.ok(Object.isFrozen(claim.math_view)&&Object.isFrozen(claim.math_view.variables)&&Object.isFrozen(claim.math_view.framing_ranges));

console.log(JSON.stringify({schema:'q2-lossless-claim-view-attempt2-transfer-check-v1',session_id:run.session_id,
  controls:{heldout_y_and_givens:'PASS',alternative_and_intermediate:'PASS',quoted:'PASS',hypothetical:'PASS',planned:'PASS',unequal_exponent:'PASS',unknown_calls_tails_and_grouping:'PASS',correct_then_wrong_receipt_suppressed:'PASS',wrong_then_correct_receipt:'PASS',raw_identity_and_deep_freeze:'PASS'},
  history_control_source_sha256:claim.source_sha256,history_control_raw_span:claim.raw_span,unused_actual_t2_digest:actualT2.length,
  provider_calls:0,limitation:'Synthetic deterministic transfer cases; retained existing fixture verifier failures remain baseline-only.'},null,2));
