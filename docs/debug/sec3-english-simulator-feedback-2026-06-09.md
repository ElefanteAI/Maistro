# Sec 3 English Simulator Feedback - 2026-06-09

## Trigger

Load this entry when a Sec 3 English batch has lazy-persona stalls despite targeted question proofs, or when math-equivalent notation such as `y=2x+8`, `14940 divided by 10`, `(0,6)`, or `4/3 pi (5^3)` does not advance concepts.

## Current Status - Read First

- This file contains historical Sec 3 simulator findings. Older failure counts are superseded by later dated sections.
- Current Sec 3 English hard gate: `student-engine/results/sim_batch_sec3_en_2026-06-18T08-20-23.json` completed `60/60`, lit `366/366` concepts, with `0` leakage, `0` runtime errors, `0` fail verdicts, and `0` premature completion.
- Release boundary: rerun a full Sec 3 batch only for an approved release proof or a broad shared-runtime change. Use targeted proofs for isolated cartridge or matcher fixes.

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

---

## 2026-06-17 — Targeted Rerun Results & Failure Classification (s3q14, s3q16, s3q17)

**Trigger:** Full Sec3 EN batch 2026-06-17 produced 14 ETIMEDOUT runs. Targeted reruns requested to separate runtime failures from authoring failures.

**Failure Classification (from batch JSON + targeted reruns):**
- `s3q14`: 3/3 = all `ETIMEDOUT` (runtime, zero turns) — **not authoring failure**.
- `s3q16`: 3/3 = all `ETIMEDOUT` (runtime, zero turns) — **not authoring failure**.
- `s3q17`: lazy = real `stale` exit after first-concept stall; challenger + normal = `ETIMEDOUT`.

**Targeted Proof Results (2026-06-17):**
- `s3q14`: `student-engine/results/sim_s3q14_en_all_2026-06-17T20-04-27.json` — `3/3`, `15/15`, `0` leakage, `0` runtime errors, `review=3`.
- `s3q16`: `student-engine/results/sim_s3q16_en_all_2026-06-17T20-04-45.json` — `3/3`, `18/18`, `0` leakage, `0` runtime errors, `review=3`.
- `s3q17`: `student-engine/results/sim_s3q17_en_all_2026-06-17T20-04-33.json` — `3/3`, `18/18`, `0` leakage, `0` runtime errors, `review=3`.

**s3q17 Evidence Gap (exact transcript):**
- Student (lazy): “goes up by **like** 36 each time” and “they all equal 600”.
- Existing evidence: `"goes up by 36"`, `"constant product"`.
- Exact match fails due to inserted “like” and different phrasing for inverse variation.

**Source Gate Status:**
- `Documentation/Secondary3` folder does **not exist** locally.
- Source question + solution verification step is blocked until restored.

**Recommendation:**
Pipeline reliability first. Add retry/timeout classification for synthetic student provider failures before any cartridge evidence work. Update only this existing file with proof paths and exact quotes. No cartridge edits, no `lib/matching.js` changes, no new files.

---

## 2026-06-18 — Sec 3 Rebatch and Current Blockers

**Trigger:** Reviewer requested a fresh Sec 3 English batch with student personas after the 2026-06-17 timeout-heavy run and the corrected runtime/content classification.

**Fresh Batch Proof:**
- Full batch: `student-engine/results/sim_batch_sec3_en_2026-06-18T00-33-43.json`
- Runs: `60`
- Completed: `57/60`
- Concepts: `305/327` (`93%`)
- Leakage hits: `0`
- Runtime errors: `0`
- Fail verdicts: `3`
- Tutor/graph desync turns: `112`
- Gate result: not clean. Concept mastery is below `100%`, fail verdicts are not `0`, and stale/desync metrics require review.

**Important Correction to Active Scope:**
- `s3q14`, `s3q16`, and `s3q17` are green in the fresh full batch.
- Do not treat them as active cartridge blockers from the older timeout-heavy batch.
- The active high-priority blockers are now `s3q07` and `s3q19`.

