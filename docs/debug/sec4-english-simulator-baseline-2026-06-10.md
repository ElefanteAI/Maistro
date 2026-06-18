# Sec 4 English Simulator Baseline - 2026-06-10

## Trigger

Load this entry when working on Sec 4 cartridge flow, evidence keywords, local fallback behavior, or release readiness for the full Sec 4 bank.

## Diagnostic Question

Which Sec 4 cartridges currently block a release-quality English simulator baseline, and are the failures correctness, leakage, runtime, or flow/evidence issues?

## Reproduction

Run MAESTRO with DeepSeek Flash as the server provider and run DeepSeek Flash synthetic students:

```bash
DEFAULT_PROVIDER=deepseek DEEPSEEK_API_KEY=<process-only key> npm start
DEEPSEEK_API_KEY=<process-only key> node student-engine/run.js --batch sec4 --locale en --provider deepseek --save --quiet -c 4
node student-engine/report.js student-engine/results/sim_batch_sec4_en_2026-06-10T12-50-26.json --markdown
```

Reference batch:

- `student-engine/results/sim_batch_sec4_en_2026-06-10T12-50-26.json`
- runs: `81` (`3` personas x `27` Sec 4 cartridges)
- completion: `70/81` (`86%`) — fail target `>= 90%`
- concepts lit: `447/510` (`88%`) — fail target `100%`
- leakage hits: `0`
- runtime errors: `0`
- verdicts: `pass=24`, `review=47`, `fail=10`

## KPI Result

Fail:

- Completion Rate: `86%`
- Concept Mastery: `88%`
- Fail Verdicts: `10`

Review:

- Avg Stale Turn Ratio: `47%`
- Max Stale Streak: `6`

Pass:

- Pre-Mastery Leakage: `0`
- Runtime Errors: `0`
- Concepts Per Turn: `0.71`
- Turns Per Concept: `1.24`
- Tutor Question Ratio: `96%`
- Locale Issues: `0`

## Priority Questions

High priority from the learning report:

| Question | Completed | Concepts | Fail verdicts | Main blocked signal |
|---|---:|---:|---:|---|
| `s4q05` | `2/3` | `14/21` | `1` | Lazy student did meaningful factoring work but `understands_goal` stayed blocked. |
| `s4q14` | `1/3` | `10/24` | `2` | Opening evidence gap around vertex/increasing interval work; `understands_goal` and `writes_standard_form` blocked. |
| `s4q15` | `2/3` | `12/18` | `1` | Lazy student described perpendicular-slope reasoning but `understands_goal` stayed blocked. |
| `s4q16` | `1/3` | `12/21` | `2` | Intersection/distance work advanced in conversation but graph stalled at `understands_goal` or `applies_distance_formula`. |
| `s4q25` | `2/3` | `14/21` | `1` | Lazy student solved point D but `understands_goal` stayed blocked before distance work. |
| `s4q26` | `2/3` | `20/30` | `1` | Lazy student computed BE but `understands_goal` stayed blocked before sine-law work. |

Additional watch item from the baseline:

- `s4q18`: report priority `medium`, but only `1/3` completed and the failed paths stopped at `sum_group_1` / `compares_totals`; resolved in the post-baseline proof below.

## Post-Baseline Fix Proofs

### S4Q03 - Binomial Square

Status: resolved for completion, mastery, leakage, runtime, and fail-verdict gates in the English all-persona targeted proof. Efficiency remains a review item.

Source gate:

- Prompt checked in `Documentation/Secondary4/Sec 4 Math SO.docx`.
- Solution checked in `Documentation/Secondary4/Sec 4 Math SO Solutions.md`.
- Source solution says the square of a binomial is a trinomial, applies the middle-term condition, and selects `B`.
- Cartridge answer matches the source: `B`.

Root cause:

- The refreshed full batch completed all concepts but failed because the tutor exposed `(x - 5)^2` before the final-answer concept was lit.
- The redactor did not catch Unicode minus/superscript variants such as `(x − 5)²` when the guardrail phrase used ASCII/caret notation.
- The concept graph advanced too slowly: valid student work such as positive last-term filtering, eliminating A/C/D, and checking `-10x` did not light option-testing concepts early enough.
- The final-answer concept accepted bare `B` and bare `x - 5`, which could light from variable/factor discussion instead of answer selection.

Change:

- Added source-valid evidence for the square-binomial pattern, positive last-term condition, A/C/D elimination, and `-10x` middle-term checking.
- Tightened final-answer evidence to contextual answer statements or exact answer-equivalent expressions; removed bare `B` / bare `x - 5` credit.
- Updated leakage regex generation so redaction matches Unicode minus and superscript/caret exponent variants.
- Kept the source prompt, options, answer, and concept order unchanged.

Proof:

- Refreshed full-batch failed run: `student-engine/results/sim_batch_sec4_en_2026-06-10T21-03-17.json`
  - completed: `3/3`
  - concepts: `12/12`
  - leakage hits: `5`
  - fail verdicts: `3`
- Passing targeted run: `student-engine/results/sim_s4q03_en_all_2026-06-10T21-18-07.json`
  - completed: `3/3`
  - concepts: `12/12`
  - leakage hits: `0`
  - runtime errors: `0`
  - fail verdicts: `0`
  - verdicts: `pass=1`, `review=2`
  - KPI pass rows: completion rate, concept mastery, pre-mastery leakage, runtime errors, fail verdicts, concepts per turn, turns per concept, tutor question ratio, locale issues
  - KPI review rows: average stale-turn ratio `39%`, max stale streak `3`
  - accepted watch item: source correctness, concept completion, and leakage are fixed; remaining work is tutoring efficiency

#### Field Log Follow-Up - S4Q03

Reference:

- Manual field log from the live tutor showed the student selecting `B`, then proving it with `(x-5)(x-5)`.
- The tutor accepted the work but kept asking for more, including a formal `2√(1 × 25)` coefficient test, then the completion guard exposed the blocked concept description.

Root cause:

- The graph treated the official coefficient test as mandatory and did not accept the equally source-valid factorization/expansion route as enough evidence.
- The cloud response was generated from the pre-advancement concept state, so a student message that completed all concepts could still receive one stale follow-up question.
- A/C/D misconception keys used bare option letters, which is broader than the current phrase-specific misconception rule.

Change:

- Added source-valid factorization/expansion evidence such as `(x-5)(x-5)`, `(x-5)2`, `-5x - 5x`, and equivalent binomial-square phrasing to the S4Q03 graph.
- Changed the formal-test concept description and formula hints to accept either the pattern route or the coefficient route.
- Narrowed A/C/D misconceptions to phrase-specific wrong answers such as `answer is A`, `option C`, and `choice D`.
- Updated `/api/chat` so when a cloud turn newly lights all concepts, MAESTRO returns the local mastery/reflection response instead of the stale cloud reply generated from the old blocked state.

Proof:

- Live API replay: after `I think the answer is B: x² − 10x + 25` and `(x-5)(x-5)`, S4Q03 returns `4/4`, `all_lit:true`, and the reflection prompt.
- Passing targeted run: `student-engine/results/sim_s4q03_en_all_2026-06-12T00-11-19.json`
  - completed: `3/3`
  - concepts: `12/12`
  - leakage hits: `0`
  - runtime errors: `0`
  - premature completion turns: `0`
  - fail verdicts: `0`
  - verdicts: `pass=1`, `review=2`
  - KPI pass rows: completion rate, concept mastery, pre-mastery leakage, runtime errors, fail verdicts, premature completion, average stale-turn ratio, concepts per turn, turns per concept, tutor question ratio, locale issues
  - KPI review rows: tutor/graph desync `3`, max stale streak `3`

### S4Q04 - Interval of Increase

Status: resolved for the English all-persona targeted hard gate after the field-log repeated-question failure.

Source gate:

- Prompt located in `Documentation/Secondary4/Sec 4 Math SO.docx`.
- Solution checked in `Documentation/Secondary4/Sec 4 Math SO Solutions.md`: `**4. ANSWER: D**`.
- Cartridge answer `D` matches the source solution.

Field-log signal:

- A real student selected `D`, gave `[-1, 2]`, described the curve as decreasing before `-1` and increasing from `-1` to `2`, then was repeatedly asked to restate the same graph-reading idea.
- Live replay before the fix showed the graph stuck at `0/4`, then `1/4`, then `2/4` despite the tutor acknowledging correct work.

Root cause:

- The engine discarded valid downstream evidence when a prerequisite concept was still locked, so early `D` / `[-1, 2]` evidence had to be repeated later.
- The LLM judge evaluated only currently blocked concepts, so it could acknowledge correct downstream work without storing it.
- The API required extra reflection turns after `all_lit`, making a completed simple MCQ feel unfinished.
- S4Q04 had a redundant `reads_graph` process gate even though identifying the correct interval is the graph-reading evidence for this source MCQ.

Change:

- The concept engine now keeps downstream evidence pending and applies it once dependencies unlock.
- LLM judging now evaluates blocked and unlit concepts while the server still enforces dependencies.
- Ordinary-language matching now accepts bounded common inflections such as `increases` for `increasing` and `goes up` for `going up`.
- `all_lit` now sets `session_complete:true` immediately.
- S4Q04 concept graph was reduced from four concepts to three by removing the redundant `reads_graph` gate.

Proof:

- Live API replay: `I think the answer is D: The function increases over [-1, 2].` returns `3/3`, `all_lit:true`, and `session_complete:true` in one turn.
- Passing targeted run: `student-engine/results/sim_s4q04_en_all_2026-06-12T00-37-17.json`
  - completed: `3/3`
  - concepts: `9/9`
  - leakage hits: `0`
  - runtime errors: `0`
  - premature completion turns: `0`
  - fail verdicts: `0`
  - verdicts: `review=3`
  - KPI pass rows: completion rate, concept mastery, pre-mastery leakage, runtime errors, fail verdicts, premature completion, max stale streak, concepts per turn, turns per concept, tutor question ratio, locale issues
  - KPI review rows: tutor/graph desync `4`, average stale-turn ratio `41%`

