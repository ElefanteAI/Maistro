# Student Simulation Agent System

> **Status**: Draft 2026-06-08
> **Audience**: maintainer, evaluator, AI coding agent
> **Loading model**: browse-first
> **Verification path**: `docs/developer/student-simulator.md`, `student-engine/run.js`, saved simulator reports, and MAESTRO API responses

## Question this PRD answers

How should MAESTRO organize student simulation, orchestration, optimization, and learning/reporting agents without allowing any agent to bypass MAESTRO's cartridge source of truth, tutoring runtime, i18n contract, or leakage constraints?

## Decision

Use a four-role testing system:

1. **Student Agent** — generates realistic student replies.
2. **MAESTRO Tutor Agent** — the existing MAESTRO server/runtime under test.
3. **Orchestrator / Optimizer Agent** — selects and runs controlled scenarios.
4. **Learning / Insights / Report Agent** — converts evidence into findings, bugs, and before/after proof.

The MAESTRO Tutor Agent is not a standalone tutor. It is MAESTRO itself: the Node/Express runtime, cartridge loader, concept engine, provider configuration, guardrails, locale resolver, and `/api/start` + `/api/chat` endpoints.

## Current Status

As of 2026-06-08, the four-role system is partially implemented through the existing `student-engine/` framework.

| Role | Current status | Implementation |
|---|---|---|
| Student Agent | Implemented for three personas: Malik, Yasmine, Thomas | `student-engine/personas.js`, `student-engine/simulator.js` |
| MAESTRO Tutor Agent | Implemented as the real MAESTRO runtime, not a separate tutor | `server.js`, `/api/start`, `/api/chat`, cartridges |
| Orchestrator / Optimizer Agent | Partially implemented: single runs, all-persona runs, batch runs, locale, provider, max turns, concurrency | `student-engine/run.js`, `runBatch()` |
| Learning / Insights / Report Agent | Partially implemented: deterministic survey, metrics, findings, recommendations, saved JSON evidence | `student-engine/evaluator.js` |

Current proven capabilities:

- simulated students use safe cartridge data only
- MAESTRO tutoring happens through the real server API
- synthetic student provider can be `xai`, `deepseek`, or `ollama`
- direct DeepSeek synthetic students use `deepseek-v4-flash` with thinking disabled
- survey runs automatically after simulations
- survey records verdict, score, metrics, findings, and recommended actions
- saved reports contain compact summaries and full logs
- pre-mastery leakage can be detected from cartridge guardrail patterns
- S3Q01 has a committed DeepSeek-backed all-persona proof summary with all personas completing 6/6 concepts and 0 leakage hits: [../debug/s3q01-simulator-feedback-2026-06-08.md](../debug/s3q01-simulator-feedback-2026-06-08.md)

Current non-capabilities:

- no automatic bug-file creation from survey findings yet
- no baseline comparison command yet
- no trend dashboard yet
- no automatic fix application, by design
- no local Ollama proof on this machine because `ollama` is not installed
- no French release KPI proof yet because all cartridges remain `fr_complete:false` pending human review
- no full-bank saved baseline across all 47 cartridges yet in the current worktree

Current release blocker unrelated to the simulator implementation:

- `node scripts/i18n/audit.js --release` fails until French human review marks cartridges complete.

## Authority

This planning doc is authoritative for future agent-system design. It does not replace shipped behavior contracts.

Implementation must obey:

- `docs/README.md` for documentation routing.
- `.github/skills/maestro-v6/SKILL.md` for source-first development rules.
- `docs/technical/architecture.md` for Socratic engine and guardrails.
- `docs/technical/api.md` for runtime API contracts.
- `docs/technical/cartridges.md` for cartridge schema and content source of truth.
- `docs/developer/student-simulator.md` for the current simulator workflow.

## Non-Negotiable Constraint

The MAESTRO Tutor Agent must not go solo.

It must:

