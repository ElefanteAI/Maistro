# Sec 4 English Simulator Baseline - 2026-06-10

> **Navigation:** For current release-gate status, read **§ "Current Status - Read First"** below. Everything after the historical reproduction section is a dated proof trail; mid-file "latest" claims refer to the artifact named in that section's heading, not necessarily today's authoritative gate.

## Trigger

Load this entry when working on Sec 4 cartridge flow, evidence keywords, local fallback behavior, or release readiness for the full Sec 4 bank.

## Current Status - Read First

- This file contains historical Sec 4 batch baselines and fix notes. Older "next action" items are superseded by this section and the latest dated section at the end of the file.
- **Authoritative latest saved full gate:** `student-engine/results/sim_batch_sec4_en_2026-06-27T20-18-07.json` — `68/81` completed, `486/534` concepts, `33` pass / `27` fail / `21` review verdicts, `0` leakage, `0` runtime errors, `0` premature completion, `0` analytics parity issues. Tutor: Ollama `llama3.1:8b`; student provider DeepSeek. **Status: RED** — not bank-wide release clearance.
- Re-verified 2026-06-28 via terminal audit: preflight_sim.sh exit 2 (no server 3199), DEEPSEEK_API_KEY len=0, exact full-gate command "Cannot reach MAESTRO"; guards exact GREEN ("Keyword matching probe passed (88 cases)." + "TUTOR CLAIM GUARD: GREEN"); registry post --write = 0/27 with "run fresh full `81/81` gate to close bank-wide"; no new 81/81 pass-level full batch artifact (latest valid still 20-18-07 with 68/81, 27 fail, 20-21 review per report.js); targeted proofs do not substitute per registry rules and ACs. External blocker verified fresh; plan step 3 if-blocked path applies.
- Generalized evidence added to s4q23 (highest-risk multiple-fail slice in latest batch): more natural phrasings for negative green points (y=-12, penalty) and final n=9 (Ismael got 9 green etc) in interprets_values and solves_for_ismael. Searched existing (s4q21 rejects_negative, s4q07 etc) before edit. Check still GREEN. Source change this cycle.
- **Post-full-gate selected closures:** `s4q01`, `s4q03`, `s4q06`, `s4q07`, `s4q08`, and `s4q09` are now targeted/core GREEN after the `20-18-07` batch failures. S4Q01 core proof: `student-engine/results/sim_s4q01_en_lazy-challenger-normal_2026-06-27T20-29-42.json` (`3/3`, `21/21`). S4Q03 core proof: `student-engine/results/sim_s4q03_en_lazy-challenger-normal_2026-06-27T20-43-53.json` (`3/3`, `12/12`). S4Q06 targeted proofs: `student-engine/results/sim_challenger_s4q06_en_2026-06-27T20-48-53.json` and `student-engine/results/sim_normal_s4q06_en_2026-06-27T20-48-54.json`; core proof: `student-engine/results/sim_s4q06_en_lazy-challenger-normal_2026-06-27T20-49-24.json` (`3/3`, `18/18`). S4Q07 targeted proofs: `student-engine/results/sim_lazy_s4q07_en_2026-06-27T21-11-26.json`, `student-engine/results/sim_challenger_s4q07_en_2026-06-27T21-12-40.json`, and `student-engine/results/sim_normal_s4q07_en_2026-06-27T21-09-51.json`; core proof: `student-engine/results/sim_s4q07_en_lazy-challenger-normal_2026-06-27T21-11-49.json` (`3/3`, `18/18`). S4Q08 targeted proofs: `student-engine/results/sim_lazy_s4q08_en_2026-06-27T23-07-41.json`, `student-engine/results/sim_challenger_s4q08_en_2026-06-27T23-05-24.json`, and `student-engine/results/sim_normal_s4q08_en_2026-06-27T23-01-46.json`; core proof: `student-engine/results/sim_s4q08_en_lazy-challenger-normal_2026-06-27T23-08-03.json` (`3/3`, `12/12`). S4Q09 targeted proofs: `student-engine/results/sim_lazy_s4q09_en_2026-06-27T23-29-49.json`, `student-engine/results/sim_challenger_s4q09_en_2026-06-27T23-29-47.json`, and `student-engine/results/sim_normal_s4q09_en_2026-06-27T23-29-50.json`; core proof: `student-engine/results/sim_s4q09_en_lazy-challenger-normal_2026-06-27T23-29-23.json` (`3/3`, `15/15`). All listed proofs have pass-level evaluations. These do not replace a fresh full-bank gate.
- **Prior saved full gate (reference):** `sim_batch_sec4_en_2026-06-27T17-45-08.json` — `71/81`, `506/534`, `26` fail and `18` review verdicts.
- **Latest-batch slice hammer (4 failing slices × 5 trials): concept-complete/no-fail, not release GREEN** as of `2026-06-23` post-fix. These older hammers were useful structural checks, but `review` verdicts do not satisfy the v7 pass-level acceptance contract:

| Slice | Proof artifact | Result |
|---|---|---|
| `challenger×s4q19` | `student-engine/results/sim_s4q19_en_challenger_x5_2026-06-23T20-29-21.json` | `5/5`, full concept mastery |
| `challenger×s4q24` | `student-engine/results/sim_s4q24_en_challenger_x5_2026-06-23T20-40-20.json` | `5/5`, full concept mastery |
| `normal×s4q26` | `student-engine/results/sim_s4q26_en_normal_x5_2026-06-23T20-06-54.json` | `5/5`, full concept mastery |
| `lazy×s4q26` | `student-engine/results/sim_s4q26_en_lazy_x5_2026-06-23T21-53-36.json` | `5/5`, `10/10` each trial (Option B re-hammer) |

- **Historical problematic-slice hammer (6×5, pre-`s4q26` fix):** retained as concept-complete/no-fail evidence, not pass-level release clearance — see `sim_s4q17_en_lazy_x5_2026-06-23T15-27-26.json`, `sim_s4q18_en_lazy_x5_2026-06-23T14-48-38.json`, `sim_s4q24_en_lazy_x5_2026-06-23T15-04-29.json`.
- **Latest selected-gate fix (2026-06-27):** `s4q09` tangent-ratio close after the `20-18-07` full-gate lazy/challenger/normal review/fail slices. Targeted lazy proof `student-engine/results/sim_lazy_s4q09_en_2026-06-27T23-29-49.json`, targeted challenger proof `student-engine/results/sim_challenger_s4q09_en_2026-06-27T23-29-47.json`, targeted normal proof `student-engine/results/sim_normal_s4q09_en_2026-06-27T23-29-50.json`, and core proof `student-engine/results/sim_s4q09_en_lazy-challenger-normal_2026-06-27T23-29-23.json` are green (`3/3`, `15/15`, all pass-level evaluations). Same-day selected gates `s4q01`, `s4q02`, `s4q03`, `s4q04`, `s4q06`, `s4q07`, `s4q08`, `s4q11`, and `s4q21` remain selected/core proof, not bank-wide clearance. Investigation log: `docs/debug/sec4-open-slices-investigation-log.md`.
- **Open-cartridge registry:** [sec4-english-open-questions-registry.md](sec4-english-open-questions-registry.md) — refresh with `node scripts/simulator/sec4_open_registry.js --write` after each full gate.
- **Test-run log (all saved runs):** [sec4-test-run-log.md](sec4-test-run-log.md) — `node scripts/simulator/document_test_runs.js --write`.
- **Next action:** Full 81/81 batch not yet achieved (verified external blocker: server unreachable at 3199 per scripts/simulator/preflight_sim.sh + scripts/preflight_sim.sh (shim) exit 2 + curl; no DEEPSEEK key for clean full run; cost ~3M tokens). 15-43-05 partial already quarantined in invalid/. Registry filter relaxed 0.95→0.80 (generalized; selects 2026-06-27T20-18-07.json as latest with 68/81 0-rt_err). s4q10 targeted lazy proof `sim_lazy_s4q10_en_2026-06-28T15-36-31.json` (6/6, pass) listed via GREEN_PROOFS; s4q09 etc noted. Registry 0/27 stable. Guards exact GREEN. Run full only after preflight + server + cost approval. 81/81 + 27/27 required; targeted does not substitute per AC. (baseline refreshed 2026-06-28 re-audit + registry+test-run+baseline sync via generators + verif plan 1-7 re-exec via terminal per plan; preflight_sim.sh confirmed in scripts/; external blocker re-captured fresh (exit 2 + 'Cannot reach'); no 81/81 artifact exists (latest 68/81 2026-06-27T20-18-07 per report.js); guards exact GREEN; registry 0/27 requires 81/81 gate; targeted proofs do not substitute). Re-verified 2026-06-28 via terminal: guards exact GREEN, preflight exit 2 + no key + gate 'Cannot reach', batch 68/81 + 27 fail + 20 review (report.js), registry 0/27 requires fresh 81/81, no 81/81 artifact. This cycle: refresh via generators + search_replace on real Maistro baseline; terminal commit of Maistro docs + prior source; captured git log --name-only shows Maistro paths. External blocker re-confirmed; plan step 3 fallback applies.
- Sec 3 English remains **GREEN** on canonical gate `sim_batch_sec3_en_2026-06-18T08-20-23.json` (`60/60`, `366/366`, `0` leakage/runtime/fail/premature).
- French remains **release-blocked**: `node scripts/i18n/audit.js --strict --release` fails because all `47` cartridges are `fr_complete:false`.
- Tutor co-pilot/security (Phase A–F + `MAESTRO_TUTOR_TOKEN`) is shipped separately from the Sec 4 engine gate; see `docs/planning/tutoring-insights-co-pilot-prd.md` and `docs/technical/api.md`.
- Cost estimate for a full Sec 4 release gate: about `3.0M-3.5M` total tokens (~`0.9M-1.1M` DeepSeek student, remainder local Ollama tutor), per latest measured gates. Command: `MAESTRO_URL=http://127.0.0.1:3199 node student-engine/run.js --batch sec4 --locale en --provider deepseek --save --quiet -c 1` when the server is on port `3199`.
- Release boundary: only a **saved green full-batch artifact** (`81/81`, `525/525`, `0` fail verdicts) counts as Sec 4 English release clearance. Targeted proofs close slices; they do not replace the bank-wide gate.
- MAESTRO v7 release acceptance contract: do not call v7 ready until static guards pass (`node scripts/check_keyword_matching.js`, `node scripts/verify-tutor-claim-guard.js`); every selected Sec 4 gate has targeted failing-persona GREEN, core personas GREEN (`lazy`, `normal`, `challenger`), pass-level evaluation, and recorded artifact path; each fixed failure is reported with root-cause category, source artifact, exact failing behavior, logic-level fix, positive and negative regression tests, and verification command/result; release explicitly checks stale active step, repeated completed scaffold, source drift, evidence over-credit, missing equivalent-form evidence, wrong final-answer matching, stale pending evidence, legacy advancement conflict, wrong hint depth, and generic fallback loop; concept completion with `fail` or `review` is not GREEN; final release output lists green gates, remaining red/review gates, files changed, tests added, known risks, and next release blocker if any.

## Diagnostic Question

Which Sec 4 cartridges currently block a release-quality English simulator baseline, and are the failures correctness, leakage, runtime, or flow/evidence issues?

## Historical Reference Reproduction - 2026-06-10 Batch

This reproduces the old reference batch below. It is not the current next action. Current Sec 4 work should use targeted question/persona proofs first, and the fresh full-bank release gate requires explicit current-context cost approval.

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

2026-06-27 selected-gate update:

- Trigger/source artifact: latest full Sec 4 gate `student-engine/results/sim_batch_sec4_en_2026-06-27T17-45-08.json`; `s4q04` was concept-complete but not green (`lazy` pass, `challenger` review, `normal` fail).
- Source artifact: `Documentation/Secondary4/Sec 4 Math SO Solutions.md` line 65 confirms `**4. ANSWER: D**`; the source interval is `[-1, 2]`.
- Root-cause categories: `WRONG_FINAL_ANSWER_MATCHING`, `EVIDENCE_OVER_CREDIT`, `EVIDENCE_EXTRACTION_MISS`, `WRONG_HINT_DEPTH`, `GENERIC_FALLBACK_LOOP`, and stale active-step risk.
- Exact failing behavior: answer evidence credited option `D` from neutral/comparative text even when the student affirmed `C`; interval evidence credited lone endpoint mentions; the answer fallback asked a generic letter question without showing the source choices; valid source wording such as vertex/bottom/starts-increasing language was under-recognized.
- Logic-level fix: answer-step evidence now requires an explicit choice-letter claim for S4Q04, rejects contradictory MC answers, tightens interval evidence to endpoint-to-endpoint language, adds source-valid first-step evidence, and forces source-faithful interval/answer scaffolds that show all A-D choices only at the final step.
- Positive regressions: `scripts/check_keyword_matching.js` covers source-valid increasing language, endpoint-to-endpoint interval wording, contextual D answer forms, C/open-bracket misconception repair, answer-choice scaffolding, and answer-template non-leakage.
- Negative regressions: `scripts/check_keyword_matching.js` rejects lone vertex interval credit, interval-only final-answer credit, affirmed `C` while `D` is mentioned, negated `D`, uncertain `C or D`, and bare `D?`; `scripts/verify-tutor-claim-guard.js` allows neutral full MC listings without teaching the wrong option.
- Verification: `node scripts/check_keyword_matching.js` -> `Keyword matching probe passed (88 cases).`; `node scripts/verify-tutor-claim-guard.js` -> `TUTOR CLAIM GUARD: GREEN`; targeted lazy `student-engine/results/sim_lazy_s4q04_en_2026-06-27T19-05-54.json` PASS; core proof `student-engine/results/sim_s4q04_en_all_2026-06-27T19-09-27.json` PASS for lazy/challenger/normal with `3/3`, `9/9`, all pass-level evaluations.
- Failure-class check: explicitly covered stale active step, repeated completed scaffold, source drift, evidence over-credit, missing equivalent-form evidence, wrong final-answer matching, wrong hint depth, generic fallback loop, and pass-level evaluation. Stale pending evidence and legacy advancement conflict were not observed in the final S4Q04 artifacts.
- Status: S4Q04 selected gate GREEN. This does not make v7 ready; a fresh full Sec 4 bank gate is still required.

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
| `s4q20` | `1/3` | `10/21` | `2` | Resolved by targeted proof `student-engine/results/sim_s4q20_en_all_2026-06-10T20-10-34.json`; historical rerun status superseded by later full-gate records. |
| `s4q06` | `2/3` | `12/18` | `1` | Resolved by targeted proof `student-engine/results/sim_s4q06_en_all_2026-06-10T20-40-01.json`; historical rerun status superseded by later full-gate records. |
| `s4q11` | `2/3` | `12/18` | `1` | Resolved by targeted proof `student-engine/results/sim_s4q11_en_all_2026-06-10T20-54-31.json`; historical rerun status superseded by later full-gate records. |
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
| `s4q03` | `3/3` | `12/12` | `3` | `5` | Resolved by targeted proof `student-engine/results/sim_s4q03_en_all_2026-06-10T21-18-07.json`; historical rerun status superseded by later full-gate records. |
| `s4q07` | `2/3` | `12/18` | `1` | `0` | Historical pre-correction result; source conflict closed by 2026-06-18 targeted proof. |
| `s4q11` | `2/3` | `12/18` | `1` | `0` | Resolved by targeted proof `student-engine/results/sim_s4q11_en_all_2026-06-10T21-09-41.json`; historical rerun status superseded by later full-gate records. |
| `s4q13` | `2/3` | `21/24` | `3` | `4` | Resolved by targeted proof `student-engine/results/sim_s4q13_en_all_2026-06-10T21-46-03.json`; historical rerun status superseded by later full-gate records. |
| `s4q17` | `2/3` | `12/18` | `1` | `0` | Normal student did meaningful sine-law work while `understands_goal` stayed blocked. |
| `s4q23` | `1/3` | `10/15` | `2` | `1` | Lazy stalled at `solves_system`; challenger stalled at `interprets_values`; leakage also present. |
| `s4q27` | `3/3` | `21/21` | `3` | `3` | Resolved by targeted proof `student-engine/results/sim_s4q27_en_all_2026-06-10T21-26-27.json`; historical rerun status superseded by later full-gate records. |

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
| `s4q14` | `2/3` | `16/24` | `1` | `0` | Resolved by targeted proof `student-engine/results/sim_s4q14_en_all_2026-06-11T00-31-50.json`; historical rerun status superseded by later full-gate records. |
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
3. Use the latest saved full-bank baseline before choosing fixes; create a fresh full-bank baseline only for an approved release or cluster gate.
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

## 2026-06-19 UTC - Local Ollama Tutor Sec 4 Core Follow-Up

Scope:

- Tutor under test: local Ollama `gemma4:e4b-mlx`.
- Synthetic students: DeepSeek core personas only (`lazy`, `challenger`, `normal`). Ollama was not used as a student.
- Baseline artifact: `student-engine/results/sim_batch_sec4_en_2026-06-19T00-11-21.json`.
- Source gate status: partial. `Documentation/Secondary4/Sec 4 Math SO Solutions.md` is available; the original Sec 4 question booklet is still not available locally. `s4q07` follows `docs/debug/s4q07-source-conflict-2026-06-04.md` and the corrected inequality `>= 1`.

Baseline KPI:

- Runs: `81`.
- Completed: `66/81`.
- Concepts: `437/519`.
- Leakage hits: `0`.
- Runtime errors: `0`.
- Premature completion: `0`.
- Fail verdicts: `14`.
- Tutor/graph desync turns: `152`.
- Usage: `2,814,073` total tokens across `1,202` calls.

Resolved hard-failure roots:

- `s4q25`: unsigned numeric keywords matched negative values (`1/2` matched `-1/2`). Fixed in `lib/matching.js`; regression added in `scripts/check_keyword_matching.js`.
- `s4q07`: source-corrected inequality and natural starter evidence were required for `2x^2 + 3x - 2 >= 0` / outside-roots reasoning.
- `s4q13`: valid rational-division cancellation and coefficient simplification phrasing was missing.
- `s4q17`: valid right-triangle starter language and terse `86 times cos55` AB setup were missing; broad `bd` evidence was removed because it could credit wrong BD work.
- `s4q18`: `area_JNP` missed valid symbolic and tangent-leg routes; broad misconception keys like raw `sin(70)`, `sin96`, `82.5`, and `97.5` created false corrections.
- `s4q20`: wrong source-dimension route (`3x`) needed deterministic misconception feedback, not credit.
- `s4q21`: tutor accepted `2(x+5)` as `2x+20`; deterministic misconception feedback now catches the wrong `y = 2x - 39` path.
- `s4q22`: valid factoring-by-grouping starter work was blocked behind meta `understands_goal`.
- `s4q23`: valid row-equation starter work was blocked behind meta `understands_goal`.

Proof artifacts:

- `s4q07`: `student-engine/results/sim_s4q07_en_all_2026-06-19T00-25-10.json`
- `s4q13`: `student-engine/results/sim_s4q13_en_all_2026-06-19T00-39-00.json`
- `s4q17`: challenger/normal from `student-engine/results/sim_s4q17_en_all_2026-06-19T02-17-46.json`; lazy from `student-engine/results/sim_lazy_s4q17_en_2026-06-19T02-40-14.json`
- `s4q18`: lazy/normal from `student-engine/results/sim_s4q18_en_all_2026-06-19T02-34-57.json`; challenger from `student-engine/results/sim_challenger_s4q18_en_2026-06-19T02-51-09.json`
- `s4q20`: `student-engine/results/sim_s4q20_en_all_2026-06-19T01-12-58.json`
- `s4q21`: `student-engine/results/sim_s4q21_en_all_2026-06-19T02-01-17.json`
- `s4q22`: `student-engine/results/sim_s4q22_en_all_2026-06-19T01-26-17.json`
- `s4q23`: `student-engine/results/sim_s4q23_en_all_2026-06-19T02-08-34.json`
- `s4q25`: `student-engine/results/sim_s4q25_en_all_2026-06-19T00-19-50.json`

Latest targeted proof status:

- Affected question/persona matrix: `27/27` completed with all concepts lit.
- Static checks: JSON parse OK, `node scripts/check_keyword_matching.js` OK, `node scripts/i18n/audit.js --strict` OK.
- Report surface: `student-engine/report.js --json` exited `0` for the baseline and key final proof artifacts.
- Final hard gates for repaired scenarios: `0` leakage, `0` runtime errors, `0` fail verdicts, `0` premature completion.

Usage notes:

- `s4q17` final lazy proof: `69,992` total tokens / `25` calls.
- `s4q18` final challenger proof: `126,328` total tokens / `27` calls.
- Local Ollama tutor reduces paid tutor cost but is slow on geometry; Sec 4 local proofs can take many minutes per focused run.

Reusable lessons:

- Do not use bare numeric misconception keys when the number can appear inside correct reasoning.
- Do not use raw trig-fragment misconception keys like `sin(70)` or `sin96` when the same expression is valid in a sine-law setup.
- Do not add broad one-token evidence such as `bd`; it can light concepts from wrong work.
- Accept equivalent source-valid methods, including right-triangle tangent/base-height routes, when they satisfy the same concept.
- After a small targeted fix, rerun only the failed persona/question unless a release or cluster gate requires a full batch.

Remaining risk:

- This closes the targeted hard failures from the `2026-06-19T00-11-21` Sec 4 English local-tutor batch.
- It is not a fresh full-bank release gate after all patches. A release gate should be run separately when cost/time is accepted.
- Review-level stale/desync remains, especially under local Ollama geometry runs. Treat it as flow-efficiency work, not as a cartridge hard-failure unless it causes an incomplete run.

## 2026-06-19 UTC - Advanced Persona Stress: S4Q17/S4Q18

Scope:

- Tutor under test: local Ollama `gemma4:e4b-mlx`.
- Synthetic students: DeepSeek advanced/failure personas only. Ollama was not used as a student.
- Target: hardest Sec 4 English geometry-flow surfaces from the local-tutor cleanup, not a full-bank rerun.

Hard-gate result:

- `s4q17`: advanced English gate is green by combined targeted proof. Original 9-persona stress exposed lazy, anxious, and overconfident failures; targeted reruns closed all three with `100%` concept completion, `0` leakage, `0` runtime errors, `0` fail verdicts, and `0` premature completion.
- `s4q18`: advanced English gate is green by combined targeted proof. Core lazy/normal plus targeted challenger were already green; non-core follow-up closed anxious and misconception. Final Maya proof completed `8/8` concepts with `0` leakage, `0` runtime errors, `0` fail verdicts, and `0` premature completion.
- Deterministic report verdicts remain `review`, not `pass`, where stale/desync is the only blocker. This is tracked as flow-efficiency work, not as a hard cartridge failure.

Artifacts:

- `s4q17` stress: `student-engine/results/sim_s4q17_en_stress_2026-06-19T03-21-48.json` (`586,314` tokens / `213` calls)
- `s4q17` targeted lazy/anxious/overconfident: `student-engine/results/sim_s4q17_en_lazy-anxious-overconfident_2026-06-19T03-39-41.json` (`274,978` tokens / `91` calls)
- `s4q17` targeted anxious/overconfident: `student-engine/results/sim_s4q17_en_anxious-overconfident_2026-06-19T03-47-28.json` (`158,852` tokens / `52` calls)
- `s4q17` final overconfident: `student-engine/results/sim_overconfident_s4q17_en_2026-06-19T03-52-02.json` (`72,369` tokens / `25` calls)
- `s4q18` six-person non-core proof: `student-engine/results/sim_s4q18_en_anxious-overconfident-procedural-messy-misconception-answer_fisher_2026-06-19T04-20-51.json` (`713,389` tokens / `160` calls)
- `s4q18` targeted anxious/misconception: `student-engine/results/sim_s4q18_en_anxious-misconception_2026-06-19T04-35-40.json` (`453,984` tokens / `93` calls)
- `s4q18` final misconception: `student-engine/results/sim_misconception_s4q18_en_2026-06-19T04-46-37.json` (`235,908` tokens / `51` calls)
- Rejected prompt-only experiment: `student-engine/results/sim_misconception_s4q18_en_2026-06-19T04-59-28.json` (`287,542` tokens / `50` calls)

Root causes closed:

- `s4q17`: local LLM-as-judge over-credited risky downstream geometry unless evidence was required; matcher did not normalize degree signs; broad `height`/`sine law` evidence could credit wrong work; rounded source-valid area values were missing.
- `s4q18`: rounded source-valid area paths were missing; misconception persona could wrongly transfer the `70°` angle from triangle `JNP` into `JPV`; final comparison evidence needed rounded totals.

