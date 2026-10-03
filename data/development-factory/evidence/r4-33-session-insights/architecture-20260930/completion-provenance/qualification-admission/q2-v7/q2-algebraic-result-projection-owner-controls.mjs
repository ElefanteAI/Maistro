import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { compileCartridge } from '../../../../../../../../lib/cartridge-compiler.js';
import { buildTutorDebrief } from '../../../../../../../../lib/session-analytics.js';

const baseUrl = new URL('.', import.meta.url);
const evidencePath = name => new URL(name, baseUrl);
const files = ['q2-t3-frozen-native-journey-result.json'];
const actual = JSON.parse(await readFile(evidencePath(files[0]), 'utf8'));
const rawCart = JSON.parse(await readFile(new URL('../../../../../../../../data/cartridges/sec3/s3q02_polynomial_expansion.json', import.meta.url), 'utf8'));
const cart = compileCartridge(rawCart, { source: 'retained-actual-q2' });
const result = { requirement_id:'R4-Q2-ALGEBRAIC-RESULT-PROJECTION', tests:[], provider_calls:0, external_calls:0, cost_usd:0 };
const check = (name, fn) => { fn(); result.tests.push({name,pass:true}); };
function sessionFrom(snapshot) {
  return { history:structuredClone(snapshot.resume_state.history), solutionCompletion:structuredClone(snapshot.solution_completion),
    solutionCompletionProvenance:structuredClone(snapshot.solution_completion?.provenance), analytics:{events:structuredClone(snapshot.events)},
    conceptStates:structuredClone(snapshot.concept_states), litCount:snapshot.mastery_summary?.lit||0,
    totalConcepts:snapshot.mastery_summary?.total||0,openConcernPending:snapshot.open_concern_pending };
}
function debrief(session, ownerCart=cart) { return buildTutorDebrief(session, ownerCart, 'en'); }
const pre=sessionFrom(actual.pre_restart_private_snapshot), post=sessionFrom(actual.post_restart_private_snapshot);
const before=debrief(pre), after=debrief(post);
check('native_saved_receipt_projects_source_result_and_choice_match',()=>{
  assert.deepEqual(before.verified_solution_results.map(row=>row.role),['source_result','choice_match']);
  assert.deepEqual(before.verified_solution_results.map(row=>row.relationship_id),['full_source','matching_choice']);
  assert.deepEqual(before.verified_solution_results.map(row=>row.turn),[7,7]);
  assert.deepEqual(before.verified_solution_results.map(row=>row.result_origin),['assisted','assisted']);
  assert.equal(before.verified_solution_results[0].value,'144x⁴ − 264x³ + 169x² − 44x + 4');
  assert.equal(before.verified_solution_results[1].choice_id,'B');
  assert.equal(before.solution_completion.original_turn,7);
  assert.equal(before.solution_completion.accepted_at,'2026-10-03T05:28:27.771Z');
});
check('reopen_projects_same_facts_without_changing_graph_or_method_credit',()=>{
  assert.deepEqual(after.verified_solution_results,before.verified_solution_results);
  assert.deepEqual(after.graph_progress,before.graph_progress);
  assert.deepEqual(after.demonstrated,before.demonstrated);
  assert.deepEqual(after.unassessed.map(row=>row.concept_id),before.unassessed.map(row=>row.concept_id));
  assert.equal(after.graph_progress.length,2);
  assert.equal(after.unassessed.length,5);
});
check('missing_or_invalid_receipt_emits_no_certified_rows',()=>{
  const missing={...pre,solutionCompletion:null,solutionCompletionProvenance:null};
  assert.deepEqual(debrief(missing).verified_solution_results,[]);
  const invalid={...pre,solutionCompletion:{...pre.solutionCompletion,proof_sha256:'0'.repeat(64)}};
  assert.deepEqual(debrief(invalid).verified_solution_results,[]);
});
check('wrong_matching_choice_identity_emits_no_rows',()=>{
  const wrongCart=structuredClone(cart); wrongCart.final_answer='A';
  assert.deepEqual(debrief(pre,wrongCart).verified_solution_results,[]);
});
check('ambiguous_source_role_mapping_emits_no_rows',()=>{
  const ambiguous=structuredClone(cart); ambiguous.solution_routes[0].relationships.push(
    structuredClone(ambiguous.solution_routes[0].relationships.find(item=>item.role==='source_result')));
  assert.deepEqual(debrief(pre,ambiguous).verified_solution_results,[]);
});
check('unknown_later_message_adds_no_new_result_fact',()=>{
  const later=structuredClone(pre); later.history.push({role:'user',content:'I am unsure what the next step means.'});
  const rows=debrief(later).verified_solution_results;
  assert.equal(rows.length,2); assert.deepEqual(rows.map(row=>row.turn),[7,7]);
});
const sourceFiles=['lib/session-analytics.js','lib/tutor-claim-guard.js','lib/session-orchestrator.js'];
const root=new URL('../../../../../../../../',import.meta.url);
const hash=async path=>createHash('sha256').update(await readFile(new URL(path,root))).digest('hex');
result.source_sha256=Object.fromEntries(await Promise.all(sourceFiles.map(async path=>[path,await hash(path)])));
result.native_identity={session_id:actual.session_id,runtime_sha256:actual.runtime_sha256,source_commit:actual.source_commit,
  accepted_turn:before.solution_completion.original_turn,accepted_at:before.solution_completion.accepted_at,
  proof_sha256:before.solution_completion.proof_sha256};
result.controlled_result={result_roles:before.verified_solution_results.map(row=>row.role),graph_progress:before.graph_progress.length,
  demonstrated:before.demonstrated.length,unassessed_methods:before.unassessed.length};
await writeFile(evidencePath('q2-algebraic-result-projection-owner-controls-result.json'),JSON.stringify(result,null,2)+'\n');
console.log(JSON.stringify(result,null,2));
