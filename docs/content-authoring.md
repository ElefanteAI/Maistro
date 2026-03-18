# Content Authoring

This document covers the mandatory workflows for creating and editing MAESTRO cartridges. Every rule exists because of a documented failure — most rules trace to specific incidents where content looked correct but was pedagogically broken.

## The 7 Laws

1. **SOURCE FIDELITY** — Every piece of content must trace to the source document. Copy from source, never generate or "improve."
2. **INFORMATION TIMING** — Correct information delivered too early is a bug. Optimize for WHEN, not just correctness.
3. **SURFACE CONTRACTS** — Each surface has one job: problem panel = source text, diagram = structure only, tutor = Socratic questions.
4. **LEAKAGE IS INVISIBLE** — Leakage rarely says "the answer is 42." It's a coordinate label, a pre-drawn ellipse, a readable grid intersection.
5. **HALLUCINATION DIRECTION** — Errors are almost always ADDITIONS, not omissions. When uncertain, show less.
6. **CASCADE CONTAMINATION** — One wrong number propagates to solution_path, concepts, misconceptions, guardrails, reflections. Grep the entire cartridge when fixing.
7. **VERIFICATION THEATER** — `"label_X" in svg` proves a string exists, not that it's visually correct. Real verification requires visual comparison, element-by-element audit, and live API confirmation.

## Source-First Workflow

Before creating or editing ANY cartridge:

1. **Read the source exam booklet** for the exact question text
   - Sec 3: `Documentation/Secondary3/` materials
   - Sec 4: Source `.docx` or extracted text
2. **Read the official solutions** for the answer and worked solution
   - Sec 3: `tmp/sec3_extract/solutions.md`
   - Sec 4: `Documentation/Sec 4 Math SO Solutions.md`
3. **For MC questions**: Extract ALL FOUR options verbatim — never generate, paraphrase, or reorder
4. **For non-MC**: Copy the question stem exactly — don't add constraints or narrow scope
5. **Only after** source fidelity is confirmed, build concepts, anchors, and pedagogy

## Problem Text Rules

`problem_text` is a **verbatim transcript** of the source exam booklet. Zero creative license.

### What Goes In problem_text

| Content | Included? |
|---------|:---------:|
| Question number + title | ✅ |
| Setup prose | ✅ |
| All MC options A/B/C/D | ✅ |
| Final question stem | ✅ |
| Measurements from the diagram | ❌ (live in SVG) |
| Variable definitions from a graph | ❌ (live in SVG) |
| Graph data points | ❌ (live in SVG) |
| Formulas from concept review | ❌ (go to `formulas` field) |
| Hints or strategy | ❌ (go to `conversation_anchors` or nowhere) |

### Common Hallucinations

- Adding diagram measurements to text (source says "is shown below" — measurements are VISUAL)
- Adding variable definitions ("where x is...") that are on the graph axis labels
- Paraphrasing source wording ("The cost to grass" ≠ "The cost associated to the grassing of")
- Omitting MC options (they MUST appear in `problem_text`)

## MC Option Fidelity

| Rule | Description |
|------|-------------|
| **COPY, DON'T CREATE** | All four options come from the source. Never generate new options. |
| **PRESERVE STRUCTURE** | "Which statement is true?" stays as-is — not "What is the value of X?" |
| **BRACKET FIDELITY** | `[-2, ½]` ≠ `]-2, ½[` ≠ `[-2, ½[` — brackets carry mathematical meaning |
| **FRACTION FIDELITY** | `(3x−1)/(5x+4)` ≠ `(5x−4)/(3x+1)` — distractor pedagogy depends on order |
| **UNIT FIDELITY** | "m BD ≈ 3 cm" ≠ "3 cm" alone |
| **NO NARROWING** | Multi-statement "which is true?" must NOT become single-value "what is X?" |

### Why Distractors Matter

Source distractors test specific misconceptions. Fabricated distractors test nothing:

| Question | Source Distractor | Tests |
|----------|-------------------|-------|
| Q04 | `[-2, -1]` | Student reads decreasing interval as increasing |
| Q05 | `(3x+1)/(5x+4)` | Student inverts the fraction |
| Q07 | `[-½, 2]` | Student swaps root values |
| Q09 | mBC≈8 | Student applies wrong trig ratio |

## Concept Building

