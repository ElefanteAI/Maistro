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

The student LLM runs at temperature 0.8 for natural variation. **Stale detection**: the default no-progress abort is 10 turns, capped by the run's max-turn setting, and can be overridden with `STUDENT_ENGINE_STALE_LIMIT`.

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
- analytics parity KPI tracking between live server counters and transcript-derived simulator metrics
- tutor/graph sync checks for positive tutor acknowledgement without concept progress and premature completion language before `all_lit`
- per-turn MAESTRO `analytics` snapshots on tutor log entries, used to verify Tutor Insights Phase B
- localized cartridge diagram descriptions in synthetic student prompts for text-only diagram access

Original single-cartridge proof summary:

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
  - Current-runtime smoke after shared matcher/simulator changes: `student-engine/results/sim_s3q05_en_all_2026-06-19T13-21-16.json` — Ollama tutor with DeepSeek students; `3/3`, `15/15`, `0` leakage, `0` runtime errors, `0` fail verdicts, `0` premature completion, `68,678` total tokens.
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
- accepted broad local Ollama quality baseline beyond the Sec 3 English hard-gate proof and targeted Sec 4 proofs
- French release-quality simulation, pending human review and `fr_complete:true`

Local Ollama benchmark status:

- Runtime proof exists on this machine: Ollama is installed, `llama3.1:8b` is available, MAESTRO starts with `DEFAULT_PROVIDER=ollama`, and `/api/health` reports the local provider available.
- Two early S4Q25 all-Ollama probes are invalid for student-persona quality because they used a local model for the synthetic student. Keep them only as historical evidence that mixing local tutor and local student variables produces noisy results:
  - `student-engine/results/sim_challenger_s4q25_en_2026-06-18T20-22-27.json` — `5/7` concepts, stale exit at `intersection_d`, fail verdict.
  - `student-engine/results/sim_normal_s4q25_en_2026-06-18T20-28-31.json` — `0/7` concepts, stale exit at `understands_goal`, fail verdict.
- `student-engine/results/sim_normal_s3q01_en_2026-06-18T20-38-43.json`, `student-engine/results/sim_normal_s4q03_en_2026-06-18T20-40-44.json`, and one uncapped quiet S3Q01 attempt are likewise invalid for student-persona quality because the synthetic student used Ollama. Do not use them to judge MAESTRO tutoring quality.
- Corrected isolation probes with MAESTRO tutor on Ollama `llama3.1:8b` and synthetic student on DeepSeek:
  - `student-engine/results/sim_normal_s3q05_en_2026-06-18T20-51-02.json` — geometry surface-area cartridge completed `5/5` concepts in 6 turns, pass verdict, `0` runtime errors, `0` leakage hits, one review-level tutor/graph desync turn.
  - `student-engine/results/sim_normal_s4q03_en_2026-06-18T20-54-58.json` — algebra perfect-square cartridge completed `4/4` concepts in 1 turn, all KPI rows passed.
  - `student-engine/results/sim_normal_s3q01_en_2026-06-18T21-00-12.json` — statistics cartridge completed `7/7` concepts in 10 turns, review verdict, `0` runtime errors, `0` answer-leakage hits, but visible `concept_eval` blocks appeared in tutor output and the run had review-level stale/desync metrics.
  - `student-engine/results/sim_normal_s4q25_en_2026-06-18T20-55-31.json` — analytic-geometry distance cartridge failed at `1/7` concepts. The repeated reply was `mode: misconception`, not freeform Ollama; S4Q25 has a misconception key `1/2`, and `keywordMatch("slope is -1/2", "1/2")` currently returns true, so the deterministic misconception gate can fire on a correct negative slope.
- Tutor Insights Phase B targeted proof:
  - `student-engine/results/sim_normal_s4q23_en_2026-06-21T05-48-24.json` — MAESTRO tutor on Ollama `llama3.1:8b`, DeepSeek synthetic student, normal persona. Completed `5/5` concepts with `0` leakage, `0` runtime errors, `0` fail verdicts, `0` tutor/graph desync turns, and `0` analytics parity issues. Verdict is `review` because flow-efficiency remains high (`67%` stale ratio, max stale streak `3`, tutor question ratio `40%`).
- Structural insight: local Ollama did not fail as infrastructure, and `llama3.1:8b` can complete some tutor-only scenarios when the synthetic student remains DeepSeek. Earlier all-Ollama probes mixed two variables and must not drive tutor-quality conclusions. Remaining failures must be classified by tutor runtime, student provider, and reply mode (`ollama`, `misconception`, or fallback).
- High-level risks to track before any broad Ollama tutor batch: early `idk` recovery can spend all stale budget before the graph opens, tutor acknowledgements can stay out of sync with concept advancement, misconception/follow-up text can repeat stale warnings, signed-fraction misconception keys can false-match inside correct negative values, and visible control-channel artifacts may bypass existing leakage counters.
- Current discipline: do not tune individual cartridges from this small Ollama sample alone. Gather representative bounded probes on different algebra, statistics, geometry, and long-response shapes, then decide whether the root fix belongs in deterministic scaffolds, stale recovery, prompt/control sanitization, persona prompting, provider-specific settings, or cartridge evidence.

