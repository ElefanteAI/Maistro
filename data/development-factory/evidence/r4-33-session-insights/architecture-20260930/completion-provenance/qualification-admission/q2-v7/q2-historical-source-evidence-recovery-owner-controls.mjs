import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { openDevelopmentFactoryLedger } from '../../../../../../../../lib/development-factory-ledger.js';
const root=mkdtempSync(join(tmpdir(),'q2-source-recovery-'));
const hash=b=>createHash('sha256').update(b).digest('hex');
const stamp='2026-10-03T11:30:00.000Z', baseHash='a'.repeat(64), old=Buffer.from('verified historical source bytes'), current=Buffer.from('current edited source bytes');
const sourcePath='lib/original.js', snapshotPath='data/recovery/source-original.js', manifestPath='data/recovery/historical-source-evidence-recovery-manifest.json';
mkdirSync(join(root,'lib'),{recursive:true});mkdirSync(join(root,'data/recovery'),{recursive:true});writeFileSync(join(root,sourcePath),old);writeFileSync(join(root,snapshotPath),old);
const oldSha=hash(old), oldEventId='historical-finished', oldTask='historical-task', oldAttempt='historical-attempt', recoveryEventId='recovery-finished', recoveryTask='recovery-task', recoveryAttempt='recovery-attempt';
const manifest={schema:'maestro-historical-source-evidence-recovery-manifest-v1',origin:{event_id:oldEventId,event_type:'attempt.finished',task_id:oldTask,attempt_id:oldAttempt,outcome:'completed',reference_path:sourcePath,expected_sha256:oldSha},snapshot:{git_commit:'synthetic-verified-source',path:snapshotPath,sha256:oldSha}};
writeFileSync(join(root,manifestPath),JSON.stringify(manifest)+'\n');
const ledger=openDevelopmentFactoryLedger({directory:join(root,'ledger'),evidenceRoot:root,now:()=>stamp,id:(()=>{let i=0;return()=>`test-event-${++i}`;})()});
const ev=(type,task_id,payload={},attempt_id=null,event_id=undefined)=>({type,task_id,attempt_id,payload,occurred_at:stamp,...(event_id?{event_id}:{})});
const add=input=>ledger.append(input);
add(ev('scope.revised',null,{revision_id:'v1',previous_revision_id:null,version:'1',reason:'fixture',approved_by:'fixture',added:['REQ'],removed:[],deferred:[],reopened:[]}));
function createTask(id,attempt){add(ev('task.created',id,{title:id,requirement_ids:['REQ'],requirement_version:'v1',scope_revision_id:'v1',depends_on:[],acceptance_criteria:['fixture'],baseline_paths:['lib/original.js'],allowed_paths:['lib/'],baseline_sha256:baseHash,execution:{allowed_actors:['worker'],allowed_providers:['local'],data_scope:'fixture',max_attempts:1},identity_requirements:{},expected_evidence:['fixture'],review_policy:{criteria_version:'v1',independent_reviewer:true,allowed_reviewers:['reviewer']},failure_action:'stop',resume_point:'inspect'}));add(ev('task.ready',id));add(ev('task.started',id,{},attempt));add(ev('attempt.claimed',id,{actor:'worker',provider:'local',data_scope:'fixture',runtime_sha256:baseHash,baseline_sha256:baseHash},attempt));}
function finish(id,attempt,refs,eventId){return ev('attempt.finished',id,{outcome:'completed',evidence:refs,usage:{status:'observed',provider_calls:0,external_calls:0,cost_usd:0},elapsed_ms:1},attempt,eventId);}
createTask(oldTask,oldAttempt);add(finish(oldTask,oldAttempt,[{path:sourcePath,sha256:oldSha}],oldEventId));
createTask(recoveryTask,recoveryAttempt);add(finish(recoveryTask,recoveryAttempt,[{path:manifestPath,sha256:hash(readFileSync(join(root,manifestPath)))},{path:snapshotPath,sha256:oldSha}],recoveryEventId));
const before=ledger.read();const originRaw=JSON.stringify(before.find(e=>e.event_id===oldEventId));writeFileSync(join(root,sourcePath),current);
const after=ledger.read();assert.equal(JSON.stringify(after.find(e=>e.event_id===oldEventId)),originRaw);
const statusBefore=ledger.snapshot().tasks.get(oldTask).status;
createTask('new-task','new-attempt');
assert.throws(()=>ledger.append(finish('new-task','new-attempt',[{path:sourcePath,sha256:oldSha}],'new-stale-event')),/factory_ledger:evidence_hash_mismatch/);
assert.equal(ledger.read().length,after.length+4); // task create/ready/start/claim only; failed finish is not appended
add(finish('new-task','new-attempt',[{path:sourcePath,sha256:hash(current)}],'new-current-event'));
assert.equal(ledger.snapshot().tasks.get('new-task').status,'review');
const snapshotFile=join(root,snapshotPath);writeFileSync(snapshotFile,Buffer.from('corrupt'));
assert.throws(()=>ledger.read(),/factory_ledger:evidence_hash_mismatch/);writeFileSync(snapshotFile,old);
rmSync(snapshotFile);assert.throws(()=>ledger.read(),/factory_ledger:evidence_file_missing/);writeFileSync(snapshotFile,old);
assert.equal(ledger.snapshot().tasks.get(oldTask).status,statusBefore);
console.log(JSON.stringify({status:'PASS',controls:7,actual_ledger_writes:0,provider_calls:0,external_calls:0,cost_usd:0,checks:{manifest_referenced_by_verified_completed_event:true,historical_ref_resolves_only_to_exact_snapshot:true,original_event_bytes_and_sha_unchanged:true,stale_new_source_reference_rejected_even_when_snapshot_exists:true,new_current_source_reference_accepted:true,corrupt_snapshot_rejected:true,missing_snapshot_rejected:true}},null,2));
rmSync(root,{recursive:true,force:true});
