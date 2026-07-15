# Product Roadmap

> **Question answered:** Which accepted future outcomes are not active work yet?
> **Authority:** Sole non-active future-work owner
> **Current work:** [current-work.md](current-work.md)

This file contains outcomes, not implementation diaries. An item moves to `current-work.md` only when selected for execution. Completed behavior moves to `docs/technical/`; rejected or superseded design material moves to `docs/archive/`.

## Release completion

- Obtain current-runtime behavioral evidence required by the certification registry.
- Complete human Quebec-French review using the hash-bound review workflow.
- Publish only after both release gates pass.

## Runtime resilience and interface

- Evaluate provider health and recovery UX through explicit specifications and browser/API acceptance criteria.
- Keep student, coach, and developer response planes isolated.
- Add UI work only when it has a measurable learner or operator outcome and regression coverage.

## Simulation and learning system

- Keep MAESTRO itself as the tutor under test; never substitute a standalone simulated tutor.
- Expand orchestration/reporting only when it reduces manual diagnosis or exposes a shared failure class.
- Preserve provider cost controls, runtime identity, immutable artifacts, and concurrency limits.
- Make LLM semantic interpretation advisory: mathematical verification and every concept-graph transition remain server-authorized, while the model is limited to bounded interpretation and language generation.
- Before changing the recommended local tutor model, benchmark DeepSeek-R1-Distill-Qwen-1.5B, Qwen3.5-2B, and Gemma 3n E2B on the same MAESTRO-native bilingual tutoring corpus. Policy compliance and leakage are hard gates; device performance is evaluated only after correctness.

## Product boundaries

- No LMS, gradebook, parent portal, or unsupervised-teacher-replacement claims without a separately accepted product decision.
- French release claims require human review, not structural shape checks alone.
- New tutoring capabilities must remain cartridge-driven and question-ID agnostic.

Detailed historical proposals, research, pilot scopes, handoffs, and superseded architecture specifications are preserved under `docs/archive/planning/` and are not implementation authority.
