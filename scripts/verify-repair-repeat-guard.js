#!/usr/bin/env node
/**
 * FC-03 regression: a guard-legal *repaired* LLM reply must not be accepted when
 * it repeats the previous tutor turn.
 *
 * Root cause covered: `runChatTurn` checked repeats on the first LLM draft, then
 * ran a math-guard repair whose result was accepted on `repairedGuard.allow`
 * alone. `evaluateTutorReply` never inspects history, so the repair could
 * reintroduce the verbatim repeat that had just been rejected.
 *
 * Observed live on s4q17 x steady-learner, turn 4 ("ok what next?").
 *
 * Checks are deterministic (no server, no model):
 *   1. positive — the repeat predicates fire on an identical previous reply
 *   2. positive — a genuinely new repair reply is not flagged
 *   3. structural — the repair acceptance branch is gated by the repeat check
 *   4. structural — the rejected repair is recorded as a guard failure
 *   5. structural — the shared emission choke point screens every delivery path
 *   6. positive — the last-resort rephrase defeats the fingerprint yet keeps the question
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { isRepeatedTutorReply, wouldExceedTutorReplyRepeatLimit } from '../lib/scaffold-escalation.js';

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const source = readFileSync(join(root, 'lib/session-orchestrator.js'), 'utf8');

const previous = 'Now that you have an expression for BC, we can calculate its numerical value. Do you have enough information to find the length of the other parallel side, DE?';
const session = { history: [{ role: 'assistant', content: previous }] };

// 1. The predicates used by the fix must detect the live failure shape,
//    including trailing-whitespace/case drift that a repair often introduces.
assert.equal(isRepeatedTutorReply(session, previous), true, 'identical repair reply must be flagged');
assert.equal(isRepeatedTutorReply(session, `  ${previous.toUpperCase()}  `), true, 'case/space drift must still count as a repeat');
assert.equal(
  isRepeatedTutorReply(session, previous) || wouldExceedTutorReplyRepeatLimit(session, previous),
  true,
  'combined repair guard condition must reject the repeat',
);

// 2. A real advance must remain acceptable, so the fix cannot cause a stall.
const advanced = 'Which trigonometric ratio links the 55 degree angle to the side you already named?';
assert.equal(isRepeatedTutorReply(session, advanced), false, 'new repair reply must stay acceptable');
assert.equal(wouldExceedTutorReplyRepeatLimit(session, advanced), false, 'new repair reply must not hit the repeat limit');

// 3. Acceptance of the repaired reply must be conjoined with the repeat check.
assert.ok(
  /const repairRepeats = isRepeatedTutorReply\(session, repairedReply\)\s*\|\|\s*wouldExceedTutorReplyRepeatLimit\(session, repairedReply\);/.test(source),
  'repair path must compute repairRepeats from the repaired reply',
);
assert.ok(
  source.includes('if (repairedGuard.allow && !repairRepeats) {'),
  'repaired reply must only be accepted when it is not a repeat',
);
// Negative control: the ungated form must be gone.
assert.ok(
  !/if \(repairedGuard\.allow\) \{/.test(source),
  'ungated repair acceptance (regression) must not be present',
);

// 4. A rejected repair must be observable in guard diagnostics.
const repairBlock = source.slice(source.indexOf('const repairRepeats'), source.indexOf('if (repairedGuard.allow && !repairRepeats)'));
assert.ok(repairBlock.includes("'llm_repair'"), 'rejected repair must be attributed to the llm_repair stage');
assert.ok(repairBlock.includes('repeated_ineffective_tutor_request'), 'rejected repair must record the repeat failure code');

// 5. The shared emission choke point must screen repeats for every delivery
//    path, not only the LLM repair path. A path-specific check is insufficient:
//    the repeat also appeared from other paths (observed live on
//    s4q06 x persistent-misconception, turns 4-5).
assert.ok(
  /if \(!allLit && isRepeatedTutorReply\(session, visibleReply\)\) \{/.test(source),
  'prepareVisibleReply must screen the final visible reply for repeats',
);
const prepare = source.slice(source.indexOf('export function prepareVisibleReply'), source.indexOf('export async function prepareReplyWithRecovery'));
assert.ok(prepare.includes('isRepeatedTutorReply(session, visibleReply)'), 'repeat screen must live inside prepareVisibleReply');
// The substitute must itself be non-repeating AND guard-legal, else the fix
// would trade one bad reply for another.
assert.ok(prepare.includes('!isRepeatedTutorReply(session, alternative)'), 'substitute reply must not itself be a repeat');
assert.ok(/replacement = alternative && !isRepeatedTutorReply\(session, alternative\) && guardAllows\(alternative\)/.test(prepare), 'substitute reply must pass the tutor guard');
// finalContractFallback throws when every laddered candidate is itself a repeat,
// so a guaranteed non-verbatim rephrase is required or the repeat still ships.
assert.ok(prepare.includes('const rephrased = `${leadIn} ${visibleReply}`'), 'must fall back to a non-verbatim rephrase of the same request');
assert.ok(/if \(!isRepeatedTutorReply\(session, rephrased\) && guardAllows\(rephrased\)\) replacement = rephrased;/.test(prepare), 'the rephrase must also be non-repeating and guard-legal');
assert.ok(prepare.includes("Reprenons ce point ensemble, autrement."), 'the rephrase lead-in must be localized for fr');
// The turn must never be failed just because no substitute exists.
assert.ok(prepare.includes('emitOptions.unresolvedRepeat = true'), 'an unresolved repeat must be flagged, not thrown');
assert.ok(prepare.includes("appendGuardDiagnostics(\n      emitOptions,\n      'final',"), 'repeat at emit must be recorded in guard diagnostics');

// The rephrase must genuinely defeat the fingerprint used by the repeat check.
const repeatedText = 'What is the length of side AC?';
const rephrasedText = `Let's come back to that same point a different way. ${repeatedText}`;
assert.equal(isRepeatedTutorReply({ history: [{ role: 'assistant', content: repeatedText }] }, rephrasedText), false,
  'the rephrase must not be classified as a repeat');
// ...and it must preserve the original question so the step focus is not lost.
assert.ok(rephrasedText.includes(repeatedText), 'the rephrase must preserve the original request verbatim inside it');

console.log('verify-repair-repeat-guard: 6/6 checks passed');

