# Cartridges

A **cartridge** is a JSON file that contains everything MAESTRO needs to tutor one exam question. It is the single source of truth — the problem, the diagram, the solution path, the concept graph, the hints, the misconceptions, and the guardrails are all in one place.

**MAESTRO ships with 47 cartridges** built from real Quebec CST exam materials:

- 20 Secondary 3 questions (`s3q01` – `s3q20`)
- 27 Secondary 4 questions (`s4q01` – `s4q27`)

Cartridges live in `data/cartridges/sec3/` and `data/cartridges/sec4/`.

Production availability can be runtime-filtered with `MAESTRO_PRODUCTION_EXCLUDED_CARTRIDGES`, but there are no default exclusions. S4Q07 was source-corrected to the non-strict inequality `2x² + 3x − 1 ≥ 1`, so all 47 cartridges are production-visible unless exclusions are configured explicitly.

---

## Source Document Reference

`data/cartridges/**/*.json` is the runtime tutoring source of truth. The upstream exam/source evidence used to verify or repair a cartridge lives here:

| Source | Secondary 3 | Secondary 4 | Used for |
|---|---|---|---|
| Exam booklet | `Documentation/Secondary3/Sec 3 Math Booklet.pdf` / `.docx` | `Documentation/Secondary4/Sec 4 Math SO.docx` | Problem text, MC options, diagrams, given values, tips |
| Official solutions | `Documentation/Secondary3/Sec 3 Math Solutions.docx` | `Documentation/Secondary4/Sec 4 Math SO Solutions.docx` / `.md` | Final answer, solution path, formula explanations, known source conflicts |

Before editing any cartridge, check the exact source question and exact source solution. If the source and exact math disagree, record the conflict in `docs/debug/` before changing tutoring behavior.

---

## What a Cartridge Contains

### The Problem
- **Problem text** — verbatim from the official exam booklet, including all multiple-choice options (A/B/C/D) exactly as printed
- **Final answer** — the correct answer (hidden from the student until all concepts are mastered)
- **Solution path** — step-by-step solution (AI context only, never shown to the student)
- **Diagram** — inline SVG vector drawing or reference to a source image

### The Pedagogy
- **Concept graph** — a dependency chain of everything the student needs to understand (see below)
- **Escalating hints** — 3-level scaffold per concept: redirect → simplified question → direct walkthrough
- **Recovery scaffold** — optional concept-level checkpoint correction for wrong, drifting, or no-progress replies when no exact misconception trigger matches
- **Misconceptions** — known wrong answers sourced from the exam's distractors, with targeted corrections
- **Intro hook** — the tutor's opening message, written in the Socratic style
- **Engagement response** — how to handle "I'm bored" / "skip this" / "just give me the answer"

### The Guardrails
- **Leakage patterns** — phrases the tutor must never say directly (the answer, key steps, intermediate results)
- **Validation pattern** — regex matching the correct final answer (used for the last concept check)

---

## The Concept Graph

Every problem is modeled as a **dependency graph** — a chain of concepts the student must demonstrate understanding of, in order. The concept tracker on the right side of the screen reflects this live.

### Concept States

```
UNLIT  ──(prerequisites met)──→  BLOCKED  ──(student demonstrates)──→  LIT
```

| State | What it means | What the tutor does |
|---|---|---|
| **⬜ Unlit** | Prerequisites not yet met | Not addressed — invisible to active guidance |
| **🔶 Blocked** | Ready to explore — all prerequisites are LIT | Tutor asks guiding questions here |
| **✅ Lit** | Student demonstrated understanding | Unlocks the next concept(s) |

When a concept lights up, any concept whose prerequisites are now fully met becomes active immediately. A single well-reasoned student message can cascade through multiple concepts at once.

### Example: "Renting a School Bus" (s3q17, 6 concepts)

```
understands_goal
      ↓
finds_option1_rule ──→ identifies_option1_cost
finds_option2_rule ──→ identifies_option2_cost
                              ↓ (both)
                    compares_and_concludes
```

The tutor cannot ask about costs until the student understands the rental rules. The comparison question comes last, only after both costs are understood. This sequencing is enforced automatically.

