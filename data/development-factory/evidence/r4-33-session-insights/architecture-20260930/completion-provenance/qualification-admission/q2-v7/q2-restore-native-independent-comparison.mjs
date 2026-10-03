import fs from 'node:fs';
import {createHash} from 'node:crypto';
import {isDeepStrictEqual as eq} from 'node:util';
const dir=new URL('.',import.meta.url), read=f=>JSON.parse(fs.readFileSync(new URL(f,dir),'utf8'));
const hash=f=>createHash('sha256').update(fs.readFileSync(new URL(f,dir))).digest('hex');
const actual=read('q2-normal-native-final-result.json'), r=read('q2-canonical-restore-native-recovery-result.json');
const old=actual.tutor_before, after=r.export_after, persisted=r.persisted_after;
const checks={
 original_input_hash:hash('q2-normal-native-final-result.json')===r.source_evidence_sha256,
 same_recorded_session:actual.session_id===r.session_id&&after.session_id===r.session_id&&persisted.session_id===r.session_id,
 expected_state_is_original:eq(r.expected_question_threads,old.private_resume.questionThreads),
 actual_canonical_state_preserved:eq(persisted.resume_state.questionThreads,old.private_resume.questionThreads),
 actual_history_preserved:eq(persisted.resume_state.history,old.private_resume.history),
 actual_full_tutor_debrief_preserved:eq(after.analytics.tutor_debrief,old.export.analytics.tutor_debrief),
 actual_quality_and_counts_preserved:eq(after.analytics.quality,old.export.analytics.quality),
 actual_raw_events_preserved:eq(after.events,old.export.events)&&eq(persisted.events,old.export.events),
 actual_completion_null_preserved:after.completed_at===old.export.completed_at&&after.analytics.tutor_debrief.solution_completion===old.export.analytics.tutor_debrief.solution_completion&&!after.session_complete,
 actual_no_retroactive_ACK: persisted.resume_state.questionThreads.threads[0].confirmation===null,
 runtime_identity:r.health.runtime_contract_sha256===r.candidate_runtime&&r.analytics_sha256==='fcf3ecebd1db8ebf1e587b14a1698472a14dd4b38c33788136cd90c07cf56164',
 student_visible_saved_turns:r.student_after_restart_dom.includes('How can I start expanding them without losing any terms?')&&r.student_after_restart_dom.includes('That answers my question.'),
 tutor_visible_unconfirmed_support:r.tutor_after_restart_dom.includes('Tutor response delivered')&&r.tutor_after_restart_dom.includes('not confirmed'),
 no_model_or_external_calls:r.resources.model_calls===0&&r.resources.external_calls===0&&r.provider_capture_before_sha256===r.provider_capture_after_sha256
};
const result={checks,passed:Object.values(checks).filter(Boolean).length,total:Object.keys(checks).length,input_sha256:{original:hash('q2-normal-native-final-result.json'),recovery:hash('q2-canonical-restore-native-recovery-result.json')},scope:'Independent comparison of retained actual native DOM/export/persisted recovery evidence. No new browser or teaching inference.',provider_calls:0};
fs.writeFileSync(new URL('q2-restore-native-independent-comparison-result.json',dir),JSON.stringify(result,null,2)+'\n');console.log(JSON.stringify(result));
