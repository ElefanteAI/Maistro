# Agent

Trigger-loaded protocols and prompts that automated agents (Copilot, hermes-agent, Claude Code) load on demand. Not browse-first reading material.

## Authority

Each entry declares its own authority. The live development skill is `.github/skills/maestro-v6/SKILL.md` — that file is authoritative for "how to make a change to MAESTRO."

## Loading model

Trigger-first: an agent loads this only when a condition fires (a development task, a translation pass, a release).

## Current entries

| File | When loaded |
|---|---|
| [agent-prompt.md](agent-prompt.md) | AI development agent system prompt — loaded when working on MAESTRO codebase |

## Related (outside this folder)

| Surface | Purpose |
|---|---|
| [MAESTRO development skill](../../.github/skills/maestro-v6/SKILL.md) | Copilot-loaded development skill — full build/debug/release rules |
| [Current work](../development/current-work.md) | Sole active priority and resume context |
| `~/.hermes/skills/elefante/github-release-versioning/SKILL.md` | Release governance protocol |
| `~/.hermes/skills/elefante/documentation-strategy/SKILL.md` | Documentation routing protocol |
| `~/.hermes/skills/elefante/bilingual-i18n/SKILL.md` | EN/FR translation protocol |

## Adding an agent entry

Required shape:

1. **Trigger / load condition** — when does the agent load this? Be specific.
2. **Diagnostic question** — what one question does this protocol answer?
3. **Constraint** — what action does it constrain? (Agent protocols shape action; they do not explain.)
4. **Token budget** — keep it short enough to load cheaply. If it grows past ~500 lines, split.

Do not paste narrative documentation here. If the content is browse-first or explanatory, it belongs in `docs/technical/` or `docs/developer/`.
Do not create per-question continuation protocols. Update [current-work.md](../development/current-work.md) instead.
