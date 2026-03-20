# Version History

---

## Versioning Policy

This project uses **Semantic Versioning**: `X.Y.Z` — Major.Minor.Patch.

| Part | Name | When to bump |
|---|---|---|
| **X** | MAJOR | Breaking change — schema migration required, existing installs break, user action needed |
| **Y** | MINOR | New feature, backward-compatible (new cartridge field, new UI capability, new endpoint) |
| **Z** | PATCH | Bug fix, documentation addition, internal cleanup, small improvements |

---

## Current Version: 6.1.1 — March 2026

**Cartridge Schema Version: `6.1.0`**  
All 47 cartridges (20 Sec 3 + 27 Sec 4) are at `cartridge_version: "6.1.0"`.

---

## V6.1.1 — Sec 4 SKILL2.0 Audit (Keyword Hardening + Structural Scaffolding)

### What Changed

#### Phase A — Fleet-Wide Engagement Leak Patch
All 27 Sec 4 cartridges had `choices[2]` (third engagement response) replaced with generic prompts. Six cartridges were false-positive (already generic) but patched for fleet consistency.

#### Server — Unicode Math Symbol Normalization
`normalizeUnicode()` in `server.js` expanded with 6 new rules:
- `−` (U+2212 unicode minus) → `-` (ASCII hyphen)
- `–` (U+2013 en-dash) → `-`
- `—` (U+2014 em-dash) → `-`
- `≈` (U+2248) → kept as-is (both sides use it)
- `×` (U+00D7) → `*`
- `÷` (U+00F7) → `/`

**Root cause:** Student input used ASCII hyphens but cartridge keywords contained Unicode minus signs — keyword matching silently failed.

#### Phase D Round 1 — Keyword Hardening (12 cartridges, 189 keywords)
Added missing legitimate mathematical vocabulary to `evidence_keywords` across 12 cartridges:

| Cartridge | Keywords Added | Example |
|---|---|---|
| s4q05 | Algebraic terms | `"factored"`, `"simplified"` |
| s4q09 | Trig fundamentals | `"tan"`, `"opposite/adjacent"` |
| s4q14 | Quadratic vocabulary | `"vertex"`, `"opens"` |
| s4q16 | System-solving terms | `"substitute"`, `"parabola"` |
| s4q19 | Series/quadratic terms | `"common difference"`, `"discriminant"` |
| s4q21 | Area/integral terms | `"base times height"`, `"integral"` |
| s4q22 | Factoring expressions | `"factor"`, `"perimeter"` |
| s4q27 | Proof vocabulary | `"discriminant"`, `"b²-4ac"` |

#### Phase D Round 2 — Structural Scaffolding (4 cartridges)

| Cartridge | Change | Rationale |
|---|---|---|
| **s4q08** | MC letter-forcing scaffold in `novice_scaffold` | Students described correlation correctly but never typed a letter (A/B/C/D) |
| **s4q10** | Aggressive numerical `formula_explanation` for Pythagorean steps | Step-by-step scaffolding: `AD² = 30² − 24²` → `AD = √324 = 18` |
| **s4q12** | Blind-ruler measurement handoff: L≈4.8, s≈1.2; `final_answer` changed to `−0.75` | Digital delivery makes physical ruler measurement impossible — platform constraint fix |
| **s4q18** | Concept collapse: 11 → 6 macro-concepts | 11 sequential concepts caused timeout; collapsed into pedagogically-grouped macro-concepts |

#### Phase D Round 3 — Dependency Relaxation (s4q10, s4q12)

**Root cause diagnosed:** Concept-chain bottleneck. When `understands_goal` keywords were too narrow for casual student phrasing, *all* downstream concepts stayed BLOCKED indefinitely — even when the student demonstrated mastery of later steps.

**Fix applied:**
- Massively broadened `understands_goal` keywords (catch-all for informal phrasing)
- Set logically-independent concepts to `depends_on: []` (parallel evaluation)
- Relaxed downstream concepts to depend on `understands_goal` only, not full sequential chain

