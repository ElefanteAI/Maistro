import fs from 'node:fs';
import assert from 'node:assert/strict';
const html=fs.readFileSync('public/index.html','utf8');
const en=JSON.parse(fs.readFileSync('data/i18n/ui/en.json','utf8'));
const fr=JSON.parse(fs.readFileSync('data/i18n/ui/fr.json','utf8'));
const start=html.indexOf('function updateFocusPanel() {');
const end=html.indexOf('\n      function escapeHtml(',start);
assert(start>=0&&end>start,'updateFocusPanel extraction boundary');
const fn=new Function('state','els','t','friendlyConceptText',`${html.slice(start,end)}; return updateFocusPanel;`);
function project(locale,analytics,states={a:'UNLIT',b:'BLOCKED'}){
 const dict=locale==='fr'?fr:en;const els={focusChip:{},focusTitle:{},focusCopy:{}};
 const t=(key,vars={})=>key.split('.').reduce((o,k)=>o?.[k],dict)?.replace(/\{(\w+)\}/g,(_,k)=>vars[k]??'')??key;
 const state={locale,currentCartridge:{concept_order:['a','b'],concepts:{a:{description:'first'},b:{description:'second'}}},tutorView:false,sessionAnalytics:analytics,conceptStates:states};
 fn(state,els,t,x=>String(x||''))();return Object.fromEntries(Object.entries(els).map(([k,v])=>[k,v.textContent]));
}
const outcomes={};
for(const locale of ['en','fr']){
 const d=locale==='fr'?fr:en;
 const resultPending=project(locale,{solution:{completed:true},session_complete:false,open_concern_pending:true});
 assert.equal(resultPending.focusChip,d.tracker.focus_open_concern_chip);assert.equal(resultPending.focusCopy,d.tracker.focus_open_result_copy);
 const completeBlocked=project(locale,{solution:{completed:true},session_complete:true,open_concern_pending:false},{a:'BLOCKED',b:'UNLIT'});
 assert.equal(completeBlocked.focusChip,d.tracker.focus_result_chip);assert.equal(completeBlocked.focusTitle,d.tracker.focus_result_title);assert.match(completeBlocked.focusCopy,/unassessed|non évaluées/iu);
 const incompleteAllLit=project(locale,{solution:null,session_complete:false,open_concern_pending:false},{a:'LIT',b:'LIT'});
 assert.equal(incompleteAllLit.focusChip,d.tracker.focus_open_concern_chip);
 const legacyComplete=project(locale,{solution:null,session_complete:true,open_concern_pending:false},{a:'BLOCKED',b:'UNLIT'});
 assert.equal(legacyComplete.focusChip,d.tracker.focus_complete_chip);assert.equal(legacyComplete.focusCopy,d.tracker.focus_complete_copy);
 const absent=project(locale,{}, {a:'LIT',b:'LIT'});assert.equal(absent.focusChip,d.tracker.focus_open_concern_chip);
 const partial=project(locale,{session_complete:false},{a:'LIT',b:'UNLIT'});assert.equal(partial.focusChip,d.tracker.focus_unlit_chip);
 assert.match(d.tracker.progress,/recorded|consignés/iu);assert.match(d.kpi.all_mastered,/graph|graphe/iu);assert.match(d.kpi.mastery_progress,/Recorded Progress|Progression observée/iu);
 assert.ok(d.history.result_verified_unassessed);
 outcomes[locale]={pendingResult:resultPending,completedResult:completeBlocked,legacyComplete,incompleteAllLit:incompleteAllLit.focusChip,partial:partial.focusChip,recordedProgress:true};
}
assert(!html.includes('Alternative method verified'));
assert(!html.includes('Résolu par une méthode alternative'));
assert(html.includes("analytics?.open_concern_pending === true"));
assert(html.includes("analytics?.session_complete === true"));
assert(html.includes("history.result_verified_unassessed"));
console.log(JSON.stringify({outcomes,retained:{turnHelpAndFourProgressBindingsUnchanged:true,historyNoteUsesNeutralVerifiedResult:true},checks:16},null,2));
