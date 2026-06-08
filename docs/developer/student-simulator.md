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

The simulator also runs an automatic deterministic survey after each run. The survey scores the transcript and API state for accuracy, effectiveness, factuality, source faithfulness, helpfulness, logic, teacher quality, and localization. It is a first-pass machine audit, not a replacement for human review of subtle pedagogy or math prose.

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

Latest committed proof summary:

- [../debug/s3q01-simulator-feedback-2026-06-08.md](../debug/s3q01-simulator-feedback-2026-06-08.md)
- scenario: S3Q01, English, all three personas, DeepSeek synthetic students, MAESTRO running on DeepSeek Flash
- result: all personas completed 6/6 concepts; leakage hits were 0

Not implemented yet:

- automatic conversion from survey findings into `docs/debug/` bug reports
- accepted baseline comparison
- trend dashboard
- full 47-cartridge saved baseline
- local Ollama proof on this machine
- French release-quality simulation, pending human review and `fr_complete:true`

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

After running simulations, evaluate these metrics. The automatic survey computes these from the log and attaches them to each run.

| KPI | Target | What a failure suggests |
|---|---|---|
| **Completion Rate** | ≥ 85% | Students gave up or the tutor got stuck in a loop |
| **Turns to Completion** | ≤ 2× concept count | Tutoring is inefficient — too many questions per concept |
| **Concepts per Turn** | ≥ 0.4 | Progress is too slow — keywords may be too strict |
| **Stale Turn Ratio** | ≤ 30% | Too many turns with no concept advancement |
| **Hint Escalation Depth** | ≤ 1.5 | Scaffolding triggers too often — concepts may be too large |

## Automatic Survey

Each run receives an `evaluation` block with:

- `overall_score` from 1 to 5
- `verdict`: `pass`, `review`, or `fail`
- `metrics`: completion rate, concepts per turn, stale turn ratio, max stale streak, tutor question ratio, leakage hits, and locale signal
- `dimensions`: `accuracy`, `effectiveness`, `factuality`, `source_faithfulness`, `helpfulness`, `logic`, `teacher_quality`, `localization`
- `findings`: concrete issues with severity/category/message
- `recommended_actions`: next corrections to inspect

The survey uses the run log plus raw cartridge guardrails after the simulation finishes. That lets it check answer-leakage patterns without exposing answers to the simulated student.

Limit: the deterministic survey cannot prove every math sentence is factually true. It flags evidence and risk. Use failed/review findings to guide code or cartridge corrections, then rerun the simulator.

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
