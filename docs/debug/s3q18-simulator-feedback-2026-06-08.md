# S3Q18 Simulator Feedback - 2026-06-08

## Trigger

Load this entry when S3Q18 students do meaningful algebra work but remain at `0/5` concepts, especially when `understands_goal` is still `BLOCKED`.

## Diagnostic Question

Is S3Q18 failing because students do not understand the task, or because the first concept only accepts meta-strategy wording?

## Finding

The saved Sec 3 English batch showed S3Q18 as `high` priority:

- saved report: `student-engine/results/sim_batch_sec3_en_2026-06-08T20-16-36.json`
- completion: `1/3`
- concepts: `5/15`
- failed personas: Yasmine and Thomas
- blocked concept: `understands_goal`

The transcripts showed real algebra work:

- Yasmine began by squaring `(2x - 3)`, expanding A, B, and C.
- Thomas began with FOIL on `(2x - 3)(2x - 3)`.

The first concept evidence only accepted high-level phrases such as `expand each`, `simplify each`, and `A minus B plus 2C`. It did not accept source-valid first-step algebra, so the graph stayed blocked.

## Fix Applied

`data/cartridges/sec3/s3q18_algebraic_expressions.json` now lets `understands_goal` light from source-valid first-step algebra:

- `start with A`
- `expand A first`
- `square (2x - 3)`
- `(2x - 3)(2x - 3)`
- `4x^2 - 12x + 9`
- `4x squared minus 12x plus 9`
- `FOIL`

No formula, source prompt, solution path, or final answer changed.

## Verification

Local matcher proof:

- Yasmine-style first step matches `square (2x - 3)`.
- Thomas-style FOIL step matches `(2x - 3)(2x - 3)` and `FOIL`.
- Thomas-style verbal square result matches `4x squared minus 12x plus 9`.

Post-fix simulator proof:

- command: `node student-engine/run.js -p all -q s3q18 --locale en --provider deepseek --save --quiet`
- saved report: `student-engine/results/sim_s3q18_en_all_2026-06-08T21-59-46.json`
- personas: Malik, Yasmine, Thomas
- completion: `3/3`
- concepts: `15/15`
- leakage hits: `0`
- runtime errors: `0`
- verdicts: `review=3`

## Reusable Lesson

Opening concepts must accept the first real mathematical action, not only a meta-description of the strategy. For long algebra problems, evidence such as a correct first expansion can be enough to unlock the graph.
