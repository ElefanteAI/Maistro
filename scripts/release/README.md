# Release Scripts

Implements the `github-release-versioning` skill. See [docs/planning/release-versioning-adoption.md](../../docs/planning/release-versioning-adoption.md) for the adoption record.

## The three scripts

| Script | Purpose |
|---|---|
| `advise_version.js` | Recommend the next bump from the staged diff. Default mode prints; `--check X.Y.Z` validates the choice + CHANGELOG entry. |
| `bump_version.js` | Propagate a chosen version to every declared target. `--check` verifies no drift. |
| `render_release_notes.js` | Extract one CHANGELOG section to a markdown file (used by CI to populate the GitHub Release body). |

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

## Drift check on PR

`.github/workflows/version-check.yml` runs `bump_version.js --check` on every PR.

## Release on tag

`.github/workflows/release.yml` runs `render_release_notes.js` on tag push and creates the GitHub Release.
