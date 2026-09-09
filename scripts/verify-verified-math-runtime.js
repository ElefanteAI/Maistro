import assert from 'node:assert/strict';
import http from 'node:http';
import { spawn } from 'node:child_process';

const listen = server => new Promise(resolve => server.listen(0, '127.0.0.1', () => resolve(server.address().port)));
const badReplies = [
  'Now, multiply that result by the known side (5 times 16/9) to find the total area. What is 16.11 times 8.333?',
  'I meant to multiply your calculated side length (16.11) by the other side length (5 times 16/9, which is about 8.33). What do you get when you multiply 16.11 by 8.33?',
  'Multiply 5 by 16/9, then multiply that result by 4x + 9. What do you get when you calculate (80/9) × (73/9)?',
];
const goodReply = 'Area measures the space inside; perimeter measures the distance around. Which side length is given?';
let scenario = 0, requests = [];
const provider = http.createServer(async (req, res) => {
  let raw = ''; for await (const chunk of req) raw += chunk;
  const input = JSON.parse(raw); requests.push(input);
  assert.match(input.messages[0].content, /SERVER-CHECKED MATHEMATICS/);
  const repair = input.messages[0].content.includes('MAESTRO GUARD REPAIR:');
  const content = repair ? goodReply : badReplies[scenario];
  res.writeHead(200, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify({ choices: [{ message: { role: 'assistant', content }, finish_reason: 'stop' }],
    usage: { prompt_tokens: 10, completion_tokens: 10, total_tokens: 20 } }));
});
const providerPort = await listen(provider);
const reservation = http.createServer(); const port = await listen(reservation); await new Promise(r => reservation.close(r));
const child = spawn(process.execPath, ['server.js'], { windowsHide: true, stdio: ['ignore', 'ignore', 'pipe'], env: {
  ...process.env, PORT: String(port), MAESTRO_VERIFIED_MATH: 'true', MAESTRO_EXPERT_PILOT: 'true',
  MAESTRO_EXPERT_PILOT_QUESTIONS: 's3q09', MAESTRO_STUDENT_OPENING: 'deterministic',
  MAESTRO_TUTOR_PROFILE: 'production', MAESTRO_PRODUCTION_FAIL_CLOSED: 'true',
  MAESTRO_SESSION_INSIGHTS_ENABLED: 'false', DEEPSEEK_API_KEY: 'local-fake-only',
  DEEPSEEK_BASE_URL: `http://127.0.0.1:${providerPort}/v1`, DEEPSEEK_MODEL: 'deepseek-v4-flash',
} });
let errors = ''; child.stderr.on('data', x => errors += x);
try {
  const base = `http://127.0.0.1:${port}`;
  for (let i = 0; i < 100; i++) { try { if ((await fetch(base + '/api/health')).ok) break; } catch {} await new Promise(r => setTimeout(r, 50)); }
  const post = async (path, data) => {
    const response = await fetch(base + path, { method: 'POST', headers: { 'Content-Type': 'application/json',
      'X-Maestro-Response-Plane': 'student', 'X-Maestro-Tutor-Profile': 'production', 'X-Maestro-Test-Insights': '1' }, body: JSON.stringify(data) });
    const body = await response.json(); assert.equal(response.status, 200, JSON.stringify(body) + errors); return body;
  };
  for (scenario = 0; scenario < badReplies.length; scenario++) {
    const fields = { cartridge_id: 's3q09', session_id: `verified-math-regression-${scenario}` };
    const start = await post('/api/start', { ...fields, resume: false });
    const before = requests.length;
    const chat = await post('/api/chat', { ...fields, message: 'I do not understand.' });
    assert.equal(chat.response, goodReply);
    assert.equal(chat.lit_count, start.lit_count);
    assert.deepEqual(chat.graph_delta, []);
    assert.equal(requests.length - before, 2, 'one rejected draft and one successful repair');
    assert.equal(chat.response.includes('73/9'), false);
    console.log(`saved bad reply ${scenario + 1}: rejected and naturally repaired; unchanged learner evidence`);
  }
  console.log('PASS: exact historical bad replies, source-grounded mathematics and single repair through real API; zero model inference');
} finally {
  const stopped = new Promise(resolve => child.once('exit', resolve)); child.kill(); await stopped;
  await new Promise(resolve => provider.close(resolve));
}
