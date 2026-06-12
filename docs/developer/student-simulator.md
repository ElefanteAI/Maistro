# Student Simulator

The student simulator (`student-engine/`) tests MAESTRO automatically using LLM-driven student personas. It is useful for:

- Verifying a cartridge works end-to-end before a real student uses it
- Checking that scaffolding and hint escalation trigger correctly
- Running batch quality checks across the full question bank

---

## The Three Personas

| Persona | Name | Behavior | What it tests |
|---|---|---|---|
| **lazy** | Malik | Disengaged, terse answers ("idk", "ok", "whatever"). Rarely volunteers information. | Hint escalation, engagement recovery, scaffolding triggers |
| **challenger** | Yasmine | Smart and oppositional. Pushes back, tries alternative approaches, questions the tutor's framing. | Depth of content, misconception handling, Socratic resilience |
| **normal** | Thomas | Cooperative but uncertain. Makes honest mistakes, asks genuine questions, follows guidance. | Standard tutoring flow, concept progression, KPI baselines |

The student LLM runs at temperature 0.8 for natural variation. **Stale detection**: if 6 turns pass with no concept progress, the simulator ends the session and marks it incomplete.

The simulator also runs an automatic deterministic survey after each run. The survey scores the transcript and API state for accuracy, effectiveness, factuality, source faithfulness, helpfulness, logic, teacher quality, localization, and tutor/graph sync. It is a first-pass machine audit, not a replacement for human review of subtle pedagogy or math prose.

Future multi-agent expansion is scoped in [../planning/student-simulation-agent-system.md](../planning/student-simulation-agent-system.md). The key boundary is strict: the MAESTRO Tutor Agent is the real MAESTRO server/API under test, not a separate standalone tutor.

---

## Current Status

Implemented now:

- three synthetic student personas
- real MAESTRO `/api/start` and `/api/chat` runs
- single-question, all-persona, and batch execution
- synthetic student providers: `xai`, `deepseek`, `ollama`
- DeepSeek synthetic students pinned to `deepseek-v4-flash` with thinking disabled
- automatic deterministic survey after every run
- saved JSON reports with summary, full logs, evaluation, findings, and recommended actions
- question-level learning reports from saved JSON via `student-engine/report.js`
- report-level KPI tracking with required MAESTRO flow actions
- tutor/graph sync checks for positive tutor acknowledgement without concept progress and premature completion language before `all_lit`
- localized cartridge diagram descriptions in synthetic student prompts for text-only diagram access

Latest committed proof summary:

- [../debug/s3q01-simulator-feedback-2026-06-08.md](../debug/s3q01-simulator-feedback-2026-06-08.md)
- scenario: S3Q01, English, all three personas, DeepSeek synthetic students, MAESTRO running on DeepSeek Flash
- result: all personas completed 6/6 concepts; leakage hits were 0

Active Sec 3 English audit pass:

- Goal: run all Sec 3 English questions through all three personas, convert the saved batch into a learning report, and fix only documented root causes.
- Current full-batch baseline: `student-engine/results/sim_batch_sec3_en_2026-06-09T01-27-56.json`.
- Current KPI result: `58/60` completed (`97%`), `316/327` concepts lit (`97%`), `0` leakage hits, `0` runtime errors, `2` fail verdicts.
- Post-batch targeted fixes closed the two remaining fail verdicts:
  - S3Q15 proof: `student-engine/results/sim_s3q15_en_all_2026-06-09T01-32-08.json` — `3/3`, `15/15`, all pass.
  - S3Q19 proof: `student-engine/results/sim_s3q19_en_all_2026-06-09T01-30-53.json` — `3/3`, `27/27`, all concepts complete.
- Additional 2026-06-09 targeted proofs:
  - S3Q08: `student-engine/results/sim_s3q08_en_all_2026-06-09T01-14-58.json` — `3/3`, `15/15`.
  - S3Q14: `student-engine/results/sim_s3q14_en_all_2026-06-09T01-19-28.json` — `3/3`, `15/15`.
  - S3Q20: `student-engine/results/sim_s3q20_en_all_2026-06-09T01-03-16.json` — `3/3`, `18/18`.
