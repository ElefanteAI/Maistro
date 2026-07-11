# Current Development Work

> **Type:** Mutable current-state snapshot
> **Authority:** Sole documentation authority for active engineering priorities and resume context
> **Owner:** MAESTRO maintainer
> **Last verified:** 2026-07-10T23:14:11Z
> **Project state:** `PAUSED` by maintainer request on 2026-07-10
> **History:** Git history and `docs/archive/`; do not append cycle-by-cycle history here

## Resume first

The project is intentionally paused. Do not start implementation, a simulator, a provider-backed run, L3/L4 certification, or a release gate until the maintainer explicitly resumes the work. The handoff branch is `codex/local-first-ollama-tutor-contract`, associated with GitHub PR #2 (`maestro: harden Sec4 gates and v7 acceptance contract`). Git history on that branch is the publication record; this file remains the sole mutable resume authority.

At pause, deterministic evidence is green through L2: `47/47` cartridges compile, `312/312` concepts have deterministic capability coverage, L1 is `47/47`, and L2 is `47/47` with `188` executions and `587` canonical transcript turns. Release certification remains `0/47`: `20` Sec 3 cartridges are pending L3/L4 and `27` Sec 4 cartridges are blocked at L0 because the original Sec 4 question booklet is absent. This is not a v7-ready state.

| Stage | State | Verified result |
|---|---|---|
| Reverify current truth | `COMPLETE` | Inventory/source/release claims reconciled against current files |
| Resolve `s4q18` once | `COMPLETE: STOP-LOOP` | Controlled run missed both KPI thresholds and had one runtime error; never rerun it |
| Build cartridge compiler | `COMPLETE` | `47` cartridges and `312` concepts compile green |
| Remove dual runtime | `COMPLETE` | Phase orchestrator is unconditional; legacy switches, callback, implementation, and active config references removed |
| Eliminate question-specific logic | `COMPLETE` | Prompt ordering is cartridge-declared; no explicit question IDs remain in shared production modules |
| Close capability coverage | `COMPLETE` | `312/312` deterministic, `80` structured/answer, `232` justified language/manual, `0` unsupported |
| Certify cartridges | `PAUSED: 0/47` | Sec 3 L0 `20/20`; bank-wide L1 `47/47`; bank-wide L2 `47/47`; paid Sec 3 L3 requires explicit authorization; Sec 4 L0 blocked |
| Full-bank release gates | `DEFERRED` | Expected-red until all `47` cartridges are certified; do not run while paused |

Do not claim MAESTRO v7 ready. Deterministic gates prove machinery, not behavioral release quality.

## Controlled run result

The one authorized `normal x s4q18 x5` experiment is complete. Final artifact:

`student-engine/results/sim_s4q18_en_normal_x5_2026-07-10T22-49-16.json`

| KPI | Baseline | Controlled result | Required | Decision |
|---|---:|---:|---:|---|
| Completion | `2/5` | `1/5` | `>= 4/5` | miss/regression |
| Survey pass | `1/5` | `1/5` | `>= 3/5` | miss/no improvement |
| Correctness hard-fails | not separately reported | `0` correctness-category findings | `0` | pass only on this dimension |
| Runtime hard-fails | `0` in baseline artifact | `1` critical `V7_TUTOR_FALLBACK` | `0` for an interpretable clean run | miss |

Trial outcomes were DNF `7/9`, runtime error, complete/pass `9/9`, DNF `4/9`, and DNF `7/9`. Trial 1 proves the new included-angle validator can light `identifies_jpv_included_angle`, but the session still blocked at `area_JPV`; the validator hypothesis is insufficient for completion or survey quality.

Decision: `stop-loop`. Do not rerun, phrase-tune, or replace this experiment. Continue architecture and certification work.

The simulator process is gone. Generated simulator evidence was refreshed once after classification: the test-run log now has `693` rows and the Sec 4 registry remains `0` stable / `27` open. Tutor server PID `8631` was stopped during this handoff and port `3199` no longer has a listener. No paid simulation or provider-backed certification run is active or authorized.

## Stop conditions

- While project state is `PAUSED`, do not change code or generated evidence and do not launch MAESTRO services, simulators, or provider calls.
- Never launch a replacement or second paid `s4q18` run; the authorized experiment is complete and classified `stop-loop`.
- Stop `s4q18` symptom and phrase tuning after this run; its first trial already shows that the angle validator alone does not resolve downstream completion.
- Do not run a full Sec 4 batch before capability coverage and source certification are complete.
- Record missing source as a certification blocker rather than inferring prompt or diagram truth from solution material.

