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

Additional watch item:

- `s4q18`: report priority `medium`, but only `1/3` completed and the failed paths stopped at `sum_group_1` / `compares_totals`; inspect after the high-priority opening evidence gaps.

## Post-Baseline Fix Proofs

### S4Q05 - Rational Expression

Status: resolved for the English all-persona targeted gate.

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

### S4Q14 - Quadratic from Constraints

Status: resolved for the English all-persona targeted gate.

Source gate:

- Prompt checked in `Documentation/Secondary4/Sec 4 Math SO.docx`.
- Solution checked in `Documentation/Secondary4/Sec 4 Math SO Solutions.md`.
- Cartridge answer `f(x) = −1/24 (x + 2)² + 97/24` matches the source solution.

Root cause:

- The first concept was too meta: it accepted phrases such as `standard form` and `find the rule`, but not source-valid work such as `vertex has to be at x = -2` or `use those two points to figure out a and k`.
- `writes_standard_form` missed source-valid substituted standard-form work such as `4 = a(-3 + 2)² + k` and `2 = a(5 + 2)² + k`.

Change:

- Added source-valid evidence to `understands_goal`, `determines_vertex_x`, and `writes_standard_form`.
- Kept later solve/final-answer evidence unchanged.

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

Change:

- Corrected the source-facing Part B prompt wording and the equation diagram description.
- Added source-valid equivalent algebra evidence for both direct isolation and clearing-denominator routes.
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

## Non-Regression Signals

- No leakage hits across all `81` runs.
- No runtime errors across all `81` runs.
- `s4q07` completed `3/3`, but this does not resolve its source/math conflict. The source conflict remains governed by `docs/debug/s4q07-source-conflict-2026-06-04.md`.

## Fix Policy

Do not fix the Sec 4 batch with broad keyword stuffing.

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
