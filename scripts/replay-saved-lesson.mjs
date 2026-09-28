#!/usr/bin/env node
/** Diagnostic replay of recorded student messages against one frozen MAESTRO runtime.
 * No model-generated student turns, no qualification or persona pass claim. */
import fs from 'node:fs';
import { createHash } from 'node:crypto';
import path from 'node:path';

const [inputPath, outputPath, expectedRuntime] = process.argv.slice(2);
const base = process.env.MAESTRO_URL;
const token = process.env.MAESTRO_TUTOR_TOKEN;
if (!inputPath || !outputPath || !expectedRuntime || !base || !token) {
  throw new Error('usage: MAESTRO_URL=... MAESTRO_TUTOR_TOKEN=... node scripts/replay-saved-lesson.mjs input.json output.json runtime_sha256');
}
if (fs.existsSync(outputPath)) throw new Error('Refusing to overwrite recorded replay');
const inputBytes = fs.readFileSync(inputPath);
const input = JSON.parse(inputBytes);
const requestedTurns = String(process.env.MAESTRO_REPLAY_TURNS || '').trim();
const selectedTurns = requestedTurns ? requestedTurns.split(',').map(value => Number(value.trim())) : null;
if (selectedTurns && (selectedTurns.some(value => !Number.isSafeInteger(value) || value < 1)
  || new Set(selectedTurns).size !== selectedTurns.length)) throw new Error('Invalid replay turn selection');
const messages = (input.turns || [])
  .filter((_turn, index) => !selectedTurns || selectedTurns.includes(index + 1))
  .map(turn => turn.submitted_message).filter(Boolean);
if (selectedTurns && messages.length !== selectedTurns.length) throw new Error('Requested replay turn is absent');
if (!input.question_id || !messages.length || input.locale !== 'en') throw new Error('Expected an English saved lesson with student turns');
const headers = {
  'Content-Type': 'application/json', 'Accept-Language': 'en',
  'X-Maestro-Response-Plane': 'student', 'X-Maestro-Test-Insights': '1',
  'X-Maestro-Tutor-Profile': 'local', 'X-Maestro-Tutor-Token': token,
};
const request = async (url, init = {}) => {
  const response = await fetch(new URL(url, base), { ...init, headers, signal: AbortSignal.timeout(180000) });
  return { status: response.status, body: await response.json() };
};
const health = await request('/api/health');
if (health.status !== 200 || health.body.runtime_contract_sha256 !== expectedRuntime) {
  throw new Error('Frozen packaged runtime does not match the requested replay');
}
const sessionId = `saved-replay-${input.question_id}-${Date.now()}`;
const record = {
  schema: 'maestro-saved-student-replay-v1', qualification: false,
  note: 'Deterministic saved-message diagnostic, not a new Hermes persona or expert review.',
  selected_input_turns: selectedTurns,
  started_at: new Date().toISOString(),
  input_path: inputPath, input_sha256: createHash('sha256').update(inputBytes).digest('hex'),
  question_id: input.question_id, session_id: sessionId,
  expected_runtime_sha256: expectedRuntime,
  observed_runtime_sha256: health.body.runtime_contract_sha256,
  model: health.body.model, turns: [],
};
fs.mkdirSync(path.dirname(outputPath), { recursive: true });
const save = () => fs.writeFileSync(outputPath, JSON.stringify(record, null, 2) + '\n');
record.start = await request('/api/start', { method: 'POST', body: JSON.stringify({
  cartridge_id: input.question_id, session_id: sessionId, resume: false,
}) });
save();
if (record.start.status !== 200) throw new Error(`Start failed: HTTP ${record.start.status}`);
for (const [index, message] of messages.entries()) {
  const result = await request('/api/chat', { method: 'POST', body: JSON.stringify({
    cartridge_id: input.question_id, session_id: sessionId, message, locale: 'en',
  }) });
  record.turns.push({ n: index + 1, student: message, http_status: result.status,
    tutor: result.body.response || result.body.error || '',
    active_step_id: result.body.active_step_id || null,
    lit_count: result.body.lit_count ?? null,
    session_complete: result.body.session_complete ?? null,
    guard_failures: result.body.guard_failures || [],
    guard_stage: result.body.guard_stage || null,
    guard_reply_preview: result.body.guard_reply_preview || null,
    pedagogy_source: result.body.pedagogy_source || null,
  });
  save();
  if (result.status !== 200) break;
}
const exportUrl = `/api/session/export?${new URLSearchParams({
  session_id: sessionId, cartridge_id: input.question_id, locale: 'en',
})}`;
record.tutor_export = await request(exportUrl);
record.finished_at = new Date().toISOString();
save();
console.log(JSON.stringify({ output: outputPath, turns: record.turns.length,
  errors: record.turns.filter(turn => turn.http_status !== 200).length,
  export_status: record.tutor_export.status }));
