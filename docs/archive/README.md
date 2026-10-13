# Documentation Archive

> **Type:** Frozen historical evidence
> **Authority:** None for current product behavior or active engineering status
> **Owner:** Maintainers
> **Loading condition:** A current owner names a specific historical question or artifact
> **Verification:** Compare claims with the referenced artifact, source file, or Git revision

This folder preserves dated audits, incident narratives, simulator investigations, and retired agent handoffs. Files are kept for provenance and may contain obsolete paths, commands, status, or conclusions.

Agents must not load this folder by default. Current product truth lives in `docs/user/` and `docs/technical/`. Current engineering status lives only in [current-work.md](../development/current-work.md).

## Contents

- `agent/`: retired task-specific prompts and continuation protocols
- `adjudications/`: dated source-authority decisions
- `audits/`: frozen repository and installation audits
- `history/`: retired changelogs and long-form version narratives
- `incidents/`: dated incident analyses and superseded handoffs
- `planning/`: superseded proposals, research, rollout plans, and handoffs
- `runbooks/`: retired operational guides preserved with their historical results
- `simulator/`: superseded baselines, feedback, and investigation logs

Archive files are immutable evidence. Correct current owners instead of revising archived narratives.

## File-level retrieval index

Every file below is historical evidence only. The title identifies the historical question; the current owner provides today’s rules/status. Original claims such as “this registry wins” or “system prompt” are quoted historical content, never current authority. Follow a link only for that named historical inquiry. Old broken links inside frozen narratives are not repaired by rewriting history.

