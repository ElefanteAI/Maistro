import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';
const cwd=process.cwd();const sum=b=>crypto.createHash('sha256').update(b).digest('hex');
const source=fs.readFileSync(path.join(cwd,'lib/learner-math-assessment.js'));
const checks=[];
for(const script of ['scripts/verify-learner-math-assessment.js','scripts/verify-claim-adoption-boundary.js','scripts/verify-solution-completion.js','scripts/verify-solution-completion-integration.js']){const r=spawnSync('node',[script],{cwd,encoding:'utf8',timeout:45000});const stdout=r.stdout||'',stderr=r.stderr||'';checks.push({command:`node ${script}`,exit_code:r.status,stdout,stderr,output_sha256:sum(Buffer.from(stdout+'\n'+stderr,'utf8'))});}
const out={schema:'q2-green-attribution-candidate-verifiers.v1',source_sha256:sum(source),checks};
fs.writeFileSync(path.join(cwd,'data/development-factory/evidence/r4-33-session-insights/architecture-20260930/completion-provenance/qualification-admission/q2-v7/q2-green-attribution-candidate-verifiers.json'),JSON.stringify(out,null,2)+'\n');
console.log(JSON.stringify({source_sha256:out.source_sha256,checks:checks.map(({command,exit_code,output_sha256})=>({command,exit_code,output_sha256}))},null,2));
