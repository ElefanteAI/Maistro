# Sec4 S4Q18 Continuation Protocol (2026-07-10)

Question answered: How should the next agent continue S4Q18 work without losing context or entering low-yield loops?
Primary consumer: Trigger-loaded development agent
Loading model: trigger-first
Authority: Continuation behavior contract for this incident scope

## Trigger condition

Load this protocol when all are true:

1. Working on Sec4 S4Q18 quality or gate stability
2. Recent context includes partial fixes but KPI still red
3. User asks for handoff, continuation, or no-loop execution

## Non-negotiable constraints

1. Do not run blind patch loops.
2. Do not claim progress from one bug fix if core KPI remains red.
3. Do not skip architecture docs before editing guard/enforcement logic.
4. Do not produce verbose status dumps; use compact diff-only updates.

## Read order (must follow)

1. [docs/debug/sec4-s4q18-handoff-2026-07-10.md](../debug/sec4-s4q18-handoff-2026-07-10.md)
2. [docs/planning/student-session-coherence.md](../planning/student-session-coherence.md)
3. [docs/debug/sec4-open-slices-investigation-log.md](../debug/sec4-open-slices-investigation-log.md)
4. [docs/debug/sec4-test-run-log.md](../debug/sec4-test-run-log.md)

## Mandatory pre-edit declaration

Write one sentence before code edits:

- Invariant: before-mastery closure language is disallowed and must be redirected to active concept progression.

If this sentence is not written, do not edit code.

## Execution sequence

1. Identify one owner path for invariant enforcement.
2. Implement one structural change only.
3. Add or update contract tests for premature closure rejection.
4. Run cheap gates.
5. Run targeted production hammer for normal x s4q18 with 5 trials.
6. Refresh run manifest.
7. Update handoff and investigation docs with KPI delta.

## Stop-loop policy

1. If two consecutive cycles show no KPI improvement, stop symptom patching.
2. Escalate to architecture invariant redesign or ask user for decision on scope shift.

## High-signal token protocol

Use this report shape exactly:

- KPI delta: completion X/Y -> A/B; survey pass X/Y -> A/B
- Failure signature: concept or guard code only
- Change: one sentence
- Proof: one or two artifact paths
- Decision: continue / stop-loop / escalate

Additional limits:

1. No long transcript excerpts unless user asks.
2. No repeated historical summaries in each update.
3. Every claim must map to a concrete file or artifact.
4. Keep updates append-only and date-stamped.

## Evidence anchor artifact

- student-engine/results/sim_s4q18_en_normal_x5_2026-07-10T13-33-55.json
