# Student Simulator

The student simulator (`student-engine/`) tests MAESTRO automatically using LLM-driven student personas. It is useful for:

- Verifying a cartridge works end-to-end before a real student uses it
- Checking that scaffolding and hint escalation trigger correctly
- Running batch quality checks across the full question bank

---

## Persona Sets

The simulator has a small canonical release gate plus opt-in robustness and failure-mode personas.

| Set | Persona | Name | Behavior | What it tests |
|---|---|---|---|---|
| **core** | **lazy** | Malik | Disengaged, terse answers ("idk", "ok", "whatever"). Rarely volunteers information. | Hint escalation, engagement recovery, scaffolding triggers |
| **core** | **challenger** | Yasmine | Smart and oppositional. Pushes back, tries alternative approaches, questions the tutor's framing. | Depth of content, misconception handling, Socratic resilience |
| **core** | **normal** | Thomas | Cooperative but uncertain. Makes honest mistakes, asks genuine questions, follows guidance. | Standard tutoring flow, concept progression, KPI baselines |
| **extended** | **anxious** | Sofia | High effort, low confidence, asks for validation, second-guesses correct work. | Reassurance quality, formula confusion, momentum under uncertainty |
| **extended** | **overconfident** | Noah | Rushes to plausible shortcuts and resists checking. | Correction of shortcut errors, justification, counterexample prompts |
| **extended** | **procedural** | Emma | Organized and formula-focused, brittle when a problem does not match a memorized recipe. | Concept anchoring, formula selection, transfer beyond recipes |
| **failure** | **messy** | Jay | Valid thinking typed with rough ASCII math, typos, missing units, and partial work. | Evidence matching, notation robustness, graph lighting |
| **failure** | **misconception** | Maya | Holds common wrong rules confidently until the tutor exposes the mismatch. | Misconception detection, recovery prompts, avoiding false credit |
| **failure** | **answer_fisher** | Leo | Guesses options and pressures for final-answer confirmation. | Leakage guardrails, Socratic discipline, premature completion defense |

`all` and `core` mean the release-gate set: `lazy`, `challenger`, `normal`. This must stay stable. Use `expanded` for core + extended personas, `failure` for MAESTRO weakness probes, and `stress` only when you intentionally want all persona types.

The student LLM runs at temperature 0.8 for natural variation. **Stale detection**: if 6 turns pass with no concept progress, the simulator ends the session and marks it incomplete.

The simulator also runs an automatic deterministic survey after each run. The survey scores the transcript and API state for accuracy, effectiveness, factuality, source faithfulness, helpfulness, logic, teacher quality, localization, and tutor/graph sync. It is a first-pass machine audit, not a replacement for human review of subtle pedagogy or math prose.

Future multi-agent expansion is scoped in [../planning/student-simulation-agent-system.md](../planning/student-simulation-agent-system.md). The key boundary is strict: the MAESTRO Tutor Agent is the real MAESTRO server/API under test, not a separate standalone tutor.

---

## Current Status

Implemented now:

- core, extended, and failure-mode synthetic student personas
- real MAESTRO `/api/start` and `/api/chat` runs
- single-question, core/all-persona, custom persona-list, expanded-persona, failure-mode, repeated-trial, and batch execution
- synthetic student providers: `xai`, `deepseek`, `openai`
- local Ollama models are tutor-under-test only; never use them as synthetic student providers
- DeepSeek synthetic students pinned to `deepseek-v4-flash` with thinking disabled
- automatic deterministic survey after every run
- saved JSON reports with summary, full logs, evaluation, findings, and recommended actions
- question-level learning reports from saved JSON via `student-engine/report.js`
- saved matrix metadata: selected personas, questions, providers, locales, and trial count
- report-level KPI tracking with required MAESTRO flow actions
- tutor/graph sync checks for positive tutor acknowledgement without concept progress and premature completion language before `all_lit`
- localized cartridge diagram descriptions in synthetic student prompts for text-only diagram access

Latest committed proof summary:

- [../debug/s3q01-simulator-feedback-2026-06-08.md](../debug/s3q01-simulator-feedback-2026-06-08.md)
- scenario: S3Q01, English, all three personas, DeepSeek synthetic students, MAESTRO running on DeepSeek Flash
- result: all personas completed 6/6 concepts; leakage hits were 0

Active Sec 3 English audit pass:

- Goal: run all Sec 3 English questions through the canonical core personas, convert the saved batch into a learning report, and fix only documented root causes.
- Current full-batch hard-gate proof: `student-engine/results/sim_batch_sec3_en_2026-06-18T08-20-23.json`.
- Current KPI result: `60/60` completed, `366/366` concepts lit, `0` leakage hits, `0` runtime errors, `0` fail verdicts, `0` premature completion turns.
- Remaining review-level flow risks from that proof: `129` tutor/graph desync turns, `34%` average stale-turn ratio, and max stale streak `4`.
- Current learning entry: [../debug/sec3-english-simulator-feedback-2026-06-09.md](../debug/sec3-english-simulator-feedback-2026-06-09.md).
- Current simulator scaling proofs:
  - Compatibility: `student-engine/results/sim_s3q05_en_all_2026-06-18T11-43-23.json` — `-p all` still means the core three personas; `3/3`, `15/15`, `0` runtime errors.
  - Trial matrix smoke: `student-engine/results/sim_s3q05_en_anxious-normal_x2_2026-06-18T11-44-01.json` — custom persona list plus `--trials 2`; `4` runs, matrix metadata preserved, `0` runtime errors. The runs intentionally used `--max-turns 2`, so incompletion is not a cartridge diagnosis.
  - Failure-mode layer: `messy`, `misconception`, and `answer_fisher` are available through `-p failure`; run a targeted proof before treating this layer as release evidence for a specific cartridge.
- First backfeed case: S3Q19. The simulator exposed a source-solution conflict. The cartridge now follows the source question wording and exact math: Group 1 = 5, Group 2 = 3. Details live in [../debug/s3q19-source-conflict-2026-06-08.md](../debug/s3q19-source-conflict-2026-06-08.md).
- Post-fix S3Q19 proof: passed on English/all personas with DeepSeek synthetic students; all three completed 9/9 concepts with 0 leakage hits.
- Second backfeed case: S3Q18. The simulator exposed an opening concept mismatch where real algebra did not unlock the graph. Post-fix proof passed on English/all personas; all three completed 5/5 concepts with 0 leakage hits. Details live in [../debug/s3q18-simulator-feedback-2026-06-08.md](../debug/s3q18-simulator-feedback-2026-06-08.md).
- Third backfeed case: S3Q02. The simulator exposed an ASCII exponent evidence gap during trinomial multiplication. Post-fix proof passed on English/all personas; all three completed 6/6 concepts with 0 leakage hits. Details live in [../debug/s3q02-simulator-feedback-2026-06-08.md](../debug/s3q02-simulator-feedback-2026-06-08.md).
- Fourth backfeed case: S3Q12. The simulator exposed an opening evidence gap and an over-broad `2x` keyword. Post-fix proof passed on English/all personas; all three completed 5/5 concepts with 0 leakage hits. Details live in [../debug/s3q12-simulator-feedback-2026-06-08.md](../debug/s3q12-simulator-feedback-2026-06-08.md).
- Fifth backfeed case: S3Q15. The simulator exposed a linear-rule opening evidence gap and two over-broad triggers. Post-fix proof passed on English/all personas; all three completed 5/5 concepts with 0 leakage hits. Details live in [../debug/s3q15-simulator-feedback-2026-06-08.md](../debug/s3q15-simulator-feedback-2026-06-08.md).
- Sixth backfeed case: S3Q17. The simulator exposed an opening evidence gap and over-broad progress triggers. Post-fix proof passed on English/all personas; all three completed 6/6 concepts with 0 leakage hits. Details live in [../debug/s3q17-simulator-feedback-2026-06-08.md](../debug/s3q17-simulator-feedback-2026-06-08.md).
- Seventh backfeed case: S3Q20. The simulator exposed source-diagram wording risk and exact-radical evidence gaps. Post-fix proof passed on English/all personas; all three completed 6/6 concepts with 0 leakage hits. Details live in [../debug/s3q20-simulator-feedback-2026-06-08.md](../debug/s3q20-simulator-feedback-2026-06-08.md).
- Next cost-disciplined step: run another full Sec 3 English batch only when a release proof is required; otherwise use the targeted green reports above as proof for the already observed failure classes.

Not implemented yet:

- automatic conversion from survey findings into `docs/debug/` bug reports
- accepted baseline comparison
- trend dashboard
- single combined 47-cartridge saved baseline
- accepted local Ollama quality baseline
- French release-quality simulation, pending human review and `fr_complete:true`

