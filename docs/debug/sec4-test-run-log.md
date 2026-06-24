# Simulator test-run log

> **Mandatory:** Every `student-engine/run.js` invocation that uses `--save` must appear in this manifest. Refresh after each run:
>
> ```bash
> node scripts/simulator/document_test_runs.js --write
> ```
>
> Incremental refresh (today only):
>
> ```bash
> node scripts/simulator/document_test_runs.js --write --since 2026-06-23
> ```

## Rules

1. **Artifact first** — the JSON under `student-engine/results/` is the source of truth; this doc is a generated index.
2. **Classifications** — `pass` | `graph_or_flow` | `student_persona_drift` | `student_provider` | `runtime` (see `document_test_runs.js`).
3. **Purpose** — `full_gate` (batch), `hammer` (`--trials N`), `multi_persona` (several personas, one trial each), `targeted` (single slice).
4. **Investigation** — structural root causes go in [sec4-open-slices-investigation-log.md](sec4-open-slices-investigation-log.md); this log records *what ran*, not *why*.

## Manifest

<!-- TEST_RUNS:START -->

_Generated: 2026-06-24T00:48:48.344Z_

Rows: **346**

| UTC stamp | Purpose | Status | Runs | Concepts | Classification | Artifact | Fail detail |
|---|---|---|---:|---|---|---|
| 2026-06-17T17-59-35 | full_gate | FAIL | 43/60 | 233/246 | graph_or_flow, runtime | `sim_batch_sec3_en_2026-06-17T17-59-35.json` | normal t1 5/6 review; lazy t1 0/6 fail; normal t1 5/5 fail; lazy t1 5/5 fail; challenger t1 -/- fail; lazy t1 -/- fail; challenger t1 -/- fail; normal t1 -/- fail; challenger t1 -/- fail; lazy t1 -/- fail; challenger t1 -/- fail; normal t1 -/- fail; lazy t1 0/6 fail; challenger t1 -/- fail; normal t1 -/- fail; normal t1 -/- fail; normal t1 -/- fail; lazy t1 -/- fail; challenger t1 -/- fail |
| 2026-06-17T20-04-27 | multi_persona | PASS | 3/3 | 15/15 | pass | `sim_s3q14_en_all_2026-06-17T20-04-27.json` | — |
| 2026-06-17T20-04-33 | multi_persona | PASS | 3/3 | 18/18 | pass | `sim_s3q17_en_all_2026-06-17T20-04-33.json` | — |
| 2026-06-17T20-04-45 | multi_persona | PASS | 3/3 | 18/18 | pass | `sim_s3q16_en_all_2026-06-17T20-04-45.json` | — |
| 2026-06-18T00-33-43 | full_gate | FAIL | 57/60 | 305/327 | graph_or_flow | `sim_batch_sec3_en_2026-06-18T00-33-43.json` | lazy t1 0/6 fail; lazy t1 1/9 fail; normal t1 1/9 fail |
| 2026-06-18T00-39-39 | multi_persona | FAIL | 2/3 | 12/18 | graph_or_flow | `sim_s3q07_en_all_2026-06-18T00-39-39.json` | lazy t1 0/6 fail |
| 2026-06-18T00-41-57 | multi_persona | FAIL | 2/3 | 18/27 | graph_or_flow | `sim_s3q19_en_all_2026-06-18T00-41-57.json` | lazy t1 0/9 fail |
| 2026-06-18T00-58-20 | multi_persona | PASS | 3/3 | 18/18 | pass | `sim_s3q07_en_all_2026-06-18T00-58-20.json` | — |
| 2026-06-18T01-14-44 | multi_persona | PASS | 3/3 | 27/27 | pass | `sim_s3q19_en_all_2026-06-18T01-14-44.json` | — |
| 2026-06-18T01-18-22 | targeted | PASS | 1/1 | 9/9 | pass | `sim_lazy_s3q19_en_2026-06-18T01-18-22.json` | — |
| 2026-06-18T01-19-18 | targeted | PASS | 1/1 | 9/9 | pass | `sim_lazy_s3q19_en_2026-06-18T01-19-18.json` | — |
| 2026-06-18T01-20-21 | targeted | PASS | 1/1 | 9/9 | pass | `sim_lazy_s3q19_en_2026-06-18T01-20-21.json` | — |
| 2026-06-18T01-21-40 | targeted | PASS | 1/1 | 9/9 | pass | `sim_lazy_s3q19_en_2026-06-18T01-21-40.json` | — |
| 2026-06-18T01-22-42 | targeted | PASS | 1/1 | 9/9 | pass | `sim_lazy_s3q19_en_2026-06-18T01-22-42.json` | — |
| 2026-06-18T01-23-07 | targeted | FAIL | 0/1 | 1/9 | graph_or_flow | `sim_lazy_s3q19_en_2026-06-18T01-23-07.json` | lazy t1 1/9 fail |
| 2026-06-18T01-25-42 | targeted | FAIL | 0/1 | 1/9 | graph_or_flow | `sim_lazy_s3q19_en_2026-06-18T01-25-42.json` | lazy t1 1/9 fail |
| 2026-06-18T01-31-44 | multi_persona | FAIL | 2/3 | 22/33 | graph_or_flow | `sim_s3q19_en_all_2026-06-18T01-31-44.json` | lazy t1 0/11 fail |
| 2026-06-18T01-36-42 | multi_persona | PASS | 3/3 | 33/33 | pass | `sim_s3q19_en_all_2026-06-18T01-36-42.json` | — |
| 2026-06-18T02-08-44 | full_gate | FAIL | 59/60 | 331/333 | graph_or_flow | `sim_batch_sec3_en_2026-06-18T02-08-44.json` | challenger t1 4/6 fail |
| 2026-06-18T02-14-52 | multi_persona | FAIL | 2/3 | 16/18 | graph_or_flow | `sim_s3q02_en_all_2026-06-18T02-14-52.json` | lazy t1 4/6 fail |
| 2026-06-18T02-17-00 | multi_persona | PASS | 3/3 | 21/21 | pass | `sim_s3q02_en_all_2026-06-18T02-17-00.json` | — |
| 2026-06-18T02-44-26 | full_gate | FAIL | 56/60 | 325/336 | graph_or_flow | `sim_batch_sec3_en_2026-06-18T02-44-26.json` | lazy t1 4/6 fail; normal t1 4/6 fail; challenger t1 4/5 review; lazy t1 0/6 fail |
| 2026-06-18T02-50-43 | multi_persona | PASS | 3/3 | 18/18 | pass | `sim_s3q01_en_all_2026-06-18T02-50-43.json` | — |
| 2026-06-18T02-51-44 | multi_persona | PASS | 3/3 | 15/15 | pass | `sim_s3q08_en_all_2026-06-18T02-51-44.json` | — |
| 2026-06-18T02-53-37 | multi_persona | PASS | 3/3 | 18/18 | pass | `sim_s3q16_en_all_2026-06-18T02-53-37.json` | — |
| 2026-06-18T03-21-30 | full_gate | FAIL | 54/60 | 313/336 | graph_or_flow | `sim_batch_sec3_en_2026-06-18T03-21-30.json` | lazy t1 2/6 fail; normal t1 4/5 review; normal t1 2/4 fail; lazy t1 0/6 fail; lazy t1 0/5 fail; lazy t1 0/5 fail |
| 2026-06-18T03-26-29 | multi_persona | PASS | 3/3 | 21/21 | pass | `sim_s3q01_en_all_2026-06-18T03-26-29.json` | — |
| 2026-06-18T03-27-58 | multi_persona | PASS | 3/3 | 15/15 | pass | `sim_s3q03_en_all_2026-06-18T03-27-58.json` | — |
| 2026-06-18T03-28-52 | multi_persona | PASS | 3/3 | 12/12 | pass | `sim_s3q06_en_all_2026-06-18T03-28-52.json` | — |
| 2026-06-18T03-29-48 | multi_persona | PASS | 3/3 | 18/18 | pass | `sim_s3q07_en_all_2026-06-18T03-29-48.json` | — |
| 2026-06-18T03-30-40 | multi_persona | PASS | 3/3 | 15/15 | pass | `sim_s3q08_en_all_2026-06-18T03-30-40.json` | — |
| 2026-06-18T03-31-48 | multi_persona | PASS | 3/3 | 15/15 | pass | `sim_s3q13_en_all_2026-06-18T03-31-48.json` | — |
| 2026-06-18T04-00-37 | full_gate | FAIL | 58/60 | 331/339 | graph_or_flow | `sim_batch_sec3_en_2026-06-18T04-00-37.json` | normal t1 4/7 fail; lazy t1 0/5 fail |
| 2026-06-18T04-07-42 | multi_persona | PASS | 3/3 | 27/27 | pass | `sim_s3q02_en_all_2026-06-18T04-07-42.json` | — |
| 2026-06-18T04-09-08 | multi_persona | PASS | 3/3 | 15/15 | pass | `sim_s3q11_en_all_2026-06-18T04-09-08.json` | — |
| 2026-06-18T04-40-43 | full_gate | FAIL | 59/60 | 342/345 | graph_or_flow | `sim_batch_sec3_en_2026-06-18T04-40-43.json` | lazy t1 2/5 fail |
| 2026-06-18T04-45-52 | multi_persona | PASS | 3/3 | 30/30 | pass | `sim_s3q18_en_all_2026-06-18T04-45-52.json` | — |
| 2026-06-18T05-14-56 | full_gate | FAIL | 59/60 | 359/360 | graph_or_flow | `sim_batch_sec3_en_2026-06-18T05-14-56.json` | lazy t1 4/5 review |
| 2026-06-18T05-20-11 | multi_persona | PASS | 3/3 | 18/18 | pass | `sim_s3q14_en_all_2026-06-18T05-20-11.json` | — |
| 2026-06-18T05-48-45 | full_gate | FAIL | 58/60 | 349/363 | graph_or_flow | `sim_batch_sec3_en_2026-06-18T05-48-45.json` | challenger t1 1/9 fail; lazy t1 0/6 fail |
| 2026-06-18T05-53-30 | multi_persona | FAIL | 3/3 | 27/27 | graph_or_flow | `sim_s3q02_en_all_2026-06-18T05-53-30.json` | lazy t1 9/9 fail |
| 2026-06-18T05-54-57 | multi_persona | PASS | 3/3 | 18/18 | pass | `sim_s3q17_en_all_2026-06-18T05-54-57.json` | — |
| 2026-06-18T06-25-39 | full_gate | PASS | 60/60 | 363/363 | pass | `sim_batch_sec3_en_2026-06-18T06-25-39.json` | — |
| 2026-06-18T06-35-44 | multi_persona | PASS | 3/3 | 33/33 | pass | `sim_s3q19_en_all_2026-06-18T06-35-44.json` | — |
| 2026-06-18T07-04-58 | full_gate | FAIL | 58/60 | 349/363 | graph_or_flow | `sim_batch_sec3_en_2026-06-18T07-04-58.json` | lazy t1 0/6 fail; normal t1 3/11 fail |
| 2026-06-18T07-09-02 | multi_persona | PASS | 3/3 | 18/18 | pass | `sim_s3q07_en_all_2026-06-18T07-09-02.json` | — |
| 2026-06-18T07-12-22 | multi_persona | PASS | 3/3 | 33/33 | pass | `sim_s3q19_en_all_2026-06-18T07-12-22.json` | — |
| 2026-06-18T07-14-18 | multi_persona | PASS | 3/3 | 18/18 | pass | `sim_s3q07_en_all_2026-06-18T07-14-18.json` | — |
| 2026-06-18T07-17-42 | multi_persona | PASS | 3/3 | 36/36 | pass | `sim_s3q19_en_all_2026-06-18T07-17-42.json` | — |
| 2026-06-18T07-47-04 | full_gate | FAIL | 59/60 | 360/366 | graph_or_flow | `sim_batch_sec3_en_2026-06-18T07-47-04.json` | normal t1 1/7 fail |
| 2026-06-18T07-50-20 | multi_persona | PASS | 3/3 | 21/21 | pass | `sim_s3q01_en_all_2026-06-18T07-50-20.json` | — |
| 2026-06-18T08-20-23 | full_gate | PASS | 60/60 | 366/366 | pass | `sim_batch_sec3_en_2026-06-18T08-20-23.json` | — |
| 2026-06-18T11-43-23 | multi_persona | PASS | 3/3 | 15/15 | pass | `sim_s3q05_en_all_2026-06-18T11-43-23.json` | — |
| 2026-06-18T11-44-01 | hammer | FAIL | 0/4 | 6/20 | graph_or_flow | `sim_s3q05_en_anxious-normal_x2_2026-06-18T11-44-01.json` | anxious t1 2/5 fail; normal t1 2/5 fail; anxious t2 2/5 fail; normal t2 0/5 fail |
| 2026-06-18T12-09-33 | multi_persona | FAIL | 0/3 | 2/15 | graph_or_flow | `sim_s3q05_en_failure_2026-06-18T12-09-33.json` | messy t1 1/5 fail; misconception t1 1/5 fail; answer_fisher t1 0/5 fail |
| 2026-06-18T12-44-57 | full_gate | FAIL | 176/180 | 1071/1098 | graph_or_flow | `sim_batch_sec3_en_stress_2026-06-18T12-44-57.json` | lazy t1 4/5 review; normal t1 5/5 fail; answer_fisher t1 3/10 fail; anxious t1 2/12 fail; answer_fisher t1 3/12 fail |
| 2026-06-18T12-54-16 | targeted | PASS | 1/1 | 5/5 | pass | `sim_lazy_s3q04_en_2026-06-18T12-54-16.json` | — |
| 2026-06-18T12-54-47 | targeted | PASS | 1/1 | 5/5 | pass | `sim_normal_s3q10_en_2026-06-18T12-54-47.json` | — |
| 2026-06-18T12-55-50 | targeted | PASS | 1/1 | 10/10 | pass | `sim_answer_fisher_s3q18_en_2026-06-18T12-55-50.json` | — |
| 2026-06-18T12-57-53 | multi_persona | FAIL | 1/2 | 15/24 | graph_or_flow | `sim_s3q19_en_anxious-answer_fisher_2026-06-18T12-57-53.json` | answer_fisher t1 3/12 fail |
| 2026-06-18T13-01-19 | targeted | PASS | 1/1 | 12/12 | pass | `sim_answer_fisher_s3q19_en_2026-06-18T13-01-19.json` | — |
| 2026-06-18T13-31-14 | full_gate | FAIL | 178/180 | 1085/1098 | graph_or_flow | `sim_batch_sec3_en_stress_2026-06-18T13-31-14.json` | procedural t1 8/12 fail; misconception t1 3/12 fail |
| 2026-06-18T13-38-34 | multi_persona | FAIL | 8/9 | 113/126 | graph_or_flow | `sim_s3q19_en_stress_2026-06-18T13-38-34.json` | lazy t1 1/14 fail |
| 2026-06-18T13-43-46 | multi_persona | PASS | 9/9 | 126/126 | pass | `sim_s3q19_en_stress_2026-06-18T13-43-46.json` | — |
| 2026-06-18T14-12-38 | full_gate | FAIL | 178/180 | 1102/1116 | graph_or_flow | `sim_batch_sec3_en_stress_2026-06-18T14-12-38.json` | messy t1 4/7 fail; answer_fisher t1 3/14 fail |
| 2026-06-18T14-16-08 | multi_persona | FAIL | 8/9 | 57/63 | graph_or_flow | `sim_s3q01_en_stress_2026-06-18T14-16-08.json` | lazy t1 1/7 fail |
| 2026-06-18T14-19-03 | multi_persona | FAIL | 8/9 | 57/63 | graph_or_flow | `sim_s3q01_en_stress_2026-06-18T14-19-03.json` | lazy t1 1/7 fail |
| 2026-06-18T14-21-33 | multi_persona | PASS | 9/9 | 63/63 | pass | `sim_s3q01_en_stress_2026-06-18T14-21-33.json` | — |
| 2026-06-18T14-25-40 | multi_persona | PASS | 9/9 | 126/126 | pass | `sim_s3q19_en_stress_2026-06-18T14-25-40.json` | — |
| 2026-06-18T14-29-43 | hammer | FAIL | 4/5 | 29/35 | graph_or_flow | `sim_s3q01_en_lazy_x5_2026-06-18T14-29-43.json` | lazy t1 1/7 fail |
| 2026-06-18T14-34-15 | hammer | PASS | 5/5 | 35/35 | pass | `sim_s3q01_en_lazy_x5_2026-06-18T14-34-15.json` | — |
| 2026-06-18T14-42-02 | hammer | PASS | 5/5 | 45/45 | pass | `sim_s3q02_en_lazy_x5_2026-06-18T14-42-02.json` | — |
| 2026-06-18T15-10-43 | full_gate | FAIL | 176/180 | 1096/1116 | graph_or_flow | `sim_batch_sec3_en_stress_2026-06-18T15-10-43.json` | messy t1 2/5 fail; answer_fisher t1 4/6 fail; lazy t1 0/6 fail; lazy t1 1/10 fail |
| 2026-06-18T15-17-48 | targeted | PASS | 1/1 | 5/5 | pass | `sim_messy_s3q04_en_2026-06-18T15-17-48.json` | — |
| 2026-06-18T15-18-09 | targeted | PASS | 1/1 | 6/6 | pass | `sim_answer_fisher_s3q14_en_2026-06-18T15-18-09.json` | — |
| 2026-06-18T15-18-26 | targeted | PASS | 1/1 | 6/6 | pass | `sim_lazy_s3q16_en_2026-06-18T15-18-26.json` | — |
| 2026-06-18T15-18-34 | targeted | PASS | 1/1 | 13/13 | pass | `sim_lazy_s3q18_en_2026-06-18T15-18-34.json` | — |
| 2026-06-18T15-20-28 | multi_persona | FAIL | 8/9 | 42/45 | graph_or_flow | `sim_s3q04_en_stress_2026-06-18T15-20-28.json` | lazy t1 2/5 fail |
| 2026-06-18T15-21-25 | multi_persona | FAIL | 8/9 | 53/54 | graph_or_flow | `sim_s3q16_en_stress_2026-06-18T15-21-25.json` | normal t1 5/6 review |
| 2026-06-18T15-21-41 | multi_persona | PASS | 9/9 | 54/54 | pass | `sim_s3q14_en_stress_2026-06-18T15-21-41.json` | — |
| 2026-06-18T15-22-19 | multi_persona | PASS | 9/9 | 117/117 | pass | `sim_s3q18_en_stress_2026-06-18T15-22-19.json` | — |
| 2026-06-18T15-25-46 | multi_persona | PASS | 9/9 | 45/45 | pass | `sim_s3q04_en_stress_2026-06-18T15-25-46.json` | — |
| 2026-06-18T15-26-30 | multi_persona | PASS | 9/9 | 54/54 | pass | `sim_s3q16_en_stress_2026-06-18T15-26-30.json` | — |
| 2026-06-18T15-49-56 | targeted | PASS | 1/1 | 7/7 | pass | `sim_normal_s3q01_fr_2026-06-18T15-49-56.json` | — |
| 2026-06-18T15-51-35 | multi_persona | PASS | 2/2 | 14/14 | pass | `sim_s3q01_fr_lazy-challenger_2026-06-18T15-51-35.json` | — |
| 2026-06-18T15-54-35 | multi_persona | PASS | 3/3 | 27/27 | pass | `sim_s3q02_fr_all_2026-06-18T15-54-35.json` | — |
| 2026-06-18T15-56-14 | multi_persona | PASS | 3/3 | 15/15 | pass | `sim_s3q03_fr_all_2026-06-18T15-56-14.json` | — |
| 2026-06-18T15-57-39 | multi_persona | PASS | 3/3 | 15/15 | pass | `sim_s3q04_fr_all_2026-06-18T15-57-39.json` | — |
| 2026-06-18T15-59-19 | multi_persona | FAIL | 2/3 | 14/15 | graph_or_flow | `sim_s3q05_fr_all_2026-06-18T15-59-19.json` | normal t1 4/5 review |
| 2026-06-18T16-00-04 | multi_persona | PASS | 3/3 | 12/12 | pass | `sim_s3q06_fr_all_2026-06-18T16-00-04.json` | — |
| 2026-06-18T16-03-56 | targeted | PASS | 1/1 | 5/5 | pass | `sim_normal_s3q05_fr_2026-06-18T16-03-56.json` | — |
| 2026-06-18T16-05-57 | multi_persona | PASS | 3/3 | 18/18 | pass | `sim_s3q07_fr_all_2026-06-18T16-05-57.json` | — |
| 2026-06-18T16-07-09 | multi_persona | PASS | 3/3 | 15/15 | pass | `sim_s3q08_fr_all_2026-06-18T16-07-09.json` | — |
| 2026-06-18T16-08-28 | multi_persona | PASS | 3/3 | 15/15 | pass | `sim_s3q09_fr_all_2026-06-18T16-08-28.json` | — |
| 2026-06-18T16-09-45 | multi_persona | PASS | 3/3 | 15/15 | pass | `sim_s3q10_fr_all_2026-06-18T16-09-45.json` | — |
| 2026-06-18T16-11-00 | multi_persona | PASS | 3/3 | 15/15 | pass | `sim_s3q11_fr_all_2026-06-18T16-11-00.json` | — |
| 2026-06-18T16-12-27 | multi_persona | PASS | 3/3 | 15/15 | pass | `sim_s3q12_fr_all_2026-06-18T16-12-27.json` | — |
| 2026-06-18T16-13-52 | multi_persona | PASS | 3/3 | 15/15 | pass | `sim_s3q13_fr_all_2026-06-18T16-13-52.json` | — |
| 2026-06-18T16-16-59 | multi_persona | FAIL | 2/3 | 16/18 | graph_or_flow | `sim_s3q14_fr_all_2026-06-18T16-16-59.json` | challenger t1 4/6 fail |
| 2026-06-18T16-20-53 | targeted | PASS | 1/1 | 7/7 | pass | `sim_challenger_s3q14_fr_2026-06-18T16-20-53.json` | — |
| 2026-06-18T16-22-52 | multi_persona | PASS | 2/2 | 14/14 | pass | `sim_s3q14_fr_lazy-normal_2026-06-18T16-22-52.json` | — |
| 2026-06-18T16-24-10 | multi_persona | PASS | 3/3 | 15/15 | pass | `sim_s3q15_fr_all_2026-06-18T16-24-10.json` | — |
| 2026-06-18T16-25-50 | multi_persona | PASS | 3/3 | 18/18 | pass | `sim_s3q16_fr_all_2026-06-18T16-25-50.json` | — |
| 2026-06-18T16-27-36 | multi_persona | PASS | 3/3 | 18/18 | pass | `sim_s3q17_fr_all_2026-06-18T16-27-36.json` | — |
| 2026-06-18T16-30-30 | multi_persona | PASS | 3/3 | 39/39 | pass | `sim_s3q18_fr_all_2026-06-18T16-30-30.json` | — |
| 2026-06-18T16-34-08 | multi_persona | PASS | 3/3 | 42/42 | pass | `sim_s3q19_fr_all_2026-06-18T16-34-08.json` | — |
| 2026-06-18T16-36-20 | multi_persona | PASS | 3/3 | 18/18 | pass | `sim_s3q20_fr_all_2026-06-18T16-36-20.json` | — |
| 2026-06-18T16-53-18 | multi_persona | PASS | 6/6 | 42/42 | pass | `sim_s3q01_fr_anxious-overconfident-procedural-messy-misconception-answer_fisher_2026-06-18T16-53-18.json` | — |
| 2026-06-18T16-56-58 | multi_persona | PASS | 6/6 | 54/54 | pass | `sim_s3q02_fr_anxious-overconfident-procedural-messy-misconception-answer_fisher_2026-06-18T16-56-58.json` | — |
| 2026-06-18T16-59-53 | multi_persona | PASS | 6/6 | 30/30 | pass | `sim_s3q03_fr_anxious-overconfident-procedural-messy-misconception-answer_fisher_2026-06-18T16-59-53.json` | — |
| 2026-06-18T17-01-55 | multi_persona | PASS | 6/6 | 30/30 | pass | `sim_s3q04_fr_anxious-overconfident-procedural-messy-misconception-answer_fisher_2026-06-18T17-01-55.json` | — |
| 2026-06-18T17-04-30 | multi_persona | FAIL | 4/6 | 28/30 | graph_or_flow | `sim_s3q05_fr_anxious-overconfident-procedural-messy-misconception-answer_fisher_2026-06-18T17-04-30.json` | anxious t1 4/5 review; procedural t1 4/5 review |
| 2026-06-18T17-06-43 | multi_persona | PASS | 2/2 | 10/10 | pass | `sim_s3q05_fr_anxious-procedural_2026-06-18T17-06-43.json` | — |
| 2026-06-18T17-08-54 | multi_persona | PASS | 6/6 | 24/24 | pass | `sim_s3q06_fr_anxious-overconfident-procedural-messy-misconception-answer_fisher_2026-06-18T17-08-54.json` | — |
| 2026-06-18T17-11-09 | multi_persona | PASS | 6/6 | 36/36 | pass | `sim_s3q07_fr_anxious-overconfident-procedural-messy-misconception-answer_fisher_2026-06-18T17-11-09.json` | — |
| 2026-06-18T17-13-00 | multi_persona | PASS | 6/6 | 30/30 | pass | `sim_s3q08_fr_anxious-overconfident-procedural-messy-misconception-answer_fisher_2026-06-18T17-13-00.json` | — |
| 2026-06-18T17-15-29 | multi_persona | PASS | 6/6 | 30/30 | pass | `sim_s3q09_fr_anxious-overconfident-procedural-messy-misconception-answer_fisher_2026-06-18T17-15-29.json` | — |
| 2026-06-18T17-17-28 | multi_persona | PASS | 6/6 | 30/30 | pass | `sim_s3q10_fr_anxious-overconfident-procedural-messy-misconception-answer_fisher_2026-06-18T17-17-28.json` | — |
| 2026-06-18T17-19-52 | multi_persona | PASS | 6/6 | 30/30 | pass | `sim_s3q11_fr_anxious-overconfident-procedural-messy-misconception-answer_fisher_2026-06-18T17-19-52.json` | — |
| 2026-06-18T17-22-27 | multi_persona | PASS | 6/6 | 30/30 | pass | `sim_s3q12_fr_anxious-overconfident-procedural-messy-misconception-answer_fisher_2026-06-18T17-22-27.json` | — |
| 2026-06-18T17-25-09 | multi_persona | FAIL | 4/6 | 20/30 | graph_or_flow | `sim_s3q13_fr_anxious-overconfident-procedural-messy-misconception-answer_fisher_2026-06-18T17-25-09.json` | overconfident t1 0/5 fail; answer_fisher t1 0/5 fail |
| 2026-06-18T17-27-28 | multi_persona | PASS | 2/2 | 10/10 | pass | `sim_s3q13_fr_overconfident-answer_fisher_2026-06-18T17-27-28.json` | — |
| 2026-06-18T17-32-34 | multi_persona | PASS | 6/6 | 42/42 | pass | `sim_s3q14_fr_anxious-overconfident-procedural-messy-misconception-answer_fisher_2026-06-18T17-32-34.json` | — |
| 2026-06-18T17-34-49 | multi_persona | PASS | 6/6 | 30/30 | pass | `sim_s3q15_fr_anxious-overconfident-procedural-messy-misconception-answer_fisher_2026-06-18T17-34-49.json` | — |
| 2026-06-18T17-38-30 | multi_persona | PASS | 6/6 | 36/36 | pass | `sim_s3q16_fr_anxious-overconfident-procedural-messy-misconception-answer_fisher_2026-06-18T17-38-30.json` | — |
| 2026-06-18T17-41-49 | multi_persona | PASS | 6/6 | 36/36 | pass | `sim_s3q17_fr_anxious-overconfident-procedural-messy-misconception-answer_fisher_2026-06-18T17-41-49.json` | — |
| 2026-06-18T17-47-08 | multi_persona | PASS | 6/6 | 78/78 | pass | `sim_s3q18_fr_anxious-overconfident-procedural-messy-misconception-answer_fisher_2026-06-18T17-47-08.json` | — |
| 2026-06-18T17-54-01 | multi_persona | PASS | 6/6 | 84/84 | pass | `sim_s3q19_fr_anxious-overconfident-procedural-messy-misconception-answer_fisher_2026-06-18T17-54-01.json` | — |
| 2026-06-18T17-57-51 | multi_persona | PASS | 6/6 | 36/36 | pass | `sim_s3q20_fr_anxious-overconfident-procedural-messy-misconception-answer_fisher_2026-06-18T17-57-51.json` | — |
| 2026-06-18T18-18-37 | multi_persona | PASS | 9/9 | 126/126 | pass | `sim_s3q19_fr_stress_2026-06-18T18-18-37.json` | — |
| 2026-06-18T18-26-11 | multi_persona | FAIL | 6/9 | 119/144 | graph_or_flow | `sim_s3q19_fr_stress_2026-06-18T18-26-11.json` | lazy t1 10/16 fail; challenger t1 10/16 fail; messy t1 3/16 fail |
| 2026-06-18T18-29-03 | multi_persona | PASS | 3/3 | 48/48 | pass | `sim_s3q19_fr_lazy-challenger-messy_2026-06-18T18-29-03.json` | — |
| 2026-06-18T18-48-04 | multi_persona | PASS | 5/5 | 35/35 | pass | `sim_s3q12_fr_lazy-normal-messy-misconception-answer_fisher_2026-06-18T18-48-04.json` | — |
| 2026-06-18T18-58-17 | multi_persona | PASS | 6/6 | 42/42 | pass | `sim_s3q09_fr_normal-anxious-overconfident-messy-misconception-answer_fisher_2026-06-18T18-58-17.json` | — |
| 2026-06-18T19-00-21 | targeted | PASS | 1/1 | 7/7 | pass | `sim_misconception_s3q09_fr_2026-06-18T19-00-21.json` | — |
| 2026-06-18T19-37-14 | multi_persona | PASS | 3/3 | 18/18 | pass | `sim_s4q07_en_all_2026-06-18T19-37-14.json` | — |
| 2026-06-18T20-22-27 | targeted | FAIL | 0/1 | 5/7 | graph_or_flow | `sim_challenger_s4q25_en_2026-06-18T20-22-27.json` | challenger t1 5/7 fail |
| 2026-06-18T20-28-31 | targeted | FAIL | 0/1 | 0/7 | graph_or_flow | `sim_normal_s4q25_en_2026-06-18T20-28-31.json` | normal t1 0/7 fail |
| 2026-06-18T20-38-43 | targeted | FAIL | 0/1 | 2/7 | graph_or_flow | `sim_normal_s3q01_en_2026-06-18T20-38-43.json` | normal t1 2/7 fail |
| 2026-06-18T20-40-44 | targeted | FAIL | 0/1 | 0/4 | graph_or_flow | `sim_normal_s4q03_en_2026-06-18T20-40-44.json` | normal t1 0/4 fail |
| 2026-06-18T20-51-02 | targeted | PASS | 1/1 | 5/5 | pass | `sim_normal_s3q05_en_2026-06-18T20-51-02.json` | — |
| 2026-06-18T20-54-58 | targeted | PASS | 1/1 | 4/4 | pass | `sim_normal_s4q03_en_2026-06-18T20-54-58.json` | — |
| 2026-06-18T20-55-31 | targeted | FAIL | 0/1 | 1/7 | graph_or_flow | `sim_normal_s4q25_en_2026-06-18T20-55-31.json` | normal t1 1/7 fail |
| 2026-06-18T21-00-12 | targeted | PASS | 1/1 | 7/7 | pass | `sim_normal_s3q01_en_2026-06-18T21-00-12.json` | — |
| 2026-06-19T00-11-21 | full_gate | FAIL | 66/81 | 437/519 | graph_or_flow | `sim_batch_sec4_en_2026-06-19T00-11-21.json` | lazy t1 0/6 fail; challenger t1 0/6 fail; normal t1 0/6 fail; lazy t1 6/8 review; lazy t1 0/7 fail; normal t1 5/7 fail; lazy t1 2/8 fail; normal t1 1/8 fail; lazy t1 1/7 fail; lazy t1 0/8 fail; lazy t1 0/5 fail; normal t1 2/5 fail; lazy t1 1/7 fail; challenger t1 1/7 fail; normal t1 1/7 fail |
| 2026-06-19T00-19-50 | multi_persona | PASS | 3/3 | 21/21 | pass | `sim_s4q25_en_all_2026-06-19T00-19-50.json` | — |
| 2026-06-19T00-25-10 | multi_persona | PASS | 3/3 | 18/18 | pass | `sim_s4q07_en_all_2026-06-19T00-25-10.json` | — |
| 2026-06-19T00-39-00 | multi_persona | PASS | 3/3 | 24/24 | pass | `sim_s4q13_en_all_2026-06-19T00-39-00.json` | — |
| 2026-06-19T00-45-45 | multi_persona | FAIL | 1/3 | 12/21 | graph_or_flow | `sim_s4q17_en_all_2026-06-19T00-45-45.json` | challenger t1 0/7 fail; normal t1 5/7 fail |
| 2026-06-19T01-02-40 | multi_persona | FAIL | 2/3 | 18/24 | graph_or_flow | `sim_s4q18_en_all_2026-06-19T01-02-40.json` | lazy t1 2/8 fail |
| 2026-06-19T01-12-58 | multi_persona | PASS | 3/3 | 21/21 | pass | `sim_s4q20_en_all_2026-06-19T01-12-58.json` | — |
| 2026-06-19T01-21-21 | multi_persona | FAIL | 2/3 | 21/24 | graph_or_flow | `sim_s4q21_en_all_2026-06-19T01-21-21.json` | lazy t1 5/8 fail |
| 2026-06-19T01-26-17 | multi_persona | PASS | 3/3 | 15/15 | pass | `sim_s4q22_en_all_2026-06-19T01-26-17.json` | — |
| 2026-06-19T01-32-50 | multi_persona | FAIL | 2/3 | 10/15 | graph_or_flow | `sim_s4q23_en_all_2026-06-19T01-32-50.json` | lazy t1 0/5 fail |
| 2026-06-19T01-48-29 | multi_persona | FAIL | 2/3 | 19/21 | graph_or_flow | `sim_s4q17_en_all_2026-06-19T01-48-29.json` | lazy t1 5/7 fail |
| 2026-06-19T01-52-44 | multi_persona | FAIL | 0/3 | 3/24 | graph_or_flow | `sim_s4q18_en_all_2026-06-19T01-52-44.json` | lazy t1 1/8 fail; challenger t1 1/8 fail; normal t1 1/8 fail |
| 2026-06-19T02-01-17 | multi_persona | PASS | 3/3 | 24/24 | pass | `sim_s4q21_en_all_2026-06-19T02-01-17.json` | — |
| 2026-06-19T02-08-34 | multi_persona | PASS | 3/3 | 15/15 | pass | `sim_s4q23_en_all_2026-06-19T02-08-34.json` | — |
| 2026-06-19T02-17-46 | multi_persona | FAIL | 2/3 | 16/21 | graph_or_flow | `sim_s4q17_en_all_2026-06-19T02-17-46.json` | lazy t1 2/7 fail |
| 2026-06-19T02-34-57 | multi_persona | FAIL | 2/3 | 22/24 | graph_or_flow | `sim_s4q18_en_all_2026-06-19T02-34-57.json` | challenger t1 6/8 review |
| 2026-06-19T02-40-14 | targeted | PASS | 1/1 | 7/7 | pass | `sim_lazy_s4q17_en_2026-06-19T02-40-14.json` | — |
| 2026-06-19T02-44-58 | targeted | FAIL | 0/1 | 1/8 | graph_or_flow | `sim_challenger_s4q18_en_2026-06-19T02-44-58.json` | challenger t1 1/8 fail |
| 2026-06-19T02-51-09 | targeted | PASS | 1/1 | 8/8 | pass | `sim_challenger_s4q18_en_2026-06-19T02-51-09.json` | — |
| 2026-06-19T03-21-48 | multi_persona | FAIL | 6/9 | 57/63 | graph_or_flow | `sim_s4q17_en_stress_2026-06-19T03-21-48.json` | lazy t1 3/7 fail; anxious t1 6/7 review; overconfident t1 6/7 review |
| 2026-06-19T03-39-41 | multi_persona | FAIL | 1/3 | 19/21 | graph_or_flow | `sim_s4q17_en_lazy-anxious-overconfident_2026-06-19T03-39-41.json` | anxious t1 6/7 review; overconfident t1 6/7 review |
| 2026-06-19T03-47-28 | multi_persona | FAIL | 1/2 | 7/14 | graph_or_flow | `sim_s4q17_en_anxious-overconfident_2026-06-19T03-47-28.json` | overconfident t1 0/7 fail |
| 2026-06-19T03-52-02 | targeted | PASS | 1/1 | 7/7 | pass | `sim_overconfident_s4q17_en_2026-06-19T03-52-02.json` | — |
| 2026-06-19T04-20-51 | multi_persona | FAIL | 4/6 | 39/48 | graph_or_flow | `sim_s4q18_en_anxious-overconfident-procedural-messy-misconception-answer_fisher_2026-06-19T04-20-51.json` | anxious t1 1/8 fail; misconception t1 6/8 review |
| 2026-06-19T04-35-40 | multi_persona | FAIL | 1/2 | 13/16 | graph_or_flow | `sim_s4q18_en_anxious-misconception_2026-06-19T04-35-40.json` | misconception t1 5/8 fail |
| 2026-06-19T04-39-46 | targeted | FAIL | 0/1 | 1/8 | graph_or_flow | `sim_misconception_s4q18_en_2026-06-19T04-39-46.json` | misconception t1 1/8 fail |
| 2026-06-19T04-46-37 | targeted | PASS | 1/1 | 8/8 | pass | `sim_misconception_s4q18_en_2026-06-19T04-46-37.json` | — |
| 2026-06-19T04-59-28 | targeted | PASS | 1/1 | 8/8 | pass | `sim_misconception_s4q18_en_2026-06-19T04-59-28.json` | — |
| 2026-06-19T05-05-10 | targeted | FAIL | 0/1 | 6/7 | graph_or_flow | `sim_overconfident_s4q17_fr_2026-06-19T05-05-10.json` | overconfident t1 6/7 review |
| 2026-06-19T05-11-18 | targeted | FAIL | 0/1 | 6/7 | graph_or_flow | `sim_overconfident_s4q17_fr_2026-06-19T05-11-18.json` | overconfident t1 6/7 review |
| 2026-06-19T05-15-13 | targeted | PASS | 1/1 | 7/7 | pass | `sim_overconfident_s4q17_fr_2026-06-19T05-15-13.json` | — |
| 2026-06-19T05-22-11 | targeted | PASS | 1/1 | 8/8 | pass | `sim_misconception_s4q18_fr_2026-06-19T05-22-11.json` | — |
| 2026-06-19T07-49-48 | full_gate | FAIL | 73/81 | 474/519 | graph_or_flow | `sim_batch_sec4_en_2026-06-19T07-49-48.json` | normal t1 4/6 fail; lazy t1 3/7 fail; lazy t1 1/8 fail; lazy t1 0/5 fail; normal t1 2/9 fail; lazy t1 0/7 fail; lazy t1 4/10 fail; lazy t1 0/7 fail |
| 2026-06-19T07-55-51 | targeted | PASS | 1/1 | 6/6 | pass | `sim_normal_s4q06_en_2026-06-19T07-55-51.json` | — |
| 2026-06-19T07-59-33 | targeted | FAIL | 0/1 | 0/0 | student_provider | `sim_lazy_s4q25_en_2026-06-19T07-59-33.json` | lazy t1 -/- fail |
| 2026-06-19T08-08-03 | targeted | PASS | 1/1 | 7/7 | pass | `sim_lazy_s4q25_en_2026-06-19T08-08-03.json` | — |
| 2026-06-19T08-10-13 | targeted | PASS | 1/1 | 7/7 | pass | `sim_lazy_s4q27_en_2026-06-19T08-10-13.json` | — |
| 2026-06-19T08-11-55 | targeted | FAIL | 0/1 | 0/5 | graph_or_flow | `sim_lazy_s4q22_en_2026-06-19T08-11-55.json` | lazy t1 0/5 fail |
| 2026-06-19T08-16-02 | targeted | PASS | 1/1 | 5/5 | pass | `sim_lazy_s4q22_en_2026-06-19T08-16-02.json` | — |
| 2026-06-19T08-18-55 | targeted | FAIL | 0/1 | 4/7 | graph_or_flow | `sim_lazy_s4q17_en_2026-06-19T08-18-55.json` | lazy t1 4/7 fail |
| 2026-06-19T08-23-41 | targeted | PASS | 1/1 | 7/7 | pass | `sim_lazy_s4q17_en_2026-06-19T08-23-41.json` | — |
| 2026-06-19T08-28-01 | targeted | PASS | 1/1 | 9/9 | pass | `sim_normal_s4q24_en_2026-06-19T08-28-01.json` | — |
| 2026-06-19T08-31-31 | targeted | PASS | 1/1 | 10/10 | pass | `sim_lazy_s4q26_en_2026-06-19T08-31-31.json` | — |
| 2026-06-19T08-34-04 | targeted | FAIL | 0/1 | 1/8 | graph_or_flow | `sim_lazy_s4q18_en_2026-06-19T08-34-04.json` | lazy t1 1/8 fail |
| 2026-06-19T08-38-58 | targeted | PASS | 1/1 | 8/8 | pass | `sim_lazy_s4q18_en_2026-06-19T08-38-58.json` | — |
| 2026-06-19T08-44-01 | multi_persona | PASS | 3/3 | 18/18 | pass | `sim_s4q06_en_all_2026-06-19T08-44-01.json` | — |
| 2026-06-19T08-53-16 | multi_persona | PASS | 3/3 | 21/21 | pass | `sim_s4q17_en_all_2026-06-19T08-53-16.json` | — |
| 2026-06-19T09-00-29 | multi_persona | FAIL | 1/3 | 11/24 | graph_or_flow | `sim_s4q18_en_all_2026-06-19T09-00-29.json` | lazy t1 1/8 fail; normal t1 2/8 fail |
| 2026-06-19T09-11-17 | multi_persona | FAIL | 2/3 | 17/24 | graph_or_flow | `sim_s4q18_en_all_2026-06-19T09-11-17.json` | normal t1 1/8 fail |
| 2026-06-19T09-17-13 | targeted | PASS | 1/1 | 8/8 | pass | `sim_normal_s4q18_en_2026-06-19T09-17-13.json` | — |
| 2026-06-19T09-29-20 | multi_persona | PASS | 3/3 | 24/24 | pass | `sim_s4q18_en_all_2026-06-19T09-29-20.json` | — |
| 2026-06-19T09-33-39 | multi_persona | PASS | 3/3 | 15/15 | pass | `sim_s4q22_en_all_2026-06-19T09-33-39.json` | — |
| 2026-06-19T09-41-58 | multi_persona | PASS | 3/3 | 27/27 | pass | `sim_s4q24_en_all_2026-06-19T09-41-58.json` | — |
| 2026-06-19T09-48-15 | multi_persona | PASS | 3/3 | 21/21 | pass | `sim_s4q25_en_all_2026-06-19T09-48-15.json` | — |
| 2026-06-19T09-57-42 | multi_persona | PASS | 3/3 | 30/30 | pass | `sim_s4q26_en_all_2026-06-19T09-57-42.json` | — |
| 2026-06-19T10-01-26 | multi_persona | PASS | 3/3 | 21/21 | pass | `sim_s4q27_en_all_2026-06-19T10-01-26.json` | — |
| 2026-06-19T11-34-17 | targeted | FAIL | 0/1 | 6/7 | graph_or_flow | `sim_normal_s4q17_en_2026-06-19T11-34-17.json` | normal t1 6/7 review |
| 2026-06-19T11-41-58 | targeted | PASS | 1/1 | 7/7 | pass | `sim_normal_s4q17_en_2026-06-19T11-41-58.json` | — |
| 2026-06-19T11-52-44 | multi_persona | FAIL | 2/3 | 20/21 | graph_or_flow | `sim_s4q17_en_all_2026-06-19T11-52-44.json` | lazy t1 6/7 review |
| 2026-06-19T11-58-16 | targeted | FAIL | 0/1 | 5/7 | graph_or_flow | `sim_lazy_s4q17_en_2026-06-19T11-58-16.json` | lazy t1 5/7 fail |
| 2026-06-19T12-05-29 | targeted | PASS | 1/1 | 7/7 | pass | `sim_lazy_s4q17_en_2026-06-19T12-05-29.json` | — |
| 2026-06-19T12-15-28 | multi_persona | FAIL | 1/3 | 15/21 | graph_or_flow | `sim_s4q17_en_all_2026-06-19T12-15-28.json` | lazy t1 4/7 fail; normal t1 4/7 fail |
| 2026-06-19T12-22-30 | targeted | FAIL | 0/1 | 3/7 | graph_or_flow | `sim_lazy_s4q17_en_2026-06-19T12-22-30.json` | lazy t1 3/7 fail |
| 2026-06-19T12-28-19 | targeted | PASS | 1/1 | 7/7 | pass | `sim_lazy_s4q17_en_2026-06-19T12-28-19.json` | — |
| 2026-06-19T12-32-31 | targeted | PASS | 1/1 | 7/7 | pass | `sim_normal_s4q17_en_2026-06-19T12-32-31.json` | — |
| 2026-06-19T12-42-57 | multi_persona | FAIL | 2/3 | 17/21 | graph_or_flow | `sim_s4q17_en_all_2026-06-19T12-42-57.json` | lazy t1 3/7 fail |
| 2026-06-19T12-47-19 | targeted | FAIL | 0/1 | 3/7 | graph_or_flow | `sim_lazy_s4q17_en_2026-06-19T12-47-19.json` | lazy t1 3/7 fail |
| 2026-06-19T12-53-03 | targeted | FAIL | 0/1 | 3/7 | graph_or_flow | `sim_lazy_s4q17_en_2026-06-19T12-53-03.json` | lazy t1 3/7 fail |
| 2026-06-19T13-02-03 | targeted | PASS | 1/1 | 8/8 | pass | `sim_lazy_s4q17_en_2026-06-19T13-02-03.json` | — |
| 2026-06-19T13-09-07 | multi_persona | FAIL | 1/2 | 11/16 | graph_or_flow | `sim_s4q17_en_challenger-normal_2026-06-19T13-09-07.json` | normal t1 3/8 fail |
| 2026-06-19T13-14-29 | targeted | PASS | 1/1 | 8/8 | pass | `sim_normal_s4q17_en_2026-06-19T13-14-29.json` | — |
| 2026-06-19T13-21-16 | multi_persona | PASS | 3/3 | 15/15 | pass | `sim_s3q05_en_all_2026-06-19T13-21-16.json` | — |
| 2026-06-19T13-49-49 | targeted | PASS | 1/1 | 7/7 | pass | `sim_challenger_s4q05_en_2026-06-19T13-49-49.json` | — |
| 2026-06-19T13-53-33 | targeted | PASS | 1/1 | 7/7 | pass | `sim_challenger_s4q05_en_2026-06-19T13-53-33.json` | — |
| 2026-06-19T16-01-07 | targeted | FAIL | 0/1 | 0/0 | student_provider | `sim_lazy_s4q18_en_2026-06-19T16-01-07.json` | lazy t1 -/- fail |
| 2026-06-19T16-03-28 | targeted | FAIL | 0/1 | 2/8 | graph_or_flow | `sim_lazy_s4q18_en_2026-06-19T16-03-28.json` | lazy t1 2/8 fail |
| 2026-06-19T16-06-33 | targeted | FAIL | 0/1 | 1/8 | graph_or_flow | `sim_lazy_s4q18_en_2026-06-19T16-06-33.json` | lazy t1 1/8 fail |
| 2026-06-19T16-12-35 | targeted | PASS | 1/1 | 8/8 | pass | `sim_lazy_s4q18_en_2026-06-19T16-12-35.json` | — |
| 2026-06-19T16-25-11 | multi_persona | FAIL | 1/2 | 14/16 | graph_or_flow | `sim_s4q18_en_challenger-normal_2026-06-19T16-25-11.json` | normal t1 6/8 review |
| 2026-06-19T16-35-00 | targeted | FAIL | 0/1 | 5/9 | graph_or_flow | `sim_normal_s4q18_en_2026-06-19T16-35-00.json` | normal t1 5/9 fail |
| 2026-06-19T16-44-24 | targeted | PASS | 1/1 | 9/9 | pass | `sim_normal_s4q18_en_2026-06-19T16-44-24.json` | — |
| 2026-06-19T16-52-56 | multi_persona | FAIL | 0/2 | 5/18 | graph_or_flow | `sim_s4q18_en_lazy-challenger_2026-06-19T16-52-56.json` | lazy t1 3/9 fail; challenger t1 2/9 fail |
| 2026-06-19T17-04-20 | targeted | FAIL | 0/1 | 0/9 | graph_or_flow | `sim_lazy_s4q18_en_2026-06-19T17-04-20.json` | lazy t1 0/9 fail |
| 2026-06-19T17-12-36 | targeted | FAIL | 0/1 | 4/9 | graph_or_flow | `sim_lazy_s4q18_en_2026-06-19T17-12-36.json` | lazy t1 4/9 fail |
| 2026-06-19T17-21-01 | targeted | PASS | 1/1 | 9/9 | pass | `sim_lazy_s4q18_en_2026-06-19T17-21-01.json` | — |
| 2026-06-19T17-31-51 | targeted | PASS | 1/1 | 9/9 | pass | `sim_challenger_s4q18_en_2026-06-19T17-31-51.json` | — |
| 2026-06-19T17-38-46 | targeted | FAIL | 0/1 | 1/5 | graph_or_flow | `sim_lazy_s4q22_en_2026-06-19T17-38-46.json` | lazy t1 1/5 fail |
| 2026-06-19T17-41-12 | targeted | PASS | 1/1 | 5/5 | pass | `sim_lazy_s4q22_en_2026-06-19T17-41-12.json` | — |
| 2026-06-19T17-43-22 | targeted | PASS | 1/1 | 7/7 | pass | `sim_lazy_s4q25_en_2026-06-19T17-43-22.json` | — |
| 2026-06-19T17-45-17 | targeted | PASS | 1/1 | 7/7 | pass | `sim_lazy_s4q27_en_2026-06-19T17-45-17.json` | — |
| 2026-06-19T17-48-26 | targeted | PASS | 1/1 | 10/10 | pass | `sim_lazy_s4q26_en_2026-06-19T17-48-26.json` | — |
| 2026-06-19T17-51-12 | targeted | PASS | 1/1 | 9/9 | pass | `sim_normal_s4q24_en_2026-06-19T17-51-12.json` | — |
| 2026-06-19T17-52-41 | targeted | PASS | 1/1 | 6/6 | pass | `sim_normal_s4q06_en_2026-06-19T17-52-41.json` | — |
| 2026-06-19T17-56-51 | targeted | PASS | 1/1 | 8/8 | pass | `sim_lazy_s4q17_en_2026-06-19T17-56-51.json` | — |
| 2026-06-19T18-22-55 | targeted | PASS | 1/1 | 4/4 | pass | `sim_lazy_s4q08_en_2026-06-19T18-22-55.json` | — |
| 2026-06-19T18-27-58 | targeted | PASS | 1/1 | 4/4 | pass | `sim_lazy_s4q03_en_2026-06-19T18-27-58.json` | — |
| 2026-06-19T18-37-20 | multi_persona | PASS | 2/2 | 10/10 | pass | `sim_s4q23_en_normal-lazy_2026-06-19T18-37-20.json` | — |
| 2026-06-19T18-45-52 | multi_persona | PASS | 2/2 | 10/10 | pass | `sim_s4q23_en_normal-lazy_2026-06-19T18-45-52.json` | — |
| 2026-06-19T18-49-23 | targeted | PASS | 1/1 | 5/5 | pass | `sim_normal_s4q23_en_2026-06-19T18-49-23.json` | — |
| 2026-06-19T18-54-56 | targeted | PASS | 1/1 | 5/5 | pass | `sim_normal_s4q23_en_2026-06-19T18-54-56.json` | — |
| 2026-06-19T18-58-24 | targeted | PASS | 1/1 | 5/5 | pass | `sim_normal_s4q23_en_2026-06-19T18-58-24.json` | — |
| 2026-06-19T19-01-49 | targeted | PASS | 1/1 | 5/5 | pass | `sim_normal_s4q23_en_2026-06-19T19-01-49.json` | — |
| 2026-06-19T19-04-36 | targeted | PASS | 1/1 | 5/5 | pass | `sim_normal_s4q23_en_2026-06-19T19-04-36.json` | — |
| 2026-06-19T19-09-33 | targeted | PASS | 1/1 | 5/5 | pass | `sim_normal_s4q23_en_2026-06-19T19-09-33.json` | — |
| 2026-06-19T19-12-55 | targeted | PASS | 1/1 | 5/5 | pass | `sim_normal_s4q23_en_2026-06-19T19-12-55.json` | — |
| 2026-06-19T19-21-09 | targeted | PASS | 1/1 | 5/5 | pass | `sim_normal_s4q23_en_2026-06-19T19-21-09.json` | — |
| 2026-06-19T22-08-11 | multi_persona | PASS | 3/3 | 15/15 | pass | `sim_s4q23_en_all_2026-06-19T22-08-11.json` | — |
| 2026-06-20T02-37-21 | full_gate | FAIL | 74/81 | 503/525 | graph_or_flow | `sim_batch_sec4_en_2026-06-20T02-37-21.json` | lazy t1 2/6 fail; challenger t1 5/6 review; lazy t1 3/8 fail; challenger t1 6/8 review; lazy t1 2/9 fail; challenger t1 7/9 review; normal t1 4/5 review |
| 2026-06-20T03-13-41 | targeted | PASS | 1/1 | 6/6 | pass | `sim_lazy_s4q07_en_2026-06-20T03-13-41.json` | — |
| 2026-06-20T03-14-52 | targeted | PASS | 1/1 | 6/6 | pass | `sim_challenger_s4q12_en_2026-06-20T03-14-52.json` | — |
| 2026-06-20T03-25-57 | multi_persona | FAIL | 1/2 | 14/16 | graph_or_flow | `sim_s4q17_en_lazy-challenger_2026-06-20T03-25-57.json` | challenger t1 6/8 review |
| 2026-06-20T03-35-14 | targeted | FAIL | 0/1 | 6/8 | graph_or_flow | `sim_challenger_s4q17_en_2026-06-20T03-35-14.json` | challenger t1 6/8 review |
| 2026-06-20T03-41-08 | targeted | PASS | 1/1 | 8/8 | pass | `sim_challenger_s4q17_en_2026-06-20T03-41-08.json` | — |
| 2026-06-20T03-49-45 | multi_persona | FAIL | 1/2 | 11/18 | graph_or_flow | `sim_s4q18_en_lazy-challenger_2026-06-20T03-49-45.json` | lazy t1 2/9 fail |
| 2026-06-20T03-59-55 | targeted | FAIL | 0/1 | 5/9 | graph_or_flow | `sim_lazy_s4q18_en_2026-06-20T03-59-55.json` | lazy t1 5/9 fail |
| 2026-06-20T04-06-57 | targeted | FAIL | 0/1 | 4/9 | graph_or_flow | `sim_lazy_s4q18_en_2026-06-20T04-06-57.json` | lazy t1 4/9 fail |
| 2026-06-20T04-16-13 | targeted | FAIL | 0/1 | 6/9 | graph_or_flow | `sim_lazy_s4q18_en_2026-06-20T04-16-13.json` | lazy t1 6/9 fail |
| 2026-06-20T04-26-38 | targeted | FAIL | 0/1 | 4/9 | graph_or_flow | `sim_lazy_s4q18_en_2026-06-20T04-26-38.json` | lazy t1 4/9 fail |
| 2026-06-20T04-28-54 | targeted | PASS | 1/1 | 5/5 | pass | `sim_normal_s4q23_en_2026-06-20T04-28-54.json` | — |
| 2026-06-20T05-14-26 | targeted | FAIL | 0/1 | 8/9 | graph_or_flow | `sim_lazy_s4q18_en_2026-06-20T05-14-26.json` | lazy t1 8/9 review |
| 2026-06-20T05-26-31 | targeted | FAIL | 0/1 | 4/9 | graph_or_flow | `sim_lazy_s4q18_en_2026-06-20T05-26-31.json` | lazy t1 4/9 fail |
| 2026-06-20T05-50-25 | targeted | FAIL | 0/1 | 1/9 | graph_or_flow | `sim_lazy_s4q18_en_2026-06-20T05-50-25.json` | lazy t1 1/9 fail |
| 2026-06-20T06-12-59 | targeted | PASS | 1/1 | 9/9 | pass | `sim_lazy_s4q18_en_2026-06-20T06-12-59.json` | — |
| 2026-06-20T09-53-32 | full_gate | FAIL | 78/81 | 514/525 | graph_or_flow | `sim_batch_sec4_en_2026-06-20T09-53-32.json` | challenger t1 6/6 fail; normal t1 3/8 fail; challenger t1 6/9 fail; normal t1 6/9 fail |
| 2026-06-20T15-09-26 | targeted | PASS | 1/1 | 8/8 | pass | `sim_normal_s4q17_en_2026-06-20T15-09-26.json` | — |
| 2026-06-20T15-17-57 | targeted | PASS | 1/1 | 9/9 | pass | `sim_challenger_s4q18_en_2026-06-20T15-17-57.json` | — |
| 2026-06-20T15-27-52 | targeted | PASS | 1/1 | 9/9 | pass | `sim_normal_s4q18_en_2026-06-20T15-27-52.json` | — |
| 2026-06-20T16-45-00 | targeted | PASS | 1/1 | 8/8 | pass | `sim_normal_s4q17_en_2026-06-20T16-45-00.json` | — |
| 2026-06-20T19-47-47 | full_gate | FAIL | 77/81 | 518/525 | graph_or_flow | `sim_batch_sec4_en_2026-06-20T19-47-47.json` | normal t1 5/8 fail; challenger t1 7/9 review; challenger t1 4/5 review; normal t1 4/5 review |
| 2026-06-20T19-58-23 | targeted | PASS | 1/1 | 8/8 | pass | `sim_normal_s4q17_en_2026-06-20T19-58-23.json` | — |
| 2026-06-20T20-04-38 | targeted | PASS | 1/1 | 9/9 | pass | `sim_challenger_s4q18_en_2026-06-20T20-04-38.json` | — |
| 2026-06-20T20-19-17 | multi_persona | PASS | 2/2 | 10/10 | pass | `sim_s4q23_en_challenger-normal_2026-06-20T20-19-17.json` | — |
| 2026-06-21T05-48-24 | targeted | PASS | 1/1 | 5/5 | pass | `sim_normal_s4q23_en_2026-06-21T05-48-24.json` | — |
| 2026-06-21T08-55-32 | full_gate | FAIL | 77/81 | 511/525 | graph_or_flow | `sim_batch_sec4_en_2026-06-21T08-55-32.json` | lazy t1 6/8 review; normal t1 2/8 fail; normal t1 4/7 fail; normal t1 6/9 fail |
| 2026-06-21T09-15-33 | multi_persona | FAIL | 1/2 | 12/16 | graph_or_flow | `sim_s4q17_en_lazy-normal_2026-06-21T09-15-33.json` | normal t1 4/8 fail |
| 2026-06-21T09-22-43 | targeted | PASS | 1/1 | 8/8 | pass | `sim_normal_s4q17_en_2026-06-21T09-22-43.json` | — |
| 2026-06-21T09-26-07 | targeted | PASS | 1/1 | 7/7 | pass | `sim_normal_s4q19_en_2026-06-21T09-26-07.json` | — |
| 2026-06-21T09-28-33 | targeted | PASS | 1/1 | 9/9 | pass | `sim_normal_s4q24_en_2026-06-21T09-28-33.json` | — |
| 2026-06-21T18-03-34 | targeted | PASS | 1/1 | 5/5 | pass | `sim_normal_s3q05_en_2026-06-21T18-03-34.json` | — |
| 2026-06-21T21-51-36 | full_gate | FAIL | 79/81 | 521/525 | graph_or_flow | `sim_batch_sec4_en_2026-06-21T21-51-36.json` | lazy t1 3/6 fail; challenger t1 8/9 review |
| 2026-06-21T21-55-44 | targeted | PASS | 1/1 | 6/6 | pass | `sim_lazy_s4q06_en_2026-06-21T21-55-44.json` | — |
| 2026-06-21T22-00-55 | targeted | FAIL | 0/1 | 3/9 | graph_or_flow | `sim_challenger_s4q18_en_2026-06-21T22-00-55.json` | challenger t1 3/9 fail |
| 2026-06-21T23-37-12 | targeted | PASS | 1/1 | 9/9 | pass | `sim_challenger_s4q18_en_2026-06-21T23-37-12.json` | — |
| 2026-06-21T23-51-05 | targeted | PASS | 1/1 | 9/9 | pass | `sim_challenger_s4q18_en_2026-06-21T23-51-05.json` | — |
| 2026-06-22T03-24-56 | full_gate | FAIL | 80/81 | 522/525 | graph_or_flow | `sim_batch_sec4_en_2026-06-22T03-24-56.json` | lazy t1 6/9 fail |
| 2026-06-22T03-34-14 | targeted | FAIL | 0/1 | 5/9 | graph_or_flow | `sim_lazy_s4q24_en_2026-06-22T03-34-14.json` | lazy t1 5/9 fail |
| 2026-06-22T03-40-50 | targeted | PASS | 1/1 | 9/9 | pass | `sim_lazy_s4q24_en_2026-06-22T03-40-50.json` | — |
| 2026-06-22T03-48-53 | targeted | FAIL | 0/1 | 6/9 | graph_or_flow | `sim_lazy_s4q24_en_2026-06-22T03-48-53.json` | lazy t1 6/9 fail |
| 2026-06-22T03-52-35 | targeted | PASS | 1/1 | 9/9 | pass | `sim_lazy_s4q24_en_2026-06-22T03-52-35.json` | — |
| 2026-06-22T06-32-58 | full_gate | FAIL | 76/81 | 506/525 | graph_or_flow | `sim_batch_sec4_en_2026-06-22T06-32-58.json` | normal t1 5/7 fail; normal t1 3/8 fail; lazy t1 3/9 fail; lazy t1 6/9 fail; challenger t1 6/9 fail |
| 2026-06-22T06-39-31 | targeted | PASS | 1/1 | 7/7 | pass | `sim_normal_s4q05_en_2026-06-22T06-39-31.json` | — |
| 2026-06-22T06-42-39 | targeted | PASS | 1/1 | 8/8 | pass | `sim_normal_s4q17_en_2026-06-22T06-42-39.json` | — |
| 2026-06-22T06-49-22 | targeted | PASS | 1/1 | 9/9 | pass | `sim_lazy_s4q18_en_2026-06-22T06-49-22.json` | — |
| 2026-06-22T06-55-18 | multi_persona | PASS | 2/2 | 18/18 | pass | `sim_s4q24_en_lazy-challenger_2026-06-22T06-55-18.json` | — |
| 2026-06-22T13-50-59 | full_gate | FAIL | 79/81 | 517/525 | graph_or_flow | `sim_batch_sec4_en_2026-06-22T13-50-59.json` | lazy t1 6/8 review; lazy t1 3/9 fail |
| 2026-06-22T14-01-19 | targeted | PASS | 1/1 | 8/8 | pass | `sim_lazy_s4q17_en_2026-06-22T14-01-19.json` | — |
| 2026-06-22T14-09-16 | targeted | PASS | 1/1 | 9/9 | pass | `sim_lazy_s4q18_en_2026-06-22T14-09-16.json` | — |
| 2026-06-22T14-42-02 | hammer | FAIL | 3/5 | 31/40 | graph_or_flow | `sim_s4q17_en_lazy_x5_2026-06-22T14-42-02.json` | lazy t1 3/8 fail; lazy t4 4/8 fail |
| 2026-06-22T15-01-28 | hammer | FAIL | 3/5 | 28/40 | graph_or_flow | `sim_s4q17_en_lazy_x5_2026-06-22T15-01-28.json` | lazy t1 1/8 fail; lazy t2 3/8 fail |
| 2026-06-22T15-16-38 | hammer | FAIL | 0/5 | 15/40 | graph_or_flow | `sim_s4q17_en_lazy_x5_2026-06-22T15-16-38.json` | lazy t1 3/8 fail; lazy t2 3/8 fail; lazy t3 3/8 fail; lazy t4 3/8 fail; lazy t5 3/8 fail |
| 2026-06-22T15-48-14 | hammer | FAIL | 4/5 | 40/45 | graph_or_flow | `sim_s4q17_en_lazy_x5_2026-06-22T15-48-14.json` | lazy t4 4/9 fail |
| 2026-06-22T16-04-58 | hammer | FAIL | 3/5 | 30/36 | graph_or_flow, student_provider | `sim_s4q17_en_lazy_x5_2026-06-22T16-04-58.json` | lazy t1 3/9 fail; lazy t4 -/- fail |
| 2026-06-22T16-47-51 | hammer | PASS | 5/5 | 45/45 | pass | `sim_s4q17_en_lazy_x5_2026-06-22T16-47-51.json` | — |
| 2026-06-22T17-11-49 | hammer | PASS | 5/5 | 45/45 | pass | `sim_s4q17_en_lazy_x5_2026-06-22T17-11-49.json` | — |
| 2026-06-22T18-03-57 | hammer | FAIL | 4/5 | 36/36 | student_provider | `sim_s4q18_en_lazy_x5_2026-06-22T18-03-57.json` | lazy t5 -/- fail |
| 2026-06-22T18-17-51 | targeted | PASS | 1/1 | 9/9 | pass | `sim_lazy_s4q18_en_2026-06-22T18-17-51.json` | — |
| 2026-06-22T21-26-48 | full_gate | FAIL | 78/81 | 516/528 | graph_or_flow | `sim_batch_sec4_en_2026-06-22T21-26-48.json` | challenger t1 2/7 fail; challenger t1 7/9 review; normal t1 5/10 fail |
| 2026-06-22T21-49-59 | targeted | PASS | 1/1 | 9/9 | pass | `sim_challenger_s4q24_en_2026-06-22T21-49-59.json` | — |
| 2026-06-22T21-52-18 | targeted | PASS | 1/1 | 10/10 | pass | `sim_normal_s4q26_en_2026-06-22T21-52-18.json` | — |
| 2026-06-22T21-53-30 | targeted | PASS | 1/1 | 7/7 | pass | `sim_challenger_s4q19_en_2026-06-22T21-53-30.json` | — |
| 2026-06-22T23-55-03 | hammer | FAIL | 4/5 | 30/35 | graph_or_flow | `sim_s4q19_en_challenger_x5_2026-06-22T23-55-03.json` | challenger t1 2/7 fail |
| 2026-06-23T00-08-42 | hammer | FAIL | 4/5 | 43/45 | graph_or_flow | `sim_s4q24_en_challenger_x5_2026-06-23T00-08-42.json` | challenger t3 7/9 review |
| 2026-06-23T00-25-20 | hammer | PASS | 5/5 | 50/50 | pass | `sim_s4q26_en_normal_x5_2026-06-23T00-25-20.json` | — |
| 2026-06-23T00-43-03 | hammer | PASS | 5/5 | 45/45 | pass | `sim_s4q17_en_lazy_x5_2026-06-23T00-43-03.json` | — |
| 2026-06-23T01-40-07 | hammer | PASS | 5/5 | 45/45 | pass | `sim_s4q18_en_lazy_x5_2026-06-23T01-40-07.json` | — |
| 2026-06-23T01-58-16 | hammer | FAIL | 4/5 | 40/45 | graph_or_flow | `sim_s4q24_en_lazy_x5_2026-06-23T01-58-16.json` | lazy t4 4/9 fail |
| 2026-06-23T03-00-16 | hammer | PASS | 5/5 | 35/35 | pass | `sim_s4q19_en_challenger_x5_2026-06-23T03-00-16.json` | — |
| 2026-06-23T03-13-02 | hammer | FAIL | 4/5 | 42/45 | graph_or_flow | `sim_s4q24_en_challenger_x5_2026-06-23T03-13-02.json` | challenger t1 6/9 fail |
| 2026-06-23T03-27-10 | hammer | PASS | 5/5 | 45/45 | pass | `sim_s4q24_en_lazy_x5_2026-06-23T03-27-10.json` | — |
| 2026-06-23T13-09-15 | hammer | PASS | 5/5 | 45/45 | pass | `sim_s4q24_en_challenger_x5_2026-06-23T13-09-15.json` | — |
| 2026-06-23T13-19-34 | hammer | PASS | 5/5 | 35/35 | pass | `sim_s4q19_en_challenger_x5_2026-06-23T13-19-34.json` | — |
| 2026-06-23T13-30-56 | hammer | PASS | 5/5 | 45/45 | pass | `sim_s4q24_en_challenger_x5_2026-06-23T13-30-56.json` | — |
| 2026-06-23T13-43-11 | hammer | PASS | 5/5 | 50/50 | pass | `sim_s4q26_en_normal_x5_2026-06-23T13-43-11.json` | — |
| 2026-06-23T13-55-24 | hammer | FAIL | 4/5 | 37/45 | graph_or_flow | `sim_s4q17_en_lazy_x5_2026-06-23T13-55-24.json` | lazy t3 1/9 fail |
| 2026-06-23T14-48-38 | hammer | PASS | 5/5 | 45/45 | pass | `sim_s4q18_en_lazy_x5_2026-06-23T14-48-38.json` | — |
| 2026-06-23T15-04-29 | hammer | PASS | 5/5 | 45/45 | pass | `sim_s4q24_en_lazy_x5_2026-06-23T15-04-29.json` | — |
| 2026-06-23T15-27-26 | hammer | PASS | 5/5 | 45/45 | pass | `sim_s4q17_en_lazy_x5_2026-06-23T15-27-26.json` | — |
| 2026-06-23T19-10-15 | targeted | FAIL | 0/1 | 0/0 | runtime | `sim_lazy_s3q01_en_2026-06-23T19-10-15.json` | lazy t1 -/- fail |
| 2026-06-23T19-30-54 | targeted | PASS | 1/1 | 7/7 | pass | `sim_challenger_s4q19_en_2026-06-23T19-30-54.json` | — |
| 2026-06-23T19-33-42 | targeted | PASS | 1/1 | 9/9 | pass | `sim_challenger_s4q24_en_2026-06-23T19-33-42.json` | — |
| 2026-06-23T19-36-21 | targeted | PASS | 1/1 | 10/10 | pass | `sim_normal_s4q26_en_2026-06-23T19-36-21.json` | — |
| 2026-06-23T19-51-16 | hammer | FAIL | 4/5 | 44/50 | graph_or_flow | `sim_s4q26_en_normal_x5_2026-06-23T19-51-16.json` | normal t4 4/10 fail |
| 2026-06-23T20-06-54 | hammer | PASS | 5/5 | 50/50 | pass | `sim_s4q26_en_normal_x5_2026-06-23T20-06-54.json` | — |
| 2026-06-23T20-29-21 | hammer | PASS | 5/5 | 35/35 | pass | `sim_s4q19_en_challenger_x5_2026-06-23T20-29-21.json` | — |
| 2026-06-23T20-40-20 | hammer | PASS | 5/5 | 45/45 | pass | `sim_s4q24_en_challenger_x5_2026-06-23T20-40-20.json` | — |
| 2026-06-23T20-45-20 | multi_persona | FAIL | 1/2 | 14/20 | graph_or_flow | `sim_s4q26_en_lazy-challenger_2026-06-23T20-45-20.json` | lazy t1 4/10 fail |
| 2026-06-23T21-00-58 | hammer | PASS | 5/5 | 50/50 | pass | `sim_s4q26_en_lazy_x5_2026-06-23T21-00-58.json` | — |
| 2026-06-23T21-22-28 | hammer | FAIL | 4/5 | 44/50 | student_persona_drift | `sim_s4q26_en_lazy_x5_2026-06-23T21-22-28.json` | lazy t3 4/10 fail |
| 2026-06-23T21-53-36 | hammer | PASS | 5/5 | 50/50 | pass | `sim_s4q26_en_lazy_x5_2026-06-23T21-53-36.json` | — |
| 2026-06-24T00-43-18 | full_gate | FAIL | 79/81 | 520/528 | graph_or_flow | `sim_batch_sec4_en_2026-06-24T00-43-18.json` | lazy t1 4/7 fail; normal t1 3/8 fail |
| 2026-06-24T00-47-08 | targeted | PASS | 1/1 | 7/7 | pass | `sim_lazy_s4q05_en_2026-06-24T00-47-08.json` | — |
| 2026-06-24T00-48-39 | targeted | PASS | 1/1 | 8/8 | pass | `sim_normal_s4q21_en_2026-06-24T00-48-39.json` | — |

