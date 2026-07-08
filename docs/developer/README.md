# Development Resources

This folder contains materials for developers building and maintaining MAESTRO. Not required for installation or use.

---

## Contents

| File | Description |
|---|---|
| [version-history.md](version-history.md) | Version history, platform/runtime cleanup log, development milestones |
| [student-simulator.md](student-simulator.md) | Automated student simulation runner, personas, and validation workflow |
| [local-worktree-audit-2026-06-08.md](local-worktree-audit-2026-06-08.md) | Frozen 2026-06-08 worktree audit — not current project truth |
| [../agent/agent-prompt.md](../agent/agent-prompt.md) | System prompt for the MAESTRO V6 AI development agent |

---

## Build Rules & Cartridge Schema

The canonical development rules, cartridge authoring protocol, SVG standards, and lessons learned are in **[.github/skills/maestro-v6/SKILL.md](../../.github/skills/maestro-v6/SKILL.md)**.

That file lives in the standard Copilot skill location so it validates cleanly and remains discoverable by tooling.

## Workspace Hygiene

- Canonical repo: `ElefanteAI/Maistro`; canonical checkout folder: `Maistro`.
- Do not use a sibling folder named `Maestro` as project truth. That spelling is not the canonical repository name.
- If a similarly named local folder appears, verify whether it is a Git repo with `git -C <path> rev-parse --show-toplevel`, compare any files against `Maistro`, promote only verified useful changes through normal patches, then remove the stray folder.