### Files Modified (V6.1.0 → V6.1.1)

**Server — `server.js`**
- `normalizeUnicode()`: Added 6 `.replaceAll()` rules for math symbol normalization

**Cartridge Data — 12 files patched** (all in `data/cartridges/sec4/`)
- Round 1 keywords: s4q05, s4q09, s4q14, s4q16, s4q19, s4q21, s4q22, s4q27
- Round 2 structural: s4q08, s4q10, s4q12, s4q18
- Round 3 dependency: s4q10, s4q12

**All 27 Sec 4 cartridges**: `choices[2]` engagement leak patched (Phase A)

### Validation (V6.1.1)
- 81/81 simulator runs pass (27 cartridges × 3 personas ≥ 85% completion)
- 0 stale exits across all runs
- All 12 patched files pass JSON validation
- Anti-overfitting gate verified — all changes are systemic teaching improvements

### Updated Content Stats (V6.1.1)

| Metric | Value | Change from V6.1.0 |
|---|---|---|
| Total cartridges | 47 | — |
| Total concepts | 275 | −5 (s4q18 collapse) |
| Average concepts per cartridge | 5.9 | −0.1 |
| Min concepts | 4 | — |
| Max concepts | 10 (s4q26) | Was 11 (s4q18) |
| Total solution steps | 450 | −17 |
| Average solution steps | 9.6 | −0.3 |

---

## V6.1.0 — Diagram Visibility System + Formula-Mode UX

### What Changed

#### Diagram Enable/Disable per Question
Every cartridge now has a `diagram_visible` boolean field. Formula-only questions (where the SVG was just typesetting the problem statement) now have `diagram: null` and `diagram_visible: false`. The diagram panel is hidden and replaced by enhanced formula rendering.

#### Formula-Mode UI
When `diagram_visible === false`, the frontend activates formula-mode:
- Problem card gets `.formula-mode` CSS class
- KaTeX display equations enlarged (1.35em, 20px margin)
- Problem text font bumped to 17px / 1.75 line-height
- Dynamic badge shows `{concept_tag} · No Diagram` (e.g. "Algebraic expressions — Factoring · No Diagram")
- Diagram panel hidden entirely

#### Server-Side
`normalizeDiagram()` returns `null` immediately when `cart.diagram_visible === false` — no text-fallback SVG generated for formula questions.

### Question Classification

#### Sec 3 — 20 Questions

| Category | Count | Questions |
|---|---|---|
| FORMULA (diagram disabled) | 5 | s3q02, s3q03, s3q10, s3q12, s3q18 |
| GEOMETRY | 7 | s3q04, s3q05, s3q07, s3q09, s3q14, s3q16, s3q20 |
| TABLE | 5 | s3q01, s3q06, s3q13, s3q17, s3q19 |
| CHART | 2 | s3q08, s3q11 |
| WORD PROBLEM | 1 | s3q15 |

#### Sec 4 — 27 Questions

| Category | Count | Questions |
|---|---|---|
| FORMULA (diagram disabled) | 8 | s4q01, s4q03, s4q05, s4q07, s4q13, s4q14, s4q24, s4q27 |
| GEOMETRY | 10 | s4q06, s4q09, s4q10, s4q11, s4q15, s4q17, s4q18, s4q20, s4q21, s4q22, s4q26 |
| ANALYTIC GEOMETRY | 3 | s4q16, s4q19, s4q25 |
| CHART | 3 | s4q04, s4q08, s4q12 |
| TABLE/PROBABILITY | 1 | s4q23 |
| STATISTICS | 1 | s4q02 |

**Total: 13 FORMULA (disabled) + 34 VISUAL (enabled)**

### Files Modified (V6.0 → V6.1)

