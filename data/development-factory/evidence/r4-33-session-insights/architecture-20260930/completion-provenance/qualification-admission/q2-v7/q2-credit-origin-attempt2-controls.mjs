import fs from 'node:fs';
import {createSessionAnalytics,buildTutorDebrief} from '../../../../../../../../lib/session-analytics.js';
import {reconcileHistoryEvidence,applyOrchestratorAdvancement} from '../../../../../../../../lib/concept-evaluator.js';
import {buildInitialSession} from '../../../../../../../../lib/session-fixture.js';
const cart=JSON.parse(fs.readFileSync('data/cartridges/sec3/s3q02_polynomial_expansion.json','utf8'));
const currentMessage='(4x − 1)² = 16x² − 8x + 1';
const future=buildInitialSession(cart);future.analytics=createSessionAnalytics();future.analytics.turns=1;future.history=[{role:'user',content:currentMessage,turn:999}];
const futureDelta=reconcileHistoryEvidence(cart,future,'en',{activeStepId:'expands_first_square'});
const futureEvent=future.analytics.events.find(e=>e.type==='concept_lit'&&e.concept_id==='expands_first_square');
const futureTutor=buildTutorDebrief(future,cart,'en').graph_progress.find(x=>x.concept_id==='expands_first_square');
const valid=buildInitialSession(cart);valid.analytics=createSessionAnalytics();valid.analytics.turns=1;valid.history=[{role:'user',content:currentMessage,turn:1}];
reconcileHistoryEvidence(cart,valid,'en',{activeStepId:'expands_first_square'});
const validEvent=valid.analytics.events.find(e=>e.type==='concept_lit'&&e.concept_id==='expands_first_square');
const persisted=buildInitialSession(cart);persisted.analytics=createSessionAnalytics();persisted.analytics.turns=1;persisted.conceptStates.expands_first_square='LIT';persisted.litCount=1;persisted.analytics.events=[{type:'concept_lit',concept_id:'expands_first_square',turn:2,source_turn:999}];
const persistedTutor=buildTutorDebrief(persisted,cart,'en').graph_progress.find(x=>x.concept_id==='expands_first_square');
const quantityCart={concept_order:['measure'],concepts:{measure:{description:{en:'Measures dimensions',fr:'Mesures'},evidence_validations:[{type:'quantity_claims',claims:[{aliases:['width'],expected:2},{aliases:['height'],expected:3}]}]}}};
const mixed=buildInitialSession(quantityCart);mixed.analytics=createSessionAnalytics();mixed.analytics.turns=1;mixed.conceptStates.measure='BLOCKED';mixed.history=[{role:'user',content:'width = 2',turn:1}];
const mixedDelta=applyOrchestratorAdvancement({cart:quantityCart,session:mixed,message:'height = 3',locale:'en',studentMove:{class:'productive'},flags:{activeStepId:'measure'},activeStepId:'measure'});
const mixedEvent=mixed.analytics.events.find(e=>e.type==='concept_lit'&&e.concept_id==='measure');
const mixedTutor=buildTutorDebrief(mixed,quantityCart,'en').graph_progress.find(x=>x.concept_id==='measure');
const historyOnly=buildInitialSession(quantityCart);historyOnly.analytics=createSessionAnalytics();historyOnly.analytics.turns=2;historyOnly.conceptStates.measure='BLOCKED';historyOnly.history=[{role:'user',content:'width = 2',turn:1},{role:'user',content:'height = 3',turn:2}];
const historyOnlyDelta=reconcileHistoryEvidence(quantityCart,historyOnly,'en',{activeStepId:'measure'});
const historyOnlyEvent=historyOnly.analytics.events.find(e=>e.type==='concept_lit'&&e.concept_id==='measure');
const historyOnlyTutor=buildTutorDebrief(historyOnly,quantityCart,'en').graph_progress.find(x=>x.concept_id==='measure');
const result={schema:'q2-credit-origin-attempt2-focused-controls-v1',
 controls:{future_history_origin_is_unverified:futureEvent?.source_turn==null&&futureTutor?.source_turn==null&&futureTutor?.application_turn===2,
 valid_prior_history_origin_retained:validEvent?.source_turn===1,
 persisted_future_origin_is_unverified:persistedTutor?.source_turn==null&&persistedTutor?.application_turn===2,
 current_plus_history_quantity_composite_unverified:mixedEvent?.source_turn==null&&mixedTutor?.source_turn==null&&mixedTutor?.application_turn===2,
history_only_quantity_composite_remains_unverified:historyOnlyEvent?.source_turn==null&&historyOnlyTutor?.source_turn==null&&historyOnlyTutor?.application_turn===3},
 observations:{future:{delta:futureDelta.graphDelta,event:futureEvent,tutor:futureTutor},valid:{event:validEvent},persisted:{tutor:persistedTutor},mixed:{delta:mixedDelta.graphDelta,event:mixedEvent,tutor:mixedTutor},historyOnly:{delta:historyOnlyDelta.graphDelta,event:historyOnlyEvent,tutor:historyOnlyTutor}},
 sources:{turn_bundle:'lib/turn-bundle.js',evaluator:'lib/concept-evaluator.js',analytics:'lib/session-analytics.js'}};
console.log(JSON.stringify(result,null,2));
if(!Object.values(result.controls).every(Boolean))process.exitCode=1;

fs.writeFileSync(new URL('./q2-credit-origin-attempt2-controls-result.json',import.meta.url),JSON.stringify(result,null,2)+'\n');