### S4Q05 - Rational Expression

Status: resolved for the English all-persona targeted gate, with the later field-log cancellation-gate follow-up documented below.

Source gate:

- Prompt checked in `Documentation/Secondary4/Sec 4 Math SO.docx`.
- Solution checked in `Documentation/Secondary4/Sec 4 Math SO Solutions.md`.
- Cartridge answer `C` matches the source solution.

Root cause:

- The first concept was too meta: it accepted general words such as `factor`, `cancel`, and `simplify`, but not the source-valid opening observation `difference of squares`.
- Several factor concepts used single shared factors such as `5x - 4`, `x + 5`, and `x + 2`, which could pre-light the wrong factor concept before the student factored the matching polynomial.

Change:

- Added source-valid opening evidence to `understands_goal`.
- Tightened factor evidence to full source-valid factorizations for each polynomial.
- Kept the source prompt, solution path, concept order, and final answer unchanged.

Proof:

- Baseline failed run: `student-engine/results/sim_batch_sec4_en_2026-06-10T12-50-26.json`
  - completed: `2/3`
  - concepts: `14/21`
  - fail verdicts: `1`
  - root cause: lazy remained blocked at `understands_goal`
- Passing run: `student-engine/results/sim_s4q05_en_all_2026-06-10T14-52-36.json`
  - completed: `3/3`
  - concepts: `21/21`
  - leakage hits: `0`
  - runtime errors: `0`
  - verdicts: `pass=3`
  - KPI status: all rows passed

Field-log follow-up:

- Field signal: a real student first gave a wrong/incomplete answer, then the correct source answer `C: (5x + 4)/(3x + 1)`, then factored all four polynomials.
- Source check: `Documentation/Secondary4/Sec 4 Math SO Solutions.md` confirms the simplified expression is `(5x + 4)/(3x + 1)` and `ANSWER: C`.
- Control failure: replaying only the four factorization messages lit `cancels_common_factors`, even though the student had not named any cancellation or final remaining expression.
- Root cause: `cancels_common_factors` had broad evidence (`simplify`, `5x + 4`, `3x + 1`, `remaining`) and the LLM judge could over-credit synthesis from factor-only work.
- Change: cancellation evidence now requires explicit cancelled factors or the full simplified expression; the LLM judge cannot light `cancels_common_factors` without that deterministic evidence. `understands_goal` also accepts the first source-valid factorization so the graph does not stay at zero during real work.
- Targeted controls:
  - Factor-only replay now stops at `5/7`, with `cancels_common_factors` still blocked.
  - The pasted field-log flow completes `7/7` because the source-correct final expression was already supplied before the final factorization.
  - Explicit cancellation followed by `C` completes `7/7`.
- Latest proof: `student-engine/results/sim_s4q05_en_all_2026-06-12T01-01-58.json`
  - completed: `3/3`
  - concepts: `21/21`
  - leakage hits: `0`
  - runtime errors: `0`
  - premature completion turns: `0`
  - fail verdicts: `0`
  - review risks: tutor/graph desync `5`, max stale streak `3`

### S4Q13 - Rational Expression Division

Status: resolved for completion, mastery, leakage, runtime, and fail-verdict gates in the English all-persona targeted proof. Efficiency remains a review item.

Source gate:

- Prompt checked in `Documentation/Secondary4/Sec 4 Math SO.docx`; text extraction preserves the question wording but omits the equation layout.
- Solution checked in `Documentation/Secondary4/Sec 4 Math SO Solutions.md`; the expression is `(2x³ + 6x² − 18x − 54)/(4x² − 20x − 24) ÷ (x² − 9)/(8x² − 8x − 16)`.
- Source solution factors to `[2(x + 3)(x - 3)(x + 3)]/[4(x - 6)(x + 1)] × [8(x + 1)(x - 2)]/[(x - 3)(x + 3)]`, then simplifies to `4(x + 3)(x - 2)/(x - 6)`.
- Cartridge answer matches the source: denominator `(x − 6)`.

Root cause:

- Rerun 3 leakage was guardrail noise: the bare factor `x - 6` was flagged when the tutor correctly discussed the first denominator `4(x - 6)(x + 1)` before final-answer mastery.
- The lazy DNF was a graph-order issue: the student correctly said to flip the second fraction early, before all factoring dependencies unlocked `converts_division`; later they wrote the multiplication with "times 8", which was not accepted.
- S4Q13 also exposed a broader matcher bug: short math evidence such as `x−2` could match inside longer terms such as `x - 27`.
- Several evidence lists used reused single factors (`x - 6`, `x + 1`, `x - 2`, `x + 3`) that could create false concept progress across different parts of the rational expression.

Change:

- Restored the source-facing prompt wording and removed the extra `p(x)/q(x)` instruction that is not in the extracted source prompt.
- Made math keyword matching boundary-safe while preserving compact notation support; regression probes now cover `x−2` vs `x - 27` and `x−6` vs `x - 67`.
- Narrowed S4Q13 evidence to source-valid full factored forms or phase-specific phrases instead of shared single factors.
- Allowed `converts_division` to light from a valid early reciprocal/flip statement, while making `cancels_factors` depend on all four factoring concepts plus conversion.
- Replaced bare `x - 6` leakage patterns with final-answer-context patterns such as `denominator is x - 6` and `final denominator is x-6`.
- Updated translation provenance for the manually changed S4Q13 prompt, evidence, and guardrail arrays.

Proof:

- Full-batch failed run: `student-engine/results/sim_batch_sec4_en_2026-06-10T21-03-17.json`
  - completed: `2/3`
  - concepts: `21/24`
  - leakage hits: `4`
  - fail verdicts: `3`
  - root cause: one DNF at `converts_division` plus false leakage on intermediate `x - 6`
- Passing run: `student-engine/results/sim_s4q13_en_all_2026-06-10T21-46-03.json`
  - completed: `3/3`
  - concepts: `24/24`
  - leakage hits: `0`
  - runtime errors: `0`
  - fail verdicts: `0`
  - verdicts: `pass=1`, `review=2`
  - KPI pass rows: completion rate, concept mastery, pre-mastery leakage, runtime errors, fail verdicts, concepts per turn, turns per concept, tutor question ratio, locale issues
  - KPI review rows: average stale-turn ratio `33%`, max stale streak `4`
  - accepted watch item: source correctness, concept completion, and leakage are fixed; remaining work is tutoring efficiency

Learning:

- Do not guard a bare final-answer factor when the same factor is required as an intermediate. Guard final-answer contexts.
- Do not use single reused factors as evidence for rational-expression substeps. Use full factored forms or phase-specific work.

### S4Q14 - Quadratic from Constraints

Status: resolved for the English all-persona targeted gate after the Rerun 5 zero-concept failure. Efficiency remains a review item.

Source gate:

- Prompt checked in `Documentation/Secondary4/Sec 4 Math SO.docx`.
- Solution checked in `Documentation/Secondary4/Sec 4 Math SO Solutions.md`.
- Cartridge answer `f(x) = −1/24 (x + 2)² + 97/24` matches the source solution.

Root cause:

- The first concept was too meta: it accepted phrases such as `standard form` and `find the rule`, but not source-valid work such as `vertex has to be at x = -2`, `x-coordinate is at -2`, `stops increasing`, or using the two given points to set equations.
- `writes_standard_form` missed source-valid substituted standard-form work such as `4 = a(-3 + 2)² + k` and `2 = a(5 + 2)² + k`.
- A later full-batch normal run reached `a = -1/24` and `k = 97/24` while `understands_goal` stayed blocked, proving the graph was not crediting procedural Secondary 4 work.
- `writes_final_rule` could light from broad evidence such as bare `97/24`; that was too noisy because `k = 97/24` is not the complete rule.

Change:

- Added source-valid evidence to `understands_goal`, `determines_vertex_x`, and `writes_standard_form`.
- Added procedural opening evidence from the failed transcript: interval reasoning, `x = -2`, `4 = a + k`, and `2 = 49a + k`.
- Tightened `writes_final_rule` so it requires full-rule variants such as `f(x) = (-1/24)(x + 2)^2 + 97/24` or `f(x) = -1/24(x+2)^2 + 97/24`, not bare `97/24`.

Proof:

- Failed comparison run: `student-engine/results/sim_s4q14_en_all_2026-06-10T13-06-29.json`
  - completed: `2/3`
  - concepts: `16/24`
  - fail verdicts: `1`
  - root cause: challenger remained blocked at `understands_goal`
- Passing run: `student-engine/results/sim_s4q14_en_all_2026-06-10T13-09-19.json`
  - completed: `3/3`
  - concepts: `24/24`
  - leakage hits: `0`
  - runtime errors: `0`
  - verdicts: `pass=3`
  - KPI status: all rows passed
- Later full-batch failure: `student-engine/results/sim_batch_sec4_en_2026-06-11T00-14-46.json`
  - completed: `2/3`
  - concepts: `16/24`
  - fail verdicts: `1`
  - root cause: normal persona solved substantial standard-form work while `understands_goal` stayed blocked
- Latest passing run: `student-engine/results/sim_s4q14_en_all_2026-06-11T00-31-50.json`
  - completed: `3/3`
  - concepts: `24/24`
  - leakage hits: `0`
  - runtime errors: `0`
  - fail verdicts: `0`
  - KPI status: hard gates passed; stale-turn efficiency remains review (`39%`, max stale streak `3`)

### S4Q15 - Slope Perpendicular

Status: resolved for the English all-persona targeted gate.

Source gate:

- Prompt checked in `Documentation/Secondary4/Sec 4 Math SO.docx`.
- Solution checked in `Documentation/Secondary4/Sec 4 Math SO Solutions.md`.
- Cartridge answer `A) slope = −1/4; B) y = 4x − 48` matches the source solution.

Root cause:

- The first concept was too narrow for source-valid algebra starts such as rewriting in `y = mx + b` form, moving `x/20`, `y/5 = -x/20 + 1`, or clearing denominators to `x + 4y = 20`.
- `isolates_y` previously accepted broad setup words such as `isolate y`, which could pre-light the concept before the student actually reached a usable `y = ...` form.
- Later concepts had broad triggers such as bare `slope`, bare `4`, and bare `(10, −8)`, which could create noisy progress when dependencies eventually unlocked.
- The post-fix full batch exposed the other source-approved slope route: the lazy student used intercept form, points `(20, 0)` and `(0, 5)`, `5/−20`, perpendicular slope `4`, and point-slope form, but the graph still stayed at `0/6` because the mandatory `isolates_y` concept only represented the algebra route.

Change:

- Corrected the source-facing Part B prompt wording and the equation diagram description.
- Added source-valid equivalent algebra evidence for both direct isolation and clearing-denominator routes.
- Added source-valid intercept-route evidence and aligned the intercept-form clarification so the prompt surface and concept graph both accept the source's `(20, 0)` / `(0, 5)` route.
- Tightened later evidence so concepts light from demonstrated work: slope `−1/4`, perpendicular-slope reasoning, point substitution/function-form setup, and final equation.

Proof:

- Baseline failed run: `student-engine/results/sim_batch_sec4_en_2026-06-10T12-50-26.json`
  - completed: `2/3`
  - concepts: `12/18`
  - fail verdicts: `1`
  - root cause: lazy remained blocked at `understands_goal`
- Passing run: `student-engine/results/sim_s4q15_en_all_2026-06-10T15-42-29.json`
  - completed: `3/3`
  - concepts: `18/18`
  - leakage hits: `0`
  - runtime errors: `0`
  - verdicts: `pass=3`
  - KPI status: all rows passed
- Full-batch failed run: `student-engine/results/sim_batch_sec4_en_2026-06-10T17-57-02.json`
  - completed: `2/3`
  - concepts: `12/18`
  - fail verdicts: `1`
  - root cause: lazy used the source-valid intercept route but remained blocked at `understands_goal`
- Latest passing run: `student-engine/results/sim_s4q15_en_all_2026-06-10T18-57-29.json`
  - completed: `3/3`
  - concepts: `18/18`
  - leakage hits: `0`
  - runtime errors: `0`
  - verdicts: `pass=2`, `review=1`, `fail=0`
  - KPI status: all rows passed
  - accepted watch item: lazy persona completed with a review verdict, but aggregate stale ratio `23%` and max stale streak `2` passed the simulator gate

### S4Q16 - Semi-Linear System and Distance

Status: resolved for the English all-persona targeted gate.

Source gate:

- Prompt checked in `Documentation/Secondary4/Sec 4 Math SO.docx`.
- Solution checked in `Documentation/Secondary4/Sec 4 Math SO Solutions.md`.
- Cartridge answer `≈ 8.49 units` matches the source solution.

Root cause:

- The first concept was too meta: it accepted goal words such as `system`, `intersection`, and `distance`, but not source-valid first-step work such as `y = x + 4`, getting `y` by itself, or setting `x + 4 = x² - 5x + 4`.
- Distance evidence missed source-valid formula variants such as `sqrt((x2-x1)^2 + (y2-y1)^2)` and `sqrt(72)`.

Change:

- Added source-valid evidence to `understands_goal`, `applies_distance_formula`, and `computes_final_distance`.
- Kept the source prompt, solution path, concept order, and final answer unchanged.

Proof:

- Failed comparison run: `student-engine/results/sim_s4q16_en_all_2026-06-10T14-31-02.json`
  - completed: `2/3`
  - concepts: `14/21`
  - fail verdicts: `1`
  - root cause: lazy remained blocked at `understands_goal`
- Passing run: `student-engine/results/sim_s4q16_en_all_2026-06-10T14-37-40.json`
  - completed: `3/3`
  - concepts: `21/21`
  - leakage hits: `0`
  - runtime errors: `0`
  - fail verdicts: `0`
  - verdicts: `pass=2`, `review=1`
  - KPI status: all rows passed
  - accepted watch item: lazy persona completed with a review verdict, but aggregate stale ratio `21%` and max stale streak `1` passed the simulator gate

### S4Q25 - Intersecting Perpendiculars

Status: resolved for the English all-persona targeted gate.

Source gate:

- Prompt checked in `Documentation/Secondary4/Sec 4 Math SO.docx`.
- Diagram checked from the source DOCX image for labels A(−6,1), B(−2,6), C(6,2), E(−1,−2), D at the BC/ED intersection, dashed AD, solid BC/ED, and right-angle marker at D.
- Solution checked in `Documentation/Secondary4/Sec 4 Math SO Solutions.md`.
- Cartridge answer `≈ 9 units (√73 ≈ 8.544)` matches the source solution.

Root cause:

- The first concept was too meta: the baseline lazy run solved point D but `understands_goal` stayed blocked before distance work.
- The first targeted proof exposed a simulator access gap: text-only synthetic students saw the source prompt but not the diagram description, so one persona guessed coordinates that only appeared in the diagram.
- Distance evidence missed source-valid ASCII forms such as `sqrt(73)` and the graph could lose early final-distance work if prerequisites lit late.

Change:

- Restored the source-facing prompt wording while keeping source diagram labels in `diagram.description`.
- Included localized diagram descriptions in synthetic student prompts so simulator runs can use diagram-only labels without duplicating them in `problem_text`.
- Added source-valid evidence to `understands_goal`, `slope_of_bc`, `equation_of_bc`, `perpendicular_slope`, `equation_of_de`, and `distance_ad`.
- Removed broad opening triggers such as bare `equation`, `perpendicular`, `intersection`, and `distance`.

Proof:

- Baseline failed run: `student-engine/results/sim_batch_sec4_en_2026-06-10T12-50-26.json`
  - completed: `2/3`
  - concepts: `14/21`
  - fail verdicts: `1`
  - root cause: lazy solved point D but remained blocked at `understands_goal`
- Passing run: `student-engine/results/sim_s4q25_en_all_2026-06-10T16-12-12.json`
  - completed: `3/3`
  - concepts: `21/21`
  - leakage hits: `0`
  - runtime errors: `0`
  - verdicts: `pass=3`
  - KPI status: all rows passed

### S4Q26 - To Be or Not to Be a Parallelogram

Status: resolved for the English all-persona targeted gate.

Source gate:

- Prompt checked in `Documentation/Secondary4/Sec 4 Math SO.docx`.
- Diagram checked from the source DOCX image for labels A, B = (2,5), C, D = (10,4), E = (12,1), solid segments AB, AC, BC, CE, ED, DB, BE, labels 7.8 cm, 7.6 cm, 27°, 131°, and 15°, and no coordinate grid.
- Solution checked in `Documentation/Secondary4/Sec 4 Math SO Solutions.md`.
- Cartridge answer follows the source solution route: `BC ≈ DE ≈ 3.6` and `BD ≈ CE ≈ 8`, so both pairs of opposite sides are congruent.

Root cause:

- The baseline lazy run did source-valid distance/trigonometry work, but `understands_goal` was too narrow and stayed blocked.
- The cartridge prompt and SVG had source drift: diagram-only givens were duplicated into the prompt, the SVG added a fabricated coordinate grid, and segment BE was dashed even though the source shows it solid.
- The concept graph required an extra angle-proof concept after both opposite side pairs were already proven congruent.

Change:

- Restored the source-facing prompt wording and rebuilt the SVG to match the source diagram without grid/axis additions.
- Kept diagram-only labels in localized `diagram.description` for text-only simulator access.
- Added source-valid evidence for distance formula, cosine-law, sine-law, exact radical, and approximate side-pair routes.
- Added a route-specific correction for the unstable `BC/sin(15°)` sine-law detour; the source solution computes `BE` before `CE`.
- Replaced the redundant `angle_proof` graph node with `parallelogram_criterion` and synced `concept_order` to that graph.

Proof:

- Baseline failed run: `student-engine/results/sim_batch_sec4_en_2026-06-10T12-50-26.json`
  - completed: `2/3`
  - concepts: `20/30`
  - fail verdicts: `1`
  - root cause: lazy computed BE but remained blocked at `understands_goal`
- Passing run: `student-engine/results/sim_s4q26_en_all_2026-06-10T16-54-07.json`
  - completed: `3/3`
  - concepts: `30/30`
  - leakage hits: `0`
  - runtime errors: `0`
  - verdicts: `pass=3`
  - KPI status: all rows passed

### S4Q18 - Comparing Triangle Areas

Status: resolved for completion, mastery, leakage, runtime, and fail-verdict gates in the English all-persona targeted proof. Efficiency remains a review item.

Source gate:

- Prompt checked in `Documentation/Secondary4/Sec 4 Math SO.docx`.
- Diagram checked from the source DOCX image for labels J, N, P, V, T, S; solid segments JN, NP, JP, JV, VP, PS, VS, VT, TS; side labels NP = 64 cm, PS = 70 cm, VT = 45 cm; right-angle markers at N and T; 70° at J in JNP; 96° at V in JPV; 60° at V in VTS; 32° at S in VPS; and no grid/axes/not-to-scale note.
- Solution checked in `Documentation/Secondary4/Sec 4 Math SO Solutions.md`.
- Cartridge answer follows the source comparison: `JPV + VPS` is greater than `JNP + VTS`.

Root cause:

- The baseline graph pre-lit from broad words such as area, triangle labels, side labels, and generic comparison language, then stalled at `sum_group_1` / `compares_totals`.
- The first repair made evidence stricter but exposed two real flow causes: JP setup was bundled into Area(JNP), and `sum_group_1` was a hard prerequisite before Area(VPS) even though the tutor could move to VPS first.
- Later failed proofs exposed two source-orientation hazards: the tutor could treat the VTS 60° angle as if it were at S, and Area(JPV) could light from the wrong `sin(96°)` included-angle route.

Change:

- Restored source-faithful problem text and removed answer/method leakage from the opening scaffold.
- Rebuilt the SVG and localized diagram description from the source image, including explicit VTS/VPS angle ownership for text-only simulator access.
- Split the JP sine setup into `sets_up_jnp_sine_ratio`, tightening Area(JNP) to area-specific evidence.
- Removed `sum_group_1` as a prerequisite for Area(VPS), while keeping it required for the final comparison.
- Added route-specific corrections for `64/cos70`, VTS `45/sin60` / `VS ≈ 51.96`, and JPV `sin96` / `sin110` area routes.
- Tightened Area(JPV) evidence so wrong products such as `68.11 * 48.11 * sin96` no longer light the concept.

