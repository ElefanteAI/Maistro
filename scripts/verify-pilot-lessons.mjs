// Reuse existing L2 authored routes through the real local tutor.
// This checks route integration; it does not simulate independent learning.
import fs from 'node:fs';
import { randomUUID } from 'node:crypto';
const base=process.env.MAESTRO_PILOT_BASE || 'http://127.0.0.1:3002';
const bank=JSON.parse(fs.readFileSync('docs/generated/l2-replays.json'));
const ids=process.argv.slice(2);
// Optional bounded, human-authored exchanges follow the actual tutor rather
// than treating every unchanged graph node as a failed lesson.
const manualTurns=process.env.MAESTRO_PILOT_TURNS ? JSON.parse(process.env.MAESTRO_PILOT_TURNS) : null;
const report={kind:'authored-route integration with real local model, not pedagogical approval',started:new Date().toISOString(),health:await (await fetch(base+'/api/health')).json(),lessons:[]};
const file=`student-engine/results/live-learning/pilot-lessons-${Date.now()}.json`;
const save=()=>fs.writeFileSync(file,JSON.stringify(report,null,2));
for(const id of ids){
 const route=bank.cartridges.find(x=>x.cartridge_id===id)?.replays.find(x=>x.locale==='en')?.transcript;
 if(!route)throw new Error(`Missing reusable route: ${id}`);
 const lesson={id,session_id:process.env.MAESTRO_PILOT_RESUME || `pilot-route-${randomUUID()}`,turns:[]}; report.lessons.push(lesson);save();
 const post=async(path,message)=>{
  const turn={message,at:new Date().toISOString()};lesson.turns.push(turn);save();
  const start=Date.now(); const response=await fetch(base+path,{method:'POST',headers:{'Content-Type':'application/json','Accept-Language':'en','X-Maestro-Response-Plane':'student','X-Maestro-Test-Insights':'1'},body:JSON.stringify({cartridge_id:id,session_id:lesson.session_id,resume:false,...(message?{message}:{})}),signal:AbortSignal.timeout(150000)});
  turn.http=response.status;turn.body=await response.json();turn.seconds=(Date.now()-start)/1000;save();
  console.log(JSON.stringify({id,input:message,http:turn.http,reply:turn.body.response||turn.body.message,step:turn.body.active_step_id,source:turn.body.pedagogy_source,lit:turn.body.lit_count,seconds:turn.seconds}));
  if(!response.ok)throw new Error(`HTTP ${response.status}`);return turn.body;
 };
 try{
  let state=process.env.MAESTRO_PILOT_RESUME ? null : await post('/api/start');
  if(manualTurns){
   lesson.check='bounded human-authored follow-up; not complete-lesson acceptance';
   for(const message of manualTurns) state=await post('/api/chat',message);
   lesson.complete=state?.all_lit===true;
   save();continue;
  }
  for(let i=0;i<route.length+1&&!state.all_lit;i++){
   const target=state.active_step_id; const row=route.find(x=>x.active_concept===target);
   if(!row)throw new Error(`No authored response for ${target}`);
   state=await post('/api/chat',row.message);
   if(state.active_step_id===target)throw new Error(`Authored route did not advance ${target}; manual review required, not proof of a learner/model stall`);
  }
  lesson.complete=state.all_lit===true;
 }catch(e){lesson.error=e.message;console.log(JSON.stringify({id,stop:e.message}));}
 save();
}
report.finished=new Date().toISOString();save();console.log(file);
