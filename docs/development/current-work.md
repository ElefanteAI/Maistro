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

### GitHub recovery boundary

- Recovery started from `042d0001c305c271faec967d210606b3703b7397`, matching `origin/integration/maestro-sec3-sec4`; this closeout stays on that same integration line. The existing `origin/fix/teaching-evidence-recovery` and `origin/codex/q2-v7` tips are ancestors of integration (164 and 118 commits behind it, respectively); their committed work is already consolidated.
- `origin/codex/q2-explicit-completed-work` is deliberately not consolidated: its tip has two commits absent from integration and remains rejected evidence. Keep it available; do not merge it wholesale.
- Canonical `C:\Users\PC-02\Documents\Maistro` is an older, dirty checkout at `2679bca` on `fix/teaching-evidence-recovery`: 38 modified tracked files and 1,992 untracked entries. Its untracked material includes a Chrome profile, snapshots, build output and data; never bulk-add or publish it. Its `verify-tutor-debrief.js` check fails at “deeper scaffold replacement branch is exercised.” Other focused checks passed on that older tree, but do not qualify its changes for transfer.
- The separate `.repair-open-concern` worktree has 7 modified tracked files and 19 untracked data entries. Its `verify-tutor-debrief.js` and `verify-completion-close.js` each fail a structural assertion; the completion-close behavioral cases before that assertion passed. Keep this work unaccepted and out of the integration branch.
- The detached `q2` worktree is at `853efdabb3cc0f1991628ccc54bc51de3ff4bbbb`, an integration ancestor, with 10 modified tracked files and 3,187 untracked entries. Its focused Tutor-debrief verifier fails the same scaffold assertion; its completion-close verifier cannot start because the referenced S3Q15 artifact is absent from that checkout. Most untracked entries are inside `.accepted-preview-853efdab`, a nested workspace snapshot that includes local environment files and logs; do not publish or bulk-add it. The referenced S3Q15 artifact exists in the integration and open-concern worktrees, but is not qualification evidence by itself.
- The `.q2-v7` worktree is at `3ebb8cb6c1b3e2cba6869ce7878ded7688f5ec43`, an integration ancestor, with no tracked edits and 334 untracked data entries. The integration worktree itself has 751 untracked entries. These remain unclassified; do not bulk-add them.
- A report-only workspace audit counted 21 folders, 53,527 files, 2,849 byte-identical groups and 64 tracked recovery files, with no audit errors. These counts identify copies, not semantic duplicates. No checkout, branch, or remaining evidence was deleted.
- The integration worktree had 5 modified tracked factory files and 751 untracked entries. The 5 tracked changes append 11 task events and update Q1/Q2 factory state and two Q2 diagnostic records; they are preserved as unaccepted diagnostics because the factory hash mismatch below remains. The Q2 `PASS_BOUNDED_FAKE_DELIVERY` record is a bounded fake-delivery diagnostic, not a real provider lesson. One test-referenced S3Q15 artifact was preserved at `data/benchmarks/bank-recordings/expert-preview-local-gemma4-20260926-s3q15-recovery-r5/s3q15_misconception.json`; it is explicitly `local_candidate_diagnostic` with `qualification: false`. The other 750 untracked entries remain unclassified and are not being added.

Keep the integration worktree as the only selected product line, but do not confuse that with a clean local workspace. Preserve the unaccepted local work until its exact contents and purpose have been deliberately reconciled. Do not switch, reset, bulk-add, move, or delete it as part of this handoff.

## Verified status

| Measure | Current evidence |
|---|---|
| Bank | `47` cartridges, `313` concepts |
| Source/L0 | `47/47` cleared: `40` verified, `7` adjudicated |
| L1 | `47/47` green |
| L2 | `47/47` green; 188 executions |
| English model evidence | `0/150` core interactions registered; `0/96` lessons registered. This is not production acceptance. |
| Exhaustive registry | `0/47` certified, `47` pending, `0` source-blocked; diagnostic, not the English release gate |
| Current certification workload | `188` sequential runs |
| French review | `0/2,652` provenance fields reviewed across `0/47` complete cartridges |
| Cartridge compile | 47 cartridges, 313 concepts |
| Deterministic Q1/Q2 math | PASS: learner assessment 54/54; quantity comparison 41 controls; source-range claims 15; tutor-claim guard green |
| Completion close | PASS: `node scripts/verify-completion-close.js`, 34 checks |
| Tutor debrief | FAIL: `node scripts/verify-tutor-debrief.js` asserts “deeper scaffold replacement branch is exercised”; do not accept the debrief route until this is resolved |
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
- `main` and `integration/maestro-sec3-sec4` remain. The `fix/teaching-evidence-recovery` and `codex/q2-v7` remote tips are already ancestors of integration; their names remain, but they contain no unique commits. Keep the rejected Q2 explicit-work branch (two unique commits) and the open, blocked PR #13 as evidence, not product changes. Six Windows/onboarding branches still have 2–16 commits absent from integration; keep them separate because installation work is outside this release scope. Preserve the local S4Q14 qualification ref and all dirty worktrees until their contents are reviewed.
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
- **Baseline:** The published integration branch extends the previously verified `042d0001c305c271faec967d210606b3703b7397` baseline. Resume from the latest integration tip; the predecessor checkout and separate open-concern worktree contain unaccepted local changes described in “GitHub recovery boundary.”
- **Evidence:** Focused math checks pass (54, 41, 15); completion-close passes 34 checks, while Tutor debrief fails its deep-scaffold replacement assertion. The Ollama Student UI completed two S3Q01 turns. Hermes profile resolution passes its focused harness. The newly authorized Hermes run completed two exchanges but the third Student generation failed its plain-message check; the tutor missed an explicit quartile question. Its one-attempt authorization is consumed. Live Q1 recovery still fails with `fetch failed`; English production gate fails because candidate status is `IN_DEVELOPMENT`.
- **Decisions:** Keep the rejected explicit-work branch as evidence only. Do not merge rejected attempts or change immutable factory events.
- **Blockers:** Tutor-debrief assertion; Q1 live recovery; Q2 teaching/evaluator calibration; exact-candidate qualification; signing and pristine Windows test access.
- **Resources:** The Hermes student made two accepted requests with provider-reported cost $0 (7,127 reported tokens total); a third HTTP 200 response failed protocol validation and supplied no usage/cost, so that cost is unknown. Tutor-side usage/cost is not exposed in the lesson artifact. No paid inference or additional credits were requested.
- **Next action:** Preserve Ollama on port 3001 and the Hermes diagnostics on 3012–3014; the r3 one-attempt authorization is consumed. Do not make another Hermes inference without fresh approval. First resolve the failing Tutor-debrief assertion without weakening its acceptance contract; then resume Q1 `fetch failed` diagnosis and exact Student/Tutor/reopen proof. Keep the factory mismatch and unaccepted predecessor work visible; do not import stale worktrees wholesale.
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