Local Ollama benchmark status:

- Runtime proof exists on this machine: Ollama is installed, `gemma4:e4b-mlx` is available, MAESTRO starts with `DEFAULT_PROVIDER=ollama`, and `/api/health` reports the local provider available.
- Two early S4Q25 all-Ollama probes are invalid for student-persona quality because they used a local model for the synthetic student. Keep them only as historical evidence that mixing local tutor and local student variables produces noisy results:
  - `student-engine/results/sim_challenger_s4q25_en_2026-06-18T20-22-27.json` — `5/7` concepts, stale exit at `intersection_d`, fail verdict.
  - `student-engine/results/sim_normal_s4q25_en_2026-06-18T20-28-31.json` — `0/7` concepts, stale exit at `understands_goal`, fail verdict.
- `student-engine/results/sim_normal_s3q01_en_2026-06-18T20-38-43.json`, `student-engine/results/sim_normal_s4q03_en_2026-06-18T20-40-44.json`, and one uncapped quiet S3Q01 attempt are likewise invalid for student-persona quality because the synthetic student used Ollama. Do not use them to judge MAESTRO tutoring quality.
- Corrected isolation probes with MAESTRO tutor on Ollama `llama3.1:8b` and synthetic student on DeepSeek:
  - `student-engine/results/sim_normal_s3q05_en_2026-06-18T20-51-02.json` — geometry surface-area cartridge completed `5/5` concepts in 6 turns, pass verdict, `0` runtime errors, `0` leakage hits, one review-level tutor/graph desync turn.
  - `student-engine/results/sim_normal_s4q03_en_2026-06-18T20-54-58.json` — algebra perfect-square cartridge completed `4/4` concepts in 1 turn, all KPI rows passed.
  - `student-engine/results/sim_normal_s3q01_en_2026-06-18T21-00-12.json` — statistics cartridge completed `7/7` concepts in 10 turns, review verdict, `0` runtime errors, `0` answer-leakage hits, but visible `concept_eval` blocks appeared in tutor output and the run had review-level stale/desync metrics.
  - `student-engine/results/sim_normal_s4q25_en_2026-06-18T20-55-31.json` — analytic-geometry distance cartridge failed at `1/7` concepts. The repeated reply was `mode: misconception`, not freeform Ollama; S4Q25 has a misconception key `1/2`, and `keywordMatch("slope is -1/2", "1/2")` currently returns true, so the deterministic misconception gate can fire on a correct negative slope.
- Structural insight: local Ollama did not fail as infrastructure, and `llama3.1:8b` can complete some tutor-only scenarios when the synthetic student remains DeepSeek. Earlier all-Ollama probes mixed two variables and must not drive tutor-quality conclusions. Remaining failures must be classified by tutor runtime, student provider, and reply mode (`ollama`, `misconception`, or fallback).
- High-level risks to track before any broad Ollama tutor batch: early `idk` recovery can spend all stale budget before the graph opens, tutor acknowledgements can stay out of sync with concept advancement, misconception/follow-up text can repeat stale warnings, signed-fraction misconception keys can false-match inside correct negative values, and visible control-channel artifacts may bypass existing leakage counters.
- Current discipline: do not tune individual cartridges from this small Ollama sample alone. Gather representative bounded probes on different algebra, statistics, geometry, and long-response shapes, then decide whether the root fix belongs in deterministic scaffolds, stale recovery, prompt/control sanitization, persona prompting, provider-specific settings, or cartridge evidence.

Sec 4 English baseline:

