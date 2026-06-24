# S3Q05 Live Session — Swarm Analysis (Psychology · Socratic · Math · Quebec · Adoption)

**Source:** User-pasted live chat, Surface Area Rectangular Prism (Sec 3 Q5)  
**Method:** Three parallel analyst agents + orchestrator synthesis  
**Verdict:** Competence + dignity failure at first contact — not fixable by hiding UI chrome

---

## Orchestrator summary

The session failed on **four independent axes at once**:

1. **Cognitive:** Volume template applied to surface area → cubic terms → no MC match  
2. **Pedagogical:** Lecture-first, not Socratic; errors treated as override targets, not bridges  
3. **Psychological:** False progress (4/5) + profanity-as-policy + evaluation leak → shame exit  
4. **Institutional (Quebec CST):** Bilingual debug enums, formula timing wrong for CST norms, no calculator-grounded rescue

Simulator green on `s3q05` does not contradict this: synthetic students don't swear, quit, or experience **identity threat** from progress lies.

---

## Agent 1 — Adolescent psychology & Socratic pedagogy

### Load profile (14–16, exam prep)

| Load type | What happened |
|-----------|---------------|
| **Extraneous** | Tip dump + lecture + dual UI (progress + hidden graph) |
| **Intrinsic** | SA with three algebraic edges — high but normal for Sec 3 CST |
| **Germane** | Never secured — no stable net, no area-vs-volume distinction |

Student arc: *"i dont understand"* (help-seeking) → volume language (intellectual confusion) → profanity (distress) → quit (protective exit).

### Socratic requirements vs session

| Required | Observed |
|----------|----------|
| Elicit prior knowledge | Formula lecture first |
| One question, wait time | Paragraphs per turn |
| Use errors as data | Volume intuition overridden, not bridged |
| Align help to bottleneck | `understands_goal` BLOCKED while UI shows 4/5 |

### Identity & helplessness

- **4/5** implies one step left → confusion feels like personal failure  
- Tutor wrong + student right (*"none"*) → authority inversion without repair  
- Policy refusal after profanity → help channel punishes distress  
- **Concept Evaluation** leak → private struggle becomes surveillance  

### Exemplar repair (psychology-safe)

**On profanity:**  
> "I hear you're frustrated — the last math didn't match the choices. That's the explanation, not you. Want one face only, or a 30-second reset?"

**On volume confusion:**  
> "Volume = all three multiplied. Surface area = add face areas. Which are we doing?"

---

## Agent 2 — Modern mathematics & tutoring exemplars

### Why volume confusion is predictable

Students know \(V=lwh\). Surface area is **sum of pairs** of edges — degree stays **quadratic** for this item. Cubic term = wrong formula class.

**Diagnostic (before algebra):**  
"If your expression has \(x^3\), which formula did you use?"

### Three valid mathematical routes

**Route A — Net / three pairs (safest Sec 3):**
\[
SA = 2(2x)(x+2) + 2(2x)(x+1) + 2(x+2)(x+1) = 10x^2 + 18x + 4
\]

**Route B — Standard formula:** \(SA = 2(lw + lh + wh)\) with consistent \((l,w,h)\).

**Route C — Cartridge decomposition (guarded):**  
\(B = 2x(x+2)\), \(P = 6x+4\), \(h = x+1\) → \(SA = 2B + Ph\).

### What the live tutor did (wrong chain)

| Step | Tutor | Correct |
|------|-------|---------|
| "Base area" | \((x+2)(x+1) \times 2x\) → **cubic** | \(2x(x+2)\) → quadratic |
| Perimeter | Broken / \(8x+4\) | \(6x+4\) |
| Final | \(2x^3+22x^2+28x+8\) | **B:** \(10x^2+18x+4\) |

### Contrasting dialogue (4 turns — target pedagogy)

**T1** — "Unfold the box: how many rectangular faces, in how many pairs?"  
**T2** — Student lists three pairs; tutor: "Write SA as sum of doubled products — don't expand."  
**T3** — Expand one pair at a time; collect → B.  
**T4** — "Someone got \(x^3\). What did they multiply?" → volume repair.

### Cartridge tip verdict

\(A = 2B + Ph\) **helps only with guards:** base = named 2D face; base area = **two factors only**; reject cubic before expand. Without guards, tip **amplifies** volume confusion.

### Deterministic override triggers

- Surface area + 3 dimensions → force net template  
- Any \(x^3\) in tutor output → hard stop  
- MC options all degree-2 → degree check on tutor reply  

---

## Agent 3 — Quebec Sec 3 CST & adoption UX

### CST vs SN (why this item matters)

- **CST:** Applied measurement, calculator fluency, procedural algebra in context  
- **SN:** More abstract symbolic work  
- S3Q05 is **algebraic MC** — students need structure before FOIL, not a strategy lecture

### Bilingual leakage (`BLOCKED ou UNLIT`)

Francophone legal language of instruction; anglophone boards still see French on ministry materials. Debug enums in learner UI = **engineering product**, not workbook/Alloprof register. Kills teacher credibility.

### Home vs classroom

| Classroom | Home tutor (human) |
|-----------|------------------|
| Authority + sanction | Bienveillance + compétence |
| Swearing punished | Swearing = arousal signal |
| Teacher owns correctness | Wrong math ends relationship |

MAESTRO behaved like **disciplining institution**, not **competent older sibling**.

### Adoption kill chain (this session)

```
Land (hope) → no first win → confusion → shame (4/5 while lost)
→ trust break (wrong math + jargon) → quit → "waste of time" (peer anti-rec)
```

**Pilot kill signals hit:** incorrect math, internal IDs visible, progress decoupled, abandonment, policy-first affect, local model variance.

### What student-deploy hiding does NOT fix

Hiding sidebars does not fix: wrong Ollama math, false progress, gating without pedagogy change, refusal tone, no abandonment salvage.

---

## Cross-agent insights

1. **Student was epistemically correct** saying no option fits — tutor should have treated that as **diagnostic gold**, not apology fodder.  
2. **Profanity was data** — cognitive overload + broken scaffold + authority failure.  
3. **Socratic method is conditional in CST** — pure questioning without formula frame when student lacks structure reads as withholding help.  
4. **Progress 4/5 is the cruelest UX element** — worse than 1/5 because it implies imminent failure of self, not task.  
5. **Cartridge has good math** (`intro_hook`, `novice_scaffold`, `clarification_responses`) — live path bypassed them via LLM opening + no override on wrong formulas.

---

## Minimum viable trust (Quebec Sec 3 CST)

1. Verified measurement solutions before Socratic depth  
2. Zero internal IDs in learner strings (FR + EN)  
3. Progress = skill language ("Find base area"), not concept counter  
4. Frustration protocol before content policy  
5. Degree/units validator on tutor output  
6. Cloud or deterministic tutor for student-facing pilots until Ollama passes lazy+human-frustration replay  

---

## Replay

`http://localhost:3001/?q=s3q05&dev=1` — Correct: **B) 10x² + 18x + 4**

**Adopted response:** [planning/student-experience-enhancements-prd.md](../planning/student-experience-enhancements-prd.md)