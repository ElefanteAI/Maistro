# SEC3 Q1 ConcernCase — local verification record

> **Question answered:** What is verified for the SEC3 Q1 ConcernCase fix, and what remains unverified?
> **Evidence date:** 2026-10-13
> **Status:** Historical checkpoint; [current-work.md](../../development/current-work.md) is authoritative for present status.

## Checkout identity

- Local workspace: `C:\Users\PC-02\Documents\M`; Git root confirmed.
- Baseline: detached `4addcf2`; worktree already dirty. Preserve unrelated changes.
- Configured `origin` is `https://github.com/ElefanteAI/Maistro.git`. `Maistro` is the remote repository slug, not a local checkout path.

## Outcome and change

The SEC3 Q1 mode answer could be correctly evidenced for `checks_mode` while broad attempt classification selected `computes_mean_sum` as a numeric mismatch, falsely setting `openConcernPending`.

`lib/concept-evaluator.js` now suppresses that cross-step pending projection only when the active concept has independent evidence and the selected numeric mismatch lacks the concept's required authored numeric context. Explicitly wrong downstream claims still set pending state. The SEC3 Q1 grouping clarification remains bound to its ConcernCase and resolves only after learner confirmation in the scripted replay.

## Verification

These six local deterministic checks passed after the change:

```powershell
node scripts/verify-relevant-attempt-contract.js
node scripts/verify-hermes-concern-case.js
node scripts/verify-concern-case.js
node scripts/verify-authored-teaching-selection.js
node scripts/verify-completion-close.js
node scripts/verify-clarification-prompt.js
```

The relevant-attempt contract passed 28 checks; authored teaching selection passed 58; completion close passed 37; clarification prompt passed 14. The ConcernCase scripts passed their lifecycle and scripted replay assertions.

An additional, non-required `node scripts/verify-arithmetic-claim-binding.js` run failed at line 56 on the `substitutes_values` assertion. That failure was not investigated in this focused task and must not be reported as passing.

## Limits and next action

Scripted replay is not a live tutor lesson. No live provider call, full lesson completion, or lesson save/read-back through Elefante was verified here. The next acceptance step is an authorized live SEC3 Q1 run with the approved model, followed by exact ConcernCase delivery/resolution, mastery-based completion, and project-bound persistence verification. Do not substitute a model or claim live acceptance from these local checks.
