#!/usr/bin/env node
/**
 * Runtime gate for MAESTRO_TUTOR_BRIEF=on.
 *
 * Starts a fake DeepSeek-compatible chat endpoint and a real MAESTRO server on
 * isolated local ports. Verifies /api/chat reaches the LLM path and sends a
 * TutorBrief-enabled system prompt without using cloud or Ollama.
 */

import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import http from 'node:http';
import net from 'node:net';

const groupingRequest = "I still don't know how to keep track without messing up. Could we group the repeated numbers together?";
const groupingClarification = 'Do you mean 14 plus 15, or every copy of those two values?';
const sourceGroupingRequest = 'Could we group the data, keeping every value?';
const workedGroupingRequest = 'That is a lot to add. Can you show me how to group the numbers?';
const modeMeaningRequest = 'I am not sure what mode means. Is it the middle number?';
const partitionRequest = 'Could we split the list into groups that I can add?';
const partitionDraft = "Let's group the numbers into three parts: the first 5, the next 5, and the last 5. What do you get when you add the numbers in each group separately?";
const partitionAnswer = 'I get 64 for the first five, 76 for the next five, and 94 for the last five.';
const partitionContinuation = "Now, let's add those three totals together: 64 + 76 + 94 =?";
const orientationAnswer = '15 appears four times; the mode is 15.';
const orientationDraft = "You've correctly counted the frequency of the values. Now, let's work on the mean. To find the mean, we need to add up all the values. What total do you get when you add 10 + 12?";
const linkedOrientationAnswer = 'Yes. I count 14 three times and 15 four times, so the mode is 15.';
const nominalOrientationAnswer = 'The mode is 15: I counted four appearances.';
const nominalOrientationDraft = "You've correctly identified the mode as 15, since it appears 4 times, which is more than any other value. Now, let's focus on calculating the mean. What's the sum of all the values in the data set?";
const composedTaskRequest = 'Can you show the grouped subtotals, so I can add their total?';
const composedTaskDraft = "One organized way to add the data is by chunks:\n\n10+12+14+14+14 = 64\n15+15+15+15+16 = 76\n18+18+19+19+20 = 94\n\nWhat's the total when you add 64, 76, and 94 together?";
const composedTaskAnswer = '64 + 76 is 140, and 140 + 94 is 234.';
const linkedOrientationDraft = "The mode is indeed 15 because it appears 4 times, which is more often than any other value. Now, let's move on to calculating the mean. To do that, we need to find the sum of all the values. What do you get when you add 10 and 12?";
const criterionRequest = 'The whole list is long and I lose track. Could we split it into three shorter groups?';
const criterionDraft = "Breaking it down into smaller groups can help. Let's group the values by their tens: 10+12, 14+14+14, 15+15+15+15+16, and 18+18+19+19+20. What's the sum of the first group, 10+12?";
const crossModeAnswer = '14 appears three times and 15 four times, so the mode is 15.';
const crossModeDraft = "You've correctly counted the frequencies of each value. Now, let's move on to calculating the mean. What is the sum of the given data values?";
const crossCriterionRequest = 'The list is long and I lose track. Could we split it into three shorter groups?';
const crossCriterionDraft = "Let's group the values by their tens. What is the sum of 10+12+14+14+14?";
const selectionRequest = '10 + 12 = 22. Could we split the whole list into groups so I can keep track?';
const selectionDraft = "10 + 12 = 22 is correct.\n\nSplitting the list into groups can be a great way to organize the data and make calculations easier. Let's try grouping the values by their tens: 10-19 and 20. What's the sum of the values in the first group, 10, 12, 14, 14, and 14?";
const selectionRepair = "Let's group the values: 10-19 and 20. What is the sum of the first group, 10, 12, 14, 14, 14, 15, 15, 15, 15, 16, 18, 18, 19 and 19?";
const meanTaskRequest = 'Could we do the division first?';
const adoptedPlanRequest = 'All of them except 20 are in the 10s, so that is still a big group. Could we use three shorter groups instead?';
const adoptedPlanDraft = "Grouping by tens digit can be a bit tricky with this data.\n\nLet's try grouping the values into three smaller groups based on their actual values. We can group the values 10-14, 15-19, and 20 separately.\n\nCan you calculate the sum of the values in the first group, which are 10, 12, 14, 14, and 14?";
const adoptedPlanAnswer = 'I get 64 for that first group.';
const arithmeticGroupRequest = 'That is a long list and I lose track. Could we split it into three shorter groups?';
const arithmeticGroupDraft = "Let's break it down into three groups. What's the sum of 10+12+14+14+14?";
const arithmeticGroupContinuation = "You've got the first group right. Now, what's the sum of 15+15+15+15+16?";
const parentSubsetRequest = 'Could we use ranges, then work on a smaller part of each group?';
const parentSubsetAnswer = 'I calculated 64 for the first group.';
const parentSubsetRepair = "Let's work on the second group. What is 15 + 15 + 15 + 15 + 16?";
const positionalRequest = '10 + 12 = 22. The whole list is long and I lose track. Could we split it into three shorter groups?';
const positionalDraft = "Breaking it down into smaller groups can make it easier to manage. Let's split the list into three groups: the first 5 values, the next 5 values, and the last 5 values. We've already calculated the sum of the first two values, which is 22. What is the sum of the next 5 values: 14 + 14 + 14 + 15 + 15?";
const positionalRepair = "Let's split the list into three groups: the first 5 values, the next 5 values, and the last 5 values. What is the sum of the first 5 values: 22 + 14 + 14 + 14?";
const criterionRepair = positionalRepair.replace('three groups:', 'three groups by position:');
const crossCriterionRepair = criterionRepair.replace('22 + 14', '10 + 12 + 14');
const changedNextGroupDraft = "You've correctly calculated the sum of the first group: 10 + 12 + 14 + 14 + 14 = 64.\n\nNow, let's look at the next group, which consists of the values 15, 15, 15, 15, and 16. Can you calculate the sum of this group?";
const consistentNextGroup = 'That subtotal is correct. The next group contains 15, 15, 15, 15, 16, 18, 18, 19 and 19. Can you calculate the sum of this group?';
const meanTaskDraft = "You correctly calculated the total sum: 64 + 76 + 94 = 234.\n\nNow, let's use this total to find the mean. What is the result when you divide 234 by 15?";
const meanAcknowledgementDraft = "You correctly calculated the mean: 234 divided by 15 is indeed 15.6.\n\nNow, let's check the median. What is the middle value of the data set when it's arranged in order?";
const modeMeaningDraft = "That's a very insightful question! While the middle number is important in the **median**, the **mode** is a different concept.\n\nThe **mode** is the value that occurs most frequently in a data set. Think of it as the most popular number. In this case, which number appears the most times in the given distribution?";
const workedGroupingDraft = ` Absolutely! We can break it down to make the calculation easier.

 We can group the numbers into chunks:
 * 10, 12, 14, 14, 14:▁▁10 + 12 + 14 + 14 + 14 = 64
 * 15, 15, 15, 15, 16: 15 + 15 + 15 + 15 + 16 = 76
 * 18, 18, 19, 19, 20: 18 + 18 + 19 + 19 + 20 = 94

 So, the total is 64 + 76 + 94 = ?`;