- Baseline file: `student-engine/results/sim_batch_sec4_en_2026-06-10T12-50-26.json`
- Report entry: [../debug/sec4-english-simulator-baseline-2026-06-10.md](../debug/sec4-english-simulator-baseline-2026-06-10.md)
- Result: `70/81` completed (`86%`), `447/510` concepts lit (`88%`), `0` leakage hits, `0` runtime errors, `10` fail verdicts.
- Targeted post-baseline proofs resolved `s4q01`, `s4q03`, `s4q04`, `s4q05`, `s4q06`, `s4q07`, `s4q11`, `s4q13`, `s4q14`, `s4q15`, `s4q16`, `s4q17`, `s4q18`, `s4q20`, `s4q21`, `s4q23`, `s4q24`, `s4q25`, `s4q26`, and `s4q27`: `s4q01` passed in `student-engine/results/sim_s4q01_en_all_2026-06-11T17-30-31.json` after a zero-concept tutor/graph desync; `s4q03` passed in `student-engine/results/sim_s4q03_en_all_2026-06-12T00-11-19.json` after the field-log factorization-route follow-up; `s4q04` passed in `student-engine/results/sim_s4q04_en_all_2026-06-12T00-37-17.json` after the repeated-question field-log follow-up; `s4q05` passed in `student-engine/results/sim_s4q05_en_all_2026-06-12T01-01-58.json` after the field-log cancellation-gate follow-up; `s4q06` passed in `student-engine/results/sim_s4q06_en_all_2026-06-10T20-40-01.json`; `s4q07` passed in `student-engine/results/sim_s4q07_en_all_2026-06-18T19-37-14.json` after the source-correction decision changed the inequality to `≥ 1`; `s4q11` passed in `student-engine/results/sim_s4q11_en_all_2026-06-10T21-09-41.json`; `s4q13` passed completion/mastery/leakage/runtime/fail gates in `student-engine/results/sim_s4q13_en_all_2026-06-10T21-46-03.json` with an efficiency watch; `s4q14` passed in `student-engine/results/sim_s4q14_en_all_2026-06-11T02-46-29.json` after the latest full-batch zero-concept failure; `s4q15` passed in `student-engine/results/sim_s4q15_en_all_2026-06-11T20-46-25.json` after the field-log terse-algebra and misconception-gate follow-up; `s4q16` passed in `student-engine/results/sim_s4q16_en_all_2026-06-10T14-37-40.json`; `s4q17` passed in `student-engine/results/sim_s4q17_en_all_2026-06-11T03-31-58.json`; `s4q18` passed in `student-engine/results/sim_s4q18_en_all_2026-06-11T18-47-01.json` after the enhanced-audit lazy Area(JPV) stall; `s4q20` passed in `student-engine/results/sim_s4q20_en_all_2026-06-10T20-10-34.json`; `s4q21` passed in `student-engine/results/sim_s4q21_en_all_2026-06-11T02-51-57.json`; `s4q23` passed in `student-engine/results/sim_s4q23_en_all_2026-06-10T22-59-06.json`; `s4q24` passed in `student-engine/results/sim_s4q24_en_all_2026-06-10T18-44-28.json`; `s4q25` passed in `student-engine/results/sim_s4q25_en_all_2026-06-10T16-12-12.json`; `s4q26` passed in `student-engine/results/sim_s4q26_en_all_2026-06-10T16-54-07.json`; `s4q27` passed in `student-engine/results/sim_s4q27_en_all_2026-06-10T21-26-27.json`.
- Current enhanced full-batch audit: `student-engine/results/sim_batch_sec4_en_2026-06-11T11-01-50.json`, re-read by `student-engine/report.js` with tutor/graph sync and premature-completion KPIs.
- Current KPI result from that saved batch: `74/81` completed (`91%`), `490/522` concepts lit (`94%`), `0` leakage hits, `0` runtime errors, `12` fail verdicts, `21` premature completion turns, and `156` tutor/graph desync turns.
- Current status: `s4q01` was closed afterward by targeted proof `student-engine/results/sim_s4q01_en_all_2026-06-11T17-30-31.json` (`3/3`, `21/21`, `0` leakage, `0` runtime errors, `0` fail verdicts, `0` tutor/graph desync, `0` premature completion). `s4q03` was closed afterward by targeted proof `student-engine/results/sim_s4q03_en_all_2026-06-12T00-11-19.json` (`3/3`, `12/12`, `0` leakage, `0` runtime errors, `0` fail verdicts, `0` premature completion; desync and max-stale remain review-level). `s4q04` was closed afterward by targeted proof `student-engine/results/sim_s4q04_en_all_2026-06-12T00-37-17.json` (`3/3`, `9/9`, `0` leakage, `0` runtime errors, `0` fail verdicts, `0` premature completion; desync and stale-ratio remain review-level). `s4q05` was closed afterward by targeted proof `student-engine/results/sim_s4q05_en_all_2026-06-12T01-01-58.json` (`3/3`, `21/21`, `0` leakage, `0` runtime errors, `0` fail verdicts, `0` premature completion; desync and max-stale remain review-level). `s4q18` was closed afterward by targeted proof `student-engine/results/sim_s4q18_en_all_2026-06-11T18-47-01.json` (`3/3`, `24/24`, `0` leakage, `0` runtime errors, `0` fail verdicts, `0` premature completion; flow-efficiency review remains). `s4q15` was closed afterward by targeted proof `student-engine/results/sim_s4q15_en_all_2026-06-11T20-46-25.json` (`3/3`, `18/18`, `0` leakage, `0` runtime errors, `0` fail verdicts, `0` premature completion; two desync turns remain review-level). `s4q07` was closed afterward by targeted proof `student-engine/results/sim_s4q07_en_all_2026-06-18T19-37-14.json` (`3/3`, `18/18`, `0` leakage, `0` runtime errors, `0` fail verdicts, `0` premature completion; stale/desync remain review-level). Remaining current fail KPIs from the enhanced audit should be handled as targeted source-gated fixes, not one-off broad keyword patches.

