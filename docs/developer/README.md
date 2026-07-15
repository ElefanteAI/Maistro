# Developer Runbooks

> **Question answered:** Which executable maintenance runbook owns my development operation?

This folder contains materials for developers building and maintaining MAESTRO. Not required for installation or use.

---

## Contents

| File | Description |
|---|---|
| [../development/current-work.md](../development/current-work.md) | Sole active engineering priority, accepted evidence, and resume point |
| [student-simulator.md](student-simulator.md) | Automated student simulation runner, personas, and validation workflow |
| [french-review.md](french-review.md) | Human Quebec-French review and evidence registration |
| [windows-pristine-validation.md](windows-pristine-validation.md) | Fresh Windows machine and VM validation runbook |
| [../archive/](../archive/) | Frozen audits, incident narratives, and superseded simulator evidence |
| [../generated/](../generated/) | Generated evidence manifests; never current project truth |
| [../../CHANGELOG.md](../../CHANGELOG.md) | Release history |

---

## Development protocol

The canonical development rules, cartridge authoring protocol, SVG standards, and lessons learned are in **[.github/skills/maestro-v6/SKILL.md](../../.github/skills/maestro-v6/SKILL.md)**.

That file is the sole agent execution protocol. Retired prompts and historical runbooks live in `docs/archive/`.

## Workspace Hygiene

- Canonical repo: `ElefanteAI/Maistro`; canonical checkout folder: `Maistro`.
- Do not use a sibling folder named `Maestro` as project truth. That spelling is not the canonical repository name.
- If a similarly named local folder appears, verify whether it is a Git repo with `git -C <path> rev-parse --show-toplevel`, compare any files against `Maistro`, promote only verified useful changes through normal patches, then remove the stray folder.
