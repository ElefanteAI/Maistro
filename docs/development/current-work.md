# MAESTRO — current work

> **Question answered:** What is the current delivery objective, verified status, unresolved blocker and next action?
> **Type:** Mutable current-state snapshot
> **Authority:** Sole documentation authority for active engineering priorities and resume context
> **Updated:** 2026-10-13.

## Delivery contract

**Goal ID:** MAESTRO-WIN-EN-RELEASE.
**Done when:** One frozen Windows-English candidate passes source-faithful teaching, truthful Student-to-authenticated-Tutor evidence through save/restart/reopen, exact-candidate 150-interaction and 96-lesson qualification, signed x64/ARM64 installers on pristine native Windows, and verified delivery instructions/checksums.
**Non-goals:** French pedagogical qualification, mobile release, replacement factory, unrelated architecture work, paid inference or added credits. Preserve bilingual shape and accepted evidence.

## Active checkout and remote identity

- **Local workspace:** `C:\Users\PC-02\Documents\M`; `git rev-parse --show-toplevel` confirmed this root. Current HEAD is detached at `efc2a0a`; the worktree has additional user changes. Preserve all other modifications and untracked evidence.
- **Remote:** configured `origin` is `https://github.com/ElefanteAI/Maistro.git`. `Maistro` is the remote repository slug, not the local checkout name. Keep valid GitHub URLs unchanged; local workspace links and instructions point to `M`.
- **Integration history:** [`integration/maestro-sec3-sec4`](https://github.com/ElefanteAI/Maistro/tree/integration/maestro-sec3-sec4) is the branch receiving the focused commits. Its earlier merge/closeout SHAs below describe prior history; this detached checkout is not a local branch checkout.

## SEC3 Q1 local checkpoint — 2026-10-13

- **Local app-route end-to-end:** `node scripts/verify-hermes-concern-case.js` passed. Its Q1 replay uses the real local server/orchestrator route with a fixture provider; it binds the authored grouping answer to the exact ConcernCase and resolves it only after learner confirmation. It is not live-model evidence.
- **Local regressions:** relevant-attempt 28, ConcernCase lifecycle, authored teaching 58, completion-close 37, clarification prompt 14, Hermes harness 221/221, and documentation policy (23 active Markdown files) passed at `efc2a0a`.
- **Prior live attempts (not acceptance):** `hermes-concerncase-s3q01-live-20261013c` stopped after 30 turns with 6/6 concepts lit but `session_complete=false`; `...live-20261013d` stopped after 30 turns with 3/6 lit. Both ended at `max_turns_reached`; neither Tutor export contains a ConcernCase.
- **Still unverified:** live-model ConcernCase resolution, completed live lesson, and project-bound Elefante save/read-back. No new external inference was made in this validation.
- **Live-run gate:** the pinned student model is `deepseek-v4.1-flash:cloud`; the one-case authorization has no finite cost cap, and its no-cost status is unknown. Do not make another remote inference call until no-cost access is verified or the user authorizes a cost boundary.
- **Separate broader release gate:** the Windows-English release contract remains the project goal; its inherited qualification records have not been re-run against `M@efc2a0a`.
- **Next action:** verify a no-cost authorized route (or obtain an explicit budget) before one scoped live SEC3 Q1 run; then check ConcernCase delivery/resolution, lesson completion, and project-bound persistence. Do not substitute models or count local replay as live acceptance.

### GitHub recovery boundary

- The pre-closeout remote tip was `e028b78ee783b2bda0c7c209ea82763eb9e8df49`; the merged line was 63 commits ahead and none behind. Those commits and the closeout checkpoint are now published on the integration branch.
- Other diagnostic worktrees and their private contents remain distinct; do not bulk-add them to this checkout.
- The historical integration audit recorded 717 untracked entries (including private/session evidence). Those counts describe that worktree at that time, not this `M` checkout. Do not bulk-import or stage them.
- The 12 Gemma4-named files in `data/benchmarks/release-evidence/` remain hash-bound historical records. S4Q14 runs reporting 150/150 are not current-runtime qualification.

## Inherited integration-branch status (not revalidated on M@4addcf2)

| Measure | Recorded integration-branch evidence |
|---|---|
| Bank | `47` cartridges, `308` concepts |
| Source/L0 | `47/47` cleared: `40` verified, `7` adjudicated |
| L1 | `47/47` green |
| L2 | `47/47` green; 188 executions |
| Current certification workload | `188` sequential runs |
| English model evidence | Candidate records core_gate PASS (150/150 interactions); qualification IN_DEVELOPMENT; 0/96 lessons. This is not production acceptance. |
| Exact-candidate model evidence | BLOCKED: manifest lists 10 release artifacts but 12 matching files exist; artifact metadata uses multiple runtime/corpus hashes. No current qualification is established. |
| Exhaustive registry | `0/47` certified, `47` pending, `0` source-blocked; diagnostic, not the English release gate |
| French review | `0/2,652` provenance fields reviewed across `0/47` complete cartridges |
| Capability coverage | PASS after regenerating: 308/308 deterministic; 172 structured/answer; 136 language/manual; 0 unsupported |
| Graph-stall regression | PASS: `node scripts/verify-simulator-v7-contract.js` |
| Tutor runtime contract | PASS: `node scripts/verify-tutor-brief-runtime.js` |
| Completion close | PASS: `node scripts/verify-completion-close.js`, 34 checks |
| Learner-math assessment | FAIL: 54-case verifier reports multiple failures on the merged tree; do not use its earlier results as current acceptance |
| Tutor-claim guard | FAIL: numeric routing assertions fail and the verifier stops on undefined `shouldPreferComputeNudge` |
| Solution-completion verifier | FAIL: test setup throws because `evidence_requirements[1]` is undefined |
| Tutor debrief | FAIL: verifier asserts “deeper scaffold replacement branch is exercised” |
| Live Q1 recovery | UNVERIFIED on the merged tree; the last pre-consolidation run ended at `fetch failed` |
| Bilingual shape | PASS for shape only: 47/47 shape-clean; French teaching incomplete in all 47 and remains deferred |
| UI i18n | PASS: 418 paired catalog leaves; cartridge audit has 0 shape issues |
| Documentation policy | PASS: 23 active Markdown files checked |
| Windows installer contract | PASS: source/lifecycle contract verifier on Python 3.11, x64 + ARM64 |
| English release gate | FAIL: candidate remains `IN_DEVELOPMENT`; candidate verifier stops on the 10-vs-12 artifact count mismatch |
| Certification / model qualification | NOT QUALIFIED: 0/47 certified; 0/96 lessons; candidate artifacts are not current exact-runtime proof |
| Windows delivery | BLOCKED: signed artifacts and pristine native x64/ARM64 validation unavailable |
L3: `0` pass, `0` fail, `46` stale; L4: `0` pass, `0` fail, `34` stale

## Factory record discrepancy

`data/development-factory/active-workspace.json` names `.q2-usability-diagnostic`, a separate workspace, not this `M` checkout. Historical factory records may contain absolute paths to other worktrees. Preserve those paths as evidence; do not treat them as the active local workspace or edit immutable events.

## Release milestone map

| Outcome | Status |
|---|---|
| Branch-history consolidation | PASS; published integration checkpoint SHA verified |
| Operating development factory | FAIL CLOSED; evidence hash mismatch |
| Approved qualification contract | PASS |
| Effective teaching and truthful Tutor/reopen | FAIL / UNVERIFIED |
| 150-interaction qualification | UNVERIFIED |
| 96-lesson qualification | UNVERIFIED |
| Signed pristine x64/ARM64 artifacts | BLOCKED |
| Verified final delivery | BLOCKED |

## Resume checkpoint

- **Task:** Continue the local SEC3 Q1 ConcernCase validation in this checkout; do not conflate it with Windows release qualification.
- **Baseline:** `C:\Users\PC-02\Documents\M`, detached HEAD `efc2a0a`; the focused evaluator fix and regression test are committed. Other user changes remain in the worktree.
- **Evidence:** Local server-route Q1 ConcernCase replay and related regression checks pass as listed above. Prior live attempts are incomplete and do not prove ConcernCase resolution.
- **Decisions:** `M` is the active local checkout; `Maistro` remains only the configured remote repository slug. Preserve older archive and evidence paths as provenance.
- **Blockers:** No-cost access for the pinned cloud student model, live ConcernCase resolution, and project-bound live persistence remain unverified.
- **Resources:** Local Node checks used fixture providers; no new external inference request was made.
- **Next action:** Verify no-cost authorization before a single scoped live run; otherwise keep live acceptance UNKNOWN.
- **Invalidation:** Reconcile if the checkout HEAD, remote target, active-workspace configuration, or recorded live evidence changes.

Human-only dependencies still required for final release: calibrated teaching-expert labels, code-signing access, and pristine native Windows x64/ARM64 test environments.

## Stop conditions

Do not claim a release while any required gate is failed, blocked, unknown, or stale. Preserve failed runs. Never convert synthetic, historical, or deterministic-only evidence into live or human acceptance. Do not delete a branch or evidence artifact until its unique commits and external references are accounted for.

## Evidence and procedure

- Development factory records and retained failures: `data/development-factory/`.
- Product acceptance and current milestones live in this file; factory counts do not grant product acceptance.
- Documentation routing: [`docs/README.md`](../README.md).
- Release procedure: [`scripts/release/README.md`](../../scripts/release/README.md).
- Engineering rules: [`.github/skills/maestro-v6/SKILL.md`](../../.github/skills/maestro-v6/SKILL.md).
