import fs from 'node:fs';
import { createHash } from 'node:crypto';
import lesson from '../../../../../../../../data/benchmarks/lessons/s3q02_normal_2026-10-02T00-55-49-899Z.json' with { type: 'json' };
import { algebraicEvidenceClaims } from '../../../../../../../../lib/algebraic-equivalence.js';

const files=['lib/algebraic-equivalence.js','lib/learner-math-assessment.js'];
const sourceHashes=Object.fromEntries(files.map(file=>[file,createHash('sha256').update(fs.readFileSync(new URL(`../../../../../../../../${file}`,import.meta.url))).digest('hex')]));
const transcript=lesson.turns.flatMap((turn,index)=>[
  {turn:index+1,role:'user',text:turn.submitted_message},
  ...(turn.tutor_response?[{turn:index+1,role:'assistant',text:turn.tutor_response}]:[]),
]).filter(item=>item.text);
const notation=[
  {id:'x2-alias',text:'The result is x2 = 4.'},
  {id:'caret',text:'The result is x^2 = 4.'},
  {id:'superscript',text:'The result is x² = 4.'},
  {id:'spoken-en',text:'The result is x squared equals 4.'},
  {id:'spoken-fr',text:'Le résultat est x au carré égale 4.'},
  {id:'brackets',text:'The result is [x²] = 4.'},
  {id:'fr-decimal',text:'Le résultat est 0,5x = 1.'},
];
const cases=[...transcript.map(item=>({...item,id:`turn-${item.turn}-${item.role}`})),...notation];
const outputs=[];
for(const item of cases) for(const locale of ['en','fr']) for(const variables of [['x'],['x2']]) {
  const claims=algebraicEvidenceClaims(item.text,{variables},{locale});
  outputs.push({id:item.id,turn:item.turn??null,role:item.role??'control',locale,variables,claims});
}
const artifact={schema:'q2-normalization-authority-attempt1-baseline.v1',capturedAt:new Date().toISOString(),sourceHashes,corpusMessages:transcript.length,notationControls:notation.map(({id})=>id),combinations:outputs.length,outputs};
const out=new URL('./q2-normalization-authority-attempt1-pre.json',import.meta.url);
fs.writeFileSync(out,JSON.stringify(artifact,null,2)+'\n');
console.log(JSON.stringify({status:'CAPTURED',corpusMessages:transcript.length,notationControls:notation.length,combinations:outputs.length,sourceHashes,out:out.pathname}));
