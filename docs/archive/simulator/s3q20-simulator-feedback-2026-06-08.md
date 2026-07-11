# S3Q20 Simulator Feedback - 2026-06-08

## Trigger

Load this entry when S3Q20 students or the tutor use `40 m`, `20 m`, `12800`, or `14000` to find the trapezoid height, or when exact radical work such as `4000√5`, `2400√5`, or `9600√5 + 200` does not advance concepts.

## Diagnostic Question

Is S3Q20 failing because students cannot solve the problem, or because the tutor is misreading the source diagram and the concept evidence is too decimal-only?

## Source Check

Source question:

- `Documentation/Secondary3/Sec 3 Math Booklet.pdf`
- Q20 diagram: top horizontal side is `80 m`; bottom base is `120 m`; the interior diagonal is marked congruent to the `120 m` bottom base; the cost graph labels `(0, 200)` and `(25, 300)`.

Source solution:

- `Documentation/Secondary3/Sec 3 Math Solutions.docx`
- final answer: approximately `$21 665.60`.

The final answer was source-correct. The weak point was the tutor-facing geometry wording and evidence coverage.

## Finding

The saved Sec 3 English batch showed S3Q20 as `high` priority:

- saved report: `student-engine/results/sim_batch_sec3_en_2026-06-08T20-16-36.json`
- completion: `2/3`
- concepts: `12/18`
- failed persona: Thomas
- blocked concept: `understands_goal`

Source image inspection showed a second issue:

- the white right triangle uses the labeled `80 m` top side as its horizontal leg.
- the marked interior diagonal is congruent to the `120 m` bottom base, so the hypotenuse is `120 m`.
- the tutor must not replace the `80 m` leg with `120 - 80 = 40 m` or `20 m`.

Early reruns confirmed the correction was necessary: when the tutor accepted `40 m` or `20 m`, the graph correctly refused to light `finds_height`.

## Fix Applied

`data/cartridges/sec3/s3q20_trapezoid_park.json` now:

- states explicitly that the height triangle uses hypotenuse `120 m` and horizontal leg `80 m`
- tells the tutor not to use `40 m` or `20 m` for that triangle
- adds misconception responses for `40 m`, `20 m`, `12800`, and `14000`
- tells the tutor that graph points `(0, 200)` and `(25, 300)` are source-given diagram values and may be stated directly when a student cannot read the graph
- accepts exact radical evidence:
  - `4000√5` for trapezoid area
  - `2400√5` for shaded area
  - `9600√5 + 200` for final cost
- accepts tight rounded routes such as `8940`, `5364`, and `$21,665.60`

## Verification

Local cascade proof:

- wrong `h² = 12800` does not light `finds_height`.
- correct `120² − 80² = 8000` lights `finds_height`.
- `4000√5` lights `computes_trapezoid_area`.
- `2400√5` lights `computes_shaded_area`.
- `(300 - 200)/(25 - 0)` lights `finds_cost_function`.
- `9600√5 + 200` lights `computes_final_cost`.

Post-fix simulator proof:

- command: `node student-engine/run.js -p all -q s3q20 --locale en --provider deepseek --save --quiet`
- saved report: `student-engine/results/sim_s3q20_en_all_2026-06-08T22-44-08.json`
- personas: Malik, Yasmine, Thomas
- completion: `3/3`
- concepts: `18/18`
- leakage hits: `0`
- runtime errors: `0`
- verdicts: `review=3`

2026-06-09 follow-up proof:

- reason: lazy/challenger paths exposed two flow bugs after the geometry fix: clarification routing could return trapezoid-area help while shaded-area was active, and leakage redaction hid intermediate geometry values needed for correction.
- `server.js` now ranks clarification matches by active concept.
- S3Q20 leakage patterns now guard final cost only, not intermediate teaching values such as height, trapezoid area, shaded area, or cost function.
- saved report: `student-engine/results/sim_s3q20_en_all_2026-06-09T01-03-16.json`
- completion: `3/3`
- concepts: `18/18`
- verdicts: `pass=1`, `review=2`

## Reusable Lesson

For diagram-heavy cartridges, source image wording matters as much as final math. If the tutor-facing text names the wrong side, the LLM can validate a coherent but source-wrong geometry path. Evidence must also accept exact forms, not only decimals.
