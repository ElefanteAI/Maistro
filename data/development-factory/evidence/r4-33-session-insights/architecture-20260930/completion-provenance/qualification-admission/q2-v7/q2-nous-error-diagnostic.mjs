import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
const dir=resolve('data/development-factory/evidence/r4-33-session-insights/architecture-20260930/completion-provenance/qualification-admission/q2-v7');
const output=resolve(dir,'q2-nous-error-diagnostic-result.json');
const result={task:'Q2 all-persona transport blocker diagnosis',started_at:new Date().toISOString(),authorization:'User Q2 all-persona request; independent ADMIT_ONE_BOUNDED_DIAGNOSTIC',max_inference_requests:1,retries:0,product_chat_calls:0,qualified_lessons:0};
const save=()=>writeFileSync(output,JSON.stringify(result,null,2)+'\n');
if (process.argv.includes('--check-only')) { console.log('Diagnostic syntax/import preparation only; no network'); process.exit(0); }
const key=JSON.parse(readFileSync('C:/Users/PC-02/AppData/Local/hermes/auth.json','utf8')).credential_pool?.nous?.[0]?.access_token;
const scrub=value=>String(value??'').replaceAll(key||'___NO_KEY___','[REDACTED]').replace(/sk-nous-[A-Za-z0-9_-]+/g,'[REDACTED]').replace(/Bearer\s+\S+/gi,'Bearer [REDACTED]').slice(0,1200);
try {
 if (typeof key!=='string'||!key.startsWith('sk-nous-')) throw new Error('Configured Nous API key unavailable');
 const {hermesOnce,HERMES_MODEL}=await import(pathToFileURL(resolve('scripts/hermes-config.mjs')));
 if(HERMES_MODEL!=='meituan/longcat-2.0:free') throw new Error('Isolated model identity mismatch');
 const base='https://inference-api.nousresearch.com/v1';
 const before=Date.now();
 const catalog=await fetch(base+'/models',{headers:{authorization:'Bearer '+key,'user-agent':'maestro-qualification'},signal:AbortSignal.timeout(30000)});
 const catalogBody=await catalog.json();
 const entry=catalogBody?.data?.find(x=>x.id===HERMES_MODEL);
 result.catalog={at:new Date().toISOString(),status:catalog.status,elapsed_ms:Date.now()-before,model:HERMES_MODEL,present:Boolean(entry),pricing:entry?.pricing??null};
 save();
 if(!catalog.ok||!entry||entry.pricing?.prompt==null||entry.pricing?.completion==null||Number(entry.pricing.prompt)!==0||Number(entry.pricing.completion)!==0) throw new Error('Exact zero-price catalog admission failed; no inference request');
 const fetchObserver=async(...args)=>{
   const response=await fetch(...args);
   const body=await response.clone().text();
   let parsed; try{parsed=JSON.parse(body);}catch{}
   result.observed_response={status:response.status,content_type:response.headers.get('content-type'),request_id:scrub(response.headers.get('x-request-id')),error:!response.ok?{type:scrub(parsed?.error?.type),code:scrub(parsed?.error?.code),message:scrub(parsed?.error?.message??parsed?.message??body)}:null};
   save(); return response;
 };
 const outcome=await hermesOnce('Reply only with the greeting Hello. No tools.',60000,{env:{...process.env,NOUS_API_KEY:key},upstreamBaseUrl:base,expectedUpstreamHost:'inference-api.nousresearch.com',fetchImpl:fetchObserver});
 result.outcome={ok:outcome.ok,transport:outcome.transport,duration_ms:outcome.duration_ms,error:scrub(outcome.error),request_meter:outcome.request_meter,provider_http_status:outcome.provider_http_status,provider_model:outcome.provider_model,provider_usage:outcome.provider_usage};
 result.finished_at=new Date().toISOString();save();
 console.log(JSON.stringify(result));
} catch(error){result.failure=scrub(error?.message);result.finished_at=new Date().toISOString();save();console.log(JSON.stringify(result));process.exitCode=1;}
