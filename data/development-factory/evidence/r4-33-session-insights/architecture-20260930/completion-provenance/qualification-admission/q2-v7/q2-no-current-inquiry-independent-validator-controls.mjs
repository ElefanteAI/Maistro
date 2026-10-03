import fs from 'node:fs';import crypto from 'node:crypto';import path from 'node:path';import {fileURLToPath} from 'node:url';
import {validateBoundInquiryInterpretation} from '../../../../../../../../lib/interpretation-clarification.js';
const e=path.dirname(fileURLToPath(import.meta.url)),root=path.resolve(e,'../../../../../../../..');
const leaves=['lib/interpretation-clarification.js','lib/tutor-prompt.js','lib/session-analytics.js','lib/session-orchestrator.js','lib/leakage-redaction.js'];
const sha=p=>crypto.createHash('sha256').update(fs.readFileSync(path.join(root,p))).digest('hex');
const expected=JSON.parse(process.argv[2]||'null');if(!expected)throw Error('All five frozen hashes required');const before=Object.fromEntries(leaves.map(p=>[p,sha(p)]));for(const p of leaves)if(before[p]!==expected[p])throw Error('Freeze mismatch '+p);
const reserved=JSON.parse(fs.readFileSync(path.join(e,'q2-no-current-inquiry-independent-reserved.json'),'utf8'));
const results=[];const check=(id,fn)=>{try{const detail=fn();results.push({id,pass:Boolean(detail.pass),...detail});}catch(e){results.push({id,pass:false,error:String(e.stack||e)});}};
const options=message=>({message,turn:8,turnRequestId:'independent-request-8',locale:'en'});
const payload=(m,scope='no_current_inquiry')=>({inquiry_scope:scope,learner_quote:m,reply:'I have recorded what you stated; unshown work remains unassessed.'});
for(const test of reserved.cases.filter(c=>c.utterance))check(test.id,()=>{const v=validateBoundInquiryInterpretation(JSON.stringify(payload(test.utterance,test.manufactured_scope)),options(test.utterance));const h=crypto.createHash('sha256').update(test.utterance).digest('hex');return{pass:v.allow===true&&v.inquiryScope===test.manufactured_scope&&v.quote===test.utterance&&v.binding?.turn===8&&v.binding?.turnRequestId==='independent-request-8'&&v.binding?.messageSha256===h,validation:v,limits:'Manufactured expected scope checks mechanics only, not model classification.'};});
const m='My terms are written down.';
for(const[id,change]of [
['missing-scope',p=>{delete p.inquiry_scope;}],
['invalid-scope',p=>{p.inquiry_scope='math_correct';}],
['empty-quote',p=>{p.learner_quote='';}],
['outside-quote',p=>{p.learner_quote='somewhere else';}],
['model-supplied-turn',p=>{p.turn=8;}],
['model-supplied-receipt',p=>{p.proof_sha256='0'.repeat(64);}]
])check(id,()=>{const p=payload(m);change(p);const v=validateBoundInquiryInterpretation(JSON.stringify(p),options(m));return{pass:v.allow===false&&v.inquiryScope!=='no_current_inquiry',validation:v};});
check('malformed-json',()=>{const v=validateBoundInquiryInterpretation('not JSON',options(m));return{pass:v.allow===false&&v.inquiryScope!=='no_current_inquiry',validation:v};});
for(const[id,modify]of [
['invalid-engine-turn',o=>{o.turn=0;}],
['missing-engine-request',o=>{o.turnRequestId='';}],
['wrong-current-message',o=>{o.message='a different message';}]
])check(id,()=>{const o=options(m);modify(o);const v=validateBoundInquiryInterpretation(JSON.stringify(payload(m)),o);return{pass:v.allow===false&&v.inquiryScope!=='no_current_inquiry',validation:v};});
check('different-source-text-identity',()=>{const msg='Je note seulement les termes de (7r+2)².',v=validateBoundInquiryInterpretation(JSON.stringify(payload(msg)),{...options(msg),locale:'fr'});return{pass:v.allow&&v.quote===msg&&v.inquiryScope==='no_current_inquiry',validation:v};});
const after=Object.fromEntries(leaves.map(p=>[p,sha(p)]));for(const p of leaves)if(after[p]!==expected[p])throw Error('Source changed '+p);
const result={schema_version:1,reviewer:'GPT-6.1 Sol',source_sha256:after,results,counts:{executed:results.length,passed:results.filter(r=>r.pass).length,failed:results.filter(r=>!r.pass).length},resources:{mock_calls:0,real_provider_calls:0},limits:['Only actual validator API scope and binding controls. No model accuracy, canonical commit, emission or native acceptance from these checks.','Invalid response rejection prevents none authorization but unresolved fallback behavior must be checked through actual consumer separately.']};fs.writeFileSync(path.join(e,'q2-no-current-inquiry-independent-validator-controls-result.json'),JSON.stringify(result,null,2)+'\n');console.log(JSON.stringify({counts:result.counts,failures:results.filter(r=>!r.pass)},null,2));

