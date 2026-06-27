# Sec 4 Tutor and Persona Process Insights - 2026-06-22

> **Status superseded (2026-06-27):** For authoritative gate status, read `docs/debug/sec4-english-simulator-baseline-2026-06-10.md` § "Current Status - Read First". Latest saved full gate remains **RED** (`20-18-07`); historical hammers are concept-complete/no-fail evidence, not pass-level release GREEN. This file retains process/persona notes from 2026-06-22.

## Purpose

MAESTRO is a local-first Socratic Quebec CST math tutor. The current Sec 4 work is not a new feature sprint; it is a release-readiness and process-quality effort for the English Sec 4 cartridge bank using:

- local Ollama tutor runtime (`llama3.1:8b`);
- DeepSeek synthetic student personas;
- deterministic concept graph evidence;
- Tutor Insights analytics for stale turns, desync, interventions, and parity.

## Current Status

Latest saved full Sec 4 English gate:

- Artifact: `student-engine/results/sim_batch_sec4_en_2026-06-22T21-26-48.json`
- Result: `78/81` completed, `516/528` concepts
- Hard gates green: `0` leakage, `0` runtime errors, `0` premature completion, `0` analytics parity issues
- Hard gates red: `2` fail verdicts, `1` incomplete review slice
- Review signals: high stale/desync on failed slices; lazy bank `27/27` with `0` fail verdicts in this gate
- Token usage: ~`3.0M` total tokens across long local Ollama runtime (~3h)

**S4Q17 lazy stochastic status (9-concept graph):** **5/5 hammer green** on `sim_s4q17_en_lazy_x5_2026-06-22T16-47-51.json` after engine round-2 fixes (proportion parser, reject_bands, idle escalation). Root-cause log: `docs/debug/s4q17-lazy-root-cause-log.md`.

Latest targeted closures (post-`21-26-48` gate failures):

| Slice | Closure artifact | Result |
|---|---|---|
| `s4q19/challenger` | `student-engine/results/sim_challenger_s4q19_en_2026-06-22T21-53-30.json` | `7/7`, verdict `review` |
| `s4q24/challenger` | `student-engine/results/sim_challenger_s4q24_en_2026-06-22T21-49-59.json` | `9/9`, verdict `pass` |
| `s4q26/normal` | `student-engine/results/sim_normal_s4q26_en_2026-06-22T21-52-18.json` | `10/10`, verdict `review` |

Earlier targeted closures (other slices):

| Slice | Closure artifact | Result |
|---|---|---|
| `s4q18/lazy` | `student-engine/results/sim_lazy_s4q18_en_2026-06-22T14-09-16.json` | `9/9`, verdict `review`, `0` fail/desync |

The earlier `06:32` failed slices are also targeted-closed:

| Slice | Closure artifact | Result |
|---|---|---|
| `s4q05/normal` | `student-engine/results/sim_normal_s4q05_en_2026-06-22T06-39-31.json` | `7/7`, verdict `pass` |
| `s4q17/normal` | `student-engine/results/sim_normal_s4q17_en_2026-06-22T06-42-39.json` | `8/8`, verdict `pass` |
| `s4q18/lazy` | `student-engine/results/sim_lazy_s4q18_en_2026-06-22T06-49-22.json` | `9/9`, verdict `review` |
| `s4q24/lazy` | `student-engine/results/sim_s4q24_en_lazy-challenger_2026-06-22T06-55-18.json` | `9/9`, verdict `review` |
| `s4q24/challenger` | `student-engine/results/sim_s4q24_en_lazy-challenger_2026-06-22T06-55-18.json` | `9/9`, verdict `pass` |

Historical status phrase from 2026-06-22: latest full gate was RED (`21-26-48`). The three hard slices from that gate (`challenger×s4q19`, `challenger×s4q24`, `normal×s4q26`) were targeted-closed as of `2026-06-22T21:53`. `s4q17/lazy` was concept-complete/no-fail on lazy×5 hammer (`17-11-49`, **5/5**, **9/9**), but this is not pass-level release GREEN under the v7 contract. Current authoritative status is in `docs/debug/sec4-english-simulator-baseline-2026-06-10.md`.

## Recent Work

- Closed the three remaining hard slices from full gate `21-26-48` with structural cartridge fixes (recovery scaffolds, misconceptions, dual-cancel evidence, BE-first route, CE reject_bands) — not keyword whack-a-mole.
- Added deterministic regression checks in `scripts/check_keyword_matching.js` for s4q19 `finds_point_c`, s4q24 `multiplies_and_cancels`, and s4q26 `computes_be` / `computes_ce_sine_law`.
- Ran targeted proofs: challenger×s4q19 `7/7`, challenger×s4q24 `9/9`, normal×s4q26 `10/10`.
- Ran a fresh full Sec 4 English gate after the S4Q05/S4Q17/S4Q18/S4Q24 closures.
- Confirmed S4Q05 normal, S4Q17 normal, and S4Q24 all-persona fixes held in the full bank.
- Found two remaining lazy-geometry blockers: S4Q17 over-rounded height (`21.34`) and S4Q18 generic JNP evidence leading to wrong Group 1 (`3894.8`).
- Patched S4Q17 and S4Q18 with source-valid, narrow recovery fixes.
- Added deterministic matcher regression checks.
- Reran targeted proofs for both latest failed slices.
- Updated the Sec 4 baseline doc and changelog with latest status.

