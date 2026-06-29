# MAESTRO Documentation Map

> **Question answered:** Where is the authoritative doc for any MAESTRO question (agent or human)?
> **Primary consumer:** Agents and developers needing the map.
> **Loading model:** browse-first (read the index).
> **Authority + Verify:** This file is authoritative for placement. Cross-ref to SKILL.md for rules, README.md for overview, architecture.md/cartridges.md for current structural evidence (shared-lib detectors: hasProportionSetupEvidence, snapshotBlockedStepTurn etc; declarative specs primary). Run guards for static health.

This index is the **route-first surface** for MAESTRO documentation. It does not contain protocol or specification text — it routes the reader (or agent) to the smallest sufficient surface for their current need.

The strategy that produced this layout: [docs/planning/documentation-strategy.md](planning/documentation-strategy.md) (skill: `elefante/documentation-strategy`).

## Authority statement

This index is **advisory** for navigation and **authoritative** for the surface model below. When two documents disagree on placement or ownership, this map wins — open a planning entry to revise the map rather than letting a competing convention emerge silently.

## Surface model (audience × lifecycle)

| Surface | Primary consumer | Loading model | Job |
|---|---|---|---|
| [README.md](../README.md) | Any entrant | route-first | Door, scope, first routing |
| [docs/README.md](README.md) (this file) | Human reader | browse-first | Global map of documentation surfaces |
| [docs/user/](user/) | User / operator | browse-first | Task guidance for using and installing the system |
| [docs/developer/](developer/) | Builder / debugger | browse-first | Build, debug, simulator, process guidance |
| [docs/technical/](technical/) | Developer / maintainer | browse-first / route-first | Behavior contracts (architecture, API, cartridge format) |
| [docs/planning/](planning/) | Planner / designer | browse-first | PRDs, future intent, design runway |
| [docs/debug/](debug/) | Debugger / maintainer | proof-first | Failure classes, post-mortems, validation routines |
| [docs/agent/](agent/) | Loaded agent / human reading agent prompts | trigger-first | Prompts and protocols loaded by automated agents |
| [.github/skills/maestro-v6/](../.github/skills/maestro-v6/) | Loaded agent (Copilot) | trigger-first | Build/debug rules for the live development agent |

## Where things live

