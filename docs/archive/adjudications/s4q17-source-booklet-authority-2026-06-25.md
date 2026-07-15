# S4Q17 — Source Booklet Authority (CRITICAL)

> **Status:** authoritative for S4Q17 geometry, pedagogy, and tutor validation  
> **Trigger:** Load before changing `s4q17_trapezoid_area.json`, sine-law routing, height logic, or numeric interceptors on this question.  
> **Diagnostic question:** What does the official solution say — and what must the tutor never contradict?

---

## Source of truth

| Layer | Path | Role |
|-------|------|------|
| **Official booklet** | [`Documentation/Secondary4/Sec 4 Math SO Solutions.md`](../../Documentation/Secondary4/Sec%204%20Math%20SO%20Solutions.md) — § Section 3, **Q17** (lines 387–451) | Exam solution authority |
| **MAESTRO cartridge** | [`data/cartridges/sec4/s4q17_trapezoid_area.json`](../../data/cartridges/sec4/s4q17_trapezoid_area.json) — `solution_path`, `diagram.description`, concept graph | Runtime pedagogy + evidence |
| **Live failure forensics** | [`s4q17-live-student-failure-multi-agent-2026-06-25.md`](../archive/incidents/s4q17-live-student-failure-multi-agent-2026-06-25.md) | Delivery-plane bugs |
| **Engine evidence log** | [`s4q17-lazy-root-cause-log.md`](../archive/simulator/s4q17-lazy-root-cause-log.md) | Numeric/proportion interceptor history |

**Rule:** Cartridge may use **more precise** intermediates than the booklet; it must **never** contradict booklet geometry (angle placement, side pairing, height method).

---

## Problem statement

**Find the area of trapezoid BCED** given the composite diagram:

- Right triangle **ABC**: ∠ABC = 90°, ∠BAC = **55°**, AC = **86 cm** (hypotenuse)
- Triangle **ABD**: ∠ABD = **135°**, AD = **73 cm**
- Trapezoid **BCED**: parallel bases **DE** and **BC**, DE = **90 cm**
- **CE is a slanted leg — not the perpendicular height**

---

## Official solution (booklet — 4 phases)

### Phase 1 — Right triangle ABC (BC and AB)

```text
sin 55° = BC / 86   →   BC ≈ 70.5 cm
cos 55° = AB / 86   →   AB ≈ 49.3 cm
```

Both legs come from **triangle ABC** using **55° at A** and hypotenuse **86**.  
Do **not** use 35° at C. Do **not** treat 86 as a leg when finding BC.

---

### Phase 2 — Triangle ABD (sine law → ∠D, ∠BAD, BD)

Booklet setup:

```text
BD / sin A  =  73 / sin 135°  =  49.3 / sin D
```

**Side–angle pairing in triangle ABD (non-negotiable):**

| Side | Opposite angle | Vertex |
|------|----------------|--------|
| AD = **73** | **135°** | ∠**ABD** at **B** |
| AB ≈ **49.3** | **∠D** | at **D** |
| BD | **∠BAD** | at **A** (angle inside △ABD, **not** 55° from △ABC alone) |

Compute:

```text
sin D = 49.3 × sin 135° / 73  ≈  0.478
∠D ≈ 28.5°

∠BAD = 180° − 135° − 28.5° = 16.5°     ← angle at A in △ABD
```

**CRITICAL angle naming:**

- **∠ABD = 135°** — at vertex **B** (the obtuse angle in the figure shading)
- **∠BAD ≈ 16.5°** — at vertex **A** inside triangle **ABD**
- **∠BAC = 55°** — different angle, in right triangle **ABC** only

Student correction *“BAD is not 135 — ABD is!”* is **correct**. Any tutor line that sets ∠BAD = 135° − ∠ADB or confuses ∠BAD with ∠ABD is **wrong**.

Then:

```text
BD = 73 × sin(16.5°) / sin(135°)  ≈  29.3 cm
```

Equivalent booklet form after ∠D is known:

```text
sin D / 49.3 = sin 135° / 73
```

---

### Phase 3 — Trapezoid height (offset + BD, not CE)

```text
horizontal offset = DE − BC = 90 − 70.5 = 19.5 cm
h² = BD² − offset² = 29.3² − 19.5²
h ≈ 21.9 cm
```

- Height = **perpendicular distance** between parallel bases **DE** and **BC**
- **CE / EC is not the height** — it is a slanted side of the trapezoid
- Height uses **BD** as hypotenuse and **(DE − BC)** as horizontal offset

---

### Phase 4 — Area

```text
A = (BC + DE) × h / 2 = (70.5 + 90) × 21.9 / 2  ≈  1757.48 cm²
```

**Booklet final answer: ≈ 1757.48 cm²**

---

## Booklet vs cartridge numerics

Booklet rounds aggressively; cartridge keeps source-precision intermediates. **Both answer bands are valid** in MAESTRO.

| Quantity | Booklet | Cartridge (`solution_path`) |
|----------|---------|----------------------------|
| BC | 70.5 | 70.45 |
| AB | 49.3 | 49.33 |
| ∠D | 28.5° | 28.54° |
| ∠BAD | 16.5° | 16.46° |
| BD | 29.3 | 29.25 |
| offset (90 − BC) | 19.5 | 19.55 |
| h | 21.9 | 21.75 |
| **Area** | **1757.48 cm²** | **1744.99 cm²** (≈ 1757.48 with booklet-rounded h) |

Cartridge `computes_area` accepts both precise and booklet-rounded height bands.

---