Sec 4 English baseline:

- Baseline file: `student-engine/results/sim_batch_sec4_en_2026-06-10T12-50-26.json`
- Report entry: [../debug/sec4-english-simulator-baseline-2026-06-10.md](../debug/sec4-english-simulator-baseline-2026-06-10.md)
- Result: `70/81` completed (`86%`), `447/510` concepts lit (`88%`), `0` leakage hits, `0` runtime errors, `10` fail verdicts.
- Targeted post-baseline proofs resolved `s4q01`, `s4q03`, `s4q04`, `s4q05`, `s4q06`, `s4q07`, `s4q11`, `s4q13`, `s4q14`, `s4q15`, `s4q16`, `s4q17`, `s4q18`, `s4q20`, `s4q21`, `s4q23`, `s4q24`, `s4q25`, `s4q26`, and `s4q27`: `s4q01` passed in `student-engine/results/sim_s4q01_en_all_2026-06-11T17-30-31.json` after a zero-concept tutor/graph desync; `s4q03` passed in `student-engine/results/sim_s4q03_en_all_2026-06-12T00-11-19.json` after the field-log factorization-route follow-up; `s4q04` passed in `student-engine/results/sim_s4q04_en_all_2026-06-12T00-37-17.json` after the repeated-question field-log follow-up; `s4q05` passed in `student-engine/results/sim_s4q05_en_all_2026-06-12T01-01-58.json` after the field-log cancellation-gate follow-up; `s4q06` passed in `student-engine/results/sim_s4q06_en_all_2026-06-10T20-40-01.json`; `s4q07` passed in `student-engine/results/sim_s4q07_en_all_2026-06-18T19-37-14.json` after the source-correction decision changed the inequality to `≥ 1`; `s4q11` passed in `student-engine/results/sim_s4q11_en_all_2026-06-10T21-09-41.json`; `s4q13` passed completion/mastery/leakage/runtime/fail gates in `student-engine/results/sim_s4q13_en_all_2026-06-10T21-46-03.json` with an efficiency watch; `s4q14` passed in `student-engine/results/sim_s4q14_en_all_2026-06-11T02-46-29.json` after the latest full-batch zero-concept failure; `s4q15` passed in `student-engine/results/sim_s4q15_en_all_2026-06-11T20-46-25.json` after the field-log terse-algebra and misconception-gate follow-up; `s4q16` passed in `student-engine/results/sim_s4q16_en_all_2026-06-10T14-37-40.json`; `s4q17` passed in `student-engine/results/sim_s4q17_en_all_2026-06-11T03-31-58.json`; `s4q18` passed in `student-engine/results/sim_s4q18_en_all_2026-06-11T18-47-01.json` after the enhanced-audit lazy Area(JPV) stall; `s4q20` passed in `student-engine/results/sim_s4q20_en_all_2026-06-10T20-10-34.json`; `s4q21` passed in `student-engine/results/sim_s4q21_en_all_2026-06-11T02-51-57.json`; `s4q23` passed in `student-engine/results/sim_s4q23_en_all_2026-06-10T22-59-06.json`; `s4q24` passed in `student-engine/results/sim_s4q24_en_all_2026-06-10T18-44-28.json`; `s4q25` passed in `student-engine/results/sim_s4q25_en_all_2026-06-10T16-12-12.json`; `s4q26` passed in `student-engine/results/sim_s4q26_en_all_2026-06-10T16-54-07.json`; `s4q27` passed in `student-engine/results/sim_s4q27_en_all_2026-06-10T21-26-27.json`.
- Historical enhanced full-batch audit: `student-engine/results/sim_batch_sec4_en_2026-06-11T11-01-50.json`, re-read by `student-engine/report.js` with tutor/graph sync and premature-completion KPIs.
- Historical KPI result from that saved batch: `74/81` completed (`91%`), `490/522` concepts lit (`94%`), `0` leakage hits, `0` runtime errors, `12` fail verdicts, `21` premature completion turns, and `156` tutor/graph desync turns.
- Historical follow-up status: `s4q01` was closed afterward by targeted proof `student-engine/results/sim_s4q01_en_all_2026-06-11T17-30-31.json` (`3/3`, `21/21`, `0` leakage, `0` runtime errors, `0` fail verdicts, `0` tutor/graph desync, `0` premature completion). `s4q03` was closed afterward by targeted proof `student-engine/results/sim_s4q03_en_all_2026-06-12T00-11-19.json` (`3/3`, `12/12`, `0` leakage, `0` runtime errors, `0` fail verdicts, `0` premature completion; desync and max-stale remain review-level). `s4q04` was closed afterward by targeted proof `student-engine/results/sim_s4q04_en_all_2026-06-12T00-37-17.json` (`3/3`, `9/9`, `0` leakage, `0` runtime errors, `0` fail verdicts, `0` premature completion; desync and stale-ratio remain review-level). `s4q05` was closed afterward by targeted proof `student-engine/results/sim_s4q05_en_all_2026-06-12T01-01-58.json` (`3/3`, `21/21`, `0` leakage, `0` runtime errors, `0` fail verdicts, `0` premature completion; desync and max-stale remain review-level). `s4q18` was closed afterward by targeted proof `student-engine/results/sim_s4q18_en_all_2026-06-11T18-47-01.json` (`3/3`, `24/24`, `0` leakage, `0` runtime errors, `0` fail verdicts, `0` premature completion; flow-efficiency review remains). `s4q15` was closed afterward by targeted proof `student-engine/results/sim_s4q15_en_all_2026-06-11T20-46-25.json` (`3/3`, `18/18`, `0` leakage, `0` runtime errors, `0` fail verdicts, `0` premature completion; two desync turns remain review-level). `s4q07` was closed afterward by targeted proof `student-engine/results/sim_s4q07_en_all_2026-06-18T19-37-14.json` (`3/3`, `18/18`, `0` leakage, `0` runtime errors, `0` fail verdicts, `0` premature completion; stale/desync remain review-level). Remaining fail KPIs from that enhanced audit should be handled as targeted source-gated fixes, not one-off broad keyword patches.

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

