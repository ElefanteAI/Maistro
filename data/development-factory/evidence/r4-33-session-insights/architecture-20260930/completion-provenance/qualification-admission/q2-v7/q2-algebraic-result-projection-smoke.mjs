import { readFile } from 'node:fs/promises';
import { compileCartridge } from '../../../../../../../../lib/cartridge-compiler.js';
import { buildTutorDebrief } from '../../../../../../../../lib/session-analytics.js';
const root='data/development-factory/evidence/r4-33-session-insights/architecture-20260930/completion-provenance/qualification-admission/q2-v7/';
const raw=JSON.parse(await readFile('data/cartridges/sec3/s3q02_polynomial_expansion.json','utf8'));
const cart=compileCartridge(raw,{source:'retained-q2'});
const actual=JSON.parse(await readFile(root+'q2-t3-frozen-native-journey-result.json','utf8'));
const snap=actual.pre_restart_private_snapshot;
const session={history:snap.resume_state.history,solutionCompletion:snap.solution_completion,
 solutionCompletionProvenance:snap.solution_completion.provenance,analytics:{events:snap.events},
 conceptStates:snap.concept_states,litCount:snap.mastery_summary.lit,totalConcepts:snap.mastery_summary.total,
 openConcernPending:snap.open_concern_pending};
const debrief=buildTutorDebrief(session,cart,'en');
console.log(JSON.stringify({route:cart.solution_routes[0].id,math:cart.problem_contract.mathematical_problem.relationships.filter(x=>x.role),completion:debrief.solution_completion,results:debrief.verified_solution_results,graph:debrief.graph_progress,unassessed:debrief.unassessed},null,2));

