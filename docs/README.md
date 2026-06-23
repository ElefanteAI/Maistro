# MAESTRO Documentation Map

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
| See the cartridge schema and the 47-question bank | [technical/cartridges.md](technical/cartridges.md) |
| Find the original exam/source documents for cartridge audits | [technical/cartridges.md#source-document-reference](technical/cartridges.md#source-document-reference) |
| Use the REST API | [technical/api.md](technical/api.md) |
| Run automated student simulations | [developer/student-simulator.md](developer/student-simulator.md) |
| See the development version history | [developer/version-history.md](developer/version-history.md) |
| Read the AI development agent system prompt | [agent/agent-prompt.md](agent/agent-prompt.md) |
| See the EN/FR bilingual rollout plan | [planning/i18n-bilingual-en-fr.md](planning/i18n-bilingual-en-fr.md) |
| See the release-versioning adoption plan | [planning/release-versioning-adoption.md](planning/release-versioning-adoption.md) |
| See the documentation strategy itself | [planning/documentation-strategy.md](planning/documentation-strategy.md) |
| Tutoring insights / Tutor View / co-pilot gap research (6.6.1) | [planning/tutoring-insights-research-2026-06-20.md](planning/tutoring-insights-research-2026-06-20.md) |
| Tutoring insights co-pilot PRD — Phase A-F implementation | [planning/tutoring-insights-co-pilot-prd.md](planning/tutoring-insights-co-pilot-prd.md) |
| Sec 4 English simulator status and release gate | [debug/sec4-english-simulator-baseline-2026-06-10.md](debug/sec4-english-simulator-baseline-2026-06-10.md) — read **Current Status - Read First** |

## Current project status (2026-06-23)

- **Version:** 6.6.1 · branch `codex/local-first-ollama-tutor-contract`
- **Tutor co-pilot (Phase A–F) + tutor API auth:** shipped (`b848ebf` + earlier insights commits)
- **Sec 3 English:** hard gate green (`60/60`, `366/366`)
- **Sec 4 English bank-wide:** latest **saved** full gate **RED** — `sim_batch_sec4_en_2026-06-22T13-50-59.json` (`79/81`, `517/525`, `1` fail); bank-wide GREEN still needs one post-fix `81/81` full gate with explicit approval (~3M tokens)
- **Sec 4 problematic-slice hammer (6×5):** **GREEN** (2026-06-23) — all six hard slices `5/5` at full concept mastery; proof bundle in [debug/sec4-english-simulator-baseline-2026-06-10.md](debug/sec4-english-simulator-baseline-2026-06-10.md) § "Current Status - Read First"
- **French:** shape-clean, `fr_complete:false` on all 47 cartridges — bilingual release blocked
- **Authoritative Sec 4 status doc:** [debug/sec4-english-simulator-baseline-2026-06-10.md](debug/sec4-english-simulator-baseline-2026-06-10.md) § "Current Status - Read First"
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
