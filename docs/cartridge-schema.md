# Cartridge Schema (V5.0)

A **cartridge** is a self-contained JSON file encoding everything needed to tutor a single exam question. Each cartridge is the single source of truth for its question — the server reads it once at startup and derives all behavior from it.

## Full Schema

```json
{
  "cartridge_version": "5.0",
  "question_id": "s3q17",
  "question_type": "linear_relations",
  "question_title": "Renting a School Bus (S3 Q17)",
  "problem_text": "Full exam question verbatim (including MC options A/B/C/D)",
  "strategy_overview": "Brief solving approach — LLM reference only, never sent to browser",
  "final_answer": "Option 2 ($24/person vs $36.80/person)",
  "solution_path": [
    "Step 1: Find slope from the graph...",
    "Step 2: Find y-intercept...",
    "..."
  ],
  "global_config": { "units": "$", "locale": "quebec" },
  "conversation_anchors": {
    "intro_hook": "Welcome! Today we are working on...",
    "novice_scaffold": {
      "opening": "Empathetic acknowledgment for struggling students",
      "first_question": "Simplest possible first step as a question",
      "options": "Hint for the first question"
    },
    "engagement_response": {
      "empathy": "Validate the student's frustration",
      "why_it_matters": "Real-world connection to motivate",
      "choices": ["Skip option", "Try one more thing", "Just the answer — but you'll miss the practice"]
    },
    "clarification_responses": { "topic_key": "Quick definition or explanation" }
  },
  "diagram": {
    "type": "crafted_svg",
    "svg": "<svg viewBox='0 0 720 480'>...</svg>",
    "image_file": "questions_imageNN.png",
    "description": "Alt text / accessibility description"
  },
  "guardrails": { "leakage_patterns": ["option 2", "$24", "$36.80"] },
  "final_reflection": ["Why is Option 1 linear?", "What if 50 people joined?"],
  "concept_order": ["understands_goal", "finds_option1_rule", "..."],
  "concepts": {
    "understands_goal": {
      "description": "understands we need to find cost per person and compare",
      "evidence_keywords": ["compare", "cost per person", "cheaper"],
      "depends_on": [],
      "state": "UNLIT",
      "formula_explanation": "We need to find the rule for each option...",
      "misconceptions": { "wrong_idea": "correction response" },
      "validation_pattern": "\\b[Aa]\\b"
    }
  },
  "concept_tag": "Relations and functions",
  "study_tip": "Check both patterns: constant rate of change and constant product.",
  "formulas": "Rate of change = Δy / Δx",
  "diagram_visible": true
}
```

## Field Reference

### Top-Level Fields

| Field | Type | Sent to Browser | Description |
|-------|------|:---:|-------------|
| `cartridge_version` | string | ✅ | Always `"5.0"` |
| `question_id` | string | ✅ | Unique ID: `s3q01`–`s3q20` (Sec 3) or `q01`–`q27` (Sec 4) |
| `question_type` | string | ✅ | One of: `statistics`, `algebra`, `geometry`, `linear_relations`, `trigonometry`, `composite`, `probability` |
| `question_title` | string | ✅ | Human-readable title with question number |
| `problem_text` | string | ✅ | Full verbatim exam question **including MC options** |
| `strategy_overview` | string | ❌ | Brief solving approach — injected into LLM prompt only |
| `final_answer` | string | ❌ | Correct answer — revealed only after ALL concepts LIT |
| `solution_path` | array | ❌ | Step-by-step worked solution (4–28 steps) |
| `global_config` | object | ✅ | `{ "units": "...", "locale": "quebec" }` |
| `conversation_anchors` | object | Partial | `intro_hook` sent; scaffolds/engagement used server-side |
| `diagram` | object | ✅ | SVG or image reference for the visual |
| `guardrails` | object | ❌ | Leakage patterns injected into LLM prompt |
| `final_reflection` | array | ❌ | Extension questions asked after completion |
| `concept_order` | array | ✅ | Ordered list of concept IDs |
| `concepts` | object | Partial | Only `description` sent; keywords/formulas/misconceptions stripped |
| `concept_tag` | string | ✅ | Topic category (displayed as gold badge) |
| `study_tip` | string | ✅ | Study advice (displayed as gold tip bubble) |
| `formulas` | string | ✅ | Key formulas (displayed as gold tip bubble) |
| `diagram_visible` | boolean | ✅ | Whether diagram panel is shown |