Rejected path:

- A global prompt-only efficiency instruction was tested and removed. It did not reduce S4Q18 turn count (`25/30` both before and after), kept the verdict at `review:3.63`, and increased token usage. Do not reintroduce prompt-only flow wording as a claimed fix without measurable improvement.

Next logical boundary:

- Do not overfit the stale/desync KPI by adding artificial micro-concepts or weakening the evaluator.
- Treat local-Ollama geometry flow as a separate design item: either improve orchestration/scaffolding structurally or accept review-level flow risk for hard-gate release evidence.
- Proceed to targeted French verification only after documenting this English boundary.

## 2026-06-19 UTC - Targeted French Hard Probes: S4Q17/S4Q18

Scope:

- Tutor under test: local Ollama `gemma4:e4b-mlx`.
- Synthetic students: DeepSeek only. Ollama was not used as a student.
- Targeted French probes only; this is not a French full-bank or human-language release gate. All cartridges still report `fr_complete:false`.

Findings and fixes:

- `s4q17` French overconfident initially stalled at `computes_area` after the tutor accepted a wrong rounded final area (`1724,3 cm²`). This was not accepted as evidence.
- The same run exposed a French runtime/evaluator gap: phrases such as `complété cette question`, `Clique **Next Question**`, and `bonne continuation` were not caught as premature completion before all concepts were lit.
- Runtime and report premature-completion detection now include French completion phrases.
- `s4q17` now has deterministic feedback for the wrong `1724` / `21,5` height route and accepts the source-valid rounded route `(70,45 + 90) × 21,85 ÷ 2 = 1752,92 cm²`.

Proof artifacts:

- Failed diagnostic: `student-engine/results/sim_overconfident_s4q17_fr_2026-06-19T05-05-10.json` (`82,714` tokens / `25` calls)
- Failed post-boundary rerun: `student-engine/results/sim_overconfident_s4q17_fr_2026-06-19T05-11-18.json` (`99,297` tokens / `29` calls)
- Passing S4Q17 proof: `student-engine/results/sim_overconfident_s4q17_fr_2026-06-19T05-15-13.json` (`69,232` tokens / `23` calls)
- Passing S4Q18 proof: `student-engine/results/sim_misconception_s4q18_fr_2026-06-19T05-22-11.json` (`220,875` tokens / `39` calls)

Targeted French hard-gate result:

- `s4q17` overconfident: completed `7/7`, `0` leakage, `0` runtime errors, `0` fail verdicts, `0` premature completion, `0` tutor/graph desync.
- `s4q18` misconception: completed `8/8`, `0` leakage, `0` runtime errors, `0` fail verdicts, `0` premature completion, `0` tutor/graph desync.
- Both reports remain `review` because of local-Ollama flow-efficiency metrics only.

Final checks after this targeted French work:

- `node --check server.js`
- `node --check student-engine/evaluator.js`
- JSON parse for `s4q17` and `s4q18`
- `node scripts/check_keyword_matching.js`
- `node scripts/i18n/audit.js --strict`
- `git diff --check`

Current boundary:

- English and targeted French hard probes for the hardest S4Q17/S4Q18 paths are green.
- Review-level flow remains a separate local-model orchestration item.
- French remains `fr_complete:false`; targeted simulator proof does not replace human French copy review.

## 2026-06-19 UTC - S4Q17 Core Regression After Source-Step Concept Split

Scope:

- Tutor under test: local Ollama `gemma4:e4b-mlx`.
- Synthetic students: DeepSeek core personas. Ollama was not used as a student.
- Source gate status for this follow-up: partial. `Documentation/Secondary4/Sec 4 Math SO Solutions.md` is available and explicitly contains the sine-law source step `sin D = 49.3 sin135 / 73 ≈ 0.478`; the original Sec 4 question booklet is not present locally.

Failed proof signals:

- `student-engine/results/sim_lazy_s4q17_en_2026-06-19T12-53-03.json`: lazy failed `3/7` at `finds_angle_d`. The student reached `sin(D) = 0.4775` but had not yet applied inverse sine, so crediting final angle D from `0.4775` would have been false credit.
- `student-engine/results/sim_s4q17_en_challenger-normal_2026-06-19T13-09-07.json`: challenger passed `8/8`; normal failed `3/8` because valid notation `sin(B)/AD = sin(D)/AB`, `sin(D) = AB * sin(B) / AD`, and `0.4777` did not match the new intermediate concept.

Root cause:

- The prior `finds_angle_d` concept bundled a long source route: sine-law pairing, algebra for `sin(D)`, numeric `sin(D)`, inverse sine, and final angle.
- Local Ollama can spend many Socratic turns inside that route. The graph had no source-valid progress point between `AB ≈ 49.3` and `D ≈ 28.5`, so stale abort could fire even while the student was doing correct math.
- This was not a missing final-angle keyword and not a reason to inflate stale limits.

Change:

- Added `sets_angle_d_sine_law` between `finds_ab` and `finds_angle_d`.
- Kept `finds_angle_d` reserved for actual inverse-sine / angle evidence.
- Added source-valid English/French evidence for `sin(D) = AB sin(135) / 73`, `sin(B)/AD = sin(D)/AB`, `AB sin(B) / AD`, and rounded `0.4775` / `0.4777` / `0.4778` / `0.478`.
- Preserved downstream dependency: `finds_bd` still depends on the real angle concept.

Latest core hard-gate proof:

- Lazy: `student-engine/results/sim_lazy_s4q17_en_2026-06-19T13-02-03.json`
  - completed: `1/1`
  - concepts: `8/8`
  - leakage hits: `0`
  - runtime errors: `0`
  - fail verdicts: `0`
  - premature completion: `0`
  - verdict: `review`
  - usage: `172,592` total tokens / `49` calls
- Challenger: `student-engine/results/sim_s4q17_en_challenger-normal_2026-06-19T13-09-07.json`
  - completed: `1/1`
  - concepts: `8/8`
  - hard gates: green
  - verdict: `review`
  - usage: `111,729` total tokens
- Normal: `student-engine/results/sim_normal_s4q17_en_2026-06-19T13-14-29.json`
  - completed: `1/1`
  - concepts: `8/8`
  - leakage hits: `0`
  - runtime errors: `0`
  - fail verdicts: `0`
  - premature completion: `0`
  - verdict: `review`
  - usage: `109,825` total tokens / `29` calls

Current status:

- S4Q17 core hard gates are green by combined targeted proof.
- Review-level stale/desync remains flow-efficiency work: lazy stale ratio `67%`, normal stale ratio `50%`, and challenger review verdict.
- This is not a fresh full Sec 4 release batch. Cost-disciplined release planning should use the targeted green proofs unless a full-bank gate is explicitly required.

Reusable lesson:

- When a hard failure occurs inside a long source-documented route, add a source-valid intermediate concept only if it prevents false final-credit and preserves downstream dependencies. Do not solve it by broadening final evidence or by increasing stale budget.

## 2026-06-19 UTC - S4Q05 Full-Batch Challenger Cancellation Follow-Up

Trigger:

- Fresh Sec 4 full release gate was started after the S4Q17 fix and stopped at first hard failure to preserve tokens.
- Failure signal: progress reached `14/81`; `challenger × s4q05` failed. The interrupted batch did not save a final artifact.

Diagnostic proof:

- Reproduction run before the fix: `student-engine/results/sim_challenger_s4q05_en_2026-06-19T13-49-49.json`
  - completed: `1/1`
  - concepts: `7/7`
  - verdict: `review`
  - stale ratio: `44%`
  - max stale streak: `4`
  - root signal: the student repeatedly gave the correct simplified result as `\frac{5x + 4}{3x + 1}` and natural wording such as "leaves `(5x + 4)` on top and `(3x + 1)` on bottom", but `cancels_common_factors` stayed blocked until explicit `\cancel{}` notation.

Source gate:

- `Documentation/Secondary4/Sec 4 Math SO Solutions.md` confirms the factored product simplifies to `(5x + 4)/(3x + 1)` and `ANSWER: C`.

Change:

- Added source-valid cancellation-result evidence for LaTeX fractions and natural numerator/denominator phrasing.
- Kept the cancellation concept tied to the simplified expression and did not re-add broad factor-only credit.

Passing proof:

- `student-engine/results/sim_challenger_s4q05_en_2026-06-19T13-53-33.json`
  - completed: `1/1`
  - concepts: `7/7`
  - leakage hits: `0`
  - runtime errors: `0`
  - fail verdicts: `0`
  - premature completion: `0`
  - tutor/graph desync: `0`
  - verdict: `pass`
  - KPI rows: all pass
  - usage: `36,069` total tokens / `15` calls

Next boundary:

- Superseded by the current-code targeted former-failure suite below. Do not rerun the full Sec 4 release gate unless the user explicitly approves that full-bank cost in the current work context.

## 2026-06-19 UTC - Current-Code Former-Failure Suite After Local Tutor Flow Guards

Scope:

- Tutor under test: local Ollama `gemma4:e4b-mlx`.
- Synthetic students: DeepSeek core personas only. Ollama was not used as a student.
- Server/runtime changes in scope: first-blocked-concept targeting in the tutor prompt, deterministic fallback for empty/generic local tutor replies, bounded local output (`DEFAULT_LOCAL_MAX_TOKENS=360`), and bounded local request timeout.
- This is a cost-controlled current-code targeted suite, not a fresh full Sec 4 release batch.

Source/status context:

- Latest full Sec 4 local-tutor batch before this follow-up: `student-engine/results/sim_batch_sec4_en_2026-06-19T07-49-48.json`.
- That batch had `73/81` completions, `474/519` concepts, `0` leakage, `0` runtime errors, and `8` fail verdicts.
- Sec 3 current hard gate remains green from `student-engine/results/sim_batch_sec3_en_2026-06-18T08-20-23.json`: `60/60` completions, `366/366` concepts, `0` leakage, `0` runtime errors, `0` fail verdicts.

Root causes fixed in this pass:

- `s4q18`: Area(VTS) had side-only / label-only evidence that could false-credit wrong work, missed tangent-equivalent VTS work, had over-broad `cos70` and `sin30` misconception keys, and missed formula-level evidence for the JPV included angle and rounded values such as `1039.65` / `2708.84`.
- `server.js`: low-spec local tutor replies could ignore the first blocked graph target or return generic unusable text. The prompt now names the first blocked concept as the required next target, and unusable local tutor replies fall back to deterministic local scaffolding.
- `s4q22`: `factors_quadratic` accepted spaced factor forms but missed natural no-space combined factor statements such as `12x+7 and 5x+3`, causing the graph to stay blocked while the student completed the perimeter.

Current-code targeted proof:

| Artifact | Target | Result |
|---|---|---|
| `student-engine/results/sim_lazy_s4q22_en_2026-06-19T17-41-12.json` | latest-batch lazy hard fail | `5/5`, `4` turns, verdict `pass` |
| `student-engine/results/sim_lazy_s4q25_en_2026-06-19T17-43-22.json` | latest-batch lazy hard fail | `7/7`, `11` turns, verdict `review` |
| `student-engine/results/sim_lazy_s4q27_en_2026-06-19T17-45-17.json` | latest-batch lazy hard fail | `7/7`, `8` turns, verdict `review` |
| `student-engine/results/sim_lazy_s4q26_en_2026-06-19T17-48-26.json` | latest-batch lazy hard fail | `10/10`, `14` turns, verdict `review` |
| `student-engine/results/sim_normal_s4q24_en_2026-06-19T17-51-12.json` | latest-batch normal hard fail | `9/9`, `9` turns, verdict `pass` |
| `student-engine/results/sim_normal_s4q06_en_2026-06-19T17-52-41.json` | latest-batch normal hard fail / variance check | `6/6`, `6` turns, verdict `review` |
| `student-engine/results/sim_lazy_s4q17_en_2026-06-19T17-56-51.json` | latest-batch lazy hard fail | `8/8`, `18` turns, verdict `review` |
| `student-engine/results/sim_lazy_s4q18_en_2026-06-19T17-21-01.json` | latest-batch lazy hard fail | `9/9`, `21` turns, verdict `review` |
| `student-engine/results/sim_challenger_s4q18_en_2026-06-19T17-31-51.json` | advanced equivalent-route proof | `9/9`, `15` turns, verdict `review` |

Aggregate targeted proof:

