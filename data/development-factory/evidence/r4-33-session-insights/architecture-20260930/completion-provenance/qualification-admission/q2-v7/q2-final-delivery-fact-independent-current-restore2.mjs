import fs from 'node:fs';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url'; const {createSessionAnalytics,restoreQuestionThreads}=await import(pathToFileURL(process.cwd()+'/lib/session-analytics.js').href);
const dir=new URL('.',import.meta.url), name='q2-final-delivery-fact-normal7-http-result.json';
const raw=fs.readFileSync(new URL(name,dir));const x=JSON.parse(raw),c=x.private_snapshot.resume_state.questionThreads;
const copy=x=>structuredClone(x),same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
function session(){return {analytics:{...createSessionAnalytics(),events:copy(x.tutor_export.events)},history:copy(x.private_snapshot.resume_state.history),solutionCompletion:copy(x.private_snapshot.solution_completion),openConcernPending:false};}
const rows=[];
for(const mode of ['valid','idempotent','corrupt_body','corrupt_concept']){let s=session(),q=copy(c);if(mode==='corrupt_body')q.threads[0].deliveries[0].final_text+=' forged';if(mode==='corrupt_concept')q.threads[0].deliveries[0].delivered_support_fact.concept_id='forged_concept';let retained=JSON.stringify({events:s.analytics.events,history:s.history,completion:s.solutionCompletion});restoreQuestionThreads(s,q);if(mode==='idempotent')restoreQuestionThreads(s,copy(s.questionThreads));const unchanged=retained===JSON.stringify({events:s.analytics.events,history:s.history,completion:s.solutionCompletion});const pass=unchanged&&(mode.startsWith('corrupt')?s.questionThreads.legacy_pending_unknown&&s.questionThreads.threads.length===0:same(s.questionThreads,c));rows.push({id:mode,pass,unchanged,threads:s.questionThreads.threads.length,legacy_unknown:s.questionThreads.legacy_pending_unknown});}
const result={fixture:name,fixture_sha256:createHash('sha256').update(raw).digest('hex'),analytics_sha256:createHash('sha256').update(fs.readFileSync('lib/session-analytics.js')).digest('hex'),rows,provider_calls:0,scope:'current canonical snapshot component restore, not server restart'};fs.writeFileSync(new URL('q2-final-delivery-fact-independent-current-restore2-result.json',dir),JSON.stringify(result,null,2));console.log(JSON.stringify(result));


