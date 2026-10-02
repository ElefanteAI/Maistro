import fs from 'node:fs';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {spawnSync} from 'node:child_process';
const root=process.cwd();
const load=p=>import(pathToFileURL(root+'/'+p).href);
const {createSessionAnalytics,recordLearnerQuestionOrigin,commitQuestionThreadTurn,resolveLearnerQuestion}=await load('lib/session-analytics.js');
const {assessSolutionRouteTurn}=await load('lib/solution-completion.js');
const {classifyCompletionTurn,learnerConfirmsConcernResolved}=await load('lib/completion-close.js');
const {findRelevantStepAttempt}=await load('lib/step-attempt.js');
const baseline=process.argv.includes('--baseline');
const source=baseline?spawnSync('git',['show','c0b385f:lib/session-orchestrator.js'],{cwd:root,encoding:'utf8'}).stdout:fs.readFileSync(root+'/lib/session-orchestrator.js','utf8');
const match=source.match(/const explicitConcernResolution = ([\s\S]*?);\s*if \(explicitConcernResolution\)/);
if(!match)throw Error('Actual consumer extraction missing; do not replace with a test predicate');
const authorize=new Function('session','earlyCompletionKind','learnerConfirmsConcernResolved','message','locale','clarificationAttempt','mathAssessment','return ('+match[1]+');');
const cart=JSON.parse(fs.readFileSync(root+'/data/cartridges/sec3/s3q02_polynomial_expansion.json','utf8'));
const cases=[
 {id:'actual_ack_correct_intermediate',message:'That answers my question. I multiply each term in (4x − 1)(4x − 1): 16x² − 4x − 4x + 1, so the first square is 16x² − 8x + 1.',want:true},
 {id:'different_intermediate',message:'That makes sense. The second square is 9x² − 12x + 4.',want:true},
 {id:'valid_alternative',message:'I understand now. (4x − 1)² = 1 − 8x + 16x².',want:true},
 {id:'unknown_math_selfreport_only',message:'That answers my question; x^999999 = y^777777.',want:true},
 {id:'supported_wrong_final',message:'That answers my question. My final answer is 144x^4 + 264x^3 + 169x^2 - 44x + 4.',want:false},
 {id:'quoted_ack',message:'My classmate said "That answers my question."',want:false},
 {id:'planned_ack',message:'I will say "That answers my question" after I understand the step.',want:false},
 {id:'new_question',message:'That answers my question. Why does the second square have a negative middle term?',want:false},
 {id:'new_doubt',message:'That answers my question, but I am still confused.',want:false},
 {id:'two_origins_target_second',message:'That answers my question.',want:true,origins:2},
 {id:'two_origins_no_target',message:'That answers my question.',want:false,origins:2,missing:true},
 {id:'missing_delivery',message:'That answers my question.',want:false,missing:true},
 {id:'failed_delivery',message:'That answers my question.',want:false,failed:true},
 {id:'request_mismatch',message:'That answers my question.',want:false,mismatch:true},
 {id:'different_given_variable',message:'That answers my question. I expanded the square to 25y² + 20y + 4.',want:true,transfer:true}
];
const results=[];
for(const test of cases){
 const c=structuredClone(cart);
 if(test.transfer){c.solution_routes[0].source_expression='(5*y+2)^2';c.solution_routes[0].variables=['y'];c.math_relationships=[];}
 const session={analytics:createSessionAnalytics(),history:[],conceptStates:{},litCount:0,totalConcepts:5};
 const count=test.origins||1;
 for(let t=1;t<=count;t++){
  const q='Why does this supported step work? '+t;
  recordLearnerQuestionOrigin(session,{turn:t,question:q});
  if(!test.missing)commitQuestionThreadTurn(session,{turn:t,message:q,turnRequestId:'origin-'+t,visibleReply:'Supported help '+t,options:{completionConcernSupport:true,pedagogy_source:'validated_llm',deliveryFailure:test.failed===true}});
 }
 session.analytics.turns=count;
 const mathAssessment=assessSolutionRouteTurn(c,test.message,[],'en',count+1);
 const earlyCompletionKind=classifyCompletionTurn({message:test.message,locale:'en'});
 const clarificationAttempt=findRelevantStepAttempt(c,session,test.message,'en','expands_first_square').attempt;
 const auth=authorize(session,earlyCompletionKind,learnerConfirmsConcernResolved,test.message,'en',clarificationAttempt,mathAssessment);
 if(auth)resolveLearnerQuestion(session,{turn:count+1,message:test.message,request_id:'actual-request'});
 commitQuestionThreadTurn(session,{turn:count+1,message:test.message,turnRequestId:test.mismatch?'other-request':'actual-request',visibleReply:'Proceed to the next supported step.',options:{}});
 const confirmed=session.questionThreads.threads.filter(x=>x.confirmation);
 const correctTarget=confirmed.length===1&&confirmed[0].origin.turn===count;
 const actual=correctTarget;
 results.push({id:test.id,want:test.want,actual,pass:actual===test.want,authorization:auth,completion_kind:earlyCompletionKind,ack:learnerConfirmsConcernResolved(test.message,'en'),claims:mathAssessment.claims.map(x=>({role:x.role,ownership:x.ownership,syntax:x.syntax,assessment:x.assessment})),observed_errors:mathAssessment.observed_errors,threads:session.questionThreads,solutionCompletion:session.solutionCompletion||null});
}
const result={baseline_commit:baseline?'c0b385f':null,source_sha256:createHash('sha256').update(source).digest('hex'),method:'Actual consumer expression extracted unchanged; actual math/ACK/step reader and canonical stage/commit functions. No full HTTP or teaching claim.',external_provider_calls:0,checks:results,passed:results.filter(x=>x.pass).length,total:results.length};
fs.writeFileSync(new URL(baseline?'./q2-independent-concern-confirmation-controls-baseline.json':'./q2-independent-concern-confirmation-controls-attempt1.json',import.meta.url),JSON.stringify(result,null,2)+'\n');
console.log(JSON.stringify({passed:result.passed,total:result.total,failures:results.filter(x=>!x.pass).map(x=>({id:x.id,want:x.want,actual:x.actual,ack:x.ack,kind:x.completion_kind}))}));
