# Debug

Failure runbooks, post-mortems, and validation routines. This surface is **proof-first** — entries route quickly to verification (a script, a test, a manual check), not to narrative explanation.

## Authority

Debug docs are authoritative for **how to verify a known failure class is fixed**. They are not authoritative for shipped behavior (that lives in `docs/technical/`).

**Live student quality:** When debug docs disagree with simulator GREEN or CHANGELOG "Fixed" bullets:

1. **[bank-wide-delivery-failure-classes-2026-06-25.md](bank-wide-delivery-failure-classes-2026-06-25.md)** — authoritative for **what** is broken across **47 cartridges** and scalable fixes (FC-01–FC-10).
2. **[live-student-incident-registry-2026-06-25.md](live-student-incident-registry-2026-06-25.md)** — authoritative for **where** exemplar sessions proved those classes (not S4Q17-only scope).

## Loading model

Proof-first: a failure or verifier points here as the next step. Also browse-first when a maintainer is investigating a recurring class.

## Current entries

| File | Class |
|---|---|
| **[bank-wide-delivery-failure-classes-2026-06-25.md](bank-wide-delivery-failure-classes-2026-06-25.md)** | **PRIMARY** — FC-01–FC-10; 47-cartridge inventory; scalable P0 roadmap; anti-patterns (no per-question patches) |
| **[bank-wide-delivery-swarm-plan-2026-06-25.md](../planning/bank-wide-delivery-swarm-plan-2026-06-25.md)** | **SWARM EXECUTION** — 5 agents (ORCHESTRATOR, PEDAGOGY, EVIDENCE, GUARD, VERIFY); 23-PR DAG; sprint map |
| **[swarm-plan-audit-2026-06-25.md](swarm-plan-audit-2026-06-25.md)** | **AUDIT** — codebase vs swarm/docs; already-shipped table; corrected stale claims |
| **[live-student-incident-registry-2026-06-25.md](live-student-incident-registry-2026-06-25.md)** | Exemplar sessions (INC-001 `s3q05`, INC-002/003/004 `s4q17`); maps incidents → failure classes |
| **[s4q17-inc004-evolution-and-discovery-2026-06-25.md](s4q17-inc004-evolution-and-discovery-2026-06-25.md)** | **INC-004** — how live issues evolve vs INC-003; root-cause stack; notation-matrix discovery methods |
| [windows-pristine-validation.md](windows-pristine-validation.md) | Installer validation runbook for fresh Windows machines / VMs |
| [macos-install-audit-2026-03-30.md](macos-install-audit-2026-03-30.md) | Frozen audit (paths predate the docs restructure; do not rewrite) |
| [s4q07-source-conflict-2026-06-04.md](s4q07-source-conflict-2026-06-04.md) | Resolved S4Q07 source/math conflict for quadratic inequality endpoints |
| [s3q01-simulator-feedback-2026-06-08.md](s3q01-simulator-feedback-2026-06-08.md) | Simulator-discovered leakage and concept-detection feedback for S3Q01 |
| [s3q02-simulator-feedback-2026-06-08.md](s3q02-simulator-feedback-2026-06-08.md) | Simulator-discovered ASCII exponent evidence gap for S3Q02 trinomial multiplication |
| [s3q12-simulator-feedback-2026-06-08.md](s3q12-simulator-feedback-2026-06-08.md) | Simulator-discovered opening evidence gap and over-broad keyword for S3Q12 |
| [s3q15-simulator-feedback-2026-06-08.md](s3q15-simulator-feedback-2026-06-08.md) | Simulator-discovered linear-rule opening evidence gap and over-broad final triggers for S3Q15 |
| [s3q17-simulator-feedback-2026-06-08.md](s3q17-simulator-feedback-2026-06-08.md) | Simulator-discovered opening evidence gap and over-broad progress triggers for S3Q17 |
| [s3q18-simulator-feedback-2026-06-08.md](s3q18-simulator-feedback-2026-06-08.md) | Simulator-discovered opening concept mismatch for S3Q18 algebra work |
| [s3q19-source-conflict-2026-06-08.md](s3q19-source-conflict-2026-06-08.md) | Cartridge source/math conflict discovered by Sec 3 English simulator runs |
| [s3q20-simulator-feedback-2026-06-08.md](s3q20-simulator-feedback-2026-06-08.md) | Simulator-discovered source-diagram wording and exact-radical evidence gaps for S3Q20 |
| [sec3-english-simulator-feedback-2026-06-09.md](sec3-english-simulator-feedback-2026-06-09.md) | Sec 3 English full-batch KPI baseline and targeted post-fix proofs |
| [sec4-english-simulator-baseline-2026-06-10.md](sec4-english-simulator-baseline-2026-06-10.md) | Sec 4 English release gate — **read § "Current Status - Read First"** for authoritative latest saved artifact; remainder is historical proof trail |
| [sec4-english-open-questions-registry.md](sec4-english-open-questions-registry.md) | **Open cartridges only** — per-question batch feedback; stable-green questions listed by ID without per-batch notes (`node scripts/simulator/sec4_open_registry.js --write`) |
| [sec4-open-slices-investigation-log.md](sec4-open-slices-investigation-log.md) | Append-only iterate log for latest-batch failing slices only (read → test → fix → hammer) |
| [sec4-test-run-log.md](sec4-test-run-log.md) | **All simulator runs** — generated manifest of every saved `sim_*.json` artifact (`node scripts/simulator/document_test_runs.js --write`) |
| [s4q17-lazy-root-cause-log.md](s4q17-lazy-root-cause-log.md) | Append-only S4Q17 lazy failure modes, hammer registry, structural fix log (not keyword patches) |
| [s4q17-source-booklet-authority-2026-06-25.md](s4q17-source-booklet-authority-2026-06-25.md) | **CRITICAL** — Official Q17 booklet solution, angle naming (∠ABD vs ∠BAD), sine-law pairing, height method; cartridge alignment + tutor invariants |
| [s4q17-live-student-failure-multi-agent-2026-06-25.md](s4q17-live-student-failure-multi-agent-2026-06-25.md) | **Live** S4Q17 lost-student session — multi-agent forensic; delivery-plane vs simulator; Ollama/DeepSeek/local-fallback truth |
| `scripts/verify-tutor-claim-guard.js` | Bank-wide declarative tutor-output validator smoke (LaTeX, diagram angles, misconceptions, volume-as-SA) |
| `scripts/verify-live-coherence-breadth.js` | **L3 gate** — INC replays (script may use `production`; live student default `local` per [llm-primary-delivery.md](../technical/llm-primary-delivery.md)) |
| `scripts/verify-partner-inc003.js` | **Partner acceptance probe** — INC-003 @ 3/9 warmup, production + `X-Maestro-Test-Insights` headers |
| `scripts/verify-partner-s4q17-student-card.js` | **Partner acceptance probe** — INC-004 student-card natural notation @ 6/9 `finds_bd` |
| [llm-primary-delivery.md](../technical/llm-primary-delivery.md) | **LLM-primary routing** — Llama default, cartridge rare; verify via `check_keyword_matching.js` + live `mode`/`pedagogy_source` on partner UI |
| `scripts/replay/` | Shared replay runner (`lib/replay-runner.js`), FC-03 idle class, INC cart JSON |
| [sec4-tutor-persona-process-insights-2026-06-22.md](sec4-tutor-persona-process-insights-2026-06-22.md) | Sec 4 tutor/persona process notes — **superseded for gate status** by sec4 baseline § "Current Status - Read First" |

## Adding a debug entry

Required shape:

1. **Trigger** — when does this entry get loaded? (e.g. installer fails on a fresh Win11 box; cartridge load returns 500; cartridge schema audit fails)
2. **Diagnostic question** — what one question does this entry answer?
3. **Reproduction** — minimum steps to reproduce.
4. **Verification** — the script/test/check that confirms the fix.
5. **Reusable lesson** — if this is a class, name it.

Frozen-in-time entries (audits with a date in their filename) keep their original references and are never rewritten. New audits cite the current path layout.
