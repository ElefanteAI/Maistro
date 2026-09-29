// User-authorized English bank recording. No reviews, fixes or qualification.
import fs from 'node:fs';
import path from 'node:path';
import { spawn, execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { runtimeContractSha256 } from '../lib/runtime-contract-hash.js';
const { acquireHermesRunLock, CARTS, sha256, BASE, HERMES_MODEL, loadCandidatePin } = await import('./hermes-config.mjs');
const { runLesson } = await import('./hermes-lesson.mjs');
const self = fileURLToPath(import.meta.url);
const now = () => new Date().toISOString();
function save(file, value) {
  fs.mkdirSync(path.dirname(file), { recursive:true });
  fs.writeFileSync(file+'.checkpoint', JSON.stringify(value,null,2)+'\n');
  fs.renameSync(file+'.checkpoint',file);
}
if (process.argv[2] === '--worker') {
  const [questionId, persona, outputPath] = process.argv.slice(3);
  const releaseRunLock=acquireHermesRunLock();
  try {
    const {record} = await runLesson({questionId,persona,maxTurns:12,outputPath});
    try {
      const url = new URL('/api/session/export',BASE);
      url.search = new URLSearchParams({session_id:record.session_id,cartridge_id:record.cartridge_id,locale:'en'});
      const response = await fetch(url,{headers:{'X-Maestro-Tutor-Token':process.env.MAESTRO_TUTOR_TOKEN || ''},signal:AbortSignal.timeout(15000)});
      save(outputPath.replace(/\.json$/,'.tutor.json'),{at:now(),status:response.status,body:await response.json()});
    } catch(error) { save(outputPath.replace(/\.json$/,'.tutor.json'),{at:now(),error:String(error)}); }
    console.log(JSON.stringify({status:record.status,completed:record.completed,turns:record.turns.length}));
  } finally { releaseRunLock(); }
} else {
  if(!process.env.MAESTRO_HERMES_RUN_AUTHORIZATION)throw new Error('MAESTRO_HERMES_RUN_AUTHORIZATION is required before a bank recording');
  const dir = path.resolve(process.argv[2] || `data/benchmarks/bank-recordings/${now().replace(/[:.]/g,'-')}`);
  const manifestPath=path.join(dir,'progress.json');
  const personas=['normal','low_engagement','challenger','misconception'];
  const selectionArg=process.argv.find(value=>value.startsWith('--questions='));
  if(!selectionArg)throw new Error('Explicit --questions selection is required; whole-bank inference is never the default');
  const questionIds=selectionArg.slice('--questions='.length).split(',');
  if(!questionIds.length || new Set(questionIds).size!==questionIds.length || questionIds.some(id=>!CARTS[id]))throw new Error('Invalid or duplicated question selection');
  const frozenCartridges=Object.fromEntries(Object.entries(CARTS).map(([id,file])=>[id,{path:file,sha256:sha256(fs.readFileSync(file)),version:JSON.parse(fs.readFileSync(file)).cartridge_version}]));
  const harnessHash=()=>sha256(['scripts/hermes-config.mjs','scripts/nous-request-meter.mjs','scripts/hermes-lesson.mjs','scripts/hermes-bank-record.mjs'].map(f=>fs.readFileSync(f,'utf8')).join('\0'));
  const state=fs.existsSync(manifestPath)?JSON.parse(fs.readFileSync(manifestPath)):{
    schema:'maestro-bank-recording-v1',started_at:now(),locale:'en',review_status:'NOT_REVIEWED',qualification:false,
    runtime_sha256:runtimeContractSha256(),harness_sha256:harnessHash(),git_checkpoint:execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),
    hermes_model:HERMES_MODEL,maestro_candidate:loadCandidatePin(),cartridges:frozenCartridges,
    concurrency:1,max_turns:12,selection:questionIds,representative_sampling_claimed:false,cases:questionIds.flatMap(question=>personas.map(persona=>({question,persona,status:'queued'})))
  };
  if (process.argv.includes('--dry-run')) { console.log(JSON.stringify({questions:state.selection?.length || Object.keys(CARTS).length,lessons:state.cases.length,personas,locale:'en',directory:dir})); process.exit(0); }
  fs.mkdirSync(dir,{recursive:true});
  const lock=path.join(dir,'runner.lock');
  const fd=fs.openSync(lock,'wx'); fs.writeSync(fd,String(process.pid)); fs.closeSync(fd);
  const persist=()=>{state.updated_at=now();save(manifestPath,state);};
  try {
    state.pid=process.pid;state.status='running';persist();
    let infrastructureFailures=0;
    for(const item of state.cases) {
      if(['recorded','failed'].includes(item.status))continue;
      if(fs.existsSync(path.join(dir,'STOP'))){state.status='stopped_by_request';break;}
      const changed=runtimeContractSha256()!==state.runtime_sha256 || harnessHash()!==state.harness_sha256 || Object.entries(state.cartridges).some(([,c])=>sha256(fs.readFileSync(c.path))!==c.sha256);
      if(changed){state.status='paused_configuration_changed';break;}
      item.status='running';item.started_at=now();
      item.file=path.join(dir,`${item.question}_${item.persona}_${Date.now()}.json`);persist();
      const output=fs.openSync(item.file+'.process.log','a');
      const child=spawn(process.execPath,['--import','dotenv/config',self,'--worker',item.question,item.persona,item.file],{cwd:process.cwd(),env:process.env,windowsHide:true,stdio:['ignore',output,output]});
      item.pid=child.pid;persist();
      const heartbeat=setInterval(persist,30000);
      const timer=setTimeout(()=>{item.timed_out=true;child.kill();},60*60*1000);
      const exit=await new Promise(resolve=>{child.once('error',error=>resolve({error:String(error)}));child.once('exit',(code,signal)=>resolve({code,signal}));});
      clearInterval(heartbeat);clearTimeout(timer);fs.closeSync(output);item.exit=exit;item.finished_at=now();
      let lesson=null;try{lesson=JSON.parse(fs.readFileSync(item.file));}catch{}
      item.status=lesson?.finished_at?'recorded':'failed';item.lesson_status=lesson?.status || 'process_failure';item.completed=lesson?.completed || false;item.turns=lesson?.turns?.length || 0;
      item.review_status='NOT_REVIEWED';
      item.harness_warnings=(lesson?.turns || []).filter(t=>(t.submitted_message?.length || 0)>4000 || /let me (?:write|craft).*(?:final|response)|the profile says/i.test(t.submitted_message || '')).map(t=>({turn:t.n,reason:'possible_persona_output_contamination_review_raw_text'}));
      infrastructureFailures=(!lesson?.preflight?.passed || item.status==='failed' || lesson.turns?.some(t=>t.status==='simulator_failure'))?infrastructureFailures+1:0;
      persist();console.log(`${now()} ${item.question}/${item.persona}: ${item.lesson_status}; turns=${item.turns}; NOT_REVIEWED`);
      if(infrastructureFailures>=3){state.status='paused_repeated_infrastructure_failure';break;}
    }
    if(state.status==='running')state.status='finished';state.finished_at=now();persist();
  } finally {fs.unlinkSync(lock);}
}
