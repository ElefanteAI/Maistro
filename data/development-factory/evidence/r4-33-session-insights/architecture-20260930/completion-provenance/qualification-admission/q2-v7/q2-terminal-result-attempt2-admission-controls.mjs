import fs from 'node:fs';import crypto from 'node:crypto';import {fileURLToPath} from 'node:url';import path from 'node:path';
import {compileCartridge} from '../../../../../../../../lib/cartridge-compiler.js';
import {classifyStudentMove,classifyLearnerIntent,studentMoveNeedsSupport} from '../../../../../../../../lib/student-move-classifier.js';
import {classifyCompletionTurn} from '../../../../../../../../lib/completion-close.js';
import {createSessionAnalytics} from '../../../../../../../../lib/session-analytics.js';
import {assessSolutionCompletion,acceptedSolutionCompletion,createSolutionCompletionProvenance,acceptedAlgebraicResultFacts} from '../../../../../../../../lib/solution-completion.js';
const e=path.dirname(fileURLToPath(import.meta.url));const root=path.resolve(e,'../../../../../../../..');const read=n=>JSON.parse(fs.readFileSync(path.join(e,n),'utf8'));const n=read('q2-t3-frozen-native-journey-result.json');const snap=n.pre_restart_private_snapshot;const cart=compileCartridge(JSON.parse(fs.readFileSync(path.join(root,'data/cartridges/sec3/s3q02_polynomial_expansion.json'),'utf8')));
const final='I combine terms with the same power: 144x⁴ − 264x³ + 169x² − 44x + 4. This matches choice B.';
const inputs=[
['exact-retained-native-terminal',n.turns[6].student],
['retained-helpcheck-alone','My result matches B. Please help me check the reasoning I used.'],
['correct-P-plus-retained-helpcheck',final+' Please help me check the reasoning I used.'],
['correct-P-plus-direct-check',final+' Please check the reasoning I used.'],
['correct-P-plus-direct-explanation',final+' Explain the reasoning behind the middle coefficient.'],
['correct-P-plus-recognized-check',final+' Can you check my reasoning?'],
['correct-P-plus-fresh-polynomial',final+' How do I expand (5z−3)²?'],
['correct-P-plus-natural-unpunctuated-request',final+' Show me how the cross-products produce the middle coefficient.']
];
const records=inputs.map(([id,message])=>{const s={history:structuredClone(snap.resume_state.history.slice(0,13)),analytics:{...createSessionAnalytics(),turns:6},conceptStates:structuredClone(snap.concept_states),questionThreads:structuredClone(snap.resume_state.questionThreads),litCount:2,totalConcepts:5,openConcernPending:false};const receipt=assessSolutionCompletion(cart,s,message,'en');s.solutionCompletion=receipt;const preview=receipt?{...s,solutionCompletionProvenance:createSolutionCompletionProvenance(receipt,7,'2026-10-03T07:00:00.000Z')}:s;const move=classifyStudentMove(message),intent=classifyLearnerIntent(message,'en',move),kind=classifyCompletionTurn({message});return{id,message,move,intent,completion_kind:kind,needs_support:studentMoveNeedsSupport(move),accepted_current_receipt:!!acceptedSolutionCompletion(cart,s),live_conclusion_index:receipt?.conclusion?.history_index,history_length:s.history.length,canonical_facts_in_nonpersisted_view:acceptedAlgebraicResultFacts(cart,preview).map(f=>({role:f.role,turn:f.turn,proof:f.proof_sha256})),limits:'Actual production APIs executed. No orchestrator dispatch claim; static announced terminal branch must be considered separately.'};});
const sha=p=>crypto.createHash('sha256').update(fs.readFileSync(path.join(root,p))).digest('hex');
const out={reviewer:'GPT-6.1 Sol',records,source_hashes:Object.fromEntries(['lib/session-orchestrator.js','lib/leakage-redaction.js','lib/student-move-classifier.js','lib/completion-close.js'].map(p=>[p,sha(p)])),resources:{mock_calls:0,real_provider_calls:0},attribution:'Unchanged baseline classification and current-source proof setup. No source edits or model semantics inferred.'};fs.writeFileSync(path.join(e,'q2-terminal-result-attempt2-admission-controls-result.json'),JSON.stringify(out,null,2)+'\n');console.log(JSON.stringify(records.map(r=>({id:r.id,kind:r.completion_kind,move:r.move.class,meta:r.move.meta,asked:r.intent.student_asked_question,support:r.needs_support,accepted:r.accepted_current_receipt,facts:r.canonical_facts_in_nonpersisted_view.length})),null,2));