### Commands (unique)

- `node student-engine/run.js --batch sec3 --locale en --provider deepseek --save --quiet` → latest `sim_batch_sec3_en_stress_2026-06-18T15-10-43.json` (FAIL)
- `node student-engine/run.js -p lazy -q s3q14 --locale en --provider deepseek --save --quiet` → latest `sim_s3q14_en_all_2026-06-18T05-20-11.json` (PASS)
- `node student-engine/run.js -p lazy -q s3q17 --locale en --provider deepseek --save --quiet` → latest `sim_s3q17_en_all_2026-06-18T05-54-57.json` (PASS)
- `node student-engine/run.js -p lazy -q s3q16 --locale en --provider deepseek --save --quiet` → latest `sim_lazy_s3q16_en_2026-06-18T15-18-26.json` (PASS)
- `node student-engine/run.js -p lazy -q s3q07 --locale en --provider deepseek --save --quiet` → latest `sim_s3q07_en_all_2026-06-18T07-14-18.json` (PASS)
- `node student-engine/run.js -p lazy -q s3q19 --locale en --provider deepseek --save --quiet` → latest `sim_s3q19_en_all_2026-06-18T07-17-42.json` (PASS)
- `node student-engine/run.js -p lazy -q s3q02 --locale en --provider deepseek --save --quiet` → latest `sim_s3q02_en_all_2026-06-18T05-53-30.json` (FAIL)
- `node student-engine/run.js -p lazy -q s3q01 --locale en --provider deepseek --save --quiet` → latest `sim_lazy_s3q01_en_2026-06-23T19-10-15.json` (FAIL)
- `node student-engine/run.js -p lazy -q s3q08 --locale en --provider deepseek --save --quiet` → latest `sim_s3q08_en_all_2026-06-18T03-30-40.json` (PASS)
- `node student-engine/run.js -p lazy -q s3q03 --locale en --provider deepseek --save --quiet` → latest `sim_s3q03_en_all_2026-06-18T03-27-58.json` (PASS)
- `node student-engine/run.js -p lazy -q s3q06 --locale en --provider deepseek --save --quiet` → latest `sim_s3q06_en_all_2026-06-18T03-28-52.json` (PASS)
- `node student-engine/run.js -p lazy -q s3q13 --locale en --provider deepseek --save --quiet` → latest `sim_s3q13_en_all_2026-06-18T03-31-48.json` (PASS)
- `node student-engine/run.js -p lazy -q s3q11 --locale en --provider deepseek --save --quiet` → latest `sim_s3q11_en_all_2026-06-18T04-09-08.json` (PASS)
- `node student-engine/run.js -p lazy -q s3q18 --locale en --provider deepseek --save --quiet` → latest `sim_lazy_s3q18_en_2026-06-18T15-18-34.json` (PASS)
- `node student-engine/run.js -p lazy,challenger,normal -q s3q05 --locale en --provider deepseek --save --quiet` → latest `sim_s3q05_en_all_2026-06-19T13-21-16.json` (PASS)
- `node student-engine/run.js -p anxious,normal -q s3q05 --locale en --provider deepseek --save --quiet --trials 2` → latest `sim_s3q05_en_anxious-normal_x2_2026-06-18T11-44-01.json` (FAIL)
- `node student-engine/run.js -p messy,misconception,answer_fisher -q s3q05 --locale en --provider deepseek --save --quiet` → latest `sim_s3q05_en_failure_2026-06-18T12-09-33.json` (FAIL)
- `node student-engine/run.js -p lazy -q s3q04 --locale en --provider deepseek --save --quiet` → latest `sim_lazy_s3q04_en_2026-06-18T12-54-16.json` (PASS)
- `node student-engine/run.js -p normal -q s3q10 --locale en --provider deepseek --save --quiet` → latest `sim_normal_s3q10_en_2026-06-18T12-54-47.json` (PASS)
- `node student-engine/run.js -p answer_fisher -q s3q18 --locale en --provider deepseek --save --quiet` → latest `sim_answer_fisher_s3q18_en_2026-06-18T12-55-50.json` (PASS)
- `node student-engine/run.js -p anxious,answer_fisher -q s3q19 --locale en --provider deepseek --save --quiet` → latest `sim_s3q19_en_anxious-answer_fisher_2026-06-18T12-57-53.json` (FAIL)
- `node student-engine/run.js -p answer_fisher -q s3q19 --locale en --provider deepseek --save --quiet` → latest `sim_answer_fisher_s3q19_en_2026-06-18T13-01-19.json` (PASS)
- `node student-engine/run.js -p lazy,challenger,normal,anxious,overconfident,procedural,messy,misconception,answer_fisher -q s3q19 --locale en --provider deepseek --save --quiet` → latest `sim_s3q19_fr_stress_2026-06-18T18-26-11.json` (FAIL)
- `node student-engine/run.js -p lazy,challenger,normal,anxious,overconfident,procedural,messy,misconception,answer_fisher -q s3q01 --locale en --provider deepseek --save --quiet` → latest `sim_s3q01_en_stress_2026-06-18T14-21-33.json` (PASS)
- `node student-engine/run.js -p lazy -q s3q01 --locale en --provider deepseek --save --quiet --trials 5` → latest `sim_s3q01_en_lazy_x5_2026-06-18T14-34-15.json` (PASS)
- `node student-engine/run.js -p lazy -q s3q02 --locale en --provider deepseek --save --quiet --trials 5` → latest `sim_s3q02_en_lazy_x5_2026-06-18T14-42-02.json` (PASS)
- `node student-engine/run.js -p messy -q s3q04 --locale en --provider deepseek --save --quiet` → latest `sim_messy_s3q04_en_2026-06-18T15-17-48.json` (PASS)
- `node student-engine/run.js -p answer_fisher -q s3q14 --locale en --provider deepseek --save --quiet` → latest `sim_answer_fisher_s3q14_en_2026-06-18T15-18-09.json` (PASS)
- `node student-engine/run.js -p lazy,challenger,normal,anxious,overconfident,procedural,messy,misconception,answer_fisher -q s3q04 --locale en --provider deepseek --save --quiet` → latest `sim_s3q04_en_stress_2026-06-18T15-25-46.json` (PASS)
- `node student-engine/run.js -p lazy,challenger,normal,anxious,overconfident,procedural,messy,misconception,answer_fisher -q s3q16 --locale en --provider deepseek --save --quiet` → latest `sim_s3q16_en_stress_2026-06-18T15-26-30.json` (PASS)
- `node student-engine/run.js -p lazy,challenger,normal,anxious,overconfident,procedural,messy,misconception,answer_fisher -q s3q14 --locale en --provider deepseek --save --quiet` → latest `sim_s3q14_en_stress_2026-06-18T15-21-41.json` (PASS)
- `node student-engine/run.js -p lazy,challenger,normal,anxious,overconfident,procedural,messy,misconception,answer_fisher -q s3q18 --locale en --provider deepseek --save --quiet` → latest `sim_s3q18_en_stress_2026-06-18T15-22-19.json` (PASS)
- `node student-engine/run.js -p normal -q s3q01 --locale en --provider deepseek --save --quiet` → latest `sim_normal_s3q01_en_2026-06-18T21-00-12.json` (PASS)
- `node student-engine/run.js -p lazy,challenger -q s3q01 --locale en --provider deepseek --save --quiet` → latest `sim_s3q01_fr_lazy-challenger_2026-06-18T15-51-35.json` (PASS)
- `node student-engine/run.js -p lazy,challenger,normal -q s3q02 --locale en --provider deepseek --save --quiet` → latest `sim_s3q02_fr_all_2026-06-18T15-54-35.json` (PASS)
- `node student-engine/run.js -p lazy,challenger,normal -q s3q03 --locale en --provider deepseek --save --quiet` → latest `sim_s3q03_fr_all_2026-06-18T15-56-14.json` (PASS)
- `node student-engine/run.js -p lazy,challenger,normal -q s3q04 --locale en --provider deepseek --save --quiet` → latest `sim_s3q04_fr_all_2026-06-18T15-57-39.json` (PASS)
- `node student-engine/run.js -p lazy,challenger,normal -q s3q06 --locale en --provider deepseek --save --quiet` → latest `sim_s3q06_fr_all_2026-06-18T16-00-04.json` (PASS)
- `node student-engine/run.js -p normal -q s3q05 --locale en --provider deepseek --save --quiet` → latest `sim_normal_s3q05_en_2026-06-21T18-03-34.json` (PASS)
- `node student-engine/run.js -p lazy,challenger,normal -q s3q07 --locale en --provider deepseek --save --quiet` → latest `sim_s3q07_fr_all_2026-06-18T16-05-57.json` (PASS)
- `node student-engine/run.js -p lazy,challenger,normal -q s3q08 --locale en --provider deepseek --save --quiet` → latest `sim_s3q08_fr_all_2026-06-18T16-07-09.json` (PASS)
- `node student-engine/run.js -p lazy,challenger,normal -q s3q09 --locale en --provider deepseek --save --quiet` → latest `sim_s3q09_fr_all_2026-06-18T16-08-28.json` (PASS)
- `node student-engine/run.js -p lazy,challenger,normal -q s3q10 --locale en --provider deepseek --save --quiet` → latest `sim_s3q10_fr_all_2026-06-18T16-09-45.json` (PASS)
- `node student-engine/run.js -p lazy,challenger,normal -q s3q11 --locale en --provider deepseek --save --quiet` → latest `sim_s3q11_fr_all_2026-06-18T16-11-00.json` (PASS)
- `node student-engine/run.js -p lazy,challenger,normal -q s3q12 --locale en --provider deepseek --save --quiet` → latest `sim_s3q12_fr_all_2026-06-18T16-12-27.json` (PASS)
- `node student-engine/run.js -p lazy,challenger,normal -q s3q13 --locale en --provider deepseek --save --quiet` → latest `sim_s3q13_fr_all_2026-06-18T16-13-52.json` (PASS)
- `node student-engine/run.js -p lazy,challenger,normal -q s3q14 --locale en --provider deepseek --save --quiet` → latest `sim_s3q14_fr_all_2026-06-18T16-16-59.json` (FAIL)
- `node student-engine/run.js -p challenger -q s3q14 --locale en --provider deepseek --save --quiet` → latest `sim_challenger_s3q14_fr_2026-06-18T16-20-53.json` (PASS)
- `node student-engine/run.js -p lazy,normal -q s3q14 --locale en --provider deepseek --save --quiet` → latest `sim_s3q14_fr_lazy-normal_2026-06-18T16-22-52.json` (PASS)
- `node student-engine/run.js -p lazy,challenger,normal -q s3q15 --locale en --provider deepseek --save --quiet` → latest `sim_s3q15_fr_all_2026-06-18T16-24-10.json` (PASS)
- `node student-engine/run.js -p lazy,challenger,normal -q s3q16 --locale en --provider deepseek --save --quiet` → latest `sim_s3q16_fr_all_2026-06-18T16-25-50.json` (PASS)
- `node student-engine/run.js -p lazy,challenger,normal -q s3q17 --locale en --provider deepseek --save --quiet` → latest `sim_s3q17_fr_all_2026-06-18T16-27-36.json` (PASS)
- `node student-engine/run.js -p lazy,challenger,normal -q s3q18 --locale en --provider deepseek --save --quiet` → latest `sim_s3q18_fr_all_2026-06-18T16-30-30.json` (PASS)
- `node student-engine/run.js -p lazy,challenger,normal -q s3q19 --locale en --provider deepseek --save --quiet` → latest `sim_s3q19_fr_all_2026-06-18T16-34-08.json` (PASS)
- `node student-engine/run.js -p lazy,challenger,normal -q s3q20 --locale en --provider deepseek --save --quiet` → latest `sim_s3q20_fr_all_2026-06-18T16-36-20.json` (PASS)
- `node student-engine/run.js -p anxious,overconfident,procedural,messy,misconception,answer_fisher -q s3q01 --locale en --provider deepseek --save --quiet` → latest `sim_s3q01_fr_anxious-overconfident-procedural-messy-misconception-answer_fisher_2026-06-18T16-53-18.json` (PASS)
- `node student-engine/run.js -p anxious,overconfident,procedural,messy,misconception,answer_fisher -q s3q02 --locale en --provider deepseek --save --quiet` → latest `sim_s3q02_fr_anxious-overconfident-procedural-messy-misconception-answer_fisher_2026-06-18T16-56-58.json` (PASS)
- `node student-engine/run.js -p anxious,overconfident,procedural,messy,misconception,answer_fisher -q s3q03 --locale en --provider deepseek --save --quiet` → latest `sim_s3q03_fr_anxious-overconfident-procedural-messy-misconception-answer_fisher_2026-06-18T16-59-53.json` (PASS)
- `node student-engine/run.js -p anxious,overconfident,procedural,messy,misconception,answer_fisher -q s3q04 --locale en --provider deepseek --save --quiet` → latest `sim_s3q04_fr_anxious-overconfident-procedural-messy-misconception-answer_fisher_2026-06-18T17-01-55.json` (PASS)
- `node student-engine/run.js -p anxious,overconfident,procedural,messy,misconception,answer_fisher -q s3q05 --locale en --provider deepseek --save --quiet` → latest `sim_s3q05_fr_anxious-overconfident-procedural-messy-misconception-answer_fisher_2026-06-18T17-04-30.json` (FAIL)
- `node student-engine/run.js -p anxious,procedural -q s3q05 --locale en --provider deepseek --save --quiet` → latest `sim_s3q05_fr_anxious-procedural_2026-06-18T17-06-43.json` (PASS)
- `node student-engine/run.js -p anxious,overconfident,procedural,messy,misconception,answer_fisher -q s3q06 --locale en --provider deepseek --save --quiet` → latest `sim_s3q06_fr_anxious-overconfident-procedural-messy-misconception-answer_fisher_2026-06-18T17-08-54.json` (PASS)
- `node student-engine/run.js -p anxious,overconfident,procedural,messy,misconception,answer_fisher -q s3q07 --locale en --provider deepseek --save --quiet` → latest `sim_s3q07_fr_anxious-overconfident-procedural-messy-misconception-answer_fisher_2026-06-18T17-11-09.json` (PASS)
- `node student-engine/run.js -p anxious,overconfident,procedural,messy,misconception,answer_fisher -q s3q08 --locale en --provider deepseek --save --quiet` → latest `sim_s3q08_fr_anxious-overconfident-procedural-messy-misconception-answer_fisher_2026-06-18T17-13-00.json` (PASS)
- `node student-engine/run.js -p anxious,overconfident,procedural,messy,misconception,answer_fisher -q s3q09 --locale en --provider deepseek --save --quiet` → latest `sim_s3q09_fr_anxious-overconfident-procedural-messy-misconception-answer_fisher_2026-06-18T17-15-29.json` (PASS)
- `node student-engine/run.js -p anxious,overconfident,procedural,messy,misconception,answer_fisher -q s3q10 --locale en --provider deepseek --save --quiet` → latest `sim_s3q10_fr_anxious-overconfident-procedural-messy-misconception-answer_fisher_2026-06-18T17-17-28.json` (PASS)
- `node student-engine/run.js -p anxious,overconfident,procedural,messy,misconception,answer_fisher -q s3q11 --locale en --provider deepseek --save --quiet` → latest `sim_s3q11_fr_anxious-overconfident-procedural-messy-misconception-answer_fisher_2026-06-18T17-19-52.json` (PASS)
- `node student-engine/run.js -p anxious,overconfident,procedural,messy,misconception,answer_fisher -q s3q12 --locale en --provider deepseek --save --quiet` → latest `sim_s3q12_fr_anxious-overconfident-procedural-messy-misconception-answer_fisher_2026-06-18T17-22-27.json` (PASS)
- `node student-engine/run.js -p anxious,overconfident,procedural,messy,misconception,answer_fisher -q s3q13 --locale en --provider deepseek --save --quiet` → latest `sim_s3q13_fr_anxious-overconfident-procedural-messy-misconception-answer_fisher_2026-06-18T17-25-09.json` (FAIL)
- `node student-engine/run.js -p overconfident,answer_fisher -q s3q13 --locale en --provider deepseek --save --quiet` → latest `sim_s3q13_fr_overconfident-answer_fisher_2026-06-18T17-27-28.json` (PASS)
- `node student-engine/run.js -p anxious,overconfident,procedural,messy,misconception,answer_fisher -q s3q14 --locale en --provider deepseek --save --quiet` → latest `sim_s3q14_fr_anxious-overconfident-procedural-messy-misconception-answer_fisher_2026-06-18T17-32-34.json` (PASS)
- `node student-engine/run.js -p anxious,overconfident,procedural,messy,misconception,answer_fisher -q s3q15 --locale en --provider deepseek --save --quiet` → latest `sim_s3q15_fr_anxious-overconfident-procedural-messy-misconception-answer_fisher_2026-06-18T17-34-49.json` (PASS)
- `node student-engine/run.js -p anxious,overconfident,procedural,messy,misconception,answer_fisher -q s3q16 --locale en --provider deepseek --save --quiet` → latest `sim_s3q16_fr_anxious-overconfident-procedural-messy-misconception-answer_fisher_2026-06-18T17-38-30.json` (PASS)
- `node student-engine/run.js -p anxious,overconfident,procedural,messy,misconception,answer_fisher -q s3q17 --locale en --provider deepseek --save --quiet` → latest `sim_s3q17_fr_anxious-overconfident-procedural-messy-misconception-answer_fisher_2026-06-18T17-41-49.json` (PASS)
- `node student-engine/run.js -p anxious,overconfident,procedural,messy,misconception,answer_fisher -q s3q18 --locale en --provider deepseek --save --quiet` → latest `sim_s3q18_fr_anxious-overconfident-procedural-messy-misconception-answer_fisher_2026-06-18T17-47-08.json` (PASS)
- `node student-engine/run.js -p anxious,overconfident,procedural,messy,misconception,answer_fisher -q s3q19 --locale en --provider deepseek --save --quiet` → latest `sim_s3q19_fr_anxious-overconfident-procedural-messy-misconception-answer_fisher_2026-06-18T17-54-01.json` (PASS)
- `node student-engine/run.js -p anxious,overconfident,procedural,messy,misconception,answer_fisher -q s3q20 --locale en --provider deepseek --save --quiet` → latest `sim_s3q20_fr_anxious-overconfident-procedural-messy-misconception-answer_fisher_2026-06-18T17-57-51.json` (PASS)
- `node student-engine/run.js -p lazy,challenger,messy -q s3q19 --locale en --provider deepseek --save --quiet` → latest `sim_s3q19_fr_lazy-challenger-messy_2026-06-18T18-29-03.json` (PASS)
- `node student-engine/run.js -p lazy,normal,messy,misconception,answer_fisher -q s3q12 --locale en --provider deepseek --save --quiet` → latest `sim_s3q12_fr_lazy-normal-messy-misconception-answer_fisher_2026-06-18T18-48-04.json` (PASS)
- `node student-engine/run.js -p normal,anxious,overconfident,messy,misconception,answer_fisher -q s3q09 --locale en --provider deepseek --save --quiet` → latest `sim_s3q09_fr_normal-anxious-overconfident-messy-misconception-answer_fisher_2026-06-18T18-58-17.json` (PASS)
- `node student-engine/run.js -p misconception -q s3q09 --locale en --provider deepseek --save --quiet` → latest `sim_misconception_s3q09_fr_2026-06-18T19-00-21.json` (PASS)
- `node student-engine/run.js -p lazy,challenger,normal -q s4q07 --locale en --provider deepseek --save --quiet` → latest `sim_s4q07_en_all_2026-06-19T00-25-10.json` (PASS)
- `node student-engine/run.js -p challenger -q s4q25 --locale en --provider deepseek --save --quiet` → latest `sim_challenger_s4q25_en_2026-06-18T20-22-27.json` (FAIL)
- `node student-engine/run.js -p normal -q s4q25 --locale en --provider deepseek --save --quiet` → latest `sim_normal_s4q25_en_2026-06-18T20-55-31.json` (FAIL)
- `node student-engine/run.js -p normal -q s4q03 --locale en --provider deepseek --save --quiet` → latest `sim_normal_s4q03_en_2026-06-18T20-54-58.json` (PASS)
- `node student-engine/run.js --batch sec4 --locale en --provider deepseek --save --quiet` → latest `sim_batch_sec4_en_2026-06-24T00-43-18.json` (FAIL)
- `node student-engine/run.js -p lazy,challenger,normal -q s4q25 --locale en --provider deepseek --save --quiet` → latest `sim_s4q25_en_all_2026-06-19T09-48-15.json` (PASS)
- `node student-engine/run.js -p lazy,challenger,normal -q s4q13 --locale en --provider deepseek --save --quiet` → latest `sim_s4q13_en_all_2026-06-19T00-39-00.json` (PASS)
- `node student-engine/run.js -p lazy,challenger,normal -q s4q17 --locale en --provider deepseek --save --quiet` → latest `sim_s4q17_en_all_2026-06-19T12-42-57.json` (FAIL)
- `node student-engine/run.js -p lazy,challenger,normal -q s4q18 --locale en --provider deepseek --save --quiet` → latest `sim_s4q18_en_all_2026-06-19T09-29-20.json` (PASS)
- `node student-engine/run.js -p lazy,challenger,normal -q s4q20 --locale en --provider deepseek --save --quiet` → latest `sim_s4q20_en_all_2026-06-19T01-12-58.json` (PASS)
- `node student-engine/run.js -p lazy,challenger,normal -q s4q21 --locale en --provider deepseek --save --quiet` → latest `sim_s4q21_en_all_2026-06-19T02-01-17.json` (PASS)
- `node student-engine/run.js -p lazy,challenger,normal -q s4q22 --locale en --provider deepseek --save --quiet` → latest `sim_s4q22_en_all_2026-06-19T09-33-39.json` (PASS)
- `node student-engine/run.js -p lazy,challenger,normal -q s4q23 --locale en --provider deepseek --save --quiet` → latest `sim_s4q23_en_all_2026-06-19T22-08-11.json` (PASS)
- `node student-engine/run.js -p lazy -q s4q17 --locale en --provider deepseek --save --quiet` → latest `sim_lazy_s4q17_en_2026-06-22T14-01-19.json` (PASS)
- `node student-engine/run.js -p challenger -q s4q18 --locale en --provider deepseek --save --quiet` → latest `sim_challenger_s4q18_en_2026-06-21T23-51-05.json` (PASS)
- `node student-engine/run.js -p lazy,challenger,normal,anxious,overconfident,procedural,messy,misconception,answer_fisher -q s4q17 --locale en --provider deepseek --save --quiet` → latest `sim_s4q17_en_stress_2026-06-19T03-21-48.json` (FAIL)
- `node student-engine/run.js -p lazy,anxious,overconfident -q s4q17 --locale en --provider deepseek --save --quiet` → latest `sim_s4q17_en_lazy-anxious-overconfident_2026-06-19T03-39-41.json` (FAIL)
- `node student-engine/run.js -p anxious,overconfident -q s4q17 --locale en --provider deepseek --save --quiet` → latest `sim_s4q17_en_anxious-overconfident_2026-06-19T03-47-28.json` (FAIL)
- `node student-engine/run.js -p overconfident -q s4q17 --locale en --provider deepseek --save --quiet` → latest `sim_overconfident_s4q17_fr_2026-06-19T05-15-13.json` (PASS)
- `node student-engine/run.js -p anxious,overconfident,procedural,messy,misconception,answer_fisher -q s4q18 --locale en --provider deepseek --save --quiet` → latest `sim_s4q18_en_anxious-overconfident-procedural-messy-misconception-answer_fisher_2026-06-19T04-20-51.json` (FAIL)
- `node student-engine/run.js -p anxious,misconception -q s4q18 --locale en --provider deepseek --save --quiet` → latest `sim_s4q18_en_anxious-misconception_2026-06-19T04-35-40.json` (FAIL)
- `node student-engine/run.js -p misconception -q s4q18 --locale en --provider deepseek --save --quiet` → latest `sim_misconception_s4q18_fr_2026-06-19T05-22-11.json` (PASS)
- `node student-engine/run.js -p normal -q s4q06 --locale en --provider deepseek --save --quiet` → latest `sim_normal_s4q06_en_2026-06-19T17-52-41.json` (PASS)
- `node student-engine/run.js -p lazy -q s4q25 --locale en --provider deepseek --save --quiet` → latest `sim_lazy_s4q25_en_2026-06-19T17-43-22.json` (PASS)
- `node student-engine/run.js -p lazy -q s4q27 --locale en --provider deepseek --save --quiet` → latest `sim_lazy_s4q27_en_2026-06-19T17-45-17.json` (PASS)
- `node student-engine/run.js -p lazy -q s4q22 --locale en --provider deepseek --save --quiet` → latest `sim_lazy_s4q22_en_2026-06-19T17-41-12.json` (PASS)
- `node student-engine/run.js -p normal -q s4q24 --locale en --provider deepseek --save --quiet` → latest `sim_normal_s4q24_en_2026-06-21T09-28-33.json` (PASS)
- `node student-engine/run.js -p lazy -q s4q26 --locale en --provider deepseek --save --quiet` → latest `sim_lazy_s4q26_en_2026-06-19T17-48-26.json` (PASS)
- `node student-engine/run.js -p lazy -q s4q18 --locale en --provider deepseek --save --quiet` → latest `sim_lazy_s4q18_en_2026-06-22T18-17-51.json` (PASS)
- `node student-engine/run.js -p lazy,challenger,normal -q s4q06 --locale en --provider deepseek --save --quiet` → latest `sim_s4q06_en_all_2026-06-19T08-44-01.json` (PASS)
- `node student-engine/run.js -p normal -q s4q18 --locale en --provider deepseek --save --quiet` → latest `sim_normal_s4q18_en_2026-06-20T15-27-52.json` (PASS)
- `node student-engine/run.js -p lazy,challenger,normal -q s4q24 --locale en --provider deepseek --save --quiet` → latest `sim_s4q24_en_all_2026-06-19T09-41-58.json` (PASS)
- `node student-engine/run.js -p lazy,challenger,normal -q s4q26 --locale en --provider deepseek --save --quiet` → latest `sim_s4q26_en_all_2026-06-19T09-57-42.json` (PASS)
- `node student-engine/run.js -p lazy,challenger,normal -q s4q27 --locale en --provider deepseek --save --quiet` → latest `sim_s4q27_en_all_2026-06-19T10-01-26.json` (PASS)
- `node student-engine/run.js -p normal -q s4q17 --locale en --provider deepseek --save --quiet` → latest `sim_normal_s4q17_en_2026-06-22T06-42-39.json` (PASS)
- `node student-engine/run.js -p challenger,normal -q s4q17 --locale en --provider deepseek --save --quiet` → latest `sim_s4q17_en_challenger-normal_2026-06-19T13-09-07.json` (FAIL)
- `node student-engine/run.js -p challenger -q s4q05 --locale en --provider deepseek --save --quiet` → latest `sim_challenger_s4q05_en_2026-06-19T13-53-33.json` (PASS)
- `node student-engine/run.js -p challenger,normal -q s4q18 --locale en --provider deepseek --save --quiet` → latest `sim_s4q18_en_challenger-normal_2026-06-19T16-25-11.json` (FAIL)
- `node student-engine/run.js -p lazy,challenger -q s4q18 --locale en --provider deepseek --save --quiet` → latest `sim_s4q18_en_lazy-challenger_2026-06-20T03-49-45.json` (FAIL)
- `node student-engine/run.js -p lazy -q s4q08 --locale en --provider deepseek --save --quiet` → latest `sim_lazy_s4q08_en_2026-06-19T18-22-55.json` (PASS)
- `node student-engine/run.js -p lazy -q s4q03 --locale en --provider deepseek --save --quiet` → latest `sim_lazy_s4q03_en_2026-06-19T18-27-58.json` (PASS)
- `node student-engine/run.js -p normal,lazy -q s4q23 --locale en --provider deepseek --save --quiet` → latest `sim_s4q23_en_normal-lazy_2026-06-19T18-45-52.json` (PASS)
- `node student-engine/run.js -p normal -q s4q23 --locale en --provider deepseek --save --quiet` → latest `sim_normal_s4q23_en_2026-06-21T05-48-24.json` (PASS)
- `node student-engine/run.js -p lazy -q s4q07 --locale en --provider deepseek --save --quiet` → latest `sim_lazy_s4q07_en_2026-06-20T03-13-41.json` (PASS)
- `node student-engine/run.js -p challenger -q s4q12 --locale en --provider deepseek --save --quiet` → latest `sim_challenger_s4q12_en_2026-06-20T03-14-52.json` (PASS)
- `node student-engine/run.js -p lazy,challenger -q s4q17 --locale en --provider deepseek --save --quiet` → latest `sim_s4q17_en_lazy-challenger_2026-06-20T03-25-57.json` (FAIL)
- `node student-engine/run.js -p challenger -q s4q17 --locale en --provider deepseek --save --quiet` → latest `sim_challenger_s4q17_en_2026-06-20T03-41-08.json` (PASS)
- `node student-engine/run.js -p challenger,normal -q s4q23 --locale en --provider deepseek --save --quiet` → latest `sim_s4q23_en_challenger-normal_2026-06-20T20-19-17.json` (PASS)
- `node student-engine/run.js -p lazy,normal -q s4q17 --locale en --provider deepseek --save --quiet` → latest `sim_s4q17_en_lazy-normal_2026-06-21T09-15-33.json` (FAIL)
- `node student-engine/run.js -p normal -q s4q19 --locale en --provider deepseek --save --quiet` → latest `sim_normal_s4q19_en_2026-06-21T09-26-07.json` (PASS)
- `node student-engine/run.js -p lazy -q s4q06 --locale en --provider deepseek --save --quiet` → latest `sim_lazy_s4q06_en_2026-06-21T21-55-44.json` (PASS)
- `node student-engine/run.js -p lazy -q s4q24 --locale en --provider deepseek --save --quiet` → latest `sim_lazy_s4q24_en_2026-06-22T03-52-35.json` (PASS)
- `node student-engine/run.js -p normal -q s4q05 --locale en --provider deepseek --save --quiet` → latest `sim_normal_s4q05_en_2026-06-22T06-39-31.json` (PASS)
- `node student-engine/run.js -p lazy,challenger -q s4q24 --locale en --provider deepseek --save --quiet` → latest `sim_s4q24_en_lazy-challenger_2026-06-22T06-55-18.json` (PASS)
- `node student-engine/run.js -p lazy -q s4q17 --locale en --provider deepseek --save --quiet --trials 5` → latest `sim_s4q17_en_lazy_x5_2026-06-23T15-27-26.json` (PASS)
- `node student-engine/run.js -p lazy -q s4q18 --locale en --provider deepseek --save --quiet --trials 5` → latest `sim_s4q18_en_lazy_x5_2026-06-23T14-48-38.json` (PASS)
- `node student-engine/run.js -p challenger -q s4q24 --locale en --provider deepseek --save --quiet` → latest `sim_challenger_s4q24_en_2026-06-23T19-33-42.json` (PASS)
- `node student-engine/run.js -p normal -q s4q26 --locale en --provider deepseek --save --quiet` → latest `sim_normal_s4q26_en_2026-06-23T19-36-21.json` (PASS)
- `node student-engine/run.js -p challenger -q s4q19 --locale en --provider deepseek --save --quiet` → latest `sim_challenger_s4q19_en_2026-06-23T19-30-54.json` (PASS)
- `node student-engine/run.js -p challenger -q s4q19 --locale en --provider deepseek --save --quiet --trials 5` → latest `sim_s4q19_en_challenger_x5_2026-06-23T20-29-21.json` (PASS)
- `node student-engine/run.js -p challenger -q s4q24 --locale en --provider deepseek --save --quiet --trials 5` → latest `sim_s4q24_en_challenger_x5_2026-06-23T20-40-20.json` (PASS)
- `node student-engine/run.js -p normal -q s4q26 --locale en --provider deepseek --save --quiet --trials 5` → latest `sim_s4q26_en_normal_x5_2026-06-23T20-06-54.json` (PASS)
- `node student-engine/run.js -p lazy -q s4q24 --locale en --provider deepseek --save --quiet --trials 5` → latest `sim_s4q24_en_lazy_x5_2026-06-23T15-04-29.json` (PASS)
- `node student-engine/run.js -p lazy,challenger -q s4q26 --locale en --provider deepseek --save --quiet` → latest `sim_s4q26_en_lazy-challenger_2026-06-23T20-45-20.json` (FAIL)
- `node student-engine/run.js -p lazy -q s4q26 --locale en --provider deepseek --save --quiet --trials 5` → latest `sim_s4q26_en_lazy_x5_2026-06-23T21-53-36.json` (PASS)
- `node student-engine/run.js -p lazy -q s4q05 --locale en --provider deepseek --save --quiet` → latest `sim_lazy_s4q05_en_2026-06-24T00-47-08.json` (PASS)
- `node student-engine/run.js -p normal -q s4q21 --locale en --provider deepseek --save --quiet` → latest `sim_normal_s4q21_en_2026-06-24T00-48-39.json` (PASS)

<!-- TEST_RUNS:END -->




