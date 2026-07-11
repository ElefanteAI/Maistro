# Local Worktree Audit - 2026-06-08

## Status

**Frozen historical audit — 2026-06-08.** This records a point-in-time local worktree snapshot after the documentation/provider cleanup pass. It is not current project truth. For live gate status, branch, and tutor auth, read `docs/README.md` § "Current project status" and `docs/debug/sec4-english-simulator-baseline-2026-06-10.md` § "Current Status - Read First".

## Constraints

- `origin/main` is the official baseline.
- Do not commit mixed local work as-is.
- Preserve useful ideas only after routing them through canonical docs or focused code patches.
- Do not preserve stale file paths just because the content may be useful.
- Every candidate change needs its own verification.

## Facts

- Main repo is on `main` at commit `ab6d782`; differences are uncommitted local working-tree changes.
- `tmp/Maistro` was a full secondary clone/worktree at the same commit. Its useful evidence was audited, promoted where appropriate, and then removed as a temporary leftover.
- Main worktree now has the audit cleanup package, a pre-existing `public/index.html` UI patch, and final testing-platform fixes found by the DeepSeek-backed student run.
- `.env.example` is repaired and aligned with `data/providers/llm.json`.
- `.gitignore` currently ignores MAESTRO install/launch status files.
- Retired flat docs, retired root files, and S4Q03 placeholder SVG comments were removed from the main worktree.
- Removed local temporary leftovers: `tmp/`, `.venv/`, root `__pycache__/`, `student-engine/results/`, `data/images/sec3/V6.1/`, and `.DS_Store` files.
- Intentionally retained ignored local resources: `.env`, `node_modules/`, source-original documents under `Documentation/`, and source-reference images under `Output_Maestro/`.

## Final Classification

### Keep / ship as the docs-provider cleanup package

These files form one coherent audit cleanup: current source counts, DeepSeek Flash-only guardrails, provider docs, routed planning docs, and agent/source-path repair.

- `.env.example`
- `.github/skills/maestro-v6/SKILL.md`
- `AGENTS.md`
- `CHANGELOG.md`
- `README.md`
- `data/providers/llm.json`
- `docs/agent/agent-prompt.md`
- `docs/debug/README.md`
- `docs/debug/s3q01-simulator-feedback-2026-06-08.md` (currently untracked)
- `docs/debug/s4q07-source-conflict-2026-06-04.md` (currently untracked)
- `docs/developer/README.md`
- `docs/developer/version-history.md`
- `docs/planning/README.md`
- `docs/planning/i18n-bilingual-en-fr.md`
- `docs/planning/release-versioning-adoption.md`
- `docs/planning/runtime-resilience-ui-v2.md` (currently untracked)
- `docs/planning/student-simulation-agent-system.md` (currently untracked)
- `docs/technical/architecture.md`
- `docs/technical/cartridges.md`
- `docs/user/installation.md`
- `scripts/i18n/README.md`
- `scripts/i18n/translate.js`
- `server.js`
- `docs/developer/local-worktree-audit-2026-06-08.md` (currently untracked)
- `docs/planning/fr-review-report-2026-06-07.md` (currently untracked)
- `docs/planning/survey-fr-reviewer-2026-06-07.md` (currently untracked)

### Keep / ship as a separate UI package

- `public/index.html`

Reason: it is a real UI/layout patch, not just documentation/provider cleanup. It now passes full representative UI coverage on desktop and mobile: diagram questions, formula-mode questions, dollar-delimited algebra, currency dollars, tutor view, locale switching, and chat fallback. Keep it as a separate UI package rather than hiding it inside a docs/provider audit commit.

### Keep / ship as a separate testing-platform package

- `student-engine/evaluator.js`
- `student-engine/run.js`
- `student-engine/simulator.js`
- `data/cartridges/sec3/s3q01_statistics_distribution.json`
- `server.js`
- `docs/technical/architecture.md`
- `docs/developer/student-simulator.md`
- `docs/debug/s3q01-simulator-feedback-2026-06-08.md`
- `docs/planning/student-simulation-agent-system.md`
- `docs/agent/agent-prompt.md`
- `CHANGELOG.md`
- `docs/developer/version-history.md`

Reason: the existing simulator now produces an automatic deterministic survey for each run, synthetic student profiles can be run through xAI, DeepSeek Flash, or Ollama, the survey findings now match stored metrics, S3Q01 range detection is stricter, and server-side pre-mastery leakage redaction has live proof. This is testing-platform/runtime behavior and should be reviewed separately from provider docs and UI changes.

### Do not ship from current worktree

