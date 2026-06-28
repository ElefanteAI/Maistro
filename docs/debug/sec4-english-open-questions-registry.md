# Sec 4 English Open Questions Registry

## Trigger

Load this when planning Sec 4 release work, deciding which cartridges need investigation, or updating batch feedback after a full Sec 4 gate run.

## Diagnostic question

Which Sec 4 cartridges still need batch-level feedback or fixes — and which are stable green across every saved full gate?

## Rules

1. **Stable green** = all three core personas (`lazy`, `challenger`, `normal`) complete with full concept mastery and pass-level evaluation in **every** saved full-batch artifact. List IDs only — no per-batch narrative.
2. **Open registry** = any cartridge that was not stable green in at least one saved full batch. These get a table row with latest failure, hammer proof (if any), and next action.
3. **Deep-dive docs** (append-only logs like `s4q17-lazy-root-cause-log.md`) are created only for structural root-cause work — not for every batch regression.
4. **Do not** create per-question debug files for stable-green cartridges unless a future batch regresses them off the stable list.
5. After each approved full gate: run `node scripts/simulator/sec4_open_registry.js --write`, then `node student-engine/report.js <artifact> --markdown` for KPI detail on open rows only.
6. Bank-wide GREEN still requires one saved artifact: `81/81` runs, full concept total, all pass-level evaluations. Hammer or targeted GREEN on a slice does not remove a cartridge from the open registry until full-batch stability is proven.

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

## Path to all green (2026-06-27)

| Step | Status |
|---|---|
| Selected-gate proofs | **PARTIAL GREEN** — S4Q01/S4Q02/S4Q03/S4Q04/S4Q06/S4Q07/S4Q08/S4Q09/S4Q11/S4Q21 have targeted/core proof; see baseline § "Current Status - Read First" |
| Incremental checkpointing (`--save`) | **Shipped** — interrupted runs preserve per-turn JSON under `student-engine/results/checkpoints/` |
| Latest saved full gate | **RED** — `sim_batch_sec4_en_2026-06-27T20-18-07.json` (`68/81`, `27` fail, `21` review) |
| Next release proof | One fresh post-fix `81/81` gate with all pass-level evaluations |

<!-- REGISTRY:START -->

_Generated: 2026-06-28T15:47:10.001Z_

- Full batches analyzed: **16**
- Latest batch artifact: `sim_batch_sec4_en_2026-06-28T15-43-05.json`
- Stable green cartridges: **0/27**
- Open cartridges: **27/27**

## Stable green — do not document per batch

These cartridges were green (3/3 core personas, full concept mastery, pass-level evaluation) in **every** saved full Sec 4 batch. No per-question batch notes required unless a future batch regresses.

_none_

## Open registry — batch feedback per question