const incompleteGroupingDraft = "Absolutely! That's a smart way to organize the data. Let's group the repeated numbers to make the calculation easier.\n\nWe have:\n* 14 appears 3 times\n* 15 appears 4 times\n* 16 appears 1 time\n* 18 appears 2 times\n* 19 appears 2 times\n* 20 appears 1 time\n\nIf we add these up, what do we get?";

function freePort() {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      server.close(() => resolve(port));
    });
  });
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let body = '';
    req.setEncoding('utf8');
    req.on('data', (chunk) => { body += chunk; });
    req.on('end', () => {
      try {
        resolve(body ? JSON.parse(body) : {});
      } catch (err) {
        reject(err);
      }
    });
    req.on('error', reject);
  });
}

async function startFakeProvider(port, requests) {
  const server = http.createServer(async (req, res) => {
    if (req.method !== 'POST' || !req.url.endsWith('/chat/completions')) {
      res.writeHead(404, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'not_found' }));
      return;
    }

    try {
      const body = await readJsonBody(req);
      for (const message of body.messages || []) {
        assert.deepEqual(Object.keys(message).sort(), ['content', 'role'], 'private task metadata reached the provider');
      }
      requests.push(body);
      const systemPrompt = String(body.messages?.[0]?.content || '');
      const isGuardRepair = systemPrompt.includes('MAESTRO GUARD REPAIR:');
      const isS4Q17 = systemPrompt.includes('Question: s4q17');
      const isS3Q01 = systemPrompt.includes('Question: s3q01');
      const latest = body.messages?.at(-1)?.content;
      const arithmeticGroupSession = body.messages?.some(message => message.role === 'assistant' && message.content === arithmeticGroupDraft);
      const content = systemPrompt.includes('Question: s3q02')
        ? latest === '9x2-6x+4'
          ? 'A trinomial has three terms. In a squared binomial, both cross-products contribute to the middle term. What is 2 times 3x times 2?'
          : 'Now, can you expand (3x - 2)^2 into a trinomial?'
        : isS3Q01
        && latest === 'I added them and got 246. Is that right?'
          ? isGuardRepair
            ? "That's a very good start! You've correctly calculated the sum of the values. To find the **mean**, you divide the sum by the number of values. How many values are in the data set?"
            : 'You are absolutely right! Adding all the values together gives us 246. Now that we have the sum, what is the total number of values in the data set?'
        : isS3Q01
        ? latest === nominalOrientationAnswer
          ? nominalOrientationDraft
          : latest === composedTaskRequest
          ? composedTaskDraft
          : latest === composedTaskAnswer
          ? 'After dividing 234 by 15, what are the mean and median, and are they equal?'
          : latest === modeMeaningRequest
          ? modeMeaningDraft
          : latest === partitionRequest
          ? partitionDraft
          : latest === partitionAnswer
          ? partitionContinuation
          : latest === orientationAnswer
          ? orientationDraft
          : latest === linkedOrientationAnswer
          ? linkedOrientationDraft
          : latest === criterionRequest
          ? isGuardRepair ? criterionRepair : criterionDraft
          : latest === crossModeAnswer
          ? crossModeDraft
          : latest === crossCriterionRequest
          ? isGuardRepair ? crossCriterionRepair : crossCriterionDraft
          : latest === selectionRequest
          ? isGuardRepair ? selectionRepair : selectionDraft
          : latest === '214'
          ? 'What is 214 + 20?'
          : latest === meanTaskRequest
          ? meanTaskDraft
          : latest === adoptedPlanRequest
          ? adoptedPlanDraft
          : latest === arithmeticGroupRequest
          ? arithmeticGroupDraft
          : latest === parentSubsetRequest
          ? adoptedPlanDraft
          : latest === positionalRequest
          ? isGuardRepair ? positionalRepair : positionalDraft
          : latest === 'I get 64 for the first five.'
          ? 'What is the sum of the next five values: 15 + 15 + 15 + 15 + 16?'
          : latest === '76 for the next five.'
          ? 'What is the sum of the last five values: 18 + 18 + 19 + 19 + 20?'
          : latest === '94 for the last five.'
          ? 'What is 64 + 76 + 94?'
          : latest === parentSubsetAnswer
          ? isGuardRepair ? parentSubsetRepair : "Let's add the second group. What is 10 + 12?"
          : latest === '76 for the second group.'
          ? "Let's add this group. What is 76 + 18 + 18 + 19 + 19?"
          : arithmeticGroupSession && latest === adoptedPlanAnswer
          ? arithmeticGroupContinuation
          : arithmeticGroupSession && latest === '76'
          ? 'That subtotal is correct. What is 18 + 18 + 19 + 19 + 20?'
          : arithmeticGroupSession && latest === '94'
          ? 'What is 64 + 76 + 94?'
          : latest === adoptedPlanAnswer
          ? isGuardRepair ? consistentNextGroup : changedNextGroupDraft
          : latest === '150'
          ? 'The last group contains the single value 20. What is 64 + 150 + 20?'
          : latest === '15.6'
          ? meanAcknowledgementDraft
          : latest === 'The median is 15, so they are different.'
          ? 'Which values are the lower and upper quartiles?'
          : latest === '14 and 18'
          ? 'What is 18 - 14?'
          : latest === '4'
          ? 'What is the difference between the largest and smallest values?'
          : latest === workedGroupingRequest
          ? workedGroupingDraft
          : latest === '234'
          ? 'After dividing 234 by 15, what are the mean and median, and are they equal?'
          : latest === sourceGroupingRequest
          ? isGuardRepair
            ? 'Keep the single values separate while we group equal values. Start with the three 14s. What is 3 × 14?'
            : incompleteGroupingDraft
          : latest === 'Three 14s and four 15s; the mode is 15 and A is false.'
          ? "Excellent! You've correctly identified the **mode** and the corresponding statement's falsehood. You've also demonstrated a good understanding of how to count frequencies.\n\nNow, to move forward, can you think about how to calculate the **mean** of this data set? What's the first step you would take?"
          : latest === 'The mode is 15'
          ? "Excellent! You've correctly identified the **mode** as the value that occurs most frequently. Now, let's think about the **mean**. What is the sum of all the values in the data set?"
          : latest === groupingRequest
          ? "Absolutely! That's a smart approach. Let's start with just two groups. We have 14 appearing three times and 15 appearing four times. If we add those together, what do we get?"
          : latest === groupingClarification
          ? 'I meant every copy of those two values. The three 14s form one group and the four 15s another. What is 14+14+14?'
          : latest === '246'
          ? 'You correctly found 246. Adding means combining amounts. Start at 10, then count on 12. What is 10 + 12?'
          : latest === '22'
            ? 'That addition is correct. What is 14 + 14 + 14?'
          : latest === '42'
            ? 'That group is correct. What is 15 + 15 + 15 + 15?'
          : 'What total do you get when you add all 15 data values?'
        : isS4Q17 && !isGuardRepair
        ? 'Use cos(35\u00b0) = BC/86 to find BC. What value do you get?'
        : isGuardRepair
          ? 'Use sin(55\u00b0) = BC/86 for BC. What value do you get for BC?'
          : 'Good start. You are focusing on total surface area. For this step, what expression do you get when you multiply the base dimensions 2x and (x + 2)?';
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({
        id: 'fake-deepseek-chatcmpl',
        object: 'chat.completion',
        created: Math.floor(Date.now() / 1000),
        model: body.model || 'deepseek-v4-flash',
        choices: [{
          index: 0,
          message: {
            role: 'assistant',
            content,
          },
          finish_reason: 'stop',
        }],
        usage: {
          prompt_tokens: 120,
          completion_tokens: 32,
          total_tokens: 152,
        },
      }));
    } catch (err) {
      res.writeHead(500, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: err.message }));
    }
  });

  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, '127.0.0.1', resolve);
  });
  return server;
}

