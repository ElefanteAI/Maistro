# Changelog

All notable changes to MAESTRO are documented in this file.

Format: [Keep a Changelog](https://keepachangelog.com/en/1.0.0/)  
Versioning: [Semantic Versioning](https://semver.org/) — `X.Y.Z`

| Part | Name | When to bump |
|---|---|---|
| **X** | MAJOR | Breaking change — schema migration required, existing installs break |
| **Y** | MINOR | New feature, backward-compatible (new cartridge field, new capability) |
| **Z** | PATCH | Bug fix, documentation addition, internal cleanup |

---

## [6.1.1]

### Fixed
- **Phase A — Engagement leakage**: 19/20 Sec 3 cartridges had `conversation_anchors.engagement_response.choices[2]` containing the literal final answer. Replaced with 4 rotating generic templates. Verified 20/20 SAFE.
- **Phase B — Numeric validation**: Added `numeric_validation` fields to `s3q19` (`computes_means` expected=80.48, `computes_Q3` expected=87.5).
- **Phase C — Keyword hardening**: Fixed 6 dangerous keyword patterns across 6 cartridges:
  - `s3q19`: `"AND"` → `"both conditions"` (prevented false match on "understand")
  - `s3q12`: `"add"` → `"add like terms"` (prevented false match on "addition")
  - `s3q20`: added `"21665.60"` to leakage_patterns
  - `s3q02`, `s3q05`, `s3q15`: added 3rd keyword to sparse concepts
- **Phase D — Simulator gate**: 5 cartridges failed initial 60-simulation batch (s3q03, s3q14, s3q15, s3q17, s3q20). Root cause: keyword matching gaps — students demonstrated understanding but exact substrings missed synonyms, abbreviations, and formatting variants. All fixed:
  - `s3q03`: added caret/space variants for exponent notation, `"power rule"`, `"flip and multiply"`
  - `s3q14`: added `"big rectangle"`, `"minus shaded"`, `"outer rectangle"`, `"equal sides"`
  - `s3q15`: added `"1494 hrs"`, `"t=1494"`, `"draining"`, `"empty in 1494"`
  - `s3q17`: added `"comparing"`, `"per person"`, `"inverse variation"`, `"product constant"`, `"better deal"`
  - `s3q20`: added `"Pythagorean"`, `"right triangle"`, `"minus triangle"`, `"cost rule"`, `"from the graph"`
- Re-tested all 5 cartridges: 15/15 simulations pass at 100% (3 personas × 5 cartridges).

---

## [6.1.0]

### Added
- `diagram_visible` boolean field on all 47 cartridges — controls diagram panel per question
- Formula-mode UI: `.formula-mode` CSS class on problem card, enlarged KaTeX equations (1.35em), `.formula-badge` pill badge
- 13 formula-only questions classified: `diagram: null`, `diagram_visible: false` (5 Sec 3 + 8 Sec 4)
- `CHANGELOG.md` (this file) — GitHub-standard release log
- `docs/dev/version-history.md` — full internal changelog with fix tables
- `docs/dev/agent-prompt.md` — AI development agent system prompt
- Semver `X.Y.Z` versioning policy adopted across all files
- V5.0.0 documented in version history for lineage

### Changed
- Sec 4 cartridge naming: `q01`–`q27` → `s4q01`–`s4q27` (files, `question_id`, diagrams) — consistent with Sec 3 `s3qXX` convention
- `server.js` `normalizeDiagram()`: early return `null` when `diagram_visible === false` — no text-fallback SVG generated for formula questions
- All 47 cartridges: `cartridge_version` bumped `"6.0.0"` → `"6.1.0"`
- Monolithic `docs/MAESTRO.md` replaced with structured `docs/` subdirectory (5 user docs + `docs/dev/`)
- `package.json` / `package-lock.json`: version aligned to `6.1.0`

### Fixed
- S3Q14 diagram: removed solving-hint annotations — clean vertex-label geometry only
- S4Q03 diagram: formula cheat-sheet SVG removed — diagram disabled entirely
- S4Q16 diagram: rebuilt as proper coordinate graph (parabola + line system)
- S4Q02, S4Q10, S4Q12, S4Q18: `intro_hook` trimmed — removed problem-data restatement
- S3Q19: `applies_both_criteria` keyword gap — added "5 students" trigger
- `server.js`: LLM-unlocked concepts now cascade to keyword check (second `advanceConcepts()` after `advanceConceptsFromLLM()`)

---

## [6.0.0]

Initial V6 release. Full rewrite from V5.0.0 — new stack, new schema, not backward-compatible.

### Added
- 47 cartridges: 20 Sec 3 (s3q01–s3q20) + 27 Sec 4 (q01–q27)
- Socratic concept graph engine (`concept_order` + dependency DAG: UNLIT → BLOCKED → LIT)
- LLM-as-Judge evaluation: `concept_eval` block parsed from LLM response — additive with keyword matching
- Unicode normalization: `normalizeUnicode()` converts superscripts/subscripts to ASCII (157 keywords affected)
- Word-boundary keyword matching (70+ short keywords)
- Session lifecycle: reflection sequence, `session_complete` flag, `turnsAfterMastery` tracking
- Dual LLM provider: xAI Grok (cloud) + Ollama (local), switchable at runtime via UI dropdown
- Circuit breaker: auto-disables cloud LLM after 3 consecutive failures
- SVG diagrams embedded in cartridge JSON (`crafted_svg` and `source_image` types)
- KaTeX rendering via `$$` / `$` delimiters in `problem_text`
- Anti-overfitting guardrails: `leakage_patterns`, `validation_patterns`
- Conversation anchors: `intro_hook`, `novice_scaffold`, `engagement_response`
- HALT-INVENTORY-BUILD-VERIFY SVG protocol (mandatory for all geometry diagrams)
- Student simulation engine (`student-engine/`) with 3 personas

### Fixed
- Sec 4 SVG audit: 27 diagrams cross-referenced against source exam; 10 rebuilt
- MC option fidelity: 5 cartridges (s4q04, s4q05, s4q07, s4q09, s4q10) fixed for hallucinated distractors
- S3Q03: exponent expression wrong; debug traces removed from `solution_path`
- S3Q19: Step 15 self-contradiction resolved

---

## [5.0.0]

Windows-only proof-of-concept. Python/Flask on port 5001, DeepSeek Cloud API, `.bat` installer.  
3 cartridges: Q02 (Polynomial Expansion), Q11 (Linear Graph Analysis), Q16 (Birdhouse Surface Area).  
Not production-ready. Replaced entirely by V6.0.0.
