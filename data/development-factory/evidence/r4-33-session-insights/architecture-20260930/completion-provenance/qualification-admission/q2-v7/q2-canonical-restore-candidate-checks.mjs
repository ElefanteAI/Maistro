import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { restoreQuestionThreads } from '../../../../../../../../lib/session-analytics.js';

const root=fileURLToPath(new URL('../../../../../../../../',import.meta.url));
const evidence=dirname(fileURLToPath(import.meta.url));
const nativePath=join(evidence,'q2-normal-native-final-result.json');
const native=JSON.parse(await readFile(nativePath,'utf8'));
const canonical=native.tutor_before.private_resume.questionThreads;
const events=native.export_after_restart.events;
const result={requirement_id:'R4-Q2-CANONICAL-RESTORE-AUTHORITY',scope:'production restoreQuestionThreads/projection inputs; synthetic replay from retained private/public native snapshot; no provider calls',cases:[],provider_calls:0};
function add(id,pass,details){result.cases.push({id,pass:Boolean(pass),details});}
function sessionFor(questionThreads,legacyQuestionThreads=null,ev=events){return {analytics:{events:structuredClone(ev)},openConcernPending:native.export_after_restart.open_concern_pending,questionThreads,legacyQuestionThreads};}
function tstate(s){return JSON.stringify(s.questionThreads);}

// Reproduce prior bug using native private canonical authority plus public event projection.
{
 const s=sessionFor(structuredClone(canonical));const rawBefore=JSON.stringify(s.analytics.events);const valid=restoreQuestionThreads(s,structuredClone(canonical),null);
 add('canonical_native_case_does_not_import_derived_events',valid&&s.questionThreads.unbound_deliveries.length===0
   &&tstate(s)===JSON.stringify(canonical)&&JSON.stringify(s.analytics.events)===rawBefore,
   {canonical_valid:valid,canonical_before_unbound:canonical.unbound_deliveries.length,restored_unbound:s.questionThreads.unbound_deliveries,origin_and_receipts_preserved:JSON.stringify(s.questionThreads.threads)===JSON.stringify(canonical.threads),raw_events_unchanged:JSON.stringify(s.analytics.events)===rawBefore,public_support_before:native.restart_checks.public_support_before.length,public_support_after_expected:native.restart_checks.public_support_before.length});
}
{
 const s=sessionFor(structuredClone(canonical));restoreQuestionThreads(s,structuredClone(canonical),null);const first=tstate(s);restoreQuestionThreads(s,structuredClone(canonical),null);
 add('canonical_restore_idempotent',first===tstate(s)&&s.questionThreads.unbound_deliveries.length===0,{state_equal_after_second_restore:first===tstate(s),unbound_count:s.questionThreads.unbound_deliveries.length});
}
{
 const c=structuredClone(canonical);c.unbound_deliveries=[{turn:7,source_id:'completion.open_concern.tutor',content_sha256:'a'.repeat(64),relation_status:'unbound_unknown'}];
 const s=sessionFor(c);restoreQuestionThreads(s,c,null);
 add('explicit_canonical_unbound_preserved_without_event_duplicates',s.questionThreads.unbound_deliveries.length===1&&s.questionThreads.unbound_deliveries[0].turn===7,
   {unbound:s.questionThreads.unbound_deliveries,raw_event_count:s.analytics.events.length});
}
{
 const rotated=events.filter(e=>Number(e.turn)>=2);const s=sessionFor(structuredClone(canonical),null,rotated);restoreQuestionThreads(s,structuredClone(canonical),null);
 add('canonical_authority_survives_event_rotation',s.questionThreads.threads.length===1&&s.questionThreads.threads[0].deliveries.length===1&&s.questionThreads.unbound_deliveries.length===0,
   {remaining_event_turns:rotated.map(e=>e.turn),canonical_delivery_count:s.questionThreads.threads[0].deliveries.length,unbound_count:s.questionThreads.unbound_deliveries.length});
}
const legacy={schema:'maestro.learner-question-lifecycle.v1',origins:[structuredClone(canonical.threads[0].origin)],resolutions:[{origin_turn:1,source_id:'learner.open_concern',turn:2,basis:'explicit_learner_confirmation'}],legacyPendingUnknown:false};
{
 const s=sessionFor(null,legacy);const rawBefore=JSON.stringify(s.analytics.events);restoreQuestionThreads(s,null,legacy);const thread=s.questionThreads.threads[0];
 add('legacy_v1_preserves_uncertified_origin_resolution_and_unbound_help',s.questionThreads.threads.length===1&&thread.legacy_resolution?.support_link==='unknown'&&thread.legacy_resolution?.status==='uncertified'&&s.questionThreads.legacy_pending_unknown===true&&s.questionThreads.unbound_deliveries.length===2&&JSON.stringify(s.analytics.events)===rawBefore,
   {thread,legacy_pending_unknown:s.questionThreads.legacy_pending_unknown,unbound:s.questionThreads.unbound_deliveries,raw_events_unchanged:JSON.stringify(s.analytics.events)===rawBefore});
}
{
 const bad=structuredClone(canonical);bad.threads[0].deliveries[0].content_sha256='0'.repeat(64);const s=sessionFor(bad,legacy);restoreQuestionThreads(s,bad,legacy);const thread=s.questionThreads.threads[0];
 add('invalid_canonical_falls_back_conservatively_to_v1',s.questionThreads.legacy_source_status==='uncertified'&&s.questionThreads.legacy_pending_unknown===true&&thread?.legacy_resolution?.support_link==='unknown'&&s.questionThreads.unbound_deliveries.length===2,
   {legacy_source_status:s.questionThreads.legacy_source_status,legacy_pending_unknown:s.questionThreads.legacy_pending_unknown,thread,unbound_count:s.questionThreads.unbound_deliveries.length});
}
{
 const s=sessionFor(null,null);restoreQuestionThreads(s,null,null);
 add('absent_state_keeps_pending_unknown_and_unbound_events',s.questionThreads.legacy_pending_unknown===true&&s.questionThreads.unbound_deliveries.length===2,
   {legacy_pending_unknown:s.questionThreads.legacy_pending_unknown,unbound_count:s.questionThreads.unbound_deliveries.length});
}
{
 const s=sessionFor(null,legacy);restoreQuestionThreads(s,null,legacy);const first=tstate(s);restoreQuestionThreads(s,null,legacy);
 add('v1_migration_idempotent',first===tstate(s),{state_equal_after_second_migration:first===tstate(s),unbound_count:s.questionThreads.unbound_deliveries.length});
}
result.native_input={file:'q2-normal-native-final-result.json',sha256:createHash('sha256').update(await readFile(nativePath)).digest('hex'),session_id:native.session_id,private_before_canonical:native.tutor_before.private_resume.questionThreads,public_after_events:native.export_after_restart.events};
result.source_sha256=createHash('sha256').update(await readFile(join(root,'lib/session-analytics.js'))).digest('hex');result.passed=result.cases.filter(x=>x.pass).length;result.failed=result.cases.filter(x=>!x.pass).length;
const out=join(evidence,'q2-canonical-restore-candidate-checks-result.json');await writeFile(out,JSON.stringify(result,null,2)+'\n');assert.equal(result.failed,0,JSON.stringify(result.cases.filter(x=>!x.pass)));console.log(JSON.stringify({out,cases:result.cases.length,passed:result.passed,failed:result.failed,source_sha256:result.source_sha256},null,2));