### How Understanding is Detected

Several checks run in parallel -- **whichever fires first** advances the concept:

1. **Keyword matching** -- the server checks the student's message against a curated list of evidence keywords. Works fully offline, always deterministic. Numbers use digit-boundary checks (so "16" won't accidentally match inside "160").

2. **Numeric validation** -- concepts can define `numeric_validation.expected` and `numeric_validation.tolerance` for computed intermediate values. The matcher reads localized number formats (`1 754`, `1,754`, `1754ish`) and advances the concept only when a number in the student's message is within tolerance. Optional `reject_bands` reject specific wrong-value bands even inside tolerance (lazy rounding). Set `evidence_requires_numeric: true` when only a computed value should light the concept.

3. **Proportion validation** -- declarative setup matchers in `lib/proportion-evidence.js`, configured per concept:
   - `proportion_validation.type: "sine_law"` with `pairs` for side-angle pairing (S4Q17 sine-law setup).
   - `proportion_validation.type: "trig_ratio"` with `fn`, `angle`, `numerator`, `denominator` for SOH-CAH-TOA setup (S4Q17 `finds_bc_and_ab` / `finds_ab`).
   - Prefer extending these parsers over adding keyword phrases for proportion notation.

4. **Rational form validation** -- `rational_form_validation.type: "factored_fraction"` for equivalent factored rational expressions (S4Q24).

5. **Validation pattern** -- final-answer or tightly formatted concepts can use `validation_pattern` when regex evidence is safer than keyword evidence.

6. **LLM-as-Judge** -- the AI evaluates the student's reasoning and appends a hidden structured judgment to its response. The server parses this and strips it before the student sees anything.

7. **Evidence implications** -- cartridge-level `evidence_implications` can credit a parent setup concept when downstream child evidence appears in the same message (skip-ahead credit without engine hardcoding).

**Evaluation rules baked into the AI**: A question ("is it inverse?") is not evidence. Repeating the tutor's words without adding reasoning does not count. Paraphrasing counts. Partial reasoning with correct direction counts.

Numeric validation is evidence, so author it carefully. Do not set a tolerance so wide that nearby source givens, angles, option numbers, or common wrong paths can accidentally light the concept. For setup concepts, prefer formula/relationship evidence plus a narrow numeric tolerance, or require explicit keyword evidence with `llm_judge_requires_evidence` when over-credit is risky.

### Checkpoint Recovery

Complex concepts can define `recovery_scaffold` as a bilingual `{en, fr}` field. MAESTRO uses it when the active concept is still blocked and the student reply does not advance the graph or match a specific misconception. Keep this scaffold short: name the current checkpoint, correct the direction, and ask for one next micro-action. Do not use it as a keyword bucket or as a final-answer reveal.

Do not substitute `formula_explanation` as a generic student-visible recovery message. Formula explanations often contain answer-bearing solution math; recovery scaffolds must be authored separately when a concept needs flow help.

---

## Diagram Types

Each cartridge has one of three diagram configurations:

| Type | When used | What you see |
|---|---|---|
| **Crafted SVG** | Geometry, charts, data tables | Inline vector diagram traced from the source exam |
| **Source image** | Complex figures that are not practical to trace | PNG extracted directly from the official exam booklet |
| **Formula mode** | Algebra-only questions (13 total) | No diagram panel — enhanced formula rendering instead |

MAESTRO has 13 **formula-mode** questions (5 in Sec 3, 8 in Sec 4) where a diagram would add nothing — the problem is a pure algebraic expression. These questions display the formula at a larger size with generous spacing.

---

## The 47 Questions

### Secondary 3 — 20 Questions