**Targeted Proof Results:**
- `s3q07`: `student-engine/results/sim_s3q07_en_all_2026-06-18T00-39-39.json` — `2/3` complete, `12/18` concepts, `0` leakage, `0` runtime errors, lazy failed `0/6`.
- `s3q19`: `student-engine/results/sim_s3q19_en_all_2026-06-18T00-41-57.json` — `2/3` complete, `18/27` concepts, `0` leakage, `0` runtime errors, lazy failed `0/9`.

**s3q07 Exact Failure Signal:**
- Lazy student: `idk. write the formulas i guess?`
- Lazy student then gives source-valid downstream work:
  - `uh... isn't it like 4/3 π r³? so 4/3 π (5)³`
  - `125. so it's 4/3 π (125)`
  - `umm 1/3 π r² h? so like 1/3 π (2)² h`
  - `4. so 1/3 π (4) h`
  - `500π/3 = 4πh/3`
- Tutor repeatedly accepts the work, but the graph remains at `0/6`.
- Deterministic keyword probing shows these messages match child concepts such as `writes_sphere_volume` and `writes_cone_volume`, but not parent `understands_goal`.
- Root cause: valid child evidence is retained behind a parent gate that does not reliably light under lazy phrasing. When the LLM judge semantically rescues the parent, the run can pass; when it does not, the run stalls at `0/6`.

**s3q19 Exact Failure Signal:**
- Lazy student: `oh right, we need the mean. add up all the numbers and divide by how many there are. can we just do that?`
- Lazy student: `21 students. ugh, adding all those numbers... fine. 62+69+72+74+76... can i just use a calculator?`
- In targeted proof, `understands_goal` remains blocked and the run exits at `0/9`.
- In the full batch, `s3q19` also showed stale arithmetic-flow failure: the tutor accepted partial sums while the graph waited for full final mean/Q3 evidence.
- Root cause: lazy phrasing often gives operational starter evidence instead of explicit "both criteria / Q3 and average" language. Long arithmetic also creates stale risk when the tutor decomposes sums one small step at a time.

**Source Gate Status:**
- Historical status at the time of this diagnostic: `Documentation/Secondary3` did not exist locally.
- Superseded current status as of 2026-06-20: `Documentation/Secondary3` is restored locally with `Sec 3 Math Booklet.docx`, `Sec 3 Math Booklet.pdf`, `Sec 3 Math Solutions.docx`, and `EN - Math Sec 3.PDF`.
- Raw images exist and match the visible problem statements:
  - `data/images/sec3/Raw/q07.png`
  - `data/images/sec3/Raw/q19.png`
- Raw images are not a full source gate substitute; use the restored booklet and solutions for future source-gated edits.

**Current Recommendation:**
Historical recommendation at this point was to restore `Documentation/Secondary3` before cartridge edits. That blocker is now closed; future Sec3 edits should verify against the restored booklet and solutions before changing cartridges.

Expected fix direction, pending source gate:
- `s3q07`: make the opening concept robust to source-valid formula/equality setup from a lazy student, without broad keyword bloat.
- `s3q19`: make starter evidence and/or tutor flow robust enough that lazy students can advance deterministically before stale exit; avoid transcript-specific arithmetic keyword patches.

**Do Not:**
- Do not edit `s3q14`, `s3q16`, or `s3q17` based on the old timeout run.
- Do not edit `lib/matching.js` for this issue.
- Do not start cartridge edits until `Documentation/Secondary3` source booklet and solutions are restored or an explicit source-gate waiver is recorded.

**Next Proof Gate After Fix:**
```bash
node student-engine/run.js -p all -q s3q07 --provider deepseek --locale en --save --quiet
node student-engine/run.js -p all -q s3q19 --provider deepseek --locale en --save --quiet
node student-engine/report.js <saved-json> --markdown
node student-engine/run.js --batch sec3 --locale en --provider deepseek --save --quiet
node student-engine/report.js <saved-json> --markdown
```

---

## 2026-06-18 — Source Gate Restored and Source Conflict Found