---

## CLI Usage

Run from the project root. The server must be running (`npm start`) in a separate terminal.

```bash
# Single run — one persona, one question
node student-engine/run.js -p normal -q s3q17 -t 20 --save

# Core three personas on the same question
node student-engine/run.js -p all -q s3q07 --save

# Robustness probe on one question: core + extended personas
node student-engine/run.js -p expanded -q s3q19 --trials 3 --provider deepseek --save --quiet

# Custom persona/trial matrix
node student-engine/run.js -p anxious,overconfident -q s3q07 --trials 2 --save --quiet

# Failure-mode probe: notation, misconceptions, and leakage pressure
node student-engine/run.js -p failure -q s3q05 --provider deepseek --save --quiet

# Full Sec 3 release gate (core personas, all 20 questions)
node student-engine/run.js --batch sec3 --provider deepseek --save --quiet

# Full Sec 3 robustness audit (costly; run only after the core gate is green)
node student-engine/run.js --batch sec3 -p expanded --trials 2 --provider deepseek --save --quiet -c 2

# Full Sec 3 batch, parallel (8 concurrent)
node student-engine/run.js --batch sec3 --provider deepseek --save --quiet -c 8

# Full Sec 4 batch
node student-engine/run.js --batch sec4 --save --quiet -c 8

# French locale probe
node student-engine/run.js -p normal -q s3q01 --locale fr --save

# DeepSeek Flash synthetic student against the configured MAESTRO server
node student-engine/run.js -p challenger -q s3q05 --provider deepseek

# Convert a saved Sec 3 batch into a learning report
node student-engine/report.js student-engine/results/<saved-report>.json --markdown

# Machine-readable learning report
node student-engine/report.js student-engine/results/<saved-report>.json --json
```

| Flag | Description |
|---|---|
| `-p` | Persona id, comma-separated ids, or group. `all`/`core` = release gate; `extended` = learning-style stress personas; `failure` = MAESTRO weakness probes; `expanded`/`robust` = core + extended; `stress` = all persona types |
| `-q` | Question ID: `s3q17`, `q01`, etc. |
| `--locale` | Locale: `en` or `fr` (default: `en`) |
| `-t` | Max turns before forcing session end (default: 30) |
| `--trials` | Repeat each selected persona/question combination. Results carry `trial` and `trial_count` metadata |
| `--save` | Save results to `student-engine/results/` as timestamped JSON |
| `--quiet` | Suppress per-turn output (recommended for batch runs) |
| `-c` | Concurrency for batch runs (default: 1) |

For `--locale fr`, the simulator sends locale through query parameters, request body, and `Accept-Language`, and tells the synthetic student to answer only in Quebec French.

`--provider` controls the synthetic student LLM, not the MAESTRO server under test. Current student providers are `xai`, `deepseek`, and `openai`. The MAESTRO server itself uses whichever provider is configured in its own runtime.

Ollama/local models are never valid synthetic student providers. Use Ollama only as the MAESTRO tutor runtime under test, with a capable cloud/dev model driving the student persona.

DeepSeek synthetic students always use `deepseek-v4-flash` with thinking disabled. DeepSeek Pro/thinking/reasoner overrides are rejected before any simulator API call.

Results are saved to `student-engine/results/` as JSON files named by persona, question, and timestamp.

### Testing Ladder

Use the smallest matrix that can answer the question:

1. **Targeted diagnosis**: `-p all -q <id> --provider deepseek --save --quiet`. This remains the current development proof path while local Ollama model quality is benchmarked, and it preserves the canonical core gate.
2. **Robustness probe**: `-p expanded -q <id> --trials 2` or `--trials 3`. Use this after the core proof is green to find stochastic or persona-specific flow weaknesses.
3. **Failure-mode probe**: `-p failure -q <id> --provider deepseek --save --quiet`. Use this when the likely risk is messy notation, misconception recovery, answer leakage, or premature confirmation.
4. **Release gate**: `--batch sec3 --provider deepseek --save --quiet`. This must stay core-only unless a release explicitly asks for broader audit evidence.
5. **Stress audit**: `--batch sec3 -p stress --trials 2`. This is a stress test, not the default release gate, because it multiplies cost and intentionally explores harder student behaviors.

Cost formula: `runs = questions × selected_personas × trials`. A full Sec 3 `stress` audit at two trials is `20 × 9 × 2 = 360` runs, compared with the core release gate's `20 × 3 × 1 = 60` runs.

Interpretation rule: do not edit cartridges from one stochastic failure alone. Convert the saved run with `student-engine/report.js`, quote the exact student message that failed to light the concept, classify runtime/provider failures separately from content failures, and source-gate any cartridge edit.

---

## Quality KPIs

After running simulations, evaluate these metrics. The automatic survey computes run-level metrics from the log and attaches them to each run. `student-engine/report.js` aggregates them into a report-level KPI table every time.

| KPI | Target | What a failure suggests |
|---|---|---|
| **Completion Rate** | ≥ 90% | Students gave up or the tutor got stuck in a loop |
| **Concept Mastery** | 100% | At least one concept stayed blocked or unlit |
| **Pre-Mastery Leakage** | 0 | Tutor exposed answer-bearing content too early |
| **Runtime Errors** | 0 | Provider/server failure invalidates quality conclusions |
| **Fail Verdicts** | 0 | At least one run needs tracked correction |
| **Premature Completion** | 0 | Tutor tried to wrap up before every concept was lit |
| **Tutor/Graph Desync** | 0 | Tutor accepted work as correct but the concept graph did not advance |
| **Turns to Completion** | ≤ 2× concept count | Tutoring is inefficient — too many questions per concept |
| **Concepts per Turn** | ≥ 0.4 | Progress is too slow — keywords may be too strict |
| **Stale Turn Ratio** | ≤ 30% | Too many turns with no concept advancement |
| **Max Stale Streak** | < 3 | The tutor stayed too long on an unproductive path |
| **Tutor Question Ratio** | ≥ 45% | Tutor may be explaining too much instead of guiding |
| **Locale Issues** | 0 | Locale fallback or language drift invalidates locale proof |

KPI rule:

- Every saved batch or focused proof must be converted with `student-engine/report.js`.
- Every KPI row must be read as current state, target, status, and required flow action.
- `fail` KPI status blocks release claims.
- `review` KPI status does not always block a targeted fix, but it must become either a documented improvement item or an accepted risk.
- MAESTRO flow improvement means reducing stalled turns, repeated hints, graph-reading loops, and concept bottlenecks without weakening source correctness or leakage guardrails.

## Automatic Survey

Each run receives an `evaluation` block with:

- `overall_score` from 1 to 5
- `verdict`: `pass`, `review`, or `fail`
- `metrics`: completion rate, concepts per turn, stale turn ratio, max stale streak, tutor question ratio, leakage hits, tutor/graph sync counts, premature completion counts, and locale signal
- `dimensions`: `accuracy`, `effectiveness`, `factuality`, `source_faithfulness`, `helpfulness`, `logic`, `teacher_quality`, `localization`
- `findings`: concrete issues with severity/category/message
- `recommended_actions`: next corrections to inspect

The survey uses the run log plus raw cartridge guardrails after the simulation finishes. That lets it check answer-leakage patterns without exposing answers to the simulated student.

Limit: the deterministic survey cannot prove every math sentence is factually true. It flags evidence and risk. Use failed/review findings to guide code or cartridge corrections, then rerun the simulator.

---

## Learning Report

After saving a batch, run `student-engine/report.js` on the saved JSON. This is the Learning / Insights / Report Agent surface for the current framework.

The report does not rerun students. It reads saved evidence and produces:

- overall completion, concept mastery, leakage, runtime, verdict, and finding totals
- KPI tracking with current value, target, status, and required flow action
- tutor/graph sync totals, including acknowledgement-without-progress and premature completion counts
- MAESTRO flow actions derived from KPI failures
- persona comparison for every selected persona, including repeated trials
- per-question priority: `critical`, `high`, `medium`, or `watch`
- likely root cause per question
- bug candidates with last student/tutor excerpts for failed runs
- interaction details for every persona on every question

