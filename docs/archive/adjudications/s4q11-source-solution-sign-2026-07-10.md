# S4Q11 Source-Solution Sign Adjudication

## Status

APPROVED on 2026-07-10.

## Source conflict

The original solution object in `Documentation/Secondary4/Sec 4 Math SO Solutions.docx` correctly reaches:

```text
-193 = -210 cos(A)
```

It then prints `cos(A) ≈ -0.919` and `cos^-1(-0.919) ≈ 23.22°`. Both statements cannot be true. Dividing both sides by `-210` gives a positive cosine:

```text
cos(A) = 193/210 ≈ 0.919
cos^-1(0.919) ≈ 23.22°
```

The source's final answer, `23°`, agrees with the corrected positive cosine and with the triangle's side lengths.

## Decision

Keep the cartridge's `cos(A) = 193/210 ≈ 0.919` route and final answer `23°`. Treat the negative sign in the official worked solution as a source-solution defect, not as cartridge drift.

## Evidence

- Formula-aware local-name traversal of the original DOCX OMML confirms the negative sign exists in the authoritative object; it was not introduced by Markdown conversion.
- `student-engine/results/sim_s4q11_en_all_2026-06-27T00-22-47.json` is the existing passing lazy/challenger/normal proof for the corrected cartridge.
