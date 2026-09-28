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
 *   6. boundary — progress starts a new task without falling back across that boundary
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ineffectiveRepeatReason, isRepeatedTutorReply, messageRequestsRecap, wouldExceedTutorReplyRepeatLimit } from '../lib/scaffold-escalation.js';

// ── Both sides of the A → B → A fix (same unresolved teaching task) ─────────────
// NEGATIVE: an alternation must be caught. Saved s4q02 evidence: the same paragraph
// shipped for eight turns because it was only compared with the immediately previous reply.
{
  const paragraph = 'Weakest to strongest means smallest |r| to largest |r|. Let\'s settle "Orders by strength": what order do you get with that rule?';
  const limitation = 'I do not have further verified support to offer for "Identify answer". Which rule do you want to apply here?';
  const alternating = {
    history: [{ role: 'assistant', content: paragraph }, { role: 'assistant', content: limitation }],
    analytics: { events: [] },
  };
  assert.equal(isRepeatedTutorReply(alternating, paragraph), true,
    'REGRESSION: A -> B -> A must be detected as a repeat within the same unresolved task');
  assert.notEqual(ineffectiveRepeatReason(alternating, paragraph), null,
    'the alternation must return a repeat reason (exact classification is not pinned)');
  console.log('OK negative: A -> B -> A alternation is detected as a repeat');
}

// POSITIVE 1: repetition is legitimate after new evidence (progress restarts the task).
{
  const paragraph = 'Weakest to strongest means smallest |r| to largest |r|. What order do you get with that rule?';
  const afterProgress = {
    history: [
      { role: 'assistant', content: paragraph },
      { role: 'learner', content: 'I used the absolute values.' },
      { role: 'assistant', content: 'Good, the absolution values are 0.56, 0.52 and 0.88.' },
      { role: 'learner', content: 'So the order is 2, 1, 3.' },
      { role: 'assistant', content: 'Which letter matches that order?' },
    ],
    analytics: { events: [{ type: 'concept_lit', concept_id: 'orders_by_strength', turn: 2 }] },
  };
  assert.equal(isRepeatedTutorReply(afterProgress, paragraph), false,
    'the same ask from before new evidence must not count as a repeat after progress');
  assert.equal(ineffectiveRepeatReason(afterProgress, paragraph), null,
    'progress must clear the repeat check');
  assert.notEqual(ineffectiveRepeatReason(afterProgress, paragraph, {
    graphAdvanced: true, openConcernPending: true,
  }), null, 'math progress must not clear a still-unanswered student question');
  assert.equal(ineffectiveRepeatReason(afterProgress, paragraph, {
    graphAdvanced: true, openConcernPending: false,
  }), null, 'a concern already resolved does not block normal progress-aware repetition');
  console.log('OK positive: legitimate repetition after new evidence is preserved');
}

// POSITIVE 2: an explicit recap request allows the same explanation again.
{
  const explanation = 'Absolute value means ignoring the sign: |-0.88| = 0.88.';
  const recap = {
    history: [{ role: 'assistant', content: explanation }],
    analytics: { events: [] },
  };
  assert.equal(messageRequestsRecap('Could you say that again please?'), true,
    'a recap request must be recognized');
  assert.equal(ineffectiveRepeatReason(recap, explanation, { recapRequested: messageRequestsRecap('Could you say that again please?') }), null,
    'an explicit recap request must clear the repeat check');
  assert.equal(ineffectiveRepeatReason(recap, explanation, {}), 'verbatim_repeat',
    'without a recap request the same explanation is still a repeat');
  console.log('OK positive: explicit recap requests allow repetition, silent repeats do not');
}

// POSITIVE 3: a progress event for the current, not-yet-recorded learner turn creates an
// empty new-task scope. The old fallback incorrectly compared against the previous task.
{
  const priorTaskReply = 'Which distribution is strongest?';
  const boundary = {
    history: [{ role: 'assistant', content: priorTaskReply }],
    analytics: { events: [{ type: 'concept_lit', concept_id: 'orders_by_strength', turn: 1 }] },
  };
  assert.equal(isRepeatedTutorReply(boundary, priorTaskReply), false,
    'a pre-progress reply must not cross into the newly unlocked task');
  assert.equal(ineffectiveRepeatReason(boundary, priorTaskReply), null,
    'an empty post-progress task scope must not fall back across the boundary');
  console.log('OK positive: repeat recovery stays inside the post-progress task boundary');
}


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
//
//    §25 UPDATE: the screen is now progress-aware (`ineffectiveRepeatReason`)
//    rather than verbatim (`isRepeatedTutorReply`). A verbatim-only check let a
//    new introductory sentence launder the same ineffective request, which is
//    precisely the acceptance loophole the orchestrator required closing. The
//    checks below therefore require the stronger predicate, and require that the
//    last-resort substitute changes scaffold DEPTH rather than only wording.
assert.ok(
  // The flag was renamed `allLit` -> `lessonComplete` after this check was written; the
  // progress-aware screen it guards is unchanged. Accept either name so the check tests
  // behaviour rather than a stale identifier (baseline: pre-existing red on d5010e7).
  /const repeatReason = (?:allLit|lessonComplete) \? null : ineffectiveRepeatReason\(session, visibleReply, repeatContext\);/.test(source),
  'prepareVisibleReply must screen the final visible reply with the progress-aware repeat check',
);
const prepare = source.slice(source.indexOf('export function prepareVisibleReply'), source.indexOf('export async function prepareReplyWithRecovery'));
assert.ok(prepare.includes('ineffectiveRepeatReason(session, visibleReply, repeatContext)'), 'repeat screen must live inside prepareVisibleReply');
// Progress signals must be supplied, or the check would punish real teaching.
assert.ok(/graphAdvanced: conceptDelta > 0/.test(prepare), 'graph advancement must clear the repeat check');
assert.ok(/openConcernPending: Boolean\(emitOptions\.openConcernTurn\)/.test(prepare),
  'an open concern must remain repeat-pending even when the math graph advances');
assert.ok(prepare.includes('buildOpenConcernRepeatHandoff(locale)'),
  'a repeated open-concern answer must hand off honestly rather than return to the unrelated step');
assert.ok(/depthChanged: !emitOptions\.openConcernTurn && Boolean\(emitOptions\.scaffoldDepthChanged\)/.test(prepare),
  'deeper scaffolding clears ordinary step repeats but not a still-open concern');
// The substitute must itself be non-repeating AND guard-legal, else the fix
// would trade one bad reply for another.
assert.ok(prepare.includes('const stillRepeats = candidate => Boolean(ineffectiveRepeatReason(session, candidate, repeatContext));'), 'substitute reply must be tested with the same progress-aware rule');
assert.ok(/replacement = alternative && !stillRepeats\(alternative\) && guardAllows\(alternative\)/.test(prepare), 'substitute reply must pass the tutor guard');
// finalContractFallback throws when every laddered candidate is itself a repeat.
// The last resort must change scaffold depth, NOT merely prepend a lead-in: a
// cosmetic prefix defeats a verbatim fingerprint while leaving the learner with
// the same unanswered ask.
assert.ok(/for \(const scaffoldTier of \[2, 3, 4\]\)/.test(prepare), 'must escalate scaffold depth as the last resort');
assert.ok(/if \(deeper && !stillRepeats\(deeper\) && guardAllows\(deeper\)\)/.test(prepare), 'the deeper rung must also be non-repeating and guard-legal');
assert.ok(!prepare.includes('const rephrased = `${leadIn} ${visibleReply}`'), 'the cosmetic lead-in rephrase must no longer be used to satisfy the repeat check');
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