No current dirty path is classified as do-not-ship after the cleanup pass. Retired flat docs, retired root files, and S4Q03 placeholder SVG comments are already absent from `git status`.

### Removed temporary leftovers

These were local artifacts only and should not be recreated as project source:

- `tmp/`
- `.venv/`
- `__pycache__/`
- `student-engine/results/`
- `data/images/sec3/V6.1/`
- `.DS_Store` files

The useful ideas from `tmp/Maistro` are now represented by root documentation, mainly `docs/debug/s4q07-source-conflict-2026-06-04.md` and `docs/planning/runtime-resilience-ui-v2.md`.

## Main Worktree Findings

| Area | Current finding | Risk | Action |
|---|---|---|---|
| Provider config | Direct DeepSeek is pinned to `deepseek-v4-flash`; thinking/reasoning knobs were removed from user-facing config. | Low after live API and runtime smoke tests. | Keep with provider/docs package. |
| Runtime leakage guard | Visible tutor text is redacted against cartridge leakage phrases and final-answer option references before all concepts are lit. | Low after targeted S3Q01 API probe and simulator proof. | Keep with runtime/testing package. |
| S3Q01 concept detection | Range/final-answer evidence no longer lights from `range` inside "interquartile range". | Low after targeted state probe. | Keep with runtime/testing package. |
| Student simulator | Synthetic student providers now include DeepSeek Flash; survey findings read snake_case metrics correctly. | Low after final all-persona S3Q01 run. | Keep with testing-platform package. |
| Git hygiene | `.gitignore` has installer/launcher status ignores. | Low. | Keep as-is; no current edit to commit. |
| UI patch | `public/index.html` has 200+ changed lines from a pre-existing local UI/layout patch. | Medium: design change is larger than the docs/provider cleanup. | Keep as a separate UI package; representative desktop/mobile coverage now passes. |
| Math rendering | `$...$` inline KaTeX support is restored while escaped and currency-style dollar signs are protected as literal text. | Low after targeted checks on S3Q02 algebra and S3Q17 currency. | Keep the literal-dollar protection with the UI patch. |
| Formula-mode cleanup | Formula-mode questions now clear stale SVG markup from `#diagram-stage` when the diagram card is hidden. | Low after representative coverage on S3Q02, S3Q03, and S4Q27. | Keep with UI package. |
| Stale docs | Retired flat docs and `docs/dev/*` were removed from the worktree. | Low after maintained-doc link check. | Do not recreate retired paths. |
| Retired root files | Root `SKILL.md`, `SKILL2.md`, `install.ps1`, and `start.ps1` were removed. | Low. | Keep canonical rules in `AGENTS.md` and `.github/skills/maestro-v6/SKILL.md`. |
| French review docs | `fr-review-report` and `survey-fr-reviewer` are routed from `docs/planning/README.md` and corrected to current provenance/review state. | Low if kept as draft planning docs. | Keep with planning docs package. |
| S4Q03 SVG placeholders | Placeholder SVG comments were removed; active cartridge has `diagram: null`. | Low. | Keep removed unless a real no-diagram marker convention is introduced. |
| S4Q07 debug evidence | Source conflict note is now routed from `docs/debug/README.md`; active cartridge remains unchanged pending source decision. | Low as documentation evidence. | Keep debug note; do not change cartridge answer semantics yet. |
| S4Q07 orphan diagrams | `s4q07.svg` and `s4q07_quadratic_inequality.svg` were unreferenced while the active cartridge has `diagram: null`. | Low after reference scan. | Keep removed. |

## Pre-Cleanup tmp/Maistro Findings

