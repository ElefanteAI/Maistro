# SKILL: MAESTRO V6 — Cartridge-Based Socratic Math Tutor (v3.1)

**Purpose**: Full-stack pattern for building, diagramming, and running V6-schema cartridges with Grok.  
**Validated on**: 47 Quebec CST problems — 20 Sec 3 (s3q01–s3q20) + 27 Sec 4 (q01–q27), all playable end-to-end.  
**Schema**: V6.0 (see `docs/MAESTRO.md` for complete technical documentation).  
**New in v3.1**: Concept Engine v2 (Unicode normalization, dual pipeline, boundary matching, session lifecycle), lessons 44–49.

---

## 1. System Architecture

```
Browser (SPA)              Express.js (server.js)         Grok (xAI API)
├─ Question picker    →    /api/cartridges (GET)
├─ Start session      →    /api/start (POST)
├─ Chat               →    /api/chat (POST)          →    grok-4-1-fast-reasoning
├─ Diagram (SVG)      ←    cart.diagram.svg
├─ Diagram (IMG)      ←    /images/:file
└─ Concept tracker    ←    concept_states
```

### Key Files
| File | Role |
|------|------|
| `server.js` | Express backend — cartridge loader (auto-discovers level subdirs), Grok chat, concept engine, session store |
| `public/index.html` | Frontend SPA — 3-column layout, diagram pane, chat, concept tracker (groups questions by level) |
| `data/cartridges/sec3/*.json` | 20 Sec 3 cartridge JSONs (s3q01–s3q20) |
| `data/cartridges/sec4/*.json` | 27 Sec 4 cartridge JSONs (q01–q27) |
| `data/diagrams/{sec3,sec4}/` | Extracted SVGs from cartridges (synced, 2 naming styles each) |
| `data/images/` | Extracted PNGs/JPEGs from source .docx (Sec 4 questions) |

---

## 2. Input Requirements

| Input | Format | Description |
|-------|--------|-------------|
| Problem text | .docx or plain text | The exam question with any diagrams |
| Solution | .docx with step-by-step work | Joe's pedagogical solution |
| Extracted images | PNG/JPEG | Diagrams from .docx (via `scripts/extract_images.py`) |
| Image-to-question mapping | See REQUIREMENTS.md §0.3 | .docx images do NOT map by number |

---

## 3. Cartridge Schema (V6)

Every cartridge JSON must contain:

```json
{
  "cartridge_version": "6.0",
  "question_id": "q01",
  "question_type": "linear_relations|geometry|trigonometry|statistics|algebra|probability",
  "question_title": "Human-readable title (Q01)",
  "problem_text": "Full problem statement with formatting",
  "strategy_overview": "Brief description of the solving approach",
  "final_answer": "The correct answer (hidden from student until all concepts LIT)",
  "solution_path": ["Step 1: ...", "Step 2: ...", ...],
  "global_config": { "units": "cm²|none", "locale": "quebec" },
  "conversation_anchors": { ... },
  "diagram": { ... },
  "guardrails": { "leakage_patterns": [...] },
  "final_reflection": ["Question 1?", "Question 2?", ...],
  "concept_order": ["concept_a", "concept_b", ...],
  "concepts": { ... }
}
```

---

## 4. Building the Concept Graph

### 4.1 Identify Concepts from Solution Steps
Read Joe's solution. Each logical "aha" moment = one concept node.

**Rules**:
- First concept is always `understands_goal` (no dependencies)
- Last concept is always `identifies_answer` (depends on the penultimate concept)
- Middle concepts follow the solution path order
- A concept that requires TWO prior results has TWO `depends_on` entries

### 4.2 Example Dependency Patterns

**Linear chain** (Q01 — 7 concepts):
```
understands_goal → isolates_y_line1 → identifies_slope1
                 → isolates_y_line2 → identifies_slope2
                                         ↓             ↓
                                    checks_relationship → identifies_answer
```

**Multi-phase** (Q18 — 11 concepts, 4 triangle phases):
```
understands_goal → finds_JP → area_JNP ─────────────┐
                 → finds_VS → area_VTS ──→ sum_A ───→ compares_areas → identifies_answer
                 → area_VPS ─────────────┐           ↑
                 → finds_PV → finds_angle_VJP → area_JPV → sum_B ─┘
```

### 4.3 Concept Node Schema
```json
{
  "concept_id": {
    "description": "what the student demonstrates",
    "evidence_keywords": ["keyword1", "keyword2"],
    "depends_on": ["prior_concept_id"],
    "state": "UNLIT",
    "formula_explanation": "Detailed math walkthrough for the tutor to use as a hint",
    "misconceptions": { "wrong_idea": "correction response" }
  }
}
```

- **evidence_keywords**: words/phrases that indicate the student understands this concept. Used by the server to auto-advance concept state.
- **misconceptions**: common wrong answers and how to redirect. Only needed on tricky concepts.
- **validation_pattern**: regex for the final answer concept (e.g., `"\\b[Aa]\\b"` for MC questions).

---

## 5. Writing Conversation Anchors

### 5.1 Required Sections
```json
"conversation_anchors": {
  "intro_hook": "Opening message that presents the problem and asks the first question",
  "novice_scaffold": {
    "opening": "Empathetic acknowledgment for struggling students",
    "first_question": "The simplest possible first step as a question",
    "options": "Hint for the first question"
  },
  "engagement_response": {
    "empathy": "Validate the student's frustration",
    "why_it_matters": "Real-world connection to motivate",
    "choices": ["Skip option", "Try one more thing option", "Just the answer option"]
  },
  "clarification_responses": { "topic": "Quick definition or explanation" }
}
```

### 5.2 Tone Guidelines (Joe's Framework)
- Use "you" and "we" — conversational, not academic
- Bold key terms with `**double asterisks**`
- End messages with a question to keep the conversation moving
- Never condescend — phrases like "it's easy" or "you should know this" are forbidden

---

## 6. Diagram Engine

### 6.1 Two Diagram Types

| Type | `diagram.type` | Field Used | Count |
|------|----------------|------------|-------|
| **Source Image** | `source_image` | `diagram.image_file` → served at `/images/:file` | 15 questions |
| **Crafted SVG** | `crafted_svg` | `diagram.svg` → inline SVG string | 12 questions |