- Current learning entry: [../debug/sec3-english-simulator-feedback-2026-06-09.md](../debug/sec3-english-simulator-feedback-2026-06-09.md).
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
- local Ollama proof on this machine
- French release-quality simulation, pending human review and `fr_complete:true`

Sec 4 English baseline:

- Baseline file: `student-engine/results/sim_batch_sec4_en_2026-06-10T12-50-26.json`
- Report entry: [../debug/sec4-english-simulator-baseline-2026-06-10.md](../debug/sec4-english-simulator-baseline-2026-06-10.md)
- Result: `70/81` completed (`86%`), `447/510` concepts lit (`88%`), `0` leakage hits, `0` runtime errors, `10` fail verdicts.
- Targeted post-baseline proofs resolved `s4q01`, `s4q03`, `s4q04`, `s4q05`, `s4q06`, `s4q11`, `s4q13`, `s4q14`, `s4q15`, `s4q16`, `s4q17`, `s4q18`, `s4q20`, `s4q21`, `s4q23`, `s4q24`, `s4q25`, `s4q26`, and `s4q27`: `s4q01` passed in `student-engine/results/sim_s4q01_en_all_2026-06-11T17-30-31.json` after a zero-concept tutor/graph desync; `s4q03` passed in `student-engine/results/sim_s4q03_en_all_2026-06-12T00-11-19.json` after the field-log factorization-route follow-up; `s4q04` passed in `student-engine/results/sim_s4q04_en_all_2026-06-12T00-37-17.json` after the repeated-question field-log follow-up; `s4q05` passed in `student-engine/results/sim_s4q05_en_all_2026-06-12T01-01-58.json` after the field-log cancellation-gate follow-up; `s4q06` passed in `student-engine/results/sim_s4q06_en_all_2026-06-10T20-40-01.json`; `s4q11` passed in `student-engine/results/sim_s4q11_en_all_2026-06-10T21-09-41.json`; `s4q13` passed completion/mastery/leakage/runtime/fail gates in `student-engine/results/sim_s4q13_en_all_2026-06-10T21-46-03.json` with an efficiency watch; `s4q14` passed in `student-engine/results/sim_s4q14_en_all_2026-06-11T02-46-29.json` after the latest full-batch zero-concept failure; `s4q15` passed in `student-engine/results/sim_s4q15_en_all_2026-06-11T20-46-25.json` after the field-log terse-algebra and misconception-gate follow-up; `s4q16` passed in `student-engine/results/sim_s4q16_en_all_2026-06-10T14-37-40.json`; `s4q17` passed in `student-engine/results/sim_s4q17_en_all_2026-06-11T03-31-58.json`; `s4q18` passed in `student-engine/results/sim_s4q18_en_all_2026-06-11T18-47-01.json` after the enhanced-audit lazy Area(JPV) stall; `s4q20` passed in `student-engine/results/sim_s4q20_en_all_2026-06-10T20-10-34.json`; `s4q21` passed in `student-engine/results/sim_s4q21_en_all_2026-06-11T02-51-57.json`; `s4q23` passed in `student-engine/results/sim_s4q23_en_all_2026-06-10T22-59-06.json`; `s4q24` passed in `student-engine/results/sim_s4q24_en_all_2026-06-10T18-44-28.json`; `s4q25` passed in `student-engine/results/sim_s4q25_en_all_2026-06-10T16-12-12.json`; `s4q26` passed in `student-engine/results/sim_s4q26_en_all_2026-06-10T16-54-07.json`; `s4q27` passed in `student-engine/results/sim_s4q27_en_all_2026-06-10T21-26-27.json`.
- Current enhanced full-batch audit: `student-engine/results/sim_batch_sec4_en_2026-06-11T11-01-50.json`, re-read by `student-engine/report.js` with tutor/graph sync and premature-completion KPIs.
- Current KPI result from that saved batch: `74/81` completed (`91%`), `490/522` concepts lit (`94%`), `0` leakage hits, `0` runtime errors, `12` fail verdicts, `21` premature completion turns, and `156` tutor/graph desync turns.
- Current status: `s4q01` was closed afterward by targeted proof `student-engine/results/sim_s4q01_en_all_2026-06-11T17-30-31.json` (`3/3`, `21/21`, `0` leakage, `0` runtime errors, `0` fail verdicts, `0` tutor/graph desync, `0` premature completion). `s4q03` was closed afterward by targeted proof `student-engine/results/sim_s4q03_en_all_2026-06-12T00-11-19.json` (`3/3`, `12/12`, `0` leakage, `0` runtime errors, `0` fail verdicts, `0` premature completion; desync and max-stale remain review-level). `s4q04` was closed afterward by targeted proof `student-engine/results/sim_s4q04_en_all_2026-06-12T00-37-17.json` (`3/3`, `9/9`, `0` leakage, `0` runtime errors, `0` fail verdicts, `0` premature completion; desync and stale-ratio remain review-level). `s4q05` was closed afterward by targeted proof `student-engine/results/sim_s4q05_en_all_2026-06-12T01-01-58.json` (`3/3`, `21/21`, `0` leakage, `0` runtime errors, `0` fail verdicts, `0` premature completion; desync and max-stale remain review-level). `s4q18` was closed afterward by targeted proof `student-engine/results/sim_s4q18_en_all_2026-06-11T18-47-01.json` (`3/3`, `24/24`, `0` leakage, `0` runtime errors, `0` fail verdicts, `0` premature completion; flow-efficiency review remains). `s4q15` was closed afterward by targeted proof `student-engine/results/sim_s4q15_en_all_2026-06-11T20-46-25.json` (`3/3`, `18/18`, `0` leakage, `0` runtime errors, `0` fail verdicts, `0` premature completion; two desync turns remain review-level). `s4q07` remains excluded pending source correction. Remaining current fail KPIs from the enhanced audit should be handled as targeted source-gated fixes, not one-off broad keyword patches.

