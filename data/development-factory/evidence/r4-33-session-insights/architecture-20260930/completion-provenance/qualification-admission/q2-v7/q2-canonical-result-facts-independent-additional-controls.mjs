import fs from 'node:fs';
import crypto from 'node:crypto';
import {compileCartridge} from '../../../../../../../../lib/cartridge-compiler.js';
import {buildInitialSession} from '../../../../../../../../lib/session-fixture.js';
import {createSessionAnalytics,buildTutorDebrief} from '../../../../../../../../lib/session-analytics.js';
import {acceptedAlgebraicResultFacts,assessSolutionCompletion,snapshotSolutionCompletion} from '../../../../../../../../lib/solution-completion.js';
const read=p=>JSON.parse(fs.readFileSync(p,'utf8'));
const base=new URL('.',import.meta.url);
const actual=read(new URL('q2-t3-frozen-native-journey-result.json',base));
const p=actual.pre_restart_private_snapshot;
const cart=compileCartridge(read('data/cartridges/sec3/s3q02_polynomial_expansion.json'));
const session={history:structuredClone(p.resume_state.history),solutionCompletion:structuredClone(p.solution_completion),solutionCompletionProvenance:structuredClone(p.solution_completion.provenance),conceptStates:structuredClone(p.concept_states),questionThreads:structuredClone(p.resume_state.questionThreads),analytics:{...createSessionAnalytics(),turns:7,events:structuredClone(p.events)},litCount:2,totalConcepts:5};
const records=[];function check(id,pass,actual){records.push({id,pass:Boolean(pass),actual});}
const before=JSON.stringify({cart,session});
const facts=acceptedAlgebraicResultFacts(cart,session,'en');
check('canonical-direct-producer-equals-consumer',JSON.stringify(facts)===JSON.stringify(buildTutorDebrief(session,cart,'en').verified_solution_results),facts);
check('exact-original-proof-and-assisted-chronology',facts.length===2&&facts.every(f=>f.turn===7&&f.accepted_at==='2026-10-03T05:28:27.771Z'&&f.result_origin==='assisted'&&f.proof_sha256===p.solution_completion.proof_sha256&&f.source_sha256===p.solution_completion.source_sha256&&f.contract_sha256===p.solution_completion.contract_sha256),facts);
check('two-distinct-source-role-identities',facts.length===2&&facts[0].relationship_id!==facts[1].relationship_id&&facts.map(x=>x.role).join(',')==='source_result,choice_match',facts);
acceptedAlgebraicResultFacts(cart,session,'fr');
check('producer-does-not-mutate-source-or-session',before===JSON.stringify({cart,session}),{mutated:before!==JSON.stringify({cart,session})});
for(const [id,mutate] of [
 ['source-variables-conflict',c=>c.solution_routes[0].relationships.find(r=>r.role==='source_result').variables=['z']],
 ['duplicated-selected-choice-identity',c=>c.problem_contract.mathematical_problem.choices.push(structuredClone(c.problem_contract.mathematical_problem.choices.find(x=>x.id==='B')))],
 ['missing-current-provenance',(_c,s)=>{s.solutionCompletionProvenance=null;delete s.solutionCompletion.provenance;}],
 ['unsupported-whole-source-field',c=>c.problem_contract.mathematical_problem.source_expression='cos(0)+'+c.problem_contract.mathematical_problem.source_expression],
]){const c=structuredClone(cart),s=structuredClone(session);mutate(c,s);const r=acceptedAlgebraicResultFacts(c,s,'en');check(id,r.length===0,r);}
const q17=read('data/cartridges/sec4/s4q17_trapezoid_area.json');
const lesson=read('data/benchmarks/lessons/s4q17_normal_2026-09-12T22-20-47-874Z.json');
const numeric=buildInitialSession(q17);numeric.analytics=createSessionAnalytics();
numeric.history=[{role:'assistant',content:lesson.start.attempt.json.response},{role:'user',content:lesson.turns[0].submitted_message},{role:'assistant',content:lesson.turns[0].tutor_response}];
numeric.solutionCompletion=assessSolutionCompletion(q17,numeric,lesson.turns[1].submitted_message,'en');
const numericBefore=JSON.stringify(numeric);const nrows=buildTutorDebrief(numeric,q17,'en').verified_solution_results;
const expected=[{concept_id:'finds_bd',quantity_label:'BD'},{concept_id:'finds_height',quantity_label:'height'},{concept_id:'computes_area',quantity_label:'area'}];
check('existing-numeric-live-projection-unchanged',!!numeric.solutionCompletion&&JSON.stringify(nrows)===JSON.stringify(expected),{receipt:!!numeric.solutionCompletion,rows:nrows});
check('numeric-producer-is-not-algebraic-certification',acceptedAlgebraicResultFacts(q17,numeric,'en').length===0&&numericBefore===JSON.stringify(numeric),{rows:acceptedAlgebraicResultFacts(q17,numeric,'en')});
const saved={...numeric,history:[],solutionCompletion:snapshotSolutionCompletion(q17,numeric)};
check('existing-numeric-snapshot-projection-unchanged',JSON.stringify(buildTutorDebrief(saved,q17,'en').verified_solution_results)===JSON.stringify(expected),buildTutorDebrief(saved,q17,'en').verified_solution_results);
const changed=structuredClone(q17);changed.concepts.finds_bd.numeric_validation.expected=30;
check('numeric-changed-source-remains-invalid',buildTutorDebrief(numeric,changed,'en').verified_solution_results.length===0,buildTutorDebrief(numeric,changed,'en').verified_solution_results);
check('numeric-no-receipt-remains-unassessed',buildTutorDebrief({...numeric,solutionCompletion:null},q17,'en').verified_solution_results.length===0,[]);
const hash=file=>crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
const result={schema:'maestro-independent-canonical-facts-additional-controls-v1',source_sha256:{completion:hash('lib/solution-completion.js'),analytics:hash('lib/session-analytics.js')},observation_sha256:hash(new URL('q2-t3-frozen-native-journey-result.json',base)),records,counts:{executed:records.length,passed:records.filter(x=>x.pass).length,failed:records.filter(x=>!x.pass).length},resources:{provider_calls:0,mock_calls:0,external_calls:0},limits:['Production module API execution; native UI/restart requires root proof.','Numeric inputs reuse retained existing Q17 regression evidence; not a new product provider lesson.']};
fs.writeFileSync(new URL('q2-canonical-result-facts-independent-additional-controls-result.json',base),JSON.stringify(result,null,2)+'\n');
console.log(JSON.stringify({counts:result.counts,failures:records.filter(x=>!x.pass)},null,2));