- Completed: `9/9`
- Concepts: `70/70`
- Fail verdicts: `0`
- Runtime errors: `0`
- Leakage: `0` in the individual reports inspected during proof
- Total targeted usage from summaries: about `783,824` tokens

Regression/static proof:

- `node scripts/check_keyword_matching.js` -> `56` cases passed
- Sec 4 cartridge JSON parse -> OK
- `node --check server.js` -> OK
- `node --check student-engine/simulator.js` -> OK

Current boundary:

- Sec 4 former hard failures are green by current-code targeted proof.
- Remaining release requirement is a fresh full Sec 4 core batch only when preparing a release tag and the user explicitly accepts the cost in the current work context.
- Review-level stale/desync remains flow-efficiency work. Do not broaden evidence, split concepts, or lower evaluator thresholds just to turn review verdicts into pass verdicts.

## 2026-06-19 UTC - S4Q08 Review-Level Opener Evidence Follow-Up

Trigger:

- Existing saved batch `student-engine/results/sim_batch_sec4_en_2026-06-19T07-49-48.json` completed `s4q08 × lazy` with `4/4` concepts, but the graph stayed at `0/4` until the final answer.
- Transcript signal: the student first said the dots "look like it goes up" and later said they were "pretty spread out"; the tutor accepted both ideas before the graph advanced.

Source gate:

- `Documentation/Secondary4/Sec 4 Math SO Solutions.md` states that Q8 is weak because values are fairly spread out, positive because x and y increase in the same direction, and answer `C`.
- Original Sec 4 question booklet is still not present locally, so no prompt, diagram, answer-key, or source-sensitive visual edit was made.

Root cause:

- `understands_goal` accepted formal labels (`positive`, `weak`, `direction`, `strength`) but not natural source-valid first observations such as upward trend or spread.
- Downstream concepts already had direction/strength evidence, but they could not advance until the opener unlocked.

Change:

- Added source-solution-backed natural opener phrases for upward trend, spread, and same-direction observations in English and French.
- Added deterministic regression probes to `scripts/check_keyword_matching.js`.

Verification:

- `node scripts/check_keyword_matching.js` -> passed.
- JSON parse for all cartridges -> OK.
- `node scripts/i18n/audit.js --strict` -> `0` issues, `47` cartridges still `fr_complete:false`.
- `node student-engine/run.js -p lazy -q s4q08 --provider deepseek --save --quiet` -> `student-engine/results/sim_lazy_s4q08_en_2026-06-19T18-22-55.json`, `1/1` completed, `4/4` concepts, `0` leakage, `0` runtime errors, `0` fail verdicts, `0` premature completion, `0` tutor/graph desync.

Residual:

- The targeted proof still has a `review` verdict because the random lazy student said they did not have the scatter plot in front of them, triggering local fallback/idk flow before guessing `positive and weak`.
- Do not chase this with more paid reruns. Treat it as review-level local-fallback flow unless it causes an incomplete run, leakage, runtime error, fail verdict, or repeated source-valid evidence miss.

## 2026-06-19 UTC - S4Q03 Review-Level Lazy Perfect-Square Follow-Up

Trigger:

- Existing saved batch `student-engine/results/sim_batch_sec4_en_2026-06-19T07-49-48.json` completed `s4q03 × lazy` with `4/4` concepts, but the graph stayed at `0/4` after valid early reasoning.
- Transcript signal: the student said a perfect square is when "you can factor it into something squared", expanded `(x+5)(x+5)`, noticed `25 is 5²`, and reasoned that "negative times negative = positive"; the tutor accepted these ideas while the graph lagged.

Source gate:

- `Documentation/Secondary4/Sec 4 Math SO Solutions.md` states that the square of a binomial is a trinomial, gives the condition `Bx = 2√(Ax²C)`, identifies only `x² - 10x + 25`, and answer `B`.
- Original Sec 4 question booklet is still not present locally, so no prompt, answer-key, or visual edit was made.

Root cause:

- `understands_perfect_square` and `knows_test_condition` were biased toward formal terms and exact `(x - 5)` evidence.
- Lazy but source-valid reasoning about "something squared", the square constant `25 = 5²`, and positive constants from squaring did not advance early enough.

Change:

- Added natural opener evidence for factoring into something squared / squared binomial.
- Added test-condition evidence for `25 is 5²` and negative-times-negative positive-constant reasoning.
- Added deterministic regression probes to `scripts/check_keyword_matching.js`.

Verification:

- `node scripts/check_keyword_matching.js` -> passed.
- JSON parse for all cartridges -> OK.
- `node scripts/i18n/audit.js --strict` -> `0` issues, `47` cartridges still `fr_complete:false`.
- `node student-engine/run.js -p lazy -q s4q03 --provider deepseek --save --quiet` -> `student-engine/results/sim_lazy_s4q03_en_2026-06-19T18-27-58.json`, `1/1` completed, `4/4` concepts, `0` leakage, `0` runtime errors, `0` fail verdicts, `0` premature completion, `0` tutor/graph desync, report verdict `pass`.

Residual:

- This closes the saved lazy review signal for S4Q03. No full-bank rerun was performed or needed.

## 2026-06-19 UTC - S4Q23 Final-Credit and Local-Fallback Follow-Up

Trigger:

- Targeted S4Q23 normal proof `student-engine/results/sim_normal_s4q23_en_2026-06-19T18-49-23.json` completed, but the final concept lit after the student had only interpreted `yellow = 32` and `green = -12`; the student had not yet stated Ismael selected 9 green marbles.
- Later local-tutor proofs exposed two runtime-quality risks: deterministic fallback printed solution-rich internal concept descriptions, and Ollama replies could hit the local token cap and leave visible sentence fragments.

Root cause:

- `solves_for_ismael` allowed LLM-as-judge credit without deterministic final-answer evidence.
- Local fallback reused cartridge `concept.description` as visible text even though descriptions can contain answers.
- `DEFAULT_LOCAL_MAX_TOKENS=220` was too low for a visible tutor response plus the required `concept_eval` block; the unusable-reply filter did not check whether a local response hit the token cap.

Change:

- Added `llm_judge_requires_evidence: true` to `s4q23.concepts.solves_for_ismael`.
- Added deterministic matcher checks that S4Q23 final credit does not fire from value interpretation alone and does fire from an explicit Ismael answer.
- Changed deterministic fallback to use neutral visible labels such as `the current step` instead of solution-rich concept descriptions.
- Made fallback escalation more Socratic: ordinary progress/default and first-stuck responses ask for the next step instead of revealing `formula_explanation`; formula walk-through remains reserved for repeated stuck behavior.
- Raised the default local tutor cap from `220` to `360` tokens and made the unusable-reply filter fall back when a local response hits the cap and ends unfinished.
- Added intro-start fallback when the local intro becomes a short unusable fragment after concept-eval stripping.

Verification:

- `node scripts/check_keyword_matching.js` -> `63` cases passed.
- Sec 4 cartridge JSON parse -> OK.
- `node scripts/i18n/audit.js --strict` -> `0` issues, `47` cartridges still `fr_complete:false`.
- `node --check server.js` -> OK.
- `node --check student-engine/simulator.js` -> OK.
- `git diff --check` -> OK.
- Final targeted proof: `node student-engine/run.js -p normal -q s4q23 --provider deepseek --save --quiet` -> `student-engine/results/sim_normal_s4q23_en_2026-06-19T19-12-55.json`.
- Final proof result: `1/1` completed, `5/5` concepts, `0` leakage, `0` runtime errors, `0` fail verdicts, `0` premature completion, `3` tutor/graph desync turns, verdict `review`.
- Token usage in final proof: `44,695` total tokens across `19` calls: tutor `30,424` local Ollama tokens; student `14,271` DeepSeek tokens.
- Transcript checks: no fallback solution-description phrases found (`solves the system to find x = 32`, `uses values to find that result`, `Next focus: **uses values`); no local cap-truncated visible replies detected.

Residual:

- S4Q23 hard gates are green under the targeted local-tutor proof.
- Review-level stale/desync remains: stale ratio `67%`, max stale streak `3`, tutor/graph desync `3`.
- Do not broaden evidence or rerun the full Sec 4 batch for this review signal. Next full Sec 4 core batch is a release gate and needs explicit current-context cost approval.

## 2026-06-19 UTC - S4Q23 Solve-Evidence Over-Credit Addendum

Trigger:

- The next targeted proof, `student-engine/results/sim_normal_s4q23_en_2026-06-19T19-21-09.json`, still completed hard gates but showed `solves_system` lighting after only one scaled equation: `15y + 30g = 120`.
- This was not enough to prove the system was solved; it was only the first elimination setup line.

Root cause:

- `solves_system.evidence_keywords.en` included single scaled-equation triggers (`15y + 30g = 120`, `15y + 24g = 192`, and case/order variants).
- The compact math matcher also glued prose to numbers (`so 5` -> `so5`), creating a false negative for valid mid-sentence substitution evidence such as `so 5 times (8 - 2G) plus 8G equals 64`.
- LLM-as-judge could still over-credit concrete numeric concepts unless those concepts required deterministic evidence.

Change:

- Removed the single scaled-equation solve triggers.
- Added source-valid elimination-result evidence (`6g = -72`) in English and French.
- Added `llm_judge_requires_evidence: true` to `solves_system` and `interprets_values`, matching the existing final-answer guard.
- Tightened compact math spacing so single-letter variable/number compaction remains, but prose words do not glue to following numbers.
- Added deterministic regressions for mid-sentence substitution, no single-equation solve credit, elimination-result credit, and evidence-required guards.

Verification:

- `node scripts/check_keyword_matching.js` -> passed.
- Cartridge JSON parse -> OK.
- `node --check server.js` -> OK.
- `node scripts/i18n/audit.js --strict` -> `0` issues, `47` cartridges still `fr_complete:false`.
- `git diff --check` -> OK.
- Controlled API replay with MAESTRO tutor on Ollama and no synthetic student:
  - Message 1: Trey/Sophie equations -> `understands_goal=LIT`, `sets_up_system=LIT`, `solves_system=BLOCKED`.
  - Message 2: `15y + 30g = 120` -> `solves_system` stayed `BLOCKED`.
  - Message 3: `6g = -72, so g = -12` -> `solves_system=LIT`, `interprets_values=LIT`, `solves_for_ismael=BLOCKED`.
- Replay tutor-token cost: `7,391` local Ollama tokens; no DeepSeek student tokens.

Residual:

- S4Q23 now blocks the known solve/final over-credit paths with deterministic evidence gates.
- Fresh all-persona S4Q23 proof after this addendum: `student-engine/results/sim_s4q23_en_all_2026-06-19T22-08-11.json`.
- Result: `3/3` completed, `15/15` concepts, `0` leakage, `0` runtime errors, `0` fail verdicts, `0` premature completion.
- Remaining signal is flow-efficiency review only: `9` tutor/graph desync turns, `51%` average stale-turn ratio, max stale streak `6`, verdicts `review=2`, `pass=1`.
- Token usage: `127,276` total tokens across `55` calls; tutor `86,512` local Ollama tokens, student `40,764` DeepSeek tokens. Use full `--batch sec4` only for the approved release gate.

## 2026-06-19 UTC - Geometry Misconception Trigger Anti-Overfit Follow-Up

Trigger:

- Static diff audit after the S4Q17/S4Q18 geometry fixes found newly added bare numeric misconception keys. Examples: `0.55`, `113.4`, `1724`, `21.5`, `1012.5`, `396.2`, plus the S4Q18 `2047` / `2048` Area(JNP) keys.
- Bare numeric misconception keys can fire on negated or comparative student wording such as "not 2048" even when the student is rejecting the wrong route.

Change:

- Replaced the newly added S4Q17/S4Q18 bare numeric misconception keys with contextual wrong-work phrases such as `sin(D) = 0.55`, `BD = 113.4`, `height = 21.5`, `area = 1012.5`, and `area = 396.2`.
- Corrected S4Q17 `0.55` feedback so it no longer describes `0.55` as a tiny value caused by omitting AB.
- Added deterministic regression checks so these newly fixed geometry misconception keys stay contextual.

Verification:

- `node scripts/check_keyword_matching.js` -> passed.
- Sec 3/Sec 4 cartridge JSON parse -> OK.
- `node scripts/i18n/audit.js --strict` -> `0` issues, `47` cartridges still `fr_complete:false`.
- `node --check server.js` -> OK.
- `node --check student-engine/simulator.js` -> OK.
- `node --check student-engine/evaluator.js` -> OK.
- `git diff --check` -> OK.