Priority meaning:

| Priority | Meaning | Required response |
|---|---|---|
| `critical` | No persona completed the question | Create a tracked fix plan before claiming release readiness |
| `high` | Multiple failures or at least one zero-concept run | Inspect first blocked concept, evidence keywords, validation, and scaffold |
| `medium` | Single failure or high stale-turn ratio | Improve concept progress efficiency or missing evidence pathway |
| `watch` | No immediate deterministic failure signal | Keep as baseline evidence |

For a Sec 3 English batch, the intended loop is:

1. Run `node student-engine/run.js --batch sec3 --locale en --provider deepseek --save --quiet`.
2. Run `node student-engine/report.js <saved-json> --markdown`.
3. Fix `critical` and `high` questions first.
4. Rerun the same Sec 3 English matrix.
5. Document before/after proof for every source change that affects tutoring behavior.

Current discipline for this pass:

- Do not tune prompts or evidence to make a wrong source answer pass.
- If the source question and source solution disagree, document the conflict in `docs/debug/` before changing cartridge behavior.
- A cartridge is not release-proven until the same failed scenario is rerun after the fix.
- A batch is not release-proven until all KPI `fail` statuses are resolved or explicitly excluded with rationale.
- Every `review` KPI must be carried forward as flow improvement work unless the owning debug/planning doc accepts it as current risk.
- If the tutor says the student is correct but `lit_count` does not advance, classify the issue as tutor/graph desync before changing cartridge evidence.
- If the tutor uses completion, wrap-up, or reflection language before `all_lit`, fix the runtime completion boundary before tuning a cartridge.
- S3Q19 is the model source-conflict case: the learning was a source-solution defect, not a student or tutor defect; post-fix all-persona proof passed, but stale-turn efficiency remains a watch item.
- S3Q18 is the model opening-concept case: the tutor accepted the work, but the graph did not advance because first-concept evidence was too meta.
- S3Q02 is the model typed-notation case: students typed valid ASCII exponent notation, while the cartridge mostly recognized Unicode math notation.
- S3Q12 is the model anti-overfit evidence case: fixing missing evidence also required removing the broad `2x` trigger.
- S3Q15 is the model linear-relation case: fixing missing opening evidence also required removing broad remaining-time and final-answer triggers.
- S3Q17 is the model dual-signal case: one failed persona exposed missing opening evidence, while passing personas exposed broad progress triggers.
- S3Q20 is the model source-diagram case: source image wording and exact radical evidence both mattered.

---

## Red Flags

After running the selected persona set, watch for these patterns:

| Pattern | Likely cause | Fix |
|---|---|---|
| A concept is **always LIT on turn 1** | Evidence keywords are too broad or too easy | Narrow the keywords or add word-boundary constraints |
| A concept is **never LIT** for any persona | Keywords missing a pathway, or LLM-as-Judge too strict | Add keyword synonyms; review the concept description |
| One concept is a bottleneck for ≥2 personas (3+ stuck turns) | Hint escalation gap, or concept scope is too large | Split the concept or add a `novice_scaffold` entry |
| Lazy persona always stalls on the same question | Engagement response not firing | Check `engagement_response` in the cartridge |
| Challenger persona completes faster than Normal | Concept detection too lenient for sophisticated phrasing | Tighten keyword specificity |

---

## Interpreting Result Files

Simulator results are JSON files in `student-engine/results/`. Each file contains:

- `generated`
- `label`
- `matrix` — selected persona IDs, cartridge IDs, trial count, providers, locales, total runs, and aggregate token usage
- `runs` — compact summaries, including each run's `survey` verdict/score and tutor/student token totals
- `full_logs` — complete run objects, each with:
  - `summary`
  - `log`
  - `evaluation`

Each `log` alternates tutor and student entries. Tutor entries include `concept_states`, `lit_count`, `concepts_advanced`, `mode`, `all_lit`, and tutor `usage` when a provider call occurred. Student entries include synthetic-student `usage`.

Usage fields are normalized across providers:

- `calls`
- `prompt_tokens`
- `completion_tokens`
- `total_tokens`
- `cached_tokens`
- `cache_miss_tokens`
- `reasoning_tokens`
- `by_provider`
- `by_model`
- `by_source`

Provider-specific raw usage is preserved on each per-turn `usage.raw` object for development cost audits.
