// Small frozen-exchange discriminator. Not a release gate or lesson certificate.
import fs from 'node:fs';
import { createHash } from 'node:crypto';
const models=process.argv.slice(2);
if(!models.length) throw new Error('Supply installed model names');
const folder='student-engine/results/live-learning';
const probes=[
  ['s3q01','provider-trace-2858c76a-2d85-4621-be1f-90464e3b6c7c.json',2],
  ['s3q13','provider-trace-b1a29256-4a6c-4705-a867-9470288bce92.json',4],
];
const tags=await (await fetch('http://127.0.0.1:11434/api/tags')).json();
const record={kind:'frozen two-question diagnostic comparison, not teaching acceptance',started:new Date().toISOString(),models:[],results:[]};
const file=`${folder}/pilot-model-comparison-${Date.now()}.json`;
const save=()=>fs.writeFileSync(file,JSON.stringify(record,null,2));
for(const model of models){
 const identity=tags.models.find(x=>x.name===model); if(!identity)throw new Error(`Not installed: ${model}`);
 record.models.push({name:model,digest:identity.digest});
 for(const [question,source,index] of probes){
  const bytes=fs.readFileSync(`${folder}/${source}`); const trace=JSON.parse(bytes);
  const request={...trace.requests[index].request,model,stream:false,reasoning_effort:'none',max_tokens:320};
  const row={question,model,source,index,source_sha256:createHash('sha256').update(bytes).digest('hex'),request};
  record.results.push(row);save();const start=Date.now();
  try {const response=await fetch('http://127.0.0.1:11434/v1/chat/completions',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(request),signal:AbortSignal.timeout(120000)});row.http=response.status;row.result=await response.json();}
  catch(e){row.error=e.message;}
  row.seconds=(Date.now()-start)/1000;save();
  console.log(JSON.stringify({model,question,seconds:row.seconds,http:row.http,reply:row.result?.choices?.[0]?.message?.content,error:row.error||row.result?.error,usage:row.result?.usage}));
 }
}
record.finished=new Date().toISOString();save();console.log(file);