### 6.2 SVG Design Standards
- **ViewBox**: `0 0 720 480` (landscape) or custom
- **Background**: `#faf8f4` (warm paper tone)
- **Grid**: `#d4cfc6`, stroke-width 0.5
- **Axes**: `#3a3a3a`, stroke-width 1.5, with arrow markers
- **Labels**: `Georgia, serif`, `#172121`
- **Primary color**: `#b64828` (warm red)
- **Secondary**: `#1a6b62` (teal)
- **Tertiary**: `#d2a73b` (gold)
- **Points**: r=5 circles, labels offset
- **Shaded regions**: color at opacity 0.15
- **Never**: dark backgrounds, text-only fallbacks, wrong image references
- **Canvas utilization**: All crafted SVGs MUST achieve ≥40% area utilization (content bounding box vs viewBox). For formula displays, shrink the viewBox to fit content with ~10% padding margins rather than scattering small content in a large canvas. For geometry, calculate vertex coordinates that fill 80-90% of the canvas. Run `scripts/audit_svg_space.py` to verify — zero BAD flags allowed before deploy.

### 6.3 Four Renderer Categories

| Category | Questions | Primitives |
|----------|-----------|------------|
| **COORDINATE_GRID** | Q01, Q07, Q14, Q15, Q16, Q27 | `drawGrid()`, `plotLine()`, `plotParabola()`, `plotPoint()`, `shadedRect()`, `dashedVLine()` |
| **SCATTER_PLOT** | Q02 | `miniScatterPanel()` with seeded RNG |
| **FORMULA_DISPLAY** | Q03, Q05, Q13, Q24 | `fractionBox()`, `formulaTitle()`, `mcqOptions()`, `factorArrows()` |
| **DATA_TABLE** | Q23 | `tableGrid()`, `coloredCircle()` |

### 6.4 Running the Engine
```bash
node scripts/generate_all_diagrams.js   # → data/diagrams/q##.svg (12 files)
node scripts/update_cartridge_diagrams.js # → patches all 27 cartridge JSONs
```

### 6.5 Image Mapping (CRITICAL)
.docx image numbers do NOT correspond to question numbers. The mapping is in REQUIREMENTS.md §0.3. Examples:
- Q04 → `questions_image18.png` (NOT image4)
- Q06 → `questions_image19.png` (NOT image6)
- images 1–8 are headers/decorations, NOT questions

### 6.6 Vector Tracing Protocol (mandatory for ALL geometry questions)

For any question whose source contains an INCLUDEPICTURE or diagram:

1. **Never use source PNG in the final cartridge**.
2. **Step 1 — Topology Audit**: Run OCR + manual topology audit on the source image. Record:
   - Exact point coordinates (relative to viewBox)
   - Every segment + its label + unit
   - Every angle arc + vertex owner
   - Incidence graph (which points connect to which)
   - Shaded regions
3. **Step 2 — SVG Generation**: Generate SVG using only the audited data (no inference).
   - Lock every label to its exact segment/vertex.
   - Use `viewBox="0 0 720 480"` or custom.
   - Minimum label size 14 pt equivalent.
   - All symbols (√, fractions, °, cm) rendered with Unicode or `<text>` paths.
4. **Step 3 — Self-Audit Gate** before saving:
   - Numeric drift = 0 (no 90° invented, no 64 cm moved)
   - **Subtraction check**: extract all SVG labels → compare BOTH ways against source → zero extra, zero missing
   - **"?" check**: if source has unknown-angle or unknown-side markers, SVG must include them
   - Legibility test: zoom 50 % → still readable
   - Topology test: every source connection present
   - **Visual angle test**: for every labeled angle X°, compute the actual visual angle at that vertex using dot-product and confirm |visual − X| < 5°
5. If any gate fails → regenerate SVG and log "topology hallucination".

**Renderer categories now include**:
- **GEOMETRY_TRACER** (new) for Q06, Q09–Q11, Q17–Q18, Q25–Q26.

### 6.7 Hallucination Causes & Prevention

- **Root cause**: raster → text pipeline loses incidence graph.
- **Prevention**: mandatory topology audit + numeric lock before SVG output.
- **New guardrail in generate_all_diagrams.js**: if `question_type` contains "geometry" or "trigonometry", force GEOMETRY_TRACER path and run the 3-step audit.

---

## 7. Guardrails

### 7.1 Leakage Patterns
Include any phrase that would reveal the answer:
- The answer itself ("answer is A", "the area is 745")
- Key intermediate results that give it away
- Method names that are too specific ("product of slopes is -1")

### 7.2 The System Prompt Enforces These
The server injects: `"NEVER say these phrases directly: [patterns]. Guide the student to discover them."`

---

## 8. Server Internals

### 8.1 Concept Engine Flow
1. Student sends message → `advanceConcepts()` checks evidence keywords
2. Matching keywords → concept state BLOCKED → LIT
3. Cascade: if all `depends_on` of an UNLIT concept become LIT, it moves to BLOCKED
4. System prompt rebuilt with current states → sent to Grok
5. Grok replies as Socratic tutor, guided by concept states

### 8.2 Grok Configuration
- Model: `grok-4-1-fast-reasoning`
- Base URL: `https://api.x.ai/v1`
- Temperature: 0.4, max_tokens: 1500
- Falls back to `buildLocalTutorReply()` if API key missing or API fails

### 8.3 Session Management
- In-memory Map keyed by `sessionId:cartridgeId`
- History capped at 30 messages (sliding window)
- `/api/start` resets the session and sends `intro_hook`
- `/api/reset/:id` deletes the session

---

## 9. Lessons Learned (27 Cartridges)

