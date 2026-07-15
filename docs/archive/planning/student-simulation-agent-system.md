# Student Simulation Agent System

> **Status**: Draft 2026-06-20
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

## Implementation Baseline (2026-06-20)

This dated baseline records the framework state used to shape the proposal. It is not active status; use [current-work.md](../development/current-work.md) for current priorities, accepted artifacts, and cost gates.

As of 2026-06-20, the four-role system was partially implemented through the existing `student-engine/` framework.

| Role | Current status | Implementation |
|---|---|---|
| Student Agent | Implemented for core release personas plus opt-in extended and failure-mode personas | `student-engine/personas.js`, `student-engine/simulator.js` |
| MAESTRO Tutor Agent | Implemented as the real MAESTRO runtime, not a separate tutor | `server.js`, `/api/start`, `/api/chat`, cartridges |
| Orchestrator / Optimizer Agent | Partially implemented: single runs, core/all-persona runs, custom persona lists, expanded-persona runs, failure-mode runs, repeated trials, batch runs, locale, provider, max turns, concurrency | `student-engine/run.js`, `runBatch()` |
| Learning / Insights / Report Agent | Partially implemented: deterministic survey plus saved-report aggregation into question-level learning reports with matrix/trial visibility | `student-engine/evaluator.js`, `student-engine/report.js` |

Capabilities observed in that baseline:

- simulated students use safe cartridge data only
- MAESTRO tutoring happens through the real server API
- synthetic student provider can be `xai`, `deepseek`, or `openai`; Ollama/local models are tutor-under-test only
- direct DeepSeek synthetic students use `deepseek-v4-flash` with thinking disabled
- `all`/`core` remains the canonical release-gate persona set; `expanded`/`robust` is opt-in behavior/learning-style coverage; `failure` targets notation, misconception, and leakage pressure; `stress` combines all persona types
- each selected persona/question pair can be repeated with `--trials`
- survey runs automatically after simulations
- survey records verdict, score, metrics, findings, and recommended actions
- saved reports contain compact summaries and full logs
- saved reports include matrix metadata for selected personas, questions, providers, locales, and trial count
- saved reports can be converted into per-question priorities, root-cause signals, bug candidates, and persona interaction matrices
- saved reports now include KPI tracking with current value, target, status, and required MAESTRO flow action
- pre-mastery leakage can be detected from cartridge guardrail patterns
- S3Q01 has a committed DeepSeek-backed all-persona proof summary with all personas completing 6/6 concepts and 0 leakage hits: [../archive/simulator/s3q01-simulator-feedback-2026-06-08.md](../archive/simulator/s3q01-simulator-feedback-2026-06-08.md)
- The Sec 3 English batch workflow produced a concrete backfeed case: S3Q19. The simulator surfaced a source-solution conflict, the cartridge was corrected to Group 1 = 5 and Group 2 = 3, and the conflict is documented in [../archive/simulator/s3q19-source-conflict-2026-06-08.md](../archive/simulator/s3q19-source-conflict-2026-06-08.md).
- The same workflow produced a second backfeed case: S3Q18. The simulator surfaced an opening concept mismatch, the first concept now accepts source-valid first-step algebra, and the proof is documented in [../archive/simulator/s3q18-simulator-feedback-2026-06-08.md](../archive/simulator/s3q18-simulator-feedback-2026-06-08.md).
- The same workflow produced a third backfeed case: S3Q02. The simulator surfaced an ASCII exponent evidence gap in trinomial multiplication, and the proof is documented in [../archive/simulator/s3q02-simulator-feedback-2026-06-08.md](../archive/simulator/s3q02-simulator-feedback-2026-06-08.md).
- The same workflow produced a fourth backfeed case: S3Q12. The simulator surfaced an opening evidence gap and an over-broad short keyword, and the proof is documented in [../archive/simulator/s3q12-simulator-feedback-2026-06-08.md](../archive/simulator/s3q12-simulator-feedback-2026-06-08.md).
- The same workflow produced a fifth backfeed case: S3Q15. The simulator surfaced a linear-rule opening evidence gap plus over-broad final triggers, and the proof is documented in [../archive/simulator/s3q15-simulator-feedback-2026-06-08.md](../archive/simulator/s3q15-simulator-feedback-2026-06-08.md).
- The same workflow produced a sixth backfeed case: S3Q17. The simulator surfaced a missing opening evidence pathway plus over-broad progress triggers, and the proof is documented in [../archive/simulator/s3q17-simulator-feedback-2026-06-08.md](../archive/simulator/s3q17-simulator-feedback-2026-06-08.md).
- The same workflow produced a seventh backfeed case: S3Q20. The simulator surfaced source-diagram wording risk and exact-radical evidence gaps, and the proof is documented in [../archive/simulator/s3q20-simulator-feedback-2026-06-08.md](../archive/simulator/s3q20-simulator-feedback-2026-06-08.md).

