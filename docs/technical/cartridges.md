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
| Exam booklet | `Documentation/Secondary3/Sec 3 Math Booklet.pdf` / `.docx` | **Missing from this checkout**; expected at `Documentation/Secondary4/Sec 4 Math SO.docx` | Problem text, MC options, diagrams, given values, tips |
| Official solutions | `Documentation/Secondary3/Sec 3 Math Solutions.docx` | `Documentation/Secondary4/Sec 4 Math SO Solutions.md` | Final answer, solution path, formula explanations, known source conflicts |

Before editing any cartridge, check the exact source question and exact source solution. Sec 4 prompt, option, and diagram certification is blocked until its booklet is restored; do not infer those surfaces from the cartridge or solution file. If the source and exact math disagree, record the conflict in `docs/debug/` before changing tutoring behavior.

---

## Compilation Gate

Every cartridge is compiled before the server mutates its runtime cache. Compilation fails startup and pull-request CI when any of these invariants is violated:

- `question_id` is missing or duplicated across the bank
- `concept_order` is missing, empty, or contains a duplicate
- `concept_order` references a missing concept
- a concept is absent from `concept_order` and therefore unreachable at runtime
- `depends_on` is malformed, duplicated, or references a missing concept
- the dependency graph contains a cycle
- an optional `prompt_boundary.blocked_terms` declaration lacks non-empty `en` and `fr` arrays

Run the deterministic gate with:

```bash
npm run verify:cartridges
npm run verify:capabilities
npm run verify:certifications
```

The compiler intentionally permits multiple dependency roots because some shipped question graphs expose independent observations before convergence.

The capability gate executes each concept's declared positive evidence through the canonical dispatcher in English and French, rejects unrelated evidence in both locales, validates supported validator contracts, and checks the generated 312-concept matrix for drift. Regenerate the matrix after an intentional cartridge capability change with `npm run write:capabilities`.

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
- **Prompt boundary** — optional concept-level terms that the tutor must not prompt while the current checkpoint remains active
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

### How Understanding is Detected (structural first)

Checks run in parallel; first valid wins. **Core math uses declarative + shared lib** (see architecture.md):

- Setup without keyword lists: `proportion_validation` (sine_law, trig_ratio, product_formula, solve_relation) → `hasProportionSetupEvidence` / parsers in lib/proportion-evidence.js.
- Numeric-required: setup → partial (clean nudge via shouldPreferComputeNudge + buildProportionComputeNudge); value completes.
- Other: numeric_validation, rational_form_validation, validation_pattern, evidence_implications.
- Test the shipped getNext + classify + nudge path: `snapshotBlockedStepTurn` (with buildSessionAtBlockedConcept).

LLM judge is additive. Keywords are secondary fallback.

Author declarative specs; extend lib/ parsers, not per-cartridge keyword bloat for core procedures. Numeric tolerances tight; setup evidence separate from result.

The generated capability matrix lives at `docs/generated/capability-coverage.md` with a full-fidelity JSON companion. It records validator, accepted positive evidence, negative behavior, contradiction and equivalent-form handling, boundary/tolerance behavior, reply guards, dependents, and deterministic/behavioral status for every concept.

The executable L1 gate lives at `scripts/verify-l1-certification.js`, with generated JSON and Markdown evidence under `docs/generated/l1-certification.*`. It exercises two authored accepted forms and an unrelated negative in both locales for every concept, plus keyword, numeric, and regex boundaries and one contradictory final answer per cartridge. Run `npm run verify:l1`; regenerate intentional evidence changes with `npm run write:l1`.

The L2 replay gate lives at `scripts/verify-l2-replays.js`, with generated transcripts under `docs/generated/l2-replays.*`. It initializes the production graph shape, classifies authored student evidence, advances through `applyOrchestratorAdvancement`, and requires complete, byte-identical two-pass replays in English and French. Run `npm run verify:l2`; regenerate intentional transcript changes with `npm run write:l2`.

The generated per-cartridge L0-L4 registry lives at `docs/generated/cartridge-certification.md`, also with a JSON companion. `npm run verify:certifications` proves that registry matches current source availability and capability evidence; it does not grant release clearance. `npm run gate:certifications` is the blocking release command and fails until every discovered cartridge is certified. Regenerate intentional registry changes with `npm run write:certifications`.

### Checkpoint Recovery

Complex concepts can define `recovery_scaffold` as a bilingual `{en, fr}` field. MAESTRO uses it when the active concept is still blocked and the student reply does not advance the graph or match a specific misconception. Keep this scaffold short: name the current checkpoint, correct the direction, and ask for one next micro-action. Do not use it as a keyword bucket or as a final-answer reveal.

Do not substitute `formula_explanation` as a generic student-visible recovery message. Formula explanations often contain answer-bearing solution math; recovery scaffolds must be authored separately when a concept needs flow help.

### Prompt Boundaries

A concept may declare `prompt_boundary.blocked_terms` as bilingual non-empty `en` and `fr` arrays. While that concept is active, the shared tutor claim guard rejects questions or action prompts that mention those terms. Explicit redirects that defer the blocked topic and return the student to the active checkpoint remain valid.

Use this field for progression ordering, not factual correctness. Keep question names, geometry labels, and other cartridge-specific terms in cartridge data; do not add question IDs or those terms to the shared guard.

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
