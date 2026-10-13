# MAESTRO — Mandatory Agent Entry Point

> **Question answered:** What must an agent read, verify, and prioritize before changing MAESTRO?
> **Primary consumer:** AI coding assistants (Hermes, Claude Code, Copilot) and humans loading it as context.
> **Loading model:** always-first for every repository task.
> **Authority + Verify:** This is the sole agent entrypoint. The development skill owns engineering rules; `docs/README.md` owns documentation routing; product contracts own shipped behavior; `docs/development/current-work.md` owns active priorities.

If you are an AI coding assistant working on this repository, read this file first. Do not begin with a debug log, dated handoff, generated registry, or historical audit.

## Mandatory startup protocol

1. Verify repository identity and inspect the dirty worktree. Preserve changes you did not make.
2. Classify the task as **product use**, **development**, **release**, **active incident**, or **historical research**.
3. Follow exactly one route from [docs/README.md](docs/README.md).
4. For development, release or active incidents, read the delivery contract, milestone map and resume checkpoint in [docs/development/current-work.md](docs/development/current-work.md) before editing. After a restart or compaction, reconcile that checkpoint with the actual worktree and factory records; do not restart discovery.
5. Load at most one product contract and one development guide or reusable lesson unless evidence forces another read.
6. Never use `docs/archive/` or `docs/generated/` as current truth. Load them only for a named artifact, incident, or historical question.
7. Before editing, state one falsifiable hypothesis, the owning code path, and one focused check.
8. Update the existing owner document. Do not create a documentation file unless the user explicitly approves it and the routing map has no owner for that question.

## Current priority

Read [docs/development/current-work.md](docs/development/current-work.md). This entrypoint intentionally does not duplicate its mutable status, accepted artifacts, diagnosis, stop conditions, or next action.

## What this repo is

See [README.md](README.md) for high-level description. MAESTRO is a live cartridge-driven Socratic tutor for Quebec CST with multi-provider LLM support, a concept dependency graph, and Tutor View co-pilot. Cartridges and levels are discovered dynamically; use [current work](docs/development/current-work.md) and current verifiers for mutable counts and release status.

**Project identity:** the canonical development checkout is `C:\Users\PC-02\Documents\M`; verify it with `git rev-parse --show-toplevel`. The legitimate Windows installation is `%LOCALAPPDATA%/Programs/Maestro` and is a separate deployed snapshot, not a misspelled repository. A folder's spelling never establishes ownership or authorizes deletion. Use the [workspace map](docs/developer/README.md#workspace-hygiene) before comparing similarly named directories.

**Historical release checklists:** preserved in the [pre-classification record](docs/archive/incidents/maestro-delivery-checkpoints-through-2026-09-26.md). They are not startup instructions. Use current-work for the release boundary and the applicable engineering-skill/runbook section for checks.

**Tutor auth:** tutor-only APIs require `MAESTRO_TUTOR_TOKEN` via `X-Maestro-Tutor-Token` or `?tutor_token=`. See `docs/technical/api.md`.

## Authority — read these in this order

1. **[docs/README.md](docs/README.md)** — documentation routing index. Authoritative for "where does this go?"
2. **[.github/skills/maestro-v6/SKILL.md](.github/skills/maestro-v6/SKILL.md)** — live development skill. Authoritative for "how to make a change."
3. **[CHANGELOG.md](CHANGELOG.md)** — historical record. **Immutable** — never rewrite past entries.

## Optional Hermes context

When Hermes is explicitly used, follow the current [simulator](docs/developer/student-simulator.md) or [translation](scripts/i18n/README.md) procedure. External Hermes/Elefante skills and memories may supply referenced background; they do not replace this repository’s engineering rules, authorize provider calls or reactivate historical plans. Do not require unavailable external skills for unrelated repository work.

## Mandatory rules
### Progress guardrail

Every execution cycle must advance a measurable delivery requirement, resolve uncertainty that changes a decision, or demonstrate an external dependency. Repeating status, documentation, or review activity alone is not progress. Each new session reads `docs/development/current-work.md#resume-checkpoint` before acting. If the same blockage repeats without new evidence or a different decision, pause that execution, preserve its source and evidence, checkpoint the work, and hand it to another session or executor; do not keep prompting the blocked executor. Keep the project, frozen sources, accepted proofs, failures, and unrelated dirty changes intact. This instruction is a guardrail, not proof of executor compliance.

These shared invariants apply when the affected surface changes. Use the linked repository runbook for the operation.

1. **All student-facing strings are `{en, fr}` pairs.** Never bare strings on new content. Resolve via `pick()` / `pickArray()` from `lib/i18n.js` before any string interpolation or response serialization.
2. **Locale flows end-to-end.** New endpoints returning cartridge content must call `resolveLocaleFromRequest(req)` and tag responses with `meta.locale_fallback` if `fr` is missing. Silent fallback is forbidden.
3. **CHANGELOG is the release gate.** No version bump without a `## [X.Y.Z] — YYYY-MM-DD` entry. Use em-dash `—`, not hyphen.
4. **One canonical version source.** `package.json#version`. Use `node scripts/release/bump_version.js X.Y.Z` to propagate; never hand-edit version strings in `install.py`, `start.py`, `package-lock.json`, or the package description.
5. **Cartridges are not bumped on app-only releases.** `cartridge_version` requires `--include-cartridges` and is reserved for schema changes.
6. **Tags are immutable.** Once `vX.Y.Z` is pushed, fix mistakes with a higher patch version. Never rewrite a published tag.
7. **Never push `--tags`.** Push only the intended tag with `git push origin vX.Y.Z`.

## Verification — run these before claiming "done"

```bash
node scripts/verify-documentation-policy.js     # authority, routing, active-link integrity
node scripts/release/bump_version.js --check    # version drift
node scripts/i18n/audit.js                      # i18n shape (release: --strict / --release)
```

After any simulator run with `--save`, log it:

```bash
node scripts/simulator/document_test_runs.js --write   # → docs/generated/sec4-test-run-log.md
```

## Where things live (cheat sheet)

| If you want to... | Look at |
|---|---|
| Add a feature requiring a release | [scripts/release/README.md](scripts/release/README.md) |
| Review French cartridges or add locale support | [docs/developer/french-review.md](docs/developer/french-review.md) |
| Place or maintain documentation | [docs/documentation.md](docs/documentation.md) |
| Modify the cartridge schema | [docs/technical/cartridges.md](docs/technical/cartridges.md) |
| Change the Socratic engine | [docs/technical/architecture.md](docs/technical/architecture.md) |
| Add an API endpoint | [docs/technical/api.md](docs/technical/api.md) |
| Run automated student simulations | [docs/developer/student-simulator.md](docs/developer/student-simulator.md) |
| Debug an installer failure | [docs/debug/](docs/debug/) |

## Translation routing

For translation work, use the [i18n procedure](scripts/i18n/README.md) and [French review registration](docs/developer/french-review.md). Review evidence is bound to content hashes; do not manually assert reviewed flags. Current-work decides whether a localization wave is active.

## Don't re-derive

- New resolver / locale prompt prefix / `pick()` helper → read `lib/i18n.js` first.
- DeepSeek policy and allowed models: see canonical details in [.github/skills/maestro-v6/SKILL.md](.github/skills/maestro-v6/SKILL.md).
- New versioning script → add a target to `scripts/release/version-targets.json` instead.
- Rewriting CHANGELOG paths to fix the docs restructure → don't. Add an explanatory note in the new doc.
- New top-level `docs/<area>.md` file → first see if `docs/README.md` already routes the question elsewhere.