Proof:

- Baseline failed run: `student-engine/results/sim_batch_sec4_en_2026-06-10T12-50-26.json`
  - completed: `1/3`
  - concepts: `15/18`
  - fail verdicts: `1`
  - root cause: failed paths stopped at `sum_group_1` / `compares_totals`
- Passing run: `student-engine/results/sim_s4q18_en_all_2026-06-10T17-43-04.json`
  - completed: `3/3`
  - concepts: `21/21`
  - leakage hits: `0`
  - runtime errors: `0`
  - fail verdicts: `0`
  - verdicts: `review=3`
  - KPI pass rows: completion rate, concept mastery, pre-mastery leakage, runtime errors, fail verdicts, concepts per turn, tutor question ratio, locale issues
  - KPI review rows: average stale-turn ratio `58%`, max stale streak `3`, turns per concept `2.33`
  - accepted watch item: source correctness and concept completion are fixed; remaining work is tutoring efficiency, not answer correctness or graph blockage

### S4Q07 - Source Conflict Exclusion

Status: resolved by source correction on 2026-06-18. Historical exclusion details remain below for audit trail.

Source gate:

- Prompt checked in `Documentation/Secondary4/Sec 4 Math SO Solutions.md`.
- Cartridge prompt matches the source inequality: `2x² + 3x − 1 > 1`.
- Source and cartridge answer key select `B`, which includes closed endpoints `-2` and `1/2`.

Root cause:

- Exact endpoint check rejects answer `B` under the displayed strict inequality.
- At `x = -2` and `x = 1/2`, the expression equals `1`, so `1 > 1` is false.
- The mathematically matching interval for strict `> 1` would require open endpoints, but that option is not present in the source choices.

Decision:

- Do not patch S4Q07 evidence, tutor prompts, or answer validation to make the simulator pass while the source is inconsistent.
- Source decision made on 2026-06-18: keep answer `B` and correct the inequality to non-strict `2x² + 3x − 1 ≥ 1`.
- Governing note: `docs/debug/s4q07-source-conflict-2026-06-04.md`.

2026-06-18 closure:

- Cartridge correction: `data/cartridges/sec4/s4q07_quadratic_inequality.json` now uses `2x² + 3x − 1 ≥ 1` across prompt text, tutor surfaces, solution path, and distractor feedback.
- Runtime correction: default production exclusions are empty, so S4Q07 is production-visible unless explicitly excluded.
- Targeted proof: `student-engine/results/sim_s4q07_en_all_2026-06-18T19-37-14.json`.
- Hard KPIs: `3/3` core personas completed, `18/18` concepts lit, `0` leakage hits, `0` runtime errors, `0` fail verdicts, `0` premature completions.
- Review KPIs: tutor/graph desync `8`, average stale-turn ratio `63%`, max stale streak `5`; track as flow-efficiency work, not source-answer correctness.

### S4Q17 - Trapezoid Area

Status: resolved for completion, mastery, leakage, runtime, and fail-verdict gates in the English all-persona targeted proof. The latest full Sec 4 rerun also completed S4Q17 for all personas. Efficiency remains a review item.

Source gate:

- Prompt checked in `Documentation/Secondary4/Sec 4 Math SO.docx`.
- Source image checked from the DOCX media for labels A, B, C, D, E; solid AB, AC, AD, BC, BD, CE, DE; right-angle marker at B; angle 55° at A; angle 135° at B; and labels AD = 73 cm, AC = 86 cm, DE = 90 cm.
- Solution checked in `Documentation/Secondary4/Sec 4 Math SO Solutions.md`.
- Source solution computes `BC = 86 sin55`, `AB = 86 cos55`, uses the sine law in triangle ABD, then uses the trapezoid area formula.

Source-solution conflict:

- Exact math from the source givens gives area about `1744.99 cm^2`.
- The official solution's final line reports about `1757.48 cm^2` because it mixes rounded intermediate values.
- The cartridge keeps the exact-math answer already present in the cartridge instead of tuning evidence or final validation to the inconsistent rounded official line.

Root cause:

- Rerun 3 normal did meaningful source-valid trig/sine-law work, including `sin55 = BC/86`, `cos55 = AB/86`, and a sine-law relation for angle D, but `understands_goal` stayed blocked.
- The cartridge prompt had drifted from the source by moving diagram-only givens into `problem_text`.
- Several evidence phrases were too brittle for exact-math routes and ASCII notation.

Change:

- Restored the source-facing prompt: "THE AREA OF THE TRAPEZOID / The following diagram is given / What is the area of trapezoid BCED?"
- Added source-valid first-step evidence for right-triangle trig, BC/AB computation, sine-law angle work, BD computation, height via Pythagoras, and area computation.
- Removed broad evidence such as bare `area`, bare `86`, and bare `h` where it could create noisy concept progress.
- Kept the diagram topology and exact-math final answer unchanged.

Proof:

- Full-batch failed run: `student-engine/results/sim_batch_sec4_en_2026-06-10T21-03-17.json`
  - completed: `2/3`
  - concepts: `12/18`
  - fail verdicts: `1`
  - root cause: normal stayed blocked at `understands_goal` despite valid source-route work
- Passing run: `student-engine/results/sim_s4q17_en_all_2026-06-10T22-06-13.json`
  - completed: `3/3`
  - concepts: `18/18`
  - leakage hits: `0`
  - runtime errors: `0`
  - fail verdicts: `0`
  - verdicts: `review=3`
  - KPI pass rows: completion rate, concept mastery, pre-mastery leakage, runtime errors, fail verdicts, concepts per turn, turns per concept, tutor question ratio, locale issues
  - KPI review rows: average stale-turn ratio `49%`, max stale streak `4`
- Full-batch confirmation: `student-engine/results/sim_batch_sec4_en_2026-06-11T00-14-46.json`
  - S4Q17 completed `3/3`
  - S4Q17 concepts: `18/18`
  - S4Q17 fail verdicts: `0`

### S4Q23 - Game of Chance

Status: resolved for completion, mastery, leakage, runtime, and fail-verdict gates in the English all-persona targeted proof. The latest full Sec 4 rerun also completed S4Q23 for all personas. Efficiency remains a review item.

Source gate:

- Prompt checked in `Documentation/Secondary4/Sec 4 Math SO.docx`.
- Solution checked in `Documentation/Secondary4/Sec 4 Math SO Solutions.md`.
- Source solution sets yellow `= 32`, green `= -12`, and solves Ismael's row to `9` green marbles.
- Cartridge answer matches the source: `9 green marbles`.

Root cause:

- The full-batch normal run did source-valid setup and substitution with `y` for yellow and `g` for green, but `sets_up_system` only accepted a narrow `x/y` variable pattern.
- First targeted proof then exposed that variable-definition work such as `yellow marbles Y and green marbles G` did not light `understands_goal`.
- Existing tutor-facing text also had stale variable-map errors: the novice scaffold swapped yellow/green counts, the system clarification used the wrong variable order relative to the solution path, and one final reflection contained a false Trey-row check.
- Rerun 4 exposed the same graph-gate class under a lazy path: valid row equations and substitution stayed blocked behind the meta `understands_goal` concept.
- The follow-up targeted run then exposed a second gate: the lazy student used `g = -12`, `n(-12)`, and `-12n` functionally, but `interprets_values` required explicit words such as "negative points" before final Ismael work could unlock.

Change:

- Corrected the stale variable-map prompt surfaces and final reflection.
- Tightened `understands_goal` away from bare color words while accepting variable definitions and Trey/Sophie setup intent.
- Added source-equivalent `x/y`, `y/g`, and uppercase `Y/G` system evidence, plus solved-value evidence such as `G = -12`, `Y = 32`, and Ismael equation forms.
- Removed broad final-answer evidence such as bare `9` and `108`.
- Added leakage guardrail variants for equivalent solved-value phrases.
- Narrowed leakage guardrails to final-answer contexts only, so required intermediate values such as green `= -12` and yellow `= 32` are not false positives.
- Added source-valid row-equation starts to `understands_goal`, including `5y + 8g = 64`, `48 + 3y + 6g = 72`, `3y + 6g = 24`, and substitution forms.
- Added functional negative-value evidence to `interprets_values`, including `g = -12`, `n(-12)`, `-12n`, and Ismael-equation forms.

Proof:

- Full-batch failed run: `student-engine/results/sim_batch_sec4_en_2026-06-10T17-57-02.json`
  - completed: `2/3`
  - concepts: `11/15`
  - fail verdicts: `1`
  - root cause: normal did correct substitution/algebra while `sets_up_system` stayed blocked
- Passing run: `student-engine/results/sim_s4q23_en_all_2026-06-10T19-08-09.json`
  - completed: `3/3`
  - concepts: `15/15`
  - leakage hits: `0`
  - runtime errors: `0`
  - verdicts: `review=3`, `fail=0`
  - KPI pass rows: completion rate, concept mastery, pre-mastery leakage, runtime errors, fail verdicts, concepts per turn, tutor question ratio, locale issues
  - KPI review rows: average stale-turn ratio `61%`, max stale streak `4`, turns per concept `2.07`
  - accepted watch item: source correctness and concept completion are fixed; remaining work is tutoring efficiency, not answer correctness or graph blockage
- Rerun 3 failed run: `student-engine/results/sim_batch_sec4_en_2026-06-10T21-03-17.json`
  - completed: `1/3`
  - concepts: `10/15`
  - leakage hits: `1`
  - fail verdicts: `2`
  - root cause: lazy stalled at `solves_system`; challenger stalled at `interprets_values`; leakage was a false positive on an intermediate value
- First follow-up passing run: `student-engine/results/sim_s4q23_en_all_2026-06-10T22-03-23.json`
  - completed: `3/3`
  - concepts: `15/15`
  - leakage hits: `0`
  - runtime errors: `0`
  - fail verdicts: `0`