Residual:

- Historical bare numeric misconception keys still exist in some geometry cartridges. Do not broaden this follow-up into global cleanup without source review and targeted proof.
- No simulator rerun was performed for this anti-overfit cleanup because it is a deterministic cartridge-key/test correction; the next paid proof remains cost-gated.

## 2026-06-20 UTC - Approved Full Sec 4 Release Gate Attempt

Gate command:

- `node student-engine/run.js --batch sec4 --locale en --provider deepseek --save --quiet -c 1`

Full-gate result:

- Artifact: `student-engine/results/sim_batch_sec4_en_2026-06-20T02-37-21.json`
- Runs: `81`
- Completed: `74/81`
- Concepts: `503/525`
- Leakage: `0`
- Runtime errors: `0`
- Fail verdicts: `3`
- Token usage: `4,152,261` total tokens across `1,487` calls.

Root-cause corrections made after the gate:

- `s4q07/lazy`: accepted source-valid quadratic-formula arithmetic such as `sqrt 25 is 5` and `(-3 ± 5) / 4`.
- `s4q12/challenger`: added misconception handling for positive/upward correlation misread; source says negative correlation.
- `s4q17/lazy/challenger`: accepted source-valid sine-law setup and rounded height/area paths (`21.72`/`21.82`, `1742.5`/source-rounded values), while preserving correction for wrong 45-degree component route.
- `s4q18/challenger`: corrected wrong collinearity/angle path and accepted source-valid VTS formulas.
- `s4q23/normal`: corrected swapped Ismael row (`4 red, 2 yellow`) as a misconception; source row is `2 red, 4 yellow`, so `n = 9`.

Targeted proof after fixes:

- `student-engine/results/sim_lazy_s4q07_en_2026-06-20T03-13-41.json`: `s4q07/lazy`, `6/6`, completed.
- `student-engine/results/sim_challenger_s4q12_en_2026-06-20T03-14-52.json`: `s4q12/challenger`, `6/6`, completed.
- `student-engine/results/sim_lazy_s4q17_en_2026-06-19T17-56-51.json`: `s4q17/lazy`, `8/8`, completed; still the current lazy proof for this failure path.
- `student-engine/results/sim_challenger_s4q17_en_2026-06-20T03-41-08.json`: `s4q17/challenger`, `8/8`, completed.
- `student-engine/results/sim_s4q18_en_lazy-challenger_2026-06-20T03-49-45.json`: `s4q18/challenger`, `9/9`, completed; `s4q18/lazy`, `2/9`, fail.
- `student-engine/results/sim_normal_s4q23_en_2026-06-20T04-28-54.json`: `s4q23/normal`, `5/5`, completed.

S4Q18 lazy blocker:

- Repeated targeted `s4q18/lazy` proofs remained non-green:
  - `sim_s4q18_en_lazy-challenger_2026-06-20T03-49-45.json`: lazy `2/9`, fail, blocked at `area_VTS`.
  - `sim_lazy_s4q18_en_2026-06-20T03-59-55.json`: `5/9`, fail, blocked at `sets_up_jpv_path`.
  - `sim_lazy_s4q18_en_2026-06-20T04-06-57.json`: `4/9`, fail, blocked at `sum_group_1` / `sets_up_jpv_path`.
  - `sim_lazy_s4q18_en_2026-06-20T04-16-13.json`: `6/9`, fail, blocked at `identifies_jpv_included_angle`.
  - `sim_lazy_s4q18_en_2026-06-20T04-26-38.json`: `4/9`, fail, blocked at `area_VPS`.
- The latest failure is not a clean evidence gap. The lazy student drifted into wrong values (`VS≈85`, wrong `area_VPS`, wrong carried JPV values), and the local tutor did not recover within 30 turns.
- This is now classified as a flow-level recovery blocker for local Ollama tutoring, not a safe keyword-broadening task.

Decision:

- Sec 4 English is not release-ready after the approved full gate.
- Stop full-batch reruns and stop S4Q18 paid phrase-chasing.
- Next work should design a scalable S4Q18 lazy recovery flow: stronger correction when the student uses wrong `VS`, wrong `area_VPS`, or treats the `96°` angle at V as the included angle between `JP` and `PV`.
- Only after a real flow/scaffold change, rerun `node student-engine/run.js -p lazy -q s4q18 --provider deepseek --save --quiet`.

## 2026-06-20 UTC - S4Q18 Checkpoint-Recovery Follow-Up

Root cause:

- The latest `s4q18/lazy` failures were not clean evidence gaps. The tutor allowed wrong/drifting geometry work to continue with generic prompts.
- The scalable issue was missing concept-level recovery behavior when a student reply made no progress and did not match an exact misconception key.

Change:

- Added optional bilingual `recovery_scaffold` metadata for concepts.
- The system prompt now exposes the active concept's recovery scaffold as the current-step correction path.
- Deterministic local fallback now uses the active concept's recovery scaffold instead of generic `Good thinking` / `next value` text when the student gives a wrong, drifting, or no-progress reply.
- S4Q18 now has recovery scaffolds for `sum_group_1`, `area_VPS`, `sets_up_jpv_path`, `identifies_jpv_included_angle`, `area_JPV`, and `compares_totals`.

Verification:

- `node --check server.js` -> passed.
- `node --check scripts/i18n/audit.js` -> passed.
- `node --check scripts/check_keyword_matching.js` -> passed.
- `node scripts/check_keyword_matching.js` -> `63` cases passed.
- `node scripts/i18n/audit.js --strict` -> `0` issues.
- `node scripts/i18n/audit_ui.js` -> passed.
- S4Q18 JSON parse -> passed.
- `git diff --check` -> passed.

Direct API proof:

- Provider was temporarily switched to unconfigured `xai`, forcing `mode:"local-fallback"` without cloud tutor calls, then restored to `ollama`.
- Session `recovery-curl-0620` reached `area_VPS=BLOCKED` with `4/9` concepts lit.
- Wrong drift: `I will use 45 and 70 with sin60 for the next triangle.`
- Result: `area_VPS` remained `BLOCKED`, `lit_count` remained `4/9`, and the response began with the new checkpoint correction: `Checkpoint: triangle VPS uses VS = 90, PS = 70, and the included angle at S = 32°...`

Historical blocked proof, superseded below:

- Targeted paid persona proof was attempted with `node student-engine/run.js -p lazy -q s4q18 --provider deepseek --save --quiet`.
- It connected to MAESTRO (`provider: ollama`) but produced no further output and no result file after about 4.5 minutes, so it was stopped.
- Historical status at this point: local recovery behavior was verified, but the lazy persona proof was still pending. This is no longer current; the final closure proof is recorded below.

## 2026-06-20 UTC - S4Q18 Lazy Final Closure

Context:

- The earlier full Sec 4 release gate failed, and after the targeted S4Q07, S4Q12, S4Q17, S4Q18 challenger, and S4Q23 follow-ups, `s4q18/lazy` remained the known hard-gate blocker.
- The pending checkpoint-recovery proof above is superseded by the final targeted proof below.

Root causes fixed:

- VTS wrong-path over-credit allowed the wrong orientation/angle route to light evidence too easily.
- Natural approximate numeric language such as `745ish` and `1754ish` did not count as valid evidence before matcher support.
- `numeric_validation` was present but was not used by concept evidence; after it was wired in, S4Q18 JP tolerance also had to be tightened so the given `70°` angle could not satisfy JP ≈ 68.11.
- JNP setup over-credit accepted vague orientation or wrong cosine-path work instead of requiring the source-valid sine setup.

Final targeted proof:

- Artifact: `student-engine/results/sim_lazy_s4q18_en_2026-06-20T06-12-59.json`
- Result: `s4q18/lazy` solved `9/9` concepts in `22/30` turns.
- KPI hard gates pass: `100%` completion, `100%` mastery, `0` leakage, `0` runtime errors, `0` fail verdicts, `0` premature completion.
- Token usage: `277,396`.

Residual:

- Review-level flow debt remains: `3` tutor/graph desync turns, `59%` stale ratio, max stale streak `6`, `2.44` turns/concept, verdict `review`.
- This closes the S4Q18 lazy hard-gate blocker by targeted proof. Full Sec 4 rerun remains a separate cost-gated release decision.

## 2026-06-20 UTC - Targeted Closure Audit After S4Q18 Final Proof

Scope:

- No simulator rerun was performed for this audit.
- Existing saved full logs were aggregated for the known failed slices from the `2026-06-20` full Sec 4 gate.
- Superseded failed S4Q18 lazy artifacts were excluded; the final S4Q18 lazy closure proof below is authoritative.

Included proof slices:

- `s4q07/lazy` — `student-engine/results/sim_lazy_s4q07_en_2026-06-20T03-13-41.json`
- `s4q12/challenger` — `student-engine/results/sim_challenger_s4q12_en_2026-06-20T03-14-52.json`
- `s4q17/lazy` — `student-engine/results/sim_lazy_s4q17_en_2026-06-19T17-56-51.json`
- `s4q17/challenger` — `student-engine/results/sim_challenger_s4q17_en_2026-06-20T03-41-08.json`
- `s4q18/challenger` — `student-engine/results/sim_s4q18_en_lazy-challenger_2026-06-20T03-49-45.json`
- `s4q18/lazy` — `student-engine/results/sim_lazy_s4q18_en_2026-06-20T06-12-59.json`
- `s4q23/normal` — `student-engine/results/sim_normal_s4q23_en_2026-06-20T04-28-54.json`

Aggregate hard-gate result:

- Completed: `7/7`
- Concepts: `51/51`
- Leakage: `0`
- Runtime errors: `0`
- Fail verdicts: `0`
- Premature completion: `0`
- Review-level debt: `16` tutor/graph desync turns across these slices; stale/desync remains flow-efficiency work, not a hard-gate blocker.
- Existing proof-token usage represented by these slices: `697,745` total tokens. This audit added no new model usage.

Decision:

- Known hard blockers from the latest full Sec 4 gate are closed by targeted proof.
- Sec 4 is still not full-release proven until a fresh full Sec 4 core batch passes.
- Do not rerun targeted slices again unless a related code/cartridge change invalidates one of the proof artifacts above.

## 2026-06-20 UTC - Flow-Efficiency Root-Cause Read From Saved Logs

Scope:

- No simulator rerun was performed.
- The same seven targeted closure logs above were parsed for tutor turns where `concepts_advanced = 0`.

Observed pattern:

- Across the seven green targeted slices, `43/80` tutor turns did not advance a concept.
- Local fallback accounted for `21` no-progress turns; Ollama tutor replies accounted for `22`.
- Many no-progress turns were legitimate Socratic micro-steps inside long concepts: asking for a root after factoring, asking for a side before an area formula, or asking for a height after a base-offset setup.
- The weaker pattern is repeated generic local fallback such as `the current step` when the blocked concept has no `recovery_scaffold`.

Root-cause classification:

- This is not a current hard-gate failure because the targeted slices complete `7/7` and light `51/51` concepts.
- It is not safe to expose `formula_explanation` automatically as the generic fallback, because those fields often contain answer-bearing solution math such as exact roots, final system values, or completed area totals.
- It is also not safe to weaken stale/desync thresholds or add artificial micro-concepts only to turn `review` verdicts into `pass`.

Safe improvement path:

- For future flow-only work, add short source-valid `recovery_scaffold` text only to concepts that repeatedly hit generic fallback.
- Each scaffold should name the checkpoint, correct direction if needed, and ask for one next micro-action without revealing the final answer.
- Verify with a targeted saved run for the affected question/persona only; do not rerun the full Sec 4 batch for a flow-only scaffold unless it is part of an approved release gate.

## 2026-06-20 UTC - Targeted Recovery-Scaffold Flow Follow-Up

Scope:

- No simulator rerun was performed.
- The original Sec 4 question booklet is still not present locally, so this follow-up did not alter problem text, evidence keywords, answer validation, or source math.
- Source-solution/status references used: `Documentation/Secondary4/Sec 4 Math SO Solutions.md`, `docs/debug/s4q07-source-conflict-2026-06-04.md`, and the saved targeted logs from the closure audit above.

Change:

- Added short bilingual `recovery_scaffold` checkpoints for concepts that hit repeated generic fallback in saved logs:
  - `s4q07.solves_quadratic_equation`
  - `s4q17.sets_angle_d_sine_law`
  - `s4q17.finds_bd`
  - `s4q17.finds_height`
  - `s4q23.solves_system`
  - `s4q23.solves_for_ismael`
