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

## Durable project memory

Adapted from [OpenAI's long-horizon task example](https://developers.openai.com/blog/run-long-horizon-tasks-with-codex). The roles below are a repository-specific mapping, not four additional status documents or a replacement task database.

| Example role | Maestro owner | Responsibility |
|---|---|---|
| Prompt.md | [current-work delivery contract](development/current-work.md#delivery-contract) | Stable goal ID, scope, deliverables and done-when boundary; revise only for an explicit user decision. |
| Plan.md | [current-work release milestones](development/current-work.md#release-milestone-map) and existing factory task packets | Dependencies, acceptance and next eligible task; prose shows the release map, packets carry executable details. |
| Implement.md | [engineering execution loop](../.github/skills/maestro-v6/SKILL.md#durable-memory-execution-loop), entered through AGENTS.md | Bounded implementation, validation, review, recovery and continuation. |
| Documentation.md | [resume checkpoint](development/current-work.md#resume-checkpoint), factory events and their linked artifacts | Current result, decisions, evidence, limits and exact next action; history stays in events/Git/archive. |

The existing factory stores structured current task cards in `data/development-factory/project-control.json`. `factory:report` validates references/dependencies/evidence and renders the current-work dashboard; `--task <ID>` exposes each complete card, including original historical cards, and `--history` exposes the immutable execution journal. This data is the structured source for current-work, not a second prose authority. Old evidence retains its candidate/scope; importing it never fabricates a recorded run/review.

This file remains the maintenance policy; it is not the example's live status log. The roadmap holds deferred outcomes only. Keep one active checkpoint, at most 200 lines including the rest of current-work, and use evidence links instead of copied logs.

The resume checkpoint must identify the current task and state, baseline, evidence, decisions, blockers, resources and next action. Use explicit unknown/not-run values. Include the last verified gate and what invalidates reused evidence. Historical imported evidence must retain its original identity and date; importing it does not claim a factory execution occurred.

Current user instructions govern intended scope; observed code/artifacts govern factual status; the factory ledger governs recorded attempts and reviews. If they conflict, record the discrepancy and resolve it at its owner. Never silently change the goal or treat a written plan as evidence of execution.

At each material gate or interruption, update the existing checkpoint and relevant task records. Preserve unresolved decisions with reason and evidence; replace superseded decisions with an explicit reference rather than oscillating between them. Never erase a failure, inflate acceptance, or replay an uncertain external call to make the checkpoint look complete.

Validate with `node scripts/verify-documentation-policy.js --self-test` and `node scripts/verify-documentation-policy.js`. These verify routes, required fields and snapshot structure, not semantic truth, automatic persistence, unattended execution or product acceptance. The execution loop is owned only by the engineering skill.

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
3. Preserve superseded prose in the archive in the same change, with an explicit historical-only route. Do not rewrite archived evidence.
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

## File-level classification and freshness

The workspace audit owns the generated file inventory; this contract owns its interpretation. Every first-party documentation surface must have a purpose, audience, effective authority, current owner, retrieval trigger and verification route. Use the existing [workspace audit](generated/workspace-audit.md) for the file-level index; do not introduce a second active plan.

Classify a file as active contract/procedure, current status, future outcome, source original, navigation-only conversion, generated snapshot, historical evidence, agent configuration, or diagnostic/package material. A path being present or a link resolving does not make its claims current. Archived authority assertions are historical quotes, regardless of their original wording. Generated snapshots need matching identities and must disclose known invalidations before acceptance.

The active current-work snapshot is at most 200 lines. Preserve older checkpoint blocks in an explicitly linked archive; never append historical or superseded task headings underneath the live snapshot. A source conflict overrides an older aggregate clearance. Do not turn registry observations into verified mathematics or production readiness.

The archive index points to every archived Markdown file and states its retrieval purpose and present owner. Index maintenance may change; frozen evidence does not. Generated documents are linked to their generators. Working outputs, packaged copies, diagnostic logs and dependency/runtime trees are not active authorities; inventory their metadata without treating them as instructions or reading private logs by default.

The documentation verifier checks routing, bounded live status and known stale-instruction regressions. It does not prove every documented behavior or certify a release. Semantic corrections need direct code, artifact or source evidence; otherwise record the unresolved discrepancy in current-work and its owning contract.