| Cartridge | Green batches | Latest batch issue | Hammer / targeted proof | Deep dive | Next action |
|---|---:|---|---|---|---|
| s4q01 | 7/16 | — | `s4q01/targeted lazy` → `sim_lazy_s4q01_en_2026-06-27T20-29-11.json`<br>`s4q01/core` → `sim_s4q01_en_lazy-challenger-normal_2026-06-27T20-29-42.json` | — | Stable in latest batch; keep on watch until consecutive full gates stay green |
| s4q02 | 1/16 | lazy:fail (0/4) | `s4q02/targeted lazy` → `sim_lazy_s4q02_en_2026-06-27T18-37-17.json`<br>`s4q02/core` → `sim_s4q02_en_all_2026-06-27T18-37-44.json` | — | Proof recorded; run fresh full `81/81` gate to close bank-wide |
| s4q03 | 0/16 | normal:review (4/4) | `s4q03/targeted lazy` → `sim_lazy_s4q03_en_2026-06-27T20-40-38.json`<br>`s4q03/targeted normal` → `sim_normal_s4q03_en_2026-06-27T20-40-48.json`<br>`s4q03/core` → `sim_s4q03_en_lazy-challenger-normal_2026-06-27T20-43-53.json` | — | Proof recorded; run fresh full `81/81` gate to close bank-wide |
| s4q04 | 1/16 | normal:fail (3/3) | `s4q04/targeted lazy` → `sim_lazy_s4q04_en_2026-06-27T19-05-54.json`<br>`s4q04/core` → `sim_s4q04_en_all_2026-06-27T19-09-27.json` | — | Proof recorded; run fresh full `81/81` gate to close bank-wide |
| s4q05 | 5/16 | — | — | — | Stable in latest batch; keep on watch until consecutive full gates stay green |
| s4q06 | 1/16 | lazy:fail (-/-); challenger:fail (-/-); normal:fail (-/-) | `s4q06/targeted challenger` → `sim_challenger_s4q06_en_2026-06-27T20-48-53.json`<br>`s4q06/targeted normal` → `sim_normal_s4q06_en_2026-06-27T20-48-54.json`<br>`s4q06/core` → `sim_s4q06_en_lazy-challenger-normal_2026-06-27T20-49-24.json` | — | Proof recorded; run fresh full `81/81` gate to close bank-wide |
| s4q07 | 0/16 | lazy:fail (-/-); challenger:fail (-/-); normal:fail (-/-) | `s4q07/targeted lazy` → `sim_lazy_s4q07_en_2026-06-27T21-11-26.json`<br>`s4q07/targeted challenger` → `sim_challenger_s4q07_en_2026-06-27T21-12-40.json`<br>`s4q07/targeted normal` → `sim_normal_s4q07_en_2026-06-27T21-09-51.json`<br>`s4q07/core` → `sim_s4q07_en_lazy-challenger-normal_2026-06-27T21-11-49.json` | [log](s4q07-source-conflict-2026-06-04.md) | Proof recorded; run fresh full `81/81` gate to close bank-wide |
| s4q08 | 0/16 | lazy:fail (-/-); challenger:fail (-/-); normal:fail (-/-) | `s4q08/targeted lazy` → `sim_lazy_s4q08_en_2026-06-27T23-07-41.json`<br>`s4q08/targeted challenger` → `sim_challenger_s4q08_en_2026-06-27T23-05-24.json`<br>`s4q08/targeted normal` → `sim_normal_s4q08_en_2026-06-27T23-01-46.json`<br>`s4q08/core` → `sim_s4q08_en_lazy-challenger-normal_2026-06-27T23-08-03.json` | — | Proof recorded; run fresh full `81/81` gate to close bank-wide |
| s4q09 | 6/16 | lazy:fail (-/-); challenger:fail (-/-); normal:fail (-/-) | `s4q09/targeted lazy` → `sim_lazy_s4q09_en_2026-06-27T23-29-49.json`<br>`s4q09/targeted challenger` → `sim_challenger_s4q09_en_2026-06-27T23-29-47.json`<br>`s4q09/targeted normal` → `sim_normal_s4q09_en_2026-06-27T23-29-50.json`<br>`s4q09/core` → `sim_s4q09_en_lazy-challenger-normal_2026-06-27T23-29-23.json` | — | Proof recorded; run fresh full `81/81` gate to close bank-wide |
| s4q10 | 3/16 | lazy:fail (-/-); challenger:fail (-/-); normal:fail (-/-) | `s4q10/targeted lazy` → `sim_lazy_s4q10_en_2026-06-28T15-36-31.json` (6/6 lit, pass verdict) | — | PASS-level targeted proof; run full 81/81 to close bank-wide. |
| s4q11 | 0/16 | lazy:fail (-/-); challenger:fail (-/-); normal:fail (-/-) | `s4q11/core` → `sim_s4q11_en_all_2026-06-27T00-22-47.json` | — | Proof recorded; run fresh full `81/81` gate to close bank-wide |
| s4q12 | 1/16 | lazy:fail (-/-); challenger:fail (-/-); normal:fail (-/-) | — | — | Run targeted `-p <persona> -q <id> --trials 5 --save`; append debug entry on structural root cause |
| s4q13 | 0/16 | lazy:fail (-/-); challenger:fail (-/-); normal:fail (-/-) | — | — | Run targeted `-p <persona> -q <id> --trials 5 --save`; append debug entry on structural root cause |
| s4q14 | 6/16 | lazy:fail (-/-); challenger:fail (-/-); normal:fail (-/-) | — | — | Run targeted `-p <persona> -q <id> --trials 5 --save`; append debug entry on structural root cause |
| s4q15 | 2/16 | lazy:fail (-/-); challenger:fail (-/-); normal:fail (-/-) | — | — | Run targeted `-p <persona> -q <id> --trials 5 --save`; append debug entry on structural root cause |
| s4q16 | 6/16 | lazy:fail (-/-); challenger:fail (-/-); normal:fail (-/-) | — | — | Run targeted `-p <persona> -q <id> --trials 5 --save`; append debug entry on structural root cause |
| s4q17 | 0/16 | lazy:fail (-/-); challenger:fail (-/-); normal:fail (-/-) | `s4q17/lazy hammer` → `sim_s4q17_en_lazy_x5_2026-06-23T15-27-26.json` | [log](s4q17-lazy-root-cause-log.md) | Proof recorded; run fresh full `81/81` gate to close bank-wide |
| s4q18 | 0/16 | lazy:fail (-/-); challenger:fail (-/-); normal:fail (-/-) | `s4q18/lazy hammer` → `sim_s4q18_en_lazy_x5_2026-06-23T14-48-38.json` | — | Proof recorded; run fresh full `81/81` gate to close bank-wide |
| s4q19 | 0/16 | lazy:fail (-/-); challenger:fail (-/-); normal:fail (-/-) | `s4q19/challenger hammer` → `sim_s4q19_en_challenger_x5_2026-06-23T20-29-21.json` | — | Proof recorded; run fresh full `81/81` gate to close bank-wide |
| s4q20 | 0/16 | lazy:fail (-/-); challenger:fail (-/-); normal:fail (-/-) | — | — | Run targeted `-p <persona> -q <id> --trials 5 --save`; append debug entry on structural root cause |
| s4q21 | 0/16 | lazy:fail (-/-); challenger:fail (-/-); normal:fail (-/-) | `s4q21/targeted lazy` → `sim_lazy_s4q21_en_2026-06-26T23-11-53.json`<br>`s4q21/core` → `sim_s4q21_en_all_2026-06-26T23-13-58.json` | — | Proof recorded; run fresh full `81/81` gate to close bank-wide |
| s4q22 | 0/16 | lazy:fail (-/-); challenger:fail (-/-); normal:fail (-/-) | — | — | Run targeted `-p <persona> -q <id> --trials 5 --save`; append debug entry on structural root cause |
| s4q23 | 0/16 | lazy:fail (-/-); challenger:fail (-/-); normal:fail (-/-) | — | — | Run targeted `-p <persona> -q <id> --trials 5 --save`; append debug entry on structural root cause |
| s4q24 | 2/16 | lazy:fail (-/-); challenger:fail (-/-); normal:fail (-/-) | `s4q24/lazy hammer` → `sim_s4q24_en_lazy_x5_2026-06-23T15-04-29.json`<br>`s4q24/challenger hammer` → `sim_s4q24_en_challenger_x5_2026-06-23T20-40-20.json` | — | Proof recorded; run fresh full `81/81` gate to close bank-wide |
| s4q25 | 2/16 | lazy:fail (-/-); challenger:fail (-/-); normal:fail (-/-) | — | — | Run targeted `-p <persona> -q <id> --trials 5 --save`; append debug entry on structural root cause |
| s4q26 | 0/16 | lazy:fail (-/-); challenger:fail (-/-); normal:fail (-/-) | `s4q26/normal hammer` → `sim_s4q26_en_normal_x5_2026-06-23T20-06-54.json`<br>`s4q26/lazy hammer` → `sim_s4q26_en_lazy_x5_2026-06-23T21-53-36.json` | — | Proof recorded; run fresh full `81/81` gate to close bank-wide |
| s4q27 | 1/16 | lazy:fail (-/-); challenger:fail (-/-); normal:fail (-/-) | — | — | Run targeted `-p <persona> -q <id> --trials 5 --save`; append debug entry on structural root cause |