| ID | Title | Topic | Format | Concepts |
|---|---|---|---|:---:|
| s3q01 | Statistical Distribution | Statistics | MC | 6 |
| s3q02 | Polynomial Expansion | Algebra | MC | 6 |
| s3q03 | Exponent Simplification | Algebra | MC | 5 |
| s3q04 | Two Triangles — Pythagorean | Geometry | MC | 5 |
| s3q05 | Rectangular Prism Surface Area | Geometry | MC | 5 |
| s3q06 | Stratified Sampling | Statistics | MC | 4 |
| s3q07 | Cone and Sphere Volume | Geometry | MC | 6 |
| s3q08 | Linear Function from Graph | Linear Relations | MC | 5 |
| s3q09 | Rectangle Area/Perimeter | Algebra | Short | 7 |
| s3q10 | Exponent Reduction | Algebra | Short | 5 |
| s3q11 | Rate of Change / Intercepts | Linear Relations | Short | 5 |
| s3q12 | Polynomial Simplification | Algebra | Short | 7 |
| s3q13 | Weighted Average | Statistics | Short | 5 |
| s3q14 | White Border — Algebraic Areas | Algebra | Short | 7 |
| s3q15 | The Water Tank | Linear Relations | Short | 5 |
| s3q16 | Birdhouse Painting | Geometry | Long | 6 |
| s3q17 | Renting a School Bus | Linear Relations | Long | 6 |
| s3q18 | Algebraic Expressions A−B+2C | Algebra | Long | 5 |
| s3q19 | Statistical Choices | Statistics | Long | 16 |
| s3q20 | Trapezoidal Park — Grass Cost | Geometry | Long | 6 |

### Secondary 4 — 27 Questions

| ID | Title | Topic | Format | Concepts |
|---|---|---|---|:---:|
| s4q01 | Perpendicular Lines | Linear Relations | MC | 7 |
| s4q02 | Correlation Ordering | Statistics | MC | 4 |
| s4q03 | Binomial Square | Algebra | MC | 4 |
| s4q04 | Interval of Increase | Algebra | MC | 4 |
| s4q05 | Rational Expression | Algebra | MC | 7 |
| s4q06 | Sine Law — Angle | Trigonometry | MC | 6 |
| s4q07 | Quadratic Inequality | Algebra | MC | 6 |
| s4q08 | Scatter Plot Correlation | Statistics | MC | 4 |
| s4q09 | Right Triangle — Side | Trigonometry | MC | 5 |
| s4q10 | Pythagorean Theorem — Leg | Geometry | MC | 6 |
| s4q11 | Triangle — Three Sides | Trigonometry | Short | 6 |
| s4q12 | Correlation Estimation | Statistics | Short | 6 |
| s4q13 | Rational Division | Algebra | Short | 8 |
| s4q14 | Quadratic from Constraints | Algebra | Short | 8 |
| s4q15 | Slope Perpendicular | Geometry | Short | 6 |
| s4q16 | Semi-Linear System | Composite | Short | 7 |
| s4q17 | Trapezoid Area | Geometry | Long | 6 |
| s4q18 | Comparing Triangle Areas | Geometry | Long | 7 |
| s4q19 | Series of Quadratics | Algebra | Long | 7 |
| s4q20 | Area + Perimeter System | Algebra | Long | 7 |
| s4q21 | Equivalent Figures | Algebra | Long | 7 |
| s4q22 | Perimeter From Area | Algebra | Long | 5 |
| s4q23 | Game of Chance | Algebra | Long | 5 |
| s4q24 | Rational Equation | Algebra | Long | 9 |
| s4q25 | Points + Lines Distance | Linear Relations | Long | 7 |
| s4q26 | To Be or Not to Be a Parallelogram | Geometry | Long | 10 |
| s4q27 | Second-Degree Proof | Algebra | Long | 7 |

### Content Stats

| Metric | Value |
|---|---|
| Total cartridges | 47 |
| Production-visible cartridges | 47 by default |
| Total concepts | 309 |
| Average concepts per question | 6.6 |
| Min / Max concepts | 3 / 16 (s4q04 / s3q19) |
| Total solution steps | 447 |
| Average solution steps | 9.5 |
| Formula-mode questions | 13 (5 Sec 3, 8 Sec 4) |
| Questions with SVG diagrams | 34 |
| Questions with source images | 0 |

---

## Adding a New Cartridge

Drop a valid JSON cartridge file into `data/cartridges/sec3/` or `data/cartridges/sec4/` and restart the server. MAESTRO auto-discovers all cartridges at startup.

Adding a new level (e.g., Sec 5) is just creating the folder `data/cartridges/sec5/` and dropping JSON files inside — no code changes needed.