1. **Q18 is the hardest** — 11 concepts, 4 phases. Topology lives in the image, not text. Break complex problems into phases.
2. **MC questions need all options** — include distractor analysis in misconceptions.
3. **Image mapping is treacherous** — .docx image numbers ≠ question numbers. Always trace via XML.
4. **Proof questions** (Q26, Q27) need special concept nodes for "states what to prove" and "concludes proof".
5. **Units matter** — `global_config.units` must match the problem (cm², none, etc.).
6. **Evidence keywords should be generous** — include synonyms and partial phrases.
7. **`depends_on` must never create cycles** — always a DAG (directed acyclic graph).
8. **Dark SVG backgrounds are forbidden** — the old text-on-dark-rect "diagrams" were the root cause of the visual crisis.
9. **Two diagram types is the right architecture** — source images for questions that have real figures, crafted SVGs for everything else. No fallback garbage.
10. **OCR is insufficient for geometry** — must add manual incidence-graph audit per §6.6.
11. **Vector tracing is now mandatory** — PNG fallback forbidden for geometry.
12. **Legibility gate** (≥14 pt) prevents Q05/Q13-style failures.
13. **Welcome-text copy-paste bug** fixed by question-id guard in intro_hook builder.
14. **Math-symbol rendering** now requires Unicode/KaTeX in every tip and SVG label.
15. **Policy drift** prevented by forcing every change through the §6.6 protocol.
16. **NEVER infer missing labels** — if a measurement is not visible in the source image, it does not exist. Adding "plausible" values (e.g. 90 cm, 60°) is hallucination. The SVG must contain ONLY what the source shows, nothing more.
17. **Subtraction audit is mandatory** — after generating an SVG, extract every label (`grep -oE "[0-9]+°|\?|[0-9]+ cm"`) and compare the output list against the source. Check BOTH directions: (a) every source label is present, (b) every SVG label exists in the source. Extra labels = hallucination.
18. **"?" markers are pedagogically critical** — exam diagrams mark the unknown quantity the student must find. A missing "?" changes the problem. Always check the source for "?" markers on angles or sides.
19. **Visual angle fidelity** — if the SVG labels an angle X°, the visual angle at that vertex MUST approximate X° (±5°). Verify with dot-product calculation before committing. Place vertices using trigonometric constraints, never by hand-guessing pixel positions.
20. **MC options are sacred** — all four multiple-choice options MUST come from the source document verbatim. Never generate, paraphrase, or "improve" distractors. The exam author designed each distractor to catch a specific misconception (see §12.5).
21. **Correct answer ≠ correct cartridge** — a cartridge can have the right `final_answer` while all three distractors are hallucinated. This passed casual review for 5 cartridges. Always verify ALL options against source, not just the correct one.
22. **Never restructure question type** — if the source asks "Which statement is true?" with 4 measurement statements, the cartridge must preserve that structure. Converting to "What is the value of X?" destroys multi-segment reasoning and fabricates meaningless distractors.
23. **One bad number cascades everywhere** — Q04 had endpoint "3" instead of source "2". This single error propagated into solution_path, concepts, misconceptions, guardrails, and final_reflection. When fixing a content error, grep the entire cartridge for the wrong value.
24. **Automated integrity gate is mandatory** — run `validate_integrity.py` after every cartridge edit. Zero CRITICAL issues allowed before deploy. See §12.6.
25. **Canvas utilization is measurable** — SVGs with <40% area usage (text anchors vs viewBox) create an "empty classroom whiteboard" effect. The fix is NOT to enlarge content indiscriminately — formula SVGs should shrink their viewBox, geometry SVGs should recalculate vertices to fill the canvas, and tables should expand their grid. Run `audit_svg_space.py` after every SVG edit. 12 out of 27 cartridges failed the first audit (some at 6%!).
26. **NEVER fabricate graphs for text-only questions** — if the source has NO [IMAGE] tag, the SVG must only typeset the formula/equation. Drawing a plotted curve for a text-only question creates fabricated content that often leaks the solution (e.g., showing intersection points that ARE the answer). Fixed: Q07 (inequality graph → equation display), Q14 (parabola → constraints display), Q15 (plotted lines → equation), Q16 (curves + intersection → system display), Q27 (4 parabolas → function formula).
27. **An SVG diagram must NEVER reveal answer values** — every labeled coordinate, intersection point, slope value, or "shared zero" in the SVG is a potential solution leak. The student should only see the GIVEN information from the source. Derived quantities (computed intersections, roots, slopes, ellipse axes) must not appear. Fixed: Q12 (pre-drawn ellipse = solution method), Q19 (readable grid exposing H=16), Q25 (computed point D(2,4) displayed).
28. **Geometry diagrams need ALL source points** — when the source references N points in the options/question (e.g., A, B, C, D), the SVG must show all N points. Simplified 3-point triangles when the source has 4-point constructions (altitude foot, perpendicular foot) leave students unable to visualize what the options are asking about. Fixed: Q09 and Q10 (added missing point C with altitude construction).
29. **Content fidelity audit must cross-reference source document** — previous audits checked MC option text (validate_integrity.py) and canvas space (audit_svg_space.py) but NEVER verified whether SVG visual content matched the source. Three layers of verification are now required: (1) text fidelity, (2) visual content fidelity, (3) solution non-leakage. Run `fix_svg_content_audit.py` as reference for the fix methodology.

---

## 10. Content Governance

The main failure mode in MAESTRO is not syntax or rendering. It is **premature information disclosure** across multiple surfaces.

### 10.1 Surface Contracts

Each surface must have a narrow job:

| Surface | Allowed | Forbidden |
|--------|---------|-----------|
| Problem panel | Faithful source text | Study tips, coaching, inferred summaries |
| Diagram | Structural visual information ONLY | Formula boxes, answer spoilers, worked hints, coaching captions. No numbers moved, no angles invented, no extra labels, no hallucinated measurements. |
| Title / labels | Neutral identification | Method names that collapse the problem too early |
| Tutor opening | Orientation + one guiding question | Restating the prompt, naming the method, announcing the answer |
| Metadata | Internal organization | Assuming it is safe to display verbatim |

### 10.2 Common Systemic Failure Pattern

Most leakage bugs come from the same pattern:

1. One layer adds "helpful" explanation.
2. Another layer assumes metadata is safe to display.
3. A fallback path bypasses the stricter path.
4. A maintenance script re-injects older wording later.

The result is not one bug. It is a **policy drift problem**.

### 10.3 Design Rule

When editing MAESTRO, optimize for **information timing**, not just correctness.

- Correct math delivered too early is still a bad output.
- A neutral label is usually better than an explanatory label.
- If a field can reach the UI, assume it is user-facing content.
- If a script can regenerate content, it is part of the policy surface.

---

## 11. Regression Audit Workflow

When fixing any diagram issue:

1. Run topology audit on source image (per §6.6).
2. Regenerate SVG with GEOMETRY_TRACER if applicable.
3. Re-inject via `update_cartridge_diagrams.js`.
4. Restart server.
5. Verify live in browser (not just JSON).
6. Update SKILL.MD with new lesson if pattern repeats.

When fixing a future content-quality issue, do not patch only the visible symptom.

### 11.1 Audit All Ingress Paths

Check the same concept across:

- cartridge JSON fields
- SVG/image generation scripts
- frontend rendering
- server prompt builders
- fallback response builders
- maintenance/update scripts

### 11.2 Fix at the Right Layer

- If the bug is repeated in many questions, patch the generator or updater.
- If the bug is about display, patch the renderer.
- If the bug is about tutoring behavior, patch both the main prompt path and the fallback path.
- If the bug can be reintroduced by a script, patch the script too.

### 11.3 Verify the Live App

Do not stop at file edits.

Minimum verification:

1. regenerate assets if generation code changed
2. re-inject or rebuild derived data
3. restart the server
4. inspect live API payloads
5. inspect at least one representative question in the browser

