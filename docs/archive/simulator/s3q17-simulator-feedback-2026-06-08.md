# S3Q17 Simulator Feedback - 2026-06-08

## Trigger

Load this entry when S3Q17 students do valid bus-rental calculations but remain blocked at `understands_goal`, or when early concepts light from broad words such as `linear`, `60 km`, `25 people`, or `per person`.

## Diagnostic Question

Is S3Q17 failing because students cannot compare the two bus options, or because the concept graph misses natural first calculations and gives premature credit for broad vocabulary?

## Source Check

Source question:

- `Documentation/Secondary3/Sec 3 Math Booklet.pdf`
- Q17: compare `Travel Wit Us` and `Get There Quick` for `25` people and `60` km.

Source solution:

- `Documentation/Secondary3/Sec 3 Math Solutions.docx`
- Option 1: `$36.80` per person.
- Option 2: `$24` per person.
- final answer: choose the second option.

The cartridge prompt and final answer matched source. This fix did not change the question, solution path, or final answer.

## Finding

The saved Sec 3 English batch showed S3Q17 as `high` priority:

- saved report: `student-engine/results/sim_batch_sec3_en_2026-06-08T20-16-36.json`
- completion: `2/3`
- concepts: `12/18`
- failed persona: Malik
- blocked concept: `understands_goal`

Malik did meaningful source-valid work:

- noticed Option 1 cost increases by `$36` for every `3` km
- found `$12` per km
- found `b = 200`
- computed `$920` total and `$36.80` per person
- found the Option 2 constant product: `2 x 300 = 600`, `3 x 200 = 600`, `4 x 150 = 600`

The first concept only accepted compare/meta wording, so Malik's real work did not unlock the graph. Passing transcripts also showed over-broad progress: `linear`, `60 km`, `25 people`, and `per person` could light later concepts before the actual rule or cost had been computed.

## Fix Applied

`data/cartridges/sec3/s3q17_bus_rental.json` now lets `understands_goal` light from source-valid first observations:

- `cost for each option`
- `25 people going 60 km`
- `split the cost`
- `goes up by 36`
- `constant product`

The later concepts were tightened:

- `finds_option1_rule` no longer accepts bare `linear` or slope-only evidence.
- `computes_option1_cost` no longer accepts broad `60 km` or `25 people`.
- `finds_option2_rule` no longer accepts bare `600`.
- `computes_option2_cost` no longer accepts bare `per person`.

Specific evidence now includes source-valid phrases such as:

- `b is 200`
- `260 = 12(5) + b`
- `920 divided by 25`
- `36.80 per person`
- `product is always 600`
- `600 divided by 25`
- `24 dollars`

## Verification

Local cascade proof:

- `goes up by 36` lights only `understands_goal`.
- `$920 total` does not light Option 1 per-person cost early.
- `920 divided by 25... $36.80 each` lights `computes_option1_cost`.
- `constant product thing` lights `finds_option2_rule`.
- `600 divided by 25 is 24 dollars` lights `computes_option2_cost`.
- final comparison lights `compares_and_concludes`.

Post-fix simulator proof:

- command: `node student-engine/run.js -p all -q s3q17 --locale en --provider deepseek --save --quiet`
- saved report: `student-engine/results/sim_s3q17_en_all_2026-06-08T22-22-58.json`
- personas: Malik, Yasmine, Thomas
- completion: `3/3`
- concepts: `18/18`
- leakage hits: `0`
- runtime errors: `0`
- verdicts: `pass=2`, `review=1`

## Reusable Lesson

Simulator passes can hide over-broad concept evidence. When one persona fails at `0` concepts and another passes too quickly, inspect both transcripts: the correct fix may need both missing evidence and stricter evidence.
