import fs from 'node:fs/promises';
import path from 'node:path';
import {pathToFileURL,fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';

const root=process.cwd(), evidence=path.dirname(fileURLToPath(import.meta.url));
const mode=process.argv[2]||'baseline';
const sha=s=>createHash('sha256').update(s).digest('hex');
const baseline=mode==='baseline';
const original=baseline?execFileSync('git',['show','HEAD:lib/learner-math-assessment.js'],{cwd:root,encoding:'utf8'}):await fs.readFile(path.join(root,'lib/learner-math-assessment.js'),'utf8');
const rewrite=(text,special={})=>text.replace(/(['"])\.\/([^'"]+)\1/g,(_,quote,name)=>quote+(special[name]||pathToFileURL(path.join(root,'lib',name)).href)+quote);
const assessmentUrl='data:text/javascript;base64,'+Buffer.from(rewrite(original)).toString('base64');
const assessment=await import(assessmentUrl);
const completionOriginal=execFileSync('git',['show','HEAD:lib/solution-completion.js'],{cwd:root,encoding:'utf8'});
const completion=await import('data:text/javascript;base64,'+Buffer.from(rewrite(completionOriginal,{'learner-math-assessment.js':assessmentUrl})).toString('base64'));
const inputBytes=await fs.readFile(path.join(evidence,'q2-green-attribution-heldout.json'),'utf8');
const input=JSON.parse(inputBytes),results=[];
const framingIds=new Set(['retained_competent','different_unmarked_contributions']);
for(const c of input.cases){
  const result=assessment.assessLearnerMathTurn({message:c.message,history:c.history||[],locale:c.locale||'en',turn:3,declarations:[input.declarations[c.declaration]]});
  const checks={};const e=c.expected;
  if(e.observed_errors!==undefined)checks.error_count=result.observed_errors.length===e.observed_errors;
  if(e.whole_validated)checks.whole_validated=result.claims.some(p=>p.ownership==='whole_result'&&p.assessment==='validated');
  if(e.whole_contradicted)checks.whole_contradicted=result.claims.some(p=>p.ownership==='whole_result'&&p.assessment==='contradicted');
  if(e.relationship_validated)checks.relationship_validated=result.claims.some(p=>p.ownership==='relationship'&&p.assessment==='validated');
  if(e.relationship_contradicted)checks.relationship_contradicted=result.claims.some(p=>p.ownership==='relationship'&&p.assessment==='contradicted');
  if(e.no_invented_global_relationship){
    checks.no_false_global_error=result.observed_errors.length===0;
    checks.no_false_claim_verdict=!result.claims.some(p=>p.assessment==='contradicted'||p.math_verdict?.assessment==='contradicted');
  }
  if(e.full_unsupported_payload_preserved)checks.full_unknown=result.claims.some(p=>p.syntax==='unsupported'&&p.raw_span.includes('mystery(y)'));
  if(e.tutor_supplied_provenance)checks.provenance=result.claims.some(p=>p.provenance==='tutor_supplied');
  if(e.no_independent_work_credit)checks.no_independent_validated=!result.claims.some(p=>p.provenance==='independent'&&p.assessment==='validated');
  if(e.no_performed_work_credit)checks.no_performed_validated=!result.claims.some(p=>p.role==='adopted'&&p.assessment==='validated');
  if(e.preserve_existing_whole_result_acceptance)checks.whole_validated=result.claims.some(p=>p.ownership==='whole_result'&&p.assessment==='validated');
  if(e.preserve_existing_whole_error_detection)checks.whole_current_eligibility=result.claims.some(p=>p.ownership==='whole_result'&&['contradicted','unknown'].includes(p.assessment));
  const framing={};
  if(framingIds.has(c.id))framing.complete_correct_result=result.claims.some(p=>p.ownership==='whole_result'&&p.assessment==='validated');
  results.push({id:c.id,checks,pass:Object.values(checks).every(Boolean),framing_correction2:framing,assessment:result});
}
const cartBytes=await fs.readFile(path.join(root,'data/cartridges/sec3/s3q02_polynomial_expansion.json'),'utf8');
const cart=JSON.parse(cartBytes);
const good='My final result is 144x^4-264x^3+169x^2-44x+4. I chose B.';
const wrongBare='144x^4-264x^3+169x^2+44x+4. I chose B.';
const prior=[{role:'user',content:good}];
const resurrection=completion.assessSolutionCompletion(cart,{history:prior},wrongBare,'en');
const first=completion.assessSolutionCompletion(cart,{history:[]},good,'en');
const restored=first&&completion.acceptedSolutionCompletion(cart,{history:[{role:'user',content:good},{role:'user',content:wrongBare}],solutionCompletion:first});
const stale=[{id:'new_unknown_cannot_resurrect_old_correct',pass:resurrection===null,receipt:resurrection},{id:'new_unknown_invalidates_earlier_receipt',pass:Boolean(first)&&restored===null,initial_receipt_created:Boolean(first),receipt:restored}];
const falseIds=['retained_competent','different_unmarked_contributions','french_unmarked_contributions','ambiguous_unmarked_fragment'];
const genuineIds=['explicit_wrong_final','explicit_wrong_relationship'];
const validIds=['explicit_correct_final','valid_local_relationship','implicit_supported_whole_work','bare_known_whole_answer_correct','valid_alternative_form'];
const select=ids=>results.filter(r=>ids.includes(r.id));
const metrics={false_attribution:{cases:falseIds.length,passed:select(falseIds).filter(r=>r.assessment.observed_errors.length===0).length,false_errors:select(falseIds).reduce((n,r)=>n+r.assessment.observed_errors.length,0)},genuine_errors:{cases:genuineIds.length,detected:select(genuineIds).filter(r=>r.assessment.observed_errors.length===1).length},valid_work:{cases:validIds.length,preserved:select(validIds).filter(r=>r.pass).length},stale_completion:{cases:stale.length,passed:stale.filter(r=>r.pass).length},framing_correction2:{cases:framingIds.size,passed:results.filter(r=>framingIds.has(r.id)&&Object.values(r.framing_correction2).every(Boolean)).length},all_heldouts:{cases:results.length,passed:results.filter(r=>r.pass).length}};
const output={schema:'q2-green-attribution-independent-result.v1',mode,head:execFileSync('git',['rev-parse','HEAD'],{cwd:root,encoding:'utf8'}).trim(),source_sha256:sha(original),completion_source_sha256:sha(completionOriginal),cartridge_sha256:sha(cartBytes),input_sha256:sha(inputBytes),dependency_loading:'Exact assessment/HEAD completion sources imported through data URLs; unchanged existing dependencies resolved to repository lib paths',metrics,results,stale_completion:stale,resources:{provider_calls:0,source_edits:0}};
const filename=path.join(evidence,`q2-green-attribution-heldout-${mode}-result.json`);await fs.writeFile(filename,JSON.stringify(output,null,2)+'\n');
console.log(JSON.stringify({mode,source_sha256:output.source_sha256,input_sha256:output.input_sha256,metrics,result:filename}));
