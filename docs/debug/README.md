# Debug

Failure runbooks, post-mortems, and validation routines. This surface is **proof-first** — entries route quickly to verification (a script, a test, a manual check), not to narrative explanation.

## Authority

Debug docs are authoritative for **how to verify a known failure class is fixed**. They are not authoritative for shipped behavior (that lives in `docs/technical/`).

## Loading model

Proof-first: a failure or verifier points here as the next step. Also browse-first when a maintainer is investigating a recurring class.

## Current entries

| File | Class |
|---|---|
| [windows-pristine-validation.md](windows-pristine-validation.md) | Installer validation runbook for fresh Windows machines / VMs |
| [macos-install-audit-2026-03-30.md](macos-install-audit-2026-03-30.md) | Frozen audit (paths predate the docs restructure; do not rewrite) |
| [s4q07-source-conflict-2026-06-04.md](s4q07-source-conflict-2026-06-04.md) | Cartridge source/math conflict for strict quadratic inequality endpoints |
| [s3q01-simulator-feedback-2026-06-08.md](s3q01-simulator-feedback-2026-06-08.md) | Simulator-discovered leakage and concept-detection feedback for S3Q01 |

## Adding a debug entry

Required shape:

1. **Trigger** — when does this entry get loaded? (e.g. installer fails on a fresh Win11 box; cartridge load returns 500; cartridge schema audit fails)
2. **Diagnostic question** — what one question does this entry answer?
3. **Reproduction** — minimum steps to reproduce.
4. **Verification** — the script/test/check that confirms the fix.
5. **Reusable lesson** — if this is a class, name it.

Frozen-in-time entries (audits with a date in their filename) keep their original references and are never rewritten. New audits cite the current path layout.
