import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { compileCartridge } from '../../../../../../../../lib/cartridge-compiler.js';
import { evaluateTutorClaims } from '../../../../../../../../lib/tutor-claim-guard.js';

const baseUrl=new URL('.',import.meta.url), path=name=>new URL(name,baseUrl);
const native=JSON.parse(await readFile(path('q2-t3-frozen-native-journey-result.json'),'utf8'));
const raw=JSON.parse(await readFile(new URL('../../../../../../../../data/cartridges/sec3/s3q02_polynomial_expansion.json',import.meta.url),'utf8'));
const cart=compileCartridge(raw,{source:'retained-q2'});
const result={requirement_id:'R4-Q2-CONTRACT-RESULT-PERMISSION',checks:[],mock_calls:0,provider_calls:0,external_calls:0,cost_usd:0};
const check=(name,fn)=>{fn();result.checks.push({name,pass:true});};
const session={history:[],solutionCompletion:null};
const checkGuard=(text,ownerCart=cart,state=session)=>evaluateTutorClaims(text,{cart:ownerCart,activeStepId:'collects_like_terms',session:state,studentMessage:'Could you check this step?',locale:'en'});
const route=cart.solution_routes.find(item=>item.proof_contract==='expanded_result_and_choice');
const expected=cart.problem_contract.mathematical_problem.expanded_result;
const uncombined='144x^4-192x^3-72x^3+64x^2+96x^2+9x^2-32x-12x+4';
const square='9*x^2-12*x+4';
const source='(4x-1)^2*(3x-2)^2';
check('complete_expected_result_is_blocked_without_accepted_current_proof',()=>{
 assert.ok(checkGuard(expected).failures.some(x=>x.code==='unsubmitted_complete_solution_result'));
});
check('uncombined_complete_expansion_is_blocked',()=>{
 assert.ok(checkGuard(uncombined).failures.some(x=>x.code==='unsubmitted_complete_solution_result'));
});
check('visible_quoted_and_negated_mentions_are_still_blocked',()=>{
 for(const text of [`The result is "${expected}".`,`It is not ${expected}.`,`Ce n’est pas ${expected}.`])
  assert.ok(checkGuard(text).failures.some(x=>x.code==='unsubmitted_complete_solution_result'),text);
});
check('factored_original_and_partial_square_help_remain_allowed_by_new_rule',()=>{
 for(const text of [source,square,'16*x^2-8*x+1'])
  assert.ok(!checkGuard(text).failures.some(x=>x.code==='unsubmitted_complete_solution_result'),text);
});
check('different_givens_complete_result_is_not_authorized',()=>{
 const changed=structuredClone(cart); changed.problem_contract.mathematical_problem.expanded_result='144*y^4-264*y^3+169*y^2-44*y+4';
 const res=checkGuard('144y^4-264y^3+169y^2-44y+4',changed);
 assert.ok(!res.failures.some(x=>x.code==='unsubmitted_complete_solution_result'));
});
check('only_valid_current_route_proof_allows_result_discussion',()=>{
 const saved=native.pre_restart_private_snapshot;
 const accepted={history:structuredClone(saved.resume_state.history),solutionCompletion:structuredClone(saved.solution_completion),
  solutionCompletionProvenance:structuredClone(saved.solution_completion?.provenance)};
 assert.ok(!checkGuard(expected,cart,accepted).failures.some(x=>x.code==='unsubmitted_complete_solution_result'));
 const stale={...accepted,solutionCompletion:{...accepted.solutionCompletion,proof_sha256:'0'.repeat(64)}};
 assert.ok(checkGuard(expected,cart,stale).failures.some(x=>x.code==='unsubmitted_complete_solution_result'));
});
check('source_role_conflict_does_not_create_permission_or_fragment_match',()=>{
 const conflict=structuredClone(cart); conflict.solution_routes.find(r=>r.id===route.id).relationships=[];
 assert.ok(!checkGuard(expected,conflict).failures.some(x=>x.code==='unsubmitted_complete_solution_result'));
});
const root=new URL('../../../../../../../../',import.meta.url);
result.source_sha256=await createHash('sha256').update(await readFile(new URL('lib/tutor-claim-guard.js',root))).digest('hex');
result.native_identity={session_id:native.session_id,runtime_sha256:native.runtime_sha256,expected_result:expected,route_id:route.id};
await writeFile(path('q2-help-permission-guard-controls-result.json'),JSON.stringify(result,null,2)+'\n');
console.log(JSON.stringify(result,null,2));