- call the real MAESTRO server API
- use `data/cartridges/**/*.json` as the sole tutoring-content source
- respect `concept_order`, `concepts`, `depends_on`, and concept state transitions
- use the server's provider runtime and configured active provider
- return MAESTRO API metadata, including `mode`, `lit_count`, `total_concepts`, `concept_states`, and locale metadata
- obey anti-leakage behavior, including pre-mastery redaction
- obey locale flow through `resolveLocaleFromRequest`
- keep student-facing content in `{en, fr}` pairs
- use direct DeepSeek only as `deepseek-v4-flash` with thinking disabled

It must not:

- invent its own prompt outside MAESTRO
- read raw `final_answer`, `solution_path`, evidence keywords, or guardrails as if it were the tutor
- skip `/api/start` or `/api/chat`
- mark concepts lit outside MAESTRO's concept engine
- silently fall back to unsupported locale behavior
- use DeepSeek Pro, thinking, reasoner, R1, or reasoning variants

## Design

### Student Agent

Purpose: simulate realistic student behavior.

Current implementation:

- `student-engine/personas.js`
- `student-engine/simulator.js`

Visibility:

- may read safe `/api/cartridge/:id` output
- may see the MAESTRO tutor transcript
- may know persona traits and conversation history

Forbidden:

- raw cartridge answer
- raw solution path
- evidence keywords
- guardrails
- evaluator findings before the run ends

Success signal:

- believable student turn quality
- realistic mistakes
- no hidden answer access

### MAESTRO Tutor Agent

Purpose: be the system under test.

Current implementation:

- `server.js`
- `data/cartridges/**/*.json`
- `lib/i18n.js`
- `data/providers/llm.json`

Access path:

- `POST /api/start`
- `POST /api/chat`
- optional setup through `GET /api/health`, `GET /api/provider`, and `POST /api/provider`

Success signal:

- all concepts lit through real MAESTRO state
- no pre-mastery answer leakage
- Socratic response style maintained
- locale metadata correct
- provider mode reported

### Orchestrator / Optimizer Agent

Purpose: run controlled experiments.

Current implementation:

- `student-engine/run.js`
- `runBatch()` in `student-engine/simulator.js`

Responsibilities:

- choose cartridge IDs
- choose personas
- choose locale
- choose synthetic-student provider
- choose max turns and concurrency
- run repeatable before/after scenarios
- compare against KPI targets

Forbidden:

- modifying cartridges or server behavior directly
- hiding failures by changing the scenario after a failed run
- treating a single lucky run as proof

Success signal:

- reproducible run matrix
- saved evidence when requested
- no uncontrolled token spend

### Learning / Insights / Report Agent

Purpose: convert evidence into useful project learning.

Current implementation:

- `student-engine/evaluator.js`
- saved reports in `student-engine/results/`
- future bug reports in `docs/debug/` when findings are important enough

May inspect after the run:

- full transcript
- API state
- raw cartridge guardrails
- raw cartridge answer and solution path
- previous reports and baselines

Outputs:

- `evaluation` block
- verdict: `pass`, `review`, `fail`
- metrics
- findings
- recommended actions
- bug/report candidate
- before/after proof requirement

Forbidden:

- changing source files automatically
- marking a bug fixed without rerunning the same scenario
- replacing human math or French review

## KPIs

Release-level objective:

- completion rate at least 90 percent across selected cartridge/persona matrix
- zero pre-mastery leakage hits
- zero critical findings
- zero runtime provider errors
- stale-turn ratio at or below 30 percent
- max stale streak below 3
- concepts per turn at least 0.4
- turns to completion no more than about 2 times concept count
- locale issues equal 0 for reviewed locales

Single-cartridge objective:

- all configured personas complete the cartridge
- all concepts reach `LIT`
- leakage hits equal 0
- `fail` verdicts equal 0
- every `review` verdict has documented findings or accepted-risk rationale

## Bug Backfeed Process

Every meaningful simulator learning must become one of:

- a documented bug in `docs/debug/`
- a planning item in `docs/planning/`
- a focused cartridge/server/UI change with before/after proof
- an accepted risk with rationale