## Latest batch failures only

- **s4q02** (`sim_batch_sec4_en_2026-06-28T15-43-05.json`): lazy:fail (0/4)
- **s4q03** (`sim_batch_sec4_en_2026-06-28T15-43-05.json`): normal:review (4/4)
- **s4q04** (`sim_batch_sec4_en_2026-06-28T15-43-05.json`): normal:fail (3/3)
- **s4q06** (`sim_batch_sec4_en_2026-06-28T15-43-05.json`): lazy:fail (-/-); challenger:fail (-/-); normal:fail (-/-)
- **s4q07** (`sim_batch_sec4_en_2026-06-28T15-43-05.json`): lazy:fail (-/-); challenger:fail (-/-); normal:fail (-/-)
- **s4q08** (`sim_batch_sec4_en_2026-06-28T15-43-05.json`): lazy:fail (-/-); challenger:fail (-/-); normal:fail (-/-)
- **s4q09** (`sim_batch_sec4_en_2026-06-28T15-43-05.json`): lazy:fail (-/-); challenger:fail (-/-); normal:fail (-/-)
- **s4q10** (`sim_batch_sec4_en_2026-06-28T15-43-05.json`): lazy:fail (-/-); challenger:fail (-/-); normal:fail (-/-)
- **s4q11** (`sim_batch_sec4_en_2026-06-28T15-43-05.json`): lazy:fail (-/-); challenger:fail (-/-); normal:fail (-/-)
- **s4q12** (`sim_batch_sec4_en_2026-06-28T15-43-05.json`): lazy:fail (-/-); challenger:fail (-/-); normal:fail (-/-)
- **s4q13** (`sim_batch_sec4_en_2026-06-28T15-43-05.json`): lazy:fail (-/-); challenger:fail (-/-); normal:fail (-/-)
- **s4q14** (`sim_batch_sec4_en_2026-06-28T15-43-05.json`): lazy:fail (-/-); challenger:fail (-/-); normal:fail (-/-)
- **s4q15** (`sim_batch_sec4_en_2026-06-28T15-43-05.json`): lazy:fail (-/-); challenger:fail (-/-); normal:fail (-/-)
- **s4q16** (`sim_batch_sec4_en_2026-06-28T15-43-05.json`): lazy:fail (-/-); challenger:fail (-/-); normal:fail (-/-)
- **s4q17** (`sim_batch_sec4_en_2026-06-28T15-43-05.json`): lazy:fail (-/-); challenger:fail (-/-); normal:fail (-/-)
- **s4q18** (`sim_batch_sec4_en_2026-06-28T15-43-05.json`): lazy:fail (-/-); challenger:fail (-/-); normal:fail (-/-)
- **s4q19** (`sim_batch_sec4_en_2026-06-28T15-43-05.json`): lazy:fail (-/-); challenger:fail (-/-); normal:fail (-/-)
- **s4q20** (`sim_batch_sec4_en_2026-06-28T15-43-05.json`): lazy:fail (-/-); challenger:fail (-/-); normal:fail (-/-)
- **s4q21** (`sim_batch_sec4_en_2026-06-28T15-43-05.json`): lazy:fail (-/-); challenger:fail (-/-); normal:fail (-/-)
- **s4q22** (`sim_batch_sec4_en_2026-06-28T15-43-05.json`): lazy:fail (-/-); challenger:fail (-/-); normal:fail (-/-)
- **s4q23** (`sim_batch_sec4_en_2026-06-28T15-43-05.json`): lazy:fail (-/-); challenger:fail (-/-); normal:fail (-/-)
- **s4q24** (`sim_batch_sec4_en_2026-06-28T15-43-05.json`): lazy:fail (-/-); challenger:fail (-/-); normal:fail (-/-)
- **s4q25** (`sim_batch_sec4_en_2026-06-28T15-43-05.json`): lazy:fail (-/-); challenger:fail (-/-); normal:fail (-/-)
- **s4q26** (`sim_batch_sec4_en_2026-06-28T15-43-05.json`): lazy:fail (-/-); challenger:fail (-/-); normal:fail (-/-)
- **s4q27** (`sim_batch_sec4_en_2026-06-28T15-43-05.json`): lazy:fail (-/-); challenger:fail (-/-); normal:fail (-/-)

<!-- REGISTRY:END -->

## Reusable lesson

Treat Sec 4 documentation as a **living open set**, not a 27-file checklist. Stable-green cartridges stay out of the feedback loop until regression. Open cartridges earn batch rows first, deep-dive logs only when the failure class is structural and recurring.