## Implemented architecture

### Cartridge compiler

- Owner: `lib/cartridge-compiler.js`.
- Fixtures/gate: `scripts/fixtures/cartridge-compiler-cases.json` and `scripts/verify-cartridge-compiler.js`.
- Startup: `server.js` compiles the complete bank before atomically replacing the cache.
- CI: `.github/workflows/cartridge-compiler.yml` runs `npm run verify:cartridges`.
- Contract: identity, complete concept order, dependency integrity, and acyclic graphs. Multiple graph roots are valid.

### Sole runtime

- `lib/session-orchestrator.js` unconditionally owns `classify -> evaluate -> apply -> target -> route -> validate -> emit`.
- `server.js` no longer contains `MAESTRO_ORCHESTRATOR`, `USE_ORCHESTRATOR`, `STUDENT_OPENING_MODE`, a legacy callback, or `runLegacyLlmTurnForChat()`.
- Active scripts and installation docs no longer advertise an orchestrator switch.
- `scripts/verify-simulator-v7-contract.js` statically prevents legacy runtime symbols from returning.

### Declarative prompt boundaries

- `lib/tutor-claim-guard.js` reads optional concept-local `prompt_boundary.blocked_terms`; it contains no cartridge identity or question-specific geometry branch.
- `data/cartridges/sec4/s4q18_triangle_areas.json` owns the `VPS`/`JPV` progression terms for `sum_group_1`.
- Matching is locale-aware and uses Unicode token boundaries; English and accented-French fixtures are green.
- The compiler requires non-empty `en` and `fr` term arrays whenever the optional field is declared.
- A production-code audit found no explicit `s3qNN`/`s4qNN` IDs in `lib/` or `server.js`.

### Capability coverage

- Owner: `scripts/verify-capability-coverage.js`.
- Generated matrix: `docs/generated/capability-coverage.md` with full-fidelity JSON companion.
- Exact result: `312/312` concepts deterministically covered in English and French; `80` use structural, numeric, pattern, or answer validation; `232` are explicitly classified language/manual evidence; `0` unsupported.
- Every concept must accept at least one declared positive and reject an unrelated negative in both locales. Validator types, numeric contracts, regexes, and implication references are checked.
- `.github/workflows/cartridge-compiler.yml` requires both compiler and capability gates. Regenerate intentional matrix changes with `npm run write:capabilities`.
- Behavioral status remains `pending_individual_certification`; P4 completion is not a release claim.

### Certification registry

- Owner: `scripts/verify-cartridge-certification.js`.
- Generated registry: `docs/generated/cartridge-certification.md` with JSON companion.
- Current truthful state: `0/47` fully certified, `20/47` L0 cleared (`18` exact source matches plus `2` adjudicated source defects), `20` Sec 3 pending overall, `27` Sec 4 blocked.
- All `20` Sec 3 cartridges have completed prompt/options/diagram and solution review. `s3q16` and `s3q19` are explicit `FAIL_SOURCE_COMPARISON`, not unreviewed work.
- `s3q16`: official work computes the ten-house area, then prices one house and incorrectly answers `$4.05`; the cartridge and independent calculation correctly give approximately `$40.49`.
- `s3q19`: official work says one of seven Group 2 candidates is removed at `Q3 = 89`, then inconsistently answers five; strict `above Q3` filtering leaves `90, 91, 98`, so the cartridge correctly answers `5` and `3`.
- The registry preserves known failures as `FAIL_VERIFIED` rather than collapsing them into `AVAILABLE_UNVERIFIED`.
- Both defects are now `PASS_ADJUDICATED_SOURCE_DEFECT`, bound to existing decision records and retained `3/3` core simulator artifacts. Missing decision or artifact paths hard-fail registry generation; raw solution status remains `FAIL_VERIFIED`.
- L1 is executable and green for `47/47` cartridges and all `312` concepts. It tests two authored accepted forms and an unrelated negative per concept/locale, Unicode keyword boundaries, numeric tolerance edges, regex boundaries, and a contradictory final answer per cartridge.
- L1 exposed and fixed ordinary-language substring matches, French sub-unit decimal parsing (`0,758`), three missing accepted Q6 equivalents, and structural-regex boundary probing. The established `91`-case matcher regression remains green.
- Owner: `scripts/verify-l1-certification.js`; generated evidence: `docs/generated/l1-certification.{json,md}`; PR CI runs `npm run verify:l1`.
- L2 is green for `47/47` cartridges: two identical runs in each locale, `188` total executions, and `587` canonical transcript turns through `classifyStudentMove -> applyOrchestratorAdvancement`. Every replay finishes with all concepts `LIT`.
- Owner: `scripts/verify-l2-replays.js`; generated evidence: `docs/generated/l2-replays.{json,md}`; PR CI runs `npm run verify:l2`.
- The release gate remains expected-red at `release blocked: 0/47 certified`; L1/L2 completion does not grant L3/L4 or release clearance.
- `npm run verify:certifications` checks registry currency and runs in PR CI. It does not grant release clearance.
- `npm run gate:certifications` is the release gate and currently fails with `release blocked: 0/47 certified` as intended.
- Inventory counts are discovered from the bank; adding a cartridge requires regenerated evidence, not code changes to fixed totals.

