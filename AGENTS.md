# MAESTRO — Agent Brief

> **Question answered:** What is this repo, current shipped facts, rules for agents, and where to look next?
> **Primary consumer:** AI coding assistants (Hermes, Claude Code, Copilot) and humans loading it as context.
> **Loading model:** trigger-first (loaded in agent context/prompt).
> **Authority + Verify:** This file + cross-refs. See SKILL.md (rules/truth), docs/README.md (map), README.md (overview). Guards: node scripts/check_keyword_matching.js + verify-tutor-claim-guard.js. Evidence: structural (hasProportionSetupEvidence, snapshotBlockedStepTurn).

If you are an AI coding assistant (Hermes, Claude Code, Copilot) working on this repo, read this first. It is the smallest sufficient brief to avoid re-deriving decisions.

## What this repo is

See [README.md](../README.md) for high-level description. Live cartridge-driven Socratic tutor for Quebec CST, 47 JSON cartridges (20 Sec 3 + 27 Sec 4), multi-provider LLM (xAI/DeepSeek/OpenAI/OpenRouter/Ollama), concept dependency graph, Tutor View co-pilot. No database. Phase A–F shipped.

**Repository identity:** the canonical repository and checkout name is `Maistro` (`ElefanteAI/Maistro`). Do not work from, recreate, or trust a sibling typo folder named `Maestro`; verify with `git rev-parse --show-toplevel` before using any similarly named local path.

**Partner showroom (2026-06-24):** `./scripts/showroom-gate.sh` GREEN — supervised pilot demo (s3q05 safety + adversary + 47 launch + coach plane). Handoff: `docs/planning/partner-pilot-handoff.md`.

**Maintainer gates (not partner blockers):** Sec 3 English sim GREEN (`60/60`); Sec 4 English latest saved **full gate** RED (`68/81`, `sim_batch_sec4_en_2026-06-27T20-18-07.json`) — see `docs/debug/sec4-english-simulator-baseline-2026-06-10.md` § "Current Status - Read First". French release-blocked (`fr_complete:false` on all 47).

**MAESTRO v7 release acceptance contract (2026-06-26):** Do not call v7 ready until all conditions are true:

1. Static guards pass: `node scripts/check_keyword_matching.js` and `node scripts/verify-tutor-claim-guard.js`.
2. Every selected Sec 4 gate has a green targeted failing persona, green core personas (`lazy`, `normal`, `challenger`), pass-level evaluation rather than concept completion only, and a saved artifact path recorded.
3. For each fixed failure, the status report records root-cause category, source artifact, exact failing behavior, logic-level fix, positive regression test, negative regression test, verification command, and result.
4. Before release, explicitly check these failure classes: stale active step, repeated completed scaffold, source drift, evidence over-credit (or under-credit of structural setup), missing equivalent-form evidence, wrong final-answer matching, stale pending evidence, legacy advancement conflict, wrong hint depth, and generic fallback loop. Current evidence system uses shared-lib structural detectors (hasProportionSetupEvidence, productFormulaEvidence, solveRelationEvidence, sineLaw* in lib/proportion-evidence.js + concept-evidence.js; snapshotBlockedStepTurn for shipped getNextBlocked routing tests) with declarative cartridge specs (proportion_validation etc.) as primary. No core-math evidence_keywords additions. Keywords are secondary fallback only. See docs/technical/architecture.md, docs/technical/cartridges.md and SKILL.md §3.
5. If a gate completes concepts but receives a `fail` or `review` evaluation, it is not green.
6. Final release output must include green gates, remaining red/review gates, files changed, tests added, known risks, and the next release blocker if any.

**Tutor auth:** tutor-only APIs require `MAESTRO_TUTOR_TOKEN` via `X-Maestro-Tutor-Token` or `?tutor_token=`. See `docs/technical/api.md`.

## Authority — read these in this order

1. **[docs/README.md](docs/README.md)** — documentation routing index. Authoritative for "where does this go?"
2. **[.github/skills/maestro-v6/SKILL.md](.github/skills/maestro-v6/SKILL.md)** — live development skill. Authoritative for "how to make a change."
3. **[CHANGELOG.md](CHANGELOG.md)** — historical record. **Immutable** — never rewrite past entries.

## Skills to load (Hermes)

When invoking Hermes against this repo, load these skills:

```bash
hermes chat --skills "maistro-bilingual-rollout,bilingual-i18n,github-release-versioning,documentation-strategy"
```

- `elefante/maistro-bilingual-rollout` — captured playbook for this repo's adoption
- `elefante/bilingual-i18n` — EN/fr-CA protocol (cartridge schema, locale flow, audit gate)
- `elefante/github-release-versioning` — SemVer + immutable tags + the three-script discipline
- `elefante/documentation-strategy` — audience × lifecycle docs split

(Claude Code: the same content lives at `~/.hermes/skills/elefante/<skill>/SKILL.md` — load via Read.)

## Mandatory rules

These are non-negotiable. Each has caused a regression at least once (see `maistro-bilingual-rollout` skill, "Pitfalls").

1. **All student-facing strings are `{en, fr}` pairs.** Never bare strings on new content. Resolve via `pick()` / `pickArray()` from `lib/i18n.js` before any string interpolation or response serialization.
2. **Locale flows end-to-end.** New endpoints returning cartridge content must call `resolveLocaleFromRequest(req)` and tag responses with `meta.locale_fallback` if `fr` is missing. Silent fallback is forbidden.
3. **CHANGELOG is the release gate.** No version bump without a `## [X.Y.Z] — YYYY-MM-DD` entry. Use em-dash `—`, not hyphen.
4. **One canonical version source.** `package.json#version`. Use `node scripts/release/bump_version.js X.Y.Z` to propagate; never hand-edit version strings in `install.py`, `start.py`, `package-lock.json`, or the package description.
5. **Cartridges are not bumped on app-only releases.** `cartridge_version` requires `--include-cartridges` and is reserved for schema changes.
6. **Tags are immutable.** Once `vX.Y.Z` is pushed, fix mistakes with a higher patch version. Never rewrite a published tag.
7. **Never push `--tags`.** Push only the intended tag with `git push origin vX.Y.Z`.

## Verification — run these before claiming "done"

```bash
node scripts/release/bump_version.js --check    # version drift
node scripts/i18n/audit.js                      # i18n shape (release: --strict / --release)
```

After any simulator run with `--save`, log it:

```bash
node scripts/simulator/document_test_runs.js --write   # → docs/debug/sec4-test-run-log.md
```

## Where things live (cheat sheet)

| If you want to... | Look at |
|---|---|
| Add a feature requiring a release | [docs/planning/release-versioning-adoption.md](docs/planning/release-versioning-adoption.md) |
| Translate cartridges or add locale support | [docs/planning/i18n-bilingual-en-fr.md](docs/planning/i18n-bilingual-en-fr.md) |
| Place a new doc | [docs/planning/documentation-strategy.md](docs/planning/documentation-strategy.md) |
| Modify the cartridge schema | [docs/technical/cartridges.md](docs/technical/cartridges.md) |
| Change the Socratic engine | [docs/technical/architecture.md](docs/technical/architecture.md) |
| Add an API endpoint | [docs/technical/api.md](docs/technical/api.md) |
| Run automated student simulations | [docs/developer/student-simulator.md](docs/developer/student-simulator.md) |
| Debug an installer failure | [docs/debug/](docs/debug/) |

## Translation flow

Translation runs through `scripts/i18n/translate.js` with Hermes or a configured OpenAI-compatible provider (`xai`, `deepseek`, `openrouter`). Hermes' role is governance + memory + skill curation unless explicitly selected as the translation provider. The pipeline:

```
1. node scripts/i18n/migrate.js --write          # one-time; idempotent
2. node scripts/i18n/audit.js                    # baseline
3. translate batches of fr leaves
4. node scripts/i18n/audit.js --strict           # gate
5. (human review) set reviewed:true on provenance entries
6. set i18n.fr_complete:true on each cartridge once fully reviewed
7. node scripts/i18n/audit.js --release          # release gate
```

## Don't re-derive

- New resolver / locale prompt prefix / `pick()` helper → read `lib/i18n.js` first.
- DeepSeek policy and allowed models: see canonical details in [.github/skills/maestro-v6/SKILL.md](.github/skills/maestro-v6/SKILL.md).
- New versioning script → add a target to `scripts/release/version-targets.json` instead.
- Rewriting CHANGELOG paths to fix the docs restructure → don't. Add an explanatory note in the new doc.
- New top-level `docs/<area>.md` file → first see if `docs/README.md` already routes the question elsewhere.
