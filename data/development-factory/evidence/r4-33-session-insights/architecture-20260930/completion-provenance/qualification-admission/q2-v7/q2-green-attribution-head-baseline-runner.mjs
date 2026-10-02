import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';
const cwd=process.cwd();
const source=path.join(cwd,'lib/learner-math-assessment.js');
const expected='9ea7fd07b684e9ff4c44c8def52036fe92da90aa7772ab40716904ddcaa8eb4f';
const sum=b=>crypto.createHash('sha256').update(b).digest('hex');
const candidate=fs.readFileSync(source);
if(sum(candidate)!==expected) throw new Error(`Candidate precondition mismatch: ${sum(candidate)}`);
const head=spawnSync('git',['show','HEAD:lib/learner-math-assessment.js'],{cwd,encoding:null});
if(head.status!==0) throw new Error(`git show HEAD failed: ${head.stderr.toString()}`);
const result={schema:'q2-green-attribution-head-baseline.v1',candidate_sha256:sum(candidate),head_sha256:sum(head.stdout),checks:[],restored_sha256:null,restore_verified:false};
try {
  fs.writeFileSync(source,head.stdout);
  result.head_installed_sha256=sum(fs.readFileSync(source));
  for(const script of ['scripts/verify-learner-math-assessment.js','scripts/verify-claim-adoption-boundary.js','scripts/verify-solution-completion.js','scripts/verify-solution-completion-integration.js']) {
    const run=spawnSync('node',[script],{cwd,encoding:'utf8',timeout:45000});
    const stdout=run.stdout||''; const stderr=run.stderr||'';
    result.checks.push({command:`node ${script}`,exit_code:run.status,signal:run.signal||null,timed_out:run.error?.code==='ETIMEDOUT',stdout,stderr,output_sha256:sum(Buffer.from(stdout+'\n'+stderr,'utf8'))});
  }
} finally {
  fs.writeFileSync(source,candidate);
  result.restored_sha256=sum(fs.readFileSync(source));
  result.restore_verified=result.restored_sha256===expected;
  fs.writeFileSync(path.join(cwd,'data/development-factory/evidence/r4-33-session-insights/architecture-20260930/completion-provenance/qualification-admission/q2-v7/q2-green-attribution-head-baseline.json'),JSON.stringify(result,null,2)+'\n');
}
console.log(JSON.stringify({candidate_sha256:result.candidate_sha256,head_sha256:result.head_sha256,head_installed_sha256:result.head_installed_sha256,checks:result.checks.map(({command,exit_code,signal,timed_out,output_sha256})=>({command,exit_code,signal,timed_out,output_sha256})),restored_sha256:result.restored_sha256,restore_verified:result.restore_verified},null,2));
if(!result.restore_verified) process.exitCode=2;
