# S4Q07 Source Conflict Audit - 2026-06-04

## Trigger

Load this note when S4Q07 tutoring, answer validation, or interval-endpoint logic is being changed.

## Diagnostic Question

Does S4Q07's source answer key agree with the displayed strict inequality?

## Reproduction

Source file: `Documentation/Secondary4/Sec 4 Math SO Solutions.md`, question 7.

The source states:

```text
2x^{2} + 3x - 1 > 1
ANSWER: B
```

The cartridge mirrors that source:

```text
2x^2 + 3x - 1 > 1
B) ]-inf, -2] U [1/2, +inf[
```

But subtracting 1 gives:

```text
2x^2 + 3x - 2 > 0
```

At both proposed endpoints:

```text
x = -2: 2x^2 + 3x - 1 = 1, so 1 > 1 is false
x =  1/2: 2x^2 + 3x - 1 = 1, so 1 > 1 is false
```

Therefore, for the displayed strict inequality, closed endpoints are not mathematically valid. The mathematically matching interval would need open endpoints, but that exact option is not present in the cartridge/source options.

## Verification

Run:

```bash
node - <<'NODE'
const f = x => 2*x*x + 3*x - 1;
for (const x of [-2, 0.5]) console.log(x, f(x), f(x) > 1);
NODE
```

Expected:

```text
-2 1 false
0.5 1 false
```

## Resolution Record

Resolved as of 2026-06-18 by correcting the source-facing inequality to `2x² + 3x − 1 ≥ 1` and proving S4Q07 with the core simulator personas.

Historical 2026-06-10 decision: S4Q07 was excluded from simulator cleanup until the source was corrected. At that point, the source re-check still showed strict `> 1` with source answer `B`, and the endpoint check still rejected the closed endpoints in `B`.

Simulator evidence at diagnosis time:

- Batch: `student-engine/results/sim_batch_sec4_en_2026-06-10T17-57-02.json`
- Result: `1/3` students completed, `8/18` concept instances lit, `2` fail verdicts
- Action: do not tune evidence, prompts, or answer validation to make this cartridge pass while the displayed inequality and official answer remain inconsistent

Do not silently change the answer key or the source transcript. Resolution requires an explicit source correction decision:

1. If the intended inequality is strict `> 1`, then the answer choices/source key need correction.
2. If the intended source answer is `B`, then the inequality should be non-strict `>= 1`.

## Resolution - 2026-06-18

Status: resolved by explicit source-correction decision.

Decision:

- Keep official answer `B`.
- Correct the displayed inequality to non-strict `2x² + 3x − 1 ≥ 1`.
- Keep closed endpoints because `x = -2` and `x = 1/2` both make the expression equal to `1`.

Implementation:

- Updated `data/cartridges/sec4/s4q07_quadratic_inequality.json` prompt text, solution path, tutor wording, and final-answer distractor feedback to use the non-strict inequality.
- Removed the default production exclusion for `s4q07`.

Verification:

- Endpoint check: `x = -2` and `x = 0.5` both return `true` for `2x² + 3x − 1 ≥ 1`.
- Static gates: `node scripts/i18n/audit.js --strict`, `node scripts/check_keyword_matching.js`, `node scripts/i18n/audit_ui.js`, and `node scripts/release/bump_version.js --check`.
- Targeted proof: `student-engine/results/sim_s4q07_en_all_2026-06-18T19-37-14.json`.
- Result: `3/3` core personas completed, `18/18` concepts lit, `0` leakage hits, `0` runtime errors, `0` fail verdicts, `0` premature completions.
- Remaining review item: stale/desync flow efficiency only; not a source-answer blocker.

## Reusable Lesson

For multiple-choice inequalities, source fidelity is not enough. Verify that endpoint inclusion matches the inequality sign before approving the cartridge.
