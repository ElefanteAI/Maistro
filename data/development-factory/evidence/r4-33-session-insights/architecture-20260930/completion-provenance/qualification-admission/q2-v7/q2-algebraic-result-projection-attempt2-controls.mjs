import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { compileCartridge } from '../../../../../../../../lib/cartridge-compiler.js';
import { assessSolutionCompletion, createSolutionCompletionProvenance } from '../../../../../../../../lib/solution-completion.js';
import { buildTutorDebrief } from '../../../../../../../../lib/session-analytics.js';

const baseUrl = new URL('.', import.meta.url);
const path = name => new URL(name, baseUrl);
const actual = JSON.parse(await readFile(path('q2-t3-frozen-native-journey-result.json'), 'utf8'));
const rawCart = JSON.parse(await readFile(new URL('../../../../../../../../data/cartridges/sec3/s3q02_polynomial_expansion.json', import.meta.url), 'utf8'));
const cart = compileCartridge(rawCart, { source: 'retained-actual-q2' });
const sessionFrom = snapshot => ({ history:structuredClone(snapshot.resume_state.history),
  solutionCompletion:structuredClone(snapshot.solution_completion),
  solutionCompletionProvenance:structuredClone(snapshot.solution_completion?.provenance),
  analytics:{events:structuredClone(snapshot.events)}, conceptStates:structuredClone(snapshot.concept_states),
  litCount:snapshot.mastery_summary?.lit||0,totalConcepts:snapshot.mastery_summary?.total||0,
  openConcernPending:snapshot.open_concern_pending });
const result = { requirement_id:'R4-Q2-ALGEBRAIC-RESULT-PROJECTION', tests:[], provider_calls:0, external_calls:0, cost_usd:0 };
const check = (name, fn) => { fn(); result.tests.push({name,pass:true}); };
const pre = sessionFrom(actual.pre_restart_private_snapshot);
const priorRows = buildTutorDebrief(pre, cart, 'en').verified_solution_results;
check('fresh_accepted_live_witness_projects_same_two_proven_facts',()=>{
  const live = structuredClone(pre);
  const finalTurn = live.history.filter(item=>item.role==='user').at(-1)?.content || '';
  live.history = live.history.slice(0, -2);
  const receipt = assessSolutionCompletion(cart, live, finalTurn);
  assert.ok(receipt);
  assert.equal(receipt.witnesses?.length,1);
  live.solutionCompletionProvenance = createSolutionCompletionProvenance(receipt, 7, '2026-10-03T05:28:27.771Z');
  live.solutionCompletion = receipt;
  live.history.push({role:'user',content:finalTurn,turn:7});
  const rows = buildTutorDebrief(live, cart, 'en').verified_solution_results;
  assert.deepEqual(rows.map(row=>row.role),['source_result','choice_match']);
  assert.equal(rows[0].result_origin,'assisted');
  assert.equal(rows[0].turn,7);
  assert.equal(rows[1].choice_id,'B');
  assert.deepEqual(rows.map(row=>row.value),priorRows.map(row=>row.value));
});
check('snapshot_requirement_shape_keeps_retained_rows',()=>{
  assert.deepEqual(priorRows.map(row=>row.role),['source_result','choice_match']);
});
check('wrong_display_expression_is_not_certified',()=>{
  const wrongDisplay = structuredClone(cart);
  const choice = wrongDisplay.problem_contract.mathematical_problem.choices.find(item=>item.id==='B');
  choice.display.en = '144x^4 - 264x^3 + 169x^2 - 44x + 5';
  assert.deepEqual(buildTutorDebrief(pre, wrongDisplay, 'en').verified_solution_results,[]);
});
check('absent_display_uses_only_checked_typed_expression',()=>{
  const noDisplay = structuredClone(cart);
  const choice = noDisplay.problem_contract.mathematical_problem.choices.find(item=>item.id==='B');
  choice.display = null;
  const rows = buildTutorDebrief(pre, noDisplay, 'en').verified_solution_results;
  assert.equal(rows.length,2);
  assert.equal(rows[0].value,choice.expression);
});
check('graph_and_method_observations_remain_separate',()=>{
  const debrief = buildTutorDebrief(pre, cart, 'en');
  assert.equal(debrief.graph_progress.length,2);
  assert.equal(debrief.demonstrated.length,0);
  assert.equal(debrief.unassessed.length,5);
});
const root = new URL('../../../../../../../../', import.meta.url);
const hash = async file => createHash('sha256').update(await readFile(new URL(file,root))).digest('hex');
result.source_sha256 = await hash('lib/session-analytics.js');
result.native_identity = {session_id:actual.session_id,runtime_sha256:actual.runtime_sha256,
  original_turn:priorRows[0]?.turn,accepted_at:priorRows[0]?.accepted_at,proof_sha256:priorRows[0]?.proof_sha256};
result.executed = result.tests.length;
await writeFile(path('q2-algebraic-result-projection-attempt2-controls-result.json'),JSON.stringify(result,null,2)+'\n');
console.log(JSON.stringify(result,null,2));
