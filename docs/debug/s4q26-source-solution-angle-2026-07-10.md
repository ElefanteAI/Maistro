# S4Q26 Source-Solution Angle Adjudication

## Status

APPROVED on 2026-07-10.

## Source conflict

The original solution object in `Documentation/Secondary4/Sec 4 Math SO Solutions.docx` validly proves both pairs of opposite sides congruent. Its later, redundant angle check contains incompatible arithmetic:

```text
cos(D) ≈ -0.678
cos^-1(-0.678) ≈ 47.31°
180 - 77.31 ≈ 132.69°
```

In fact, `cos^-1(-0.678) ≈ 132.67°`. The printed `47.31°`, `77.31°`, and subtraction cannot produce the stated result, although the intended obtuse angle and the final parallelogram conclusion are correct.

## Decision

Keep the cartridge's valid opposite-side proof. Its exact-coordinate angle check gives `cos(D) = -19/sqrt(845) ≈ -0.65362` and `D ≈ 130.82°`, consistent with the diagram's rounded `131°`. Treat the malformed inverse-cosine and supplement lines as a source-solution defect.

## Evidence

- Formula-aware local-name traversal confirms the malformed lines occur in the original DOCX OMML.
- `data/certification/evidence/s4q26-source-solution-angle.json` records the independently evaluated source-rounded and exact-coordinate calculations.
- Bank-wide deterministic L1/L2 gates exercise all ten Q26 concepts in English and French; provider-backed L3/L4 clearance remains a separate open gate.