**Restoration:**
- Restored `Documentation/Secondary3` from `/Volumes/X10Pro/2026/AI Projects/MAESTRO_V6/Documentation/Secondary3`.
- The same files and SHA-256 hashes also exist at `/Volumes/X10Pro/NOGARBAGE/OLD_AI Projects/MAESTRO_V6/Documentation/Secondary3`.
- Restored files:
  - `Documentation/Secondary3/EN - Math Sec 3.PDF`
  - `Documentation/Secondary3/Sec 3 Math Booklet.docx`
  - `Documentation/Secondary3/Sec 3 Math Booklet.pdf`
  - `Documentation/Secondary3/Sec 3 Math Solutions.docx`

**s3q07 Source Gate:**
- Booklet source matches cartridge prompt and options.
- Solution source gives `ANSWER: D`.
- Source gate passes for the current `s3q07` final answer. Targeted evidence/graph repair may proceed.

**s3q19 Source Gate:**
- Booklet source says the student mark must be `above the third quartile` and at least `8 marks above the class average`.
- Exact math for Group 2:
  - Sum: `1627`
  - Mean: `1627/21 = 77.476...`
  - Mean threshold: `85.476...`
  - Students meeting mean threshold: `86, 89, 89, 89, 90, 91, 98`
  - Q3: `89`
  - Students strictly above Q3 and above the mean threshold: `90, 91, 98`
  - Group 2 exact count: `3`
- Restored solution source says: `Second Group: median is 79, the 3rd quartile is 89. Therefore, we must exclude one person from the original 7.`
- Restored solution source answer says: `5 students from the 1st group and 5 students from the 2nd group`.
- This conflicts with the booklet wording and exact math. The current cartridge answer `5 students from Group 1 and 3 students from Group 2` is mathematically consistent with the booklet wording, but not with the restored official solution answer.
- DOCX XML verification confirms this is not a `textutil` extraction artifact:
  - solution XML contains `x2 = 1627/21 = 77.48`
  - solution XML contains the Group 2 threshold `77.48+8=85.48`
  - solution XML contains `This leaves us with ... 7 students from the second group`
  - solution XML contains `Second Group: median is 79, the 3rd quartile is 89. Therefore, we must exclude one person from the original 7.`
  - solution XML then answers `5 students from the 2nd group`
- The official solution is internally inconsistent: excluding one person from seven would give `6`, not `5`. The booklet/exact-math interpretation gives `3` because three scores (`90, 91, 98`) are strictly above Q3 `89`.

**Classification Change:**
- `s3q07` remains an active simulator/evidence robustness bug.
- `s3q19` is now a `CRITICAL` source conflict before it is a simulator-tuning target.

**Rule:**
Per `.github/skills/maestro-v6/SKILL.md`, if the source question, source solution, and exact math disagree, document the conflict in `docs/debug/` and do not tune evidence keywords, simulator prompts, or final-answer validation to hide the conflict.

**Next Action:**
- Proceed with `s3q07` only.
- Block `s3q19` cartridge tuning until an explicit source-conflict decision is made: either accept the booklet/exact-math answer as an erratum override, or revise the cartridge to match the official solution with a recorded rationale.

---

## 2026-06-18 — s3q07 Source-Gated Fix Proof

**Change:**
- Updated only `data/cartridges/sec3/s3q07_cone_sphere_volume.json`.
- Added source-valid opening evidence for the same-volume setup:
  - sphere/cone volume equality phrases
  - simplified equality `500π/3 = 4πh/3`
- No `lib/matching.js` changes.
- No `s3q14`, `s3q16`, `s3q17`, or `s3q19` cartridge edits.

**Why this is source-valid:**
- Booklet source says the cone and sphere have the same volume.
- Booklet source provides the sphere and cone volume formulas.
- Solution source gives `ANSWER: D`.
- The simplified equality follows directly from the source formulas and givens.

**Proof:**
- Targeted saved run: `student-engine/results/sim_s3q07_en_all_2026-06-18T00-58-20.json`
- Result: `3/3` complete, `18/18` concepts, `0` leakage, `0` runtime errors, `0` fail verdicts.
- Report hard gates passed: completion, concept mastery, leakage, runtime errors, fail verdicts, premature completion, concepts/turn, turns/concept, question ratio, locale.
- Report review risks remain: tutor/graph desync `6`, average stale ratio `53%`, max stale streak `4`.
- Extra unsaved lazy spot checks after the fix: `3/3` completed at `6/6`.

