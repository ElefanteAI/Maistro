import assert from 'node:assert/strict';
import http from 'node:http';
import { spawn } from 'node:child_process';

const listen = s => new Promise(r => s.listen(0, '127.0.0.1', () => r(s.address().port)));
let calls = [], mathematicalReplies = 0;
const provider = http.createServer(async (req,res) => { let raw=''; for await (const c of req) raw+=c; const input=JSON.parse(raw); calls.push(input);
  const meaning = input.messages.at(-1).content === "I don't understand the difference between area and perimeter.";
  const latest = input.messages.at(-1).content;
  const replies = {
    'divide':{action:'divide_area',question:'What expression do you get for the other side after dividing the area by the given side?'},
    '4x+9':{action:'perimeter',question:'What perimeter equation counts both pairs of equal sides?'},
    '2(4x+9)+2(5x)=50':{action:'perimeter',question:'What equation results when you expand and combine like terms?'},
    '18x+18=50':{action:'perimeter',question:'What is x after isolating it?'},
  };
  assert.equal(input.response_format?.json_schema?.name,'teaching_action','every workspace attempt uses the bounded contract');
  const selected = meaning ? {action:'meaning',question:'How could you use the area and given side to find the missing side?'}
    : latest === 'x=16/9' ? (++mathematicalReplies === 1
      ? {action:'fraction_addition',question:'9 = 9/9. What area calculation follows?'}
      : {action:'fraction_addition',question:'What area calculation would use the two side lengths?'})
    : latest === 'Why is a whole rewritten using equal parts?' ? {action:'fraction_units',question:'How can you combine the equal-sized parts for the other side?'}
    : replies[latest];
  assert.ok(selected,'unexpected fake-provider request');
  const message = {role:'assistant',content:JSON.stringify(selected)};
  res.writeHead(200,{'Content-Type':'application/json'}); res.end(JSON.stringify({choices:[{message}],usage:{prompt_tokens:10,completion_tokens:10,total_tokens:20}}));
});
const providerPort=await listen(provider), holder=http.createServer(), port=await listen(holder); await new Promise(r=>holder.close(r));
const child=spawn(process.execPath,['server.js'],{windowsHide:true,stdio:['ignore','ignore','pipe'],env:{...process.env,PORT:String(port),MAESTRO_VERIFIED_MATH:'true',MAESTRO_MATH_WORKSPACE:'true',MAESTRO_EXPERT_PILOT:'true',MAESTRO_EXPERT_PILOT_QUESTIONS:'s3q09',MAESTRO_STUDENT_OPENING:'deterministic',DEEPSEEK_API_KEY:'local-fake-only',DEEPSEEK_BASE_URL:`http://127.0.0.1:${providerPort}/v1`,DEEPSEEK_MODEL:'deepseek-v4-flash'}});
let errors=''; child.stderr.on('data',x=>errors+=x); try { const base=`http://127.0.0.1:${port}`; for(let i=0;i<100;i++){try{if((await fetch(base+'/api/health')).ok)break}catch{} await new Promise(r=>setTimeout(r,50));}
  const post=async(data)=>{const r=await fetch(base+'/api/chat',{method:'POST',headers:{'Content-Type':'application/json','X-Maestro-Response-Plane':'student','X-Maestro-Tutor-Profile':'production'},body:JSON.stringify(data)}); const b=await r.json(); assert.equal(r.status,200,JSON.stringify(b)+errors); return b;};
  const fields={cartridge_id:'s3q09',session_id:'workspace-runtime-regression'}; const start=await (await fetch(base+'/api/start',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...fields,resume:false})})).json(); let state=start;
  const meaningReply=await post({...fields,message:"I don't understand the difference between area and perimeter."});
  assert.match(meaningReply.response,/square units inside/,'checked explanation remains available');
  assert.equal(meaningReply.lit_count,0,'meaning explanation is not student evidence');
  for(const message of ['divide','4x+9','2(4x+9)+2(5x)=50','18x+18=50','x=16/9']) { state=await post({...fields,message}); assert.equal(state.response.includes('73/9'),false); }
  assert.ok(calls.every(x=>x.response_format?.json_schema?.name==='teaching_action'),'no unchecked language-pass bypass');
  assert.equal(state.lit_count,5,'legitimate progression retained, no tool-created area evidence');
  assert.equal(mathematicalReplies,2,'one rejected mathematical rewrite, one repair');
  assert.match(state.response,/9=81\/9/,'server-rendered common denominator is visible');
  assert.doesNotMatch(state.response,/9\s*=\s*9\/9/);
  const units=await post({...fields,message:'Why is a whole rewritten using equal parts?'});
  assert.match(units.response,/One whole contains 9 parts of size 1\/9/);
  assert.match(units.response,/9=\(9\)\*\(9\/9\)=81\/9/);
  assert.equal(units.lit_count,5,'checked explanation cannot earn learner evidence');
  console.log(`PASS: workspace runtime bounded fake-provider path; ${calls.length} provider calls; no wrong arithmetic visible`);
} finally { child.kill(); await new Promise(r=>provider.close(r)); }
