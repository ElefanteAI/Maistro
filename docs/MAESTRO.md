# MAESTRO Documentation

**Version 6.0** — Cartridge Schema V6.0 — March 18, 2026

---

## Table of Contents

1. [Architecture](#1-architecture)
2. [Cartridge Schema V6.0](#2-cartridge-schema-v60)
3. [Concept Engine](#3-concept-engine)
4. [Socratic Tutoring](#4-socratic-tutoring)
5. [API Reference](#5-api-reference)
6. [Frontend](#6-frontend)
7. [Diagrams & SVG Protocol](#7-diagrams--svg-protocol)
8. [Content Authoring Rules](#8-content-authoring-rules)
9. [Student Simulator](#9-student-simulator)
10. [Deployment](#10-deployment)
11. [Cartridge Inventory](#11-cartridge-inventory)
12. [Development Log](#12-development-log)

---

## 1. Architecture

Single-server Node.js app. No build step. No database.

```
Browser (SPA)              Express.js (server.js)          LLM Provider
├─ Question picker    →    GET  /api/cartridges
├─ Cartridge detail   →    GET  /api/cartridge/:id  ────→  (safe subset only)
├─ Start session      →    POST /api/start          ────→  LLM intro (temp 0.6)
├─ Chat               →    POST /api/chat           ────→  LLM tutor (temp 0.4)
├─ Reset              →    POST /api/reset/:id
├─ Provider switch    →    GET/POST /api/provider
└─ Concept tracker    ←    concept_states (rebuilt per-turn)
```

### Data Flow

Cartridge JSON is the **single source of truth**. Server loads all cartridges at startup into memory. Adding content = dropping a JSON file and restarting.

### LLM Providers

| Provider | Model | Temp (chat/start) | Max Tokens | Notes |
|----------|-------|--------------------|------------|-------|
| xAI Grok | `grok-4-1-fast-reasoning` | 0.4 / 0.6 | 1500 / 300 | Primary |
| Ollama | `qwen3.5:9b` | same | same | Free, offline |

Both use the `openai` npm package. Switchable at runtime via `/api/provider`.

**Circuit breaker**: 3 consecutive xAI failures → `grokDisabled = true` → falls back to `buildLocalTutorReply()` until manually reset.

**Thinking token cleanup**: Strips `<think>...</think>` blocks from Qwen3/Ollama output.

### Sessions

In-memory `Map` keyed by `${sessionId}:${cartridgeId}`. 30-message sliding window. Ephemeral by design — no student data persists.

### Key Files

| File | Purpose |
|------|---------|
| `server.js` (~725 lines) | Backend — cartridge loader, dual LLM, concept engine, session store, prompt builder |
| `public/index.html` (~840 lines) | Frontend SPA — 3-column layout, KaTeX math rendering |
| `data/cartridges/{level}/*.json` | 47 cartridge JSONs |
| `student-engine/` | Automated student simulation (3 personas) |

### Dependencies

`express` · `cors` · `dotenv` · `openai` — that's it. Zero frontend deps.

---

## 2. Cartridge Schema V6.0

A cartridge encodes everything to tutor one exam question. One file, one question, no external deps.

### What changed from V5.0 → V6.0

| Change | Impact |
|--------|--------|
| LLM-as-Judge evaluation | LLM appends `concept_eval` block; server parses YES/NO per concept |
| Unicode normalization | `normalizeUnicode()` converts `⁰¹²³⁴⁵⁶⁷⁸⁹⁻⁺` to ASCII before keyword matching |
| Boundary-aware keywords | Short keywords (≤2 chars) use `\b` matching; digits use digit-boundary matching |
| Additive dual pipeline | Keywords + LLM-as-Judge both fire; either can light a concept |
| Configurable diagrams | `diagram_visible: true/false` controls whether diagram panel renders |
| Session lifecycle | `session_complete` flag + sequential reflection questions + post-mastery tracking |
| KaTeX support | `diagram.katex_html` field for formula-based diagrams |

### Full Schema

```json
{
  "cartridge_version": "6.0",
  "question_id": "s3q17",
  "question_type": "linear_relations",
  "question_title": "Renting a School Bus (S3 Q17)",
  "problem_text": "Full exam question verbatim (including MC options A/B/C/D)",
  "strategy_overview": "Brief solving approach — LLM only, never sent to browser",
  "final_answer": "Option 2 ($24/person vs $36.80/person)",
  "solution_path": ["Step 1: ...", "Step 2: ...", "..."],
  "global_config": { "units": "$", "locale": "quebec" },
  "conversation_anchors": {
    "intro_hook": "Welcome! Today we are working on...",
    "novice_scaffold": {
      "opening": "Empathetic acknowledgment",
      "first_question": "Simplest possible first step",
      "options": "Hint for the first question"
    },
    "engagement_response": {
      "empathy": "Validate frustration",
      "why_it_matters": "Real-world connection",
      "choices": ["Skip option", "Try more", "Just the answer — but you'll miss the practice"]
    },
    "clarification_responses": { "topic_key": "Quick definition" }
  },
  "diagram": {
    "type": "crafted_svg",
    "svg": "<svg viewBox='0 0 720 480'>...</svg>",
    "katex_html": "<div class='katex-diagram'>...</div>",
    "image_file": "questions_imageNN.png",
    "description": "Alt text"
  },
  "diagram_visible": true,
  "guardrails": { "leakage_patterns": ["option 2", "$24", "$36.80"] },
  "final_reflection": ["Why is Option 1 linear?", "What if 50 people joined?"],
  "concept_order": ["understands_goal", "finds_option1_rule", "..."],
  "concepts": {
    "understands_goal": {
      "description": "understands we need to find cost per person and compare",
      "evidence_keywords": ["compare", "cost per person", "cheaper"],
      "depends_on": [],
      "state": "UNLIT",
      "formula_explanation": "Detailed math walkthrough for tutor hints",
      "misconceptions": { "wrong_idea": "correction response" },
      "validation_pattern": "\\b[Aa]\\b"
    }
  },
  "concept_tag": "Relations and functions",
  "study_tip": "Check both patterns: constant rate of change and constant product.",
  "formulas": "Rate of change = Δy / Δx"
}
```

### Field Visibility

Fields sent to browser are marked ✅. Everything else stays server-side.

| Field | Browser | Purpose |
|-------|:-------:|---------|
| `question_id`, `question_title`, `question_type` | ✅ | Identification |
| `problem_text` | ✅ | Verbatim exam question |
| `diagram`, `diagram_visible` | ✅ | Visual reference |
| `concept_order`, `concepts.*.description`, `concepts.*.depends_on` | ✅ | Concept tracker |
| `concept_tag`, `study_tip`, `formulas` | ✅ | Gold tip bubbles |
| `global_config` | ✅ | Units, locale |
| `strategy_overview` | ❌ | LLM context only |
| `final_answer` | ❌ | Revealed only after ALL concepts LIT |
| `solution_path` | ❌ | Step-by-step solution — LLM context only |
| `evidence_keywords` | ❌ | Would let students game keyword matching |
| `formula_explanation` | ❌ | Full solution math for hints |
| `misconceptions` | ❌ | Contains answer details |
| `guardrails` | ❌ | Would reveal what not to say |
| `validation_pattern` | ❌ | Final answer regex |

### Concept Graph Rules

1. First concept = `understands_goal` (no deps, starts BLOCKED)
2. Last concept = `identifies_answer` or `compares_and_concludes`
3. Dependencies form a DAG — no cycles
4. Parallel branches supported (e.g., two independent calcs feeding a comparison)
5. Each "aha" moment = one concept node

---

## 3. Concept Engine

Models each problem as a DAG. Tracks what the student has demonstrated. Gates what the tutor reveals.

### States

```
UNLIT ──(all deps LIT)──→ BLOCKED ──(student demonstrates)──→ LIT (terminal)
```

| State | Tutor Behavior |
|-------|----------------|
| UNLIT | Invisible to guidance |
| BLOCKED | Active frontier — tutor asks about this |
| LIT | Done — never reverts |

### Dual Evaluation Pipeline

**Both always fire. Either can light a concept.**

**Pipeline 1 — Keywords (deterministic)**
1. `normalizeUnicode()` on both student message and keywords
2. For each BLOCKED concept, check each keyword:
   - Numeric (`/^\d+$/`) → digit-boundary matching (prevents "160" matching "16")
   - Short (≤2 chars) → `\b` word-boundary matching (prevents "was" matching "a")
   - Longer → substring matching
3. Match → BLOCKED → LIT

**Pipeline 2 — LLM-as-Judge (semantic)**
1. System prompt instructs LLM to append a `concept_eval` fenced block
2. Per BLOCKED concept: `YES | reason:` or `NO | reason:`
3. Server parses, feeds YES results to `advanceConceptsFromLLM()`
4. Eval block stripped before sending to student

**Evaluation rules baked into the prompt:**
- A question ("is it inverse?") ≠ evidence
- A negation ("I don't think it's 24") ≠ evidence
- Paraphrasing counts
- Copying tutor's words back without adding reasoning ≠ evidence

### Cascade

When a concept goes LIT, all UNLIT concepts whose deps are now fully LIT transition to BLOCKED immediately. One rich student message can cascade through multiple concepts in a single turn.

### Session Lifecycle

1. **Active** — tutor guides through Socratic questioning
2. **All LIT** — celebration + `all_lit: true`
3. **Reflection** — `final_reflection` questions delivered one-at-a-time
4. **Complete** — `session_complete: true`, Next Question button
5. **Dead** — further messages get closure response

`turnsAfterMastery` tracks post-completion. After 2+ reflection turns → session complete.

---

## 4. Socratic Tutoring

The tutor **never gives answers**. Always questions.

### Flow

```
INTRO → EXPLORATION LOOP → ALL LIT → CELEBRATE + REFLECT → SESSION COMPLETE
```

### Hint Escalation

| Level | Trigger | Strategy |
|-------|---------|----------|
| 1 | First "idk" / "stuck" | Gentle redirect + concept focus + `formula_explanation` |
| 2 | Second stuck same concept | `novice_scaffold`: simplified question + hint |
| 3 | Third+ stuck | Direct formula walkthrough with guided completion |

### Misconception Handling

Each concept can define `misconceptions` — known wrong answers → targeted corrections. For MC questions, misconceptions come from the source exam's distractors (each wrong option tests a specific student error).

### Disengagement Recovery

"boring" / "skip" / "whatever" → `engagement_response`:
1. Empathy
2. Real-world connection
3. Three choices (third choice NEVER contains the answer)

### Tone Rules

- "you" and "we" — conversational
- Bold key terms with `**`
- End every message with a question
- NEVER: condescend, restate the problem, announce the answer before all LIT, name the solving method in the opening

### Anti-Leakage

| Surface | Shows | Never Shows |
|---------|-------|-------------|
| Diagram | Setup geometry/data | Computed values, formulas, answer |
| Problem panel | Verbatim source text | Tips, coaching, inferred info |
| Tutor opening | Orientation + one question | Strategy steps, measurements, answer |
| API `/api/cartridge/:id` | descriptions + depends_on only | keywords, solutions, guardrails |

`guardrails.leakage_patterns` injected into system prompt as forbidden phrases.

### Local Fallback

When no LLM is available: misconception matching → clarification lookup → 3-level hint escalation → disengagement recovery → default guidance. Degrades gracefully.

---

## 5. API Reference

Base URL: `http://localhost:3001`

All responses include `Cache-Control: no-store, no-cache, must-revalidate`.

### GET /api/health
```json
{ "ok": true, "cartridges_loaded": 47, "provider": "xai", "model": "grok-4-1-fast-reasoning", "llm_available": true }
```

### GET /api/cartridges
Optional `?level=sec3|sec4`. Returns array:
```json
[{ "id": "s3q01", "title": "Statistical Distribution", "type": "statistics", "level": "sec3", "concepts": 6 }]
```

### GET /api/cartridge/:id
Safe subset. Strips: `evidence_keywords`, `formula_explanation`, `misconceptions`, `solution_path`, `final_answer`, `guardrails`, `strategy_overview`.

### POST /api/start
```json
// Request
{ "cartridge_id": "s3q17", "session_id": "session-1710765432100" }

// Response
{ "response": "Welcome! ...", "concept_states": { "understands_goal": "BLOCKED", ... },
  "lit_count": 0, "total_concepts": 6, "diagram": {...}, "problem_text": "..." }
```

### POST /api/chat
```json
// Request
{ "cartridge_id": "s3q17", "message": "The slope is 12 dollars per km", "session_id": "..." }

// Response
{ "response": "Exactly right! ...", "concept_states": {...},
  "lit_count": 2, "total_concepts": 6, "all_lit": false, "session_complete": false, "mode": "grok" }
```

`mode`: `"grok"` | `"ollama"` | `"local-fallback"`

When `all_lit: true` → celebration. After reflection → `session_complete: true`.

### POST /api/reset/:id
`?session_id=...` → `{ "ok": true }`

### GET/POST /api/provider
GET returns current. POST `{ "provider": "ollama" }` switches. Switching to `"xai"` resets circuit breaker.

---

## 6. Frontend

Single `public/index.html`. No build. KaTeX from CDN.

### Layout (3-column grid: `320px | 1fr | 320px`)

```
┌──────────────┬─────────────────────────────┬──────────────────┐
│ Question     │ Main Panel                  │ Concept Tracker  │
│ Bank         │                             │                  │
│              │ [Hero + Provider + Chips]   │ ⬜ UNLIT          │
│ Sec 3 (20)  │ [Diagram SVG/IMG]           │ 🔶 BLOCKED       │
│ Sec 4 (27)  │ [Problem Text]              │ ✅ LIT            │
│              │ [Conversation + Input]      │                  │
└──────────────┴─────────────────────────────┴──────────────────┘
```

Responsive: <1180px single column, <760px full-width stacked.

### Audience Separation

| Element | Audience |
|---------|----------|
| Question Bank, Provider selector, Mode/Server chips, Concept Tracker | Developer |
| Progress chip, Diagram, Problem, Conversation | Student |

### Conversation Rendering

1. **Gold tip bubbles** (concept_tag + formulas + study_tip) — before first message
2. **Tutor messages** — teal background
3. **Student messages** — red background
4. **Celebration** — gold bubble when all LIT
5. **Next Question** — green button after `session_complete`

Text: HTML-escaped → `**bold**` → numbered lists → `<br>` → KaTeX math. No raw HTML injection.

### Design Language

Background: warm paper `#f3efe6` with radial gradients. Panels: frosted glass (`backdrop-filter: blur(10px)`). Colors: red `#b64828`, teal `#1a6b62`, gold `#d2a73b`. Font: Georgia, serif. Radius: 24px panels, 999px pills.

---

## 7. Diagrams & SVG Protocol

### Diagram Types

| Type | Field | Notes |
|------|-------|-------|
| Crafted SVG | `diagram.svg` | Inline string, embedded in API response |
| KaTeX HTML | `diagram.katex_html` | Formula-based diagrams |
| Source Image | `diagram.image_file` | `/images/{file}` static |
| None | `diagram_visible: false` | Diagram panel hidden entirely |

### SVG Standards

ViewBox `0 0 720 480`. Background `#faf8f4`. Grid `#d4cfc6` stroke 0.5. Axes `#3a3a3a` stroke 1.5. Labels: Georgia, `#172121`, min 14pt. Primary `#b64828`, secondary `#1a6b62`, tertiary `#d2a73b`. Points: r=5. Shaded: opacity 0.15. Canvas utilization ≥40%.

### HALT-INVENTORY-BUILD-VERIFY Protocol

Mandatory for every SVG. No exceptions.

**Phase 1 — HALT**: Stop. Read the source image. No source = request it.

**Phase 2 — INVENTORY**: Write a complete element list:
- Points/vertices with positions and label placement
- Line segments with style (solid/dashed)
- Angle markers with type and position (INSIDE/OUTSIDE)
- Text labels with exact text
- **ABSENT list** — what the source does NOT contain (this prevents additions)

**Phase 3 — BUILD**: Generate SVG from inventory, not from problem text.

**Phase 4 — VERIFY** (4 passes):

| Pass | Check |
|------|-------|
| A — Completeness | Each inventory item has an SVG element |
| B — Purity | Each SVG element traces to an inventory item (extras = hallucinated → remove) |
| C — Properties | Style, position, text match |
| D — Live | Restart server → curl API → confirm new content served |

### Diagrams Must NEVER Contain

Computed values, formulas, MC option text, worked steps, grid numbers not in source, floating labels not in source, dark backgrounds.

---

## 8. Content Authoring Rules

### The 7 Laws

1. **SOURCE FIDELITY** — Copy from source, never generate
2. **INFORMATION TIMING** — Correct info delivered too early is a bug
3. **SURFACE CONTRACTS** — Each surface has one job
4. **LEAKAGE IS INVISIBLE** — It's a coordinate label, not "the answer is 42"
5. **HALLUCINATION DIRECTION** — Errors are additions, not omissions. When uncertain, show less
6. **CASCADE CONTAMINATION** — One wrong number propagates everywhere. Grep the whole cartridge
7. **VERIFICATION THEATER** — `"label_X" in svg` proves nothing visual. Real verification = visual comparison + live API

### Problem Text

`problem_text` = verbatim transcript of source exam booklet. Zero creative license.

**In**: question number, setup prose, all MC options A/B/C/D, final question stem.
**Out**: diagram measurements (live in SVG), variable definitions (live in graph), formulas (go to `formulas` field), hints (go to anchors or nowhere).

### MC Fidelity

All four options from source. Never generate. Preserve bracket style (`[-2, ½]` ≠ `]-2, ½[`). Preserve fraction order. Preserve units. Never narrow "which is true?" to "what is X?"

### Intro Hook

Start with greeting. Orient to topic vaguely. Ask ONE Socratic question. NEVER: restate problem, name answer, leak strategy steps, leak measurements, enumerate solution approach.

### Gold Tip Bubbles

`concept_tag`, `formulas`, `study_tip` come from the source booklet's concept review pages (formula tables before the questions). Never invented.

### Content Change Protocol

After any edit: check all ingress paths → re-extract SVGs if changed → restart server → verify live API → check in browser. Never declare "done" from file content alone.

---

## 9. Student Simulator

`student-engine/` — LLM-driven personas that test the tutor end-to-end.

### Personas

| Persona | Name | Behavior |
|---------|------|----------|
| lazy | Malik | Disengaged, terse ("idk", "ok"). Tests scaffolding. |
| challenger | Yasmine | Smart, oppositional, alternative approaches. Tests depth. |
| normal | Thomas | Cooperative, unsure, honest mistakes. Tests standard flow. |

Student LLM runs at temp 0.8. Stale detection: 6 turns no progress → end.

### CLI

```bash
node student-engine/run.js -p normal -q s3q17 -t 20 --save        # Single
node student-engine/run.js -p all -q s3q07 --save                   # All personas
node student-engine/run.js --batch sec3 --save --quiet -c 8         # Batch parallel
```

### KPIs

| KPI | Target |
|-----|--------|
| Completion Rate | ≥ 85% |
| Turns to Completion | ≤ 2× concept count |
| Concepts per Turn | ≥ 0.4 |
| Stale Turn Ratio | ≤ 30% |
| Hint Escalation Depth | ≤ 1.5 |

Red flags: always-LIT concepts (too-easy keywords), never-LIT concepts (missing pathways), bottleneck concepts (≥2 personas stuck ≥3 turns).

---

## 10. Deployment

### Prerequisites

Node.js ≥ 18. xAI API key OR Ollama running locally.

### Environment Variables

```bash
cp .env.example .env
```

| Variable | Default | Required |
|----------|---------|:--------:|
| `XAI_API_KEY` | — | Yes (if xai) |
| `XAI_MODEL` | `grok-4-1-fast-reasoning` | No |
| `XAI_BASE_URL` | `https://api.x.ai/v1` | No |
| `OLLAMA_BASE_URL` | `http://127.0.0.1:11434` | No |
| `OLLAMA_MODEL` | `qwen3.5:9b` | No |
| `DEFAULT_PROVIDER` | `xai` | No |
| `PORT` | `3001` | No |

### Run

```bash
npm install && npm start      # Production
npm run dev                    # Development (--watch)
```

### Adding Content

New question: drop JSON in `data/cartridges/{level}/`, restart.
New level: create `data/cartridges/sec5/`, drop JSONs, restart. Auto-discovered.

### Production Hardening

| Concern | Action |
|---------|--------|
| HTTPS | Reverse proxy (nginx/Caddy) with TLS |
| Rate limiting | `express-rate-limit` — 10 req/min is generous |
| CORS | Restrict `Access-Control-Allow-Origin` |
| Auth | None exists — add if exposing to internet |
| Process manager | PM2 or systemd |

### Known Limitations

**Technical**: In-memory sessions (lost on restart), no auth, no streaming, 30-msg cap, single-process.
**Pedagogical**: Fixed 47-question bank, no adaptive difficulty, LLM hallucination risk, text-only.
**Content**: SVGs may not pixel-match source PDFs, Quebec CST only.

### Cost (xAI Grok)

Per turn: ~$0.002–0.005. Per session: ~$0.01–0.10. Full 47-question prep: ~$0.80–2.00. Ollama: free.

---

## 11. Cartridge Inventory

**47 cartridges** · 20 Sec 3 + 27 Sec 4 · **280 concepts** · **467 solution steps**

### Secondary 3 — MC (s3q01–s3q08)

| ID | Title | Type | Steps | Concepts | Answer |
|----|-------|------|------:|:--------:|--------|
| s3q01 | Statistical Distribution | statistics | 7 | 6 | D |
| s3q02 | Polynomial Expansion | algebra | 8 | 6 | B |
| s3q03 | Exponent Simplification | algebra | 7 | 5 | D |
| s3q04 | Two Triangles — Pythagorean | geometry | 8 | 5 | A |
| s3q05 | Rectangular Prism Surface Area | geometry | 6 | 5 | B |
| s3q06 | Stratified Sampling | statistics | 6 | 4 | A |
| s3q07 | Cone and Sphere Volume | geometry | 7 | 6 | D |
| s3q08 | Linear Function from Graph | linear_relations | 8 | 5 | C |

### Secondary 3 — Short/Long (s3q09–s3q20)

| ID | Title | Type | Steps | Concepts | Answer |
|----|-------|------|------:|:--------:|--------|
| s3q09 | Rectangle Area/Perimeter | algebra | 6 | 5 | ≈ 143.21 cm² |
| s3q10 | Exponent Reduction | algebra | 9 | 5 | 16a¹⁰b⁷/c⁵ |
| s3q11 | Rate of Change / Intercepts | linear_relations | 5 | 5 | Rate = −1/2 |
| s3q12 | Polynomial Simplification | algebra | 7 | 5 | 50x³ + 412x² − 358x + 75 |
| s3q13 | Weighted Average | statistics | 8 | 5 | 81.2 |
| s3q14 | White Border — Algebraic Areas | algebra | 9 | 5 | 7560x² + 1520x + 72 |
| s3q15 | The Water Tank | linear_relations | 6 | 5 | 1494 hours |
| s3q16 | Birdhouse Painting | geometry | 9 | 6 | ≈ $40.49 |
| s3q17 | Renting a School Bus | linear_relations | 9 | 6 | Option 2 ($24/person) |
| s3q18 | Algebraic Expressions A−B+2C | algebra | 12 | 5 | −8x³ − 521x² + 273x − 31 |
| s3q19 | Statistical Choices | statistics | 16 | 5 | 5 from each group |
| s3q20 | Trapezoidal Park — Grass Cost | geometry | 8 | 6 | ≈ $21,665.60 |

### Secondary 4 — MC (q01–q10)

| ID | Title | Type | Steps | Concepts | Answer |
|----|-------|------|------:|:--------:|--------|
| q01 | Perpendicular Lines | linear_relations | 6 | 7 | A |
| q02 | Correlation Ordering | statistics | 6 | 4 | C |
| q03 | Binomial Square | algebra | 6 | 4 | B |
| q04 | Interval of Increase | algebra | 4 | 4 | D |
| q05 | Rational Expression | algebra | 7 | 7 | C |
| q06 | Sine Law — Angle | trigonometry | 7 | 6 | A |
| q07 | Quadratic Inequality | algebra | 9 | 6 | B |
| q08 | Scatter Plot Correlation | statistics | 5 | 4 | C |
| q09 | Right Triangle — Side | trigonometry | 7 | 5 | B |
| q10 | Pythagorean Theorem — Leg | geometry | 6 | 6 | A |

### Secondary 4 — Short (q11–q16)

| ID | Title | Type | Steps | Concepts | Answer |
|----|-------|------|------:|:--------:|--------|
| q11 | Triangle — Three Sides | trigonometry | 7 | 6 | 23° |
| q12 | Correlation Estimation | statistics | 7 | 6 | r ≈ −0.72 |
| q13 | Rational Division | algebra | 10 | 8 | (x − 6) |
| q14 | Quadratic from Constraints | algebra | 7 | 8 | f(x) = −1/24(x+2)² + 97/24 |
| q15 | Slope Perpendicular | geometry | 11 | 6 | slope = −1/4; y = 4x − 48 |
| q16 | Semi-Linear System | composite | 8 | 7 | ≈ 8.49 units |

### Secondary 4 — Long (q17–q27)

| ID | Title | Type | Steps | Concepts | Answer |
|----|-------|------|------:|:--------:|--------|
| q17 | Trapezoid Area | geometry | 18 | 6 | ≈ 1744.99 cm² |
| q18 | Comparing Triangle Areas | geometry | 23 | 11 | Area(JPV+VPS) > Area(JNP+VTS) |
| q19 | Series of Quadratics | algebra | 28 | 7 | x = 16 |
| q20 | Area + Perimeter System | algebra | 12 | 7 | x=2.4,y=3 OR x=2,y≈3.67 |
| q21 | Equivalent Figures | algebra | 12 | 7 | 25 dm |
| q22 | Perimeter From Area | algebra | 13 | 5 | 34x − 4 |
| q23 | Game of Chance | algebra | 14 | 5 | 9 green marbles |
| q24 | Rational Equation | algebra | 14 | 9 | x = 4 |
| q25 | Points + Lines Distance | linear_relations | 14 | 7 | ≈ 9 units (√73) |
| q26 | Quadrilateral Properties | geometry | 25 | 10 | BCED is a parallelogram |
| q27 | Second-Degree Proof | algebra | 20 | 7 | Zeros = x=−1 regardless of a |

### Type Distribution

| Type | Count |
|------|------:|
| algebra | 19 |
| geometry | 9 |
| statistics | 7 |
| linear_relations | 6 |
| trigonometry | 4 |
| composite | 1 |
| probability | 1 |

### Stats

| Metric | Value |
|--------|------:|
| Total concepts | 280 |
| Avg per cartridge | 6.0 |
| Min / Max concepts | 4 / 11 |
| Total solution steps | 467 |
| Avg steps | 9.9 |
| Min / Max steps | 4 / 28 |

---

## 12. Development Log

### V6.0 Changelog — What Changed from V5.0

| Date | Change | Scope |
|------|--------|-------|
| **2026-03-18** | **S3Q14 diagram rebuild**: removed solving-hint annotations ("sm", "lg", "White Border", algebraic expressions) — clean vertex-label geometry matching original exam | `s3q14_nested_rectangles.json` |
| **2026-03-18** | **Sec4 redundancy pass**: trimmed 5 intro_hooks restating problem data; Q03 diagram removed (was formula cheat-sheet); Q16 diagram rebuilt as proper coordinate graph (parabola + line) | `q02`, `q03`, `q10`, `q12`, `q16`, `q18` |
| **2026-03-18** | **S3Q19 keyword gap**: added "5 students" to `applies_both_criteria.evidence_keywords` for lazy-persona coverage | `s3q19_statistical_choices.json` |
| **2026-03-18** | **Cascade re-scan bug**: added second `advanceConcepts()` call after `advanceConceptsFromLLM()` so LLM-unlocked concepts trigger keyword cascade | `server.js` |
| **2026-03-18** | **Concept Engine v2**: dual pipeline (keywords + LLM-as-Judge), additive evaluation | `server.js`, all 47 cartridges |
| **2026-03-18** | **Unicode normalization**: `normalizeUnicode()` converts superscripts/subscripts to ASCII before keyword matching | `server.js` — 157 keywords affected |
| **2026-03-18** | **Boundary-aware matching**: `keywordMatch()` with digit-boundary and word-boundary logic for short keywords | `server.js` — 70+ short keywords |
| **2026-03-18** | **Session lifecycle**: reflection sequencing + `session_complete` flag + `turnsAfterMastery` tracking | `server.js`, `public/index.html` |
| **2026-03-18** | **Configurable diagrams**: `diagram_visible` field controls diagram panel rendering; `katex_html` for formula diagrams | Schema + frontend |
| **2026-03-16** | **Sec 3 content**: 20 cartridges (s3q01–s3q20) built and validated | `data/cartridges/sec3/` |
| **2026-03-16** | **Problem text fidelity**: verbatim source transcription enforced; 3 hallucinations removed from s3q20 | Content protocol |
| **2026-03-15** | **SVG protocol**: HALT-INVENTORY-BUILD-VERIFY mandatory for all diagrams | Dev workflow |
| **2026-03-14** | **Sec 4 SVG audit**: 27 cartridge SVGs cross-referenced against source; 10 fixed | `data/cartridges/sec4/` |
| **2026-03-14** | **MC fidelity**: source-first workflow; 5 cartridges with hallucinated distractors fixed (q04, q05, q07, q09, q10) | Content protocol |

### Fix History

#### Sec 4 Fixes (2026-03-14)

| Cartridge | Issue | Fix |
|-----------|-------|-----|
| q04 | SVG wrong x-range | Full SVG rebuild with correct [-3,3] |
| q12 | Scatter plot missing tick labels | Added numeric tick labels |
| q17 | Entire geometry/SVG/solution wrong | Full rebuild |
| q22 | Missing dimension labels | Added "3" labels |
| q23 | False-start solution_path steps | Cleaned |
| q25 | SVG leaked D(2,4) coordinate | Removed |
| q26 | SVG had extraneous 15° arc | Removed |

#### Sec 3 Fixes (2026-03-16)

| Cartridge | Severity | Issue | Fix |
|-----------|----------|-------|-----|
| s3q03 | CRITICAL | Expression had ⁴ applied wrong; debug traces in solution_path | Fixed expression, SVG, solution_path |
| s3q19 | CRITICAL | Step 15 self-contradictory | Cleaned |
| s3q05 | MEDIUM | Wrong intermediate in formula_explanation | Corrected to `2(2x² + 4x)` |
| s3q01 | MEDIUM | Missing misconceptions for A, B, C | Added |
| s3q06 | MEDIUM | Missing misconceptions for B, C, D | Added |

#### Post-V6.0 Quality Fixes (2026-03-18)

| Cartridge | Issue | Fix |
|-----------|-------|-----|
| `server.js` | LLM-as-Judge unlocking concepts did not trigger keyword cascade re-scan | Added second `advanceConcepts()` after `advanceConceptsFromLLM()` |
| s3q19 | Lazy persona couldn't light `applies_both_criteria` — missing keyword | Added `"5 students"` to `evidence_keywords` |
| q02 | intro_hook restated all 3 r-values already in problem_text table | Trimmed to strategic framing only |
| q03 | diagram was formula cheat-sheet showing `(a+b)²` / `(a−b)²` identities | Set `diagram: null` — server generates text-fallback |
| q10 | intro_hook restated AB=30, BD=24 already visible in diagram | Trimmed to "Look at the diagram carefully" |
| q12 | intro_hook gave away `r ≈ ±(1 − s/L)` formula | Removed formula; kept "ellipse method" mention |
| q16 | diagram was 536-byte text card showing equations — not a graph | Rebuilt as coordinate plane: parabola y=x²−5x+4, line y=x+4, two intersection points |
| q18 | intro_hook restated comparison goal from problem_text | Trimmed to direct start |
| s3q14 | diagram had "sm", "lg", "White Border" annotations + algebraic expressions baked in | Rebuilt: clean geometry with vertex labels only, matching original exam |

#### Concept Engine v2 Fixes (2026-03-18)

| Issue | Scope | Fix |
|-------|-------|-----|
| Unicode keywords never matched ASCII input | 157 keywords / 47 cartridges | Added `normalizeUnicode()` |
| Keyword and LLM eval were exclusive | All cartridges | Made additive (both fire) |
| Short keywords caused false positives | 70+ keywords ≤2 chars | Added `keywordMatch()` with boundary matching |
| No session end state | All cartridges | Added reflection sequencing + `session_complete` |

### Lessons Learned (49 entries)

**Content fidelity (1–9, 16–22, 26–29, 35–43)**
- MC options are sacred — all four from source, never generated (#20)
- Correct answer ≠ correct cartridge — verify ALL options (#21)
- Never restructure question type (#22)
- One bad number cascades everywhere — grep the whole cartridge (#23)
- Problem text must be verbatim from source (#35)
- Paraphrasing is hallucination (#37)
- Intro hook must never leak strategy (#38) or measurements (#39)
- MC options belong in problem_text, always (#41)
- Gold tip bubbles = source booklet concept review (#42)
- Five UI sections, three audiences (#43)
- Never fabricate graphs for text-only questions (#26)
- SVG must never reveal answer values (#27)
- Geometry diagrams need ALL source points (#28)
- Content fidelity audit must cross-reference source (#29)

**Diagram/SVG (10–15, 17–19, 25, 30–34)**
- OCR insufficient for geometry — manual topology audit required (#10)
- Vector tracing mandatory — PNG fallback forbidden (#11)
- Legibility gate ≥14pt (#12)
- Never infer missing labels (#16)
- Subtraction audit mandatory (both directions) (#17)
- "?" markers are pedagogically critical (#18)
- Visual angle fidelity — verify with dot-product (#19)
- Canvas utilization measurable (≥40%) (#25)
- HALT-INVENTORY-BUILD-VERIFY mandatory for every SVG (#30)
- ABSENT list prevents hallucination (#31)
- Line style properties must be observed, never assumed (#32)
- Multimodal verification is the only real verification (#33)
- Diagrams must never contain MC options (#34)

**Concept engine (44–49)**
- Unicode ≠ ASCII in keyword matching (#44)
- Keyword + LLM eval must be additive (#45)
- Short keywords cause false positives — boundary matching required (#46)
- Sessions must have a defined end state (#47)
- Track turns-after-mastery to detect runaway sessions (#48)
- One reflection question at a time (#49)

**System (1–9, 23–24)**
- Image mapping is treacherous — .docx image# ≠ question# (#3)
- depends_on must never create cycles (#7)
- Dark SVG backgrounds forbidden (#8)
- Automated integrity gate mandatory (#24)

### SKILL.md Version History

| Version | Date | Changes |
|---------|------|---------|
| v1.0 | Feb 2026 | Initial 27-cartridge pipeline, 4 renderer categories |
| v2.0 | Mar 2026 | Vector tracing protocol, hallucination prevention, GEOMETRY_TRACER, legibility gate, lessons 10–15 |
| v2.1 | Mar 2026 | Label hallucination prevention, subtraction audit, "?" markers, visual angle fidelity (lessons 16–19) |
| v2.2 | Mar 2026 | Content integrity protocol, MC fidelity rules, 5 cartridges fixed (Q04/Q05/Q07/Q09/Q10), lessons 20–24 |
| v2.3 | Mar 2026 | Full SVG content audit — 10 cartridges fixed (5 fabricated graphs, 3 solution leaks, 2 missing elements), lessons 26–29 |
| v2.4 | Mar 15 2026 | HALT-INVENTORY-BUILD-VERIFY protocol (born from Q25 ×4 failures, Q21 ×8 iterations), lessons 30–34 |
| v3.0 | Mar 18 2026 | Cartridge anatomy, problem text fidelity, conversation rules, S3Q20 fixed (3 hallucinations), lessons 35–43 |
| v3.1 | Mar 18 2026 | **Schema V6.0** — Concept Engine v2 (Unicode normalization, dual pipeline, session lifecycle, boundary matching), lessons 44–49 |
| v3.2 | Mar 18 2026 | **Quality pass** — cascade re-scan bug, S3Q19 keyword gap, 6 Sec4 redundancy fixes (Q02/Q03/Q10/Q12/Q16/Q18), S3Q14 diagram rebuild |

### Validation Status

| Check | Result |
|-------|--------|
| JSON validity (all 47) | ✅ |
| SVG embedded (all 47) | ✅ |
| Cartridge ↔ Diagram sync | ✅ |
| Leakage scan (answer values in SVGs) | ✅ |
| MC misconceptions present | ✅ |
| Server API serves 47 | ✅ |
