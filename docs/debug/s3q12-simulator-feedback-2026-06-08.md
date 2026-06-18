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

## 2026-06-18 Flow-Efficiency Follow-Up

Scope: review-level Sec 3 French flow work only. No source expression, solution path, or final answer changed.

Source gate:

- Booklet prompt: `3(12x-5)^2 + 2x(5x-1)^2`.
- Solution document computes `432x^2 - 360x + 75 + 50x^3 - 20x^2 + 2x`, then `50x^3 + 412x^2 - 358x + 75`.
- Cartridge final answer remains source-valid: `50x³ + 412x² − 358x + 75`.

Saved French flow signal:

- Core source: `student-engine/results/sim_s3q12_fr_all_2026-06-18T16-12-27.json`
- Non-core source: `student-engine/results/sim_s3q12_fr_anxious-overconfident-procedural-messy-misconception-answer_fisher_2026-06-18T17-22-27.json`
- Targeted risky personas before fix: `lazy`, `normal`, `messy`, `misconception`, `answer_fisher`
- Before targeted subset: average stale about `48%`, max stale `3`, desync `1`

Root cause:

- The graph had one concept for the full first term and one concept for the full second term, but the tutor naturally asked square expansion and outer-coefficient distribution as separate steps.
- `expands_first_term` could light from square-only evidence such as `144x²`, so the later valid `3 × (...)` distribution was accepted by the tutor without graph progress.
- `expands_second_term` had the same shape: square-only evidence could light before the `2x` distribution.
- `writes_final_answer` accepted broad fragments such as `75` and `412x²`, so the final concept could be queued before the student actually stated the full final expression.

Fix applied:

- Added `expands_first_square` before `expands_first_term`.
- Added `expands_second_square` before `expands_second_term`.
- Kept the existing full-term concept IDs for the coefficient-distribution steps.
- Tightened `writes_final_answer` to full-expression evidence only; bare `75` and `412x²` no longer close the question.
- Added source-valid combine evidence such as `412x²`, `-358x`, `432 moins 20`, and `-360 + 2` without restoring any broad `2x` trigger.

Verification:

- Static: `jq empty data/cartridges/sec3/s3q12_polynomial_simplification.json`
- Static: `node scripts/i18n/audit.js --strict` — `47` cartridges audited, `0` issues
- Static: `node scripts/check_keyword_matching.js` — `30` cases passed
- Direct evidence probes confirmed final-answer fragments `75` and `412x²` do not match `writes_final_answer`.
- Targeted proof: `student-engine/results/sim_s3q12_fr_lazy-normal-messy-misconception-answer_fisher_2026-06-18T18-48-04.json`
- Result: `5/5` completed, `35/35` concepts, `0` leakage/runtime/fail/premature/desync/locale issues. All KPI rows passed; average stale-turn ratio `16%`, max stale streak `2`.

Current status:

- Targeted s3q12 French flow regression paths are closed.
- A full Sec 3 rerun is not needed for this local graph fix unless a release baseline is explicitly requested.
