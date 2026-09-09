import assert from 'node:assert/strict';
import http from 'node:http';
import { spawn } from 'node:child_process';
import { discoverCartridgeEntries } from '../lib/cartridge-discovery.js';
import { clarificationMessages, validateInterpretationClarification, expertPilotEnabled } from '../lib/interpretation-clarification.js';
import { shapeStudentTurnResponse } from '../lib/student-api.js';
import { recordSessionTurn, buildSessionAnalytics } from '../lib/session-analytics.js';

const message = 'I meant the other one.';
const reply = 'When you say the other one, which value or expression are you referring to?';
const bank = discoverCartridgeEntries();
const ids = ['s3q01', 's3q09', 's4q17'];
const originalFlag = process.env.MAESTRO_EXPERT_PILOT;
const originalScope = process.env.MAESTRO_EXPERT_PILOT_QUESTIONS;
process.env.MAESTRO_EXPERT_PILOT_QUESTIONS = ids.join(',');
delete process.env.MAESTRO_EXPERT_PILOT;
assert.equal(expertPilotEnabled(), false);
process.env.MAESTRO_EXPERT_PILOT = 'true';
assert.equal(expertPilotEnabled({ question_id:'s3q01' }), true);
assert.equal(expertPilotEnabled({ question_id:'s3q02' }), false);
if(originalScope === undefined) delete process.env.MAESTRO_EXPERT_PILOT_QUESTIONS; else process.env.MAESTRO_EXPERT_PILOT_QUESTIONS = originalScope;
if (originalFlag === undefined) delete process.env.MAESTRO_EXPERT_PILOT; else process.env.MAESTRO_EXPERT_PILOT = originalFlag;
for (const id of ids) {
  const cart = bank.find(row => row.cartridge.question_id === id).cartridge;
  const activeStepId = Object.keys(cart.concepts)[0];
  const session = { conceptStates: Object.fromEntries(Object.keys(cart.concepts).map(k => [k, k === activeStepId ? 'BLOCKED' : 'UNLIT'])), history: [] };
  const before = JSON.stringify(session);
  const ctx = { cart, session, activeStepId, message };
  const candidate = JSON.stringify({ learner_quote: 'the other one', reply });
  assert.equal(validateInterpretationClarification(candidate, ctx).allow, true, id);
  for (const bad of ['not json', JSON.stringify({ learner_quote: 'invented', reply }),
    JSON.stringify({ learner_quote: 'the other one', reply: '2 + 2 = 5. Which value?' }),
    JSON.stringify({ learner_quote: 'the other one', reply: 'The active_step is BLOCKED. Which value?' }),
    JSON.stringify({ learner_quote: 'the other one', reply: 'The answer is 234. What do you mean by the other one?' }),
    JSON.stringify({ learner_quote: 'the other one', reply: 'Your answer is wrong. What do you mean by the other one?' }),
    JSON.stringify({ learner_quote: 'the other one', reply: 'Which value? Which operation?' })]) {
    assert.equal(validateInterpretationClarification(bad, ctx).allow, false, `${id}: ${bad}`);
  }
  assert.equal(JSON.stringify(session), before, 'validation mutated evidence');
  session.history.push({ role: 'assistant', content: reply });
  assert.equal(validateInterpretationClarification(candidate, ctx).allow, false);
}
const reportedCart=bank.find(row=>row.cartridge.question_id==='s3q09').cartridge;
const reportedSession={conceptStates:{understands_goal:'BLOCKED'},history:[]};
const naturalClarification="When you say you don't understand, do you mean the phrase 'area divided by known side' or the idea that the perimeter helps us find x?";
assert.equal(validateInterpretationClarification(JSON.stringify({learner_quote:'I DONT UNDERSTAND.',reply:naturalClarification}),{
  cart:reportedCart,session:reportedSession,activeStepId:'understands_goal',message:'I DONT UNDERSTAND.'
}).allow,true,'A source-bound clarification must not require verbatim visible echo');
const prompt = clarificationMessages({ contextPrompt: 'source reference', history: [{ role: 'assistant', content: 'Which value?', secret: true }], message, locale: 'fr' });
assert.match(prompt[0].content, /Quebec French/);
assert.equal('secret' in prompt[1], false);
assert.equal(shapeStudentTurnResponse({ assessment_notice: 'tutor_uncertain' }).assessment_notice, 'tutor_uncertain');
assert.equal('assessment_notice' in shapeStudentTurnResponse({ assessment_notice: 'secret' }), false);
const analyticsSession={conceptStates:{},litCount:0,totalConcepts:1};
for(let i=0;i<2;i++) recordSessionTurn(analyticsSession,{mode:'interpretation_clarification',conceptDelta:0,visibleReply:reply,moveClass:'productive'});
let analytics=buildSessionAnalytics(analyticsSession);
assert.equal(analytics.interventions.tutor_uncertainty,2);
assert.equal(analytics.interventions.tutor_uncertainty_streak,2);
assert.equal(analytics.interventions.misconceptions,0);
recordSessionTurn(analyticsSession,{mode:'ollama',conceptDelta:0,visibleReply:'Which quantity?',moveClass:'productive'});
assert.equal(buildSessionAnalytics(analyticsSession).interventions.tutor_uncertainty_streak,0);