1. Build concepts directly from the official solution's logical steps
2. Each "aha" moment = one concept node
3. First concept: `understands_goal` (no dependencies)
4. Last concept: `identifies_answer` (or `compares_and_concludes`)
5. Write `evidence_keywords` generously — include synonyms, partial phrases, numeric values
6. Write `misconceptions` from source distractors (for MC) — explain what error produces each wrong option
7. Write `formula_explanation` with enough detail for the tutor to walk through the math
8. Set `guardrails.leakage_patterns` — the answer, key intermediates, and overly specific method names
9. Grep the entire cartridge for any corrected value (cascade contamination check)

## Intro Hook Rules

| ✅ Good | ❌ Bad |
|---------|--------|
| Start with salutation | Jump into problem details |
| Orient to topic vaguely | Name the solving method |
| Ask ONE Socratic question | Enumerate strategy steps |
| "Look at the diagram carefully" | "The non-parallel side is 120 m" (leak) |
| "Take a look at the problem above" | Restate the problem text |

## SVG Protocol: HALT-INVENTORY-BUILD-VERIFY

Before writing ANY SVG code, complete these 4 phases in order.

### Phase 1: HALT
Stop generating. Read the source image. If no source available, request it.

### Phase 2: INVENTORY
Write a complete inventory — every field mandatory:

```
SOURCE INVENTORY FOR Q##:
=========================

POINTS/VERTICES:
- [name] at [position], label: [exact text], placement: [above/below/left/right]

LINE SEGMENTS:
- [from] → [to], style: [solid/dashed], color, thickness

ANGLE MARKERS:
- At [vertex], between [ray1] and [ray2], type: [right-angle/arc], position: [INSIDE/OUTSIDE]

TEXT LABELS:
- "[exact text]" at [position relative to element]

AXES (if coordinate geometry):
- Style: [with/without numbers], arrows: [directions]

WHAT IS EXPLICITLY ABSENT:
- No grid numbers
- No segment name labels
- No formulas
- No [whatever else is NOT in the source]
```

**The ABSENT list is as important as the PRESENT list.** Most hallucinations are additions.

### Phase 3: BUILD
Generate SVG from the inventory, NOT from problem text. Comment each SVG element with which inventory item it satisfies.

### Phase 4: VERIFY (4 passes)

| Pass | Check | Fail Condition |
|------|-------|----------------|
| **A — Completeness** | Each inventory item → find SVG element | Missing = FAIL |
| **B — Purity** | Each SVG element → find inventory item | No match = hallucinated → REMOVE |
| **C — Properties** | Each pair → verify style, position, text | Mismatch = FAIL |
| **D — Live** | Restart server → curl API → confirm | Old content served = FAIL |

### SVG Design Standards

| Property | Value |
|----------|-------|
| ViewBox | `0 0 720 480` (or custom) |
| Background | `#faf8f4` (warm paper) |
| Grid | `#d4cfc6`, stroke 0.5 |
| Axes | `#3a3a3a`, stroke 1.5 |
| Labels | Georgia, serif, `#172121`, min 14pt |
| Primary | `#b64828` (red) |
| Secondary | `#1a6b62` (teal) |
| Tertiary | `#d2a73b` (gold) |
| Points | r=5 circles |
| Shaded | color at opacity 0.15 |
| Canvas utilization | ≥40% |

### What Diagrams Must NEVER Contain

- Computed values (slopes, intersections, roots, areas)
- Formulas or equations
- MC option text (A/B/C/D labels or question stems)
- Worked steps or solving hints
- Grid numbers not present in the source
- Floating segment labels not in the source
- Dark backgrounds

## Content Change Protocol

After ANY content edit:

1. Check all ingress paths: JSON, SVG, prompt builder, frontend, fallback, maintenance scripts
2. Re-extract SVGs if `diagram.svg` changed (sync to `data/diagrams/`)
3. Restart server (cartridges are cached at startup)
4. Verify live API: `curl localhost:3001/api/cartridge/{id}`
5. Check at least one affected question in the browser

**Never declare "done" based on file content alone.**

## Image Mapping Warning

`.docx` image numbers do NOT correspond to question numbers. Images 1-8 are headers/decorations. Examples: Q04 → `questions_image18.png`, Q06 → `questions_image19.png`. Always trace via the documentation mapping, never assume `imageN = QN`.
