import fs from 'node:fs';
import assert from 'node:assert/strict';
import { studentProgressLabel } from '../../../../../../../../lib/session-progress.js';
import { compileCartridge } from '../../../../../../../../lib/cartridge-compiler.js';
const root='../../../../../../../../';
const cart=compileCartridge(JSON.parse(fs.readFileSync(new URL(root+'data/cartridges/sec3/s3q02_polynomial_expansion.json',import.meta.url),'utf8')));
const e='data/development-factory/evidence/r4-33-session-insights/architecture-20260930/completion-provenance/qualification-admission/q2-v7/';
const outputs=[];
for(const file of ['q2-structured-normal-current-tutor-export.json','q2-structured-normal-current-tutor-reopened-export.json']){
 const ex=JSON.parse(fs.readFileSync(new URL(root+e+file,import.meta.url),'utf8'));
 const session={solutionCompletion:ex.solution_completion,openConcernPending:ex.open_concern_pending,history:[],litCount:5,totalConcepts:5,conceptStates:ex.concept_states||{}};
 const accepted=studentProgressLabel(cart,session,'en');
 const acceptedFr=studentProgressLabel(cart,session,'fr');
 assert.equal(accepted,'Solution verified — a question remains open');
 assert.equal(acceptedFr,'Résultat vérifié — une question reste ouverte');
 outputs.push({case:file,sessionComplete:ex.session_complete,openConcern:ex.open_concern_pending,receiptAccepted:true,labelEn:accepted,labelFr:acceptedFr});
}
const actual=JSON.parse(fs.readFileSync(new URL(root+e+'q2-structured-normal-current-tutor-export.json',import.meta.url),'utf8'));
const completed={solutionCompletion:actual.solution_completion,openConcernPending:false,history:[],litCount:5,totalConcepts:5,conceptStates:actual.concept_states||{}};
assert.equal(studentProgressLabel(cart,completed,'en'),'Solution verified');
assert.equal(studentProgressLabel(cart,completed,'fr'),'Résultat vérifié');
outputs.push({case:'verified-and-complete',en:studentProgressLabel(cart,completed,'en'),fr:studentProgressLabel(cart,completed,'fr')});
for(const locale of ['en','fr']){
 const pending={openConcernPending:true,history:[],litCount:5,totalConcepts:5,conceptStates:actual.concept_states||{}};
 const label=studentProgressLabel(cart,pending,locale);
 assert.equal(label,locale==='fr'?'Progrès enregistrés — une question reste ouverte':'Progress recorded — a question remains open');
 outputs.push({case:'unverified-pending-'+locale,label});
}
const unverified={history:[],litCount:0,totalConcepts:5,conceptStates:Object.fromEntries(cart.concept_order.map(id=>[id,'BLOCKED']))};
assert.equal(studentProgressLabel(cart,unverified,'en'),'Step 1/5: Expands first square');
assert.ok(studentProgressLabel(cart,unverified,'fr').startsWith('Étape 1/5 :'));
outputs.push({case:'unverified-incomplete-en-fr',en:studentProgressLabel(cart,unverified,'en'),fr:studentProgressLabel(cart,unverified,'fr')});
const legacyCart={question_id:'legacy',concept_order:['a'],concepts:{a:{}}};
const legacyComplete={history:[],litCount:1,totalConcepts:1,conceptStates:{a:'LIT'}};
assert.equal(studentProgressLabel(legacyCart,legacyComplete,'en'),'Complete');
assert.equal(studentProgressLabel(legacyCart,legacyComplete,'fr'),'Terminé');
outputs.push({case:'legacy-graph-complete-en-fr',en:studentProgressLabel(legacyCart,legacyComplete,'en'),fr:studentProgressLabel(legacyCart,legacyComplete,'fr')});const result={schema:'q2-progress-label-attempt1-check.v1',providerCalls:0,checks:outputs};
fs.writeFileSync(new URL('./q2-progress-label-attempt1-check-result.json',import.meta.url),JSON.stringify(result,null,2)+'\n');
console.log(JSON.stringify(result,null,2));



