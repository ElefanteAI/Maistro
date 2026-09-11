# Documentation Maintenance Contract

> **Question answered:** How is MAESTRO documentation kept findable, current, and non-redundant?
> **Authority:** Canonical documentation lifecycle and maintenance policy
> **Verification:** `npm run verify:docs`

## Active surfaces

| Surface | Only permitted content | Authority |
|---|---|---|
| `docs/README.md` | Retrieval map | Where to look |
| `docs/development/current-work.md` | Current state, priority, blockers, resume point | What is happening now |
| `docs/development/roadmap.md` | Accepted but inactive future outcomes | What may happen later |
| `docs/technical/` | Shipped behavior and interfaces | How the product works |
| `docs/developer/` | Executable maintenance runbooks | How to operate development workflows |
| `docs/user/` | User installation and operation | How users run MAESTRO |
| `docs/debug/` | Reusable failure classes and correction routes | How recurring defects are diagnosed |
| `docs/generated/` | Script-owned derived evidence | What generators currently report |
| `docs/archive/` | Frozen history, research, incidents, old plans, adjudications | Historical evidence only |

There is no active `planning/` or `agent/` documentation surface. Plans easily become disguised status, and agent prompts duplicate executable skills. Future intent belongs in the roadmap; implementation contracts belong in technical docs; agent execution rules belong only in `.github/skills/maestro-v6/SKILL.md`.

## One-question rule

Every active document must answer one distinct question declared near its title. If two files answer the same question, consolidate them. Do not solve overlap with cross-references or competing authority statements.

## Lifecycle

1. Record an accepted future outcome in `development/roadmap.md`.
2. During implementation, keep live state only in `development/current-work.md`.
3. When shipped, update the appropriate technical or developer owner.
4. Move design notes, research, handoffs, dated reports, and superseded specifications to `archive/`.
5. Let Git and `CHANGELOG.md` preserve history; do not maintain a second narrative changelog.

## Agent retrieval

For repository work, an agent loads:

1. `AGENTS.md` and the MAESTRO skill;
2. `docs/development/current-work.md`;
3. exactly one relevant technical contract or developer runbook.

Archive and generated files are loaded only when a current owner names a specific artifact. Folder-wide reading is a routing failure during ordinary development. An explicit workspace audit may inventory metadata across the project, then read only the owners needed to resolve concrete inconsistencies; use the [non-destructive workspace procedure](developer/README.md#workspace-hygiene).

Thin task prompts under `.github/prompts/` are routing entrypoints, not additional installation or agent-policy owners. Mutable endpoints, active model names, readiness and next actions stay in current-work; user guides describe procedures without pretending a past preview is still running. Installed snapshots, derived aliases and archived evidence are not redundant source authorities when their roles are explicit.

## Change protocol

For every code change:

1. Update the shipped contract or runbook if behavior or operation changed.
2. Replace current-work facts derived from regenerated evidence.
3. Archive superseded prose in the same commit.
4. Run `npm run verify:docs`; architecture changes also run `npm run verify:all`.

A new active document requires explicit user approval, a unique question, a route in `docs/README.md`, a verification path, and no existing owner that can absorb it.

## Prohibited patterns

- dated status, incident, handoff, research, survey, or implementation-plan files outside `archive/`;
- current counts outside `current-work.md` or generated evidence when discovery can supply them;
- technical contracts linking to archived design as required reading;
- active docs that point to external local skills or files as repository authority;
- append-only progress narration in active docs;
- generated output edited by hand;
- duplicate agent prompts or duplicate changelogs.