| Historical question / artifact | Current owner |
|---|---|
| [Superseded current-work before SDD reconciliation — 2026-10-02](incidents/current-work-before-sdd-2026-10-02.txt) | [docs/development/current-work.md](../development/current-work.md) |
| [S4Q07 Source Conflict Audit - 2026-06-04](adjudications/s4q07-source-conflict-2026-06-04.md) | [docs/technical/cartridges.md](../technical/cartridges.md) |
| [S4Q11 Source-Solution Sign Adjudication](adjudications/s4q11-source-solution-sign-2026-07-10.md) | [docs/technical/cartridges.md](../technical/cartridges.md) |
| [S4Q17 — Source Booklet Authority (CRITICAL)](adjudications/s4q17-source-booklet-authority-2026-06-25.md) | [docs/technical/cartridges.md](../technical/cartridges.md) |
| [S4Q26 Source-Solution Angle Adjudication](adjudications/s4q26-source-solution-angle-2026-07-10.md) | [docs/technical/cartridges.md](../technical/cartridges.md) |
| [Agent](agent/agent-readme-retired.md) | [.github/skills/maestro-v6/SKILL.md](../../.github/skills/maestro-v6/SKILL.md) |
| [MAESTRO V6 — Development Agent System Prompt](agent/maestro-v6-agent-prompt-retired.md) | [.github/skills/maestro-v6/SKILL.md](../../.github/skills/maestro-v6/SKILL.md) |
| [Sec4 S4Q18 Continuation Protocol (2026-07-10)](agent/sec4-s4q18-continuation-protocol-2026-07-10.md) | [.github/skills/maestro-v6/SKILL.md](../../.github/skills/maestro-v6/SKILL.md) |
| [Local Worktree Audit - 2026-06-08](audits/local-worktree-audit-2026-06-08.md) | [docs/developer/README.md](../developer/README.md) |
| [macOS Install Audit - 2026-03-30](audits/macos-install-audit-2026-03-30.md) | [docs/developer/README.md](../developer/README.md) |
| [Version History](history/version-history.md) | [scripts/release/README.md](../../scripts/release/README.md) |
| [Frozen pre-consolidation recovery record — 2026-09-10](incidents/2026-09-10-pre-consolidation-current-work.md) | [docs/development/current-work.md](../development/current-work.md) |
| [Bank-Wide Delivery Failure Classes (2026-06-25)](incidents/bank-wide-delivery-failure-classes-2026-06-25.md) | [docs/development/current-work.md](../development/current-work.md) |
| [Live Student Incident Registry (2026-06-25)](incidents/live-student-incident-registry-2026-06-25.md) | [docs/development/current-work.md](../development/current-work.md) |
| [Delivery checkpoints, entrypoint and pre-memory snapshot through 2026-09-27](incidents/maestro-delivery-checkpoints-through-2026-09-26.md) | [docs/development/current-work.md](../development/current-work.md) |
| [MAESTRO recovery record through 2026-09-20 — frozen history](incidents/maestro-recovery-record-through-2026-09-20.md) | [docs/development/current-work.md](../development/current-work.md) |
| [SEC3 Q1 ConcernCase local verification — 2026-10-13](incidents/sec3-q1-concerncase-2026-10-13.md) | [docs/development/current-work.md](../development/current-work.md) |
| [MAESTRO Massive Pilot Audit](incidents/massive-pilot-audit-2026-06-24T18-14-28Z.md) | [docs/development/current-work.md](../development/current-work.md) |
| [S3Q05 Live Session — UX Postmortem (user-reported chat)](incidents/s3q05-live-ux-postmortem-2026-06-24.md) | [docs/development/current-work.md](../development/current-work.md) |
| [S3Q05 Live Session — Swarm Analysis (Psychology · Socratic · Math · Quebec · Adoption)](incidents/s3q05-swarm-analysis-2026-06-24.md) | [docs/development/current-work.md](../development/current-work.md) |
| [S3Q16 Birdhouse — Cartridge Doc & Test Log (2026-06-24)](incidents/s3q16-birdhouse-2026-06-24.md) | [docs/development/current-work.md](../development/current-work.md) |
| [S4Q17 INC-004 — Evolution, Root Causes, and How to Discover This Class](incidents/s4q17-inc004-evolution-and-discovery-2026-06-25.md) | [docs/development/current-work.md](../development/current-work.md) |
| [S4Q17 Live Student Failure — Multi-Agent Forensic (2026-06-25)](incidents/s4q17-live-student-failure-multi-agent-2026-06-25.md) | [docs/development/current-work.md](../development/current-work.md) |
| [Sec4 S4Q18 Handoff and Loop-Break Contract (2026-07-10)](incidents/sec4-s4q18-handoff-2026-07-10.md) | [docs/development/current-work.md](../development/current-work.md) |
| [Swarm Plan Audit — Codebase vs Documentation (2026-06-25)](incidents/swarm-plan-audit-2026-06-25.md) | [docs/development/current-work.md](../development/current-work.md) |
| [Bank-Wide Delivery Swarm Plan (2026-06-25)](planning/bank-wide-delivery-swarm-plan-2026-06-25.md) | [docs/development/current-work.md](../development/current-work.md) |
| [Documentation Strategy (Adopted)](planning/documentation-strategy.md) | [docs/documentation.md](../documentation.md) |
| [Rapport de Révision — Traduction Française MAESTRO v6.5.1](planning/fr-review-report-2026-06-07.md) | [docs/developer/french-review.md](../developer/french-review.md) |
| [Bilingual EN/FR Rollout (PRD)](planning/i18n-bilingual-en-fr.md) | [docs/developer/french-review.md](../developer/french-review.md) |
| [Cartridge-Guided LLM Tutoring Architecture](planning/math-state-tutoring-architecture.md) | [docs/technical/architecture.md](../technical/architecture.md) |
| [Partner Pilot Handoff — Sec 3 English (supervised)](planning/partner-pilot-handoff.md) | [docs/development/current-work.md](../development/current-work.md) |
| [Production Overhaul — Sec 3 + Sec 4 Student UX](planning/production-overhaul-2026-06-24.md) | [docs/development/current-work.md](../development/current-work.md) |
| [Planning](planning/README.md) | [docs/development/current-work.md](../development/current-work.md) |
| [Release-Versioning Adoption Plan](planning/release-versioning-adoption.md) | [scripts/release/README.md](../../scripts/release/README.md) |
| [Runtime Resilience And UI V2](planning/runtime-resilience-ui-v2.md) | [docs/technical/architecture.md](../technical/architecture.md) |
| [Session Orchestrator — Implementation Specification](planning/session-orchestrator-spec.md) | [docs/technical/architecture.md](../technical/architecture.md) |
| [Student Experience Enhancements PRD (Next Phase)](planning/student-experience-enhancements-prd.md) | [docs/technical/architecture.md](../technical/architecture.md) |
| [Student Session Coherence — Process Architecture Diagnosis](planning/student-session-coherence.md) | [docs/technical/architecture.md](../technical/architecture.md) |
| [Student Simulation Agent System](planning/student-simulation-agent-system.md) | [docs/developer/student-simulator.md](../developer/student-simulator.md) |
| [Formulaire de Révision — Traductions Français Québécois MAESTRO](planning/survey-fr-reviewer-2026-06-07.md) | [docs/developer/french-review.md](../developer/french-review.md) |
| [Tutoring Insights Co-Pilot PRD](planning/tutoring-insights-co-pilot-prd.md) | [docs/technical/architecture.md](../technical/architecture.md) |
| [Tutoring Insights — Deep Research Report](planning/tutoring-insights-research-2026-06-20.md) | [docs/technical/architecture.md](../technical/architecture.md) |
| [v1 Pilot Scope](planning/v1-pilot-scope.md) | [docs/development/current-work.md](../development/current-work.md) |
| [Student Simulator](runbooks/student-simulator-with-history-2026-07-15.md) | [docs/developer/student-simulator.md](../developer/student-simulator.md) |
| [S3Q01 Simulator Feedback - 2026-06-08](simulator/s3q01-simulator-feedback-2026-06-08.md) | [docs/developer/student-simulator.md](../developer/student-simulator.md) |
| [S3Q02 Simulator Feedback - 2026-06-08](simulator/s3q02-simulator-feedback-2026-06-08.md) | [docs/developer/student-simulator.md](../developer/student-simulator.md) |
| [S3Q12 Simulator Feedback - 2026-06-08](simulator/s3q12-simulator-feedback-2026-06-08.md) | [docs/developer/student-simulator.md](../developer/student-simulator.md) |
| [S3Q15 Simulator Feedback - 2026-06-08](simulator/s3q15-simulator-feedback-2026-06-08.md) | [docs/developer/student-simulator.md](../developer/student-simulator.md) |
| [S3Q17 Simulator Feedback - 2026-06-08](simulator/s3q17-simulator-feedback-2026-06-08.md) | [docs/developer/student-simulator.md](../developer/student-simulator.md) |
| [S3Q18 Simulator Feedback - 2026-06-08](simulator/s3q18-simulator-feedback-2026-06-08.md) | [docs/developer/student-simulator.md](../developer/student-simulator.md) |
| [S3Q19 Source Conflict - 2026-06-08](simulator/s3q19-source-conflict-2026-06-08.md) | [docs/technical/cartridges.md](../technical/cartridges.md) |
| [S3Q20 Simulator Feedback - 2026-06-08](simulator/s3q20-simulator-feedback-2026-06-08.md) | [docs/developer/student-simulator.md](../developer/student-simulator.md) |
| [S4Q17 lazy root cause log](simulator/s4q17-lazy-root-cause-log.md) | [docs/developer/student-simulator.md](../developer/student-simulator.md) |
| [Sec 3 English Simulator Feedback - 2026-06-09](simulator/sec3-english-simulator-feedback-2026-06-09.md) | [docs/developer/student-simulator.md](../developer/student-simulator.md) |
| [Sec 4 English Simulator Baseline - 2026-06-10](simulator/sec4-english-simulator-baseline-2026-06-10.md) | [docs/developer/student-simulator.md](../developer/student-simulator.md) |
| [Sec 4 open slices investigation log](simulator/sec4-open-slices-investigation-log.md) | [docs/developer/student-simulator.md](../developer/student-simulator.md) |
| [Sec 4 Tutor and Persona Process Insights - 2026-06-22](simulator/sec4-tutor-persona-process-insights-2026-06-22.md) | [docs/developer/student-simulator.md](../developer/student-simulator.md) |