# Full Sec 3 release gate (costly; explicit current-context approval required)
node student-engine/run.js --batch sec3 --locale en --provider deepseek --save --quiet

# Full Sec 3 robustness audit (costly; run only after the core gate is green)
node student-engine/run.js --batch sec3 -p expanded --trials 2 --provider deepseek --save --quiet -c 2

# Higher full-bank concurrency is not a default. Use it only for an approved release/cluster gate
# after confirming provider limits, cost, and the exact need for faster wall-clock time.

# Full Sec 4 release gate (costly; explicit current-context approval required)
node student-engine/run.js --batch sec4 --locale en --provider deepseek --save --quiet -c 1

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

Gate runs therefore use **two separate LLM paths**: tutor on Ollama (`DEFAULT_PROVIDER=ollama` on the gate server) and synthetic students on DeepSeek (`--provider deepseek`). `Connection error.` / `Premature close` failures in saved runs are **student-provider infra**, not MAESTRO tutoring defects — check `error_source: "student_provider"` in the artifact summary.

Student-provider resilience env vars (simulator only):

| Env var | Default | Purpose |
|---|---:|---|
| `STUDENT_ENGINE_APP_RETRIES` | `3` | App-level retries around each student LLM call (4 total attempts) |
| `STUDENT_ENGINE_RETRY_BASE_MS` | `500` | Exponential backoff base delay |
| `STUDENT_ENGINE_MAX_RETRIES` | `2` | OpenAI SDK per-request retries |

Ollama/local models are never valid synthetic student providers. Use Ollama only as the MAESTRO tutor runtime under test, with a capable cloud/dev model driving the student persona.

DeepSeek synthetic students always use `deepseek-v4-flash` with thinking disabled. DeepSeek Pro/thinking/reasoner overrides are rejected before any simulator API call.

Results are saved to `student-engine/results/` as JSON files named by persona, question, and timestamp.

### Testing Ladder

Use the smallest matrix that can answer the question:

1. **Targeted diagnosis**: `-p all -q <id> --provider deepseek --save --quiet`. This remains the current development proof path while local Ollama model quality is benchmarked, and it preserves the canonical core gate.
2. **Robustness probe**: `-p expanded -q <id> --trials 2` or `--trials 3`. Use this after the core proof is green to find stochastic or persona-specific flow weaknesses.
3. **Failure-mode probe**: `-p failure -q <id> --provider deepseek --save --quiet`. Use this when the likely risk is messy notation, misconception recovery, answer leakage, or premature confirmation.
4. **Release gate**: `--batch sec3 --provider deepseek --save --quiet` or `--batch sec4 --save --quiet`. A full-bank batch needs explicit user approval in the current work context unless the task explicitly names that gate.
5. **Stress audit**: `--batch sec3 -p stress --trials 2`. This is a stress test, not the default release gate, because it multiplies cost and intentionally explores harder student behaviors.

Cost formula: `runs = questions × selected_personas × trials`. A full Sec 3 `stress` audit at two trials is `20 × 9 × 2 = 360` runs, compared with the core release gate's `20 × 3 × 1 = 60` runs.

Interpretation rule: do not edit cartridges from one stochastic failure alone. Convert the saved run with `student-engine/report.js`, quote the exact student message that failed to light the concept, classify runtime/provider failures separately from content failures, and source-gate any cartridge edit.

**Test-run documentation (mandatory):** after every `--save` run, refresh the generated manifest with `node scripts/simulator/document_test_runs.js --write`. Every saved `student-engine/results/sim_*.json` artifact must appear in [../debug/sec4-test-run-log.md](../debug/sec4-test-run-log.md) with inferred command, status, and failure classification.