## DeepSeek vs MAESTRO (provider separation)

- **MAESTRO tutor** (gate server on `:3218`): `DEFAULT_PROVIDER=ollama` → `llama3.1:8b` only.
- **Synthetic student** (`student-engine`): `--provider deepseek` → `deepseek-v4-flash` only.
- `--provider deepseek` does **not** configure the tutor. All `Connection error.` / `Premature close` failures in sim artifacts are **student-provider infra** (`error_source: student_provider`), not cartridge/engine defects.
- Forensic scan (310 artifacts): **18/18** runtime errors are DeepSeek student API; **0** MAESTRO engine failures.
- **lazy×s4q18 hammer (2026-06-22):** 4/4 completed trials **9/9**; trial 5 = DeepSeek connection error; retry **9/9** → slice stochastic-green.

## Pipeline Features Status

- Tutor Insights Phase A-F is shipped in code and documented in the changelog.
- Simulator analytics parity is currently green: latest full gate reports `0` analytics parity issues.
- Tutor View/session analytics counters are active: productive/idle turns, pending evidence, max idle streak, mode histogram, interventions, desync, leakage redactions, concepts/turn, and tutor question ratio.
- Local session insight snapshots are available for completed sessions and are counter-only, not transcript-bearing.
- Pipeline reliability issue remains: the isolated local Ollama tutor path repeatedly logs timeout fallbacks during full gates and targeted proofs. This is not a correctness failure by itself, but it makes validation slow and contributes to stale/recovery behavior.

## Persona Insights

| Persona | Gate result | What this persona reveals | Tutor implication |
|---|---:|---|---|
| Malik, lazy | `25/27`, `167/175`, `1` fail verdict | Low-effort shortcuts, frustration after repeated prompts, arithmetic drift. On S4Q17 he fails in two modes: (1) height over-rounding (`BC=70`, `h=21.34`) — closed on single proof; (2) sine-law zone — gives valid-looking proportions (`AB/sinD = 73/sin135`) or wrong `sin(D)` (`0.73`, `0.55`) then disengages (`phase by phase`, `so what now`). S4Q18: vague JNP evidence / wrong `2141.1`. | Corrections must be short, exact, and attached to the wrong intermediate. Deterministic checkpoint + numeric-band correction beats generic loops. See `docs/debug/s4q17-lazy-root-cause-log.md`. |
| Yasmine, challenger | `27/27`, `175/175`, `0` fail verdicts | Correct alternate routes plus pushback when the tutor contradicts valid work. After the S4Q24 fix, her correct B route passes in the full bank. | Challenger green is a strong false-negative check: if she fails, suspect over-broad misconception keys or missing equivalent-form evidence. |
| Thomas, normal | `27/27`, `175/175`, `0` fail verdicts | Cooperative standard-route work with natural wording. The previous S4Q05 compact "over" wording and S4Q17 reciprocal sine-law gaps now hold. | Normal-persona issues are now mostly flow review; standard classroom phrasing coverage is currently adequate for latest hard gates. |

## Bug Fix Management

Current pattern:

- Full gate identifies bank-wide blockers.
- Failed transcript is inspected against official source solution.
- Patch only source-valid evidence or targeted recovery.
- Add deterministic regression tests for the exact failure and the wrong branch.
- Run targeted simulator proof for each failed slice.
- Update docs with artifact paths and honest gate status.

Important mistakes to avoid repeating:

- Do not add answer-only evidence to close a concept.
- Do not use bare numeric misconception keys or bare expression fragments that can appear inside correct work.
- Do not call a cartridge closed from one targeted persona if a full gate has not rerun.
- Do not accept wrong arithmetic just to advance flow; add correction/recovery and rerun.
- Do not accept generic formula phrases as cartridge-specific mastery evidence.
- Do not accept heavily rounded intermediates when they push the final answer outside source-valid tolerance.
- Do not conflate review-level stale/desync with hard correctness gates.

## Best Logical Next Step

If the goal is release clearance, the next logical step is one fresh full Sec 4 English core gate after the `14:01` and `14:09` targeted closures:

```bash
MAESTRO_URL=http://localhost:3218 node student-engine/run.js --batch sec4 --locale en --provider deepseek --save --quiet -c 1
```

Expected cost/time based on the latest gates: about `3.0M-3.5M` total tokens and a long local Ollama runtime. Run it only when the user explicitly wants bank-wide GREEN proof.

If the goal is product quality rather than release proof, the next engineering step is to reduce local tutor timeout/stale behavior before another full gate. The latest correctness fixes are targeted-green, but the process is still too slow and stale-heavy.
