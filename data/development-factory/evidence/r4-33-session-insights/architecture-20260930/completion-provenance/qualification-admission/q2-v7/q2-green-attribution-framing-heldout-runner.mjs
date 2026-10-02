import fs from 'node:fs/promises';
import path from 'node:path';
import {pathToFileURL,fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
const root=process.cwd(),evidence=path.dirname(fileURLToPath(import.meta.url)),mode=process.argv[2]||'candidate';
const sha=s=>createHash('sha256').update(s).digest('hex');
let original;
if(mode==='correction1-baseline'){
  original=execFileSync('git',['show','HEAD:lib/learner-math-assessment.js'],{cwd:root,encoding:'utf8'});
  const patch=await fs.readFile(path.join(evidence,'q2-green-attribution-correction1.patch'),'utf8');
  const lines=patch.replace(/\r\n/g,'\n').split('\n');let before=[],after=[],active=false;
  const apply=()=>{if(!before.length&&!after.length)return;const a=before.join('\n'),b=after.join('\n');if(!original.includes(a))throw Error('Exact correction1 patch context absent');original=original.replace(a,b);before=[];after=[];};
  for(const line of lines){if(line.startsWith('@@')){apply();active=true;continue;}if(!active)continue;if(line.startsWith(' ')){before.push(line.slice(1));after.push(line.slice(1));}else if(line.startsWith('-'))before.push(line.slice(1));else if(line.startsWith('+'))after.push(line.slice(1));}apply();
  if(sha(original)!=='9ea7fd07b684e9ff4c44c8def52036fe92da90aa7772ab40716904ddcaa8eb4f')throw Error('Correction1 source identity mismatch');
}else original=await fs.readFile(path.join(root,'lib/learner-math-assessment.js'),'utf8');
const rewrite=(text,special={})=>text.replace(/(['"])\.\/([^'"]+)\1/g,(_,quote,name)=>quote+(special[name]||pathToFileURL(path.join(root,'lib',name)).href)+quote);
const assessmentUrl='data:text/javascript;base64,'+Buffer.from(rewrite(original)).toString('base64');
const assessment=await import(assessmentUrl);
const completionOriginal=execFileSync('git',['show','HEAD:lib/solution-completion.js'],{cwd:root,encoding:'utf8'});
const completion=await import('data:text/javascript;base64,'+Buffer.from(rewrite(completionOriginal,{'learner-math-assessment.js':assessmentUrl})).toString('base64'));
const inputBytes=await fs.readFile(path.join(evidence,'q2-green-attribution-framing-heldout.json'),'utf8'),input=JSON.parse(inputBytes),results=[];
for(const c of input.cases){
 const r=assessment.assessLearnerMathTurn({message:c.message,history:c.history||[],locale:c.locale||'en',turn:4,declarations:[input.declaration]});const e=c.expected,checks={};
 if(e.errors!==undefined)checks.errors=r.observed_errors.length===e.errors;
 if(e.whole_validated)checks.whole_validated=r.claims.some(p=>p.ownership==='whole_result'&&p.assessment==='validated');
 if(e.no_validated)checks.no_validated=r.claims.every(p=>p.assessment!=='validated');
 if(e.no_adopted_credit)checks.no_adopted_credit=r.claims.every(p=>p.role!=='adopted'||p.assessment!=='validated');
 if(e.no_independent_validated)checks.no_independent_validated=r.claims.every(p=>p.provenance!=='independent'||p.assessment!=='validated');
 if(e.copied)checks.copied=r.claims.some(p=>p.provenance==='tutor_supplied');
 if(e.retain_unknown)checks.retain_unknown=r.claims.some(p=>p.assessment==='unknown'&&p.raw_clause.includes('mystery'));
 if(e.retain_fragment)checks.retain_fragment=r.claims.some(p=>p.raw_span.includes(e.retain_fragment)||p.assertion_input?.includes(e.retain_fragment));
 if(e.framing_unknown)checks.framing_unknown=r.claims.some(p=>p.assessment==='validated'&&(p.framing_assessment==='unknown'||p.framing?.assessment==='unknown'));
 if(e.no_inferred_relation)checks.no_inferred_relation=r.claims.every(p=>p.ownership!=='relationship'&&p.antecedent_claim_ids.length===0);
 if(e.retained_prefix)checks.retained_prefix=r.claims.some(p=>p.framing_prefix===e.retained_prefix&&p.framing_start===0&&p.framing_end===e.retained_prefix.length&&p.raw_clause.startsWith(e.retained_prefix)&&p.raw_start===c.message.indexOf(p.raw_span)&&p.raw_end===p.raw_start+p.raw_span.length);
 results.push({id:c.id,pass:Object.values(checks).every(Boolean),checks,assessment:r});
}
const cartBytes=await fs.readFile(path.join(root,'data/cartridges/sec3/s3q02_polynomial_expansion.json'),'utf8'),cart=JSON.parse(cartBytes),complete=[];
for(const c of input.completion_cases){const receipt=completion.assessSolutionCompletion(cart,{history:c.prior},c.message,'en');complete.push({id:c.id,pass:Boolean(receipt)===c.expected_receipt,receipt});}
const output={schema:'q2-green-attribution-framing-independent-result.v1',mode,source_sha256:sha(original),completion_source_sha256:sha(completionOriginal),input_sha256:sha(inputBytes),cartridge_sha256:sha(cartBytes),metrics:{assertions:{cases:results.length,passed:results.filter(r=>r.pass).length},completion:{cases:complete.length,passed:complete.filter(r=>r.pass).length}},results,completion:complete,resources:{provider_calls:0,source_edits:0}};
const filename=path.join(evidence,`q2-green-attribution-framing-heldout-${mode}-result.json`);await fs.writeFile(filename,JSON.stringify(output,null,2)+'\n');console.log(JSON.stringify({mode,source_sha256:output.source_sha256,input_sha256:output.input_sha256,metrics:output.metrics,result:filename}));
