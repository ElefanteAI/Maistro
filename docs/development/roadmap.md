# Product Roadmap

> **Question answered:** Which accepted future outcomes are not active work yet?
> **Authority:** Sole non-active future-work owner
> **Current work:** [current-work.md](current-work.md)

This file contains outcomes, not implementation diaries. An item moves to `current-work.md` only when selected for execution. Completed behavior moves to `docs/technical/`; rejected or superseded design material moves to `docs/archive/`.

## Later release work

The integrated development factory is active in [current work](current-work.md); Maestro's Windows-English release is its first workload. Their acceptance gates remain separate, and current blockers and execution order belong in current-work.

- Maintain qualified English production evidence as later runtime, model, or cartridge changes are accepted.
- Use focused runtime-bound L3/L4 evidence for changed or suspect cartridges; exhaustive certification remains an optional audit outcome.
- Complete human Quebec-French review only when French production is explicitly reactivated.

## Runtime resilience and interface

- Evaluate provider health and recovery UX through explicit specifications and browser/API acceptance criteria.
- Keep student, coach, and developer response planes isolated.
- Add UI work only when it has a measurable learner or operator outcome and regression coverage.

## Simulation and learning system

- Keep MAESTRO itself as the tutor under test; never substitute a standalone simulated tutor.
- Preserve provider cost controls, runtime identity, immutable artifacts, and concurrency limits.
- Keep future candidate comparisons on the same MAESTRO-native bilingual tutoring corpus. Policy compliance and leakage remain hard gates; do not rerun a green model or the cartridge bank without an identified affected behavior.

## Future portability

- Preserve Gemma 3n E2B as the model-family path toward eventual mobile portability.
- Mobile delivery remains parked until explicitly selected as active work. When reactivated, require native offline Android and iOS evidence; do not infer device readiness from the desktop Ollama pass.

## Product boundaries

- No LMS, gradebook, parent portal, or unsupervised-teacher-replacement claims without a separately accepted product decision.
- French release claims require human review, not structural shape checks alone.
- New tutoring capabilities must remain cartridge-driven and question-ID agnostic.

Detailed historical proposals, research, pilot scopes, handoffs, and superseded architecture specifications are preserved under `docs/archive/planning/` and are not implementation authority.
