import fs from 'node:fs';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
const root=process.cwd();
const {createSessionAnalytics, buildSessionAnalytics, recordSessionTurn, isValidTutorQuestionCounts, isValidTutorQuestionRatio}=await import(pathToFileURL(root+'/lib/session-analytics.js').href);
const server=fs.readFileSync(root+'/server.js','utf8');
const body=server.slice(server.indexOf('function restoreAnalyticsFromSnapshot('),server.indexOf('\nasync function resumeSessionFromSnapshot('));
const restore=new Function('createSessionAnalytics','isValidTutorQuestionCounts','isValidTutorQuestionRatio',body+'; return restoreAnalyticsFromSnapshot;')(createSessionAnalytics,isValidTutorQuestionCounts,isValidTutorQuestionRatio);
const cases=[
 ['legacy_point4',{tutor_question_ratio:0.4},0.4,'legacy_observed_counts_unknown'],
 ['zero_denominator',{tutor_questions:0,tutor_turns:0},null,'computed_from_counts'],
 ['known_zero',{tutor_questions:0,tutor_turns:5,tutor_question_ratio:0},0,'computed_from_counts'],
 ['known_nonzero',{tutor_questions:2,tutor_turns:4,tutor_question_ratio:0.5},0.5,'computed_from_counts'],
 ['legacy_zero',{tutor_question_ratio:0},0,'legacy_observed_counts_unknown'],
 ['legacy_nonzero',{tutor_question_ratio:0.5},0.5,'legacy_observed_counts_unknown'],
 ['unknown_null',{tutor_questions:null,tutor_turns:null,tutor_question_ratio:null},null,'unknown'],
 ['nonfinite_ratio',{tutor_question_ratio:Infinity},null,'unknown'],
 ['negative_ratio',{tutor_question_ratio:-0.5},null,'unknown'],
 ['over_one_ratio',{tutor_question_ratio:1.5},null,'unknown'],
 ['impossible_counts',{tutor_questions:5,tutor_turns:2},null,'unknown'],
 ['fractional_counts',{tutor_questions:0.5,tutor_turns:2},null,'unknown'],
 ['negative_counts',{tutor_questions:-1,tutor_turns:2},null,'unknown']
];
const result={source_sha256:Object.fromEntries(['lib/session-analytics.js','server.js'].map(p=>[p,createHash('sha256').update(fs.readFileSync(root+'/'+p)).digest('hex')])),external_provider_calls:0,restore_extraction:'Unmodified actual server restore function; imported actual summary and recorder',checks:[]};
for(const [id,quality,expected,basis] of cases){
 const session={analytics:restore({analytics:{quality}})};
 const before=buildSessionAnalytics(session).quality;
 recordSessionTurn(session,{visibleReply:'Why?',conceptDelta:0,mode:'llm',completed:false});
 const after=buildSessionAnalytics(session).quality;
 result.checks.push({id,input:JSON.parse(JSON.stringify(quality)),expected_ratio:expected,expected_basis:basis,actual_before:before,actual_after:after,pass:before.tutor_question_ratio===expected&&before.tutor_question_ratio_basis===basis});
}
result.passed=result.checks.filter(x=>x.pass).length;result.total=result.checks.length;
fs.writeFileSync(new URL('./q2-ratio-independent-controls-attempt2.json',import.meta.url),JSON.stringify(result,null,2)+'\n');
console.log(JSON.stringify({passed:result.passed,total:result.total,failed:result.checks.filter(x=>!x.pass).map(x=>({id:x.id,ratio:x.actual_before.tutor_question_ratio,basis:x.actual_before.tutor_question_ratio_basis}))}));