## MAESTRO concept graph ↔ booklet phases

| Booklet phase | Concept IDs (order) | What student must demonstrate |
|---------------|---------------------|-------------------------------|
| Goal + parallel bases | `understands_goal` | Trapezoid BCED; DE ∥ BC; need height + bases |
| Phase 1 BC | `finds_bc_and_ab` | sin(55°) = BC/86 → BC ≈ 70.45 |
| Phase 1 AB | `finds_ab` | cos(55°) = AB/86 → AB ≈ 49.33 |
| Phase 2 setup | `sets_angle_d_sine_law` | sin D / 49.33 = sin 135° / 73 (correct pairing) |
| Phase 2 sin D | `computes_sin_d` | sin D ≈ 0.478 |
| Phase 2 ∠D | `finds_angle_d` | ∠D ≈ 28.54° |
| Phase 2 BD | `finds_bd` | BD ≈ 29.25 |
| Phase 3 height | `finds_height` | offset = 90 − BC; h² = BD² − offset² |
| Phase 4 area | `computes_area` | (BC + DE) × h / 2 |

---

## Intended student journey (pedagogy)

```text
1. Name trapezoid BCED; identify parallel sides DE and BC
2. Right △ABC: AC = 86 hypotenuse, 55° at A → BC (sin) and AB (cos)
3. △ABD: pair AD=73 with ∠ABD=135°; pair AB with ∠D — sine law
4. Find ∠D, then ∠BAD, then BD
5. Height: offset (DE−BC), then Pythagoras with BD — NOT CE
6. Area: (BC + DE) × h / 2
```

Tutor must stay on **one phase** at a time. After phase 1, **do not** keep repeating BC = 86 sin(55°) unless the student regresses to a wrong BC value.

---

## CRITICAL tutor invariants (validation checklist)

Use for `evaluateTutorReply`, claim guard, and manual session review.

| # | Invariant | Violation example |
|---|-----------|-------------------|
| 1 | ∠BAC = 55° in △ABC; right angle at **B** | cos(35°) for BC; right angle at C |
| 2 | AC = 86 is **hypotenuse** in △ABC | BC = 86 cos(55°) for opposite side |
| 3 | ∠**ABD** = 135°, not ∠BAD | “∠BAD = 135° − ∠ADB” as the main move |
| 4 | Sine law: **AD=73** opposite **135°**; **AB** opposite **∠D** | AD paired with ∠A; AB/sin D = AD/sin A |
| 5 | ∠BAD ≈ 16.5° is computed **after** ∠D | Skipping to BD without angle sum in △ABD |
| 6 | Height uses **offset = DE − BC** and **BD** | “CE is the height” |
| 7 | BC formula belongs to **phase 1 only** | Canned BC line during sine-law or height steps |
| 8 | Final area band ≈ **1745–1758 cm²** | Leak exact MC letter before mastery |

---

## Known engine failures vs booklet (do not re-blame the student)

Documented in live forensics and lazy-root-cause log:

| Symptom | Booklet says | Engine bug |
|---------|--------------|------------|
| Repeated `BC = 86 sin(55°)` mid-problem | BC once in phase 1 | `findNumericMismatchFeedback` on `finds_bc_and_ab` fires on **any** number (86, 90, 49.3, 135) while step active |
| Student says 86 / 90 / 49.3 when answering a **label** question | Use as given lengths | Interceptor treats as wrong BC guess |
| ∠BAD / ∠ABD confusion | See table above | LLM improvisation on productive turns |
| CE as height | Phase 3 offset method | Tutor not grounded; student misconception exists but tutor can introduce error first |

**Fix direction (structural):** numeric mismatch must respect **active step** and **message intent** (diagram label vs computed value). Productive sine-law → **LLM-primary** on student plane ([llm-primary-delivery.md](../technical/llm-primary-delivery.md)); misconceptions stay cartridge.

---

## Verification

```bash
# Booklet-aligned cartridge smoke
node scripts/verify-tutor-claim-guard.js

# S4Q17 evidence policy (oracle student)
node student-engine/run.js -p lazy -q s4q17 --trials 5 --save

# Live stuck student (production)
# New Session → "I'm stuck" → should scaffold phase 1, not skip menu
IDLE_BREADTH_ALL=1 node scripts/verify-student-idle-breadth.js
```

Manual replay checklist after engine changes:

1. Parallel bases DE ∥ BC → advance `understands_goal`
2. sin(55°)=BC/86 setup → credit proportion, **not** BC mismatch on “86”
3. At `sets_angle_d_sine_law`: tutor pairs **73 with 135°**, **AB with D** — never ∠BAD = 135°
4. Height step: offset 90−BC, never CE
5. No BC one-liner after `finds_ab` is LIT

---

## Reusable lesson

**S4Q17 authority lives in the booklet’s side–angle pairing and height construction.** MAESTRO’s graph decomposes that into nine steps; delivery fails when interceptors or LLM **repeat phase 1** or **swap ∠ABD and ∠BAD**. Treat this document as the **ground truth** for any S4Q17 tutor, validator, or cartridge edit.

---

## Changelog

| Date | Change |
|------|--------|
| 2026-06-25 | Initial authority doc from `Sec 4 Math SO Solutions.md` Q17 + live session forensics |
| 2026-06-25 | P0 orchestrator wiring: `numeric-mismatch-policy` (`ignore_values`, diagram-label intent), `interceptor-reply` wrap, `step-templates` cartridge-first for `trig_ratio`/`sine_law`; s4q17 `ignore_values` on BC/AB steps |