## Resume contract

There is no active code action while paused. On explicit maintainer resume, begin at this file and perform these steps in order:

1. Verify repository identity, branch, PR context, and dirty worktree; preserve any post-handoff user changes.
2. Run the free deterministic verification ledger below. If generated evidence is stale, diagnose the drift before writing anything.
3. Resolve the certification path with the maintainer: restore and verify the original Sec 4 booklet for those `27` blocked cartridges, or explicitly authorize the bounded Sec 3 L3 matrix. Neither path is implicitly authorized by resuming.
4. If Sec 3 L3 is authorized, run exactly one targeted failing persona per cartridge with the local Ollama tutor and DeepSeek synthetic student, concurrency `1`, persisted command/artifact ownership, and no within-L3 tuning or reruns.
5. Start L4 lazy/normal/challenger only for a Sec 3 cartridge whose current L3 passes. Never reuse the completed `s4q18` controlled experiment as L3/L4 clearance.

Do not convert `AVAILABLE_UNVERIFIED` to a pass based only on file presence. Sec 4 prompt, option, diagram, and wording source checks remain `BLOCKED_MISSING_BOOKLET`; solution-supported mathematical checks must be tracked separately. Never infer source truth from the Sec 4 solution document. Preserve the adjudicated Sec 3 answers: `s3q16` remains approximately `$40.49`, and `s3q19` remains `5` and `3`, with raw `FAIL_VERIFIED` evidence retained beneath each adjudication.

## Current evidence and blockers

| Signal | Current result | Proof |
|---|---:|---|
| Previous `normal x s4q18` completion | `2/5` | `student-engine/results/sim_s4q18_en_normal_x5_2026-07-10T20-01-28.json` |
| Previous `normal x s4q18` survey pass | `1/5` | same artifact |
| Controlled `normal x s4q18` | completion `1/5`; survey pass `1/5`; `stop-loop` | `sim_s4q18_en_normal_x5_2026-07-10T22-49-16.json` |
| Capability coverage | `312/312` deterministic; `0` unsupported | generated capability matrix |
| Cartridge certification | full `0/47`; L0 `20/47`; L1 `47/47`; L2 `47/47`; Sec 4 L0 `27` blocked | generated certification registry |
| Sec 4 latest full batch | RED; no release clearance | `student-engine/results/sim_batch_sec4_en_2026-07-08T03-49-02.json` |
| Stable-green Sec 4 cartridges | `0/27` across saved full batches | generated registry |
| Live bank inventory | `47` cartridges, `312` concepts, `445` solution steps | current cartridge bank |
| Sec 3 source | booklet PDF/DOCX and solutions DOCX present | `Documentation/Secondary3/` |
| Sec 4 source | solutions Markdown present; original booklet missing | `Documentation/Secondary4/` |

The missing Sec 4 booklet blocks source-sensitive prompt, diagram, and wording certification. It does not block compiler/runtime work or solution-math checks supported by the official solutions.

## Verification ledger

Latest green checks:

```bash
npm run verify:cartridges
npm run verify:capabilities
npm run verify:l1
npm run verify:l2
npm run verify:certifications
npm run verify:docs
node scripts/check_keyword_matching.js
node scripts/verify-tutor-claim-guard.js
node scripts/verify-simulator-v7-contract.js
node --check server.js
node --check lib/session-orchestrator.js
```

The compiler gate reports `47` cartridges and `312` concepts. Keyword matching reports `91` cases. Tutor claim guard and simulator v7 contract are green.

Prompt-boundary verification also covers a non-`s4q18` cartridge ID and an accented French term. Compiler fixtures reject empty or missing-locale prompt boundaries.

The controlled result is final. Generated simulator evidence was refreshed exactly once with:

```bash
node scripts/simulator/document_test_runs.js --write
node scripts/simulator/sec4_open_registry.js --write
```

Never launch a second paid `s4q18` simulation or a full Sec 4 batch to replace this result.
