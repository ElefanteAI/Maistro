import assert from 'node:assert/strict';
import http from 'node:http';
import { spawn } from 'node:child_process';

const listen = s => new Promise(r => s.listen(0, '127.0.0.1', () => r(s.address().port)));
let calls = [], mathematicalReplies = 0;
const provider = http.createServer(async (req,res) => { let raw=''; for await (const c of req) raw+=c; const input=JSON.parse(raw); calls.push(input);
  const meaning = input.messages.at(-1).content === "I don't understand the difference between area and perimeter.";
  const tool = input.tool_choice === 'required' || (meaning && input.tools);
  const checked = input.messages[0].content.includes('CHECKED MATHEMATICAL TOOL RESULT');
  const latest = input.messages.at(-1).content;
  const replies = {
    'divide':'What expression do you get for the other side after dividing the area by the given side?',
    '4x+9':'What perimeter equation counts both pairs of equal sides?',
    '2(4x+9)+2(5x)=50':'What equation results when you expand and combine like terms?',
    '18x+18=50':'What is x after isolating it?',
  };
  const content = checked && meaning ? 'Area measures the space inside the shape, while perimeter measures the total distance around it. To find the missing side length, divide the area by the known side (5x). Which side length is given in the diagram?' : checked
    ? (++mathematicalReplies === 1 ? '9 = 9/9. What area calculation follows?'
      : 'Adding requires equal-sized parts; convert the whole amount before combining the numerators. What area calculation would use the two side lengths?')
    : replies[latest];
  assert.ok(tool || content, 'unexpected fake-provider request');
  const message = tool ? { role:'assistant', content:null, tool_calls:[{id:'1',type:'function',function:{name:'tutor_math',arguments:JSON.stringify({action:meaning ? 'meaning' : 'fraction_addition'})}}] } : {role:'assistant',content};
  res.writeHead(200,{'Content-Type':'application/json'}); res.end(JSON.stringify({choices:[{message}],usage:{prompt_tokens:10,completion_tokens:10,total_tokens:20}}));
});
const providerPort=await listen(provider), holder=http.createServer(), port=await listen(holder); await new Promise(r=>holder.close(r));
const child=spawn(process.execPath,['server.js'],{windowsHide:true,stdio:['ignore','ignore','pipe'],env:{...process.env,PORT:String(port),MAESTRO_VERIFIED_MATH:'true',MAESTRO_MATH_WORKSPACE:'true',MAESTRO_EXPERT_PILOT:'true',MAESTRO_EXPERT_PILOT_QUESTIONS:'s3q09',MAESTRO_STUDENT_OPENING:'deterministic',DEEPSEEK_API_KEY:'local-fake-only',DEEPSEEK_BASE_URL:`http://127.0.0.1:${providerPort}/v1`,DEEPSEEK_MODEL:'deepseek-v4-flash'}});
let errors=''; child.stderr.on('data',x=>errors+=x); try { const base=`http://127.0.0.1:${port}`; for(let i=0;i<100;i++){try{if((await fetch(base+'/api/health')).ok)break}catch{} await new Promise(r=>setTimeout(r,50));}
  const post=async(data)=>{const r=await fetch(base+'/api/chat',{method:'POST',headers:{'Content-Type':'application/json','X-Maestro-Response-Plane':'student','X-Maestro-Tutor-Profile':'production'},body:JSON.stringify(data)}); const b=await r.json(); assert.equal(r.status,200,JSON.stringify(b)+errors); return b;};
  const fields={cartridge_id:'s3q09',session_id:'workspace-runtime-regression'}; const start=await (await fetch(base+'/api/start',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...fields,resume:false})})).json(); let state=start;
  const meaningReply=await post({...fields,message:"I don't understand the difference between area and perimeter."});
  assert.match(meaningReply.response,/space inside/,'saved valid explanation remains available');
  assert.equal(meaningReply.lit_count,0,'meaning explanation is not student evidence');
  for(const message of ['divide','4x+9','2(4x+9)+2(5x)=50','18x+18=50','x=16/9']) { state=await post({...fields,message}); assert.equal(state.response.includes('73/9'),false); }
  assert.ok(calls.some(x=>x.tools?.some(t=>t.function?.name==='tutor_math')),'workspace tool was offered');
  assert.equal(state.lit_count,5,'legitimate progression retained, no tool-created area evidence');
  assert.equal(mathematicalReplies,2,'one rejected mathematical rewrite, one repair');
  assert.match(state.response,/9=81\/9/,'server-rendered common denominator is visible');
  assert.doesNotMatch(state.response,/9\s*=\s*9\/9/);
  console.log(`PASS: workspace runtime bounded fake-provider path; ${calls.length} provider calls; no wrong arithmetic visible`);
} finally { child.kill(); await new Promise(r=>provider.close(r)); }