const listen = server => new Promise(resolve => server.listen(0, '127.0.0.1', () => resolve(server.address().port)));
let calls = 0;
let recoveryCalls = 0;
let invalidRecovery = false;
const provider = http.createServer(async (req, res) => {
  let raw = ''; for await (const chunk of req) raw += chunk;
  const input = JSON.parse(raw || '{}'); calls++;
  const recovery = input.messages?.[0]?.content.includes('INTERPRETATION RECOVERY');
  if (recovery) recoveryCalls++;
  const content = recovery ? (invalidRecovery ? 'not JSON' : JSON.stringify({ learner_quote: 'the other one', reply })) : '2 + 2 = 5. What do you get?';
  res.writeHead(200, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify({ choices: [{ message: { role: 'assistant', content } }], usage: { prompt_tokens: 10, completion_tokens: 10, total_tokens: 20 } }));
});
const providerPort = await listen(provider);
const reservation = http.createServer(); const port = await listen(reservation); await new Promise(r => reservation.close(r));
const child = spawn(process.execPath, ['server.js'], { windowsHide: true, stdio: ['ignore','ignore','pipe'], env: {
  ...process.env, PORT: String(port), MAESTRO_EXPERT_PILOT: 'true', MAESTRO_STUDENT_OPENING: 'deterministic',
  MAESTRO_EXPERT_PILOT_QUESTIONS: ids.join(','),
  MAESTRO_TUTOR_BRIEF: 'on', MAESTRO_LLM_PRIMARY: 'true', MAESTRO_TUTOR_PROFILE: 'production',
  MAESTRO_PRODUCTION_FAIL_CLOSED: 'true', MAESTRO_SESSION_INSIGHTS_ENABLED: 'false',
  DEEPSEEK_API_KEY: 'test-only-no-cloud', DEEPSEEK_BASE_URL: `http://127.0.0.1:${providerPort}/v1`, DEEPSEEK_MODEL: 'deepseek-v4-flash',
} });
let errors=''; child.stderr.on('data', x => errors+=x);
try {
  const base = `http://127.0.0.1:${port}`;
  for (let i=0;i<100;i++) { try { if ((await fetch(`${base}/api/health`)).ok) break; } catch {} await new Promise(r=>setTimeout(r,50)); }
  const post = async (path, body, expectedStatus = 200) => {
    const response = await fetch(base+path, { method:'POST', headers:{ 'Content-Type':'application/json', 'X-Maestro-Response-Plane':'student', 'X-Maestro-Tutor-Profile':'production', 'X-Maestro-Test-Insights':'1' }, body:JSON.stringify(body) });
    const data=await response.json(); assert.equal(response.status,expectedStatus,JSON.stringify(data)); return data;
  };
  for (const id of ids) {
    const fields={cartridge_id:id,session_id:`clarification-test-${id}`,resume:false};
    const start=await post('/api/start',fields);
    const chat=await post('/api/chat',{...fields,message});
    assert.equal(chat.response,reply,JSON.stringify(chat));
    assert.equal(chat.assessment_notice,'tutor_uncertain');
    assert.equal(chat.coherence.attempt_kind,'tutor_uncertain');
    assert.equal(chat.lit_count,start.lit_count);
    assert.deepEqual(chat.graph_delta,[]);
    console.log(`${id}: grounded clarification delivered, no assessment credit`);
  }
  const failureFields = { cartridge_id:'s3q09', session_id:'clarification-rollback-test', resume:false };
  const fresh = await post('/api/start',failureFields);
  invalidRecovery = true;
  const recoveryBefore = recoveryCalls;
  const failed = await post('/api/chat',{...failureFields,message},503);
  assert.equal(failed.error,'tutor_turn_failed');
  assert.equal(recoveryCalls - recoveryBefore,1,'must not loop recovery after invalid output');
  assert.equal('guard_reply_previews' in failed,false,'private diagnostics cannot leak through errors');
  invalidRecovery = false;
  const retried = await post('/api/chat',{...failureFields,message});
  assert.equal(retried.response,reply);
  assert.equal(retried.lit_count,fresh.lit_count);
  assert.deepEqual(retried.graph_delta,[]);
  assert.equal(retried.analytics.turns.student,1,'failed request must not commit history/analytics');
  assert.equal(retried.analytics.interventions.tutor_uncertainty,1);
  assert.equal(retried.analytics.interventions.misconceptions,0);
  console.log(`PASS: clarification boundaries and three real API routes (${calls} fake calls; zero model inference)`);
} finally {
  child.kill(); await new Promise(r => child.once('exit',r));
  await new Promise(r => provider.close(r));
}
