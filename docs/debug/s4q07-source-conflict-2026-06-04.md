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

## Current Status

`CRITICAL`, unresolved source-content blocker.

2026-06-10 decision: S4Q07 is excluded from simulator cleanup until the source is corrected. The latest source re-check still shows strict `> 1` with source answer `B`, and the endpoint check still rejects the closed endpoints in `B`.

Current simulator evidence:

- Batch: `student-engine/results/sim_batch_sec4_en_2026-06-10T17-57-02.json`
- Result: `1/3` students completed, `8/18` concept instances lit, `2` fail verdicts
- Action: do not tune evidence, prompts, or answer validation to make this cartridge pass while the displayed inequality and official answer remain inconsistent

Do not silently change the answer key or the source transcript. Resolution requires an explicit source correction decision:

1. If the intended inequality is strict `> 1`, then the answer choices/source key need correction.
2. If the intended source answer is `B`, then the inequality should be non-strict `>= 1`.

## Reusable Lesson

For multiple-choice inequalities, source fidelity is not enough. Verify that endpoint inclusion matches the inequality sign before approving the cartridge.
