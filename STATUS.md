# MAESTRO V6 — Project Status Document

**Date**: 2026-03-16  
**Version**: Cartridge Schema V5.0  
**Server**: `localhost:3001` (Node.js / Express)  
**Data Source**: `data/cartridges/{sec3,sec4}/*.json` (sole source of truth)

---

## 1. Architecture Overview

MAESTRO V6 is a Socratic math tutor for Quebec CST exam prep. The system presents 47 exam questions (20 Sec 3 + 27 Sec 4) with interactive diagrams, guided concept tracking, and AI-powered tutoring via Grok. The architecture auto-discovers level folders (`sec3/`, `sec4/`, etc.) and tags each cartridge with `_level`.

```
Browser (SPA)              Express.js (server.js)         Grok (xAI API)
├─ Question picker    →    /api/cartridges (GET)
├─ Start session      →    /api/start (POST)
├─ Chat               →    /api/chat (POST)          →    grok-4-1-fast-reasoning
├─ Diagram (SVG)      ←    cart.diagram.svg
├─ Diagram (IMG)      ←    /images/:file
└─ Concept tracker    ←    concept_states
```

---

## 2. Production Data (`data/`)

All final production content lives exclusively in `data/`. Nothing outside this folder is required to run the application.

| Folder | Contents | Count |
|--------|----------|-------|
| `data/cartridges/sec3/` | Sec 3 JSON cartridges | 20 |
| `data/cartridges/sec4/` | Sec 4 JSON cartridges | 27 |
| `data/diagrams/sec3/` | Sec 3 SVG exports (synced from cartridges) | 40 (20 × 2 naming styles) |
| `data/diagrams/sec4/` | Sec 4 SVG exports (synced from cartridges) | 54 (27 × 2 naming styles) |
| `data/images/` | Source exam images (PNG/JPEG/GIF/WDP) | 40 |

### Data Flow
- **Cartridge JSON** = single source of truth. Contains embedded SVG, problem text, solution, concepts, guardrails, everything.
- **Standalone SVGs** in `data/diagrams/{level}/` are extracted copies of the embedded SVGs for preview/debugging. They are always synced from cartridges, never the reverse. Each SVG is written with two names: short (`s3q01.svg`) and long (`s3q01_statistics_distribution.svg`).
- **Images** in `data/images/` are extracted from the original .docx exam file and referenced by some Sec 4 cartridges.
- **Server** auto-discovers level subdirectories under `data/cartridges/`, tags each cartridge with `_level`, and supports `?level=sec3` filtering on `/api/cartridges`.

---

## 3. Cartridge Schema (V5.0)

Each cartridge JSON contains these top-level fields:

| Field | Type | Description |
|-------|------|-------------|
| `cartridge_version` | string | Always `"5.0"` |
| `question_id` | string | `q01` through `q27` |
| `question_type` | string | `linear_relations`, `geometry`, `trigonometry`, `statistics`, `algebra`, `composite`, `probability` |
| `question_title` | string | Human-readable title with question number |
| `problem_text` | string | Full problem statement |
| `strategy_overview` | string | Brief solving approach description |
| `final_answer` | string | Correct answer (hidden from student until all concepts LIT) |
| `solution_path` | array[string] | Step-by-step solution (4–28 steps depending on complexity) |
| `global_config` | object | `{ "units": "...", "locale": "quebec" }` |
| `conversation_anchors` | object | `intro_hook`, `novice_scaffold`, `engagement_response`, `clarification_responses` |
| `diagram` | object | `{ "type": "crafted_svg", "svg": "<svg...>", "description": "..." }` |
| `guardrails` | object | `{ "leakage_patterns": [...] }` — patterns to prevent answer leakage |
| `final_reflection` | array[string] | Post-solution reflection questions |
| `concept_order` | array[string] | Ordered list of concept IDs |
| `concepts` | object | Concept graph with dependencies, evidence keywords, misconceptions |
| `concept_tag` | string | Topic category label |
| `study_tip` | string | Study advice for the topic |
| `diagram_visible` | boolean | Whether diagram is shown to student |

---

## 4. Complete Cartridge Inventory (47 total: 20 sec3 + 27 sec4)

All 47 cartridges are valid JSON, have embedded SVGs, and pass leakage checks. All locale = `quebec`.

### Secondary 3 — Multiple Choice (s3q01–s3q08)

