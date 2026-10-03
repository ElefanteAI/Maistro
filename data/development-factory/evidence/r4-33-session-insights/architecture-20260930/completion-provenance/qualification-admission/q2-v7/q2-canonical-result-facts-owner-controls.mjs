import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { compileCartridge } from '../../../../../../../../lib/cartridge-compiler.js';
import { assessSolutionCompletion, createSolutionCompletionProvenance, acceptedAlgebraicResultFacts } from '../../../../../../../../lib/solution-completion.js';
import { buildTutorDebrief } from '../../../../../../../../lib/session-analytics.js';

const baseUrl = new URL('.', import.meta.url);
const path = name => new URL(name, baseUrl);
const actual = JSON.parse(await readFile(path('q2-t3-frozen-native-journey-result.json'), 'utf8'));
const rawCart = JSON.parse(await readFile(new URL('../../../../../../../../data/cartridges/sec3/s3q02_polynomial_expansion.json', import.meta.url), 'utf8'));
const cart = compileCartridge(rawCart, { source: 'retained-actual-q2' });
const result = { requirement_id:'R4-Q2-ALGEBRAIC-RESULT-PROJECTION', controls:[], provider_calls:0, mock_calls:0, external_calls:0, cost_usd:0 };
const check = (name, fn) => { fn(); result.controls.push({name,pass:true}); };
function sessionFrom(snapshot) {
  return { history:structuredClone(snapshot.resume_state.history), solutionCompletion:structuredClone(snapshot.solution_completion),
    solutionCompletionProvenance:structuredClone(snapshot.solution_completion?.provenance), analytics:{events:structuredClone(snapshot.events)},
    conceptStates:structuredClone(snapshot.concept_states), litCount:snapshot.mastery_summary?.lit||0,
    totalConcepts:snapshot.mastery_summary?.total||0, openConcernPending:snapshot.open_concern_pending };
}
const pre = sessionFrom(actual.pre_restart_private_snapshot);
const expected = '144*x^4-264*x^3+169*x^2-44*x+4';
const debrief = (session, ownerCart=cart) => buildTutorDebrief(session, ownerCart, 'en');
check('saved_snapshot_projects_two_exact_source_facts',()=>{
  const rows=debrief(pre).verified_solution_results;
  assert.deepEqual(rows.map(row=>row.role),['source_result','choice_match']);
  assert.deepEqual(rows.map(row=>row.turn),[7,7]);
  assert.deepEqual(rows.map(row=>row.result_origin),['assisted','assisted']);
  assert.deepEqual(rows.map(row=>row.value),[expected,expected]);
  assert.equal(rows[1].choice_id,'B');
  assert.equal(rows[0].accepted_at,'2026-10-03T05:28:27.771Z');
});
check('fresh_accepted_live_witness_canonicalizes_to_same_facts',()=>{
  const live=structuredClone(pre);
  const finalTurn=live.history.filter(item=>item.role==='user').at(-1)?.content||'';
  live.history=live.history.slice(0,-2);
  const receipt=assessSolutionCompletion(cart,live,finalTurn);
  assert.ok(receipt?.witnesses?.length===1);
  live.solutionCompletionProvenance=createSolutionCompletionProvenance(receipt,7,'2026-10-03T05:28:27.771Z');
  live.solutionCompletion=receipt;
  live.history.push({role:'user',content:finalTurn,turn:7});
  assert.deepEqual(debrief(live).verified_solution_results,debrief(pre).verified_solution_results);
  assert.deepEqual(acceptedAlgebraicResultFacts(cart,live,'en'),debrief(live).verified_solution_results);
});
check('whole_display_wrong_or_unrelated_prefix_is_rejected',()=>{
  for (const display of ['cos(0)+144x^4-264x^3+169x^2-44x+4','sin(0)+144x^4-264x^3+169x^2-44x+4','ω+144x^4-264x^3+169x^2-44x+4','144x^4-264x^3+169x^2-44x+5']) {
    const changed=structuredClone(cart); changed.problem_contract.mathematical_problem.choices.find(x=>x.id==='B').display.en=display;
    assert.deepEqual(debrief(pre,changed).verified_solution_results,[]);
  }
});
check('absent_display_uses_only_verified_typed_expression',()=>{
  const changed=structuredClone(cart); const choice=changed.problem_contract.mathematical_problem.choices.find(x=>x.id==='B');
  choice.display=null;
  assert.deepEqual(debrief(pre,changed).verified_solution_results.map(row=>row.value),[choice.expression,choice.expression]);
});
check('unsupported_or_ambiguous_source_relation_emits_no_facts',()=>{
  const changed=structuredClone(cart); changed.solution_routes[0].relationships.push(structuredClone(changed.solution_routes[0].relationships.find(x=>x.role==='source_result')));
  assert.deepEqual(debrief(pre,changed).verified_solution_results,[]);
  const corrupt=structuredClone(cart); corrupt.solution_routes[0].relationships.find(x=>x.role==='source_result').output += '+1';
  assert.deepEqual(debrief(pre,corrupt).verified_solution_results,[]);
});
check('invalid_or_missing_completion_proof_emits_no_facts',()=>{
  assert.deepEqual(debrief({...pre,solutionCompletion:null,solutionCompletionProvenance:null}).verified_solution_results,[]);
  const changed={...pre,solutionCompletion:{...pre.solutionCompletion,proof_sha256:'0'.repeat(64)}};
  assert.deepEqual(debrief(changed).verified_solution_results,[]);
});
check('graph_and_method_evidence_are_not_inflated',()=>{
  const info=debrief(pre);
  assert.equal(info.graph_progress.length,2);
  assert.equal(info.demonstrated.length,0);
  assert.equal(info.unassessed.length,5);
});
check('producer_is_read_only',()=>{
  const before=JSON.stringify(pre); acceptedAlgebraicResultFacts(cart,pre,'en');
  assert.equal(JSON.stringify(pre),before);
});
const repo = new URL('../../../../../../../../', import.meta.url);
const hash = async file => createHash('sha256').update(await readFile(new URL(file,repo))).digest('hex');
result.source_sha256={
  'lib/solution-completion.js':await hash('lib/solution-completion.js'),
  'lib/session-analytics.js':await hash('lib/session-analytics.js'),
};
result.native_identity={session_id:actual.session_id,runtime_sha256:actual.runtime_sha256,source_commit:actual.source_commit,
  original_turn:7,accepted_at:'2026-10-03T05:28:27.771Z',proof_sha256:'88feed1affe8dcaa7c4a78c5d5f6d0f26f01c445ac9bef472e35ad056e18e2cc'};
await writeFile(path('q2-canonical-result-facts-owner-controls-result.json'),JSON.stringify(result,null,2)+'\n');
console.log(JSON.stringify(result,null,2));
