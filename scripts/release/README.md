# Release Scripts

Owns MAESTRO version propagation and release checks. Historical adoption rationale is archived; this runbook and the scripts are current authority.

## The three scripts

| Script | Purpose |
|---|---|
| `advise_version.js` | Recommend the next bump from the staged diff. Default mode prints; `--check X.Y.Z` validates the choice + CHANGELOG entry. |
| `bump_version.js` | Propagate a chosen version to every declared target. `--check` verifies no drift. |
| `render_release_notes.js` | Extract one CHANGELOG section to a markdown file; tag CI also rejects non-empty Unreleased notes. |

## Source of truth

`package.json#version`. Everything else propagates from there.

## Targets

Declared in `version-targets.json`:

- `package.json` (canonical + description string)
- `package-lock.json` (root `version` and `packages.""`)
- `install.py` (`VERSION = "X.Y.Z"` constant)
- `start.py` (`VERSION = "X.Y.Z"` constant)

Optional (gated by `--include-cartridges`):

- `data/cartridges/sec*/s*q*.json` `cartridge_version` field — bumped only on schema changes.

## Release order

```
stage → advise_version → write CHANGELOG entry → advise_version --check X.Y.Z
       → bump_version X.Y.Z → bump_version --check
       → git commit -m "chore(release): vX.Y.Z" → git tag -a vX.Y.Z
       → git push origin HEAD → git push origin vX.Y.Z
```

Never `git push --tags`. Always push only the intended tag.

## CHANGELOG dialect

Headings use em-dash (`—`) between version and date, matching existing entries. The parser also accepts hyphen (`-`). Both work; pick em-dash for new entries to match history.

## Main and pull-request checks

The cartridge/compiler, i18n, and version workflows run on every pull request and every direct push to `main`. This keeps the sole maintained branch observable even when no development branch is used. A failed push check does not undo the pushed commit, so do not tag from a red `main` revision.

## Release on tag

`.github/workflows/release.yml` runs the deterministic aggregate plus `npm run gate:production:en`, checks the tag/version match, requires the `Unreleased` changelog section to be empty, renders release notes, and creates the GitHub Release.

The desktop model evidence named by `data/benchmarks/local-model-candidates.json` must be committed under `data/benchmarks/release-evidence/`. Exploratory artifacts under `student-engine/results/` remain ignored. Before committing a replacement artifact, run the fixed corpus from a clean runtime revision, update the manifest with its exact path, SHA-256, runtime/corpus hashes, interaction count, fallback rate, and p95 latency, then run `npm run gate:production:en`. A response-neutral runtime-hash change may instead use the documented clean-checkout `--reuse-artifact ... --reassess-only` path; the original full artifact must remain tracked so the production gate can verify the no-inference provenance chain. The gate rejects missing or mismatched raw evidence.

## Locale gates

- `npm run gate:production:en` is the active production gate. It requires bank-wide L0-L2 evidence, a current-runtime Gemma 3n E2B raw desktop artifact and matching manifest, zero current L3/L4 failures, strict bilingual data shape, localized UI shape, and version consistency.
- `npm run gate:certifications` is an exhaustive L0-L4 diagnostic gate. It is intentionally not run on every English tag because shared runtime changes would otherwise force a low-signal 188-run stochastic sweep.
- `npm run gate:production:fr` is parked. When French production is reactivated, it additionally requires exhaustive behavioral certification and qualified human French review.
