# Planning

PRDs, design runway, and adoption records. This surface holds **future intent and decisions**, not shipped operational contracts. Once a PRD is fully shipped and stops describing in-flight work, its decisions migrate to `docs/technical/` (for behavior contracts) or stay here as historical adoption records.

## Authority

Planning docs are authoritative for the **why** behind a design choice. They are **not** authoritative for shipped behavior — that lives in `docs/technical/`.

## Loading model

Browse-first (humans planning or onboarding). Not loaded by agents at runtime.

## Current entries

| File | Topic |
|---|---|
| [documentation-strategy.md](documentation-strategy.md) | Adopted strategy for the audience × lifecycle docs split |
| [release-versioning-adoption.md](release-versioning-adoption.md) | Adoption of the `github-release-versioning` skill (scripts, CI, immutability) |
| [i18n-bilingual-en-fr.md](i18n-bilingual-en-fr.md) | Bilingual EN/FR rollout — schema, server, UI, tooling, phasing |

## Adding a planning doc

Use the template:

```markdown
> **Status**: <draft | adopted | shipped — date>
> **Audience**: <who reads this>
> **Loading model**: browse-first / route-first / trigger-first / proof-first
> **Verification path**: <how to verify the decision held>

## Question this PRD answers
## Decision
## Authority
## Migration state (if applicable)
## Non-goals
## Acceptance
## Residual risk
```
