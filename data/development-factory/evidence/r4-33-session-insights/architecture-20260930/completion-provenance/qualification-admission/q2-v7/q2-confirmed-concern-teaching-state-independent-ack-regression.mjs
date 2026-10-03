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
cases.push(
 {id:'en_direct_contraction',message:"I'm clear now.",want:true},
 {id:'fr_direct_own',message:'Je comprends maintenant.',locale:'fr',want:true},
 {id:'fr_ascii_contraction',message:"J'ai compris.",locale:'fr',want:true},
 {id:'fr_smart_contraction',message:'J’ai compris.',locale:'fr',want:true},
 {id:'en_own_after_quote',message:'The example says "Distribute each term". That makes sense.',want:true},
 {id:'fr_own_after_quote',message:'Le manuel dit « distribuer les termes ». Je comprends maintenant.',locale:'fr',want:true},
 {id:'multiline_citation',message:'The note says:\n"That answers\nmy question."',want:false},
 {id:'multiline_prospective',message:'When I am finished,\nI will say that answers my question.',want:false},
 {id:'conditional_embedding',message:'If I understand, that answers my question.',want:false},
 {id:'conditional_continued_line',message:'If I understand,\nthat answers my question.',want:false},
 {id:'prospective_unquoted',message:'After this step I will say that makes sense.',want:false},
 {id:'quoted_cue_only',message:'"That answers my question."',want:false},
 {id:'own_then_citation',message:'That answers my question. The worksheet says "multiply first".',want:true},
 {id:'own_after_cited_multiline',message:'"That answers my question."\nI understand now.',want:true},
 {id:'unclosed_quote',message:'The note says "That makes sense.',want:false},
 {id:'fr_cited_ack',message:'Le manuel dit « J’ai compris ».',locale:'fr',want:false},
 {id:'fr_new_doubt',message:'J’ai compris, mais je ne comprends pas la suite.',locale:'fr',want:false},
 {id:'fr_new_question',message:'Je comprends maintenant. Pourquoi le signe change-t-il ?',locale:'fr',want:false}
);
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
 const mathAssessment=assessSolutionRouteTurn(c,test.message,[],(test.locale||'en'),count+1);
 const earlyCompletionKind=classifyCompletionTurn({message:test.message,locale:(test.locale||'en')});
 const clarificationAttempt=findRelevantStepAttempt(c,session,test.message,(test.locale||'en'),'expands_first_square').attempt;
 const auth=authorize(session,earlyCompletionKind,learnerConfirmsConcernResolved,test.message,(test.locale||'en'),clarificationAttempt,mathAssessment);
 if(auth)resolveLearnerQuestion(session,{turn:count+1,message:test.message,request_id:'actual-request'});
 commitQuestionThreadTurn(session,{turn:count+1,message:test.message,turnRequestId:test.mismatch?'other-request':'actual-request',visibleReply:'Proceed to the next supported step.',options:{}});
 const confirmed=session.questionThreads.threads.filter(x=>x.confirmation);
 const correctTarget=confirmed.length===1&&confirmed[0].origin.turn===count;
 const actual=correctTarget;
 results.push({id:test.id,want:test.want,actual,pass:actual===test.want,authorization:auth,completion_kind:earlyCompletionKind,ack:learnerConfirmsConcernResolved(test.message,(test.locale||'en')),claims:mathAssessment.claims.map(x=>({role:x.role,ownership:x.ownership,syntax:x.syntax,assessment:x.assessment})),observed_errors:mathAssessment.observed_errors,threads:session.questionThreads,solutionCompletion:session.solutionCompletion||null});
}
const result={ack_source_sha256:createHash('sha256').update(fs.readFileSync(root+'/lib/completion-close.js')).digest('hex'),baseline_commit:baseline?'c0b385f':null,source_sha256:createHash('sha256').update(source).digest('hex'),method:'Actual consumer expression extracted unchanged; actual math/ACK/step reader and canonical stage/commit functions. No full HTTP or teaching claim.',external_provider_calls:0,checks:results,passed:results.filter(x=>x.pass).length,total:results.length};
fs.writeFileSync(new URL(baseline?'./q2-independent-concern-confirmation-controls-baseline.json':'./q2-confirmed-concern-teaching-state-independent-ack-regression.json',import.meta.url),JSON.stringify(result,null,2)+'\n');
console.log(JSON.stringify({passed:result.passed,total:result.total,failures:results.filter(x=>!x.pass).map(x=>({id:x.id,want:x.want,actual:x.actual,ack:x.ack,kind:x.completion_kind}))}));
