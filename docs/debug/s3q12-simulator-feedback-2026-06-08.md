# S3Q12 Simulator Feedback - 2026-06-08

## Trigger

Load this entry when S3Q12 students do valid first-term work but stay at `0/5` concepts, or when `expands_second_term` lights too early from a broad `2x` keyword.

## Diagnostic Question

Is S3Q12 failing because the student cannot simplify the expression, or because concept evidence misses natural first-term starts and contains an over-broad second-term keyword?

## Finding

The saved Sec 3 English batch showed S3Q12 as `high` priority:

- saved report: `student-engine/results/sim_batch_sec3_en_2026-06-08T20-16-36.json`
- completion: `2/3`
- concepts: `10/15`
- failed persona: Malik
- blocked concept: `understands_strategy`

Malik did meaningful algebra:

- chose to start with the first term
- corrected `(12x - 5)^2` to `144x^2 - 120x + 25`
- computed `432x^2 - 360x + 75`
- computed `25x^2 - 10x + 1`
- computed `50x^3 - 20x^2 + 2x`

The first concept accepted meta-words like `expand`, `distribute`, and `combine`, but not natural first-term starts. Local cascade testing also exposed an over-broad existing keyword: `2x` alone could falsely light `expands_second_term`.

## Fix Applied

`data/cartridges/sec3/s3q12_polynomial_simplification.json` now lets `understands_strategy` light from source-valid first-step evidence:

- `first one`
- `first term`
- `square first`
- `(12x - 5)^2`
- `(12x - 5)(12x - 5)`
- `144x^2 - 120x + 25`
- `a is 12x`
- `b is 5`

`expands_second_term` now removes the broad `2x` keyword and uses more specific source-valid evidence:

- `25x^2`
- `50x^3`
- `20x^2`
- `25x^2 - 10x + 1`
- `50x^3 - 20x^2 + 2x`
- `2x times 25x^2`

No formula, source prompt, solution path, or final answer changed.

## Verification

Local cascade proof:

- Malik-style `first one` lights `understands_strategy`.
- `144x^2 - 120x + 25` lights `expands_first_term`.
- `432x^2 - 360x + 75` no longer falsely lights `expands_second_term`.
- `25x^2 - 10x + 1` lights `expands_second_term`.
- final expression lights `combines_like_terms` and `writes_final_answer`.

Post-fix simulator proof:

- command: `node student-engine/run.js -p all -q s3q12 --locale en --provider deepseek --save --quiet`
- saved report: `student-engine/results/sim_s3q12_en_all_2026-06-08T22-09-35.json`
- personas: Malik, Yasmine, Thomas
- completion: `3/3`
- concepts: `15/15`
- leakage hits: `0`
- runtime errors: `0`
- verdicts: `pass=1`, `review=2`

## Reusable Lesson

When fixing missing evidence, also scan for evidence that is too broad. A short keyword like `2x` can create false progress in algebra cartridges.