**Cartridge Data — 13 files**
- 5 Sec 3 formula files: `diagram: null`, `diagram_visible: false`, legacy `katex_html`/`svg_legacy` fields removed
- 8 Sec 4 formula files: `diagram: null`, `diagram_visible: false`, redundant SVG payloads removed
- All 47 files: `cartridge_version` bumped from `"6.0.0"` to `"6.1.0"`

**Frontend — `public/index.html`**
- CSS: `.problem-card.formula-mode` styles for enhanced formula rendering
- CSS: `.formula-badge` pill badge (accent color, uppercase)
- HTML: `id="problem-card"` added to problem section, `#formula-badge` div added
- JS: `startQuestion()` toggles `.formula-mode` class and updates badge text based on `diagram_visible`

**Server — `server.js`**
- `normalizeDiagram()`: early return `null` when `cart.diagram_visible === false`

### Validation (V6.1.0)
- All 47 cartridges pass JSON validation
- Each file has exactly 1 `diagram_visible` field (no duplicates)
- All 13 FORMULA questions: `diagram === null`, `diagram_visible === false`
- All 34 VISUAL questions: `diagram !== null`, `diagram_visible === true`
- Full API test confirms correct `/api/cartridge/{id}` responses for all 47 questions

---

## V6.0.0 — Base V6 Schema

Initial V6 release with:
- Socratic concept graph engine (`concept_order` with dependencies + state machine)
- Crafted SVG diagrams embedded in JSON
- KaTeX rendering via `$$` / `$` delimiters in `problem_text`
- Anti-overfitting guardrails (`leakage_patterns`, `validation_patterns`)
- Conversation anchors (`intro_hook`, `novice_scaffold`, `engagement_response`)
- Session management with concept state tracking
- 47 cartridges: 20 Sec 3 + 27 Sec 4

### V6.0.0 Changelog — What Changed from V5.0.0

| Date | Change | Scope |
|---|---|---|
| **2026-03-18** | **LLM-as-Judge evaluation**: LLM appends `concept_eval` block; server parses YES/NO per concept | `server.js`, all 47 cartridges |
| **2026-03-18** | **Unicode normalization**: `normalizeUnicode()` converts superscripts/subscripts to ASCII before keyword matching | `server.js` — 157 keywords affected |
| **2026-03-18** | **Boundary-aware matching**: `keywordMatch()` with digit-boundary and word-boundary logic for short keywords | `server.js` — 70+ short keywords |
| **2026-03-18** | **Session lifecycle**: reflection sequencing + `session_complete` flag + `turnsAfterMastery` tracking | `server.js`, `public/index.html` |
| **2026-03-18** | **Configurable diagrams**: `diagram_visible` field controls diagram panel rendering; `katex_html` for formula diagrams | Schema + frontend |
| **2026-03-18** | **S3Q14 diagram rebuild**: removed solving-hint annotations — clean vertex-label geometry matching source exam | `s3q14_nested_rectangles.json` |
| **2026-03-18** | **Sec 4 redundancy pass**: trimmed 5 intro_hooks restating problem data; Q03 diagram removed; Q16 diagram rebuilt as proper coordinate graph | `s4q02`, `s4q03`, `s4q10`, `s4q12`, `s4q16`, `s4q18` |
| **2026-03-18** | **S3Q19 keyword gap**: added "5 students" to `applies_both_criteria.evidence_keywords` for lazy-persona coverage | `s3q19_statistical_choices.json` |
| **2026-03-18** | **Cascade re-scan bug**: added second `advanceConcepts()` call after `advanceConceptsFromLLM()` so LLM-unlocked concepts trigger keyword cascade | `server.js` |
| **2026-03-16** | **Sec 3 content**: 20 cartridges (s3q01–s3q20) built and validated | `data/cartridges/sec3/` |
| **2026-03-16** | **Problem text fidelity**: verbatim source transcription enforced; 3 hallucinations removed from s3q20 | Content protocol |
| **2026-03-15** | **SVG protocol**: HALT-INVENTORY-BUILD-VERIFY mandatory for all diagrams | Dev workflow |
| **2026-03-14** | **Sec 4 SVG audit**: 27 cartridge SVGs cross-referenced against source; 10 fixed | `data/cartridges/sec4/` |
| **2026-03-14** | **MC fidelity**: source-first workflow; 5 cartridges with hallucinated distractors fixed (s4q04, s4q05, s4q07, s4q09, s4q10) | Content protocol |