| ID | Title | Type | SVG | Steps | Concepts | Answer |
|----|-------|------|-----|-------|----------|--------|
| s3q01 | Statistical Distribution | statistics | 1,445 | 7 | 6 | D |
| s3q02 | Polynomial Expansion | algebra | 1,273 | 8 | 6 | B |
| s3q03 | Exponent Simplification | algebra | 1,013 | 7 | 5 | D |
| s3q04 | Two Triangles — Pythagorean Theorem | geometry | 1,370 | 8 | 5 | A |
| s3q05 | Surface Area of a Rectangular Prism | geometry | 873 | 6 | 5 | B |
| s3q06 | Stratified Sampling | statistics | 2,592 | 6 | 4 | A |
| s3q07 | Cone and Sphere Volume | geometry | 1,577 | 7 | 6 | D |
| s3q08 | Linear Function from Graph | linear_relations | 2,738 | 8 | 5 | C |

### Secondary 3 — Short/Long Answer (s3q09–s3q20)

| ID | Title | Type | SVG | Steps | Concepts | Answer |
|----|-------|------|-----|-------|----------|--------|
| s3q09 | Rectangle Area and Perimeter | algebra | 761 | 6 | 5 | ≈ 143.21 cm² |
| s3q10 | Exponent Reduction | algebra | 500 | 9 | 5 | 16a¹⁰b⁷/c⁵ |
| s3q11 | Rate of Change and Intercepts | linear_relations | 3,104 | 5 | 5 | Rate = −1/2 |
| s3q12 | Polynomial Simplification | algebra | 496 | 7 | 5 | 50x³ + 412x² − 358x + 75 |
| s3q13 | Weighted Average | statistics | 2,386 | 8 | 5 | 81.2 |
| s3q14 | White Border — Algebraic Areas | algebra | 2,885 | 9 | 5 | 7560x² + 1520x + 72 |
| s3q15 | The Water Tank | linear_relations | 1,386 | 6 | 5 | 1494 hours |
| s3q16 | Birdhouse Painting | geometry | 1,907 | 9 | 6 | ≈ $40.49 |
| s3q17 | Renting a School Bus | linear_relations | 3,225 | 9 | 6 | Option 2 ($24/person) |
| s3q18 | Algebraic Expressions A − B + 2C | algebra | 1,274 | 12 | 5 | −8x³ − 521x² + 273x − 31 |
| s3q19 | Statistical Choices — Enriched Program | statistics | 2,261 | 16 | 5 | 5 from each group |
| s3q20 | Trapezoidal Park — Grass Cost | geometry | 2,006 | 8 | 6 | ≈ $21,665.60 |

### Secondary 4 — Multiple Choice (q01–q10)

| ID | Title | Type | SVG | Steps | Concepts | Answer |
|----|-------|------|-----|-------|----------|--------|
| q01 | Two Linear Equations | linear_relations | 2,499 chars | 6 | 7 | A |
| q02 | Correlation Coefficient Ordering | statistics | 4,862 chars | 6 | 4 | C |
| q03 | Polynomial Equivalence | algebra | 2,085 chars | 6 | 4 | B |
| q04 | Interval of Increase | algebra | 7,077 chars | 4 | 4 | D |
| q05 | Rational Expression Simplification | algebra | 1,340 chars | 7 | 7 | C |
| q06 | Triangle — Finding an Angle | trigonometry | 1,428 chars | 7 | 6 | A |
| q07 | Quadratic Inequality | algebra | 674 chars | 9 | 6 | B |
| q08 | Scatter Plot Correlation | statistics | 12,080 chars | 5 | 4 | C |
| q09 | Right Triangle — Finding a Side | trigonometry | 1,844 chars | 7 | 5 | B |
| q10 | Right Triangle — Finding a Leg | geometry | 1,751 chars | 6 | 6 | A |

### Secondary 4 — Short Answer (q11–q16)

| ID | Title | Type | SVG | Steps | Concepts | Answer |
|----|-------|------|-----|-------|----------|--------|
| q11 | Triangle — Three Sides | trigonometry | 1,501 chars | 7 | 6 | 23° |
| q12 | Correlation Coefficient Estimation | statistics | 4,148 chars | 7 | 6 | r ≈ −0.72 |
| q13 | Rational Expression Division | algebra | 1,337 chars | 10 | 8 | (x − 6) |
| q14 | Quadratic Function from Constraints | algebra | 1,063 chars | 7 | 8 | f(x) = −1/24 (x + 2)² + 97/24 |
| q15 | Line Through a Point | geometry | 1,307 chars | 11 | 6 | A) slope = −1/4; B) y = 4x − 48 |
| q16 | Semi-Linear System and Distance | composite | 536 chars | 8 | 7 | ≈ 8.49 units |

### Secondary 4 — Long Answer (q17–q27)