Gaps recorded in that baseline:

- no automatic bug-file creation from survey findings yet
- no baseline comparison command yet
- no trend dashboard yet
- no automatic fix application, by design
- local Ollama tutor quality is accepted for Sec 3 English hard gates from the saved full-batch proof. The 2026-06-20 full Sec 4 gate failed, known failed slices are green by targeted proof, and the next post-closure full Sec 4 core batch remains cost-gated and requires explicit current-context approval. Earlier all-Ollama probes are invalid for student-persona quality and should remain historical only.
- no French release KPI proof yet because all cartridges remain `fr_complete:false` pending human review
- no fresh post-latest-fix Sec 4 full-bank release gate yet; run that only with explicit current-context cost approval

Current release blocker unrelated to the simulator implementation:

- `node scripts/i18n/audit.js --strict --release` fails until French human review marks cartridges complete.

Current active focus:

- Sec 3 English hard gates are green from the saved full-batch proof; do not rerun the full Sec 3 bank unless a release proof or concrete shared-change signal requires it.
- Sec 4 English former hard failures are green by current-code targeted proof; the fresh full Sec 4 core batch remains a release gate that requires explicit current-context cost approval.
- Sec 4 release-gate cost estimate from the latest saved local-tutor full gate: about `4.0M-4.5M` total tokens, including about `1.1M` DeepSeek synthetic-student tokens if the MAESTRO tutor remains local Ollama.
- Treat S3Q19 as fixed at the cartridge/documentation level with post-fix all-persona proof passed.
- Treat S3Q18 as fixed at the cartridge/documentation level with post-fix all-persona proof passed.
- Treat S3Q02 as fixed at the cartridge/documentation level with post-fix all-persona proof passed.
- Treat S3Q12 as fixed at the cartridge/documentation level with post-fix all-persona proof passed.
- Treat S3Q15 as fixed at the cartridge/documentation level with post-fix all-persona proof passed.
- Treat S3Q17 as fixed at the cartridge/documentation level with post-fix all-persona proof passed.
- Treat S3Q20 as fixed at the cartridge/documentation level with post-fix all-persona proof passed.
- The original `critical` and `high` items from the saved Sec 3 English batch have targeted post-fix proofs. Remaining work is medium-priority tutoring efficiency unless a release gate is explicitly approved.
- Use existing saved reports first to identify the next likely `high` item, then spend on a full rerun only when it answers a necessary proof question and has explicit current-context approval.
- Keep token/API spend controlled: use saved reports and local deterministic checks before paid reruns.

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
- `student-engine/report.js`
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
- tracked KPI table
- findings
- recommended actions
- MAESTRO flow actions
- question priority
- likely root cause
- per-persona interaction details
- bug/report candidate
- before/after proof requirement

Forbidden:

- changing source files automatically
- marking a bug fixed without rerunning the same scenario
- replacing human math or French review

## KPIs

Release-level objective:

- completion rate at least 90 percent across selected cartridge/persona matrix
- concept mastery equal to 100 percent across selected cartridge/persona matrix
- zero pre-mastery leakage hits
- zero critical findings
- zero runtime provider errors
- zero fail verdicts
- stale-turn ratio at or below 30 percent
- max stale streak below 3
- concepts per turn at least 0.4
- turns to completion no more than about 2 times concept count
- tutor question ratio at least 45 percent
- locale issues equal 0 for reviewed locales

Single-cartridge objective:

- all configured personas complete the cartridge
- all concepts reach `LIT`
- leakage hits equal 0
- `fail` verdicts equal 0
- every `review` verdict has documented findings or accepted-risk rationale

KPI tracking contract:

- `student-engine/report.js` is the canonical KPI aggregator for saved simulator JSON.
- Each KPI row must include current value, target, status, and required flow action.
- `fail` status blocks release or baseline claims unless the scenario is explicitly excluded.
- `review` status creates flow-improvement work: shorter paths, fewer repeated hints, clearer graph/source guidance, or better concept granularity.
- KPI values must be updated from evidence, not manually edited into docs.
- A flow improvement is valid only if it preserves source correctness, concept dependency logic, locale behavior, and leakage safety.

