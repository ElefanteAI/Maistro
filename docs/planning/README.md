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
| [runtime-resilience-ui-v2.md](runtime-resilience-ui-v2.md) | Future runtime fallback and V2 UI ideas using Spec > Design > Task |
| [student-simulation-agent-system.md](student-simulation-agent-system.md) | Four-agent simulation and learning loop; draft WRITE-ONE build-operator workflow (not adopted) |
| [fr-review-report-2026-06-07.md](fr-review-report-2026-06-07.md) | Human-review briefing for draft French cartridge translations |
| [survey-fr-reviewer-2026-06-07.md](survey-fr-reviewer-2026-06-07.md) | Quebec-French reviewer questionnaire for cartridge translation review |
| [tutoring-insights-research-2026-06-20.md](tutoring-insights-research-2026-06-20.md) | Deep research: Tutor View, session analytics, Hydro alignment, gap map (adopted-with-implementation) |
| [tutoring-insights-co-pilot-prd.md](tutoring-insights-co-pilot-prd.md) | Adopted Tutor View and co-pilot design; current engineering status is owned by [current-work.md](../development/current-work.md) |
| [student-session-coherence.md](student-session-coherence.md) | **Architectural foundation (adopted 2026-06-24):** 13 agents, 16 desync points, simulator gap — multi-agent forensic pass |
| [session-orchestrator-spec.md](session-orchestrator-spec.md) | **Implementation spec (adopted 2026-06-24):** TurnBundle, phase machine, split LLM, feature flags, S1–S9 refactor |
| [production-overhaul-2026-06-24.md](production-overhaul-2026-06-24.md) | **Production rollout:** Ollama test / DeepSeek prod, gates, Sec3+Sec4 UX overhaul |
| [student-experience-enhancements-prd.md](student-experience-enhancements-prd.md) | **Next phase (adopted 2026-06-24):** student plane — laws as bundle constraints; evidence S3Q05 live session |

## Changing planning documentation

Update an existing owner whenever possible. A new planning file requires the approval and routing policy in [docs/README.md](../README.md).

For an approved new owner, use the template:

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