| ID | Title | Type | SVG | Steps | Concepts | Answer |
|----|-------|------|-----|-------|----------|--------|
| q17 | Area of a Trapezoid | geometry | 2,206 chars | 18 | 6 | ≈ 1744.99 cm² |
| q18 | Comparing Triangle Areas | geometry | 3,883 chars | 23 | 11 | Area(JPV+VPS) ≈ 2708.52 cm² > Area(JNP+VTS) ≈ 2499.14 cm² |
| q19 | A Series of Quadratics | algebra | 4,539 chars | 28 | 7 | x = 16 |
| q20 | Area and Perimeter System | algebra | 2,407 chars | 12 | 7 | x = 2.4, y = 3 OR x = 2, y ≈ 3.67 |
| q21 | Equivalent Figures — Missing Length | algebra | 1,991 chars | 12 | 7 | 25 dm |
| q22 | Perimeter From Area | algebra | 2,101 chars | 13 | 5 | 34x − 4 |
| q23 | Game of Chance | algebra | 6,333 chars | 14 | 5 | 9 green marbles |
| q24 | Rational Expressions Equation | algebra | 1,487 chars | 14 | 9 | x = 4 |
| q25 | Points and Lines — Distance | linear_relations | 5,902 chars | 14 | 7 | ≈ 9 units (√73 ≈ 8.544) |
| q26 | Quadrilateral Properties | geometry | 5,853 chars | 25 | 10 | Yes, BCED is a parallelogram |
| q27 | Second-Degree Function Proof | algebra | 542 chars | 20 | 7 | Zeros remain x = −1 regardless of a |

---

## 5. Fixes Applied (2026-03-14 Session — Sec 4)

Seven Sec 4 cartridges were corrected during this session. All fixes are baked into the cartridge JSONs and synced to `data/diagrams/sec4/`.

