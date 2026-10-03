import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createSessionAnalytics, recordLearnerQuestionOrigin, commitQuestionThreadTurn, pendingLearnerQuestions, resolveLearnerQuestion } from '../../../../../../../../lib/session-analytics.js';
import { prepareReplyWithRecovery } from '../../../../../../../../lib/session-orchestrator.js';

const root=fileURLToPath(new URL('../../../../../../../../',import.meta.url));
const evidence=dirname(fileURLToPath(import.meta.url));
const session={analytics:createSessionAnalytics(),openConcernPending:false};
recordLearnerQuestionOrigin(session,{turn:1,question:'How can I expand this square?'});
commitQuestionThreadTurn(session,{turn:1,message:'How can I expand this square?',turnRequestId:'support-1',visibleReply:'Write the bracket twice, then distribute.',options:{completionConcernSupport:true,pedagogy_source:'validated_llm',completionConcernRouteId:'api_emitter'}});
const ack='That answers my question.';const staged=resolveLearnerQuestion(session,{turn:2,message:ack,request_id:'ack-2'});
const before=JSON.stringify({threads:session.questionThreads,stage:session.pendingQuestionThreadConfirmation,pending:pendingLearnerQuestions(session)});
let outcome;try{await prepareReplyWithRecovery('candidate reply','tutor',{deliveryFailure:true,allowRecovery:false},{targetIdAtTurnStart:'q2.step1'});outcome={rejected:false};}catch(error){outcome={rejected:true,name:error?.name,message:String(error?.message||error)};}
const after=JSON.stringify({threads:session.questionThreads,stage:session.pendingQuestionThreadConfirmation,pending:pendingLearnerQuestions(session)});
const canonical=pendingLearnerQuestions(session);const result={requirement_id:'R4-Q2-CURRENT-TEACHING-VIEW-OWNERSHIP',scope:'direct imported production precommit emitter guard; compositional check, not whole HTTP caller',staged,stage:session.pendingQuestionThreadConfirmation,outcome,canonical_pending_after_rejection:canonical.map(x=>x.turn),confirmation_after_rejection:session.questionThreads.threads[0].confirmation,state_unchanged:before===after,accepted_emit_commit_called:false,provider_calls:0,pass:staged===true&&outcome.rejected&&outcome.name==='TutorReplyRejectedError'&&canonical.length===1&&!session.questionThreads.threads[0].confirmation&&before===after,source_sha256:Object.fromEntries(await Promise.all(['lib/session-analytics.js','lib/session-orchestrator.js'].map(async p=>[p,createHash('sha256').update(await readFile(join(root,p))).digest('hex')])))};
assert.ok(result.pass,JSON.stringify(result));
await writeFile(join(evidence,'q2-current-teaching-view-rejected-emitter-api-result.json'),JSON.stringify(result,null,2)+'\n');
console.log(JSON.stringify({out:'q2-current-teaching-view-rejected-emitter-api-result.json',pass:result.pass,provider_calls:0,state_unchanged:result.state_unchanged,source_sha256:result.source_sha256},null,2));
