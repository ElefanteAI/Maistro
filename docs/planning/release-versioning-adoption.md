# Release-Versioning Adoption Plan

> **Status**: Adopted — scripts and CI are present; factual audit corrections applied 2026-06-08. Authority: this PRD is the adoption record; the skill at `~/.hermes/skills/elefante/github-release-versioning/SKILL.md` is the authoritative process.
>
> **Audience**: release manager, maintainer, CI author.
>
> **Loading model**: browse-first (humans), trigger-first (when running `advise_version` / `bump_version`).
>
> **Verification path**: `scripts/release/bump_version.js --check` must exit 0.

## Question this PRD answers

How does MAESTRO enforce solid, scalable, consistent, logical, auditable releases now that the repo has multiple version-bearing files (`package.json`, `package-lock.json`, `install.py`, `start.py`, package metadata, and 47 optional cartridge version fields)?

## Decision

Adopt the `github-release-versioning` skill verbatim. Concretely:

1. **Source of truth**: `package.json` `version` field.
2. **Propagation targets** (declared in `scripts/release/version-targets.json`):
   - `package.json` (canonical)
   - `package-lock.json` (`version` and `packages.""`)
   - `install.py` (`MAESTRO_VERSION` constant)
   - `start.py` (`MAESTRO_VERSION` constant)
   - `package.json` description banner
   - **Per-cartridge** `cartridge_version` field — bumped en masse when a cartridge schema change ships, **not** for app-only releases. The script exposes `--include-cartridges` (off by default).
3. **Release gate**: `CHANGELOG.md` must contain `## [X.Y.Z] — YYYY-MM-DD` before tagging. The current changelog uses em-dash `—`; the regex accepts both `-` and `—` for backward compatibility, but new entries use `—`.
4. **Release order** (fixed):
   ```
   stage → advise_version → write CHANGELOG entry → advise_version --check X.Y.Z
   → bump_version X.Y.Z → bump_version --check
   → git commit -m "chore(release): vX.Y.Z" → git tag -a vX.Y.Z → push branch + tag
   ```
5. **Tags are immutable**. Once `vX.Y.Z` is pushed, never rewrite. Fix mistakes with a higher patch.
6. **CI**: `bump_version --check` runs on every PR; `render_release_notes` runs on tag push and creates the GitHub Release.

## Scripts

| Script | Path | Purpose |
|---|---|---|
| `advise_version` | `scripts/release/advise_version.js` | Recommend next bump from staged diff |
| `bump_version` | `scripts/release/bump_version.js` | Propagate version to all targets + drift check |
| `render_release_notes` | `scripts/release/render_release_notes.js` | Extract a single CHANGELOG section |

All three are Node ESM modules so they run with the same toolchain as the app (no extra runtime).

## CHANGELOG dialect

The existing CHANGELOG uses em-dash `—` between version and date. New entries use `—` to match the active repo rule. The parser accepts both `—` and `-` for backward compatibility. The CI gate does not retroactively rewrite entries — the changelog is an immutable historical record.

## Migration state

- The CHANGELOG already exists and is well-maintained.
- Release scripts exist under `scripts/release/`; release and version-check workflows exist under `.github/workflows/`.
- `cartridge_version` is currently `"6.1.0"` on all 47 cartridges; `package.json` is `6.5.1`. The cartridge version reflects schema, not app build. **Do not retroactively bump cartridges.** The next cartridge bump requires a real schema change and `--include-cartridges`.

## Non-goals

- Rewriting historical CHANGELOG entries.
- Auto-publishing to npm or any registry. MAESTRO is a hosted application, not a published package.
- Generating CHANGELOG entries from commits — entries are still written by humans because the audit value is the human framing.

## Acceptance

- `scripts/release/bump_version.js --check` exits 0 against the current tree.
- `.github/workflows/release.yml` runs on tag push and produces a GitHub Release.
- `.github/workflows/version-check.yml` runs on PR and blocks drift.
- A first dry-run release (e.g. `6.5.2`) walks the full ordered sequence end-to-end.

## Residual risk

- 47 cartridges × `cartridge_version` is a propagation surface. Default behavior is to **not** bump cartridges on app-only releases. The script must refuse to bump cartridges silently — `--include-cartridges` is required.
- The em-dash dialect could mask a future bug in the parser if a contributor pastes a smart-quote or other unicode dash. The parser logs every accepted variant.
