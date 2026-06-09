# Sec 3 English Simulator Feedback - 2026-06-09

## Trigger

Load this entry when a Sec 3 English batch has lazy-persona stalls despite targeted question proofs, or when math-equivalent notation such as `y=2x+8`, `14940 divided by 10`, `(0,6)`, or `4/3 pi (5^3)` does not advance concepts.

## Diagnostic Question

Are remaining Sec 3 failures caused by wrong math, or by the local MAESTRO engine missing valid student evidence and clarification routing?

## Reproduction

Run the full Sec 3 English simulator with DeepSeek Flash synthetic students:

```bash
node student-engine/run.js --batch sec3 --locale en --provider deepseek --save --quiet
```

Reference full batch:

- `student-engine/results/sim_batch_sec3_en_2026-06-09T01-27-56.json`
- completion: `58/60`
- concepts: `316/327`
- leakage hits: `0`
- runtime errors: `0`
- remaining failures: lazy S3Q15 and lazy S3Q19

## Fix Classes

`server.js` now compact-matches math-like evidence by removing whitespace for expressions containing numbers/operators. This catches equivalent forms such as `y=2x+8`, `16a10b7 / c5`, and point notation without spaces.

Clarification routing now ranks matching clarification responses by the active concept, preventing stale prompts such as S3Q20 returning trapezoid-area help while the active concept is shaded area.

Cartridge evidence was updated only for source-valid equivalent work:

- S3Q08: `C is right` / `y-intercept is 8` counts as checking the true statement.
- S3Q14: layout and shaded-area evidence accepts valid segment and aggregate expressions while avoiding broad label-only progress.
- S3Q15: linear modeling accepts slope-intercept form, direct substitution, and word-form arithmetic.
- S3Q19: Group 1 mean-filter evidence accepts `89 or more` / `passes the first check`, while Q3 still requires the source-valid quartile method.
- S3Q20: intermediate geometry values are no longer treated as final-answer leakage; only final cost remains guarded.

## Verification

Targeted post-fix proofs:

- S3Q08: `student-engine/results/sim_s3q08_en_all_2026-06-09T01-14-58.json` — `3/3`, `15/15`
- S3Q14: `student-engine/results/sim_s3q14_en_all_2026-06-09T01-19-28.json` — `3/3`, `15/15`
- S3Q15: `student-engine/results/sim_s3q15_en_all_2026-06-09T01-32-08.json` — `3/3`, `15/15`
- S3Q19: `student-engine/results/sim_s3q19_en_all_2026-06-09T01-30-53.json` — `3/3`, `27/27`
- S3Q20: `student-engine/results/sim_s3q20_en_all_2026-06-09T01-03-16.json` — `3/3`, `18/18`

## Reusable Lesson

Do not hardcode one student transcript. Add evidence for general equivalent forms, keep wrong math blocked, and use the simulator report to separate content correctness from flow inefficiency.