---

## Fix History

### Sec 4 Fixes (2026-03-14)

| Cartridge | Issue | Fix |
|---|---|---|
| s4q04 | SVG wrong x-range | Full SVG rebuild with correct [-3,3] |
| s4q12 | Scatter plot missing tick labels | Added numeric tick labels |
| s4q17 | Entire geometry/SVG/solution wrong | Full rebuild |
| s4q22 | Missing dimension labels | Added "3" labels |
| s4q23 | False-start solution_path steps | Cleaned |
| s4q25 | SVG leaked D(2,4) coordinate | Removed |
| s4q26 | SVG had extraneous 15° arc | Removed |

### Sec 3 Fixes (2026-03-16)

| Cartridge | Severity | Issue | Fix |
|---|---|---|---|
| s3q03 | CRITICAL | Expression had ⁴ applied wrong; debug traces in solution_path | Fixed expression, SVG, solution_path |
| s3q19 | CRITICAL | Step 15 self-contradictory | Cleaned |
| s3q05 | MEDIUM | Wrong intermediate in formula_explanation | Corrected to `2(2x² + 4x)` |
| s3q01 | MEDIUM | Missing misconceptions for A, B, C | Added |
| s3q06 | MEDIUM | Missing misconceptions for B, C, D | Added |

### Post-V6.0 Quality Fixes (2026-03-18)

| Cartridge | Issue | Fix |
|---|---|---|
| s3q14 | Diagram had solving-hint annotations ("sm", "lg", "White Border", algebraic expressions) | Full diagram rebuild — clean vertex-label geometry only |
| s4q03 | Diagram was a formula cheat-sheet | Diagram removed entirely (`diagram_visible: false`) |
| s4q16 | Diagram was incorrect — not a coordinate graph | Rebuilt as proper parabola + line system |
| s4q02, s4q10, s4q12, s4q18 | intro_hook restated problem data (leakage) | Trimmed to orientation-only opening |
| s3q19 | `applies_both_criteria` never LIT for lazy persona | Added "5 students" keyword |
| server.js | LLM-unlocked concepts did not cascade to keyword check | Added second `advanceConcepts()` call after `advanceConceptsFromLLM()` |

---

## Content Stats (V6.1.1)

| Metric | Value |
|---|---|
| Total cartridges | 47 |
| Sec 3 cartridges | 20 |
| Sec 4 cartridges | 27 |
| Total concepts | 275 |
| Average concepts per cartridge | 5.9 |
| Min concepts | 4 (s4q02, s4q03, s4q04, s4q08, s4q22) |
| Max concepts | 10 (s4q26) |
| Total solution steps | 450 |
| Average solution steps | 9.6 |
| Formula-mode questions | 13 |
| SVG diagram questions | 21 |
| Source image questions | 13 |

---

## V5.0.0 — Universal Cartridge System (January 2026)

Windows-only proof-of-concept. Python/Flask backend on port 5001, DeepSeek Cloud API, `.bat` installer. Shipped 3 cartridges: Q02 (Polynomial Expansion), Q11 (Linear Graph Analysis), Q16 (Birdhouse Surface Area). Concept-based scaffolding and misconception detection were already present. No web-portable cartridge format; diagrams were bundled per question; no KaTeX, no session state, no SVG schema.

Replaced entirely by V6.0.0: cross-platform Node.js/Express, 47-cartridge JSON schema, embedded SVGs, KaTeX rendering, and the full concept dependency graph engine.