### Concept Node Schema

Each concept in the `concepts` object follows this structure:

```json
{
  "concept_id": {
    "description": "What the student demonstrates",
    "evidence_keywords": ["keyword1", "keyword2"],
    "depends_on": ["prior_concept_id"],
    "state": "UNLIT",
    "formula_explanation": "Detailed math walkthrough for tutor hints",
    "misconceptions": { "wrong_idea": "correction response" },
    "validation_pattern": "\\b[Aa]\\b"
  }
}
```

| Field | Sent to Browser | Purpose |
|-------|:---:|---------|
| `description` | ✅ | What mastery of this concept looks like |
| `evidence_keywords` | ❌ | Words/phrases that indicate understanding (used by keyword evaluator) |
| `depends_on` | ✅ | Array of prerequisite concept IDs (forms the DAG) |
| `state` | — | Initial state, always `"UNLIT"` (managed at runtime) |
| `formula_explanation` | ❌ | Detailed math walkthrough — fed to LLM for hint generation |
| `misconceptions` | ❌ | Known wrong answers → targeted correction responses |
| `validation_pattern` | ❌ | Regex for final answer validation (e.g., `"\\b[Aa]\\b"` for MC) |

## Concept Graph Rules

1. **First concept** is always `understands_goal` (no dependencies, starts BLOCKED)
2. **Last concept** is typically `identifies_answer` (or `compares_and_concludes` for comparison problems)
3. **Dependencies form a DAG** — no cycles allowed
4. **Parallel branches** are supported (e.g., two independent calculations that feed a comparison)
5. Each logical "aha" moment in the solution = one concept node

### Example: Linear Chain with Parallel Branches (s3q17)

```
understands_goal ─┬─→ finds_option1_rule → computes_option1_cost ─┬─→ compares_and_concludes
                  └─→ finds_option2_rule → computes_option2_cost ─┘
```

### Example: Multi-Phase (Q18 — 11 concepts)

```
understands_goal → finds_JP → area_JNP ────────────────┐
                 → finds_VS → area_VTS ──→ sum_A ──────→ compares → identifies_answer
                 → area_VPS ─────────────┐              ↑
                 → finds_PV → angle_VJP → area_JPV → sum_B ─┘
```

## Diagram Types

| Type | `diagram.type` | Field | Served As |
|------|---------------|-------|-----------|
| **Crafted SVG** | `crafted_svg` | `diagram.svg` (inline string) | Embedded in API response |
| **Source Image** | `source_image` | `diagram.image_file` | `/images/{filename}` static file |
| **Text Fallback** | Auto-generated | — | Generated SVG from title (when no diagram provided) |

### SVG Design Standards

- **ViewBox**: `0 0 720 480` (landscape) or custom
- **Background**: `#faf8f4` (warm paper tone)
- **Grid lines**: `#d4cfc6`, stroke-width 0.5
- **Axes**: `#3a3a3a`, stroke-width 1.5, with arrow markers
- **Labels**: `Georgia, serif`, `#172121`, minimum 14pt
- **Colors**: Primary `#b64828` (red), secondary `#1a6b62` (teal), tertiary `#d2a73b` (gold)
- **Points**: r=5 circles with offset labels
- **Shaded regions**: color at opacity 0.15
- **Canvas utilization**: ≥40% of viewBox area

## Conversation Anchors

### intro_hook
The tutor's opening message. Must start with a greeting, orient the student to the topic, and ask ONE Socratic question. Must never restate the problem, reveal strategy steps, or leak measurements from the diagram.

### novice_scaffold
Three-part scaffold for struggling students:
- `opening`: Empathetic acknowledgment
- `first_question`: Simplest possible first step
- `options`: Hint for the first question

### engagement_response
Recovery for disengaged students:
- `empathy`: Validate frustration
- `why_it_matters`: Real-world connection
- `choices`: Three options (skip / try more / answer — never containing the actual answer)

### clarification_responses
Topic-keyed quick definitions, used server-side only.

## Guardrails

The `leakage_patterns` array contains phrases that would spoil the answer. These are injected into the LLM system prompt as forbidden phrases:

```
GUARDRAILS — NEVER say these phrases directly:
  - "option 2"
  - "$24"
  - "$36.80"
Guide the student to discover these ideas themselves.
```