## Bug Backfeed Process

Every meaningful simulator learning must become one of:

- a documented bug in `docs/debug/`
- a planning item in `docs/planning/`
- a focused cartridge/server/UI change with before/after proof
- an accepted risk with rationale

Process:

1. Run a baseline scenario.
2. Save the report when evidence is needed.
3. Convert the saved JSON with `student-engine/report.js`.
4. Read the KPI table before choosing the next task.
5. Convert `fail` and important `review` findings into a bug candidate.
6. Identify likely root cause: cartridge, concept graph, prompt, server guardrail, provider, locale, or UI.
7. Apply the smallest source-first fix.
8. Rerun the same scenario.
9. Mark fixed only if the rerun improves the KPI without introducing leakage or regressions.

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
2. Define bug-file drafting schema for promoted report findings.
3. Define baseline summary schema for cartridge/persona/provider matrices.
4. Define acceptance thresholds per release type: single cartridge, provider/runtime change, full release.
5. Define local fallback acceptance after representative Ollama quality probes exist.
6. Define trend history format for KPI changes across accepted baselines.

### Design

1. Keep `student-engine/` as the canonical implementation.
2. Extend the learning report into optional `docs/debug/` bug-file drafting after the bug schema is stable.
3. Add a baseline comparison command that compares current KPI rows to the last accepted baseline.
4. Add run-matrix presets:
   - focused cartridge: core personas, one cartridge
   - robustness probe: expanded personas and repeated trials on one cartridge
   - failure-mode probe: messy notation, misconception recovery, and answer-fishing pressure on one cartridge
   - provider smoke: one representative cartridge per level
   - release matrix: core personas across all release cartridges
   - stress matrix: opt-in core + extended + failure-mode persona audit
   - locale probe: reviewed French cartridges only
5. Add Ollama/local-fallback quality proof once representative local probes are understood.

### Task

1. Preserve the current S3Q01 proof summary in `docs/debug/`.
2. Use `student-engine/report.js` after every saved batch before deciding what to fix.
3. Add report-to-bug extraction after saved report schema is stable.
4. Use KPI `fail` rows before medium-priority flow tuning.
5. Use the existing saved Sec 3 English batch report to identify the next likely `critical` or `high` learning-report item.
6. Rerun the full Sec 3 English batch only after the next root-cause target is clear, or when release proof requires fresh evidence.
7. Run a focused baseline on representative Sec 3 and Sec 4 cartridges.
8. Include S4Q07 in future release-quality baselines; its source conflict was resolved on 2026-06-18 by changing the inequality to `≥ 1`.
9. Expand local Ollama probes before claiming local fallback readiness.
10. Run French KPI tests only after human review updates `fr_complete:true`.

## What Comes Next

Nearest useful work:

1. Inspect remaining KPI `review` rows and medium-priority items one by one from saved reports.
2. Spend on a fresh full-bank batch only for an explicit release or cluster gate with current-context cost approval.
3. Convert any meaningful finding into a tracked `docs/debug/` issue when it requires a source or behavior change.
4. Rerun the targeted question after each fix.
5. Add `student-engine/report-bugs.js` or equivalent only if manual bug promotion becomes repetitive.
6. Add `student-engine/baseline/` or another intentional baseline location only after the schema is agreed.
7. Run focused test matrix:
   - `s3q01` statistics
   - one geometry SVG cartridge
   - one formula-mode cartridge
   - one Sec 4 long-response cartridge
8. Document every `fail` and meaningful `review` finding.
9. Fix only root causes with source-first patches.
10. Rerun the same scenarios and keep before/after evidence.

Later work:

1. Add local Ollama quality verification and cloud-failure-to-local-fallback tests.
2. Add trend reports across runs.
3. Add French simulation once French review is complete enough to make locale findings meaningful.
4. Add a release matrix gate only after runtime cost and concurrency limits are controlled.

## Build Operator Workflow (draft — NOT adopted)

> **Status**: draft — NOT adopted (pilot before any enforcement in `AGENTS.md`, `docs/agent/`, or `.github/skills/maestro-v6/SKILL.md`)
>
> **Verification path**: same proof stack as shipped development — `maestro-v6` phases, `node student-engine/run.js`, `student-engine/report.js`, `node scripts/i18n/audit.js`, saved reports in `docs/debug/`

### Question this section answers