function waitForServer(child, port) {
  let stdout = '';
  let stderr = '';

  child.stdout.on('data', (chunk) => {
    stdout += chunk.toString();
  });
  child.stderr.on('data', (chunk) => {
    stderr += chunk.toString();
  });

  return new Promise((resolve, reject) => {
    const timeout = setTimeout(() => {
      reject(new Error(`server_start_timeout stdout=${stdout.slice(-500)} stderr=${stderr.slice(-500)}`));
    }, 12000);

    const interval = setInterval(async () => {
      try {
        const res = await fetch(`http://127.0.0.1:${port}/api/health`);
        if (res.ok) {
          clearTimeout(timeout);
          clearInterval(interval);
          resolve();
        }
      } catch {
        // Keep polling.
      }
    }, 250);

    child.once('exit', (code) => {
      clearTimeout(timeout);
      clearInterval(interval);
      reject(new Error(`server_exited_${code} stdout=${stdout.slice(-500)} stderr=${stderr.slice(-500)}`));
    });
  });
}

async function postJson(base, path, body) {
  const res = await fetch(`${base}${path}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Accept-Language': 'en',
      'X-Maestro-Response-Plane': 'student',
      'X-Maestro-Tutor-Profile': 'production',
      'X-Maestro-Test-Insights': '1',
    },
    body: JSON.stringify(body),
  });
  const text = await res.text();
  const json = text ? JSON.parse(text) : {};
  if (!res.ok) throw new Error(`${path} -> ${res.status}: ${text}`);
  return json;
}

function stopChild(child) {
  return new Promise((resolve) => {
    if (!child || child.killed) {
      resolve();
      return;
    }
    child.once('exit', resolve);
    child.kill('SIGTERM');
    setTimeout(() => {
      if (!child.killed) child.kill('SIGKILL');
      resolve();
    }, 1500).unref();
  });
}

async function main() {
  const providerPort = await freePort();
  const maestroPort = await freePort();
  const providerRequests = [];
  const fakeProvider = await startFakeProvider(providerPort, providerRequests);
  let child = null;

  try {
    child = spawn(process.execPath, ['server.js'], {
      cwd: process.cwd(),
      env: {
        ...process.env,
        PORT: String(maestroPort),
        MAESTRO_TUTOR_BRIEF: 'on',
        MAESTRO_LLM_PRIMARY: 'true',
        MAESTRO_AFFECT: 'on',
        MAESTRO_STUDENT_OPENING: 'deterministic',
        MAESTRO_TUTOR_PROFILE: 'production',
        MAESTRO_PRODUCTION_FAIL_CLOSED: 'true',
        MAESTRO_TUTOR_TOKEN: 'runtime-brief-token',
        MAESTRO_SESSION_INSIGHTS_ENABLED: 'false',
        DEEPSEEK_API_KEY: 'test-deepseek-key-12345',
        DEEPSEEK_MODEL: 'deepseek-v4-flash',
        DEEPSEEK_BASE_URL: `http://127.0.0.1:${providerPort}/v1`,
        DEEPSEEK_TIMEOUT_MS: '5000',
        DEFAULT_PROVIDER: 'deepseek',
      },
      stdio: ['ignore', 'pipe', 'pipe'],
    });

    await waitForServer(child, maestroPort);
    const base = `http://127.0.0.1:${maestroPort}`;
    const sessionId = `brief-runtime-${Date.now()}`;

    if (process.argv.includes('--progression-only')) {
      for (const message of ['16x2-8x+1', '1 - 8*x + 16*x^2']) {
        const id = `${sessionId}-${providerRequests.length}`;
        await postJson(base, '/api/start', { cartridge_id: 's3q02', session_id: id, resume: false });
        const before = providerRequests.length;
        const result = await postJson(base, '/api/chat', { cartridge_id: 's3q02', session_id: id, message });
        assert.equal(result.pedagogy_source, 'validated_llm');
        assert.equal(result.active_step_id, 'expands_second_square');
        assert.equal(result.concept_states.understands_strategy, 'LIT');
        assert.equal(result.concept_states.expands_first_square, 'LIT');
        assert.equal(providerRequests.length, before + 1, 'valid continuation should not need repair');
        const prompt = providerRequests.at(-1).messages[0].content;
        assert.match(prompt, /Expand second square|Expands second square/i);
        assert.doesNotMatch(result.response, /what is .*4x|explain.*strategy/i);
        const wrong = await postJson(base, '/api/chat', { cartridge_id: 's3q02', session_id: id, message: '9x2-6x+4' });
        assert.equal(wrong.concept_states.expands_first_square, 'LIT');
        assert.notEqual(wrong.concept_states.expands_second_square, 'LIT');
        assert.equal(wrong.active_step_id, 'expands_second_square');
      }
      console.log('PROGRESSION API: PASS (2 equivalent first answers; wrong second answer; zero model inference)');
      return;
    }

    const start = await postJson(base, '/api/start', {
      cartridge_id: 's3q05',
      session_id: sessionId,
      resume: false,
    });
    assert.equal(start.session_complete, false, 'start unexpectedly complete');

    const chat = await postJson(base, '/api/chat', {
      cartridge_id: 's3q05',
      session_id: sessionId,
      message: 'We need the total surface area.',
    });

    assert.equal(chat.pedagogy_source, 'validated_llm', 'chat did not use validated LLM path');
    assert.equal(chat.mode, 'deepseek', 'chat did not use fake DeepSeek provider');
    assert.match(String(chat.response || ''), /base dimensions 2x/i, 'unexpected fake provider response');
    assert.ok(providerRequests.length >= 1, 'fake provider did not receive chat request');

    const system = String(providerRequests.at(-1)?.messages?.[0]?.content || '');
    assert.match(system, /TUTOR BRIEF \(hidden from student\):/, 'system prompt missing TutorBrief block');
    assert.match(system, /Response contract:/, 'system prompt missing response contract');
    assert.match(system, /- Ask one question: yes/, 'system prompt missing one-question contract');
    assert.match(system, /- Max micro-moves: 1/, 'system prompt missing micro-move contract');
    assert.match(system, /- Plain math only: yes/, 'system prompt missing plain-math contract');
    assert.match(system, /- No final answer: yes/, 'system prompt missing no-final-answer contract');
    assert.match(system, /Active step:/, 'system prompt missing active step');
    assert.match(system, /Next operation:/, 'system prompt missing next operation');

    const repairSessionId = `brief-repair-${Date.now()}`;
    await postJson(base, '/api/start', {
      cartridge_id: 's4q17',
      session_id: repairSessionId,
      resume: false,
    });
    const beforeRepairCount = providerRequests.length;
    const repairChat = await postJson(base, '/api/chat', {
      cartridge_id: 's4q17',
      session_id: repairSessionId,
      message: 'DE and BC are parallel sides, and we need the height for the trapezoid area.',
    });

    assert.equal(repairChat.pedagogy_source, 'validated_llm', 'repair chat did not stay on validated LLM path');
    assert.equal(repairChat.mode, 'deepseek', 'repair chat did not use fake DeepSeek provider');
    assert.match(String(repairChat.response || ''), /sin\(55/i, 'guard-repaired response was not returned');
    assert.doesNotMatch(String(repairChat.response || ''), /cos\(35/i, 'guard-rejected response leaked');
    assert.ok(providerRequests.length >= beforeRepairCount + 2, 'guard repair did not make a second LLM call');
    const repairSystem = String(providerRequests.at(-1)?.messages?.[0]?.content || '');
    assert.match(repairSystem, /MAESTRO GUARD REPAIR:/, 'repair prompt missing guard repair block');
    assert.match(repairSystem, /REJECTED DRAFT/);
    assert.ok(repairSystem.includes('Use cos(35°) = BC/86 to find BC. What value do you get?'), 'real provider retry lost its rejected draft');
    assert.match(repairSystem, /Use only angles stated in the diagram facts/, 'repair prompt missing actionable mathematical correction');
    assert.doesNotMatch(repairSystem, /guard codes?|guard_reject/i, 'repair prompt exposed internal guard labels');
    assert.match(repairSystem, /ONE useful question/, 'repair prompt missing bounded teaching contract');
    assert.match(repairSystem, /TUTOR BRIEF \(hidden from student\):/, 'repair lost authoritative teaching context');
    assert.match(repairSystem, /DIAGRAM FACTS/, 'repair lost source mathematics');
    assert.ok(providerRequests.at(-1)?.messages?.length > 2, 'repair lost conversational context');
    assert.equal(providerRequests.at(-1)?.max_tokens, 300, 'repair must remain bounded while allowing an explanation');

    const praiseSessionId = `brief-praise-${Date.now()}`;
    await postJson(base, '/api/start', { cartridge_id: 's3q01', session_id: praiseSessionId, resume: false });
    await postJson(base, '/api/chat', { cartridge_id: 's3q01', session_id: praiseSessionId, message: 'The mode is 15' });
    const beforePraiseCount = providerRequests.length;
    const praiseChat = await postJson(base, '/api/chat', {
      cartridge_id: 's3q01', session_id: praiseSessionId, message: '246',
    });
    assert.equal(praiseChat.pedagogy_source, 'validated_llm', 'safe explanatory remainder must not become a canned fallback');
    assert.match(praiseChat.response, /Start at 10, then count on 12/);
    assert.doesNotMatch(praiseChat.response, /correctly|246|234/);
    assert.equal(providerRequests.length, beforePraiseCount + 1, 'removable praise must not waste a repair call');

    for (const message of ['22', '42']) {
      const partial = await postJson(base, '/api/chat', {
        cartridge_id: 's3q01', session_id: praiseSessionId, message,
      });
      assert.equal(partial.coherence.attempt_level, 'partial');
      assert.equal(partial.active_step_id, 'computes_mean_sum');
      assert.equal(partial.pedagogy_source, 'validated_llm');
      assert.match(partial.response, /correct/);
      assert.ok(!JSON.stringify(partial).includes('answerTask'));
    }

    const assertionSessionId = `brief-assertion-${Date.now()}`;
    await postJson(base, '/api/start', { cartridge_id: 's3q01', session_id: assertionSessionId, resume: false });
    await postJson(base, '/api/chat', { cartridge_id: 's3q01', session_id: assertionSessionId, message: 'The mode is 15' });
    const beforeAssertionCount = providerRequests.length;
    const assertionChat = await postJson(base, '/api/chat', {
      cartridge_id: 's3q01', session_id: assertionSessionId, message: 'I added them and got 246. Is that right?',
    });
    assert.equal(assertionChat.active_step_id, 'computes_mean_sum');
    assert.doesNotMatch(assertionChat.response, /246|absolutely right/);
    assert.match(assertionChat.response, /10\s*\+\s*12/);
    assert.ok(providerRequests.length >= beforeAssertionCount + 2, 'false live assertion did not reach guard repair');
    assert.equal(assertionChat.pedagogy_source, 'contract_guard', 'unhelpful count repair was accepted as sum recovery');
    assert.doesNotMatch(assertionChat.response, /good start|correctly calculated|How many values/);

    const grouped = await postJson(base, '/api/chat', {
      cartridge_id: 's3q01', session_id: assertionSessionId, message: groupingRequest,
    });
    assert.equal(grouped.pedagogy_source, 'validated_llm');
    assert.match(grouped.response, /those together/);
    const beforeClarificationCount = providerRequests.length;
    const clarified = await postJson(base, '/api/chat', {
      cartridge_id: 's3q01', session_id: assertionSessionId, message: groupingClarification,
    });
    assert.equal(clarified.coherence.attempt_level, 'none', 'clarification was graded as a numeric answer');
    assert.equal(clarified.active_step_id, 'computes_mean_sum');
    assert.equal(clarified.pedagogy_source, 'validated_llm');
    assert.match(clarified.response, /every copy of those two values/);
    assert.match(clarified.response, /14\+14\+14/);
    assert.equal(providerRequests.length, beforeClarificationCount + 1, 'valid clarification needed a repair or fallback');
    const clarificationPrompt = providerRequests.at(-1).messages[0].content;
    assert.doesNotMatch(clarificationPrompt, /INCORRECT ATTEMPT|SOURCE-BACKED OPERATIONS/);
    assert.match(clarificationPrompt, /asking what you mean, not asserting a mathematical answer/);

    // Exact source-position grouping from the saved Llama trace, through the
    // real commit/receipt path. No real model or installed app is used here.
    const partitionSessionId = `brief-partition-${Date.now()}`;
    await postJson(base, '/api/start', { cartridge_id: 's3q01', session_id: partitionSessionId, resume: false });
    await postJson(base, '/api/chat', { cartridge_id: 's3q01', session_id: partitionSessionId, message: modeMeaningRequest });
    const beforeOrientation = providerRequests.length;
    const orientation = await postJson(base, '/api/chat', { cartridge_id: 's3q01', session_id: partitionSessionId,
      message: orientationAnswer });
    assert.equal(orientation.response, orientationDraft);
    assert.equal(orientation.pedagogy_source, 'validated_llm');
    assert.equal(orientation.active_step_id, 'computes_mean_sum');
    assert.equal(providerRequests.length, beforeOrientation + 1, 'valid goal orientation triggered repair');
    for (const [message, expectedReply, expectedStep] of [
      [partitionRequest, partitionDraft, 'computes_mean_sum'],
      [partitionAnswer, partitionContinuation, 'computes_mean_sum'],
      ['234', 'After dividing 234 by 15, what are the mean and median, and are they equal?', 'checks_mean_median'],
    ]) {
      const before = providerRequests.length;
      const response = await postJson(base, '/api/chat', { cartridge_id: 's3q01', session_id: partitionSessionId, message });
      assert.equal(response.pedagogy_source, 'validated_llm', JSON.stringify(response));
      assert.equal(response.response, expectedReply, JSON.stringify(response));
      assert.equal(response.active_step_id, expectedStep);
      assert.equal(providerRequests.length, before + 1, 'valid partition/evidence cannot need repair');
      assert.doesNotMatch(JSON.stringify(response), /partitionWitness|sourceCollectionSha256|tutorTextSha256/);
    }

    const selectionSessionId = `brief-selection-${Date.now()}`;
    await postJson(base, '/api/start', { cartridge_id: 's3q01', session_id: selectionSessionId, resume: false });
    await postJson(base, '/api/chat', { cartridge_id: 's3q01', session_id: selectionSessionId, message: modeMeaningRequest });
    await postJson(base, '/api/chat', { cartridge_id: 's3q01', session_id: selectionSessionId, message: orientationAnswer });
    const beforeSelection = providerRequests.length;
    const selected = await postJson(base, '/api/chat', { cartridge_id: 's3q01', session_id: selectionSessionId, message: selectionRequest });
    assert.equal(selected.response, selectionRepair);
    assert.equal(selected.pedagogy_source, 'validated_llm');
    assert.equal(selected.active_step_id, 'computes_mean_sum');
    assert.equal(providerRequests.length, beforeSelection + 2, 'wrong membership must reach guarded repair');
    assert.match(providerRequests.at(-1).messages[0].content, /selection rule/);
    assert.ok(providerRequests.at(-1).messages[0].content.includes(JSON.stringify(selectionDraft)));
    for (const [message, expectedReply, expectedStep] of [
      ['214', 'What is 214 + 20?', 'computes_mean_sum'],
      ['234', 'After dividing 234 by 15, what are the mean and median, and are they equal?', 'checks_mean_median'],
    ]) {
      const before = providerRequests.length;
      const response = await postJson(base, '/api/chat', { cartridge_id: 's3q01', session_id: selectionSessionId, message });
      assert.equal(response.response, expectedReply, JSON.stringify({ response, prompt: providerRequests.at(-1)?.messages?.[0]?.content }));
      assert.equal(response.pedagogy_source, 'validated_llm');
      assert.equal(response.active_step_id, expectedStep);
      assert.equal(providerRequests.length, before + 1);
      assert.doesNotMatch(JSON.stringify(response), /sourceSelection|sourceCollectionSha256|tutorTextSha256/);
    }

    const groupingSessionId = `brief-grouping-${Date.now()}`;
    await postJson(base, '/api/start', { cartridge_id: 's3q01', session_id: groupingSessionId, resume: false });
    const beforeMeaningCount = providerRequests.length;
    const meaning = await postJson(base, '/api/chat', { cartridge_id: 's3q01', session_id: groupingSessionId, message: modeMeaningRequest });
    assert.equal(meaning.pedagogy_source, 'validated_llm');
    assert.equal(providerRequests.length, beforeMeaningCount + 1, 'ordinary teaching language must not trigger repair');
    assert.match(meaning.response, /value that occurs most frequently/);
    assert.equal(meaning.active_step_id, 'checks_mode', 'a definition cannot establish learner mastery');
    const beforeMethodCount = providerRequests.length;
    const method = await postJson(base, '/api/chat', { cartridge_id: 's3q01', session_id: groupingSessionId, message: 'Three 14s and four 15s; the mode is 15 and A is false.' });
    assert.equal(method.pedagogy_source, 'validated_llm');
    assert.equal(providerRequests.length, beforeMethodCount + 1, 'method discussion must not trigger guard repair');
    assert.match(method.response, /first step you would take/);
    assert.equal(method.active_step_id, 'computes_mean_sum', 'method discussion creates no extra graph checkpoint');
    const beforeGroupingCount = providerRequests.length;
    const sourceGrouped = await postJson(base, '/api/chat', {
      cartridge_id: 's3q01', session_id: groupingSessionId, message: sourceGroupingRequest,
    });
    assert.equal(sourceGrouped.pedagogy_source, 'validated_llm');
    assert.equal(sourceGrouped.active_step_id, 'computes_mean_sum');
    assert.equal(providerRequests.length, beforeGroupingCount + 2);
    assert.match(sourceGrouped.response, /three 14s/);
    const sourceGroupingRepair = providerRequests.at(-1).messages[0].content;
    assert.ok(sourceGroupingRepair.includes(JSON.stringify(incompleteGroupingDraft)));
    assert.match(sourceGroupingRepair, /Omitted source entries: 10, 12/);

    const beforeWorkedCount = providerRequests.length;
    const worked = await postJson(base, '/api/chat', {
      cartridge_id: 's3q01', session_id: groupingSessionId, message: workedGroupingRequest,
    });
    assert.equal(worked.pedagogy_source, 'validated_llm');
    assert.equal(providerRequests.length, beforeWorkedCount + 1, 'correct worked arithmetic must not trigger repair');
    assert.match(worked.response, /64 \+ 76 \+ 94 =\s*\?/);
    assert.equal(worked.active_step_id, 'computes_mean_sum', 'the tutor cannot grant mastery');
    const answered = await postJson(base, '/api/chat', {
      cartridge_id: 's3q01', session_id: groupingSessionId, message: '234',
    });
    assert.equal(answered.pedagogy_source, 'validated_llm');
    assert.equal(providerRequests.length, beforeWorkedCount + 2);
    assert.equal(answered.active_step_id, 'checks_mean_median', 'the natural answer must use the worked source groups');

    for (const [message, expectedReply, expectedStep] of [
      [meanTaskRequest, "Now, let's use this total to find the mean. What is the result when you divide 234 by 15?", 'checks_mean_median'],
      ['15.6', meanAcknowledgementDraft, 'checks_mean_median'],
      ['The median is 15, so they are different.', 'Which values are the lower and upper quartiles?', 'checks_iqr'],
      ['14 and 18', 'What is 18 - 14?', 'checks_iqr'],
      ['4', 'What is the difference between the largest and smallest values?', 'checks_range'],
    ]) {
      const before = providerRequests.length;
      const response = await postJson(base, '/api/chat', { cartridge_id: 's3q01', session_id: groupingSessionId, message });
      assert.equal(response.response, expectedReply, JSON.stringify(response));
      assert.equal(response.pedagogy_source, 'validated_llm');
      assert.equal(response.active_step_id, expectedStep);
      assert.equal(providerRequests.length, before + 1, 'valid arithmetic acknowledgement must not invoke repair');
      assert.doesNotMatch(JSON.stringify(response), /calculationEvidence|sourceWitness|precedingTaskSha256/);
    }

    for (const [index, answer] of ['234', composedTaskAnswer].entries()) {
      const sessionId = `brief-composed-task-${Date.now()}-${index}`;
      await postJson(base, '/api/start', { cartridge_id: 's3q01', session_id: sessionId, resume: false });
      for (const [message, expectedReply, expectedStep] of [
        [nominalOrientationAnswer, nominalOrientationDraft, 'computes_mean_sum'],
        [composedTaskRequest, composedTaskDraft, 'computes_mean_sum'],
        [answer, 'After dividing 234 by 15, what are the mean and median, and are they equal?', 'checks_mean_median'],
      ]) {
        const before = providerRequests.length;
        const response = await postJson(base, '/api/chat', { cartridge_id: 's3q01', session_id: sessionId, message });
        assert.equal(response.response, expectedReply, JSON.stringify(response));
        assert.equal(response.active_step_id, expectedStep);
        assert.equal(response.pedagogy_source, 'validated_llm');
        assert.equal(providerRequests.length, before + 1, 'one delivery; no unnecessary repair');
        assert.doesNotMatch(JSON.stringify(response), /sourceWitness|teachingTask|precedingTaskSha256/);
        console.log(JSON.stringify({ proof: 'composed-task-continuation', message, response: response.response,
          active_step: response.active_step_id, states: response.concept_states, provider_calls: 1 }));
      }
    }
    const linkedSessionId = `brief-linked-purpose-${Date.now()}`;
    await postJson(base, '/api/start', { cartridge_id: 's3q01', session_id: linkedSessionId, resume: false });
    const beforeLinked = providerRequests.length;
    const linked = await postJson(base, '/api/chat', { cartridge_id: 's3q01', session_id: linkedSessionId, message: linkedOrientationAnswer });
    assert.equal(linked.response, linkedOrientationDraft);
    assert.equal(linked.pedagogy_source, 'validated_llm');
    assert.equal(providerRequests.length, beforeLinked + 1, 'a valid goal/prerequisite explanation needs no repair');
    const linkedAnswer = await postJson(base, '/api/chat', { cartridge_id: 's3q01', session_id: linkedSessionId, message: '22' });
    assert.equal(linkedAnswer.response, 'That addition is correct. What is 14 + 14 + 14?');
    assert.equal(linkedAnswer.pedagogy_source, 'validated_llm');
    assert.equal(linkedAnswer.active_step_id, 'computes_mean_sum', 'the prerequisite answer is partial, not whole-goal mastery');
    assert.equal(providerRequests.length, beforeLinked + 2, 'the concise answer keeps its mathematical ownership');

    const continuitySessionId = `brief-continuity-${Date.now()}`;
    await postJson(base, '/api/start', { cartridge_id: 's3q01', session_id: continuitySessionId, resume: false });
    await postJson(base, '/api/chat', { cartridge_id: 's3q01', session_id: continuitySessionId, message: 'The mode is 15' });
    for (const [message, expectedReply, expectedStep, requests] of [
      [adoptedPlanRequest, adoptedPlanDraft, 'computes_mean_sum', 1],
      [adoptedPlanAnswer, consistentNextGroup, 'computes_mean_sum', 2],
      ['150', 'The last group contains the single value 20. What is 64 + 150 + 20?', 'computes_mean_sum', 1],
      ['234', 'After dividing 234 by 15, what are the mean and median, and are they equal?', 'checks_mean_median', 1],
    ]) {
      const before = providerRequests.length;
      const response = await postJson(base, '/api/chat', { cartridge_id: 's3q01', session_id: continuitySessionId, message });
      assert.equal(response.response, expectedReply, JSON.stringify(response));
      assert.equal(response.active_step_id, expectedStep);
      assert.equal(response.pedagogy_source, 'validated_llm');
      assert.equal(providerRequests.length, before + requests);
      assert.doesNotMatch(JSON.stringify(response), /groupingPlan|sourceSelection|originTutorSha256/);
    }
    const arithmeticSessionId = `brief-arithmetic-reference-${Date.now()}`;
    await postJson(base, '/api/start', { cartridge_id: 's3q01', session_id: arithmeticSessionId, resume: false });
    await postJson(base, '/api/chat', { cartridge_id: 's3q01', session_id: arithmeticSessionId, message: 'The mode is 15' });
    for (const [message, expectedReply, expectedStep] of [
      [arithmeticGroupRequest, arithmeticGroupDraft, 'computes_mean_sum'],
      [adoptedPlanAnswer, arithmeticGroupContinuation, 'computes_mean_sum'],
      ['76', 'That subtotal is correct. What is 18 + 18 + 19 + 19 + 20?', 'computes_mean_sum'],
      ['94', 'What is 64 + 76 + 94?', 'computes_mean_sum'],
      ['234', 'After dividing 234 by 15, what are the mean and median, and are they equal?', 'checks_mean_median'],
    ]) {
      const before = providerRequests.length;
      const response = await postJson(base, '/api/chat', { cartridge_id: 's3q01', session_id: arithmeticSessionId, message });
      assert.equal(response.response, expectedReply, JSON.stringify(response));
      assert.equal(response.active_step_id, expectedStep);
      assert.equal(response.pedagogy_source, 'validated_llm');
      assert.equal(providerRequests.length, before + 1, 'valid continuation needs no repair');
      assert.doesNotMatch(JSON.stringify(response), /answerReference|sourceWitness|tutorTextSha256/);
      assert.doesNotMatch(JSON.stringify(providerRequests.at(-1)), /answerReference|tutorTextSha256/);
    }
    const parentSessionId = `brief-parent-scope-${Date.now()}`;
    await postJson(base, '/api/start', { cartridge_id: 's3q01', session_id: parentSessionId, resume: false });
    await postJson(base, '/api/chat', { cartridge_id: 's3q01', session_id: parentSessionId, message: 'The mode is 15' });
    for (const [message, expectedReply, expectedStep, calls] of [
      [parentSubsetRequest, adoptedPlanDraft, 'computes_mean_sum', 1],
      [parentSubsetAnswer, parentSubsetRepair, 'computes_mean_sum', 2],
      ['76 for the second group.', "Let's add this group. What is 76 + 18 + 18 + 19 + 19?", 'computes_mean_sum', 1],
      ['150', 'The last group contains the single value 20. What is 64 + 150 + 20?', 'computes_mean_sum', 1],
      ['234', 'After dividing 234 by 15, what are the mean and median, and are they equal?', 'checks_mean_median', 1],
    ]) {
      const before = providerRequests.length;
      const response = await postJson(base, '/api/chat', { cartridge_id: 's3q01', session_id: parentSessionId, message });
      assert.equal(response.response, expectedReply, JSON.stringify(response));
      assert.equal(response.active_step_id, expectedStep);
      assert.equal(response.pedagogy_source, 'validated_llm');
      assert.equal(providerRequests.length, before + calls);
      assert.doesNotMatch(JSON.stringify(response), /selectionScope|sourceSelection|groupingPlan/);
    }
    const positionalSessionId = `brief-positional-convergence-${Date.now()}`;
    await postJson(base, '/api/start', { cartridge_id: 's3q01', session_id: positionalSessionId, resume: false });
    await postJson(base, '/api/chat', { cartridge_id: 's3q01', session_id: positionalSessionId, message: orientationAnswer });
    const crossSessionId = `brief-cross-sentence-${Date.now()}`;
    await postJson(base, '/api/start', { cartridge_id: 's3q01', session_id: crossSessionId, resume: false });
    const beforeCross = providerRequests.length;
    const cross = await postJson(base, '/api/chat', { cartridge_id: 's3q01', session_id: crossSessionId, message: crossModeAnswer });
    assert.equal(cross.response, crossModeDraft);
    assert.equal(cross.pedagogy_source, 'validated_llm');
    assert.equal(providerRequests.length, beforeCross + 1, 'a relevant transition needs no prescribed connector or repair');
    for (const [sessionId, request, repair] of [[positionalSessionId, positionalRequest, positionalRepair],
      [linkedSessionId, criterionRequest, criterionRepair], [crossSessionId, crossCriterionRequest, crossCriterionRepair]]) {
    for (const [message, expectedReply, expectedStep, calls] of [
      [request, repair, 'computes_mean_sum', 2],
      ['I get 64 for the first five.', 'What is the sum of the next five values: 15 + 15 + 15 + 15 + 16?', 'computes_mean_sum', 1],
      ['76 for the next five.', 'What is the sum of the last five values: 18 + 18 + 19 + 19 + 20?', 'computes_mean_sum', 1],
      ['94 for the last five.', 'What is 64 + 76 + 94?', 'computes_mean_sum', 1],
      ['234', 'After dividing 234 by 15, what are the mean and median, and are they equal?', 'checks_mean_median', 1],
    ]) {
      const before = providerRequests.length;
      const response = await postJson(base, '/api/chat', { cartridge_id: 's3q01', session_id: sessionId, message });
      assert.equal(response.response, expectedReply, JSON.stringify(response));
      assert.equal(response.active_step_id, expectedStep);
      assert.equal(response.pedagogy_source, 'validated_llm');
      assert.equal(providerRequests.length, before + calls);
      assert.doesNotMatch(JSON.stringify(response), /positionGroups|groupingPlan|sourceSelection/);
      if ([criterionRequest, crossCriterionRequest].includes(message)) {
        assert.match(providerRequests.at(-1).messages[0].content, /extra grouping criterion is unverified/);
      }
    }
    }
    console.log('verify-tutor-brief-runtime: PASS');
  } finally {
    await stopChild(child);
    await new Promise((resolve) => fakeProvider.close(resolve));
  }
}

main().catch((err) => {
  console.error(err.message);
  process.exit(1);
});