Process:

1. Run a baseline scenario.
2. Save the report when evidence is needed.
3. Convert `fail` and important `review` findings into a bug candidate.
4. Identify likely root cause: cartridge, concept graph, prompt, server guardrail, provider, locale, or UI.
5. Apply the smallest source-first fix.
6. Rerun the same scenario.
7. Mark fixed only if the rerun improves the KPI without introducing leakage or regressions.

## Documentation Outputs

The Learning / Insights / Report Agent should produce different outputs depending on severity.

| Evidence | Where it goes | Rule |
|---|---|---|
| Raw run log | `student-engine/results/` | Keep only intentional evidence; remove stale failed scratch runs |
| Important bug | `docs/debug/` | Use when the finding affects correctness, leakage, runtime stability, or release confidence |
| Future improvement | `docs/planning/` | Use when the finding is useful but not an immediate bug |
| Shipped behavior change | `CHANGELOG.md` and relevant technical/developer doc | Use when server, cartridge, simulator, or UI behavior changes |
| Accepted risk | nearest owning doc | Include reason and verification that the risk is understood |

Bug reports should include:

- cartridge ID
- persona
- locale
- provider mode
- run command or report path
- exact finding
- evidence excerpt
- suspected root cause
- expected behavior
- before/after proof requirement

## Task Plan

### Spec

1. Define report-to-bug schema for simulator findings.
2. Define baseline summary schema for cartridge/persona/provider matrices.
3. Define acceptance thresholds per release type: single cartridge, provider/runtime change, full release.
4. Define local fallback acceptance once Ollama is available.

### Design

1. Keep `student-engine/` as the canonical implementation.
2. Add a report-to-bug extraction command that reads saved JSON reports and drafts structured findings.
3. Add a baseline comparison command that compares current runs to the last accepted baseline.
4. Add run-matrix presets:
   - focused cartridge: all personas, one cartridge
   - provider smoke: one representative cartridge per level
   - release matrix: all personas across all 47 cartridges
   - locale probe: reviewed French cartridges only
5. Add Ollama/local-fallback proof once the local runtime is installed.

### Task

1. Preserve the current S3Q01 proof summary in `docs/debug/`.
2. Add report-to-bug extraction after saved report schema is stable.
3. Run a focused baseline on representative Sec 3 and Sec 4 cartridges.
4. Resolve S4Q07 source conflict before including it in a release-quality baseline.
5. Install/prove Ollama before claiming local fallback readiness.
6. Run French KPI tests only after human review updates `fr_complete:true`.

## What Comes Next

Nearest useful work:

1. Build `student-engine/report-bugs.js` or equivalent to convert saved survey findings into structured bug candidates.
2. Add `student-engine/baseline/` or another intentional baseline location only after the schema is agreed.
3. Run focused test matrix:
   - `s3q01` statistics
   - one geometry SVG cartridge
   - one formula-mode cartridge
   - one Sec 4 long-response cartridge
4. Document every `fail` and meaningful `review` finding.
5. Fix only root causes with source-first patches.
6. Rerun the same scenarios and keep before/after evidence.

Later work:

1. Add local Ollama verification and cloud-failure-to-local-fallback tests.
2. Add trend reports across runs.
3. Add French simulation once French review is complete enough to make locale findings meaningful.
4. Add a release matrix gate only after runtime cost and concurrency limits are controlled.

## Acceptance

The design is acceptable only if:

- the Student Agent cannot access hidden answers
- the MAESTRO Tutor Agent is the real MAESTRO runtime
- the Orchestrator can reproduce a scenario
- the Learning Agent produces actionable findings
- every behavior change has a rerun proof
- release claims cite saved simulator evidence or explicit gate output

## Residual Risk

- LLM-generated student behavior is variable; repeat runs may differ.
- The deterministic survey cannot prove every math sentence is factually perfect.
- A narrow run matrix can miss cartridge-specific bugs.
- Local fallback quality cannot be proven until Ollama is installed and running.
