# MAESTRO — current work

> **Question answered:** What is the current delivery objective, verified status, unresolved blocker and next action?
> **Type:** Mutable current-state snapshot
> **Authority:** Sole documentation authority for active engineering priorities and resume context
> **Updated:** 2026-10-12.

## Delivery contract

**Goal ID:** MAESTRO-WIN-EN-RELEASE.
**Done when:** One frozen Windows-English candidate passes source-faithful teaching, truthful Student-to-authenticated-Tutor evidence through save/restart/reopen, exact-candidate 150-interaction and 96-lesson qualification, signed x64/ARM64 installers on pristine native Windows, and verified delivery instructions/checksums.
**Non-goals:** French pedagogical qualification, mobile release, replacement factory, unrelated architecture work, paid inference or added credits. Preserve bilingual shape and accepted evidence.

## Consolidated working branch

Use [`integration/maestro-sec3-sec4`](https://github.com/ElefanteAI/Maistro/tree/integration/maestro-sec3-sec4), currently based on commit `441d522d20059be489256b2255d6b9f3695fd0fb`. It is pushed to GitHub.

This branch carries the latest Q2/testing line, including the Q2-v7, Q2-usability, Windows-delivery-assessment and testing-executable ancestry, plus a focused commit of selected Q1/Q2 teaching changes. The separate `codex/q2-explicit-completed-work` branch contains a rejected divergent attempt and remains evidence-only; do not merge it wholesale.

The primary checkout `C:\Users\PC-02\Documents\Maistro` is a separate dirty worktree. The active integration checkout is `C:\Users\PC-02\Documents\Maistro\.q2-usability-diagnostic`. Preserve both. The integration checkout still has local factory/evidence edits and numerous untracked diagnostic artifacts not included in the branch commit. Inspect them individually before deciding what is portable; do not bulk-add or delete them.

## Verified status

| Measure | Current evidence |
|---|---|
| Bank | `47` cartridges, `313` concepts |
| Source/L0 | `47/47` cleared: `41` verified, `6` adjudicated |
| L1 | `47/47` green |
| L2 | `47/47` green; 188 executions |
| English model evidence | `0/150` core interactions registered; `0/96` lessons registered. This is not production acceptance. |
| Exhaustive registry | `0/47` certified, `47` pending, `0` source-blocked; diagnostic, not the English release gate |
| Current certification workload | `188` sequential runs |
| French review | `0/2,652` provenance fields reviewed across `0/47` complete cartridges |
| Cartridge compile | 47 cartridges, 313 concepts |
| Deterministic Q1/Q2 math | PASS: learner assessment 54/54; quantity comparison 41 controls; source-range claims 15; tutor-claim guard green |
| Live Q1 recovery | FAIL: `node scripts/verify-s3q01-recovery.js` ends at `fetch failed` |
| Bilingual shape | PASS for shape only: 47/47 shape-clean; French teaching incomplete in all 47 and remains deferred |
| UI journey | FAIL: catalog audit passes; full journey server did not become healthy |
| English release gate | FAIL: candidate is `IN_DEVELOPMENT`, not `QUALIFIED` |
| Certification / model qualification | NOT QUALIFIED: 0/47 certified; current 150-interaction and 96-lesson qualification unverified |
| Windows delivery | BLOCKED: signed artifacts and pristine native x64/ARM64 validation unavailable |
| Synthetic persistence rehearsal | PASS for that exact run only; not human acceptance: Student, authenticated Tutor, evidence integrity, save, restart and reopen |
L3: `0` pass, `0` fail, `46` stale; L4: `0` pass, `0` fail, `34` stale

## Factory record discrepancy

The live development-factory report fails closed on `evidence_hash_mismatch`; project-control and task checkpoint disagree about Q1/Q2. The packet on disk hashes to `6e440751ef9ae851cc62145b043d0ee1b7ca4690342f546578a3a5e947da84d4`, while the immutable task-created event binds `19288a14b5e69bd1ef94194571f84f53111c997f541383b28fa388926f8f8530`.

This discrepancy damages task tracking, not the product goal. Continue product work under the owner's explicit direction. Do not alter immutable events or claim that the factory accepted the task. Keep the mismatch visible until a proper factory recovery is available.

## Branch cleanup decision

- Q2-v7, Q2-usability, Windows delivery assessment, testing executable, and teaching-evidence-recovery are ancestors of the integration branch. Their history is therefore retained there.
- The rejected explicit-work branch has divergent commits and must be preserved as evidence, not merged.
- Several old branch refs point to commits already contained in `main`; they are candidates for branch-ref archival after confirming no open PR, release asset, or recovery link depends on them.
- Older installer branches contain unique commits. Compare their actual changes against the integrated installer before archiving; do not infer redundancy from age or branch names.
- No remote branch or historical evidence was deleted in this consolidation.

## Release milestone map

| Outcome | Status |
|---|---|
| Recoverable continuity | PASS |
| Operating development factory | UNVERIFIED; live integrity report fails |
| Approved qualification contract | PASS |
| Effective teaching and truthful Tutor/reopen | FAIL |
| 150-interaction qualification | UNVERIFIED |
| 96-lesson qualification | UNVERIFIED |
| Signed pristine x64/ARM64 artifacts | BLOCKED |
| Verified final delivery | BLOCKED |

## Resume checkpoint

- **Task:** Continue Q1/Q2 release work on `integration/maestro-sec3-sec4`; product work is authorized even though the factory task record is inconsistent.
- **Baseline:** Integration commit `441d522d20059be489256b2255d6b9f3695fd0fb`, pushed to origin; active checkout is `.q2-usability-diagnostic`.
- **Evidence:** Focused math checks pass (54, 41, 15); live Q1 recovery still fails with `fetch failed`; English production gate fails because candidate status is `IN_DEVELOPMENT`.
- **Decisions:** Keep the rejected explicit-work branch as evidence only. Do not merge rejected attempts or change immutable factory events.
- **Blockers:** Q1 live recovery; Q2 teaching/evaluator calibration; exact-candidate qualification; signing and pristine Windows test access.
- **Resources:** No provider calls or paid resources used for this consolidation; costs/tokens for historical work are not fully measured.
- **Next action:** Diagnose `fetch failed` in `scripts/verify-s3q01-recovery.js`, preserve the failure, then rerun the exact Q1 live Student/Tutor/reopen path.
- **Invalidation:** Reassess this checkpoint if the integration HEAD, candidate/model digest, Q1/Q2 source, qualification profile, or retained evidence changes.

Human-only dependencies still required for final release: calibrated teaching-expert labels, code-signing access, and pristine native Windows x64/ARM64 test environments.

## Stop conditions

Do not claim a release while any required gate is failed, blocked, unknown, or stale. Preserve failed runs. Never convert synthetic, historical, or deterministic-only evidence into live or human acceptance. Do not delete a branch or evidence artifact until its unique commits and external references are accounted for.

## Evidence and procedure

- Development factory records and retained failures: `data/development-factory/`.
- Product acceptance and current milestones live in this file; factory counts do not grant product acceptance.
- Documentation routing: [`docs/README.md`](../README.md).
- Release procedure: [`scripts/release/README.md`](../../scripts/release/README.md).
- Engineering rules: [`.github/skills/maestro-v6/SKILL.md`](../../.github/skills/maestro-v6/SKILL.md).
