# S3Q15 Simulator Feedback - 2026-06-08

## Trigger

Load this entry when S3Q15 students write a valid water-tank rule but remain blocked at `understands_situation`, or when `solves_remaining_time` lights before the remaining-time division is actually done.

## Diagnostic Question

Is S3Q15 failing because students cannot model the tank, or because the first concept ignores natural linear-rule starts and later concepts contain over-broad evidence?

## Source Check

Source question:

- `Documentation/Secondary3/Sec 3 Math Booklet.pdf`
- Q15: a full `15 000` liter water tank empties at `10` liters per hour; after `6` hours, find how many more hours are needed.

Source solution:

- `Documentation/Secondary3/Sec 3 Math Solutions.docx`
- final answer: another `1494` hours.

The cartridge prompt and final answer matched source. This fix did not change the question, solution path, or final answer.

## Finding

The saved Sec 3 English batch showed S3Q15 as `high` priority:

- saved report: `student-engine/results/sim_batch_sec3_en_2026-06-08T20-16-36.json`
- completion: `2/3`
- concepts: `10/15`
- failed persona: Malik
- blocked concept: `understands_situation`

Malik wrote source-valid work:

- `15000 minus 10`
- `y = 15000 - 10x`
- `15000 - 60 = 14940`
- `14940 divided by 10... thats 1494 hours`

The first concept accepted broad context words such as `linear`, `tank`, and `10 per hour`, but not the natural algebraic start. Local cascade testing also exposed two over-broad triggers:

- bare `1494` could light remaining-time work too early if it appeared inside another number context.
- bare `answer` could light the final concept without final-answer evidence.

## Fix Applied

`data/cartridges/sec3/s3q15_water_tank.json` now lets `understands_situation` light from source-valid modeling starts:

- `15000 minus 10`
- `15000 - 10`
- `15 000 - 10`
- `y = 15000 - 10x`
- `starts at 15000`
- `loses 10`
- `water left`

`solves_remaining_time` now requires specific remaining-time evidence:

- `1494 hours`
- `1494 more`
- `1494 hrs`
- `14940 / 10`
- `14940 divided by 10`
- `14940 ÷ 10`
- `remaining time`
- `more hours`

`states_answer` no longer accepts bare `answer`.

## Verification

Local cascade proof:

- `15000 minus 10` lights `understands_situation`.
- `y = 15000 - 10x` lights `writes_linear_rule`.
- `15000 minus 60... so 14940 liters` lights only `finds_water_at_6h`.
- `14940 minus 10x = 0` does not prematurely light remaining-time or final-answer concepts.
- `14940 divided by 10... 1494 hours` lights `solves_remaining_time` and `states_answer`.

Post-fix simulator proof:

- command: `node student-engine/run.js -p all -q s3q15 --locale en --provider deepseek --save --quiet`
- saved report: `student-engine/results/sim_s3q15_en_all_2026-06-08T22-16-39.json`
- personas: Malik, Yasmine, Thomas
- completion: `3/3`
- concepts: `15/15`
- leakage hits: `0`
- runtime errors: `0`
- verdicts: `pass=1`, `review=2`

2026-06-09 follow-up proof:

- reason: lazy students jumped straight to `14940 left`, `14940 divided by 10`, or slope/intercept wording without writing `y = 15000 - 10x`.
- added equivalent evidence for `a = -10`, `b = 15000`, word-form subtraction, and word-form division.
- saved report: `student-engine/results/sim_s3q15_en_all_2026-06-09T01-32-08.json`
- completion: `3/3`
- concepts: `15/15`
- verdicts: `pass=3`

## Reusable Lesson

For linear-relation word problems, the opening concept should accept the first valid model statement, not just context vocabulary. When adding missing evidence, remove broad final-answer or number-only triggers in the same pass.
