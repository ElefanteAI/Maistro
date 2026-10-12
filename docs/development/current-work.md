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

Use the published [`integration/maestro-sec3-sec4`](https://github.com/ElefanteAI/Maistro/tree/integration/maestro-sec3-sec4) branch. It descends from the canonical checkout's `2679bca` and includes `main`; Git history records its current tip.

This is the single published integration line for selected Sec 3/Sec 4 work. It carries Q2-v7, Q2-usability, Windows-delivery-assessment, testing-executable, and the selected Q1/Q2 teaching changes. The separate `codex/q2-explicit-completed-work` line contains a rejected divergent attempt and remains evidence-only; do not merge it wholesale.

The checkout topology is **not yet consolidated**. Canonical `C:\Users\PC-02\Documents\Maistro` is dirty on predecessor branch `fix/teaching-evidence-recovery`. The integration checkout at `C:\Users\PC-02\Documents\Maistro\.q2-usability-diagnostic` is a worktree of a second repository under `.q2-v7`; it has 5 modified factory/evidence files and 751 untracked status entries, including nested snapshots. A non-writing workspace audit found 7 repository/worktree copies, 53,511 files, and 2,849 byte-identical groups; these counts do not establish semantic redundancy. One extracted 2,294-file snapshot was verified byte-identical to its retained ZIP and removed; archive SHA-256: `546deec13ea636c5151a26429589dfb18958845f29047d50d051d49b99eaf060`. Preserve all remaining dirty evidence. Do not switch, reset, bulk-add, move, or delete copies until their unique content is reconciled.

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
| Hermes S3Q01 diagnostic | FAIL: one newly authorized run produced two Student/Tutor exchanges, then stopped when the third Hermes response failed the plain-message check. The tutor also missed the student's quartile question. Both accepted student responses reported $0; the third response cost is unknown. Run artifact: `data/benchmarks/bank-recordings/hermes-s3q01-normal-20261012-r3/`. Diagnostic only; no qualification. |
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

- Removed 8 redundant remote branch names after verifying each tip is an ancestor of integration, then removed the merged PR #16 source ref. Their commits remain reachable from integration or the merged PR; no unique work was discarded.
- `main` and `integration/maestro-sec3-sec4` remain. Retain the open PR #13 branch, rejected Q2 explicit-work branch, active recovery/Q2 worktree refs, the local S4Q14 qualification ref, and six older Windows/onboarding refs with unique commits until their actual changes are reviewed.
- No local checkout or factory record was moved or deleted. The only local deletion was the exact extracted duplicate above; its ZIP remains. Remote-branch cleanup does not resolve the remaining duplicate repository/worktree copies.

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
- **Baseline:** Published integration branch; the canonical `Maistro` checkout and nested integration worktree remain separate and dirty.
- **Evidence:** Focused math checks pass (54, 41, 15); the Ollama Student UI completed two S3Q01 turns. Hermes profile resolution passes its focused harness. The newly authorized Hermes run completed two exchanges but the third Student generation failed its plain-message check; the tutor missed an explicit quartile question. Its one-attempt authorization is consumed. Live Q1 recovery still fails with `fetch failed`; English production gate fails because candidate status is `IN_DEVELOPMENT`.
- **Decisions:** Keep the rejected explicit-work branch as evidence only. Do not merge rejected attempts or change immutable factory events.
- **Blockers:** Q1 live recovery; Q2 teaching/evaluator calibration; exact-candidate qualification; signing and pristine Windows test access.
- **Resources:** The Hermes student made two accepted requests with provider-reported cost $0 (7,127 reported tokens total); a third HTTP 200 response failed protocol validation and supplied no usage/cost, so that cost is unknown. Tutor-side usage/cost is not exposed in the lesson artifact. No paid inference or additional credits were requested.
- **Next action:** Preserve Ollama on port 3001 and the Hermes diagnostics on 3012–3014; the r3 one-attempt authorization is consumed. Do not make another Hermes inference without fresh approval. Resume reconciling the nested checkout's factory/evidence edits and untracked entries without overwriting them, followed by Q1 `fetch failed` diagnosis and exact Student/Tutor/reopen proof.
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