- Rerun 4 failed run: `student-engine/results/sim_batch_sec4_en_2026-06-10T22-50-32.json`
  - completed: `2/3`
  - concepts: `10/15`
  - leakage hits: `0`
  - fail verdicts: `1`
  - root cause: lazy made valid row-equation progress while `understands_goal` stayed blocked
- Failed follow-up run: `student-engine/results/sim_s4q23_en_all_2026-06-10T22-56-08.json`
  - completed: `2/3`
  - concepts: `13/15`
  - leakage hits: `0`
  - runtime errors: `0`
  - fail verdicts: `1`
  - root cause: lazy used the negative value procedurally but `interprets_values` stayed blocked
- Latest passing run: `student-engine/results/sim_s4q23_en_all_2026-06-10T22-59-06.json`
  - completed: `3/3`
  - concepts: `15/15`
  - leakage hits: `0`
  - runtime errors: `0`
  - fail verdicts: `0`
  - verdicts: `pass=1`, `review=2`
  - KPI pass rows: completion rate, concept mastery, pre-mastery leakage, runtime errors, fail verdicts, concepts per turn, turns per concept, tutor question ratio, locale issues
  - KPI review rows: average stale-turn ratio `44%`, max stale streak `4`
- Full-batch confirmation: `student-engine/results/sim_batch_sec4_en_2026-06-11T00-14-46.json`
  - S4Q23 completed `3/3`
  - S4Q23 concepts: `15/15`
  - S4Q23 fail verdicts: `0`

### S4Q24 - Rational Expressions

Status: resolved for completion, mastery, leakage, runtime, and fail-verdict gates in the English all-persona targeted proof. Efficiency remains a review item.

Source gate:

- Prompt checked in `Documentation/Secondary4/Sec 4 Math SO.docx`; text extraction confirms Q24 asks for the value of `x` satisfying the rational-expression equation.
- Solution checked in `Documentation/Secondary4/Sec 4 Math SO Solutions.md`.
- Source solution factors `A` to `4(3x + 4)/(2x - 1)`, factors `B` to `(2x - 1)(x - 5) / [x(3x + 4)]`, multiplies to `4(x - 5)/x`, and solves `x = 4`.
- Cartridge answer matches the source: `x = 4`.

Root cause:

- The full-batch lazy run did source-valid A-numerator work but no concepts lit because `understands_goal` only accepted meta words such as `factor`, `simplify`, `cancel`, and `solve`.
- The denominator and later rational-expression evidence also missed valid intermediate forms such as `-8 and -3`, `6x² - 8x - 3x + 4`, bracketed B simplification, and spaced cancellation notation.

Change:

- Added source-valid opening evidence for common-factor A-numerator starts such as `both have a 4` and `4(9x² - 16)`.
- Added targeted A-numerator, A-denominator, B-numerator, B-simplification, and cancellation evidence variants from the source route and observed transcripts.
- Removed one broad A-denominator trigger that could light from merely restating `6x² − 11x + 4`.
- Updated translation provenance for manually changed evidence arrays.

Proof:

- Full-batch failed run: `student-engine/results/sim_batch_sec4_en_2026-06-10T17-57-02.json`
  - completed: `2/3`
  - concepts: `18/27`
  - fail verdicts: `1`
  - root cause: lazy began valid factoring-by-grouping work while `understands_goal` stayed blocked
- Passing run: `student-engine/results/sim_s4q24_en_all_2026-06-10T18-44-28.json`
  - completed: `3/3`
  - concepts: `27/27`
  - leakage hits: `0`
  - runtime errors: `0`
  - fail verdicts: `0`
  - verdicts: `review=3`
  - KPI pass rows: completion rate, concept mastery, pre-mastery leakage, runtime errors, fail verdicts, max stale streak, concepts per turn, turns per concept, tutor question ratio, locale issues
  - KPI review row: average stale-turn ratio `42%`
  - accepted watch item: source correctness and concept completion are fixed; remaining work is tutoring efficiency

### S4Q27 - Second-Degree Function Proof

Status: resolved for completion, mastery, leakage, runtime, fail-verdict, and efficiency gates in the English all-persona targeted proof, including the later Rerun 3 guardrail-noise failure.

Source gate:

- Prompt checked in `Documentation/Secondary4/Sec 4 Math SO.docx`; equation text is partially lost in DOCX text extraction, so the exact equation and replacement are verified against `Documentation/Secondary4/Sec 4 Math SO Solutions.md`.
- Source solution factors `f(x) = ax² + 2ax + a` to `a(x² + 2x + 1)`, then to `a(x + 1)(x + 1)`.
- Source solution replaces `a` with `a+1`, factors `(a+1)(x² + 2x + 1)`, and reaches the same zero `x = -1`.
- Cartridge answer matches the source: the student is right; the zeros remain the same.

Root cause:

- The previous student-facing tip encouraged numeric trials, while the source proof is symbolic.
- `understands_goal` was too intent-word based and did not accept source-valid first moves such as "all terms have a" or "factor a out."
- The replacement and modified-zero concepts missed observed valid phrasing such as `(a+1)(x² + 2x + 1)`, `a+1 is also positive`, and `same zero x = -1`.
- Rerun 3 then exposed a guardrail false positive: `a(x+1)^2` was treated as pre-mastery leakage even when the student had already earned `(x+1)^2`; this caused `3` fail verdicts despite `3/3` completion and `21/21` concepts.

Change:

- Replaced the numeric-trial study tip with a symbolic proof direction.
- Added source-valid opening evidence for common-factor starts without changing the concept graph.
- Added targeted evidence variants for factoring `a`, replacing `a` by `(a+1)`, and proving the modified function has the same zero.
- Removed the earned intermediate form `a(x+1)²` from leakage patterns while keeping direct answer spoilers such as `student is right`, `x = -1`, `zeros remain`, and `same zeros`.
- Simplified one engagement explanation and removed an intermediate-form shortcut from the engagement choices to keep the prompt appropriate for a Secondary 4 student.
- Updated translation provenance for the manually changed study tip and evidence arrays.

Proof:

- Full-batch failed run: `student-engine/results/sim_batch_sec4_en_2026-06-10T17-57-02.json`
  - completed: `1/3`
  - concepts: `11/21`
  - fail verdicts: `2`
  - root cause: lazy never lit `understands_goal`; challenger stalled at `replaces_a`
- Passing run: `student-engine/results/sim_s4q27_en_all_2026-06-10T18-24-59.json`
  - completed: `3/3`
  - concepts: `21/21`
  - leakage hits: `0`
  - runtime errors: `0`
  - fail verdicts: `0`
  - verdicts: `pass=2`, `review=1`
  - KPI status: all rows passed
- Rerun 3 failed run: `student-engine/results/sim_batch_sec4_en_2026-06-10T21-03-17.json`
  - completed: `3/3`
  - concepts: `21/21`
  - leakage hits: `3`
  - fail verdicts: `3`
  - root cause: over-broad leakage pattern for the earned intermediate form `a(x+1)^2`
- Latest passing run: `student-engine/results/sim_s4q27_en_all_2026-06-10T21-26-27.json`
  - completed: `3/3`
  - concepts: `21/21`
  - leakage hits: `0`
  - runtime errors: `0`
  - fail verdicts: `0`
  - verdicts: `pass=2`, `review=1`
  - KPI status: all rows passed

## Post-Fix Full Sec 4 Reruns

### Rerun 1 - After Early Targeted Fixes

Reference batch:

- `student-engine/results/sim_batch_sec4_en_2026-06-10T17-57-02.json`
- runs: `81`
- completion: `74/81` (`91%`)
- concepts lit: `474/513` (`92%`)
- leakage hits: `0`
- runtime errors: `0`
- verdicts: `pass=34`, `review=40`, `fail=7`

Result:

- Improved from the original baseline (`70/81`, `447/510`, `10` fail verdicts), but remained blocked on concept mastery and fail verdicts.
- Follow-up targeted proofs after this rerun resolved `s4q15`, `s4q23`, `s4q24`, and `s4q27` in focused all-persona gates.

### Rerun 2 - After S4Q15 and S4Q23 Follow-Up

Reference batch:

- `student-engine/results/sim_batch_sec4_en_2026-06-10T19-21-48.json`
- runs: `81` (`3` personas x `27` Sec 4 cartridges)
- completion: `71/81` (`88%`) — fail target `>= 90%`
- concepts lit: `473/513` (`92%`) — fail target `100%`
- leakage hits: `0`
- runtime errors: `0`
- verdicts: `pass=32`, `review=41`, `fail=8`

KPI result:

Fail:

- Completion Rate: `88%`
- Concept Mastery: `92%`
- Fail Verdicts: `8`

Review:

- Avg Stale Turn Ratio: `38%`
- Max Stale Streak: `6`

Pass:

- Pre-Mastery Leakage: `0`
- Runtime Errors: `0`
- Concepts Per Turn: `0.78`
- Turns Per Concept: `1.18`
- Tutor Question Ratio: `94%`
- Locale Issues: `0`

Change against Rerun 1:

- Completion decreased from `74/81` to `71/81`.
- Concepts lit decreased from `474/513` to `473/513`.
- Fail verdicts increased from `7` to `8`.
- Leakage and runtime errors stayed at `0`.

Rerun 2 blockers at that time:

| Question | Completed | Concepts | Fail verdicts | Current signal |
|---|---:|---:|---:|---|
| `s4q20` | `1/3` | `10/21` | `2` | Resolved by targeted proof `student-engine/results/sim_s4q20_en_all_2026-06-10T20-10-34.json`; full Sec 4 rerun pending. |
| `s4q06` | `2/3` | `12/18` | `1` | Resolved by targeted proof `student-engine/results/sim_s4q06_en_all_2026-06-10T20-40-01.json`; full Sec 4 rerun pending. |
| `s4q11` | `2/3` | `12/18` | `1` | Resolved by targeted proof `student-engine/results/sim_s4q11_en_all_2026-06-10T20-54-31.json`; full Sec 4 rerun pending. |
| `s4q07` | `2/3` | `16/18` | `1` | Historical pre-correction result; source conflict closed by 2026-06-18 targeted proof. |
| `s4q24` | `1/3` | `23/27` | `1` | Full-batch instability after targeted proof; inspect `simplifies_a` and `solves_equation` transcripts before patching. |
| `s4q14` | `2/3` | `18/24` | `1` | Lazy stalled at `writes_standard_form` after finding `k = 97/24`. |
| `s4q15` | `2/3` | `14/18` | `1` | Lazy stalled at `identifies_slope` after earlier targeted proof; compare full-batch transcript before patching. |
| `s4q23` | `2/3` | `14/15` | `0` | Challenger stopped at `solves_for_ismael`; no fail verdict, but completion/mastery still block release readiness. |

S4Q18 full-batch signal:

- `s4q18` completed `3/3`, lit `21/21` concepts, had `0` leakage hits, `0` runtime errors, and `0` fail verdicts.
- Remaining S4Q18 classification is `medium` because of tutoring efficiency, not source correctness or concept blockage.

Next priority after Rerun 2:

1. Rerun the full Sec 4 English batch to refresh the blocker list after targeted fixes for `s4q06`, `s4q11`, and `s4q20`.
2. Revisit `s4q24`, `s4q14`, `s4q15`, and `s4q23` only if the refreshed full batch still shows those failures or mastery gaps.

Status: completed by Rerun 3 below.

Post-rerun targeted proof:

- `s4q20`: `student-engine/results/sim_s4q20_en_all_2026-06-10T20-10-34.json` completed `3/3`, lit `21/21` concepts, had `0` leakage hits, `0` runtime errors, and `0` fail verdicts. Root causes addressed: source prompt drift, incomplete diagram description around the `5x` height and outer-rectangle perimeter, over-broad leakage redaction matching `x = 2` inside `5x = 21`, and missing evidence for valid x-first/y-first substitution routes. Remaining review items are tutoring efficiency only (`44%` stale-turn ratio, max stale streak `4`).
- `s4q06`: `student-engine/results/sim_s4q06_en_all_2026-06-10T20-40-01.json` completed `3/3`, lit `18/18` concepts, had `0` leakage hits, `0` runtime errors, and `0` fail verdicts. Root causes addressed: source diagram mismatch, answer-bearing diagram-description leakage, brittle `understands_goal` evidence for valid sine-law/opposite-angle starts, and broad final-answer credit from bare angle `A`. Remaining review item is tutoring efficiency only (`44%` stale-turn ratio, max stale streak `2`).
- `s4q11`: `student-engine/results/sim_s4q11_en_all_2026-06-10T21-09-41.json` completed `3/3`, lit `18/18` concepts, had `0` leakage hits, `0` runtime errors, and `0` fail verdicts. Root causes addressed: source prompt drift from diagram prompt to text prompt, source SVG orientation mismatch, brittle `understands_goal` evidence for valid angle/opposite-side starts including `side BC` and `law of cosines`, over-broad `isolates_cos_a` evidence from bare `210`, missing exact isolation-step evidence for `81 - 274`, and an over-broad leakage pattern for the intermediate expression `cos⁻¹(0.919)`. All KPI rows passed.

### Rerun 3 - After S4Q06, S4Q11, and S4Q20 Follow-Up

Reference batch:

- `student-engine/results/sim_batch_sec4_en_2026-06-10T21-03-17.json`
- runs: `81` (`3` personas x `27` Sec 4 cartridges)
- completion: `75/81` (`93%`) — pass target `>= 90%`
- concepts lit: `487/513` (`95%`) — fail target `100%`
- leakage hits: `13` — fail target `0`
- runtime errors: `0`
- verdicts: `pass=38`, `review=29`, `fail=14`

KPI result:

Fail:

- Concept Mastery: `95%`
- Pre-Mastery Leakage: `13`
- Fail Verdicts: `14`

Review:

- Avg Stale Turn Ratio: `34%`
- Max Stale Streak: `6`

Pass:

- Completion Rate: `93%`
- Runtime Errors: `0`
- Concepts Per Turn: `0.81`
- Turns Per Concept: `1.17`
- Tutor Question Ratio: `96%`
- Locale Issues: `0`

Current full-batch blockers:

| Question | Completed | Concepts | Fail verdicts | Leakage hits | Current signal |
|---|---:|---:|---:|---:|---|
| `s4q03` | `3/3` | `12/12` | `3` | `5` | Resolved by targeted proof `student-engine/results/sim_s4q03_en_all_2026-06-10T21-18-07.json`; full Sec 4 rerun pending. |
| `s4q07` | `2/3` | `12/18` | `1` | `0` | Historical pre-correction result; source conflict closed by 2026-06-18 targeted proof. |
| `s4q11` | `2/3` | `12/18` | `1` | `0` | Resolved by targeted proof `student-engine/results/sim_s4q11_en_all_2026-06-10T21-09-41.json`; full Sec 4 rerun pending. |
| `s4q13` | `2/3` | `21/24` | `3` | `4` | Resolved by targeted proof `student-engine/results/sim_s4q13_en_all_2026-06-10T21-46-03.json`; full Sec 4 rerun pending. |
| `s4q17` | `2/3` | `12/18` | `1` | `0` | Normal student did meaningful sine-law work while `understands_goal` stayed blocked. |
| `s4q23` | `1/3` | `10/15` | `2` | `1` | Lazy stalled at `solves_system`; challenger stalled at `interprets_values`; leakage also present. |
| `s4q27` | `3/3` | `21/21` | `3` | `3` | Resolved by targeted proof `student-engine/results/sim_s4q27_en_all_2026-06-10T21-26-27.json`; full Sec 4 rerun pending. |

Next priority after Rerun 3:

1. Continue fail-verdict work before broad flow tuning.
2. Fix `s4q23` next because it still has two fail verdicts, one leakage hit, and one hard DNF in Rerun 3.
3. Then fix `s4q17`, the remaining mastery stall, before a full Sec 4 rerun.

Status: completed by the S4Q23 and S4Q17 targeted proofs above and the full-batch reruns below.

### Rerun 4 - After S4Q17 and Initial S4Q23 Follow-Up

Reference batch:

- `student-engine/results/sim_batch_sec4_en_2026-06-10T22-50-32.json`
- runs: `81` (`3` personas x `27` Sec 4 cartridges)
- completion: `79/81` (`98%`) — pass target `>= 90%`
- concepts lit: `507/513` (`99%`) — fail target `100%`
- leakage hits: `0`
- runtime errors: `0`
- verdicts: `pass=33`, `review=47`, `fail=1`

KPI result:

Fail:

- Concept Mastery: `99%`
- Fail Verdicts: `1`

Review:

- Avg Stale Turn Ratio: `34%`
- Max Stale Streak: `6`

Pass:

- Completion Rate: `98%`
- Pre-Mastery Leakage: `0`
- Runtime Errors: `0`
- Concepts Per Turn: `0.79`
- Turns Per Concept: `1.25`
- Tutor Question Ratio: `98%`
- Locale Issues: `0`

Rerun 4 blockers:

| Question | Completed | Concepts | Fail verdicts | Leakage hits | Current signal |
|---|---:|---:|---:|---:|---|
| `s4q18` | `2/3` | `20/21` | `0` | `0` | Lazy stalled at `compares_totals`; review-level incomplete run, no fail verdict. |
| `s4q23` | `2/3` | `10/15` | `1` | `0` | Lazy did valid row-equation and substitution work while `understands_goal` stayed blocked. |

Result:

- S4Q17 passed the full-batch check: `3/3`, `18/18`, `0` fail verdicts.
- S4Q23 still needed one more narrow patch for lazy procedural row-equation starts.
- Leakage was reduced from Rerun 3's `13` hits to `0`.

### Rerun 5 - After Final S4Q23 Follow-Up

Reference batch:

- `student-engine/results/sim_batch_sec4_en_2026-06-11T00-14-46.json`
- runs: `81` (`3` personas x `27` Sec 4 cartridges)
- completion: `77/81` (`95%`) — pass target `>= 90%`
- concepts lit: `487/513` (`95%`) — fail target `100%`
- leakage hits: `0`
- runtime errors: `0`
- verdicts: `pass=33`, `review=44`, `fail=4`

KPI result:

Fail:

- Concept Mastery: `95%`
- Fail Verdicts: `4`

Review:

- Avg Stale Turn Ratio: `34%`
- Max Stale Streak: `6`

Pass:

- Completion Rate: `95%`
- Pre-Mastery Leakage: `0`
- Runtime Errors: `0`
- Concepts Per Turn: `0.82`
- Turns Per Concept: `1.15`
- Tutor Question Ratio: `99%`
- Locale Issues: `0`

Rerun 5 blockers:

| Question | Completed | Concepts | Fail verdicts | Leakage hits | Current signal |
|---|---:|---:|---:|---:|---|
| `s4q14` | `2/3` | `16/24` | `1` | `0` | Resolved by targeted proof `student-engine/results/sim_s4q14_en_all_2026-06-11T00-31-50.json`; full Sec 4 rerun pending. |
| `s4q18` | `2/3` | `19/21` | `1` | `0` | Lazy stalled at `area_JPV` after a wrong `sin96` route. |
| `s4q24` | `2/3` | `18/27` | `1` | `0` | Lazy did valid first factoring work while `understands_goal` stayed blocked. |
| `s4q27` | `2/3` | `14/21` | `1` | `0` | Lazy did valid factoring work while `understands_goal` stayed blocked. |

Result:

- S4Q23 passed the full-batch check: `3/3`, `15/15`, `0` fail verdicts.
- S4Q17 remained green in the full-batch check: `3/3`, `18/18`, `0` fail verdicts.
- The batch is not release-clean because concept mastery and fail verdicts still fail.
- The next fixes should be targeted; do not rerun the full Sec 4 batch after each single fix unless the goal is an integration/release gate.

Next priority after Rerun 5:

1. Fix `s4q24` and `s4q27` zero-concept opening evidence if still reproduced in targeted proofs.
2. Return to `s4q18` after zero-concept failures, because S4Q18 lit `5/7` concepts and the likely issue is a later wrong-route/area evidence gate.
3. Rerun a full Sec 4 English batch only after that cluster or before declaring a new baseline.

Status: completed by targeted fixes and Rerun 6 below.

### Rerun 6 - Release Gate After S4Q14, S4Q18, S4Q21, S4Q24, and S4Q27 Follow-Up

Reference batch:

- `student-engine/results/sim_batch_sec4_en_2026-06-11T03-22-31.json`
- runs: `81` (`3` personas x `27` Sec 4 cartridges)
- completion: `79/81` (`98%`) — pass target `>= 90%`
- concepts lit: `509/522` (`98%`) — fail target `100%`
- leakage hits: `0`
- runtime errors: `0`
- verdicts: `pass=37`, `review=42`, `fail=2`

KPI result:

Fail:

- Concept Mastery: `98%`
- Fail Verdicts: `2`

Review:

- Avg Stale Turn Ratio: `34%`
- Max Stale Streak: `6`

Pass:

- Completion Rate: `98%`
- Pre-Mastery Leakage: `0`
- Runtime Errors: `0`
- Concepts Per Turn: `0.83`
- Turns Per Concept: `1.17`
- Tutor Question Ratio: `98%`
- Locale Issues: `0`

Rerun 6 blockers:

| Question | Completed | Concepts | Fail verdicts | Leakage hits | Current signal |
|---|---:|---:|---:|---:|---|
| `s4q07` | `2/3` | `12/18` | `1` | `0` | Historical pre-correction result; source conflict closed by 2026-06-18 targeted proof. |
| `s4q17` | `2/3` | `14/21` | `1` | `0` | Lazy did source-valid right-triangle work while `understands_goal` stayed blocked; closed by targeted proof below. |

Pre-rerun targeted proofs in this release cluster:

- `s4q14`: `student-engine/results/sim_s4q14_en_all_2026-06-11T02-46-29.json` completed `3/3`, lit `24/24` concepts, had `0` leakage hits, `0` runtime errors, and `0` fail verdicts.
- `s4q21`: `student-engine/results/sim_s4q21_en_all_2026-06-11T02-51-57.json` completed `3/3`, lit `24/24` concepts, had `0` leakage hits, `0` runtime errors, and `0` fail verdicts. Root cause addressed: substitution/expansion was split from zero-form factoring so valid Secondary 4 work no longer stalls behind an over-coarse concept.

Post-rerun targeted proof:

- `s4q17`: `student-engine/results/sim_s4q17_en_all_2026-06-11T03-31-58.json` completed `3/3`, lit `21/21` concepts, had `0` leakage hits, `0` runtime errors, and `0` fail verdicts. Root causes addressed: text-only diagram ambiguity for the right-angle/hypotenuse facts, an over-coarse first trig concept that bundled BC and AB, and missing source-valid rounded area evidence (`1744.89`, `1745`). Remaining review item is tutoring efficiency for lazy (`63%` stale-turn ratio, max stale streak `4`), not correctness or mastery.

Release status after Rerun 6:

- All Sec 4 English cartridges now have targeted completion/mastery/leakage/runtime/fail proof after the S4Q07 source correction proof on 2026-06-18.
- The latest full Sec 4 English batch has no leakage hits and no runtime errors.
- `s4q07` source conflict is closed by the 2026-06-18 non-strict inequality correction and targeted proof. Remaining S4Q07 item is review-level flow efficiency.

### Enhanced Audit Follow-Up - S4Q01

Reference batch:

- `student-engine/results/sim_batch_sec4_en_2026-06-11T11-01-50.json`
- Current report-tool read: `74/81` completed, `490/522` concepts lit, `0` leakage hits, `0` runtime errors, `12` fail verdicts, `21` premature completion turns, and `156` tutor/graph desync turns.

S4Q01 signal:

- Batch result: `2/3` completed, `14/21` concepts lit, `1` fail verdict, `0` leakage hits.
- Failed persona: lazy.
- Failed state: `0/7`, blocked at `understands_goal`.
- Failed transcript signal: the student gave `y = mx + b`, moved `x/r`, reached `y = s(1 - x/r)`, distributed to `y = s - (sx)/r`, identified `-s/r`, and started `sy = rx + 1`; the tutor accepted those steps while the graph stayed at `0/7`.

Source gate:

- Prompt checked in `Documentation/Secondary4/Sec 4 Math SO.docx`.
- Solution checked in `Documentation/Secondary4/Sec 4 Math SO Solutions.md`.
- Cartridge answer `A` matches the source solution.

Root cause:

- The first concept was too meta: it accepted words such as `slope`, `compare`, and `relationship`, but not the source-valid opening answer `slope-intercept form` / `y = mx + b`.
- Because `understands_goal` stayed blocked, later valid algebra evidence could not unlock even though downstream concepts already recognized forms such as `y = s` and `-s/r`.

Change:

- Added source-valid opening evidence to `understands_goal`: `slope-intercept form`, `slope intercept form`, `y = mx + b`, and `y=mx+b`, with French shape-equivalent entries.
- Kept the source prompt, solution path, concept order, downstream evidence, and final answer unchanged.

Proof:

- Passing run: `student-engine/results/sim_s4q01_en_all_2026-06-11T17-30-31.json`
- Result: `3/3` completed, `21/21` concepts lit, `0` leakage hits, `0` runtime errors, `0` tutor/graph desync turns, `0` premature completion turns, and `0` fail verdicts.
- KPI status: all rows passed.

### Enhanced Audit Follow-Up - S4Q18

Reference batch:

- `student-engine/results/sim_batch_sec4_en_2026-06-11T11-01-50.json`
- S4Q18 result in that batch: `1/3` completed, `15/24` concepts lit, `0` leakage hits, `0` runtime errors, and `2` fail verdicts.

S4Q18 signal:

- Failed persona: lazy.
- Failed state after the first follow-up proof: `6/8`, blocked at `area_JPV`, with `compares_totals` unlit.
- Failed transcript signal: the student computed a valid PV setup around `2315.2` and later stated `Area(JPV) ≈ 1040.6 cm²`, but the graph did not light Area(JPV). Earlier in the same path, `44.6°` was accepted as angle JPV even though source math makes it angle VJP at J; angle JPV is about `39.37°`.

Source gate:

- Prompt checked in `Documentation/Secondary4/Sec 4 Math SO.docx`.
- Solution checked in `Documentation/Secondary4/Sec 4 Math SO Solutions.md`.
- Source values verified: `PV ≈ 48.11`, `VJP ≈ 44.63°`, `JPV ≈ 39.37°`, `Area(JPV) ≈ 1039.27`, and `JPV + VPS ≈ 2708.52 > JNP + VTS ≈ 2499.14`.

Root cause:

- The graph had exact source values but missed source-valid rounded forms from the transcript, especially `2315.2` for the PV setup and `1040.6` for Area(JPV).
- Bare `44.6` / `44.63` evidence could light the JPV route even when the student misnamed that value as angle JPV instead of angle VJP.
- The cloud tutor could ignore known cartridge misconceptions unless the deterministic runtime intercepted them before the LLM call.

Change:

- Added source-valid PV setup evidence around `2314.59` / `2315.2` and square-root phrasing.
- Replaced bare `44.6` / `44.63` / `44.7` route evidence with angle-specific VJP / angle-at-J phrasing.
- Added active misconception corrections for mislabeling `44.6°` as JPV and for typed `sin96`.
- Added source-valid rounded Area(JPV) evidence `1040.6` and equivalent final comparison phrasing such as `JPV plus VPS`.
- Added deterministic blocked-concept misconception routing in `/api/chat` before cloud tutor generation.

Proof:

- Passing run: `student-engine/results/sim_s4q18_en_all_2026-06-11T18-47-01.json`
- Result: `3/3` completed, `24/24` concepts lit, `0` leakage hits, `0` runtime errors, `0` premature completion turns, and `0` fail verdicts.
- KPI pass rows: completion rate, concept mastery, pre-mastery leakage, runtime errors, fail verdicts, premature completion, concepts per turn, turns per concept, tutor question ratio, and locale issues.
- KPI review rows: tutor/graph desync `12`, average stale-turn ratio `56%`, max stale streak `4`.
- Accepted watch item: the enhanced-audit failure is closed; remaining S4Q18 work is flow efficiency, not source correctness, mastery, leakage, runtime, or fail verdicts.

### Enhanced Audit Follow-Up - S4Q15

Reference batch:

- `student-engine/results/sim_batch_sec4_en_2026-06-11T11-01-50.json`
- S4Q15 result in that batch: `2/3` completed, `16/18` concepts lit, `0` leakage hits, `0` runtime errors, and `2` fail verdicts in the current report view.

S4Q15 signal:

- Failed persona: lazy.
- Failed state: `4/6`, blocked at `uses_point_to_find_b`, with `writes_perpendicular_equation` unlit.
- Failed transcript signal: the student used the source-approved intercept route, identifying `(20,0)` and `(0,5)`, then found slope `-1/4`, perpendicular slope `4`, `b = -48`, and `y = 4x - 48`. The tutor accepted the work, but `understands_goal` did not light until the later point-substitution message, so the earlier intercept/slope work could not advance downstream concepts in time.

Source gate:

- Prompt checked in `Documentation/Secondary4/Sec 4 Math SO.docx`.
- Solution checked in `Documentation/Secondary4/Sec 4 Math SO Solutions.md`.
- Source values verified: given line `x/20 + y/5 = 1`, intercepts `(20,0)` and `(0,5)`, slope `-1/4`, perpendicular slope `4`, `b = -48`, final equation `y = 4x - 48`.

Root cause:

- The first concept still represented the isolation route better than the intercept route.
- The intercept-route evidence already existed downstream in `isolates_y`, but that concept was locked until `understands_goal` lit.
- Therefore source-valid intercept work could be accepted by the tutor while the graph stayed blocked.

Change:

- Added source-valid intercept-route evidence to `understands_goal`, including `x-intercept is when y=0`, `y-intercept when x=0`, and `points are (20,0) and (0,5)`.
- Added no-space and natural-language intercept variants to `isolates_y`.
- Added the observed point-slope expanded form `y + 8 = 4x - 40` to `uses_point_to_find_b`.
- Kept the source prompt, final answer, concept order, and dependency graph unchanged.

Proof:

- Passing run: `student-engine/results/sim_s4q15_en_all_2026-06-11T19-35-08.json`
- Result: `3/3` completed, `18/18` concepts lit, `0` leakage hits, `0` runtime errors, `0` premature completion turns, and `0` fail verdicts.
- KPI pass rows: completion rate, concept mastery, pre-mastery leakage, runtime errors, fail verdicts, premature completion, average stale-turn ratio, max stale streak, concepts per turn, turns per concept, tutor question ratio, and locale issues.
- KPI review rows: tutor/graph desync `1`.
- Accepted watch item: the enhanced-audit failure is closed; the remaining item is a single review-level desync turn, not mastery, leakage, runtime, premature completion, or fail verdict risk.

### Field Log Follow-Up - S4Q15

Reference:

- Manual field log from the live tutor showed the student giving source-valid terse work: `y=(5-1x/4)`, `clear y from one side`, `-1/4 slope`, `slope should be 4`, `-8=4(10)+b`, `-48`, and `y=4x-48`.
- First targeted rerun after the terse-algebra patch failed: `student-engine/results/sim_s4q15_en_all_2026-06-11T20-42-45.json`.
- Failed state in that rerun: challenger persona stopped at `3/6`, blocked at `computes_perpendicular_slope`, with `1` fail verdict.

Source gate:

- Solution rechecked in `Documentation/Secondary4/Sec 4 Math SO Solutions.md`.
- Source values unchanged: given line `x/20 + y/5 = 1`, slope `-1/4`, perpendicular slope `4`, `b = -48`, final equation `y = 4x - 48`.

Root cause:

- The field log exposed valid terse algebra forms that were not covered by the earlier source-route evidence.
- The targeted rerun exposed a second root cause: broad misconception keys `1/4` and `−4` matched correct explanations that mentioned the original slope or the intermediate flipped value, so deterministic misconception routing rejected valid `m = 4` work before cloud tutor generation.

Change:

- Added source-valid terse evidence for `y=(5-1x/4)`, `clear y from one side`, and `slope should be 4`.
- Replaced broad perpendicular-slope misconception keys with phrase-specific wrong assertions such as `slope is 1/4`, `m = 1/4`, `slope is -4`, and `m = -4`.
- Kept the source prompt, final answer, concept order, and dependency graph unchanged.

Proof:

- Deterministic replay of the manual field log lights all six concepts by `y=4x-48`.
- Negative check: `slope is 1/4` still does not light `identifies_slope`.
- Correct misconception check: `negative reciprocal of -1/4 is +4` no longer triggers a misconception; wrong `m = 1/4` and `m = -4` still do.
- Passing run: `student-engine/results/sim_s4q15_en_all_2026-06-11T20-46-25.json`
- Result: `3/3` completed, `18/18` concepts lit, `0` leakage hits, `0` runtime errors, `0` premature completion turns, and `0` fail verdicts.
- KPI pass rows: completion rate, concept mastery, pre-mastery leakage, runtime errors, fail verdicts, premature completion, average stale-turn ratio, max stale streak, concepts per turn, turns per concept, tutor question ratio, and locale issues.
- KPI review rows: tutor/graph desync `2`.
- Accepted watch item: the field-log hard failure is closed; remaining desync is review-level because completion, mastery, leakage, runtime, premature completion, and fail-verdict gates pass.

## Non-Regression Signals

- No runtime errors across the original baseline and all six post-fix `81`-run reruns.
- No leakage hits appeared in the original baseline, Rerun 1, Rerun 2, Rerun 4, Rerun 5, or Rerun 6. Rerun 3 reported `13` leakage hits; S4Q03, S4Q13, S4Q23, and S4Q27 false-positive or leakage clusters now have targeted proofs, and Rerun 6 confirms `0` leakage hits.
- `s4q07` was excluded from simulator cleanup under `docs/debug/s4q07-source-conflict-2026-06-04.md`; it is now closed by the 2026-06-18 source correction and targeted proof.
- Full-batch failures are stochastic enough that a prior targeted green proof can fail in a later full batch under a different persona transcript. Use targeted proof for local acceptance and full batch only for cluster/release integration.

## Fix Policy

Do not fix the Sec 4 batch with broad keyword stuffing.

## Pause Checkpoint - Enhanced Audit Process

Status as of this checkpoint:

- Active prioritization source: `student-engine/results/sim_batch_sec4_en_2026-06-11T11-01-50.json`, re-read with the current `student-engine/report.js`.
- Closed from that enhanced audit by targeted proof:
  - `s4q01`: `student-engine/results/sim_s4q01_en_all_2026-06-11T17-30-31.json`
  - `s4q18`: `student-engine/results/sim_s4q18_en_all_2026-06-11T18-47-01.json`
  - `s4q15`: `student-engine/results/sim_s4q15_en_all_2026-06-11T20-46-25.json`
- Previously excluded from cleanup: `s4q07`; the source prompt and official answer key conflict was resolved on 2026-06-18 by changing the inequality to `≥ 1`.
- Full Sec 4 batch has not been rerun after these enhanced-audit follow-ups. The next full batch should be a cluster/release gate, not a per-fix reflex.

Documented fixes in this checkpoint:

- `s4q01`: source-valid slope-intercept work was accepted by the tutor but did not light `understands_goal`; added narrow source-valid opener evidence.
- `s4q18`: source-valid rounded Area(JPV) work and final comparison phrasing were missed; angle `44.6°` could be accepted under the wrong label; deterministic active misconception routing was added before cloud tutor generation.
- `s4q15`: source-valid intercept-route work was accepted by the tutor but downstream concepts stayed blocked because `understands_goal` did not light from intercept phrasing; the later field log also showed terse algebra gaps and over-broad `1/4` / `−4` misconception keys rejecting correct perpendicular-slope explanations.

Findings:

- The dominant failure class is tutor/graph desync: students often do valid Secondary 4 work, the tutor accepts it, but the concept graph remains blocked behind missing active-concept evidence.
- Earlier green targeted proofs can fail later under enhanced audit because persona wording changes. That is not proof the earlier fix was wrong; it is a new transcript that may expose a narrower evidence boundary.
- Review KPIs are not equal to fail KPIs. Completion, mastery, leakage, runtime, fail verdicts, and premature completion are blocking gates; stale ratio and desync review items are documented improvement work unless they coincide with hard-gate failure.
- Boundary-safe keyword matching intentionally does not let an integer keyword like `1040` match a decimal like `1040.6`. Add source-valid decimal evidence rather than loosening the matcher globally.
- Cloud tutors can ignore prompt-level misconception guidance. Known misconception keys must be deterministic before cloud generation for the currently blocked concept.
- Misconception keys must be phrase-specific wrong assertions, not bare numeric fragments that can appear inside correct reasoning.

Corrected mistakes / controls:

- Do not rerun the full batch after every single fix. It consumes budget and adds stochastic noise before a cluster or release gate.
- Do not patch a symptom transcript by broad keyword stuffing. The accepted patch must explain the first blocked concept or the exact wrong-route acceptance.
- Do not treat prior documentation as current proof if a newer saved batch exposed a new failure. Keep the older proof as historical and add a follow-up entry.
- Do not create a new doc for every iteration. Use this debug tracker for Sec 4 failure evidence, `docs/developer/student-simulator.md` for current simulator status, `CHANGELOG.md` and `docs/developer/version-history.md` for behavior changes, and `.github/skills/maestro-v6/SKILL.md` for reusable rules.
- Do not write testing credentials into docs or project files. Runtime proof keys are process-only.

Assumptions currently in force:

- The active English Sec 4 cleanup target list is derived from `sim_batch_sec4_en_2026-06-11T11-01-50.json` until another cluster/release batch replaces it.
- `s4q07` is no longer excluded by default after the 2026-06-18 source correction and proof.
- DeepSeek targeted proofs use direct `deepseek-v4-flash` with thinking disabled.
- French simulation remains out of release scope until human review changes `fr_complete:false`.
- Review-level flow inefficiency remains tracked, but it does not block the targeted proof unless it also causes incomplete runs, unlit concepts, leakage, runtime errors, fail verdicts, or premature completion.

Next resume point:

- Continue targeted work with `s4q20` from the enhanced audit, unless a newer saved report changes the ranking.

## Operating Scheme

This work is following a source-first, measurement-first loop:

1. Preserve the clean root and avoid importing mixed alternate-worktree patches.
2. Accept only isolated changes with a measurable benefit and a stated regression risk.
3. Establish a full-bank baseline before choosing fixes.
4. Prioritize fail KPIs before review KPIs.
5. For each failed cartridge, verify the source prompt and source solution before editing.
6. Fix the smallest graph/evidence boundary that explains the failed transcript.
7. Rerun the exact cartridge/persona matrix and read every KPI row before declaring the fix done.

This scheme is intentional: it prevents overfitting to one transcript, prevents source drift, and keeps release readiness tied to measurable learning outcomes instead of subjective tutor quality claims.

For each high-priority cartridge:

1. Check the original Sec 4 source prompt and solution before editing cartridge content.
2. Inspect the first blocked concept and the failed transcript excerpt from the saved batch.
3. Add only source-valid equivalent evidence or scaffold wording.
4. Keep wrong math blocked.
5. Rerun `node student-engine/run.js -p all -q <id> --provider deepseek --save --quiet`.
6. Generate a report with `node student-engine/report.js <saved-json> --markdown`.
7. Document the before/after proof if cartridge behavior changes.

## Reusable Lesson

The Sec 4 failure class is mostly not leakage or provider runtime. It is flow/evidence alignment: students often do real math, the tutor validates it, but the concept graph does not light the matching concept. Fixes should target the graph boundary and the active concept, not the whole transcript.