| Cartridge | Issue | Fix Applied |
|-----------|-------|-------------|
| **q04** | SVG had wrong x-range (didn't show [-3, 3]) | Full SVG rebuild with correct x-range [-3,3], parabola f(x)=(x+1)²−5, domain (-2,2] |
| **q12** | Scatter plot axes lacked numeric tick labels | Added numeric tick labels (x: 1–7, y: 1–5, origin 0) |
| **q17** | Entire geometry/SVG/solution was wrong | **Full rebuild**: right triangle ABC (right-angled at B, 55° at A, AC=86cm), obtuse triangle ABD (135° at B, AD=73cm), trapezoid BCED (BC∥DE, DE=90cm). New SVG with filled gray 135° wedge, black right-angle square at B, vertex dots, sans-serif font, tighter viewBox |
| **q22** | Diagram missing strip width "3" dimension labels | Added "3" dimension labels with measurement lines |
| **q23** | solution_path had false-start steps | Cleaned solution_path, removed redundant/incorrect early steps |
| **q25** | SVG showed D(2,4) coordinate label — leaked the answer | Removed coordinate label, now shows just "D" |
| **q26** | SVG had extraneous 15° arc not in source problem | Removed 15° arc and label, preserved correct 27° and 131° |

## 5b. Fixes Applied (2026-03-16 Session — Sec 3)

Five Sec 3 cartridges were corrected after deep cross-reference audit against source materials and V6 Socratic quality standards.

| Cartridge | Severity | Issue | Fix Applied |
|-----------|----------|-------|-------------|
| **s3q03** | CRITICAL | Expression had ⁴ applied to entire fraction instead of just `(2ab⁸)`; solution_path had 3 debugging-trace steps ("Wait — recheck", "Actually the c terms") | Fixed expression, SVG, solution_path (7 clean steps), all concept descriptions/formula_explanations. c terms now cancel correctly → 1/(16a³b²⁹) |
| **s3q19** | CRITICAL | solution_path step 15 had self-contradictory hedging about Q3 convention | Cleaned step 15 to state math transparently while preserving source answer key (5 from each group) |
| **s3q05** | MEDIUM | `identifies_answer.formula_explanation` had wrong intermediate: `2(2x² + 3x + 1)` | Changed to correct `2(2x² + 4x)` |
| **s3q01** | MEDIUM | `identifies_answer` missing `misconceptions` for wrong MC answers | Added misconceptions for A (mode confusion), B (mean≠median), C (IQR vs range) |
| **s3q06** | MEDIUM | `identifies_answer` missing `misconceptions` for wrong MC answers | Added misconceptions for B (24≠20), C (30≠25), D (25.3≠26) with proportional sampling math |

---

## 6. Validation Status

| Check | Result |
|-------|--------|
| JSON validity (all 47) | **PASS** — 47/47 valid |
| SVG embedded (all 47) | **PASS** — 47/47 have `diagram.svg` |
| Cartridge ↔ Diagram sync (sec4) | **PASS** — 27/27 identical |
| Cartridge ↔ Diagram sync (sec3) | **PASS** — 20/20 extracted 2026-03-16 |
| Leakage scan (answer values in SVGs) | **PASS** — No leakage detected |
| MC misconceptions on validation concept | **PASS** — 8/8 sec3 + all sec4 have misconceptions |
| Server API (`/api/cartridges`) | **PASS** — 47 cartridges served (20 sec3 + 27 sec4) |

---

## 7. SVG Integrity Hashes

For tracking future changes. These are the MD5 hashes (first 8 chars) of each embedded SVG:

| ID | Hash | SVG Size |
|----|------|----------|
| q01 | `7380ee94` | 2,499 |
| q02 | `f5152c0f` | 4,862 |
| q03 | `a0f062ac` | 2,085 |
| q04 | `38c891ea` | 7,077 |
| q05 | `9c389847` | 1,340 |
| q06 | `56fd9809` | 1,428 |
| q07 | `53c2c794` | 674 |
| q08 | `c5ae9b38` | 12,080 |
| q09 | `08a6bc00` | 1,844 |
| q10 | `57b2cf0e` | 1,751 |
| q11 | `498a8d27` | 1,501 |
| q12 | `2dbda959` | 4,148 |
| q13 | `98f359e1` | 1,337 |
| q14 | `f5be220a` | 1,063 |
| q15 | `d4b5a999` | 1,307 |
| q16 | `a34a4c4f` | 536 |
| q17 | `b6aba701` | 2,206 |
| q18 | `aa0d63f3` | 3,883 |
| q19 | `877a9125` | 4,539 |
| q20 | `ec9834bd` | 2,407 |
| q21 | `34cf8e6a` | 1,991 |
| q22 | `679e187c` | 2,101 |
| q23 | `be987dd9` | 6,333 |
| q24 | `e6ece483` | 1,487 |
| q25 | `53bff0c4` | 5,902 |
| q26 | `f433af76` | 5,853 |
| q27 | `dd5cc3a5` | 542 |

---

## 8. Question Type Distribution

| Type | Count | Questions |
|------|-------|-----------|
| algebra | 12 | Q03, Q04, Q05, Q07, Q13, Q14, Q19, Q20, Q21, Q22, Q23, Q24, Q27 |
| geometry | 5 | Q10, Q15, Q17, Q22, Q26 |
| trigonometry | 4 | Q06, Q09, Q11, Q17 |
| statistics | 3 | Q02, Q08, Q12 |
| linear_relations | 2 | Q01, Q25 |
| composite | 1 | Q16 |

---

## 9. Concept Graph Summary

| Metric | Value |
|--------|-------|
| Total concepts across all cartridges | 280 |
| Average concepts per cartridge | 6.0 |
| Min concepts | 4 (Q02, Q03, Q04, Q08, s3q06) |
| Max concepts | 11 (Q18) |
| Total solution steps across all cartridges | 467 |
| Average steps per cartridge | 9.9 |
| Min steps | 4 (Q04) |
| Max steps | 28 (Q19) |

---

## 10. Guard Rails

Every cartridge includes `guardrails.leakage_patterns` (4–7 patterns each) that prevent the AI tutor from accidentally revealing answers. Rule #27 from SKILL.md: **SVG must NEVER reveal answer values.**

---

## 11. File Structure

```
MAESTRO_V6/
├── .env                               # API keys (xAI/Grok)
├── .gitignore
├── server.js                          # Express backend (616 lines)
├── package.json                       # maestro-v6-tutor v1.0.0
├── package-lock.json
├── SKILL.md                           # Build rules, cartridge schema, agent instructions
├── STATUS.md                          # This document
├── public/
│   └── index.html                     # Frontend SPA (3-panel layout)
├── data/
│   ├── cartridges/                    # JSON cartridges — SOURCE OF TRUTH
│   │   ├── sec3/                      # 20 Sec 3 cartridges (s3q01–s3q20)
│   │   └── sec4/                      # 27 Sec 4 cartridges (q01–q27)
│   ├── diagrams/                      # SVG exports (synced from cartridges)
│   │   ├── sec3/                      # 40 SVGs (20 × 2 naming styles)
│   │   └── sec4/                      # 54 SVGs (27 × 2 naming styles)
│   └── images/                        # Source exam images
│       └── questions_image*.png/jpeg/gif/wdp + solutions_image*.png/jpeg
├── Documentation/                     # Source reference material
│   ├── Sec 4 Math SO.docx            # Sec 4 exam document (ground truth)
│   ├── Sec 4 Math SO Solutions.docx   # Sec 4 step-by-step solutions
│   ├── Sec 4 Math SO Solutions.md     # Sec 4 solutions in markdown
│   └── Secondary3/                    # Sec 3 reference material
├── Output_Maestro/                    # Source screenshots for visual reference
│   └── Source/SOURCE_Q01-Q27.png
└── node_modules/                      # npm dependencies
```
