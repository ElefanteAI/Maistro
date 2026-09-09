import fs from 'node:fs/promises';
const source = 'student-engine/results/live-learning/provider-trace-6cb5ee1c-feb3-460a-bfb9-f8b836baf790.json';
const trace = JSON.parse(await fs.readFile(source, 'utf8'));
const request = trace.requests.find(x => x.request.messages.at(-1).content.startsWith('4 times 16/9'));
if (!request) throw new Error('missing frozen mathematical failure');
const result = { kind: 'one frozen mathematical-teaching prompt, changed model/reasoning only; diagnostic not qualification', source,
  original: JSON.parse(request.response).choices[0].message, variants: [] };
for (const [model, reasoning_effort, max_tokens] of [['llama3.1:8b', 'none', 900], ['qwen3.5:4b', 'low', 2500]]) {
  const body = { ...request.request, model, reasoning_effort, max_tokens };
  const start = Date.now();
  const response = await fetch('http://127.0.0.1:11434/v1/chat/completions', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(120000),
  });
  const value = await response.json();
  const row = { model, reasoning_effort, max_tokens, seconds:(Date.now()-start)/1000, status:response.status, response:value };
  result.variants.push(row);
  await fs.writeFile('student-engine/results/live-learning/math-reasoning-comparison-2026-09-09.json', JSON.stringify(result,null,2));
  console.log(JSON.stringify({model,reasoning_effort,seconds:row.seconds,message:value.choices?.[0]?.message,usage:value.usage}));
}
