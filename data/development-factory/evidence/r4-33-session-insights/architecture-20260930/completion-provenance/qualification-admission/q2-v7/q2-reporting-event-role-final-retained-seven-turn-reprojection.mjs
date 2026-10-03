import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
const root=process.cwd(), evidence=fileURLToPath(new URL('./',import.meta.url));
const result=JSON.parse(await readFile(join(evidence,'q2-reporting-event-role-final-seven-turn-http-result.json'),'utf8'));
const history=result.private_snapshot.resume_state.history;
const checks={ seven_user_turns_in_snapshot_history:history.filter(t=>t.role==='user').length===7,
  tutor_export_complete:result.tutor_export.session_complete===true,
  t1_authored_support_is_visible_before_t2_evidence:result.tutor_export.analytics.tutor_debrief.graph_progress.find(x=>x.concept_id==='expands_first_square')?.support_status==='progress_after_logged_support',
  t2_source_turn_preserved:result.tutor_export.analytics.tutor_debrief.graph_progress.find(x=>x.concept_id==='expands_first_square')?.source_turn===2,
  completion_turn_preserved_as_7:result.tutor_export.analytics.solution.completion_turn===7,
  no_false_mastery:result.tutor_export.analytics.tutor_debrief.mastery?.evidence_scope!=='verified_conceptual_understanding' };
for(const [name,ok] of Object.entries(checks)) assert.ok(ok,name);
const hash=async f=>createHash('sha256').update(await readFile(join(root,f))).digest('hex');
const out={schema:'maestro.q2-reporting-event-role-final-retained-seven-turn-reprojection.v1',status:'PASS',source_result:'q2-reporting-event-role-final-seven-turn-http-result.json',checks,source_hashes:{analytics:await hash('lib/session-analytics.js'),selector:await hash('lib/authored-teaching-selection.js'),orchestrator:await hash('lib/session-orchestrator.js')},resources:{new_provider_calls:0,prior_provider_calls_in_source_result:result.resources.simulated_provider_calls,actual_model_calls:0,external_calls:0,cost_usd:0},limits:['Four visible completion facts and completion provenance are absent from this retained result and remain UNRUN.','This is a retained-output assertion correction, not a fresh native acceptance.']};
await writeFile(join(evidence,'q2-reporting-event-role-final-retained-seven-turn-reprojection-result.json'),JSON.stringify(out,null,2)+'\n'); console.log(JSON.stringify(out,null,2));