This project is especially vulnerable to false confidence from source-only verification.

---

## 12. Content Integrity Protocol (MANDATORY)

This section addresses the most dangerous failure mode in MAESTRO: **content hallucination in multiple-choice options and question structure**. Unlike diagram bugs (which are visible), hallucinated options look plausible and often preserve the correct answer while fabricating all distractors.

### 12.1 The Hallucination Pattern

Observed failure mode across 5 cartridges (Q04, Q05, Q07, Q09, Q10):

1. The **correct answer** matches the source document.
2. The **distractors** (wrong options) are fabricated — plausible-looking but not from the source.
3. Source distractors test **specific misconceptions** (e.g., inverting numerator/denominator, confusing open/closed brackets, swapping sign of roots).
4. Fabricated distractors test **nothing meaningful** — they are random variations that don't correspond to any real student error.

**Why this is catastrophic**: The correct answer still works, so the bug passes casual review. But the pedagogical value of the distractors — which reveal *how* students think incorrectly — is destroyed.

### 12.2 Source-First Workflow

Before creating or editing ANY cartridge:

1. **Read the source document** — Sec 4: `tmp/doc_extract.txt`; Sec 3: `tmp/sec3_extract/booklet.md` — for the exact question text.
2. **Read the solutions** — Sec 4: `Documentation/Sec 4 Math SO Solutions.md`; Sec 3: `tmp/sec3_extract/solutions.md` — for the answer and worked solution.
3. **For MC questions**: Extract ALL FOUR options verbatim from the source. Do NOT paraphrase, reorder, or "improve" them.
4. **For non-MC questions**: Copy the question stem exactly. Do not add constraints, remove context, or narrow the scope.
5. **ONLY AFTER** source fidelity is confirmed, proceed to build concepts, anchors, and pedagogy around the real content.

### 12.3 MC Option Fidelity Rules

| Rule | Description |
|------|-------------|
| **COPY, DON'T CREATE** | All four MC options must come from the source document. Never generate new options. |
| **PRESERVE STRUCTURE** | If the source says "Which statement is true?" with 4 measurement statements, the cartridge must say the same — not "What is the value of X?" with 4 numbers. |
| **BRACKET FIDELITY** | Interval notation `[-2, ½]` vs `]-2, ½[` vs `[-2, ½[` — brackets carry mathematical meaning. Copy them exactly. |
| **FRACTION FIDELITY** | `(3x−1)/(5x+4)` is not the same as `(5x−4)/(3x+1)`. The numerator/denominator relationship matters for distractor pedagogy. |
| **UNIT FIDELITY** | If source says "m BD ≈ 3 cm", the cartridge says "m BD ≈ 3 cm" — not "3 cm" alone, not "BD = 3". |
| **NO NARROWING** | A multi-statement "which is true?" question must NOT be converted to a single-value "what is X?" question. This destroys the pedagogical purpose. |

### 12.4 Question Restructuring Prohibition

The most dangerous hallucination pattern is **question restructuring**:

| Source | Hallucinated Cartridge | Why It's Wrong |
|--------|----------------------|----------------|
| "Which statement is true? A) mBC≈8, B) mBD≈3, C) mCD≈3, D) mAD≈7" | "What is the measure of BD? A) 2, B) 3, C) 4, D) 8" | Destroys multi-segment reasoning. Student only needs one computation instead of evaluating all four. The fabricated distractors (2, 4, 8) test nothing. |
| "Which interval corresponds to the solution?" with 4 distinct intervals | "What is the solution set?" with complement/subset variants | Changes the distractor logic from testing sign confusion to testing set operations. |

**Rule**: If the source question asks "which of the following **statements** is true", the cartridge MUST preserve that structure with ALL original statements as options.

### 12.5 Distractor Pedagogy

Source distractors are designed by exam authors to catch specific misconceptions:

| Question | Source Distractor | Tests This Misconception |
|----------|------------------|-------------------------|
| Q04 | [-2, -1] | Student reads the decreasing interval as increasing |
| Q04 | ]-1, 2[ vs [-1, 2] | Student confuses open vs closed bracket notation |
| Q05 | (3x+1)/(5x+4) | Student inverts the fraction (swaps num/denom) |
| Q05 | (3x−1)/(5x+4) | Student gets a sign wrong during factoring |
| Q07 | [-½, 2] | Student swaps the root values (-2↔½ becomes -½↔2) |
| Q07 | ]-∞, -½] ∪ [2, +∞[ | Student swaps roots AND picks wrong region |
| Q09 | mBC≈8, mCD≈3, mAD≈7 | Student applies wrong trig ratio to wrong segment |
| Q10 | mAC=13.5, mAC=18, mCD=22.5 | Student confuses metric relation formulas |

**Rule**: When writing `misconceptions` in the concept graph, reference the ACTUAL source distractors and explain what student error leads to each one.

### 12.6 Automated Integrity Gate

**`scripts/validate_integrity.py`** is a mandatory post-creation gate. It contains:

- Ground truth options for all 10 MC questions
- Ground truth question stems for all 27 questions
- Full answer key
- Similarity-based comparison with severity grading

**Run after EVERY cartridge edit**:
```bash
python scripts/validate_integrity.py
```

Severity levels:
- 🔴 **CRITICAL** (similarity < 40%): Option is hallucinated. MUST fix before deploy.
- 🟠 **HIGH** (similarity 40–70%): Option may be paraphrased. Review against source.
- 🟡 **MEDIUM** (similarity 70–85%): Minor wording change. Usually acceptable.
- ✅ **CLEAN**: Matches source.

**Gate policy**: Zero CRITICAL issues allowed. HIGH issues require manual source verification.

### 12.7 Fix Case Studies

**Case: Q05 — Three fabricated distractors**
- Correct answer C `(5x+4)/(3x+1)` matched source ✓
- But A, B, D were completely fabricated expressions
- Source distractors tested numerator/denominator INVERSION — a common factoring error
- Fabricated distractors tested nothing meaningful
- **Lesson**: Even if the correct answer is right, the WRONG answers carry pedagogical weight

**Case: Q09/Q10 — Question restructured from multi-statement to single-value**
- Source: "Which of the following statements is true?" with 4 segment measurements
- Cartridge: "What is the measure of segment X?" with 4 bare numbers
- This converted a higher-order reasoning question (evaluate all options) into a computation question (find one value)
- **Lesson**: Never change the question TYPE. "Which statement is true?" ≠ "What is the value of X?"

**Case: Q04 — Endpoint hallucination**
- Source intervals used endpoint x=2 (matching the graph domain)
- Cartridge used endpoint x=3 (does not exist in graph or source)
- Every downstream field (solution_path, concepts, guardrails) propagated the wrong endpoint
- **Lesson**: One fabricated number in problem_text cascades into ALL supporting fields

---

## 13. Source-First SVG Generation Protocol (MANDATORY)

**This section exists because documented lessons were NOT preventing repeated failures.**  
Every rule below was written in blood — from 4 consecutive errors on Q25 and 8 iterations on Q21, all while the agent claimed the output was "verified."

### 13.1 The Disease

The agent generates SVGs from problem text instead of from the source image. It assumes visual properties (dashed/solid, inside/outside, present/absent) instead of observing them. It then "verifies" with string-matching (`"SIZE A" in svg → True`) and declares success. This is verification theater — it proves nothing about visual correctness.

**Symptoms:**
- Hallucinated text labels floating in space (segment names, grid numbers, formulas)
- Missing geometric elements (lines, arcs, points visible in source but not drawn)
- Wrong visual properties (dashed when source shows solid, outside when source shows inside)
- Declaring "all checks passed" while the diagram is fundamentally wrong

### 13.2 The Protocol — HALT-INVENTORY-BUILD-VERIFY

Before writing a SINGLE line of SVG code, the agent MUST complete these 4 phases IN ORDER.

#### Phase 1: HALT
Stop. Do not generate. Do not estimate. Do not assume "this one is simple."
Read the source image. If no source image is available, request it.

#### Phase 2: INVENTORY (Written, Explicit, Exhaustive)

Create a written inventory in this EXACT format. Every field is mandatory:

```
SOURCE INVENTORY FOR Q##:
=========================

POINTS/VERTICES:
- [name] at approximate position [where], label format: [exact text], label placement: [above/below/left/right]
- ...

LINE SEGMENTS:
- [from] → [to], style: [solid/dashed], color: [if distinguishable], thickness: [thin/medium/thick]
- ...

ANGLE MARKERS:
- At [vertex], between rays [ray1] and [ray2], type: [right-angle-square/arc], position: [INSIDE/OUTSIDE the angle], size: [small/medium]
- ...

TEXT LABELS (non-vertex):
- "[exact text]" at [position relative to element]
- ...

AXES (if coordinate geometry):
- Style: [with numbers/without numbers]
- Arrow direction: [+x, +y]
- ...

WHAT IS EXPLICITLY ABSENT:
- No grid numbers
- No segment name labels
- No formulas
- No [whatever else is NOT in the source]
```

**Critical rule: The ABSENT list is as important as the PRESENT list.** Most hallucinations are additions, not omissions.

#### Phase 3: BUILD

Generate SVG from the inventory, NOT from the problem text. For each inventory item:
1. Compute coordinates from geometric constraints (trig, proportions)
2. Map to SVG elements
3. Comment each SVG element with which inventory item it satisfies

#### Phase 4: VERIFY (Element-by-Element, Bidirectional)

Two-pass verification against the inventory:

**Pass A — Completeness:** For each inventory item, find the corresponding SVG element. If missing → FAIL.

**Pass B — Purity:** For each SVG element that renders visible content, find the corresponding inventory item. If no match → it's hallucinated → REMOVE.

**Pass C — Properties:** For each matched pair, verify:
- Line style matches (solid vs dashed)
- Position makes geometric sense (angle marker inside the correct angle)
- Text content is exact (including formatting like `A = (-6, 1)` vs `A(-6, 1)`)
- No overlapping labels (check bounding box arithmetic)

**Pass D — End-to-end:** Restart the server. Curl the API. Confirm the served SVG matches.

### 13.3 Hard Failures from Q25 (Case Study)

| # | What happened | Which Phase would have caught it |
|---|---|---|
| 1 | Hallucinated "AD", "BC", "ED" segment labels + grid numbers | Phase 2 ABSENT list: source has no floating segment labels or grid numbers |
| 2 | Missing A→B line (3 of 4 segments drawn) | Phase 4 Pass A: inventory says 4 segments, SVG has 3 → FAIL |
| 3 | A→B drawn as dashed (should be solid) | Phase 4 Pass C: inventory says solid, SVG has stroke-dasharray → FAIL |
| 4 | Right-angle square outside the BDE angle | Phase 4 Pass C: inventory says INSIDE, computed vectors show outside → FAIL |

Every single failure would have been caught by the protocol. The agent skipped all 4 phases and went straight to code.

### 13.4 Hard Failures from Q21 (Case Study)

| # | What happened | Which Phase would have caught it |
|---|---|---|
| 1 | Area/perimeter formulas placed inside rectangles | Phase 2 ABSENT list: source has no formulas in diagram |
| 2 | Horizontal row layout instead of triangular | Phase 2 INVENTORY: source shows triangular arrangement |
| 3 | Equivalence symbol added | Phase 4 Pass B: no inventory item for "≡" → hallucinated → REMOVE |
| 4 | Server cached old version | Phase 4 Pass D: curl API → old SVG served → FAIL |

### 13.5 Anti-Patterns (BANNED)

| Pattern | Why it's banned |
|---------|----------------|
| `"X" in svg` as verification | String presence ≠ visual correctness |
| Generating SVG without written inventory | Guarantees assumption-driven output |
| "The source probably has..." | Observation, not inference |
| Batch-fixing geometry SVGs | Each geometry is unique; batch = shallow |
| Declaring "Done" without restart + curl | Server caches at startup |
| Adding "helpful" annotations not in source | The diagram teaches by showing structure, not by annotating |

### 13.6 Lesson #30-33 (Added v2.4)

30. **HALT-INVENTORY-BUILD-VERIFY is mandatory for every SVG** — no exceptions. The protocol exists because knowing anti-patterns does not prevent them. Only a forced procedure prevents them. See §13.2.

31. **The ABSENT list prevents hallucination** — most SVG errors are ADDITIONS (grid numbers, segment labels, formulas) not omissions. Explicitly listing what the source does NOT contain is the primary defense against the agent's tendency to "help" by adding information.

32. **Line style properties must be OBSERVED, never ASSUMED** — solid/dashed, inside/outside, thick/thin are visual facts. The agent assumed A→B was dashed because A→D was dashed. Each element has its own properties. Write them down from observation.

33. **Multimodal verification is the only real verification** — when the user provides a source image, the agent MUST visually compare the rendered output against it. Text-based audits (grep, regex, string matching) are supplementary tools, not primary validation. If you cannot see the output, you cannot verify it.

34. **Diagrams must NEVER contain MC options or question stems** — the A/B/C/D option labels and the question text belong exclusively in the problem panel. The diagram shows ONLY structural visual information (formulas, geometry, reference material). Found in Q03 which had all 4 polynomial options + "Which polynomial is the square of a binomial?" embedded in the SVG.

---

## 15. Cartridge Anatomy — UI Section → JSON Field Mapping

Every UI section in MAESTRO is driven by specific JSON fields in the cartridge. This section documents the exact mapping so that any new agent understands what feeds what.

### 15.1 Source Materials (Where Cartridge Content Comes From)

Every cartridge is built from **two source documents** (never LLM-generated):

1. **Exam Booklet** — Sec 3: `tmp/sec3_extract/booklet.md` or `Documentation/Secondary3/Sec 3 Math Booklet.docx`; Sec 4: `tmp/doc_extract.txt` or the .docx
   - Contains: the problem text verbatim, the MC options, the data set, and any reference tables/formulas
   - Also contains a **concept review section** before the questions — this is where `concept_tag`, `study_tip`, and formulas come from

2. **Official Solutions** — Sec 3: `tmp/sec3_extract/solutions.md`; Sec 4: `Documentation/Sec 4 Math SO Solutions.md`
   - Contains: step-by-step worked solutions, intermediate values, final answer
   - This feeds: `solution_path`, `final_answer`, `formula_explanation` in each concept, `misconceptions`

### 15.2 UI Section 1: DIAGRAM (Card 2 in main panel)

**What the student sees**: An SVG figure — the visual reference material (data set, geometric figure, graph, etc.)

**JSON fields**:
```json
{
  "diagram": {
    "type": "crafted_svg",
    "svg": "<svg ...>...</svg>",
    "description": "Alt text / accessibility description"
  },
  "diagram_visible": true
}
```

**Rules**: Shows SETUP only — never computed values, formulas, solution steps, or answer hints. The diagram title in the UI displays `question_id` (e.g. "S3Q01"), never the `question_title`.

**Rendering path**: `GET /api/cartridge/:id` → `diagram` field → `renderDiagram()` in index.html → `.diagram-stage`

### 15.3 UI Section 2: PROBLEM (Card 3 in main panel)

**What the student sees**: The verbatim exam question with a gold topic badge above it.

**JSON fields**:
```json
{
  "problem_text": "Full verbatim question text INCLUDING MC options A/B/C/D",
  "concept_tag": "Statistics — Central tendency and dispersion"
}
```

**Critical rules**:
- `problem_text` is **VERBATIM** from the source exam booklet — no paraphrasing, no additions, no "helpful" rewording
- **MC answer options (A/B/C/D) MUST be inside `problem_text`** — they are part of the question text, not stored separately
- `concept_tag` renders as a gold uppercase badge above the "Prompt" heading
- `study_tip` is NOT shown in the Problem section — it appears only in Conversation as a gold tip bubble

**Rendering path**: 
- `concept_tag` → `#topic-badge span` (gold pill, uppercased by CSS)
- `problem_text` → `renderProblem()` → `.problem-copy` div (`white-space: pre-wrap`, 16px serif)

### 15.4 UI Section 3: CONVERSATION (Card 4 — primary interaction surface)

**What the student sees (in order)**:
1. **Gold tip bubble(s)** — concept, formulas, study tip
2. **Tutor's opening message** (intro_hook)
3. **Back-and-forth Socratic dialogue**

**JSON fields feeding each part**:

#### a) Gold Tip Bubbles (rendered BEFORE the tutor's first message)
```json
{
  "concept_tag": "Statistics — Central tendency and dispersion",
  "study_tip": "Always verify ALL options in a 'which statement is true' question...",
  "formulas": "Mean = Sum / Count; Median = middle value; Range = max − min"
}
```
- `concept_tag` → "📚 **Concept:** ..."
- `formulas` → "📐 **Formulas:** ..." (optional — not all cartridges have this)
- `study_tip` → "💡 **Tip:** ..."

**Source**: These come from the **concept review pages** in the source booklet (the tables of formulas and definitions that appear before the actual questions).

#### b) Tutor Opening Message
```json
{
  "conversation_anchors": {
    "intro_hook": "Welcome! Today we are working on..."
  }
}
```

**Rules for intro_hook**:
- MUST start with a greeting/salutation
- Should orient the student to the topic without revealing strategy
- Should ask ONE Socratic opening question
- Must NEVER restate the problem, name the answer, or specify which formula to use
- Must NEVER leak solution strategy (e.g. "Pythagorean theorem → areas → cost function" is a leak)

#### c) Supporting conversation fields (used by tutor logic, not directly rendered)
```json
{
  "novice_scaffold": { "opening": "...", "first_question": "...", "options": "..." },
  "engagement_response": { "empathy": "...", "why_it_matters": "...", "choices": ["..."] },
  "clarification_responses": { "topic_key": "Quick explanation..." }
}
```

**Rendering path**:
- concept_tag + study_tip + formulas → `appendMessage('tip', ...)` → gold bubble in chat
- intro_hook → `POST /api/start` → response → `appendMessage('assistant', ...)` → teal bubble

### 15.5 UI Section 4: CONCEPT ENGINE (Right sidebar — developer only)

**JSON fields**:
```json
{
  "concept_order": ["understands_goal", "checks_mode", ...],
  "concepts": {
    "understands_goal": {
      "description": "understands we need to verify each statement..."
    }
  }
}
```

**What the server STRIPS before sending to browser** (via `GET /api/cartridge/:id`):
- `evidence_keywords` — would let students game keyword matching
- `formula_explanation` — contains full solution math
- `misconceptions` — contains answers to wrong paths
- `numeric_validation` — contains expected computed values
- `auto_celebrate` — contains the final answer

**Only `description` is sent per concept.** Everything else stays server-side for LLM prompt construction.

### 15.6 UI Section 5: QUESTION BANK (Left sidebar — developer only)

**JSON fields**: `question_id`, `question_title`, `question_type`, plus computed `concept_order.length`.

### 15.7 Server-Only Fields (Never Reach Browser)

| Field | Purpose |
|-------|---------|
| `strategy_overview` | Brief solving approach — LLM context only |
| `final_answer` | Correct answer — revealed only after ALL concepts LIT |
| `solution_path` | Step-by-step worked solution — LLM context only |
| `guardrails.leakage_patterns` | Phrases the LLM must never say |
| `final_reflection` | Extension questions asked after completion |
| Per-concept `evidence_keywords` | Keyword fallback evaluation |
| Per-concept `formula_explanation` | Detailed math for hint escalation |
| Per-concept `misconceptions` | Wrong-answer targeted corrections |
| Per-concept `numeric_validation` | Expected values + tolerance |
| Per-concept `auto_celebrate` | Celebration message on final concept |

---

## 16. Problem Text Fidelity (MANDATORY)

### 16.1 The Rule

`problem_text` is a **verbatim transcript** of the source exam booklet. Zero creative license.

### 16.2 What Goes In `problem_text`

| Content | In `problem_text`? | Example |
|---------|:-------------------:|---------|
| Question number + title | **YES** | `"**20. TRAPEZOIDAL REGION OF A PARK**"` |
| Setup prose | **YES** | `"A trapezoidal region is shown below."` |
| All MC options A/B/C/D | **YES** | `"A) The mode is 14.\nB) The mean and..."` |
| Final question stem | **YES** | `"**How much will it cost to grass the shaded region?**"` |
| Measurements from the diagram | **NO** | "80 m" and "120 m" live in the diagram SVG only |
| Variable definitions from a graph | **NO** | "x is the area in m²" lives in the diagram only |
| Graph data points | **NO** | "(0, 200) and (25, 300)" live in the diagram only |
| Formulas from concept review pages | **NO** | Goes to `study_tip` or `formulas` field |
| Hints or strategy | **NO** | Goes to `conversation_anchors` or nowhere |

### 16.3 Common Problem Text Hallucinations

| Hallucination | Why It's Wrong |
|---------------|---------------|
| Adding diagram measurements to the text | Source says "is shown below" — measurements are VISUAL, in the figure |
| Adding variable definitions ("where x is...") | Those definitions are ON the graph axis labels, not in the question prose |
| Paraphrasing source wording | "The cost to grass" ≠ "The cost associated to the grassing of" — use the EXACT source words |
| Omitting MC options | Options A/B/C/D are part of the question — they MUST appear in `problem_text` |
| Adding graph data points as text | "(0, 200) and (25, 300)" are plotted on the graph figure, not stated in the text |

### 16.4 Formatting for UX

While the text must be verbatim, presentation formatting IS allowed:
- Bold the question title with `**` markdown
- Bold the final question stem with `**`
- Use `\n\n` between logical sections for readability
- Preserve the original numbering (e.g. "20." or "1.")

---

## 17. Conversation Section Rules (MANDATORY)

### 17.1 Session Start Sequence

When a student loads a cartridge, the Conversation section displays in this exact order:

1. **Gold tip bubble** — assembled from `concept_tag` + `formulas` + `study_tip`
2. **Tutor opening message** — from `intro_hook` or LLM-generated

### 17.2 Gold Tip Bubble Content Sources

The gold tip bubble content comes from the **concept review section** of the source booklet — the tables of definitions, formulas, and tips that appear BEFORE the actual questions.

| Field | Source | Bubble Format |
|-------|--------|---------------|
| `concept_tag` | Topic heading from booklet concept review | 📚 **Concept:** Statistics — Central tendency and dispersion |
| `formulas` | Formula tables from booklet concept review | 📐 **Formulas:** Mean = Sum/Count; Range = max − min |
| `study_tip` | Pedagogical advice from booklet or solutions | 💡 **Tip:** Always verify ALL options in a "which is true" question |

**Rules**:
- Content must come from the source document concept review sections
- Formulas must not leak the specific answer (general formulas are okay; the specific computed result is not)
- `concept_tag` should match the booklet's topic classification for that question

### 17.3 Intro Hook Rules

| Rule | Good Example | Bad Example |
|------|-------------|-------------|
| Start with salutation | "Welcome! Today we are working on..." | "The trapezoid has sides of 80m and 120m..." |
| Orient to topic vaguely | "...a problem that combines geometry and linear relations" | "...the Pythagorean theorem, area formulas, AND linear functions" |
| Ask ONE Socratic question | "What do you notice about the diagram?" | "Can you find h using h² + 80² = 120²?" |
| Never leak strategy path | (don't mention steps) | "Strategy: height → areas → cost function → answer" |
| Never leak measurements | "Look at the diagram carefully" | "The non-parallel side is 120 m" |
| Never restate the problem | "Take a look at the problem above" | "You need to find the cost to grass a trapezoidal park..." |
| Never name the answer | (don't mention it) | "The answer is approximately $21,665.60" |

### 17.4 What the `engagement_response.choices` Array Must NEVER Do

The third choice ("Just the answer") appears in engagement recovery (for disengaged students). It must NEVER contain:
- The actual answer value (this is a guardrail violation)
- A formula that solves the problem directly

**Good**: `"Just the answer — but you'll miss the practice"`  
**Bad**: `"Just the answer — it's D, but you miss the practice"` ← LEAKS THE ANSWER

### 17.5 Clarification Responses

`clarification_responses` are server-only quick-definition lookups. They contain solution details and are NEVER sent directly to the browser. They feed the LLM's context for generating appropriate responses.

---

## 18. Lessons Learned (continued)

35. **`problem_text` must be verbatim from source** — previous cartridges hallucinated measurements from diagrams into the text (e.g. "has parallel sides of 80 m and 120 m" when source says "A trapezoidal region is shown below"). Diagram measurements live in the SVG, not the text. If the source says "is shown below," that's all the text says.

36. **Graph data must not be transcribed into text** — "(0, 200) and (25, 300)" are plotted points on a visual graph, not stated in the question prose. Adding them to `problem_text` fabricates information that's supposed to come from reading the diagram.

37. **Paraphrasing is hallucination** — "The cost to grass" is NOT the same as "The cost associated to the grassing of." The source chose those exact words for a reason. Use them.

38. **`intro_hook` must never leak the solving strategy** — "Pythagorean theorem → areas → cost function → answer" tells the student EXACTLY how to solve the problem. The intro should say what topic area they're working in, not enumerate the solution steps.

39. **`intro_hook` must never leak diagram measurements** — writing "The trapezoid has a non-parallel side of 120 m" in the opening message gives away information the student should discover by reading the diagram themselves.

40. **`engagement_response.choices` must not contain the answer** — "Just the answer — it's D" is a guardrail violation. The answer should only be revealed after ALL concepts are LIT, through the `auto_celebrate` mechanism.

41. **MC options belong in `problem_text`, always** — the A/B/C/D options are inseparable from the question. They must appear in `problem_text` so the Problem card renders them. They are NEVER stored in a separate field.

42. **Gold tip bubbles = source booklet concept review** — the `concept_tag`, `formulas`, and `study_tip` fields that produce the gold tip bubbles in Conversation must be sourced from the booklet's concept review pages (the tables before the questions), not invented by the agent.

43. **Five UI sections, three audiences** — Diagram + Problem + Conversation are student-facing. Concept Engine and Question Bank are developer-only. Every field must be evaluated for which audience will see it.

44. **Unicode ≠ ASCII in keyword matching** — Cartridge `evidence_keywords` often use Unicode superscripts/subscripts (`"4a⁸b⁶c⁻²"`) but students type ASCII (`"4a8b6c-2"`). The concept engine must normalize _both_ the student message and the keyword to a common form before comparing. This is a **systemic** issue (157 Unicode keywords across 47 cartridges, not a one-off).

45. **Keyword eval and LLM eval must be additive, not exclusive** — Running only one evaluation path means missed concepts. The keyword matcher fires first (fast, deterministic), then the LLM-as-Judge layers on semantic understanding. Either path can light a concept, and they never contradict (a concept already LIT stays LIT). This prevents the "LLM forgot to evaluate one concept" failure mode.

46. **Short keywords cause false positives** — A 1–2 character keyword like `"a"`, `"16"`, or `"h"` matches inside longer words/numbers by substring (`"was"` contains `"a"`, `"160"` contains `"16"`). Short keywords must use word-boundary matching (`\b...\b`) to prevent spurious concept-lighting.

47. **Sessions must have a defined end state** — After ALL concepts are LIT and reflection questions are answered, the tutor must explicitly close the session: summarize what was mastered, and direct the student to click "Next Question." Without a clear end, the LLM keeps generating open-ended follow-ups that have no pedagogical goal ("Hit me with another one!").

48. **Track turns-after-mastery to detect runaway sessions** — Once all concepts are LIT, the server counts subsequent turns. After 2+ turns of reflection, the session is marked `session_complete` and the frontend shows the Next Question button. This prevents infinite post-mastery conversations.

49. **One reflection question at a time** — Dumping all 3 reflection questions in a single message overwhelms the student and discourages answering. The local fallback now delivers them sequentially, one per turn, and closes the session only after all are answered.

---

## 20. Concept Engine Architecture (v2)

The concept engine has two complementary evaluation pipelines:

### Pipeline 1: Keyword matching (deterministic, always runs)
- Fires on every student message, even when the LLM is available
- Normalizes Unicode superscripts/subscripts to ASCII before comparison
- Uses word-boundary matching for short (≤2 char) keywords
- Cascades: when a concept lights, its dependents unlock (UNLIT → BLOCKED)

### Pipeline 2: LLM-as-Judge (semantic, runs when LLM is available)
- LLM appends a `concept_eval` block to each response
- Parser extracts YES/NO judgments per BLOCKED concept
- Applied AFTER keyword matching — additive, never subtractive
- If the LLM forgets the eval block, keyword matching has already run

### Session lifecycle
1. **Active tutoring** — concepts are UNLIT/BLOCKED/LIT, tutor guides student
2. **All LIT** — celebration message shown, `all_lit: true` in API response
3. **Reflection** — reflection questions delivered one-at-a-time, student answers each
4. **Session complete** — `session_complete: true` in API response, Next Question button appears
5. **Dead state** — any further messages get the "session over" message

### Concept state transitions
```
UNLIT → BLOCKED  (when all depends_on are LIT)
BLOCKED → LIT    (when keyword match OR LLM judgment is YES)
LIT → (terminal)  (never reverts)
```

---

## 21. Version History

- **v1.0** (Feb 2026): Initial 27-cartridge pipeline, 4 renderer categories.
- **v2.0** (Mar 2026): Added §6.6 Vector Tracing Protocol, §6.7 Hallucination Prevention, GEOMETRY_TRACER category, legibility gate (≥14 pt), expanded Lessons Learned (items 10–15), strengthened regression workflow.
- **v2.1** (Mar 2026): Added lessons 16–19 (label hallucination prevention, subtraction audit, "?" markers, visual angle fidelity). Strengthened §6.6 Self-Audit Gate with subtraction check, "?" check, and visual angle test. Updated §10.1 diagram governance.
- **v2.2** (Mar 2026): Added §12 Content Integrity Protocol — mandatory source-first workflow, MC option fidelity rules, question restructuring prohibition, distractor pedagogy guidelines, automated integrity gate (`validate_integrity.py`), and fix case studies. Fixed 5 critical cartridges (Q04, Q05, Q07, Q09, Q10) with hallucinated options. Added lessons 20–24.
- **v2.3** (Mar 2026): Comprehensive SVG content fidelity audit — cross-referenced all 27 cartridge SVGs against source document. Fixed 10 cartridges: 5 fabricated graphs replaced with formula displays (Q07, Q14, Q15, Q16, Q27), 3 solution leaks removed (Q12 ellipse, Q19 grid-readable coordinates, Q25 computed D(2,4)), 2 missing geometric elements added (Q09, Q10 point C). Added lessons 26–29. New script: `scripts/fix_svg_content_audit.py`.
- **v2.4** (Mar 15 2026): Added §13 Source-First SVG Generation Protocol (HALT-INVENTORY-BUILD-VERIFY). Born from Q25 (4 consecutive failures in 1 diagram) and Q21 (8 iterations). Converts post-mortem knowledge into mandatory procedure. Added Elefante directive enforcement. Lessons 30–34.
- **v3.0** (Mar 18 2026): Added §15 Cartridge Anatomy (complete UI→JSON field mapping for all 5 UI sections), §16 Problem Text Fidelity (verbatim rules, what goes in vs. out, common hallucinations), §17 Conversation Section Rules (gold tip bubble sourcing, intro_hook rules, engagement answer-leak prevention), §18 Lessons 35–43. Fixed S3Q20 `problem_text` (3 hallucinations removed: diagram measurements in text, graph data points in text, paraphrased wording) and `intro_hook` (strategy leak + measurement leak removed). This update codifies the separation between what the student reads (Problem), what the student sees (Diagram), and what the student interacts with (Conversation).
- **v3.1** (Mar 18 2026): Concept Engine v2 — fixed 3 systemic bugs discovered through Q10 analysis. (1) Unicode normalization: 157 keywords across 47 cartridges used Unicode superscripts that never matched ASCII student input; added `normalizeUnicode()` to both sides. (2) Dual-pipeline eval: keyword matching and LLM-as-Judge now run additively (both fire, union of evidence), not exclusively (one or the other). (3) Session lifecycle: sessions now have a defined end state with sequential reflection questions, `session_complete` API flag, and Next Question button. Added word-boundary matching for short keywords (70+ instances). Added §20 Concept Engine Architecture. Lessons 44–49.
