# Runtime Resilience And UI V2

> **Status**: draft
>
> **Audience**: maintainer, release manager, AI coding agent
>
> **Loading model**: browse-first
>
> **Verification path**: API health probes, targeted student simulator runs, and desktop/mobile browser checks

## Question this PRD answers

How should the useful ideas found in `tmp/Maistro` become one clean core project without copying experiments wholesale or creating parallel source truth?

## Decision

Future work follows **Spec > Design > Task**. No implementation from `tmp/Maistro` is copied directly into the core project unless its spec is accepted, its design is scoped, and its task verification passes.

An add-on is accepted only when it has all of:

1. an isolated diff with one purpose;
2. a stated measurable benefit;
3. a stated regression risk;
4. a verification path chosen before implementation;
5. passing verification after implementation;
6. no unrelated files or stale documentation bundled with it.

Anything that fails one of those gates is not positive work yet. It is either modified, deferred, or discarded.

## Authority

This document is planning authority for future intent only. Shipped behavior remains in `docs/technical/`, engineering rules remain in `.github/skills/maestro-v6/SKILL.md`, and active workspace triage remains in [current-work.md](../development/current-work.md).

## Implementation Baseline (2026-06-18)

This dated baseline explains the proposal's starting point. It is not active status; use [current-work.md](../development/current-work.md) for current priorities and accepted evidence.

Already in the root project:

- Multi-provider runtime: Ollama, DeepSeek, OpenAI, xAI, and OpenRouter.
- Direct DeepSeek is pinned to `deepseek-v4-flash` with thinking disabled and retained as a development proof provider while local models are benchmarked.
- Cloud providers have a failure counter and can fall back to the keyword-based local tutor path.
- Ollama exists as a selectable local provider.
- Compact math keyword matching and math-like misconception keys are handled through `lib/matching.js`.
- Keyword fallback acknowledges actual concept progress before pointing to the next blocked concept.
- S4Q07 source conflict is resolved in `docs/debug/s4q07-source-conflict-2026-06-04.md` by correcting the inequality to `≥ 1` and proving the core simulator gate.
- Current UI patch has representative desktop/mobile coverage.

Not yet in the root project:

- Cloud-to-Ollama automatic failover.
- V2 one-screen UI implementation.

Blocked:

- None from S4Q07; the source-content decision was made on 2026-06-18.

## Add-on Intake Classification

The current root state is treated as good. New work must improve it measurably and must not add process or code noise.

| Candidate | Classification | Required action |
|---|---|---|
| Compact math keyword matching for spacing, braces, `<=`, `>=`, `≤`, and `≥` | Accept for extraction | Implement as a narrow `server.js` patch with true-positive and false-positive checks, then simulator proof on algebra-heavy cartridges. |
| Misconception matching through `keywordMatch()` | Accept with compact matching | Verify that misconception keys match math variants without loosening ordinary language matching. |
| Local fallback progress acknowledgement | Accept after modification | Add localized copy, pass the `advanceConcepts()` result into fallback reply building, and prove both progress and no-progress paths. |
| Cloud-to-Ollama fallback before keyword fallback | Accept as separate runtime resilience work | Implement only after explicit Ollama readiness probes exist and health responses distinguish cloud, Ollama service, Ollama model, and keyword fallback. |
| V2 one-screen workspace direction | Keep as design direction | Rebuild from the current tested UI in small slices; do not copy the alternate live patch. |
| Compact multiple-choice layout | Accept as a UI slice if proven | Test long multiple-choice cartridges on desktop and mobile before accepting. |
| Static `Understand / Work / Conclude` step strip | Modify or discard | Keep only if it maps to real tutoring state or is clearly decorative and localized. |
| UI i18n labels for the step strip | Conditional | Add only if the verified UI feature uses them. |
| V2 mockup artifact | Conditional | Track only if design review needs it; fix `MAISTRO` to `MAESTRO` first. |
| S4Q07 cartridge patch that teaches the conflict while accepting answer `B` | Discard as production code | Obsolete after the accepted 2026-06-18 source correction to `≥ 1`; do not reintroduce a tutor path that teaches answer `B` as conflicting. |
| Reconciliation docs from an alternate worktree | Do not import as-is | Use existing docs only; update this plan or the existing developer audit if a reusable protocol is adopted. |
| Runtime artifacts, result logs with failed provider setup, `.env`, `node_modules`, `.DS_Store` | Discard | They are not evidence of tutor quality or source truth. |