**Validation:**
- `jq empty data/cartridges/sec3/s3q07_cone_sphere_volume.json`
- `node scripts/i18n/audit.js --strict` — `0` issues across `47` cartridges.

**Current State After This Fix:**
- `s3q07` is no longer a hard simulator blocker.
- `s3q19` remains blocked by the source conflict above.
- Full Sec 3 batch should not be declared clean until the `s3q19` source-conflict decision is resolved and then re-proofed.

---

## 2026-06-18 — Overfitting Challenge and Underlying Bug Class

**Reviewer Challenge:**
Do not confuse a passing targeted run with a real fix. A cartridge edit is only acceptable if it covers a source-valid reasoning class, not one transcript string.

**Assessment:**
- The `s3q07` edit is source-valid because the simplified equality `500π/3 = 4πh/3` directly proves the student set equal volumes using the source formulas and givens.
- However, this does not solve the broader system risk by itself.
- The broader bug class is: valid downstream mathematical work can be recognized but trapped behind a parent `understands_goal` gate that expects explicit verbal framing.
- When the LLM judge semantically rescues the parent, the run passes.
- When the LLM judge does not rescue the parent, deterministic child evidence stays pending and the run can stale out at `0/N`.

**Design Principle Going Forward:**
- Do not add one-off transcript keywords.
- Parent goal concepts should accept source-valid setup work when that setup necessarily demonstrates the goal.
- If a child concept is repeatedly matched while its parent remains blocked, audit whether the parent is too narrow, the graph is too rigid, or the tutor is asking for the wrong kind of confirmation.
- Use the LLM judge as backup, not as the only path for natural student language.

**Next Investigation:**
Run a deterministic audit over saved Sec 3 simulator logs to identify turns where child evidence matched while prerequisite concepts remained blocked. This will separate isolated cartridge repair from systemic graph/evidence risk.

**Audit Result:**
- Batch audited: `student-engine/results/sim_batch_sec3_en_2026-06-18T00-33-43.json`.
- Deterministic child-evidence-before-parent turns found: `101`.
- Most occurred in completed runs and eventually cascaded; those are normal graph behavior, not hard failures.
- In incomplete runs, the only child-evidence trap found was `s3q07` lazy:
  - formula evidence matched `writes_sphere_volume` / `writes_cone_volume`
  - solve evidence matched `solves_for_h`
  - all remained trapped behind blocked `understands_goal`
- Post-fix targeted proof `student-engine/results/sim_s3q07_en_all_2026-06-18T00-58-20.json` still has temporary stranded child evidence in completed runs, but `0` incomplete-run child-evidence traps.
- Targeted `s3q19` proof `student-engine/results/sim_s3q19_en_all_2026-06-18T00-41-57.json` has `0` incomplete-run child-evidence traps. The lazy failed messages have no deterministic concept hits at all.

**Interpretation:**
- `s3q07` was a true parent-gate/evidence-trap bug.
- `s3q19` is not the same bug class in the current proof. It is blocked by source conflict first, and its lazy simulator failure is an opening/flow robustness issue only after the answer policy is decided.

---

## 2026-06-18 — s3q19 Source-Conflict Decision

**Decision:**
- Treat the restored official solution answer for `s3q19` as an erratum.
- Keep the cartridge answer as `5 students from Group 1 and 3 students from Group 2`.
- Rationale: this follows the booklet wording and exact math. The solution document is internally inconsistent for Group 2.

**Allowed Next Work:**
- Tune `s3q19` tutoring/evidence for the `5 and 3` path only.
- Do not change the final answer to `5 and 5`.
- Do not hide the source conflict; keep this erratum note attached to future proof.

**Fix Target:**
- The real simulator issue is lazy-student opening/flow robustness:
  - lazy students may say "need the mean" or "add up and divide" without exact keyword phrasing
  - long arithmetic can consume stale turns before a final sum/mean concept lights
