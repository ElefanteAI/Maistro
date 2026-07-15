# Documentation Strategy (Adopted)

> **Status**: Adopted 2026-05-07. Authority: this file is the live record of which doc strategy MAESTRO follows. The skill text lives in `~/.hermes/skills/elefante/documentation-strategy/SKILL.md`.
>
> **Audience**: planner, doc maintainer, new agent.
>
> **Loading model**: browse-first (humans), route-first (agents asked "where should this go?").
>
> **Verification path**: [docs/README.md](../README.md) routing table + this PRD.

## Question this PRD answers

How should MAESTRO route documentation so the right context reaches the right consumer at the right time, without turning the repository into a monolithic handbook?

## Decision

Documentation is a multi-surface routing system, split on two axes:

1. **Audience** — user, developer, operator, release manager, loaded agent, debugger.
2. **Lifecycle** — vision, planning, shipped contract, debugging, operation.

Surfaces:

| Surface | Job |
|---|---|
| `README.md` | Door, scope, first routing |
| `docs/README.md` | Global map |
| `docs/user/` | Task guidance for using the system |
| `docs/developer/` | Build, debug, process guidance |
| `docs/technical/` | Shipped behavior contracts |
| `docs/planning/` | Future intent, PRDs |
| `docs/debug/` | Failure classes, post-mortems, validation |
| `docs/agent/` | Trigger-loaded executable protocols |
| `.github/skills/maestro-v6/` | Copilot-loaded development skill |

## Authority

- The routing table in [docs/README.md](../README.md) is authoritative for **placement**.
- The skill at `~/.hermes/skills/elefante/documentation-strategy/SKILL.md` is authoritative for **process** (how to add, audit, or evolve docs).
- This PRD is authoritative for the **why** behind the split.

When in conflict: routing table wins for "where does this go." Skill wins for "how do I add it." This PRD wins for "why is it split this way."

## Migration state

| Doc | Old path | New path | Status |
|---|---|---|---|
| Installation | `docs/installation.md` | `docs/user/installation.md` | moved |
| Windows first run | `docs/windows-first-run.md` | `docs/user/windows-first-run.md` | moved |
| Windows pristine validation | `docs/windows-pristine-validation.md` | `docs/debug/windows-pristine-validation.md` | moved |
| Architecture | `docs/architecture.md` | `docs/technical/architecture.md` | moved |
| API | `docs/api.md` | `docs/technical/api.md` | moved |
| Cartridges | `docs/cartridges.md` | `docs/technical/cartridges.md` | moved |
| Student simulator | `docs/student-simulator.md` | `docs/developer/student-simulator.md` | moved |
| Dev README | `docs/dev/README.md` | `docs/developer/README.md` | moved |
| Agent prompt | `docs/dev/agent-prompt.md` | `docs/agent/agent-prompt.md` | moved |
| macOS install audit (dated) | `docs/dev/macos-install-audit-2026-03-30.md` | `docs/debug/macos-install-audit-2026-03-30.md` | moved (internal links not rewritten — frozen audit) |
| Version history | `docs/dev/version-history.md` | `docs/developer/version-history.md` | moved |

CHANGELOG entries before 2026-05-07 reference the old paths. They are not rewritten — the changelog is an immutable historical record per the `github-release-versioning` skill.

## Non-goals

- Becoming a single master handbook.
- Replacing source code or tests.
- Reconciling every CHANGELOG path reference — that record is frozen.

## Acceptance

A new agent must be able to answer, for any important doc, all six questions without guessing:

1. What exact question does this file answer?
2. Who is supposed to read or load it?
3. Under what trigger or navigation path does it get reached?
4. What authority does it hold?
5. How is its truth verified?
6. What neighboring surface should be used instead if the need is different?

## Residual risk

- The `.github/skills/maestro-v6/SKILL.md` carries its own authority/ownership table. That table now points at the new paths but if it falls out of sync with `docs/README.md`, the skill takes precedence for agent action and the routing table takes precedence for human navigation. Keep both in lockstep.
- Some cartridges may carry inline references to docs in the future — none currently do, but a lint pass (`scripts/i18n_audit.js` to be added in the i18n phase) should grep for `docs/` references in cartridges.