| Area | Finding | Risk | Action |
|---|---|---|---|
| S4Q07 source conflict | Strict `> 1` excludes endpoints, but source answer `B` appears to use closed endpoints. | Real content conflict. | Debug note promoted to root; do not merge cartridge as-is. |
| S4Q07 cartridge patch | Patch teaches corrected strict-inequality math while preserving `final_answer: "B"`. | Confusing student path. | Quarantine until source decision. |
| S4Q07 diagram deletion | Deletes two unreferenced S4Q07 SVG files while the active cartridge has `diagram: null`. | Low after reference scan. | Promoted to root cleanup. |
| Server math matching | Adds compact math matching for spaces, unicode signs, `>=`, `<=`. | Useful, but may create false positives. | Future spec captured in `docs/planning/runtime-resilience-ui-v2.md`; implement separately with tests. |
| Local fallback response | If a concept lights, fallback tutor acknowledges progress and gives next focus. | Good behavior idea; needs simulator/local fallback test. | Future spec captured in `docs/planning/runtime-resilience-ui-v2.md`; implement separately with tests. |
| V2 UI mockup | `mockups/maistro-ui-v2-draft.html` records a denser one-screen workspace. | Valuable design idea, not production proof. | Future spec captured in `docs/planning/runtime-resilience-ui-v2.md`; do not preserve mockup unless explicitly accepted. |
| V2 live UI patch | `public/index.html` in `tmp/Maistro` adds a larger override-style layout. | Too large and unverified in this worktree. | Do not merge live patch as-is. |
| MC option layout | Adds compact option-card behavior for multiple choice. | Useful, but can hide long problem text. | Test on long MC cartridges before extraction. |
| UI step labels | Adds `step_understand`, `step_work`, `step_conclude` to EN/FR UI catalogs. | Static labels may not match concept graph. | Keep only with verified UI feature. |
| Reconciliation docs | Adds runbook/PRD for local-vs-GitHub cleanup. | Redundant after this root audit and planning docs. | Removed with `tmp/`; do not recreate unless a reusable workflow is explicitly adopted. |
| Student simulator | `student-engine/run.js`, `simulator.js`, and `personas.js` are identical to the main worktree. | No hidden simulator implementation to recover from tmp. | Use main worktree simulator as canonical. |
| Simulator result logs | Contains three saved French runs for S4Q07/S4Q26. They all failed before behavioral proof due placeholder xAI credentials or connection errors. | Not valid evidence of tutor quality. | Treat as ignored runtime artifacts. |
| Runtime artifacts | Contains `.env`, `node_modules`, `.DS_Store`, and old result files. | Secret/runtime noise; not documentation truth. | Removed with `tmp/`; do not copy into main worktree. |

## Future Ideas

Future runtime fallback and V2 UI ideas are specified in `docs/planning/runtime-resilience-ui-v2.md`. This audit stays limited to classification of the current worktree and pre-cleanup `tmp/Maistro` evidence.

## Do Not Reintroduce

- Temporary comparison worktrees under `tmp/`.
- Unrouted mockups or reconciliation docs from removed temporary worktrees.
- S4Q07 cartridge edits that preserve answer `B` while teaching that `B` conflicts with the strict inequality.
- Live V2 `public/index.html` overrides copied from temporary worktrees.
- Any regenerated retired flat docs or retired root launcher/skill files.

## Required Next Splits

1. Docs/provider package: keep the DeepSeek guardrails, corrected counts, routed French review docs, and planning-doc corrections together.
2. UI package: keep `public/index.html` separate from docs/provider cleanup, but it is covered by representative browser tests.
3. S4Q07 source decision: resolve the inequality/answer conflict before changing cartridge data.
4. Server fallback package: extract compact math matching and local fallback acknowledgement from `tmp/Maistro` only with targeted tests.
5. Runtime resilience package: ensure online LLM failure can use verified local Ollama before keyword fallback.
6. Design package: preserve V2 workspace ideas as mockups before any live UI merge.

## Verification Completed In This Pass

- `node scripts/release/bump_version.js --check`
- `node scripts/i18n/audit.js --strict`
- `node scripts/i18n/audit_ui.js`
- `node --check server.js`
- `node --check student-engine/run.js`
- `node --check student-engine/simulator.js`
- `node --check student-engine/evaluator.js`
- Maintained Markdown local-link check
- Desktop and mobile browser smoke tests for current `public/index.html`
- Representative UI coverage for S3Q01, S3Q02, S3Q03, S3Q17, S4Q17, and S4Q27 on desktop and mobile
- Targeted browser check for S3Q02 `$...$` algebra and S3Q17 currency dollars
- Direct DeepSeek API smoke with `deepseek-v4-flash`
- MAESTRO runtime smoke with `mode: deepseek`
- Targeted S3Q01 DeepSeek API probe: no pre-mastery `range is 10` leakage, range concept remains BLOCKED after IQR-only message, and final answer lights only after answer choice evidence
- Final committed simulator proof summary: `docs/debug/s3q01-simulator-feedback-2026-06-08.md` (3 personas, DeepSeek synthetic students, DeepSeek MAESTRO server, all completed 6/6 concepts; leakage hits 0)

## Unknowns

- Whether S4Q07 source should change the inequality, the answer, or the options.
- Whether compact math matching creates false positives.
- Whether the V2 mockup should become a tracked design artifact.
- Local Ollama fallback could not be proven on this machine because the `ollama` binary is not installed; xAI key in `.env` was rejected by the provider during smoke testing.