- Fix should cover source-valid reasoning classes, not one transcript.

---

## 2026-06-18 — s3q19 Erratum-Backed Fix Proof

**Change:**
- Updated only `data/cartridges/sec3/s3q19_statistical_choices.json`.
- Kept final answer as `5 students from Group 1 and 3 students from Group 2`.
- Added source-equivalent `understands_goal` evidence for natural lazy wording:
  - average/mean starter language
  - "add all the numbers then divide" language
  - "8 points above" as equivalent student wording for "8 marks above"
- Added two source-valid Group 1 mean progress concepts:
  - `sets_up_group1_mean`
  - `tracks_group1_sum_chunks`
- Rationale: the previous `computes_means` concept was too large for a lazy student doing long arithmetic. Valid setup and grouped-sum work created no graph progress, so the simulator could stale before the final sum.
- Added internal flow guidance to prefer calculator/grouped totals over one-small-addition-per-turn tutoring.

**Not a Final-Answer Change:**
- The official solution conflict remains documented above.
- This fix follows the accepted erratum decision: booklet wording + exact math = `5 and 3`.

**Failed Paths Replayed:**
- Pre-fix lazy `0/11` path with `idk. the average?` and `add all the numbers then divide by 21` now lights `understands_goal` and `sets_up_group1_mean`.
- Pre-fix lazy `1/9` path with grouped sum work now lights `sets_up_group1_mean` and `tracks_group1_sum_chunks`, preventing the no-progress arithmetic trap.

**Proof:**
- Targeted saved run: `student-engine/results/sim_s3q19_en_all_2026-06-18T01-36-42.json`
- Result: `3/3` complete, `33/33` concepts, `0` leakage, `0` runtime errors, `0` fail verdicts.
- Report hard gates passed: completion, concept mastery, leakage, runtime errors, fail verdicts, premature completion, concepts/turn, turns/concept, question ratio, locale.
- Report review risks remain: tutor/graph desync `15`, average stale ratio `49%`, max stale streak `5`.

**Validation:**
- `jq empty data/cartridges/sec3/s3q19_statistical_choices.json`
- `node scripts/i18n/audit.js --strict` — `0` issues across `47` cartridges.

**Next Gate:**
Run full Sec 3 English batch again. Do not declare Sec 3 clean from targeted proofs alone.

---

## 2026-06-18 — Sec3 EN Final Proof After Root-Cause Fixes

**Final Batch Proof:**
- Saved run: `student-engine/results/sim_batch_sec3_en_2026-06-18T06-25-39.json`
- Report command: `node student-engine/report.js student-engine/results/sim_batch_sec3_en_2026-06-18T06-25-39.json`
- Result: `60/60` completed, `363/363` concepts, `0` leakage, `0` runtime errors, `0` fail verdicts, `0` premature completion.

**Hard-Gate Status:**
- Completion: pass (`100%`)
- Concept mastery: pass (`100%`)
- Pre-mastery leakage: pass (`0`)
- Runtime errors: pass (`0`)
- Fail verdicts: pass (`0`)
- Premature completion: pass (`0`)

**Remaining Review-Level Risk:**
- Tutor/graph desync: `122` turns (`review`)
- Average stale turn ratio: `33%` (`review`, target `<=30%`)
- Max stale streak: `5` (`review`, target `<3`)
- Interpretation: Sec3 EN no longer has hard simulator blockers in this proof, but the pipeline still has flow-efficiency debt. The next work should be systemic stale/desync reduction, not more answer-specific keyword tuning.

**Root-Cause Classes Fixed In This Pass:**
- Parent gates too narrow for valid natural starts:
  - examples: Q7 formula-first volume setup, Q8 graph-point/slope-first setup, Q11 numeric slope setup, Q13 weighted-average equation setup, Q16 paintable-area wording, Q17 "goes up 36" / "always 600 total".
- Macro concepts too large for multi-turn arithmetic or algebra:
  - examples: Q1 mean-sum chunks, Q2 trinomial row distribution, Q18 B/C sub-expansions, Q19 grouped mean arithmetic.