Sec 4 batch feedback discipline: after each full `--batch sec4` gate, refresh the open-cartridge registry with `node scripts/simulator/sec4_open_registry.js --write`. Stable-green cartridges (green in every saved full batch) are listed by ID only in [../debug/sec4-english-open-questions-registry.md](../debug/sec4-english-open-questions-registry.md); do not write per-question batch notes for them unless a future gate regresses them. Deep-dive debug logs are reserved for structural root-cause work on open cartridges.

Tutor Insights Phase B rule: when only analytics/reporting code changed and no cartridge changed, do not rerun a full bank. Use static checks, a no-paid API/export smoke, and at most one targeted representative simulator proof. If cartridges are touched, run the simulator only on those touched cartridges.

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
| **Analytics Parity** | 0 | Live server analytics counters drifted from transcript-derived simulator metrics |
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

The survey uses the run log plus raw cartridge guardrails after the simulation finishes. That lets it check answer-leakage patterns without exposing answers to the simulated student. Numeric leakage patterns tied to already-lit `numeric_validation` concepts are treated as earned intermediates, not pre-mastery answer leaks.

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

---

## Production Readiness Boundary - 2026-06-23 UTC

| Surface | Current evidence | Status | Next action |
|---|---|---|---|
| Sec 3 English | `sim_batch_sec3_en_2026-06-18T08-20-23.json`: `60/60`, `366/366`, `0` leakage/runtime/fail/premature | Hard gate green | Do not rerun unless a release gate or concrete shared-change signal requires it |
| Sec 3 + `llama3.1:8b` smoke | `sim_normal_s3q05_en_2026-06-21T18-03-34.json`: `5/5`, `0` fail | Smoke green | Optional broader llama smoke only if shared tutor flow changes |
| Sec 4 English (bank-wide) | Latest **saved** full gate `sim_batch_sec4_en_2026-06-27T20-18-07.json`: `68/81`, `486/534`, `0` leakage/runtime/premature/analytics-parity, `27` fail and `21` review verdicts | **RED** — not bank-wide release clearance | Continue selected-gate fixes from latest full-batch failures; one saved full `81/81` pass-level gate is still required |
| Sec 4 selected-gate / hammer proofs | S4Q01/S4Q02/S4Q03/S4Q04/S4Q06/S4Q07/S4Q08/S4Q09/S4Q11/S4Q21 have targeted/core pass-level proofs; older hammers are concept-complete/no-fail evidence only | **PARTIAL** — not bank-wide release clearance | Continue latest full-batch non-pass slices; rerun full gate only after checkpointed selected closures |
| Tutor co-pilot + security | Phase A–F shipped; `MAESTRO_TUTOR_TOKEN` on tutor APIs; commit `b848ebf` | Production-ready for EN local pilot | Share tutor token only with coaches; restart server after pull |
| French EN/FR rollout | `node scripts/i18n/audit.js --strict`: shape clean; `--strict --release` fails because `47/47 fr_complete:false` | Release blocked | Human French review/completion is required before French release claims |

Current cheap validation stack: `node scripts/check_keyword_matching.js`, `node --check server.js`, `node --check lib/session-metrics.js`, `node --check student-engine/simulator.js`, `node --check student-engine/evaluator.js`, `node --check student-engine/report.js`, cartridge JSON parse, `node scripts/i18n/audit.js --strict`, `node scripts/i18n/audit_ui.js`, `node scripts/release/bump_version.js --check`, saved-report compatibility, no-token API smoke, and `git diff --check`.

- Date: `2026-06-21`.
- Passed: `node scripts/check_keyword_matching.js` (`86` cases), `node scripts/i18n/audit.js --strict`, `node scripts/i18n/audit_ui.js`, `node scripts/release/bump_version.js --check`, `node --check server.js`, `node --check lib/session-metrics.js`, `node --check student-engine/simulator.js`, `node --check student-engine/evaluator.js`, `node --check student-engine/report.js`, saved-report compatibility via `node student-engine/report.js student-engine/results/sim_s4q23_en_challenger-normal_2026-06-20T20-19-17.json --markdown`, JSON parse for `data`, and `git diff --check`.
- Expected release blocker confirmed: `node scripts/i18n/audit.js --strict --release` fails because all `47` cartridges remain `fr_complete:false`.
- No-paid Tutor Insights API smoke on `PORT=3111 DEFAULT_PROVIDER=xai` with xAI keys blank: `/api/provider` showed active xAI unavailable, `/api/start` on `s3q05` returned analytics with zero turns, two `idk` chat turns returned `mode:"local-fallback"` with scaffold counters rising to `2`, `quality.concepts_per_turn:0`, `usage_totals.total_tokens:0`, and `GET /api/session/export` returned `events[]` plus analytics/concept states with no `history`.

Latest source/config consistency audit:

- Source inventory from `data/cartridges/`: `47` cartridges, `309` concepts, `447` solution steps; Sec 3 = `20/134/161`, Sec 4 = `27/175/286`.
- Provider catalog defaults match the development contract: Ollama `llama3.1:8b`, DeepSeek `deepseek-v4-flash`, OpenAI `gpt-5.4-nano-2026-03-17`, xAI `grok-4.20-0309-non-reasoning` with `XAI_REASONING_EFFORT=none`, and OpenRouter `deepseek/deepseek-v4-flash`.
- Local model note: `llama3.1:8b` is the production default local tutor model. `gemma4:e4b-mlx` remains a valid alternate local model via `OLLAMA_MODEL`.
- Installer check: `install.py` still requires Ollama and the configured local model even when a cloud provider is selected, so cloud development machines keep the local tutor baseline.
- Launcher check: `start.py` verifies/pulls the local model when `DEFAULT_PROVIDER=ollama`; cloud launches do not block on model pull.

Latest no-paid API smoke:

- Command shape: start `PORT=3111 DEFAULT_PROVIDER=xai XAI_API_KEY= MAESTRO_XAI_API_KEY= OLLAMA_MODEL=llama3.1:8b npm start`, call `/api/start`, two deterministic fallback `/api/chat` turns, export, then stop the server.
- Result: `/api/provider` returned `xai.configured=false` and `xai.available=false`; `/api/start` and `/api/chat` returned `200`.
- Runtime check: active provider `xai` unavailable by design; fallback mode handled `s3q05` without paid tutor or synthetic-student calls.
- Analytics check: two `idk` turns produced `interventions.scaffolds=2`, `scaffold_max_tier=2`, `last_turn_flags.scaffold_level=2`, `quality.concepts_per_turn=0`, `idle_ratio_status:"warn"`, and `usage_totals.total_tokens=0`.
- Export check: `GET /api/session/export` returned analytics, concept states, mode summary, and tutor-safe `events[]`; it did not include `history`.

## Current Sec 4 English Status - 2026-06-27 UTC

Authoritative latest saved **full gate**:

- Artifact: `student-engine/results/sim_batch_sec4_en_2026-06-27T20-18-07.json`
- Tutor: Ollama `llama3.1:8b`
- Students: DeepSeek core personas (`lazy`, `challenger`, `normal`)
- Result: `68/81` completed, `486/534` concepts, `0` leakage, `0` runtime errors, `0` premature completion, `0` analytics parity issues, `27` fail verdicts, `21` review verdicts, `23` tutor/graph desync events
- Status: **RED** — not bank-wide release clearance

Selected-gate follow-up status (2026-06-27):

- S4Q02 GREEN: targeted lazy `sim_lazy_s4q02_en_2026-06-27T18-37-17.json`; core `sim_s4q02_en_all_2026-06-27T18-37-44.json`.
- S4Q03 GREEN: targeted lazy `sim_lazy_s4q03_en_2026-06-27T18-19-52.json`; core `sim_s4q03_en_all_2026-06-27T18-20-33.json`.
- S4Q04 GREEN: targeted lazy `sim_lazy_s4q04_en_2026-06-27T19-05-54.json`; core `sim_s4q04_en_all_2026-06-27T19-09-27.json`.
- S4Q11 GREEN: core `sim_s4q11_en_all_2026-06-27T00-22-47.json`.
- S4Q01 GREEN after the latest full gate: targeted lazy `sim_lazy_s4q01_en_2026-06-27T20-29-11.json`; core `sim_s4q01_en_lazy-challenger-normal_2026-06-27T20-29-42.json`.
- S4Q08 GREEN after the latest full gate: targeted lazy `sim_lazy_s4q08_en_2026-06-27T23-07-41.json`; targeted challenger `sim_challenger_s4q08_en_2026-06-27T23-05-24.json`; targeted normal `sim_normal_s4q08_en_2026-06-27T23-01-46.json`; core `sim_s4q08_en_lazy-challenger-normal_2026-06-27T23-08-03.json`.
- S4Q09 GREEN after the latest full gate: targeted lazy `sim_lazy_s4q09_en_2026-06-27T23-29-49.json`; targeted challenger `sim_challenger_s4q09_en_2026-06-27T23-29-47.json`; targeted normal `sim_normal_s4q09_en_2026-06-27T23-29-50.json`; core `sim_s4q09_en_lazy-challenger-normal_2026-06-27T23-29-23.json`.
- Honest status: selected-gate GREEN != bank-wide GREEN; one post-fix full `81/81` gate is still required.

Historical proof trail (superseded for current-status claims, retained for debugging):

- `sim_batch_sec4_en_2026-06-21T21-51-36.json` — `79/81`, `521/525`, `1` fail (`lazy×s4q06`)
- `sim_batch_sec4_en_2026-06-20T19-47-47.json` — `77/81`, `518/525`, `1` fail
- `sim_batch_sec4_en_2026-06-20T09-53-32.json` — `78/81`, `514/525`, `0` leakage after earned-intermediate evaluator fix, `3` fail verdicts

Release-gate cost estimate (from measured local-tutor full gates):

- Scope: `27` Sec 4 questions × `3` core personas × `1` trial = `81` runs.
- Command: `MAESTRO_URL=http://127.0.0.1:3199 node student-engine/run.js --batch sec4 --locale en --provider deepseek --save --quiet -c 1` when the local server is on port `3199`.
- Latest measured local-tutor full-gate usage: `3,211,874` total tokens across `1,280` calls.
- Paid student-side usage in that gate: `1,071,092` DeepSeek tokens.
- Local tutor-side usage in that gate: `2,140,782` Ollama tokens; this is local compute/time, not cloud tutor spend.
- Planning estimate for the next approved Sec 4 release gate: about `3.0M-3.5M` total tokens and about `1.0M-1.1M` DeepSeek student tokens, assuming the tutor remains local Ollama and no major new stalls appear.

