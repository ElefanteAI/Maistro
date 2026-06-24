# Sec 4 English Open Questions Registry

## Trigger

Load this when planning Sec 4 release work, deciding which cartridges need investigation, or updating batch feedback after a full Sec 4 gate run.

## Diagnostic question

Which Sec 4 cartridges still need batch-level feedback or fixes — and which are stable green across every saved full gate?

## Rules

1. **Stable green** = all three core personas (`lazy`, `challenger`, `normal`) complete with full concept mastery and no fail/error in **every** saved full-batch artifact. List IDs only — no per-batch narrative.
2. **Open registry** = any cartridge that was not stable green in at least one saved full batch. These get a table row with latest failure, hammer proof (if any), and next action.
3. **Deep-dive docs** (append-only logs like `s4q17-lazy-root-cause-log.md`) are created only for structural root-cause work — not for every batch regression.
4. **Do not** create per-question debug files for stable-green cartridges unless a future batch regresses them off the stable list.
5. After each approved full gate: run `node scripts/simulator/sec4_open_registry.js --write`, then `node student-engine/report.js <artifact> --markdown` for KPI detail on open rows only.
6. Bank-wide GREEN still requires one saved artifact: `81/81` runs, full concept total, `0` fail verdicts. Hammer GREEN on a slice does not remove a cartridge from the open registry until full-batch stability is proven.

## Authority

- Gate status headline: [sec4-english-simulator-baseline-2026-06-10.md](sec4-english-simulator-baseline-2026-06-10.md) § "Current Status - Read First"
- This file is authoritative for **which cartridges deserve ongoing batch feedback**
- Per-slice structural investigation: dedicated logs (e.g. [s4q17-lazy-root-cause-log.md](s4q17-lazy-root-cause-log.md))

## Update command

```bash
node scripts/simulator/sec4_open_registry.js --write
```

After a new full batch:

```bash
node student-engine/run.js --batch sec4 --locale en --provider deepseek --save --quiet -c 1
node scripts/simulator/sec4_open_registry.js --write
node student-engine/report.js student-engine/results/<latest-batch>.json --markdown
```

## Path to all green (2026-06-23)

| Step | Status |
|---|---|
| Problematic-slice hammer (6×5) | **GREEN** — see baseline § "Current Status - Read First" |
| Incremental checkpointing (`--save`) | **Shipped** — interrupted runs preserve per-turn JSON under `student-engine/results/checkpoints/` |
| Latest saved full gate | **RED** — `sim_batch_sec4_en_2026-06-22T13-50-59.json` (`79/81`, `1` fail) |
| Next release proof | One post-fix `81/81` gate with explicit approval (~3M tokens) |

<!-- REGISTRY:START -->

_Generated: 2026-06-24T00:43:30.919Z_

- Full batches analyzed: **12**
- Latest batch artifact: `sim_batch_sec4_en_2026-06-24T00-43-18.json`
- Stable green cartridges: **11/27**
- Open cartridges: **16/27**

## Stable green — do not document per batch

These cartridges were green (3/3 core personas, full concept mastery, no fail/error) in **every** saved full Sec 4 batch. No per-question batch notes required unless a future batch regresses.

s4q01, s4q02, s4q03, s4q04, s4q08, s4q09, s4q10, s4q11, s4q14, s4q15, s4q16

## Open registry — batch feedback per question

| Cartridge | Green batches | Latest batch issue | Hammer / targeted proof | Deep dive | Next action |
|---|---:|---|---|---|---|
| s4q05 | 10/12 | lazy:fail (4/7) | — | — | Run targeted `-p <persona> -q <id> --trials 5 --save`; append debug entry on structural root cause |
| s4q06 | 9/12 | — | — | — | Stable in latest batch; keep on watch until consecutive full gates stay green |
| s4q07 | 10/12 | — | — | [log](s4q07-source-conflict-2026-06-04.md) | Stable in latest batch; keep on watch until consecutive full gates stay green |
| s4q12 | 11/12 | — | — | — | Stable in latest batch; keep on watch until consecutive full gates stay green |
| s4q13 | 11/12 | — | — | — | Stable in latest batch; keep on watch until consecutive full gates stay green |
| s4q17 | 4/12 | — | `s4q17/lazy` → `sim_s4q17_en_lazy_x5_2026-06-23T15-27-26.json` | [log](s4q17-lazy-root-cause-log.md) | Stable in latest batch; keep on watch until consecutive full gates stay green |
| s4q18 | 4/12 | — | `s4q18/lazy` → `sim_s4q18_en_lazy_x5_2026-06-23T14-48-38.json` | — | Stable in latest batch; keep on watch until consecutive full gates stay green |
| s4q19 | 10/12 | — | `s4q19/challenger` → `sim_s4q19_en_challenger_x5_2026-06-23T20-29-21.json` | — | Stable in latest batch; keep on watch until consecutive full gates stay green |
| s4q20 | 11/12 | — | — | — | Stable in latest batch; keep on watch until consecutive full gates stay green |
| s4q21 | 10/12 | normal:fail (3/8) | — | — | Run targeted `-p <persona> -q <id> --trials 5 --save`; append debug entry on structural root cause |
| s4q22 | 10/12 | — | — | — | Stable in latest batch; keep on watch until consecutive full gates stay green |
| s4q23 | 9/12 | — | — | — | Stable in latest batch; keep on watch until consecutive full gates stay green |
| s4q24 | 7/12 | — | `s4q24/lazy` → `sim_s4q24_en_lazy_x5_2026-06-23T15-04-29.json`<br>`s4q24/challenger` → `sim_s4q24_en_challenger_x5_2026-06-23T20-40-20.json` | — | Stable in latest batch; keep on watch until consecutive full gates stay green |
| s4q25 | 10/12 | — | — | — | Stable in latest batch; keep on watch until consecutive full gates stay green |
| s4q26 | 10/12 | — | `s4q26/normal` → `sim_s4q26_en_normal_x5_2026-06-23T20-06-54.json`<br>`s4q26/lazy` → `sim_s4q26_en_lazy_x5_2026-06-23T21-53-36.json` | — | Stable in latest batch; keep on watch until consecutive full gates stay green |
| s4q27 | 11/12 | — | — | — | Stable in latest batch; keep on watch until consecutive full gates stay green |

## Latest batch failures only

- **s4q05** (`sim_batch_sec4_en_2026-06-24T00-43-18.json`): lazy:fail (4/7)
- **s4q21** (`sim_batch_sec4_en_2026-06-24T00-43-18.json`): normal:fail (3/8)

<!-- REGISTRY:END -->







## Reusable lesson

Treat Sec 4 documentation as a **living open set**, not a 27-file checklist. Stable-green cartridges stay out of the feedback loop until regression. Open cartridges earn batch rows first, deep-dive logs only when the failure class is structural and recurring.