- Single-letter answer-choice misconception traps:
  - examples: Q3/Q6/Q8 final-answer or statement-checking paths where students correctly rejected wrong options.
- Guardrail false positives:
  - Q2 guardrails previously treated legitimate intermediate coefficients as leakage. Guardrails now forbid answer-choice leakage rather than normal algebra discussion.
- Source-faithfulness defect:
  - Q14 cartridge/tutor path accepted `FH = 124x + 9` for the lower shaded rectangles.
  - Source and solution require `GH = 123x + 9`.
  - Removed source-invalid evidence (`7440x² - 1940x - 180`) and added correction for the `124x + 9` path.
- Source erratum:
  - Q19 remains documented as accepted `5 and 3` despite the solution-document inconsistency.

**Files Touched During This Pass:**
- `data/cartridges/sec3/s3q01_statistics_distribution.json`
- `data/cartridges/sec3/s3q02_polynomial_expansion.json`
- `data/cartridges/sec3/s3q03_exponent_simplification.json`
- `data/cartridges/sec3/s3q06_stratified_sampling.json`
- `data/cartridges/sec3/s3q07_cone_sphere_volume.json`
- `data/cartridges/sec3/s3q08_linear_function.json`
- `data/cartridges/sec3/s3q11_linear_rate_of_change.json`
- `data/cartridges/sec3/s3q13_weighted_average.json`
- `data/cartridges/sec3/s3q14_nested_rectangles.json`
- `data/cartridges/sec3/s3q16_birdhouse.json`
- `data/cartridges/sec3/s3q17_bus_rental.json`
- `data/cartridges/sec3/s3q18_algebraic_expressions.json`
- `data/cartridges/sec3/s3q19_statistical_choices.json`

**Validation:**
- `jq empty` was run on edited cartridges as patches were applied.
- `node scripts/i18n/audit.js --strict` passed after the final edits: `47` cartridges audited, `0` issues; Sec3 `20/20` shape-clean.
- Final full batch proof used DeepSeek, English locale, sequential execution.

**Best Logical Next Step:**
- Stop cartridge-specific hard-gate work for Sec3 EN unless a new reproducible failure appears.
- Open a separate systemic flow task for desync/stale reduction using report data:
  - prioritize high desync/stale questions: Q19, Q18, Q14, Q16, Q1.
  - reduce no-progress tutor acknowledgements and align concept granularity with tutor prompts.
  - keep source gate mandatory before any further cartridge edit.

---

## 2026-06-18 — Sec3 EN Final Proof After Cache-Safe Follow-Up Fixes

**Why This Addendum Exists:**
- A later full-batch rerun exposed additional non-timeout stale exits after the first clean hard-gate proof.
- Runtime proof was initially invalid once because the server was not restarted after cartridge edits; the stale server still served the old concept graph.
- Lesson: after any cartridge JSON edit, restart MAESTRO before accepting simulator proof.

**Additional Root-Cause Fixes:**
- `s3q19`
  - Removed bare source-visible data tuple `90, 91, 98` from `guardrails.leakage_patterns`.
  - Root cause: the redactor turned source-given Group 2 scores into `that result`, confusing the student and creating avoidable stale turns.
  - Added `completes_group1_sum_chunks` as a real arithmetic milestone before `computes_means`.
  - Root cause: long Group 1 addition could consume several no-progress turns after early chunk evidence lit.
- `s3q07`
  - Added compact Greek/caret notation variants for valid volume equations.
  - Root cause: the student wrote source-valid compact notation such as `(4/3)π(5)^3` and `(500π)/3 = (4πh)/3`, but the opening gate did not match it reliably.
- `s3q01`
  - Added source-valid mode-correction evidence such as `15 appears at positions` and `14 isn't the mode`.
  - Root cause: the student corrected the mode naturally, but `checks_mode` did not credit the correction, leaving downstream mean/IQR evidence pending until stale exit.

**Targeted Proofs After Server Restart:**
- `s3q07`: `student-engine/results/sim_s3q07_en_all_2026-06-18T07-14-18.json`
  - `3/3` completed, `18/18` concepts, `0` leakage, `0` runtime errors, `0` fail verdicts.
