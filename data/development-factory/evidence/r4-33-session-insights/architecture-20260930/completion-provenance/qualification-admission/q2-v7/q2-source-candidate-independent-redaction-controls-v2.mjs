import fs from 'node:fs';
import crypto from 'node:crypto';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {compileCartridge} from '../../../../../../../../lib/cartridge-compiler.js';
import {createSessionAnalytics} from '../../../../../../../../lib/session-analytics.js';
import {acceptedAlgebraicResultFacts,acceptedSolutionCompletion,assessSolutionCompletion,createSolutionCompletionProvenance} from '../../../../../../../../lib/solution-completion.js';
import {classifyLearnerIntent,classifyStudentMove} from '../../../../../../../../lib/student-move-classifier.js';
import {redactPreMasteryLeakage,buildLitConceptLeakageExceptions} from '../../../../../../../../lib/leakage-redaction.js';
const e=path.dirname(fileURLToPath(import.meta.url));const root=path.resolve(e,'../../../../../../../..');
const read=n=>JSON.parse(fs.readFileSync(path.join(e,n),'utf8'));
const sha=b=>crypto.createHash('sha256').update(b).digest('hex');
const expected=JSON.parse(process.argv[2]||'null');if(!expected)throw Error('Frozen hashes required');
const sources=Object.keys(expected);
const hashes=()=>Object.fromEntries(sources.map(p=>[p,sha(fs.readFileSync(path.join(root,p)))]));
for(const [p,h]of Object.entries(hashes()))if(h!==expected[p])throw Error('Source mismatch: '+p);
const raw=JSON.parse(fs.readFileSync(path.join(root,'data/cartridges/sec3/s3q02_polynomial_expansion.json'),'utf8'));
const cart=compileCartridge(raw),native=read('q2-t3-frozen-native-journey-result.json'),snap=native.pre_restart_private_snapshot;
const clone=structuredClone;
const records=[];function check(id,scope,fn){try{const r=fn();records.push({id,scope,pass:Boolean(r.pass),actual:r});}catch(e){records.push({id,scope,pass:false,error:String(e.stack||e)});}}
const replay=()=>({history:clone(snap.resume_state.history),solutionCompletion:clone(snap.solution_completion),solutionCompletionProvenance:clone(snap.solution_completion.provenance),questionThreads:clone(snap.resume_state.questionThreads),conceptStates:clone(snap.concept_states),analytics:{...createSessionAnalytics(),turns:7,events:clone(snap.events)},litCount:2,totalConcepts:5,openConcernPending:false});
const live=()=>{const s=replay();s.history=s.history.slice(0,13);s.analytics.turns=6;s.solutionCompletion=null;s.solutionCompletionProvenance=null;s.solutionCompletion=assessSolutionCompletion(cart,s,native.turns[6].student,'en');return s;};
const red=(s,reply='The result matches choice B. Steps you did not show remain unassessed.',c=cart,loc='en',msg='')=>redactPreMasteryLeakage(reply,c,s,loc,{studentMessage:msg,includeAcceptedAlgebraicFacts:true});
check('saved-certified-English','redaction',()=>{const s=replay(),r=red(s);return{pass:r.includes('choice B')&&r.includes('unassessed'),reply:r,facts:acceptedAlgebraicResultFacts(cart,s).length};});
check('saved-certified-French','redaction',()=>{const s=replay(),r=red(s,'Le résultat correspond à la réponse B. Les étapes non présentées restent non évaluées.',cart,'fr');return{pass:r.includes('réponse B')&&r.includes('non évaluées'),reply:r};});
check('no-proof-no-choice','redaction',()=>{const s=replay();s.solutionCompletion=null;s.solutionCompletionProvenance=null;const r=red(s);return{pass:!r.includes('choice B'),reply:r};});
check('tampered-proof','redaction',()=>{const s=replay();s.solutionCompletion.proof_sha256='0'.repeat(64);const r=red(s);return{pass:!r.includes('choice B'),reply:r};});
check('changed-source','redaction',()=>{const s=replay(),c=clone(cart);c.problem_contract.mathematical_problem.source_expression='(5*z-3)^2';const r=red(s,undefined,c);return{pass:!r.includes('choice B'),reply:r};});
check('unknown-whole-display','redaction',()=>{const s=replay(),c=clone(cart);c.problem_contract.mathematical_problem.choices.find(x=>x.id==='B').display.en='cos(0)+'+c.problem_contract.mathematical_problem.expanded_result;const r=red(s,undefined,c);return{pass:acceptedAlgebraicResultFacts(c,s).length===0&&!r.includes('choice B'),reply:r};});
check('later-wrong-current-result','redaction',()=>{const s=replay();s.history.push({role:'user',content:'My final expanded result is 144x^4+264x^3+169x^2-44x+4. I choose A.',turn:8});s.analytics.turns=8;const r=red(s);return{pass:!acceptedSolutionCompletion(cart,s)&&!r.includes('choice B'),reply:r};});
check('later-unsupported-result','redaction',()=>{const s=replay();s.history.push({role:'user',content:'My final answer is cos(x)+144x^4-264x^3+169x^2-44x+4. I choose B.',turn:8});s.analytics.turns=8;const r=red(s);return{pass:!acceptedSolutionCompletion(cart,s)&&!r.includes('choice B'),reply:r};});
check('neighbor-unearned-leak','redaction',()=>{const s=replay(),c=clone(cart);c.guardrails.leakage_patterns.en.push('secret-other-result');const r=red(s,'The result matches choice B. The secret-other-result is known.',c);return{pass:r.includes('choice B')&&!r.includes('secret-other-result'),reply:r};});
check('zero-graph-certified-choice','redaction',()=>{const s=replay();for(const k of Object.keys(s.conceptStates))s.conceptStates[k]='UNLIT';s.litCount=0;const r=red(s);return{pass:r.includes('choice B'),reply:r};});
check('read-only-saved-view','immutability',()=>{const s=replay(),before=JSON.stringify({s,cart});red(s);buildLitConceptLeakageExceptions(cart,s);return{pass:before===JSON.stringify({s,cart})};});
check('all-method-limits-preserved','immutability',()=>{const s=replay(),before=clone(s);red(s);return{pass:JSON.stringify(s.conceptStates)===JSON.stringify(before.conceptStates)&&s.litCount===2&&JSON.stringify(s.questionThreads)===JSON.stringify(before.questionThreads)&&JSON.stringify(s.solutionCompletion)===JSON.stringify(before.solutionCompletion)};});
const queries=[
['fresh-method-question','My result matches B. Why do the two cross-products have the same sign?'],
['reasoning-check','My result matches B. Can you check my reasoning?'],
['different-polynomial','My result matches B. How would I expand (5z-3)^2?'],
['quoted-terminal-plus-current-question',"The booklet says 'I am finished.' Why is the sign negative?"],
['no-questionmark-support','My result matches B. Please help me check the reasoning I used.'],
['French-fresh-question','Mon résultat correspond à B. Pourquoi les deux produits croisés sont-ils négatifs ?']
];
const transfer=clone(cart);transfer.question_id='independent-terminal-z';transfer.final_answer='D';const problem={variables:['z'],source_expression:'(5*z-3)^2',expanded_result:'25*z^2-30*z+9',matching_choice_id:'D',equivalence_contract:'polynomial_equivalence',required_form:'expanded',choices:[{id:'D',expression:'25*z^2-30*z+9',display:{en:'25z²−30z+9',fr:'25z²−30z+9'}}],relationships:[{id:'z_source',input:'(5*z-3)^2',output:'25*z^2-30*z+9',variables:['z'],origin:'source_solution',source_reference:'independent source',role:'source_result'},{id:'z_choice',input:'25*z^2-30*z+9',output:'25*z^2-30*z+9',variables:['z'],origin:'source_solution',source_reference:'independent choice',role:'choice_match'}]};
transfer.problem_contract.mathematical_problem=problem;transfer.math_relationships=clone(problem.relationships);transfer.solution_routes=[{id:'z_result',label:{en:'Held-out expanded result',fr:'Résultat développé réservé'},proof_contract:'expanded_result_and_choice',source_expression:problem.source_expression,variables:['z'],evidence_requirements:[{type:'expression_equivalence',expected:problem.expanded_result,variables:['z'],required_form:'expanded'}],relationships:clone(problem.relationships),completion_explanation:{en:'Your stated result matches D; unshown work remains unassessed.',fr:'Le résultat correspond à D; les étapes restent non évaluées.'}}];
transfer.concepts={result:{description:{en:'result',fr:'résultat'},depends_on:[],evidence_validations:[{type:'expression_equivalence',expected:problem.expanded_result,variables:['z'],required_form:'expanded'}]},choice:{description:{en:'choice',fr:'choix'},depends_on:['result'],requires_choice_letter:true,evidence_keywords:{en:['choice D'],fr:['réponse D']}}};transfer.concept_order=['result','choice'];transfer.guardrails={...transfer.guardrails,leakage_patterns:{en:['choice D','25z²−30z+9'],fr:['réponse D','25z²−30z+9']}};delete transfer.solution_path_bindings;
const generate=(c,m)=>{const s={history:[],analytics:createSessionAnalytics(),conceptStates:{result:'UNLIT',choice:'BLOCKED'},litCount:0,totalConcepts:2,openConcernPending:false};s.solutionCompletion=assessSolutionCompletion(c,s,m,'en');s.solutionCompletionProvenance=createSolutionCompletionProvenance(s.solutionCompletion,1,'2026-10-03T07:00:00.000Z');return s;};
check('renamed-givens-option','redaction',()=>{const m='My result is 25z^2-30z+9. I choose D.',s=generate(transfer,m),r=red(s,'The result matches choice D. Unshown steps remain unassessed.',transfer);return{pass:!!s.solutionCompletion&&acceptedAlgebraicResultFacts(transfer,s).length===2&&r.includes('choice D'),reply:r};});
check('reordered-equivalent-transfer','redaction',()=>{const m='My result is 9-30z+25z^2. I choose D.',s=generate(transfer,m),r=red(s,'The result matches choice D.',transfer);return{pass:!!s.solutionCompletion&&r.includes('choice D'),reply:r};});
check('transfer-wrong-choice','redaction',()=>{const s=generate(transfer,'My result is 25z^2-30z+9. I choose A.'),r=red(s,'The result matches choice D.',transfer);return{pass:!s.solutionCompletion&&!r.includes('choice D'),reply:r};});
const numeric=JSON.parse(fs.readFileSync(path.join(root,'data/cartridges/sec4/s4q17_trapezoid_area.json'),'utf8'));const bench=JSON.parse(fs.readFileSync(path.join(root,'data/benchmarks/lessons/s4q17_normal_2026-09-12T22-20-47-874Z.json'),'utf8'));
const n={history:[{role:'assistant',content:bench.start.attempt.json.response},{role:'user',content:bench.turns[0].submitted_message},{role:'assistant',content:bench.turns[0].tutor_response}],analytics:createSessionAnalytics(),conceptStates:Object.fromEntries(Object.keys(numeric.concepts).map(k=>[k,'UNLIT'])),litCount:0,totalConcepts:Object.keys(numeric.concepts).length};
n.solutionCompletion=assessSolutionCompletion(numeric,n,bench.turns[1].submitted_message,'en');
check('existing-numeric-certificate-exceptions','numeric',()=>{const ex=buildLitConceptLeakageExceptions(numeric,n),expected=Object.values(numeric.concepts).filter(c=>c.numeric_validation).map(c=>String(c.numeric_validation.expected));const r=red(n,'The supported area is '+numeric.concepts.computes_area.numeric_validation.expected+'.',numeric);return{pass:!!n.solutionCompletion&&ex.has(String(numeric.concepts.computes_area.numeric_validation.expected)),expected,exceptions:[...ex],reply:r};});
check('old-identical-proof-redaction-not-current-gate','redaction-only',()=>{const s=replay();s.history.push({role:'user',content:native.turns[6].student,turn:8});s.analytics.turns=8;const facts=acceptedAlgebraicResultFacts(cart,s);return{pass:facts.length===2&&facts.every(f=>f.turn===7),facts_turns:facts.map(f=>f.turn),limits:'Historical accepted result may stay visible. No claim of current terminal authority from this pure redaction check.'};});
const after=hashes();for(const[p,h]of Object.entries(after))if(h!==expected[p])throw Error('Source changed during execution: '+p);
const out={schema_version:1,reviewer:'GPT-6.1 Sol',source_sha256:after,records,counts:{executed:records.length,passed:records.filter(r=>r.pass).length,failed:records.filter(r=>!r.pass).length},resources:{mock_calls:0,real_provider_calls:0,external_calls:0},limits:['Production redaction/certificate/classification API checks; classification cases alone do not prove orchestrator dispatch.','Terminal positive, pending/uncertainty, stale-current gate and rejected-emission need concrete source/consumer evidence separately.']};
fs.writeFileSync(path.join(e,'q2-source-candidate-independent-redaction-controls-v2-result.json'),JSON.stringify(out,null,2)+'\n');
console.log(JSON.stringify({counts:out.counts,failures:records.filter(r=>!r.pass)},null,2));