Targeted follow-up status (after latest saved full gate `20:18` and selected gates `2026-06-27`):

- Selected gates S4Q01/S4Q02/S4Q03/S4Q04/S4Q06/S4Q07/S4Q08/S4Q09/S4Q11/S4Q21: **GREEN** by targeted/core saved artifacts listed above or the baseline current-status section.
- Bank-wide release clearance still requires a saved green full-batch artifact (`81/81`, full concept total, all pass-level evaluations); selected-gate and hammer proofs do not replace the full gate.
- Historical targeted closures (superseded for current-status claims, retained for debugging):
  - After `09:53` full gate: `s4q17/lazy`, `s4q17/challenger`, `s4q18/lazy` passed inside the batch; companion slices closed by `sim_normal_s4q17_en_2026-06-20T15-09-26.json`, `sim_challenger_s4q18_en_2026-06-20T15-17-57.json`, `sim_normal_s4q18_en_2026-06-20T15-27-52.json`.
  - After `19:47` full gate: `s4q17/normal`, `s4q18/challenger`, `s4q23/challenger+normal` closed by `sim_normal_s4q17_en_2026-06-20T19-58-23.json`, `sim_challenger_s4q18_en_2026-06-20T20-04-38.json`, `sim_s4q23_en_challenger-normal_2026-06-20T20-19-17.json` (`4/4` slices, `27/27` concepts).
- Latest `s4q17` core proofs after the source-step split:
  - `student-engine/results/sim_lazy_s4q17_en_2026-06-19T13-02-03.json` — `8/8`, `0` leakage, `0` runtime errors, `0` fail verdicts, `0` premature completion
  - `student-engine/results/sim_s4q17_en_challenger-normal_2026-06-19T13-09-07.json` — challenger `8/8` hard-gate green; normal diagnostic failed before the notation follow-up
  - `student-engine/results/sim_normal_s4q17_en_2026-06-19T13-14-29.json` — normal `8/8`, `0` leakage, `0` runtime errors, `0` fail verdicts, `0` premature completion
- Latest `s4q23` proof after final-credit and local-fallback safeguards:
  - `student-engine/results/sim_normal_s4q23_en_2026-06-19T19-12-55.json` — normal `5/5`, `0` leakage, `0` runtime errors, `0` fail verdicts, `0` premature completion; review-level stale/desync remains.
  - Follow-up controlled API replay after solve-evidence tightening proved `15y + 30g = 120` does not light `solves_system`, while `6g = -72, so g = -12` lights solve/value and keeps final blocked; no synthetic student tokens were used. This is targeted over-credit proof, not a saved all-persona flow proof.
  - `student-engine/results/sim_s4q23_en_all_2026-06-19T22-08-11.json` — all core personas completed (`3/3`), `15/15` concepts, `0` leakage, `0` runtime errors, `0` fail verdicts, `0` premature completion. Review signals remain: `9` tutor/graph desync turns, `51%` average stale-turn ratio, max stale streak `6`, verdicts `review=2`, `pass=1`.
  - `student-engine/results/sim_s4q23_en_challenger-normal_2026-06-20T20-19-17.json` — exact latest failed slices completed (`2/2`), `10/10` concepts, `0` leakage/runtime/fail/premature/desync; verdicts `pass=1`, `review=1`; token usage `52,189` total.
  - Token usage for the all-persona proof: `127,276` total tokens across `55` calls; tutor `86,512` local Ollama tokens, student `40,764` DeepSeek tokens. This confirms why targeted proofs are preferred until an approved full release gate.

Operational rule:

- Do not rerun the full Sec 4 batch after every targeted cartridge or matcher fix.
- Use focused reruns for the failed persona/question.
- Use a full batch only for a release or cluster gate, and only after explicit current-context approval.
- Keep Ollama/local models as tutor-under-test only; synthetic student personas must use the configured student provider.

Current flow risk:

- Local Ollama geometry runs are slow and can show review-level stale/desync even when hard gates pass.
- Track stale/desync as flow-efficiency work unless it creates incomplete concepts, leakage, runtime errors, fail verdicts, or premature completion.
- The latest `s4q17` core proof uses a source-valid intermediate concept for `sin(D) ≈ 0.478`; this is a hard-failure fix, not a stale/desync cosmetic split.
- Advanced S4Q17/S4Q18 English stress is hard-gate green by combined targeted proof, but not deterministic-verdict green. Final targeted proofs show `100%` concept completion with `0` leakage, `0` runtime errors, `0` fail verdicts, and `0` premature completion; report verdicts remain `review` due to stale/desync.
- Do not force those reports to `pass` by over-splitting concepts, broadening evidence, or weakening evaluator thresholds. The rejected S4Q18 prompt-only experiment (`student-engine/results/sim_misconception_s4q18_en_2026-06-19T04-59-28.json`) kept `25/30` turns and increased usage, so no prompt-only flow fix is retained.
- Targeted French hard probes for the same hardest paths are also green: `student-engine/results/sim_overconfident_s4q17_fr_2026-06-19T05-15-13.json` completed `7/7`, and `student-engine/results/sim_misconception_s4q18_fr_2026-06-19T05-22-11.json` completed `8/8`; both had `0` leakage, `0` runtime errors, `0` fail verdicts, `0` premature completion, and `0` tutor/graph desync.
- French runtime/reporting now detects French premature-completion language such as `complété cette question`, `Clique **Next Question**`, and `bonne continuation`. This does not mark French release-complete; all cartridges still audit as `fr_complete:false`.

### Current-Code Sec 4 Former-Failure Suite - 2026-06-19 UTC

After adding first-blocked-concept tutor targeting, local unusable-reply fallback, and the latest S4Q18/S4Q22 evidence fixes, the former hard-failure paths from the latest full Sec 4 local-tutor batch were rerun under current code.

Hard-gate result:

- Completed: `9/9`
- Concepts: `70/70`
- Fail verdicts: `0`
- Runtime errors: `0`
- Static guard: `node scripts/check_keyword_matching.js` passed after the latest S4Q23 matcher/evidence and S4Q17/S4Q18 contextual-misconception regressions
- Approximate targeted usage: `783,824` total tokens

Current-code proof artifacts:

- `student-engine/results/sim_lazy_s4q22_en_2026-06-19T17-41-12.json` — `5/5`, verdict `pass`
- `student-engine/results/sim_lazy_s4q25_en_2026-06-19T17-43-22.json` — `7/7`, verdict `review`
- `student-engine/results/sim_lazy_s4q27_en_2026-06-19T17-45-17.json` — `7/7`, verdict `review`
- `student-engine/results/sim_lazy_s4q26_en_2026-06-19T17-48-26.json` — `10/10`, verdict `review`
- `student-engine/results/sim_normal_s4q24_en_2026-06-19T17-51-12.json` — `9/9`, verdict `pass`
- `student-engine/results/sim_normal_s4q06_en_2026-06-19T17-52-41.json` — `6/6`, verdict `review`
- `student-engine/results/sim_lazy_s4q17_en_2026-06-19T17-56-51.json` — `8/8`, verdict `review`
- `student-engine/results/sim_lazy_s4q18_en_2026-06-19T17-21-01.json` — `9/9`, verdict `review`
- `student-engine/results/sim_challenger_s4q18_en_2026-06-19T17-31-51.json` — `9/9`, verdict `review`

Interpretation:

- Sec 3 English hard gates are already green from `student-engine/results/sim_batch_sec3_en_2026-06-18T08-20-23.json`.
- Sec 4 English former hard failures are green by targeted current-code proof.
- A fresh full Sec 4 core batch is still the final release gate. Do not run it after every small fix; run it only when preparing a release and the user explicitly accepts the cost in the current work context.

## Sec 4 Release Gate Attempt - 2026-06-20 UTC

Historical note: this `02:37` gate is superseded by the "Current Sec 4 English Status" section above (`03:24` latest saved full gate). It remains here as the proof trail for the S4Q18 lazy closure work.

Approved full gate:

- Artifact: `student-engine/results/sim_batch_sec4_en_2026-06-20T02-37-21.json`
- Scope: `27` Sec 4 English questions x `3` core personas = `81` runs.
- Result: `74/81` completed, `503/525` concepts, `0` leakage, `0` runtime errors, `3` fail verdicts.
- Usage: `4,152,261` total tokens across `1,487` calls. Tutor/local Ollama: `3,029,852` tokens. Synthetic students/DeepSeek: `1,122,409` tokens.
- Release status: failed. Do not claim Sec 4 production readiness from this gate.

Targeted follow-up proof:

- `s4q07/lazy`: fixed and verified by `student-engine/results/sim_lazy_s4q07_en_2026-06-20T03-13-41.json`, `6/6`, completed.
- `s4q12/challenger`: fixed and verified by `student-engine/results/sim_challenger_s4q12_en_2026-06-20T03-14-52.json`, `6/6`, completed.
- `s4q17/lazy`: current hammer proof `student-engine/results/sim_s4q17_en_lazy_x5_2026-06-23T15-27-26.json`, `5/5` trials, `9/9` concepts each (9-concept graph).
- `s4q17/challenger`: fixed and verified by `student-engine/results/sim_challenger_s4q17_en_2026-06-20T03-41-08.json`, `8/8`, completed.
- `s4q18/challenger`: verified green inside `student-engine/results/sim_s4q18_en_lazy-challenger_2026-06-20T03-49-45.json`, `9/9`, completed.
- `s4q18/lazy`: closed by `student-engine/results/sim_lazy_s4q18_en_2026-06-20T06-12-59.json`, `1/1` completed, `9/9` concepts, `0` leakage, `0` runtime errors, `0` fail verdicts, `0` premature completion.
- `s4q23/normal`: fixed and verified by `student-engine/results/sim_normal_s4q23_en_2026-06-20T04-28-54.json`, `5/5`, completed.