## Non-goals

- Do not copy `tmp/Maistro/public/index.html` wholesale.
- Do not copy the S4Q07 cartridge patch while it both preserves answer `B` and teaches that `B` conflicts with the strict inequality.
- Do not add UI labels unless the verified UI feature uses them.
- Do not treat simulator result files from `tmp/Maistro` as proof; they failed before behavior was tested.
- Do not bump version or release from planning work.
- Do not create parallel planning or reconciliation docs when this file or the existing local-worktree audit already owns the question.

## Idea 1: Cloud Failure To Ollama

### Spec

When the active online LLM provider fails, MAESTRO should try a verified local Ollama model before dropping to keyword-only `local-fallback`.

Required behavior:

- Health reporting must distinguish configured cloud provider, reachable Ollama service, ready Ollama model, and keyword fallback.
- A local LLM fallback is considered ready only when Ollama is reachable and the configured model is available.
- If cloud fails and Ollama is ready, the tutor should continue through Ollama.
- If both cloud and Ollama fail, the tutor should use keyword-based `local-fallback`.
- The user-facing response must remain Socratic and localized.
- No provider key or secret may be printed in logs or docs.

### Design

Preferred fallback chain:

1. Active cloud provider.
2. Record cloud failure and apply the circuit breaker.
3. Try Ollama using `OLLAMA_BASE_URL` and `OLLAMA_MODEL`.
4. If Ollama succeeds, return a mode that clearly identifies local LLM fallback.
5. If Ollama fails, return keyword-based `local-fallback`.

Installer/launcher future accommodation:

- If cloud mode is configured, still verify that Ollama can run as the emergency local path.
- Ensure the expected model is present, for example `ollama show llama3.1:8b`.
- If missing, pull it with `ollama pull llama3.1:8b` or report a clear setup warning.
- Health checks must not report local LLM readiness when Ollama is unreachable.

### Tasks

1. Add health fields for Ollama service readiness and model readiness.
2. Add a tiny non-secret Ollama readiness probe.
3. Add cloud-failure path: cloud -> Ollama -> keyword fallback.
4. Add API smoke tests for invalid cloud key with Ollama running.
5. Add API smoke tests for invalid cloud key with Ollama unavailable.
6. Run simulator on at least one Sec 3 algebra cartridge and one Sec 4 cartridge in fallback conditions.
7. Update `docs/technical/api.md` and `docs/technical/architecture.md` only after behavior ships.

## Idea 2: Compact Math Matching

### Spec

Math evidence should match when the student writes an equivalent expression with different spacing or common symbols.

Examples that should be considered equivalent for keyword matching:

```text
2x² + 3x - 2 > 0
2x²+3x-2>0
2x^2 + 3x - 2 > 0
```

Required behavior:

- Apply compact matching only to math-like keywords.
- Keep current boundary protections for short keywords.
- Do not make ordinary language keywords looser.
- Do not light dependent concepts before their prerequisites are met.

### Design

Add a helper that normalizes math-like text by:

- lowercasing
- normalizing unicode math signs
- removing whitespace and braces
- comparing only when the keyword contains math symbols, digits, or operators

Use the helper inside `keywordMatch()` and misconception-key matching, not as a global text rewrite.

### Tasks

1. Extract the compact matching idea from `tmp/Maistro/server.js`.
2. Add focused unit or script checks for true positives and false positives.
3. Run `node scripts/i18n/audit.js --strict`.
4. Run simulator proof on algebra-heavy cartridges.
5. Inspect any concept that lights earlier than before.

### Implementation Learning - 2026-06-10

- The useful unit of work was not the alternate `server.js` patch as a blob; it was the matcher rule plus an explicit false-positive gate.
- Moving matching into `lib/matching.js` made the behavior probeable without starting the server.
- Acceptance needed three proof layers: deterministic matcher cases, direct API concept-state probes, and targeted simulator reports.
- Direct API probes were necessary because simulator provider credentials are an external dependency and can fail before tutor behavior is exercised.
- Temporary simulator keys must remain process-only secrets; saved simulator JSON remains ignored runtime evidence, not source.
- Review verdicts with all KPI rows passing are efficiency watch items, not correctness blockers.

## Idea 3: Local Fallback Progress Acknowledgement

### Spec

When keyword-based fallback lights a concept, the tutor should acknowledge progress and point to the next blocked concept instead of replying as if the student is still stuck.

Required behavior:

- Use `{en, fr}` student-facing copy or existing localized helpers.
- Only acknowledge progress when `advanceConcepts()` actually changed state.
- Keep final reflection and completion behavior unchanged.
- Preserve stuck/disengagement escalation when no progress is made.

### Design

Current `advanceConcepts()` already returns whether a concept changed. Pass that result into `buildLocalTutorReply()`.

If progress happened:

1. Confirm the reasoning moved forward.
2. Name the next focus using the localized concept description.
3. Offer the next formula/explanation when available.
4. Ask for the next value, equation, or relationship.

### Tasks

1. Add localized progress acknowledgement copy.
2. Pass `progressed` from `/api/chat` fallback paths into the local reply builder.
3. Verify one no-progress stuck path still escalates normally.
4. Verify one progress path does not produce generic stuck copy.
5. Run targeted simulator proof in local fallback mode.

### Implementation Learning - 2026-06-10

- Health metadata alone does not prove keyword fallback mode; a configured cloud provider can be syntactically available while live auth still fails.
- The deterministic proof should force fallback by switching the running server to an unconfigured cloud provider, assert `mode: local-fallback`, then restore the original provider.
- A progress proof must assert both state and copy: concepts light, the response contains the localized progress acknowledgement, and it does not use stuck/generic fallback copy.
- A no-progress proof must assert the opposite: no concept lights and stuck escalation still appears.
- Locale is part of the behavior, not decoration; the progress path was verified in both English and French.
- Targeted simulator proof completed S3Q02 and S3Q18 under forced keyword fallback with 100% completion, 100% concept mastery, 0 leakage hits, and 0 runtime errors. S3Q18 retained an efficiency review on max stale streak, which is a flow-improvement watch item, not a correctness blocker.

## Idea 4: V2 One-Screen UI

### Spec

The V2 UI direction is a denser one-screen tutoring workspace, not a marketing page and not a wholesale copy of the `tmp/Maistro` patch.

Goals:

- Keep problem, visual context, chat, and concept progress visible with less scrolling.
- Improve multiple-choice scanning.
- Keep tutor work area readable on desktop and mobile.
- Preserve EN/fr UI strings through `data/i18n/ui/{en,fr}.json`.
- Preserve math rendering, currency dollars, formula-mode cleanup, locale switching, and chat behavior already verified in the current UI.

### Design

Use the `tmp/Maistro` mockup only as design input. Rebuild in the root project in small slices:

1. Layout density.
2. Multiple-choice option cards.
3. Progress/focus presentation.
4. Mobile adaptation.

Static step labels such as `Understand`, `Work`, and `Conclude` are not accepted unless they map to real tutoring state or are clearly decorative and localized.

### Tasks

1. Decide whether V2 is a product direction or only a design artifact.
2. If kept as a design artifact, fix the mockup spelling from `MAISTRO` to `MAESTRO` before adding it.
3. If implemented, start from the current tested `public/index.html`, not the tmp patch.
4. Add only the UI i18n keys required by the implemented slice.
5. Run `node scripts/i18n/audit_ui.js`.
6. Browser-test desktop and mobile.
7. Re-run representative cartridges: S3Q01, S3Q02, S3Q03, S3Q17, S4Q17, S4Q27.

## Implementation Order

1. Keep the root worktree clean before starting.
2. Create one branch or worktree per candidate.
3. Implement compact math matching and misconception matching first because they target a known simulator root cause.
4. Add local fallback progress acknowledgement second, after the matching checks exist.
5. Run a Sec 4 simulator baseline before any broad Sec 4 cartridge edits.
6. Keep S4Q07's 2026-06-18 source correction as the accepted authority decision unless a newer source supersedes it.
7. Treat V2 UI as design work only until one narrow UI slice has browser proof.
8. Update technical docs only after behavior ships.

## Acceptance

This plan is ready to implement when:

- Each idea has one accepted spec.
- Each implementation branch touches only its own scope.
- Ollama readiness is treated as a real runtime dependency for online-failure accommodation.
- Simulator proof exists for runtime behavior changes.
- Browser proof exists for UI behavior changes.
- Documentation moves to `docs/technical/` only after behavior ships.

## Residual Risk

- Compact math matching can create false positives if applied too broadly.
- Ollama model availability varies by machine and must be verified, not assumed.
- V2 UI can regress math rendering or mobile layout if implemented as a large override.
- S4Q07 no longer blocks this plan; its remaining risk is ordinary flow-efficiency review, not source-answer correctness.
