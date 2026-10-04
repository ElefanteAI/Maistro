import fs from 'node:fs';import crypto from 'node:crypto';import {execFileSync} from 'node:child_process';
import {compileCartridge} from 'file:///C:/Users/PC-02/Documents/Maistro/.q2-usability-diagnostic/lib/cartridge-compiler.js';
import {assessSolutionRouteTurn} from 'file:///C:/Users/PC-02/Documents/Maistro/.q2-usability-diagnostic/lib/solution-completion.js';
import {selectConnectedInstructionalContinuation} from 'file:///C:/Users/PC-02/Documents/Maistro/.q2-usability-diagnostic/lib/authored-teaching-selection.js';
import {buildSessionAtBlockedConcept} from 'file:///C:/Users/PC-02/Documents/Maistro/.q2-usability-diagnostic/lib/session-fixture.js';
const root='C:/Users/PC-02/Documents/Maistro/.q2-usability-diagnostic',dir=new URL('.',import.meta.url);
const read=p=>JSON.parse(fs.readFileSync(p,'utf8').replace(/^\uFEFF/,'')),sha=t=>crypto.createHash('sha256').update(t).digest('hex');
const raw=read(root+'/data/cartridges/sec3/s3q05_rectangular_prism.json'),cart=compileCartridge(raw),checks=[];
const fresh=c=>{const s=buildSessionAtBlockedConcept(c,'computes_surface_area');s.analytics={turns:3,events:[]};s.history=[];s.questionThreads={schema:'maestro.question-threads.v1',threads:[],inquiry_interpretations:[]};return s;};
const choose=(c,m)=>{const s=fresh(c),a=assessSolutionRouteTurn(c,m,s.history,'en',4);const out=selectConnectedInstructionalContinuation({cart:c,session:s,message:m,locale:'en',turn:4,requestId:'transfer',projectedPending:false,activeStepId:'computes_surface_area',mathAssessment:a});return {assessment:a,selection:out};};
const renamed=structuredClone(raw);const mapping=new Map(renamed.problem_contract.transformations.items.map((t,i)=>[t.id,'operation_'+(17-i)]));
for(const r of renamed.problem_contract.mathematical_problem.relationships)r.id=mapping.get(r.id);
for(const t of renamed.problem_contract.transformations.items){t.id=mapping.get(t.id);t.relationship_id=mapping.get(t.relationship_id);}
for(const o of renamed.problem_contract.learning_objectives.observations){o.relationship_id=mapping.get(o.relationship_id);o.transformation_id=mapping.get(o.transformation_id);if(o.support_transformation_ids)o.support_transformation_ids=o.support_transformation_ids.map(x=>mapping.get(x));}
const renamedResult=choose(compileCartridge(renamed),'2*(2*x^2+4*x)=4*x^2+8*x.');
checks.push({case:'arbitrary reversed-lexical operation IDs',pass:renamedResult.selection.candidate?.id===`problem_contract.transformations.items.${mapping.get('lateral_product')}.teaching_support`,selected:renamedResult.selection.candidate?.id});
const changed=structuredClone(raw),pc=changed.problem_contract,p=pc.mathematical_problem;
const poly='14*y^2+24*y+4',whole='2*(3*y*(y+2))+(2*(3*y)+2*(y+2))*(y+1)';
p.source_expression=whole;p.expanded_result=poly;p.variables=['y'];
const values={base_area:['3*y*(y+2)','3*y^2+6*y'],base_perimeter:['2*(3*y)+2*(y+2)','8*y+4'],surface_area_components:[whole,'6*y^2+12*y+(8*y+4)*(y+1)'],double_bases:['2*(3*y^2+6*y)','6*y^2+12*y'],lateral_product:['(8*y+4)*(y+1)','8*y^2+12*y+4'],full_source:[whole,poly],matching_choice:[poly,poly]};
for(const r of p.relationships){[r.input,r.output]=values[r.id];r.variables=['y'];}
for(const [i,ch] of p.choices.entries()){ch.expression=i===1?poly:['14*y^2+16*y+4',poly,'14*y^2+4*y+24','14*y^2+20*y+4'][i];ch.display={en:ch.expression,fr:ch.expression};}
for(const t of pc.transformations.items){const [before,after]=values[t.relationship_id];t.before={en:before,fr:before};t.after={en:after,fr:after};if(t.id==='lateral_product')t.help={en:'Make four products: 8y·y, 8y·1, 4·y, and 4·1. Then combine the y terms.',fr:'Écris les quatre produits : 8y·y, 8y·1, 4·y et 4·1. Regroupe ensuite les termes en y.'};}
const changedResult=choose(compileCartridge(changed),'2*(3*y^2+6*y)=6*y^2+12*y.');
checks.push({case:'synthetic changed width3y and variabley',pass:changedResult.selection.candidate?.id==='problem_contract.transformations.items.lateral_product.teaching_support'&&changedResult.assessment.claims.some(c=>c.declaration_id==='double_bases'&&c.assessment==='validated'),selected:changedResult.selection.candidate?.id,text:changedResult.selection.candidate?.text,scope:'In-memory declared hypothetical source fixture; capability transfer only, not booklet migration or actual lesson.'});
const qraw=read(root+'/data/cartridges/sec3/s3q02_polynomial_expansion.json'),qcart=compileCartridge(qraw),qsaved=read(new URL('q2-original-seven-t6-failure-resume-state.json',dir));
const qs={conceptStates:qsaved.concept_states,litCount:Object.values(qsaved.concept_states).filter(x=>x==='LIT').length,totalConcepts:Object.keys(qsaved.concept_states).length,history:[],analytics:{turns:5,events:qsaved.events.filter(e=>e.turn<6)},questionThreads:structuredClone(qsaved.resume_state.questionThreads)};
let users=0;for(const h of qsaved.resume_state.history){if(h.role==='user')users++;if(users>5)break;qs.history.push(structuredClone(h));}
const qm='That answers my question.\nRow 1: 16*x^2*(9*x^2-12*x+4)=144*x^4-192*x^3+64*x^2\nRow 2: -8*x*(9*x^2-12*x+4)=-72*x^3+96*x^2-32*x\nRow 3: 1*(9*x^2-12*x+4)=9*x^2-12*x+4';
const qa=assessSolutionRouteTurn(qcart,qm,qs.history,'en',6),args={cart:qcart,session:qs,message:qm,locale:'en',turn:6,requestId:'q2-parity',projectedPending:false,activeStepId:'collects_like_terms',mathAssessment:qa};
const baseline=execFileSync('git',['-C',root,'show','HEAD:lib/authored-teaching-selection.js'],{encoding:'utf8'});
const baselineModule=await import('data:text/javascript;base64,'+Buffer.from(baseline.replace(/from '\.\//g,`from 'file:///${root}/lib/`)).toString('base64'));
const expected=baselineModule.selectConnectedInstructionalContinuation(args),actual=selectConnectedInstructionalContinuation(args);
checks.push({case:'executable Q2 retained T6 selected-source parity',baseline_sha256:sha(baseline),expected:expected.candidate?.id,actual:actual.candidate?.id,text:actual.candidate?.text,pass:expected.candidate?.id==='problem_contract.transformations.items.full_source.teaching_support'&&actual.candidate?.id===expected.candidate?.id&&actual.candidate?.text===expected.candidate?.text});
const s=fresh(cart),m='2*(2*x^2+4*x)=4*x^2+8*x.',a=assessSolutionRouteTurn(cart,m,[],'en',4),mutated=structuredClone(cart);
mutated.problem_contract.mathematical_problem.relationships.find(r=>r.id==='double_bases').source_reference='different current source';
const stale=selectConnectedInstructionalContinuation({cart:mutated,session:s,message:m,locale:'en',turn:4,projectedPending:false,activeStepId:'computes_surface_area',mathAssessment:a});
checks.push({case:'changed canonical source reference rejects old assessment',pass:!stale.candidate,selected:stale.candidate?.id||null});
const output={schema:'maestro.independent-operation-transfer-controls.v1',recorded_at_utc:new Date().toISOString(),selector_sha256:sha(fs.readFileSync(root+'/lib/authored-teaching-selection.js')),checks,result:checks.every(c=>c.pass)?'PASS_SCOPED':'FAIL',provider_calls:0,mock_provider_calls:0,product_source_edits:0};fs.writeFileSync(new URL('q5-teaching-operation-independent-transfer-controls.json',dir),JSON.stringify(output,null,2)+'\n');console.log(JSON.stringify(output,null,2));
