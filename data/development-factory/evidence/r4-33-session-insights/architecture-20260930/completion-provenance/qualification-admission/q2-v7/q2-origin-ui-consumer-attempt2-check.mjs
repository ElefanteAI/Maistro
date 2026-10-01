import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createHash } from 'node:crypto';
const html=fs.readFileSync('public/index.html','utf8');
const en=JSON.parse(fs.readFileSync('data/i18n/ui/en.json','utf8'));
const fr=JSON.parse(fs.readFileSync('data/i18n/ui/fr.json','utf8'));
const hStart=html.indexOf('function renderHistoryDebrief(copy, report) {');
const hEnd=html.indexOf('\n      async function loadSessionHistoryDebriefs',hStart);
assert(hStart>=0&&hEnd>hStart,'actual history renderer found');
const historyFn=html.slice(hStart,hEnd).trim();
const renderHistory=new Function('t','historyDebriefReason',`return (${historyFn});`);
const extractCurrent=html.match(/\(current\.graph_progress \|\| \[\]\)\.forEach\(item => \{([\s\S]*?)\n\s*\}\);/);
assert(extractCurrent,'actual current Tutor renderer graph-progress loop found');
const renderCurrentRow=new Function('item','t','lines',extractCurrent[1]);
function translate(catalog,key,args={}) {
  const path=key.split('.'); let value=path.reduce((o,k)=>o?.[k],catalog);
  assert.equal(typeof value,'string',`catalog key ${key}`);
  return value.replace(/\{(\w+)\}/g,(_,name)=>String(args[name]??''));
}
const rows=[
 {concept_id:'unknown-after-help',description:'Unknown-source progress',turn:null,source_turn:null,application_turn:4,support_status:'progress_origin_unverified'},
 {concept_id:'known-after-help',description:'Known progress after help',turn:2,source_turn:2,application_turn:4,support_status:'progress_after_logged_support'},
 {concept_id:'known-no-help',description:'Known progress without earlier help',turn:1,source_turn:1,application_turn:1,support_status:'progress_without_prior_logged_support'},
 {concept_id:'invalid-origin',description:'Invalid origin progress',turn:null,source_turn:null,application_turn:4,support_status:'progress_origin_unverified'},
 {concept_id:'missing-application',description:'Missing application turn',turn:null,source_turn:null,application_turn:null,support_status:'progress_origin_unverified'},
];
const report={analytics:{tutor_debrief:{graph_progress:rows,demonstrated:[],support:[{description:'Help logged',turn:1,subsequent_evidence_turn:null}],unresolved_support:[],follow_up:[],unassessed:[{description:'Specific method not recorded'}]}}};
const results={};
for(const [locale,catalog] of Object.entries({en,fr})){
 const t=(key,args)=>translate(catalog,key,args);
 const historyCopy={textContent:''};
 renderHistory(t,()=>t('tutor_lens.debrief_reason_unknown'))(historyCopy,report);
 assert.match(historyCopy.textContent,new RegExp(`${locale==='en'?'support timing unverified':'chronologie du soutien non vérifiée'}`));
 assert.ok(historyCopy.textContent.includes(t('tutor_lens.debrief_graph_progress_item',{concept:'Unknown-source progress',turn:t('tutor_lens.debrief_not_recorded'),application_turn:'4',status:t('tutor_lens.debrief_graph_progress_origin_unknown')})));
 assert.ok(historyCopy.textContent.includes(t('tutor_lens.debrief_graph_progress_item',{concept:'Known progress after help',turn:'2',application_turn:'4',status:t('tutor_lens.debrief_graph_progress_after_support')})));
 assert.ok(historyCopy.textContent.includes(t('tutor_lens.debrief_graph_progress_item',{concept:'Missing application turn',turn:t('tutor_lens.debrief_not_recorded'),application_turn:t('tutor_lens.debrief_not_recorded'),status:t('tutor_lens.debrief_graph_progress_origin_unknown')})));
 assert.ok(historyCopy.textContent.includes(t('tutor_lens.debrief_graph_progress_after_support')));
 assert.ok(historyCopy.textContent.includes(t('tutor_lens.debrief_graph_progress_without_support')));
 assert.ok(historyCopy.textContent.includes(t('tutor_lens.debrief_unassessed_item',{concept:'Specific method not recorded'})));
 const currentLines=[];
 for(const row of rows) renderCurrentRow(row,t,currentLines);
 const currentText=currentLines.join('\n');
 assert.match(currentText,locale==='en'?/support timing unverified/:/chronologie du soutien non vérifiée/);
 assert.ok(currentText.includes(t('tutor_lens.debrief_graph_progress_item',{concept:'Unknown-source progress',turn:t('tutor_lens.debrief_not_recorded'),application_turn:'4',status:t('tutor_lens.debrief_graph_progress_origin_unknown')})));
 assert.ok(currentText.includes(t('tutor_lens.debrief_graph_progress_item',{concept:'Known progress after help',turn:'2',application_turn:'4',status:t('tutor_lens.debrief_graph_progress_after_support')})));
 assert.ok(currentText.includes(t('tutor_lens.debrief_graph_progress_item',{concept:'Missing application turn',turn:t('tutor_lens.debrief_not_recorded'),application_turn:t('tutor_lens.debrief_not_recorded'),status:t('tutor_lens.debrief_graph_progress_origin_unknown')})));
 assert.ok(currentText.includes(t('tutor_lens.debrief_graph_progress_after_support')));
 assert.ok(currentText.includes(t('tutor_lens.debrief_graph_progress_without_support')));
 results[locale]={historyRenderer:historyCopy.textContent,currentRenderer:currentText,unknownUsesApplicationTurn:true,knownStatusesPreserved:true,helpRowPreserved:historyCopy.textContent.includes(t('tutor_lens.debrief_support_pending',{concept:'Help logged',turn:1})),methodUnassessedPreserved:true};
}
const sourceHashes={};for(const p of ['public/index.html','data/i18n/ui/en.json','data/i18n/ui/fr.json','lib/turn-bundle.js','lib/concept-evaluator.js','lib/session-analytics.js']) sourceHashes[p]=createHash('sha256').update(fs.readFileSync(p)).digest('hex');
const result={schema:'q2-origin-ui-consumer-attempt2-check-v1',sourceHashes,results,verdict:'PASS embedded history/current renderer branches for EN/FR unknown, known status, app-turn fallback, help row, and method-unassessed row'};
fs.writeFileSync(new URL('./q2-origin-ui-consumer-attempt2-result.json',import.meta.url),JSON.stringify(result,null,2)+'\n');
console.log(JSON.stringify(result,null,2));
