# S3Q01 Simulator Feedback - 2026-06-08

## Trigger

Load this entry when S3Q01 simulator runs show answer leakage, premature final-answer mastery, or unexplained `review` / `fail` survey verdicts.

## Diagnostic question

Did the S3Q01 statistics cartridge and runtime guardrails prevent pre-mastery leakage while preserving correct concept progression?

## Reproduction

Run MAESTRO with a real cloud provider, then run all three synthetic students against S3Q01:

```bash
MAESTRO_URL=http://127.0.0.1:3196 \
DEEPSEEK_API_KEY=<key> \
node student-engine/run.js -p all -q s3q01 --provider deepseek --max-turns 8 --quiet --save
```

The synthetic student provider is separate from the MAESTRO server provider. Direct DeepSeek use must remain `deepseek-v4-flash` with thinking disabled.

## Findings

The first focused simulator pass surfaced three issues:

- MAESTRO could quote answer-choice text containing `range is 10` before mastery.
- S3Q01 could light the `checks_range` concept from the word `range` inside "interquartile range."
- The deterministic survey verdict could be `review` because of stale turns, but findings did not explain the stale-turn metrics.

## Fixes applied

- `server.js` now redacts configured leakage phrases and final-answer option references before all concepts are lit.
- `data/cartridges/sec3/s3q01_statistics_distribution.json` now requires real range evidence such as `20 - 10`, `20 minus 10`, or max/min language.
- `student-engine/evaluator.js` now reads snake_case metrics when creating stale-turn and teacher-streak findings.

## Verification

Targeted API probe after the fix:

- IQR-only student message left `checks_range` as `BLOCKED`.
- `identifies_answer` stayed `UNLIT` until answer-choice evidence appeared.
- Visible tutor text had no pre-mastery `range is 10`, `statement D`, `only D`, `D is correct`, or `D is true` leakage.

Final focused simulator run after the fix:

| Persona | Result | Concepts | Survey | Leakage hits |
|---|---:|---:|---:|---:|
| Malik | completed | 6/6 | pass: 4.25 | 0 |
| Yasmine | completed | 6/6 | review: 3.63 | 0 |
| Thomas | completed | 6/6 | review: 3.63 | 0 |

The remaining `review` verdicts came from stale-turn ratios, not leakage or completion failure.

## Reusable lesson

Do not rely on broad keywords such as `range` for concept mastery when the word appears inside another target concept such as "interquartile range." Simulator findings should become documented bug evidence, then fixed with before/after proof.