How should a coding agent **build or fix** MAESTRO (cartridges, server, UI, docs) without multi-agent ceremony, token waste, or drift from the requester's purpose — while reusing the four-role **test** system above only for proof, not as a build swarm?

### Decision: WRITE-ONE

One writer per request. Sequential MAESTRO work (source-first cartridge edits, leakage checks, simulator proof) does not benefit from parallel build agents; research and MAESTRO's own audit phases already serialize the work.

```text
Request
  → rule router (regex / path / keyword — no LLM)
  → [if ambiguous only: slim TriageAgent — JSON intent, entities, ambiguities]
  → single operator (AGENTS.md + maestro-v6 Phases 0–6)
  → script proof (run.js, report.js, i18n/release audits as applicable)
  → [optional: clean-context review pass on the diff only]
  → learn (docs/debug > skill pitfalls > Elefante search optional)
```

| Layer | Role | Notes |
|---|---|---|
| Rule router | Deterministic | Maps obvious requests (`fix S3Q12 leakage`, `bump patch`, `translate batch`) without an LLM call. |
| TriageAgent | Optional (~20–30% of requests) | JSON shape like `UnderstandAgent`: `intent`, `entities`, `ambiguities`, `financial_constraints` replaced with MAESTRO intents (`cartridge_fix`, `simulator_proof`, `i18n_batch`, `release`, `doc_routing`). Ask one clarifying question when `ambiguities` is non-empty. |
| Single operator | One writer | Loads `.github/skills/maestro-v6/SKILL.md` for how; does not spawn sub-builders. |
| Script proof | Deterministic | KPI and leakage claims require saved simulator output or explicit gate commands — same contract as the Learning agent above. |
| Review | Optional | Second pass with fresh context on the diff only; not a standing daily orchestrator. |
| Learn | After verified fix | Write `docs/debug/` or append planning only when proof exists. |

### Boundary: test swarm vs build workflow

| | Test swarm (above) | Build workflow (this section) |
|---|---|---|
| Purpose | Evaluate MAESTRO tutoring quality | Change MAESTRO source or behavior |
| Tutor under test | Real `server.js` API | N/A — operator edits repo |
| Agent count | Four roles (partially implemented) | One operator |
| Proof | `student-engine/` saved reports | Same reports + maestro-v6 audits |
| Auto-fix | Forbidden by design | Human/agent applies smallest source-first patch |

The Orchestrator / Optimizer and Learning roles are **proof and reporting**, not a panel that edits cartridges in parallel.

### Anti-drift status block

The operator keeps a short in-thread block (about eight lines), refreshed when scope shifts:

```text
PURPOSE: <why the requester cares — outcome, not activity>
FOCUS:   <single measurable target for this session>
TASK:    <exact next action>
PROOF:   <command or saved report that will close the task>
OUT:     <explicit non-goals for this session>
```

If `TASK` diverges from `PURPOSE`, stop and re-triage. Purpose is not the same as task.

### Elefante (optional recall)

- **Not authority.** On conflict, repo docs win: `docs/README.md` → `maestro-v6/SKILL.md` → `CHANGELOG.md` → `AGENTS.md`.
- **Build-only recall:** search before repeating a solved mistake; write a lesson only after verified proof.
- **Workflow must work with Elefante down** — no hard dependency on MCP memory for routing or proof.

### Non-goals (rejected patterns)

- Multi-agent **build** swarm (planner + implementer + reviewer + …) for routine cartridge or server work.
- Standing master orchestrator with daily KPI gates independent of a concrete request.
- Tiered ceremony (T0–T3) on every change.
- Elefante as routing or proof authority.
- TriageAgent / UnderstandAgent on every message.
- LLM-based student personas as a substitute for `student-engine/` when claiming release proof.

### Acceptance (pilot only)

Adopt this build workflow only if a pilot shows:

- lower token spend vs multi-agent attempts on the same cartridge-fix tasks;
- no increase in leakage or i18n regressions vs single-operator baseline;
- anti-drift block reduces scope creep without adding process overhead.

Until then, shipped build rules remain `AGENTS.md` and `maestro-v6/SKILL.md` only.

### Residual risk (build workflow)

- Stale Elefante memory can contradict current cartridges — always verify against repo proof.
- TriageAgent JSON can over-classify ambiguous requests and delay obvious fixes.
- Optional review pass can duplicate maestro-v6 Phase 6 if not scoped to the diff only.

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
- Local fallback quality is not proven by installation alone; representative Ollama probes must pass learning-flow KPIs and visible-output artifact checks before local fallback is treated as release-ready.
