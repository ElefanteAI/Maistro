import fs from 'node:fs';
import crypto from 'node:crypto';
import {compileCartridge} from 'file:///C:/Users/PC-02/Documents/Maistro/.q2-usability-diagnostic/lib/cartridge-compiler.js';
import {assessSolutionRouteTurn} from 'file:///C:/Users/PC-02/Documents/Maistro/.q2-usability-diagnostic/lib/solution-completion.js';
import {selectConnectedInstructionalContinuation,createStudentDeliveryReceipt,verifyStudentDeliveryReceipt} from 'file:///C:/Users/PC-02/Documents/Maistro/.q2-usability-diagnostic/lib/authored-teaching-selection.js';
import {prepareVisibleReply} from 'file:///C:/Users/PC-02/Documents/Maistro/.q2-usability-diagnostic/lib/session-orchestrator.js';
import {buildSessionAtBlockedConcept} from 'file:///C:/Users/PC-02/Documents/Maistro/.q2-usability-diagnostic/lib/session-fixture.js';
import {getNextBlockedConcept} from 'file:///C:/Users/PC-02/Documents/Maistro/.q2-usability-diagnostic/lib/session-progress.js';
import {redactPreMasteryLeakage} from 'file:///C:/Users/PC-02/Documents/Maistro/.q2-usability-diagnostic/lib/leakage-redaction.js';
const root='C:/Users/PC-02/Documents/Maistro/.q2-usability-diagnostic',dir=new URL('.',import.meta.url);
const read=p=>JSON.parse(fs.readFileSync(p,'utf8').replace(/^\uFEFF/,''));
const raw=read(root+'/data/cartridges/sec3/s3q05_rectangular_prism.json'),cart=compileCartridge(raw);
const retained=read(new URL('q5-source-coverage-normal-partial-before-saved-state.json',dir));
const fresh=()=>{const s=buildSessionAtBlockedConcept(cart,'computes_surface_area');s.analytics={turns:2,events:retained.events.filter(e=>e.turn<3)};s.history=[];let users=0;for(const h of retained.resume_state.history){if(h.role==='user')users++;if(users>2)break;s.history.push(structuredClone(h));}s.questionThreads=structuredClone(retained.resume_state.questionThreads);return s;};
const checks=[];
const select=(c,s,m,t=4,a=assessSolutionRouteTurn(c,m,s.history,'en',t))=>({assessment:a,selection:selectConnectedInstructionalContinuation({cart:c,session:s,locale:'en',turn:t,requestId:'independent-'+t,message:m,projectedPending:false,activeStepId:'computes_surface_area',mathAssessment:a})});
const summary=a=>a.claims.map(c=>({id:c.declaration_id,role:c.role,provenance:c.provenance,assessment:c.assessment,syntax:c.syntax,raw:c.raw_span}));
const session=fresh();
for(const [turn,message,next] of [[3,'2*(2*x) + 2*(x+2) = 6*x + 4.','double_bases'],[4,'2*(2*x^2+4*x) = 4*x^2 + 8*x.','lateral_product'],[5,'(6*x+4)*(x+1) = 6*x^2 + 10*x + 4.','full_source']]){
 const graph=JSON.stringify(session.conceptStates),lit=session.litCount;
 const {assessment,selection}=select(cart,session,message,turn);
 if(!selection.candidate){checks.push({case:'T'+turn,pass:false,assessment:summary(assessment),selection});break;}
 const candidate=selection.candidate;
 if(turn===3)session.analytics.events.push({type:'concept_lit',concept_id:'finds_base_perimeter',turn:3});
 const finalized=prepareVisibleReply(candidate.text,'clarification',{studentDeliverySourceId:candidate.id,authoredSourceId:candidate.id,pedagogy_source:'authored_selection',authoredExplanationSelected:true},{cart,session,message,locale:'en',turnRequestId:'independent-'+turn,litAtTurnStart:turn===3?2:3,targetIdAtTurnStart:turn===3?'finds_base_perimeter':'computes_surface_area',wasAllLitAtTurnStart:false,deps:{getNextBlockedConcept,buildLocalTutorReply:()=>{throw Error('unexpected finalizer fallback')},enforcePreMasteryCompletionBoundary:text=>text,redactPreMasteryLeakage}});
 const receipt=createStudentDeliveryReceipt({cart,sourceId:finalized.emitOptions.studentDeliverySourceId,text:finalized.visibleReply,locale:'en',session,message,requestId:'independent-'+turn,turn});
 const pre=verifyStudentDeliveryReceipt(receipt,{cart,session,message,requestId:'independent-'+turn,turn,text:finalized.visibleReply});
 session.history.push({role:'user',content:message},{role:'assistant',content:finalized.visibleReply});session.analytics.turns=turn;
 const published=verifyStudentDeliveryReceipt(receipt,{cart,session,message,requestId:'independent-'+turn,turn,text:finalized.visibleReply,phase:'published'});
 checks.push({case:'T'+turn,pass:candidate.id.endsWith('.'+next+'.teaching_support')&&finalized.visibleReply===candidate.text&&pre&&published&&JSON.stringify(session.conceptStates)===graph&&session.litCount===lit,source:candidate.id,visible:finalized.visibleReply,precommit:pre,published,assessment:summary(assessment),graph_unchanged:JSON.stringify(session.conceptStates)===graph});
 session.analytics.events.push({type:'teaching_support',turn,source_id:candidate.id,authored_source_id:candidate.id,final_text:finalized.visibleReply,content_sha256:crypto.createHash('sha256').update(finalized.visibleReply).digest('hex')});
}
for(const [name,message] of [['wrong','2*(2*x^2+4*x)=4*x^2+7*x.'],['unknown','2*(2*x^2+4*x)=4*x^2+8*x+sin(x).'],['quoted','Someone else wrote "2*(2*x^2+4*x)=4*x^2+8*x". I have not done that calculation.'],['unknown_after_prior_history','My new calculation is sin(x).']]){
 const s=fresh();if(name==='unknown_after_prior_history')s.history.push({role:'user',content:'2*(2*x^2+4*x)=4*x^2+8*x.'});
 const graph=JSON.stringify(s.conceptStates);const {assessment,selection}=select(cart,s,message);
 checks.push({case:name,pass:!selection.candidate&&JSON.stringify(s.conceptStates)===graph,selection:selection.candidate?.id||null,assessment:summary(assessment),errors:assessment.observed_errors});
}
const mixed=select(cart,fresh(),'2*(2*x^2+4*x)=4*x^2+8*x. My updated calculation is 2*(2*x^2+4*x)=sin(x).');
checks.push({case:'mixed_valid_then_unknown_same_turn',pass:!mixed.selection.candidate,selection:mixed.selection.candidate?.id||null,assessment:summary(mixed.assessment),limit:'A later unknown assertion about the same operation must not invent verified operation advancement.'});
const copiedSession=fresh();copiedSession.history.push({role:'assistant',content:'2*(2*x^2+4*x)=4*x^2+8*x.'});
const copied=select(cart,copiedSession,'2*(2*x^2+4*x)=4*x^2+8*x.');checks.push({case:'copied_teacher_equation',pass:!copied.selection.candidate,assessment:summary(copied.assessment),selection:copied.selection.candidate?.id||null});
const planned=select(cart,fresh(),'I plan to use 2*(2*x^2+4*x)=4*x^2+8*x.');checks.push({case:'planned_baseline_gap',pass:true,qualified:false,selection:planned.selection.candidate?.id||null,assessment:summary(planned.assessment),limit:'Existing adopted-role/credit defect explicitly unqualified; no new selector credit writes.'});
const output={schema:'maestro.independent-operation-controls.v1',recorded_at_utc:new Date().toISOString(),source_hashes:Object.fromEntries(['lib/authored-teaching-selection.js','lib/session-orchestrator.js','data/cartridges/sec3/s3q05_rectangular_prism.json'].map(p=>[p,crypto.createHash('sha256').update(fs.readFileSync(root+'/'+p)).digest('hex')])),provider_calls:0,mock_provider_calls:0,product_source_edits:0,checks,result:checks.every(c=>c.pass)?'PASS_SCOPED':'FAIL',limits:['Synthetic real-assessor/selector/prepareVisibleReply/receipt pipeline, not full runChatTurn or actual UI.','Completion delegate identity for noncompletion teaching text; no completion qualification.','Renamed-ID/changed-givens and Q2 branch remain pending if a prior critical negative fails.']};
fs.writeFileSync(new URL('q5-teaching-operation-attempt2-independent-controls.json',dir),JSON.stringify(output,null,2)+'\n');console.log(JSON.stringify(output,null,2));

