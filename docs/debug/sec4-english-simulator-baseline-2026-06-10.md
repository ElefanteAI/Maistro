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

## Non-Regression Signals

- No leakage hits across all `81` runs.
- No runtime errors across all `81` runs.
- `s4q07` completed `3/3`, but this does not resolve its source/math conflict. The source conflict remains governed by `docs/debug/s4q07-source-conflict-2026-06-04.md`.

## Fix Policy

Do not fix the Sec 4 batch with broad keyword stuffing.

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