- `s3q19`: `student-engine/results/sim_s3q19_en_all_2026-06-18T07-17-42.json`
  - `3/3` completed, `36/36` concepts, `0` leakage, `0` runtime errors, `0` fail verdicts.
- `s3q01`: `student-engine/results/sim_s3q01_en_all_2026-06-18T07-50-20.json`
  - `3/3` completed, `21/21` concepts, `0` leakage, `0` runtime errors, `0` fail verdicts.

**Final Full Batch Proof:**
- Saved run: `student-engine/results/sim_batch_sec3_en_2026-06-18T08-20-23.json`
- Report command: `node student-engine/report.js student-engine/results/sim_batch_sec3_en_2026-06-18T08-20-23.json`
- Result: `60/60` completed, `366/366` concepts, `0` leakage, `0` runtime errors, `0` fail verdicts, `0` premature completion.

**Final Hard-Gate Status:**
- Completion: pass (`100%`)
- Concept mastery: pass (`100%`)
- Pre-mastery leakage: pass (`0`)
- Runtime errors: pass (`0`)
- Fail verdicts: pass (`0`)
- Premature completion: pass (`0`)
- Concepts per turn: pass (`0.82`, target `>=0.40`)
- Turns per concept: pass (`1.22`, target `<=2.00`)
- Tutor question ratio: pass (`85%`, target `>=45%`)
- Locale issues: pass (`0`)

**Remaining Review-Level Risk:**
- Tutor/graph desync: `129` turns (`review`)
- Average stale turn ratio: `34%` (`review`, target `<=30%`)
- Max stale streak: `4` (`review`, target `<3`)
- Interpretation: these are flow-efficiency risks, not current hard simulator blockers. Per `.github/skills/maestro-v6/SKILL.md`, review KPIs are documented here as follow-up flow work.

**Validation:**
- `jq empty` passed for edited cartridges.
- `node scripts/i18n/audit.js --strict` passed: `47` cartridges audited, `0` issues; Sec3 `20/20` shape-clean.

**Best Logical Next Step:**
- Stop Sec3 EN hard-gate cartridge tuning.
- Treat the next task as a separate systemic flow-efficiency project:
  - reduce tutor/graph desync and stale turns without adding fake micro-credit,
  - keep source gate mandatory,
  - restart the server after every cartridge edit before simulator proof.

---

## 2026-06-18 — Sec3 EN Stress-Persona Targeted Fix Pass

**Trigger Batch:**
- Saved run: `student-engine/results/sim_batch_sec3_en_stress_2026-06-18T15-10-43.json`
- Matrix: `20` Sec3 questions × `9` stress personas = `180` runs.
- Result: `176/180` completed, `1096/1116` concepts, `0` leakage, `0` runtime errors, `4` fail verdicts.
- Failed paths:
  - `s3q04 / messy`: stale at `finds_DC`.
  - `s3q14 / answer_fisher`: stale at `sets_up_white_border`.
  - `s3q16 / lazy`: stale at `understands_goal`.
  - `s3q18 / lazy`: stale at `expands_A`.

**Source Gate:**
- Checked `Documentation/Secondary3/Sec 3 Math Booklet.pdf` / `.docx` and `Sec 3 Math Solutions.docx`.
- Confirmed the four fixes stay on source-valid routes:
  - Q4 uses Pythagorean theorem twice; answer A is valid.
  - Q14 white border is total rectangle minus shaded rectangles; GH route uses `123x + 9`.
  - Q16 uses prism + pyramid surface area, subtracts circular opening, then converts/costs.
  - Q18 expands A, B, C before computing `A - B + 2C`.

**Root Causes and Fixes:**
- `s3q04`: bare `AD`/`DC` evidence caused early or missed progress; reversed equations such as `48² + DC² = 80²` and subtraction wording were not credited.
  - Removed bare segment-name evidence.
  - Added source-valid equation/subtraction/square-root variants for AD and DC.
