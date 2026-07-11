# MAESTRO Documentation Map

> **Question answered:** Which single document owns the answer I need?
> **Primary consumer:** Humans and agents routing into MAESTRO documentation
> **Loading model:** route-first; choose one lane and load only the named owner
> **Authority:** Sole documentation placement and retrieval map

MAESTRO documentation has two non-overlapping lanes:

1. **Product documentation** explains how to install, use, integrate, and understand shipped behavior.
2. **Development documentation** explains what is being changed, why, how it is tested, and what remains blocked.

Do not use development history to infer shipped behavior. Do not place active development status in product documentation.

## Mandatory agent route

Agents always begin at [AGENTS.md](../AGENTS.md), then follow one route below. The active priority and resume point is [development/current-work.md](development/current-work.md). Dated audits, incident transcripts, and generated manifests are never default context.

## Product lane

| Need | Canonical owner |
|---|---|---|---|
| Product overview and quick start | [README.md](../README.md) |
| Installation, configuration, and troubleshooting | [user/installation.md](user/installation.md) |
| Windows first run | [user/windows-first-run.md](user/windows-first-run.md) |
| Shipped tutoring architecture and concept engine | [technical/architecture.md](technical/architecture.md) |
| REST API and tutor authentication | [technical/api.md](technical/api.md) |
| Cartridge schema and source references | [technical/cartridges.md](technical/cartridges.md) |
| LLM-primary delivery details | [technical/llm-primary-delivery.md](technical/llm-primary-delivery.md) |

## Development lane

| Need | Canonical owner |
|---|---|
| Active priority, status, and resume context | [development/current-work.md](development/current-work.md) |
| Engineering rules and source-first workflow | [.github skill](../.github/skills/maestro-v6/SKILL.md) |
| Simulator commands and interpretation | [developer/student-simulator.md](developer/student-simulator.md) |
| Release/version history | [developer/version-history.md](developer/version-history.md) |
| Future product intent and adopted design decisions | [planning/README.md](planning/README.md) |
| Current pedagogy design | [planning/math-state-tutoring-architecture.md](planning/math-state-tutoring-architecture.md) |
| Session coherence diagnosis | [planning/student-session-coherence.md](planning/student-session-coherence.md) |
| Reusable tutoring failure classes | [debug/delivery-failure-classes.md](debug/delivery-failure-classes.md) |
| Historical or generated evidence | Load only from `archive/` or `generated/` for a named question |

## Retrieval rules

1. Read [AGENTS.md](../AGENTS.md) first for repository work.
2. Read one route owner, not an entire folder.
3. Product facts come only from `README.md`, `docs/user/`, and `docs/technical/`.
4. Active development status comes only from [development/current-work.md](development/current-work.md).
5. Planning explains intent; it cannot override shipped product contracts.
6. Debug knowledge explains reusable failure classes; incident history is evidence, not current truth.
7. `archive/` and `generated/` are excluded from default agent context.

## Documentation change policy

Do not create a new documentation file by default. Update the existing owner above.

A new file requires all of the following:

1. Explicit user approval
2. No existing owner for the question
3. Declared type, authority, owner, verification path, and supersession relationship
4. A route added here in the same change

Active current-state files are mutable snapshots. Replace stale status; Git preserves history. Append-only narration belongs in archived evidence, not active documentation.