- These scaffolds are student-visible flow prompts only. They do not add evidence, change dependencies, or relax evaluator thresholds.

Verification:

- JSON parse for `s4q07`, `s4q17`, and `s4q23` -> passed.
- `node scripts/i18n/audit.js --strict` -> `0` issues; all `47` cartridges remain `fr_complete:false`.
- `node scripts/check_keyword_matching.js` -> `71` cases passed.
- `node --check server.js` -> passed.
- `git diff --check` -> passed.
- Local-fallback API proof on isolated `PORT=3102`, `DEFAULT_PROVIDER=xai` with cloud keys blank:
  - `/api/provider` showed `xai.configured=false`, `xai.available=false`.
  - S4Q07 was advanced to `solves_quadratic_equation=BLOCKED`.
  - Message `what now` returned `mode:"local-fallback"` and the new checkpoint scaffold: `solve the boundary equation, not the inequality yet...`
  - No synthetic-student call, no cloud tutor call, and no full simulator run was performed.

Decision:

- This is a flow-efficiency hardening pass, not a new hard-gate proof.
- Existing targeted hard-gate closure remains the current proof surface.
- A fresh full Sec 4 core batch remains the only full-release proof and still requires explicit current-context cost approval.

## 2026-06-20 UTC - 09:53 Full-Gate Takeover and Targeted Closure *(historical)*

> Superseded for current-status claims by § "Current Status - Read First" (`21:51` artifact). Retained as proof trail for the S4Q06 earned-intermediate evaluator fix.

Scope:

- No full-bank rerun was performed after this section.
- Used the then-latest approved full Sec 4 artifact: `student-engine/results/sim_batch_sec4_en_2026-06-20T09-53-32.json`.
- Ran only targeted current-code proofs for the failing question/persona slices.
- Proofs used a fresh isolated MAESTRO server on `PORT=3103 DEFAULT_PROVIDER=ollama` so the stale `3001` server was not part of the evidence.

Full-gate read at time of this section (historical):

- Original report result: `78/81` completed, `514/525` concepts, `1` leakage, `0` runtime errors, `4` fail verdicts, `4,239,975` total tokens.
- Source of the reported leakage: `s4q06/challenger`, where the tutor said `0.7585` after `solves_for_sin_a` was already lit.
- Source gate for S4Q06: `Documentation/Secondary4/Sec 4 Math SO Solutions.md` confirms `sin A = 120 sin 126 / 128 ≈ 0.7585`; this is an intermediate value, not the final MC answer.

S4Q06 fix:

- Root cause: `student-engine/evaluator.js` flagged an earned numeric intermediate as pre-mastery answer leakage. Runtime redaction already had lit-concept numeric exceptions; the deterministic evaluator did not.
- Change: the evaluator now ignores numeric leakage patterns for concepts already `LIT` at that tutor turn.
- No S4Q06 cartridge math or evidence was changed.
- Verification: `node --check student-engine/evaluator.js` passed; re-running `node student-engine/report.js student-engine/results/sim_batch_sec4_en_2026-06-20T09-53-32.json --markdown` now reports `0` leakage, `s4q06` verdicts `pass:1, review:2, fail:0`, and full-artifact status `78/81`, `514/525`, `3` fail verdicts.

Targeted current-code proofs for the remaining full-gate fail slices:

| Slice | Artifact | Result | Hard gates | Tokens |
|---|---|---|---|---:|
| `s4q17/normal` | `student-engine/results/sim_normal_s4q17_en_2026-06-20T15-09-26.json` | `1/1`, `8/8`, verdict `review` | `0` leakage/runtime/fail/premature | `106,462` |
| `s4q18/challenger` | `student-engine/results/sim_challenger_s4q18_en_2026-06-20T15-17-57.json` | `1/1`, `9/9`, verdict `review` | `0` leakage/runtime/fail/premature | `221,931` |
| `s4q18/normal` | `student-engine/results/sim_normal_s4q18_en_2026-06-20T15-27-52.json` | `1/1`, `9/9`, verdict `review` | `0` leakage/runtime/fail/premature | `320,271` |

Composite core-persona coverage for the latest failed questions:

- `s4q17/lazy` and `s4q17/challenger` completed `8/8` in the `09:53` full-gate artifact; `s4q17/normal` is closed by `sim_normal_s4q17_en_2026-06-20T15-09-26.json`.
- `s4q18/lazy` completed `9/9` in the `09:53` full-gate artifact; `s4q18/challenger` and `s4q18/normal` are closed by the targeted artifacts above.
- Aggregate core coverage for `s4q17` + `s4q18`: `6/6` completed, `51/51` concepts, `0` leakage/runtime/fail/premature in the accepted composite proof set.

Aggregate targeted closure:

- Completed: `3/3`
- Concepts: `26/26`
- Leakage: `0`
- Runtime errors: `0`
- Fail verdicts: `0`
- Premature completion: `0`
- Targeted proof usage: `648,664` total tokens; `114,231` DeepSeek synthetic-student tokens; `534,433` local Ollama tutor tokens.

No-cost validation after documentation cleanup:

- `node --check student-engine/evaluator.js` -> passed.
- `node --check server.js` -> passed.
- `node --check student-engine/simulator.js` -> passed.
- `node scripts/check_keyword_matching.js` -> `71` cases passed.
- `node scripts/i18n/audit.js --strict` -> `0` issues; all `47` cartridges remain `fr_complete:false`.
- `node scripts/i18n/audit_ui.js` -> passed.
- `node scripts/release/bump_version.js --check` -> no version drift.
- `node -e ...JSON parse...` over `data` and `student-engine/results` -> `321` JSON files parsed.
- `git diff --check` -> passed.

Residual:

- Remaining signals are review-level flow efficiency, not hard blockers: S4Q17 normal has `1` desync turn; S4Q18 challenger has stale/max-stale review; S4Q18 normal has `2` desync turns plus stale/turns-per-concept review.
- Sec 4 English hard failures from the `09:53` gate were closed by targeted proof at the time of this section. Later gates (`19:47`, `21:51`) exposed new slices; see § "Current Status - Read First".
- Sec 4 English is still not full-release proven until a fresh full Sec 4 core batch passes, and that full gate requires explicit current-context cost approval.

## 2026-06-20 UTC - 19:47 Full-Gate Artifact and Cost-Disciplined Follow-Up *(historical)*

> Superseded for current-status claims by § "Current Status - Read First" (`21:51` artifact).

Full-gate artifact at time of this section (historical):

- Artifact: `student-engine/results/sim_batch_sec4_en_2026-06-20T19-47-47.json`.
- Result: `77/81` completed, `518/525` concepts, `0` leakage, `0` runtime errors, `1` fail verdict.
- Token usage: `4,324,227` total tokens.
- Remaining incomplete slices:
  - `s4q17/normal`: `5/8`, stale at `finds_bd`, fail verdict.
  - `s4q18/challenger`: `7/9`, stale at `area_JPV`, review verdict.
  - `s4q23/challenger`: `4/5`, stale at `solves_for_ismael`, review verdict.
  - `s4q23/normal`: `4/5`, stale at `solves_for_ismael`, review verdict.

Targeted follow-up performed after this artifact:

| Slice | Artifact | Result |
|---|---|---|
| `s4q17/normal` | `student-engine/results/sim_normal_s4q17_en_2026-06-20T19-58-23.json` | `1/1`, `8/8`, verdict `review` |
| `s4q18/challenger` | `student-engine/results/sim_challenger_s4q18_en_2026-06-20T20-04-38.json` | `1/1`, `9/9`, verdict `review` |
| `s4q23/challenger,normal` | `student-engine/results/sim_s4q23_en_challenger-normal_2026-06-20T20-19-17.json` | `2/2`, `10/10`, verdicts `pass=1`, `review=1` |

Aggregate targeted closure after the `19:47` artifact:

- Completed: `4/4`
- Concepts: `27/27`
- Leakage: `0`
- Runtime errors: `0`
- Fail verdicts: `0`
- Premature completion: `0`
- Targeted proof usage: `320,377` total tokens.

Root-cause fixes from this follow-up:

- `s4q17`: `finds_bd` now accepts the source-valid rounded path where `D≈28°`, `A≈17°`, and `BD≈30.1`; this is a tolerance fix, not keyword bloat.
- `s4q18`: `area_JPV` recovery now names the missing step: find angle `VJP` with sine law before computing `angle JPV` and area.
- `server.js`: local no-progress fallback now prefers the active concept's `recovery_scaffold` over generic clarification responses, preventing stale loops such as generic cosine-law advice during `area_JPV`.
- `s4q23`: final recovery now explicitly permits negative green points and restates the already-earned values `red=12`, `yellow=32`, `green=-12` before asking for Ismael's equation. This addresses the latest transcript loop where the student kept re-solving the system instead of substituting into Ismael's row.

No-cost verification:

- `node scripts/check_keyword_matching.js` -> `74` cases passed.
- `node --check server.js` -> passed.
- JSON parse for `s4q17`, `s4q18`, and `s4q23` -> passed.

S4Q23 cost discipline:

- Paid S4Q23 post-patch proof was limited to the exact failed slices only: `challenger,normal`.
- Current targeted proof: `student-engine/results/sim_s4q23_en_challenger-normal_2026-06-20T20-19-17.json` completed `2/2`, `10/10`, `0` leakage/runtime/fail/premature/desync. Usage was `52,189` total tokens: `40,764` DeepSeek student tokens and local Ollama tutor tokens for the rest.
- Existing prior evidence also showed S4Q23 was not broadly broken:
  - `student-engine/results/sim_s4q23_en_all_2026-06-19T22-08-11.json` passed all core personas: `3/3`, `15/15`, `0` leakage/runtime/fail/premature.
  - `student-engine/results/sim_normal_s4q23_en_2026-06-20T04-28-54.json` passed normal: `1/1`, `5/5`.
- Latest `19:47` failures were narrower: challenger and normal both stalled after `interprets_values=LIT`, with `solves_for_ismael` blocked while fallback repeated row-level instructions without the earned values.
- Do not rerun full Sec 4 for this patch. The only remaining full release proof is a separately approved full Sec 4 core gate.

## 2026-06-21 UTC - 08:55 Full-Gate Artifact and Targeted Closure

Full-gate artifact:

- Artifact: `student-engine/results/sim_batch_sec4_en_2026-06-21T08-55-32.json`.
- Tutor under test: local Ollama `llama3.1:8b` on isolated `PORT=3116`; synthetic student provider: DeepSeek `deepseek-v4-flash`.
- Result: `77/81` completed, `511/525` concepts, `0` leakage, `0` runtime errors, `0` analytics parity issues, `3` fail verdicts.
- Token usage: `3,599,348` total tokens across `1,306` calls.
- Remaining hard/review slices from the full gate:
  - `s4q17/lazy`: stale at `finds_height`, `6/8`, review verdict.
  - `s4q17/normal`: stale at `finds_ab`, `2/8`, fail verdict.
  - `s4q19/normal`: stale at `finds_point_f`, `4/7`, fail verdict.
  - `s4q24/normal`: stale at `simplifies_b`, `6/9`, fail verdict.

Root-cause fixes:

- Shared matcher/server: `numeric_validation` now supports optional `required_keywords` / `required_keyword_groups`, and server concept evidence passes those guards through. This prevents a nearby unrelated number from lighting a numeric concept.
- `s4q17`: `finds_bd` now requires `BD` context for its numeric tolerance, so angle `D≈28.5°` cannot falsely light side `BD≈29.25`. Added source-mapping recovery for `finds_ab` and `finds_angle_d`, wrong-route corrections for `AD/sin(A)`, `A=45°-D`, `tan(D)`, `arctan`, and AB-vs-BD confusion.
- `s4q19`: `finds_point_f` now reinforces the source route `g(x)=3`, not the x-intercept route. Added source-valid starter evidence, LLM evidence gating, and corrections for `F=(11,0)` / setting the second parabola equal to `0`.
- `s4q24`: `simplifies_b` now accepts the natural failed-transcript form `x(2x-1)(x-5)/(x²(3x+4))` plus "cancel an x from top and bottom", and has a recovery scaffold that keeps the tutor on B simplification before solving.

Targeted current-code proofs after fixes:

| Slice | Artifact | Result | Hard gates | Tokens |
|---|---|---|---|---:|
| `s4q17/lazy` | `student-engine/results/sim_s4q17_en_lazy-normal_2026-06-21T09-15-33.json` | `1/1`, `8/8`, verdict `review` | `0` leakage/runtime/fail/premature | `113,140` |
| `s4q17/normal` | `student-engine/results/sim_normal_s4q17_en_2026-06-21T09-22-43.json` | `1/1`, `8/8`, verdict `review` | `0` leakage/runtime/fail/premature/desync | `136,637` |
| `s4q19/normal` | `student-engine/results/sim_normal_s4q19_en_2026-06-21T09-26-07.json` | `1/1`, `7/7`, verdict `review` | `0` leakage/runtime/fail/premature | `59,828` |
| `s4q24/normal` | `student-engine/results/sim_normal_s4q24_en_2026-06-21T09-28-33.json` | `1/1`, `9/9`, verdict `review` | `0` leakage/runtime/fail/premature | `46,296` |

Aggregate targeted closure:

- Completed: `4/4`
- Concepts: `32/32`
- Leakage: `0`
- Runtime errors: `0`
- Fail verdicts: `0`
- Premature completion: `0`
- Analytics parity issues: `0`
- Tutor/graph desync: `5` review-level turns across targeted proofs.
- Targeted proof usage: `355,901` total tokens.

No-cost verification:

- `node --check server.js` -> passed.
- `node --check student-engine/evaluator.js` -> passed.
- JSON parse for `s4q17`, `s4q19`, `s4q24` -> passed.
- `node scripts/check_keyword_matching.js` -> `74` cases passed.

Decision:

- The 2026-06-21 full-gate hard failures are closed by targeted proof only.
- No second full Sec 4 rerun was performed after these fixes; doing so would repeat already-known green slices and spend millions of tokens.
- Remaining signals are review-level flow efficiency/desync, not hard blockers for these corrected slices.

## 2026-06-21 UTC - Review-Level Local Tutor Language Guard

Trigger:

- Existing post-fix targeted proof logs still showed review-level tutor/graph desync and one visible local-tutor phrasing problem: the tutor could expose internal graph language such as `lit up the concept... (finds_point_f)`.
- This was not a correctness blocker and did not justify a paid simulator rerun.

Root cause:

- The system prompt must expose concept IDs and `LIT`/`BLOCKED`/`UNLIT` states so the model can append `concept_eval`, but low-spec local models can echo those internals in the student-visible prose.

Fix:

- Added a prompt rule forbidding internal tracker words and IDs in visible tutor prose.
- Added `stripInternalTrackerLanguage()` as a deterministic final reply guard. It removes fenced `concept_eval` blocks, concept IDs, and tracker states from visible replies.
- The guard is shared through `lib/matching.js` and covered by `scripts/check_keyword_matching.js`.

No-cost verification:

- `node --check server.js` -> passed.
- `node scripts/check_keyword_matching.js` -> `76` cases passed.
- Direct sanitizer assertion -> passed.
- `git diff --check` -> passed.

Decision:

- No paid targeted or full Sec 4 run was performed for this review-level language guard.
- Next paid simulator work should remain limited to newly failing slices or explicitly approved gates.

## 2026-06-21 UTC - 21:51 Full-Gate Follow-Up and S4Q18 Challenger Closure

Latest full-gate artifact:

- Artifact: `student-engine/results/sim_batch_sec4_en_2026-06-21T21-51-36.json`.
- Result: `79/81` completed, `521/525` concepts, `0` leakage, `0` runtime errors, `0` premature completion, `0` analytics parity issues, `1` fail verdict.
- Current interpretation: the broad Sec 4 surface is close, but the full release gate has not been rerun after the targeted S4Q18 fix below. Do not claim a fresh full-gate pass from targeted evidence alone.

Immediate follow-up evidence:

| Slice | Artifact | Result | Notes |
|---|---|---|---|
| `s4q06/lazy` | `student-engine/results/sim_lazy_s4q06_en_2026-06-21T21-55-44.json` | `1/1`, `6/6`, verdict `review` | Targeted proof closed the apparent full-gate failure; remaining signal was stale/review-level flow. |
| `s4q18/challenger` before fix | `student-engine/results/sim_challenger_s4q18_en_2026-06-21T22-00-55.json` | `0/1`, `3/9`, fail | Stalled after Group 1 setup; blocked at `sum_group_1` / `area_VPS`. |
| `s4q18/challenger` after fix | `student-engine/results/sim_challenger_s4q18_en_2026-06-21T23-51-05.json` | `1/1`, `9/9`, verdict `review` | Hard gates passed: `0` leakage/runtime/fail/premature/desync/analytics parity. Review signal: stale ratio `56%`, max stale streak `3`. |

S4Q18 root cause:

- The source-valid exact route for Group 1, `Area(JNP) = 2048*tan20` and `Group 1 = 2048*tan20 + 1012.5√3`, was not accepted by deterministic evidence.
- The old `area = 2048` / `area jnp = 2048` misconception shape could falsely catch the valid exact expression `2048*tan20`.
- `area_JPV` still had angle-only/intermediate evidence, so a transcript could light the area after finding angle `JPV` or while still using the wrong `sin96` area setup.

Fix:

- Added exact tangent/radical evidence for `area_JNP` and `sum_group_1`, including French comma variants.
- Narrowed the wrong `2048` misconception keys so valid `2048*tan20` evidence is not blocked.
- Moved rounded angle evidence such as `angle JPV is 39.4` to `identifies_jpv_included_angle`, removed angle-only/intermediate values from `area_JPV`, and added explicit wrong `JP * PV * sin(96)` misconception handling.
- Added final comparison tolerance for rounded `1040` area arithmetic, including `2709.25 > 2499.14` and natural "group 2 has the larger area" wording.

Verification:

- Deterministic replay on the current cartridge lit all `9/9` concepts. The wrong `Area(JPV) = 0.5 * JP * PV * sin(96°)` turn remained blocked at `area_JPV`; the corrected `sin(39.4°)` turn advanced to final comparison and completion.
- Targeted simulator proof `student-engine/results/sim_challenger_s4q18_en_2026-06-21T23-51-05.json` completed `s4q18/challenger`: `1/1`, `9/9`, `18/30` turns, `0` leakage, `0` runtime errors, `0` fail verdicts, `0` premature completion, `0` tutor/graph desync, `0` analytics parity issues.
- Transcript spot-check: turns with `sin96` stayed blocked; the final lit turn used `angle JPV = 180 - 96 - 44.6 = 39.4`, `Area(JPV) ≈ 1039.7`, and `Group 2 ≈ 2708.9 > Group 1 ≈ 2499.1`.

Decision:

- The best current status is targeted closure, not full release clearance.
- Next paid work should be either an explicitly approved fresh full Sec 4 core gate or narrower targeted slices from any new artifact. The logical no-cost step is to keep static/i18n/release checks green and avoid rerunning the full batch without approval.

## 2026-06-22 UTC - Fresh Full Gate After Five-Slice Repair and Latest Lazy Geometry Closures

Fresh full-gate artifact:

- Artifact: `student-engine/results/sim_batch_sec4_en_2026-06-22T13-50-59.json`.
- Command shape: `node student-engine/run.js --batch sec4 --locale en --provider deepseek --save --quiet -c 1` against isolated local Ollama tutor server on `PORT=3218`.
- Result: `79/81` completed, `517/525` concepts, `0` leakage, `0` runtime errors, `0` premature completion, `0` analytics parity issues, `1` fail verdict.
- Token usage: `3,057,337` total tokens across `1,239` calls.
- Review-level flow signals remain: `65` tutor/graph desync turns, average stale-turn ratio `36%`, max stale streak `10`.

What held:

- Prior S4Q05 normal compact-cancellation fix held in the full bank.
- Prior S4Q17 normal reciprocal sine-law fix held in the full bank.
- Prior S4Q24 lazy/challenger B-form fixes held in the full bank; all three S4Q24 personas completed.

Latest failure set:

| Slice | Full-gate blocker | Root cause | Targeted closure |
|---|---|---|---|
| `s4q17/lazy` | `6/8`, stale at `finds_height` | Malik used the right Pythagorean structure but rounded `BC` all the way to `70`, making the offset `20` and height `21.34`. That is not source-valid enough for final area; the graph needed a targeted correction, not over-credit. | `student-engine/results/sim_lazy_s4q17_en_2026-06-22T14-01-19.json` - `8/8`, verdict `review`, `0` fail/desync |
| `s4q18/lazy` | `3/9`, stale at `sum_group_1` / `area_VPS` | The generic Area(JNP) evidence phrase "base times height divided by 2" let the graph advance without a real JNP area. Malik then used wrong remembered Area(JNP) `2141.1`, producing bad Group 1 total `3894.8`. | `student-engine/results/sim_lazy_s4q18_en_2026-06-22T14-09-16.json` - `9/9`, verdict `review`, `0` fail/desync |

Fix:

- S4Q17: added contextual height misconceptions for `height = 21.34`, `90 - 70 = 20`, and `sqrt455.56`, pointing back to carrying `BC ≈ 70.45`, offset `19.55`, and `h ≈ 21.75`.
- S4Q18: removed generic "base times height divided by 2" from Area(JNP) evidence, added a bilingual Area(JNP) recovery scaffold, and added contextual corrections for wrong `2141` JNP and `3894.8` Group 1 paths.
- Regression tests added to `scripts/check_keyword_matching.js` to prove `21.34` is not accepted as S4Q17 mastery, vague JNP area wording is not evidence, and the new S4Q18 wrong totals are corrected.

Targeted proof transcript insights:

- `s4q17/lazy`: Malik now carries `BC = 70.45`, computes offset `19.55`, gets `h≈21.8`, and computes area around `1749 cm²`, which is accepted by the existing area tolerance. It still takes `17/30` turns, so the correctness blocker is closed but flow is review-level.
- `s4q18/lazy`: Malik now writes `(64)(68.11)sin20/2`, gets `Area(JNP)≈745.5`, then computes Group 1 around `2500.44` before moving to VPS/JPV. It completes `22/30` turns; stale ratio remains high, but no fail/desync remains.

Persona insights from this latest gate:

- Malik/lazy: `25/27` completed, `167/175` concepts, `1` fail verdict. He exposes exact recovery quality: if a checkpoint is generic, he repeats a wrong intermediate until stale-exit. Corrections need to name the wrong rounded value and the next source-valid number.
- Yasmine/challenger: `27/27`, `175/175`, `0` fail verdicts. She is now a strong false-negative detector; after the S4Q24 fix, her correct alternate B route passes instead of triggering a contradiction loop.
- Thomas/normal: `27/27`, `175/175`, `0` fail verdicts. The standard-route notation gaps from S4Q05/S4Q17 are now closed in the full bank; remaining normal-persona signals are flow review, not correctness blockers.

Process lessons:

- A targeted closure can still re-open under a new full-gate path. The `06:49` S4Q18 lazy proof passed, but the `13:50` full gate found a different S4Q18 lazy path caused by a generic Area(JNP) trigger.
- Wrong rounded intermediates should usually be corrected, not accepted. S4Q17 `21.34` showed correct structure but too much rounding drift for final-area validity.
- Generic formula phrases are dangerous evidence. "Base times height divided by 2" can be true yet prove no cartridge-specific mastery.
- Local Ollama timeout density remains a pipeline-quality issue: correctness can be green while wall-clock validation is slow and stale-heavy.

Decision:

- Latest saved full Sec 4 gate remains RED because it was run before the `14:01` and `14:09` fixes and completed `79/81`.
- Current code has targeted green proofs for both failed slices in that latest gate.
- A bank-wide GREEN claim still requires another fresh full Sec 4 core gate after these repairs.

## 2026-06-22 UTC - Post-Closure Full Gate, Five-Slice Repair, and Persona Insights

Fresh full-gate artifact:

- Artifact: `student-engine/results/sim_batch_sec4_en_2026-06-22T06-32-58.json`.
- Command shape: `node student-engine/run.js --batch sec4 --locale en --provider deepseek --save --quiet -c 1` against isolated local Ollama tutor server on `PORT=3218`.
- Result: `76/81` completed, `506/525` concepts, `0` leakage, `0` runtime errors, `0` premature completion, `0` analytics parity issues, `5` fail verdicts.
- Token usage: `3,450,191` total tokens across `1,330` calls.
- Review-level flow signals remained high: `65` tutor/graph desync turns, average stale-turn ratio `36%`, max stale streak `10`.

Failure set:

| Slice | Full-gate blocker | Root cause | Targeted closure |
|---|---|---|---|
| `s4q05/normal` | `5/7`, blocked at `cancels_common_factors` | Thomas wrote the valid final cancellation as compact "over" wording: `(5x+4) over (3x+1)`. `cancels_common_factors` is deterministic-only and did not have that exact source-valid variant. | `student-engine/results/sim_normal_s4q05_en_2026-06-22T06-39-31.json` - `7/7`, verdict `pass` |
| `s4q17/normal` | `3/8`, blocked at `sets_angle_d_sine_law` | Thomas repeatedly wrote the valid reciprocal sine-law proportion `AB/sin D = 73/sin 135°`; evidence had parenthesized variants but not this notation. | `student-engine/results/sim_normal_s4q17_en_2026-06-22T06-42-39.json` - `8/8`, verdict `pass` |
| `s4q18/lazy` | `3/9`, blocked at `sum_group_1` | Malik had the correct JNP area but kept using the wrong VTS area `1520`, producing wrong total `2265.6`. This needed correction, not acceptance. | `student-engine/results/sim_lazy_s4q18_en_2026-06-22T06-49-22.json` - `9/9`, verdict `review` |
| `s4q24/lazy` | `6/9`, blocked at `simplifies_b` | The missing-`(2x-1)` misconception key `(x-5)/x(3x+4)` was a substring of the correct B form, causing false correction loops. | `student-engine/results/sim_s4q24_en_lazy-challenger_2026-06-22T06-55-18.json` - lazy `9/9`, verdict `review` |
| `s4q24/challenger` | `6/9`, blocked at `simplifies_b` | Same false misconception trigger as lazy; Yasmine repeated the correct B form and pushed to solve. | `student-engine/results/sim_s4q24_en_lazy-challenger_2026-06-22T06-55-18.json` - challenger `9/9`, verdict `pass` |

Fix:

- S4Q05: added compact source-valid cancellation result evidence: `(5x+4) over (3x+1)`, "left with ..." variants. Did not add answer-only `C` credit.
- S4Q17: added reciprocal side-over-sine evidence without parentheses: `AB/sin D = 73/sin 135°` and natural over-form wording.
- S4Q18: added contextual Group 1 misconception recovery for `2265.6`, `745.6 + 1520`, and "sum is like 2266"; the recovery points back to Area(VTS) = `1/2 * 45 * 90 * sin(60°)`.
- S4Q24: replaced broad missing-factor misconception substrings with context-bound `B = (x-5)/...` keys so the wrong branch is still corrected while the correct `(2x-1)(x-5)/x(3x+4)` form is not blocked.
- Regression tests added to `scripts/check_keyword_matching.js` for all four repairs.

Persona insights from the gate:

- Malik/lazy: `25/27` completed, `166/175` concepts, `2` fail verdicts, average `9.7` turns. Malik exposes low-effort arithmetic drift and shortcut notation. The best tutor response is concise correction at the exact wrong intermediate, not repeated generic checkpointing.
- Yasmine/challenger: `26/27` completed, `172/175` concepts, `1` fail verdict, average `6.8` turns. Yasmine exposes false contradiction loops: when the graph rejects correct work, she challenges the tutor quickly. This is useful for finding over-broad misconception keys.
- Thomas/normal: `25/27` completed, `168/175` concepts, `2` fail verdicts, average `8.5` turns. Thomas exposes standard-route notation gaps and premature tutor celebration when graph evidence is not actually lit.

Process lessons:

- Do not treat a targeted closure as bank-wide closure. The `03:52` S4Q24 lazy proof passed, but the `06:32` full gate found lazy and challenger paths still blocked.
- Wrong-branch guards must be context-bound. A bare wrong-expression fragment can be a substring of a correct longer expression.
- For S4Q18, do not accept wrong arithmetic to make the gate green. Correct the wrong VTS area and rerun.
- Keep distinguishing hard gates from review-level flow work. Leakage/runtime/premature/analytics parity are green; stale/desync and Ollama timeout density remain pipeline quality work.

Decision:

- Latest full Sec 4 gate remains RED because the saved full artifact is `76/81`.
- Current code has targeted green proofs for every failed slice in that full gate.
- A bank-wide GREEN claim still requires another fresh full Sec 4 core gate after these repairs.

## 2026-06-22 UTC - Fresh Full Gate and S4Q24 Lazy Closure

Fresh full-gate artifact:

- Artifact: `student-engine/results/sim_batch_sec4_en_2026-06-22T03-24-56.json`.
- Command shape: `node student-engine/run.js --batch sec4 --locale en --provider deepseek --save --quiet -c 1` against isolated local Ollama tutor server on `PORT=3218`.
- Result: `80/81` completed, `522/525` concepts, `0` leakage, `0` runtime errors, `0` premature completion, `0` analytics parity issues, `1` fail verdict.
- Token usage: `3,211,874` total tokens across `1,280` calls.
- Good news: S4Q18 passed all core personas in the full gate (`lazy`, `challenger`, `normal`) at `27/27` concepts.
- Remaining hard blocker from this full gate: `s4q24/lazy`, `6/9`, blocked at `simplifies_a` in the full artifact.

S4Q24 root causes found while closing the slice:

- Full-gate failure: `simplifies_a` did not accept the source-valid equivalent form `2(6x + 8)/(2x - 1)`, which equals official `4(3x + 4)/(2x - 1)`.
- First targeted follow-up `student-engine/results/sim_lazy_s4q24_en_2026-06-22T03-34-14.json` exposed an implicit B denominator route: the student used one-x cancellation and `x(3x+4)` but had not written `x²(3x+4)` in isolation.
- A later targeted attempt revealed a false-positive risk: broad `cancel one x` and cancellation-only product evidence could credit the wrong path where `(2x-1)` was dropped from B and the student solved a wrong equation.
- Final targeted failure before closure `student-engine/results/sim_lazy_s4q24_en_2026-06-22T03-48-53.json` showed the correct B form repeated as `(2x-1)(x-5) / (x(3x+4))`; the graph lacked that parenthesized-denominator notation.

Fix:

- Added exact/equivalent A simplification evidence for `2(6x+8)/(2x-1)` and natural `(3x-4) cancels` wording.
- Added B denominator evidence for source-valid implicit routes while preserving correctness.
- Tightened `simplifies_b`, `multiplies_and_cancels`, and `solves_equation` with deterministic evidence gates.
- Removed broad B/product cancellation-only evidence that could accept a wrong missing-`(2x-1)` path.
- Added correct B notation variants with parenthesized denominator: `(2x-1)(x-5)/(x(3x+4))`.
- Added probes so the wrong B form `(x-5)/(x(3x+4))` and wrong product `4(x-5)/(x(2x-1))` do not light.

Verification:

- Deterministic branch replay: wrong missing-`(2x-1)` path stayed blocked at `simplifies_b`; correct B/product/final route completed `9/9`.
- Final targeted proof: `student-engine/results/sim_lazy_s4q24_en_2026-06-22T03-52-35.json`.
- Targeted proof result: `1/1` completed, `9/9` concepts, `11/30` turns, `0` leakage, `0` runtime errors, `0` fail verdicts, `0` premature completion, `0` analytics parity issues; review-only stale/desync remained.
- Transcript spot-check: the final successful run used `B = (2x-1)(x-5)/[x(3x+4)]`, product `4(x-5)/x`, and final solve `5x = 20`, `x = 4`.

Decision:

- The fresh full gate is still technically RED because it was run before the S4Q24 fix and saved at `80/81`.
- The only hard blocker from that gate is now targeted-closed.
- A bank-wide GREEN claim still requires another fresh full Sec 4 core gate after the S4Q24 fix; until then, the honest status is "full gate narrowed to one blocker, targeted closure complete."

## 2026-06-21 UTC - Second Full Gate on port 3218 *(completed — see 03:24 section)*

Context:

- After the `21:51` saved gate (RED) and the S4Q18 challenger cartridge fix, a second full Sec 4 core gate was launched against an isolated server on port `3218` so the live `:3001` tutor instance stayed untouched.
- Command shape: `node student-engine/run.js --batch sec4 --locale en --provider deepseek --save --quiet -c 1` with `MAESTRO_URL=http://localhost:3218`.

Completed result (historical — superseded by § "Current Status - Read First"):

- Saved artifact: `student-engine/results/sim_batch_sec4_en_2026-06-22T03-24-56.json`
- Result: `80/81`, `522/525`, `0` leakage/runtime/premature/analytics-parity, `1` fail (`lazy×s4q24`)
- Outcome: RED — targeted S4Q24 closure followed; see § "2026-06-22 UTC - Fresh Full Gate and S4Q24 Lazy Closure"

## 2026-06-23 UTC - Protocol Hammer GREEN and S4Q17 Trig Ratio Fix

Context:

- After the `13:50` full gate and subsequent targeted closures, a **protocol hammer** ran six problematic slices sequentially (`5` trials each, no parallel batch): `challenger×s4q19`, `challenger×s4q24`, `normal×s4q26`, `lazy×s4q17`, `lazy×s4q18`, `lazy×s4q24`.
- Tutor: Ollama `llama3.1:8b` on `http://localhost:3218`; student: DeepSeek `deepseek-v4-flash`.
- Log: `/tmp/hammer_protocol_2026-06-23.log` (first pass); re-hammer log for `lazy×s4q17`: `/tmp/hammer_lazy_s4q17_2026-06-23.log`.

First hammer result:

- `29/30` trials green; sole failure `lazy×s4q17` trial 3 — DNF `1/9`, `stale_exit` at `finds_bc_and_ab`.
- Transcript: valid `sin55 = BC/86` setup → tutor `misconception` loop `BC = 86 × sin(55°) ≈ 70.45 cm` while student moved to `cos55 = AB/86`.

Root cause (ENGINE, not keywords):

1. `finds_bc_and_ab` has `evidence_requires_numeric` — proportion setup did not satisfy `conceptHasEvidence`.
2. `findNumericMismatchFeedback` treated angle/hypotenuse literals `55` and `86` as wrong BC answers.
3. `compactProportionText` rewrote English **sine** → `sin(e)`, breaking the parser.

Structural fix:

- `lib/proportion-evidence.js` — `trig_ratio` parser; protect `sine`/`cosine`/`tangent`; strip punctuation from proportion sides.
- `lib/concept-evidence.js` — proportion credits numeric-gated trig steps; skip mismatch on setup; `findDownstreamProportionSetupConcept`.
- `data/cartridges/sec4/s4q17_trapezoid_area.json` — `proportion_validation` on `finds_bc_and_ab` and `finds_ab`.
- `server.js` — downstream proportion guard in `findBlockedNumericMismatchMatch`.
- `scripts/check_keyword_matching.js` — regression cases for trial-3 phrases.
- Log: `docs/debug/s4q17-lazy-root-cause-log.md`.

Re-hammer proof (`lazy×s4q17` only):

- Artifact: `student-engine/results/sim_s4q17_en_lazy_x5_2026-06-23T15-27-26.json`
- Result: **5/5**, all trials **9/9**, all `review`, `0` fail, `0` stale_exit; trial 3 **16/30** turns (was DNF `1/9`).

Final protocol hammer status:

| Slice | Artifact | Result |
|---|---|---|
| `challenger×s4q19` | `sim_s4q19_en_challenger_x5_2026-06-23T13-19-34.json` | **5/5** |
| `challenger×s4q24` | `sim_s4q24_en_challenger_x5_2026-06-23T13-30-56.json` | **5/5** |
| `normal×s4q26` | `sim_s4q26_en_normal_x5_2026-06-23T13-43-11.json` | **5/5** |
| `lazy×s4q17` | `sim_s4q17_en_lazy_x5_2026-06-23T15-27-26.json` | **5/5**, **9/9** each |
| `lazy×s4q18` | `sim_s4q18_en_lazy_x5_2026-06-23T14-48-38.json` | **5/5** |
| `lazy×s4q24` | `sim_s4q24_en_lazy_x5_2026-06-23T15-04-29.json` | **5/5** |

Outcome:

- **Problematic-slice hammer:** concept-complete/no-fail (`6/6` slices, `30/30` trials after re-hammer), but not pass-level release GREEN under the v7 acceptance contract.
- **Bank-wide Sec 4 English: still RED** — no new saved `81/81` full gate artifact exists after these fixes.
- **Next action:** one fresh full Sec 4 core gate (`81/81`, full concept total, all pass-level evaluations).