---

## CLI Usage

Run from the project root. The server must be running (`npm start`) in a separate terminal.

```bash
# Single run — one persona, one question
node student-engine/run.js -p normal -q s3q17 -t 20 --save

# All three personas on the same question
node student-engine/run.js -p all -q s3q07 --save

# Full Sec 3 batch (all personas, all 20 questions)
node student-engine/run.js --batch sec3 --save --quiet

# Full Sec 3 batch, parallel (8 concurrent)
node student-engine/run.js --batch sec3 --save --quiet -c 8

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
| `-p` | Persona: `lazy`, `challenger`, `normal`, or `all` |
| `-q` | Question ID: `s3q17`, `q01`, etc. |
| `--locale` | Locale: `en` or `fr` (default: `en`) |
| `-t` | Max turns before forcing session end (default: 30) |
| `--save` | Save results to `student-engine/results/` as timestamped JSON |
| `--quiet` | Suppress per-turn output (recommended for batch runs) |
| `-c` | Concurrency for batch runs (default: 1) |

For `--locale fr`, the simulator sends locale through query parameters, request body, and `Accept-Language`, and tells the synthetic student to answer only in Quebec French.

`--provider` controls the synthetic student LLM, not the MAESTRO server under test. Current student providers are `xai`, `deepseek`, and `ollama`. The MAESTRO server itself uses whichever provider is configured in its own runtime.

DeepSeek synthetic students always use `deepseek-v4-flash` with thinking disabled. DeepSeek Pro/thinking/reasoner overrides are rejected before any simulator API call.

Results are saved to `student-engine/results/` as JSON files named by persona, question, and timestamp.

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
- persona comparison for Malik, Yasmine, and Thomas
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

1. Run `node student-engine/run.js --batch sec3 --locale en --save --quiet`.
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

After running all three personas, watch for these patterns:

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
- `runs` — compact summaries, including each run's `survey` verdict/score
- `full_logs` — complete run objects, each with:
  - `summary`
  - `log`
  - `evaluation`

Each `log` alternates tutor and student entries. Tutor entries include `concept_states`, `lit_count`, `concepts_advanced`, `mode`, and `all_lit` when available.
