import { readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { resolve, dirname } from 'node:path';
import { runChatTurn } from '../../../../../../../../lib/session-orchestrator.js';
import { createSessionAnalytics } from '../../../../../../../../lib/session-analytics.js';
import { classifyCompletionTurn, learnerConfirmsConcernResolved } from '../../../../../../../../lib/completion-close.js';
import { classifyLearnerIntent, classifyStudentMove } from '../../../../../../../../lib/student-move-classifier.js';
import { assessSolutionRouteTurn } from '../../../../../../../../lib/solution-completion.js';

const evidence=dirname(fileURLToPath(import.meta.url));
const root=resolve(evidence,'../../../../../../../..');
const observed=JSON.parse(await readFile(resolve(evidence,'q2-normal-native-owned-state-result.json'),'utf8'));
const cart=JSON.parse(await readFile(resolve(root,'data/cartridges/sec3/s3q02_polynomial_expansion.json'),'utf8'));
const inputs=[
 ['actual-retained-sign-check',observed.turns[2].student,true,'en'],
 ['different-variable-correct-check','I got (2y − 3)(2y − 3) = 4y² − 12y + 9. Is this correct?',true,'en'],
 ['alternative-intermediate-check','My distributive products are 4z², −6z, −6z, and 9. Did I get that right?',true,'en'],
 ['unknown-function-check','My expression is sin(u) + u². Can you check?',true,'en'],
 ['no-math-check-request','Can you confirm that last calculation?',true,'en'],
 ['fr-check-request','J’ai obtenu 4t² − 12t + 9. Est-ce correct?',true,'fr'],
 ['fr-different-check-request','Mon résultat est 25a² − 10a + 1. C’est correct?',true,'fr'],
 ['plain-current-own-ack','That answers my question.',false,'en'],
 ['plain-intermediate-work','The two cross-products are −6z and −6z.',false,'en'],
 ['plain-choice','I choose B.',false,'en'],
 ['reported-quoted-question','The example sheet says “Is this correct?” I am only copying its wording.',false,'en'],
 ['prospective-quoted-question','Tomorrow I will ask “Did I get that right?”',false,'en'],
 ['hypothetical-quoted-question','If I needed help, I would ask “Can you check?”',false,'en'],
 ['quoted-question-then-own-direct-check','The page says “Is this correct?” Can you check my current work?',true,'en'],
 ['unrelated-old-origin-preserved','I got 6r² − 3r. Is that right?',true,'en'],
];
const checks=[];
for(const [id,message,wantQuestion,locale] of inputs){
 const session={...structuredClone(observed.turns[1].private_resume),analytics:createSessionAnalytics(),
  conceptStates:{},litCount:1,totalConcepts:4,openConcernPending:false};
 session.analytics.turns=2;
 if(id==='unrelated-old-origin-preserved'){
  session.questionThreads.threads[0].confirmation=null;
  session.questionThreads.confirmation_target_thread_id=session.questionThreads.threads[0].thread_id;
 }
 const before=structuredClone(session.questionThreads);
 const math=assessSolutionRouteTurn(cart,message,session.history,locale,3);
 let reachedBoundary=false,error=null;
 try{
  await runChatTurn({req:{},res:{},cart,session,message,turnRequestId:`reserved-${id}`,locale,
    litAtTurnStart:1,targetIdAtTurnStart:'expands_second_square',turnGraphDelta:[],flags:{},
    deps:{ensureOrchestratorFlags:()=>({}),isTutorLLMAvailable:()=>true,
      getNextBlockedConcept:()=>{reachedBoundary=true;throw new Error('INDEPENDENT_PREFLIGHT_BOUNDARY');}}});
 }catch(e){if(e.message!=='INDEPENDENT_PREFLIGHT_BOUNDARY')error=String(e.stack||e);}
 const move=classifyStudentMove(message,locale); const intent=classifyLearnerIntent(message,locale,move);
 const threads=session.questionThreads?.threads||[];
 const current=threads.filter(t=>t.origin?.turn===3&&t.origin?.question===message);
 const priorPreserved=JSON.stringify(threads.filter(t=>t.origin?.turn!==3))===JSON.stringify(before.threads);
 const errors=(session.analytics.events||[]).filter(e=>e.type==='observed_math_error');
 checks.push({id,input:message,locale,want_question:wantQuestion,scope:'actual production runChatTurn preflight through registration only',
  reached_boundary:reachedBoundary,current_question_count:current.length,prior_preserved:priorPreserved,
  completion_kind:classifyCompletionTurn({message,locale}),own_resolved_ack:learnerConfirmsConcernResolved(message,locale),student_move:move,classifier_intent:intent,
  math_observed_errors:math.observed_errors,recorded_math_errors:errors,
  question_threads:session.questionThreads,error,
  pass:reachedBoundary&&!error&&current.length===(wantQuestion?1:0)&&priorPreserved&&errors.length===math.observed_errors.length});
}
const leaves=['lib/session-orchestrator.js','lib/session-analytics.js','lib/completion-close.js','lib/student-move-classifier.js','lib/authored-teaching-selection.js'];
const source=Object.fromEntries(await Promise.all(leaves.map(async p=>[p,createHash('sha256').update(await readFile(resolve(root,p))).digest('hex')])));
const result={scope:'15 independent production preflight controls. No teaching, emission, persistence or provider execution; real outbound owner integration remains required.',
 inputs_sha256:createHash('sha256').update(JSON.stringify(inputs)).digest('hex'),source_sha256:source,
 observed_sha256:createHash('sha256').update(await readFile(resolve(evidence,'q2-normal-native-owned-state-result.json'))).digest('hex'),
 checks,passed:checks.filter(c=>c.pass).length,failed:checks.filter(c=>!c.pass).length,provider_calls:0};
const output=resolve(evidence,'q2-current-inquiry-semantic-baseline-controls-result.json');
await writeFile(output,JSON.stringify(result,null,2)+'\n');
console.log(JSON.stringify({output,passed:result.passed,failed:result.failed,failures:checks.filter(c=>!c.pass).map(c=>({id:c.id,current_question_count:c.current_question_count,error:c.error})),source_sha256:source}));

