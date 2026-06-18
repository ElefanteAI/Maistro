# S3Q19 Source Conflict - 2026-06-08

## Trigger

Load this entry when S3Q19 simulator runs stall at the final answer, or when Group 2 qualifying count disagrees with the cartridge final answer.

## Finding

Source files:

- question: `Documentation/Secondary3/Sec 3 Math Booklet.pdf`, question 19
- solution: `Documentation/Secondary3/Sec 3 Math Solutions.docx`, question 19

The official Sec 3 solution key says:

- Group 1: 5 students
- Group 2: 5 students

The same solution text also says Group 2 has 7 students after the mean filter, Q3 is 89, and "we must exclude one person from the original 7." That arithmetic would give 6, not 5.

The source data and stated criterion say otherwise for Group 2.

Group 2 data:

`59 61 61 61 62 69 70 71 78 78 79 80 82 84 86 89 89 89 90 91 98`

Computed values:

- mean: `1627 / 21 = 77.476...`
- mean threshold: `77.476... + 8 = 85.476...`
- students passing mean filter: `86, 89, 89, 89, 90, 91, 98`
- Q3: upper half is `80, 82, 84, 86, 89, 89, 89, 90, 91, 98`; Q3 is `(89 + 89) / 2 = 89`
- criterion says above Q3, so only `90, 91, 98` qualify

Exact math gives Group 2 count `3`, not `5`.

## Simulator Evidence

Before S3Q19 graph split:

- saved report: `student-engine/results/sim_batch_sec3_en_2026-06-08T20-16-36.json`
- result: all three personas failed S3Q19 at `0/5`

After S3Q19 graph split:

- saved report: `student-engine/results/sim_s3q19_en_all_2026-06-08T21-13-37.json`
- result: `25/27` concepts lit across three personas
- Thomas completed `9/9`
- Malik and Yasmine reached `8/9`
- all three student paths reasoned toward Group 2 count `3`

## Fix Applied

`data/cartridges/sec3/s3q19_statistical_choices.json` now tracks Group 1 and Group 2 as separate concept steps:

- Group 1 mean
- Group 1 mean filter
- Group 1 Q3
- Group 1 qualifier count
- Group 2 mean
- Group 2 mean filter
- Group 2 Q3
- final synthesis

The cartridge final answer and final concept now follow the source question wording and exact math:

- Group 1: `5`
- Group 2: `3`

This is a deliberate source-solution override. The problem statement says above Q3, so scores equal to Q3 do not qualify.

## Note on "Above or Equal"

Do not change the criterion to "above or equal to Q3" as a hidden repair for the official key. With Group 2 Q3 = `89`, that wording would include all three `89` scores, so Group 2 would have `6` qualifiers (`89, 89, 89, 90, 91, 98`), not `5`.

The only consistent cartridge answer for the source question as written is `5` from Group 1 and `3` from Group 2.

## Current Status

- Cartridge content: fixed.
- Source conflict: documented and resolved by following the source question wording, not the inconsistent official solution key.
- Local validation: JSON parse, i18n strict audit, release version drift check, diff whitespace check, and local keyword-matcher samples pass.
- Simulator proof after final-answer correction: passed.

Post-fix proof:

- command: `node student-engine/run.js -p all -q s3q19 --locale en --provider deepseek --save --quiet`
- saved report: `student-engine/results/sim_s3q19_en_all_2026-06-08T21-52-27.json`
- personas: Malik, Yasmine, Thomas
- completion: `3/3`
- concepts: `27/27`
- leakage hits: `0`
- runtime errors: `0`
- verdicts: `review=3`
- remaining watch item: high stale-turn ratio; correctness is fixed, but S3Q19 can still be made more efficient.

2026-06-09 follow-up proof:

- reason: lazy students asked to move from Group 1 mean filtering to Q3 using equivalent phrases such as `89 or more` and `passes the first check`.
- added equivalent Group 1 mean-filter evidence without changing the strict Q3 rule or final answer.
- saved report: `student-engine/results/sim_s3q19_en_all_2026-06-09T01-30-53.json`
- completion: `3/3`
- concepts: `27/27`
- verdicts: `pass=2`, `review=1`

## 2026-06-18 Flow-Efficiency Follow-Up

Scope: review-level flow work only. The source-conflict decision remains unchanged: Group 1 = `5`, Group 2 = `3`.

French saved-log baseline used for prioritization:

- core: `student-engine/results/sim_s3q19_fr_all_2026-06-18T16-34-08.json`
- non-core: `student-engine/results/sim_s3q19_fr_anxious-overconfident-procedural-messy-misconception-answer_fisher_2026-06-18T17-54-01.json`
- combined signal: `9/9` completed, `126/126` concepts, `1` tutor/graph desync, average stale-turn ratio about `46%`, max stale streak `5`

Root cause:

- The tutor's real path asks Q3 setup as multiple useful substeps: median position/value, upper-half list, then 5th/6th-value average.
- The graph previously credited only final Q3 computation, so valid median/upper-half work counted as stale.
- A first prompt-only flow hint improved some personas but did not make the flow KPI clean.

Changes applied:

- Added `sets_up_group1_Q3` and `sets_up_group2_Q3` concepts so median/upper-half work is tracked separately from final Q3 computation.
- Tightened final Q3 evidence so setup-only phrases like `5e et 6e` do not falsely light computation.
- Added narrow source-valid French/English evidence for complete natural statements exposed by the graph split, including `somme totale du groupe 1 c'est 1690`, `total c'est 1627`, `7 notes`, `11e valeur c'est 79`, and `5 pour le groupe 1 et 3 pour le groupe 2`.
- No answer, source wording, leakage pattern, or global matcher semantics changed.

Verification:

- Static: `jq empty data/cartridges/sec3/s3q19_statistical_choices.json`
- Static: `node scripts/i18n/audit.js --strict` — `47` cartridges audited, `0` issues
- Static: `node scripts/check_keyword_matching.js` — `30` cases passed
- Intermediate proof after graph split but before natural-total evidence: `student-engine/results/sim_s3q19_fr_stress_2026-06-18T18-26-11.json` — `6/9`, `119/144`, `3` fail verdicts. This artifact is invalidated and kept only as regression evidence.
- Final targeted proof for the failed regression personas: `student-engine/results/sim_s3q19_fr_lazy-challenger-messy_2026-06-18T18-29-03.json` — `3/3`, `48/48`, `0` leakage/runtime/fail/premature/desync/locale issues; all KPI rows passed; average stale-turn ratio `16%`, max stale streak `2`.

Current status:

- The flow regression caused by the graph split is closed for the failed personas.
- A fresh full 9-persona French stress proof was not rerun after the final evidence patch for cost control; run it only if a new all-persona s3q19 baseline is required.