| If you want to... | Go to |
|---|---|
| Install MAESTRO | [user/installation.md](user/installation.md) |
| Run on Windows for the first time | [user/windows-first-run.md](user/windows-first-run.md) |
| Validate the installer on a fresh Windows VM | [debug/windows-pristine-validation.md](debug/windows-pristine-validation.md) |
| Understand the Socratic engine and concept tracker | [technical/architecture.md](technical/architecture.md) |
| LLM-primary student delivery (Llama + anti-drift prompt) | [technical/llm-primary-delivery.md](technical/llm-primary-delivery.md) |
| **P0: cartridge guides LLM, LLM teaches** | [planning/math-state-tutoring-architecture.md](planning/math-state-tutoring-architecture.md) |
| See the cartridge schema and the 47-question bank | [technical/cartridges.md](technical/cartridges.md) |
| Find the original exam/source documents for cartridge audits | [technical/cartridges.md#source-document-reference](technical/cartridges.md#source-document-reference) |
| Use the REST API | [technical/api.md](technical/api.md) |
| Run automated student simulations | [developer/student-simulator.md](developer/student-simulator.md) |
| See the development version history | [developer/version-history.md](developer/version-history.md) |
| **Bank-wide delivery failures (47 cartridges)** | [debug/bank-wide-delivery-failure-classes-2026-06-25.md](debug/bank-wide-delivery-failure-classes-2026-06-25.md) |
| **Live exemplar sessions (acceptance test)** | [debug/live-student-incident-registry-2026-06-25.md](debug/live-student-incident-registry-2026-06-25.md) |
| Read the AI development agent system prompt | [agent/agent-prompt.md](agent/agent-prompt.md) |
| See the EN/FR bilingual rollout plan | [planning/i18n-bilingual-en-fr.md](planning/i18n-bilingual-en-fr.md) |
| See the release-versioning adoption plan | [planning/release-versioning-adoption.md](planning/release-versioning-adoption.md) |
| See the documentation strategy itself | [planning/documentation-strategy.md](planning/documentation-strategy.md) |
| Tutoring insights / Tutor View / co-pilot gap research (6.6.1) | [planning/tutoring-insights-research-2026-06-20.md](planning/tutoring-insights-research-2026-06-20.md) |
| Tutoring insights co-pilot PRD — Phase A-F implementation | [planning/tutoring-insights-co-pilot-prd.md](planning/tutoring-insights-co-pilot-prd.md) |
| **Student session coherence (architecture)** — why the live log exposes split subsystems | [planning/student-session-coherence.md](planning/student-session-coherence.md) |
| **Student experience enhancements (next phase)** — TurnBundle constraints, math guards, input UX | [planning/student-experience-enhancements-prd.md](planning/student-experience-enhancements-prd.md) |
| Sec 4 feasible gates GREEN (static/launch/idle), full 81/81 external sim-time blocker | [debug/sec4-english-simulator-baseline-2026-06-10.md](debug/sec4-english-simulator-baseline-2026-06-10.md) — read **Current Status - Read First** (no 81/81, stop full runs) |
| Sec 4 open cartridges only (0/27) | [debug/sec4-english-open-questions-registry.md](debug/sec4-english-open-questions-registry.md) — refresh with generator |
| Log every simulator test run | [debug/sec4-test-run-log.md](debug/sec4-test-run-log.md) — refresh with generator |

## Live student quality (2026-06-25) — read first for tutoring UX

**Status: RED on delivery plane — all 47 cartridges.** S3Q05 and S4Q17 are **exemplar sessions** where bank-wide failure classes surfaced; fixes must not be S4Q17-only. Simulator/keyword greens are insufficient (`idle-loop` fails **s3q05**, **s4q09**).

| Doc | Role |
|-----|------|
| **[planning/bank-wide-delivery-swarm-plan-2026-06-25.md](planning/bank-wide-delivery-swarm-plan-2026-06-25.md)** | **EXECUTION PLAN** — 5-agent swarm, 23-PR DAG, 7 sprints, all 47 questions |
| **[debug/bank-wide-delivery-failure-classes-2026-06-25.md](debug/bank-wide-delivery-failure-classes-2026-06-25.md)** | **PRIMARY** — FC-01–FC-10, 47-cartridge scope, scalable P0 roadmap |
| [debug/live-student-incident-registry-2026-06-25.md](debug/live-student-incident-registry-2026-06-25.md) | Exemplar index — INC-001 `s3q05`, INC-002/003 `s4q17` (instances only) |
| [debug/s3q05-live-ux-postmortem-2026-06-24.md](debug/s3q05-live-ux-postmortem-2026-06-24.md) | INC-001 detail |
| [debug/s4q17-live-student-failure-multi-agent-2026-06-25.md](debug/s4q17-live-student-failure-multi-agent-2026-06-25.md) | INC-002 + INC-003 forensic |

---

## Current project status (2026-06-27)

- **Version:** 6.6.1 · branch `codex/local-first-ollama-tutor-contract`
- **Partner showroom gate:** `./scripts/showroom-gate.sh` — run before partner meetings; handoff `docs/planning/partner-pilot-handoff.md`
- **Tutor co-pilot (Phase A–F) + tutor API auth:** shipped
- **Sec 3 English:** hard gate green (`60/60`, `366/366`); flagship `s3q05` coherence + live replay safety green
- **Sec 4 feasible gates GREEN (maintainer):** static guards, student launch 47/47, idle breadth 6/6 (with MAESTRO_URL=3199); server on 3199 OK; simulator student plane + fallback. Full 81/81 + 27/27 externally blocked by sim time/volume (Ollama slow, repeated 300s timeouts, no passing artifact). Stop on full runs. See [debug/sec4-english-simulator-baseline-2026-06-10.md](debug/sec4-english-simulator-baseline-2026-06-10.md) § "Current Status - Read First". Registry 0/27.
- **French:** shape-clean, `fr_complete:false` on all 47 cartridges — bilingual release blocked
- **Authoritative Sec 4 status doc:** [debug/sec4-english-simulator-baseline-2026-06-10.md](debug/sec4-english-simulator-baseline-2026-06-10.md) § "Current Status - Read First"
- **S4Q17 source authority (CRITICAL):** [debug/s4q17-source-booklet-authority-2026-06-25.md](debug/s4q17-source-booklet-authority-2026-06-25.md) — official booklet Q17, angle pairing, height method
- **S4Q17 lazy investigation log:** [debug/s4q17-lazy-root-cause-log.md](debug/s4q17-lazy-root-cause-log.md)

## Migration state

This restructure is **observed current state** as of 2026-05-07. The previous flat `docs/` layout has been retired. CHANGELOG entries from before that date still reference the old paths — those entries are historical record and are intentionally not rewritten (per release-versioning invariant: tags and changelog entries are immutable).

The dated `debug/macos-install-audit-2026-03-30.md` keeps its original path references because it is a frozen-in-time audit of the pre-restructure layout.

## How to add a doc

Before creating a new file, check the protocol in [planning/documentation-strategy.md](planning/documentation-strategy.md):

1. State the exact question the doc answers.
2. Identify the consumer.
3. Identify the loading model.
4. Place by lifecycle (table above).
5. Declare authority.
6. Attach proof (verification path).

If an existing surface already owns the question, **add to it** instead of creating a sibling.