Latest S4Q18 lazy hard-gate closure:

- Proof artifact: `student-engine/results/sim_lazy_s4q18_en_2026-06-20T06-12-59.json`.
- Report command: `node student-engine/report.js student-engine/results/sim_lazy_s4q18_en_2026-06-20T06-12-59.json --markdown`.
- Result: `1/1` completed, `9/9` concepts, `0` leakage, `0` runtime errors, `0` fail verdicts, `0` premature completion.
- Review-level debt remains: `3` tutor/graph desync turns, `59%` average stale-turn ratio, max stale streak `6`, and turns/concept remains `review`.
- Token usage: `277,396` total; tutor/local Ollama `239,946`; synthetic student/DeepSeek `37,450`.
- Historical failed retries before the recovery-scaffold proof:
  - `sim_s4q18_en_lazy-challenger_2026-06-20T03-49-45.json`: lazy `2/9`, fail.
  - `sim_lazy_s4q18_en_2026-06-20T03-59-55.json`: `5/9`, fail.
  - `sim_lazy_s4q18_en_2026-06-20T04-06-57.json`: `4/9`, fail.
  - `sim_lazy_s4q18_en_2026-06-20T04-16-13.json`: `6/9`, fail.
  - `sim_lazy_s4q18_en_2026-06-20T04-26-38.json`: `4/9`, fail.
- These S4Q18 lazy retries used about `1,619,796` tokens total. Stop paid phrase-chasing here.

Current decision:

- Sec 4 English targeted hard blockers from this historical `02:37` full gate are closed by focused proofs. Later full gates exposed additional failed slices; the current-status section above is authoritative and shows the latest `21:51` saved gate (`lazy×s4q06`) with targeted closures green.
- A fresh full Sec 4 core batch remains a separate release proof. It is cost-gated and release-gated, so do not rerun it after every targeted cartridge, matcher, or flow fix.
- Further S4Q18 work should treat wrong VPS/JPV recovery and stale/desync as review-level flow hardening unless it reintroduces incomplete concepts, leakage, runtime errors, fail verdicts, or premature completion.

### S4Q18 Recovery-Scaffold Follow-Up - 2026-06-20 UTC

Change:

- Added reusable concept-level `recovery_scaffold` support in the tutor prompt and deterministic local fallback.
- Added S4Q18 checkpoint recovery scaffolds for the failure zone: `sum_group_1`, `area_VPS`, `sets_up_jpv_path`, `identifies_jpv_included_angle`, `area_JPV`, and `compares_totals`.
- Added i18n audit coverage and static regression checks so recovery scaffolds stay bilingual and are not treated as keyword evidence.

Verification:

- `node --check server.js` -> passed.
- `node --check scripts/i18n/audit.js` -> passed.
- `node --check scripts/check_keyword_matching.js` -> passed.
- `node scripts/check_keyword_matching.js` -> `63` cases passed.
- `node scripts/i18n/audit.js --strict` -> `0` issues; all `47` cartridges remain shape-clean, `fr_complete:false`.
- `node scripts/i18n/audit_ui.js` -> passed.
- S4Q18 JSON parse -> passed.
- `git diff --check` -> passed.

Deterministic recovery proof:

- Provider was temporarily switched to unconfigured `xai` to force `mode:"local-fallback"` without cloud tutor usage, then restored to `ollama`.
- Session `recovery-curl-0620` advanced S4Q18 to `area_VPS=BLOCKED` with the first four concepts lit.
- Wrong drift tested: `I will use 45 and 70 with sin60 for the next triangle.`
- Result: `area_VPS` stayed `BLOCKED`, `lit_count` stayed `4/9`, and MAESTRO replied with the new checkpoint scaffold: `Checkpoint: triangle VPS uses VS = 90, PS = 70, and the included angle at S = 32°...`
- Token usage: no synthetic-student tokens; no cloud tutor tokens.

Latest targeted persona proof:

- Earlier targeted command attempt `node student-engine/run.js -p lazy -q s4q18 --provider deepseek --save --quiet` connected to MAESTRO (`provider: ollama`) but stayed silent for about 4.5 minutes and created no new result file, so it was stopped.
- Superseding proof: `student-engine/results/sim_lazy_s4q18_en_2026-06-20T06-12-59.json`, reported with `node student-engine/report.js student-engine/results/sim_lazy_s4q18_en_2026-06-20T06-12-59.json --markdown`.
- Current status: S4Q18 recovery logic and lazy persona flow are targeted hard-gate green: `1/1` completed, `9/9` concepts, `0` leakage, `0` runtime errors, `0` fail verdicts, `0` premature completion. Review-level debt remains `3` desync turns, `59%` average stale-turn ratio, max stale streak `6`, and turns/concept review.
- Full Sec 4 batch remains release-gated and cost-gated; do not rerun it after every targeted fix.