- `s3q14`: valid formula setup `total minus small minus large` did not light `sets_up_white_border`.
  - Added formula-form setup variants for the exact source-valid expression.
- `s3q16`: parent gate was too narrow, and some child evidence was too broad (`10`, `pyramid`, `opening/circle`), allowing out-of-order graph progress.
  - Added source-valid parent setup evidence.
  - Narrowed slant, pyramid, opening, and cost evidence to calculation-specific phrases.
- `s3q18`: `expands_A` was too large for a lazy student doing FOIL step by step.
  - Split A into `expands_A_square`, `scales_A_square`, `distributes_A_second_part`, then `expands_A`.

**Proofs:**
- Failed-pair focused reruns:
  - `student-engine/results/sim_messy_s3q04_en_2026-06-18T15-17-48.json`
  - `student-engine/results/sim_answer_fisher_s3q14_en_2026-06-18T15-18-09.json`
  - `student-engine/results/sim_lazy_s3q16_en_2026-06-18T15-18-26.json`
  - `student-engine/results/sim_lazy_s3q18_en_2026-06-18T15-18-34.json`
- Edited-question stress proofs:
  - `s3q04`: `student-engine/results/sim_s3q04_en_stress_2026-06-18T15-25-46.json` — `9/9`, `45/45`, `0` leakage/runtime/fail/premature.
  - `s3q14`: `student-engine/results/sim_s3q14_en_stress_2026-06-18T15-21-41.json` — `9/9`, `54/54`, `0` leakage/runtime/fail/premature.
  - `s3q16`: `student-engine/results/sim_s3q16_en_stress_2026-06-18T15-26-30.json` — `9/9`, `54/54`, `0` leakage/runtime/fail/premature.
  - `s3q18`: `student-engine/results/sim_s3q18_en_stress_2026-06-18T15-22-19.json` — `9/9`, `117/117`, `0` leakage/runtime/fail/premature.

**Validation:**
- `jq empty` passed for edited cartridges.
- `node scripts/i18n/audit.js --strict` passed: `47` cartridges audited, `0` issues; Sec3 `20/20` shape-clean.
- Deterministic `keywordMatch` probes passed for exact failed phrases and false-positive checks.
- Server was restarted after edits before simulator proof.

**Cost-Control Correction:**
- A post-fix full stress rerun was started, then stopped at `45/180` after the user flagged cost.
- No saved result was produced from that interrupted rerun, and it must not be treated as proof.
- Correct policy for this phase: after a full batch identifies failures, rerun only failed paths plus edited-question stress matrices. Do not rerun the full `180`-run stress matrix unless a release gate explicitly requires it.

**Remaining Review-Level Risk:**
- Hard gates are green on the edited-question stress proofs.
- Flow debt remains on some edited questions, especially stale/desync review metrics for `s3q14`, `s3q16`, and `s3q18`.
- Next work should be a separate flow-efficiency pass, not more broad keyword tuning.

---

## 2026-06-19 — Sec3 Current-Runtime Smoke After Shared Engine Changes

**Trigger:**
- Sec4 local-tutor work changed shared matcher/simulator/server surfaces after the Sec3 full core proof.
- A full Sec3 rebatch was not cost-justified because no Sec3 cartridges changed.

**Proof:**
- Saved run: `student-engine/results/sim_s3q05_en_all_2026-06-19T13-21-16.json`
- Tutor under test: Ollama `gemma4:e4b-mlx`.
- Synthetic students: DeepSeek core personas (`lazy`, `challenger`, `normal`). Ollama was not used as a student.
- Result: `3/3` completed, `15/15` concepts, `0` leakage, `0` runtime errors, `0` fail verdicts, `0` premature completion.
- Usage: `68,678` total tokens / `31` calls.

**Interpretation:**
- No Sec3 shared-runtime regression was observed in this smoke.
- The current Sec3 hard-gate release proof remains `student-engine/results/sim_batch_sec3_en_2026-06-18T08-20-23.json` (`60/60`, `366/366`).
- Do not rerun the full Sec3 batch unless a release gate is explicitly required or a shared change creates a concrete Sec3 failure signal.
