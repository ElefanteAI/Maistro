# API Reference

Base URL: `http://localhost:3001`

All responses include `Cache-Control: no-store, no-cache, must-revalidate`.

---

## GET /api/health

Server status check.

**Response**
```json
{
  "ok": true,
  "cartridges_loaded": 47,
  "provider": "xai",
  "model": "grok-4-1-fast-reasoning",
  "llm_available": true
}
```

---

## GET /api/cartridges

List all cartridges. Optional query param: `?level=sec3|sec4`

**Response** — array, sorted by level then numeric ID:
```json
[
  {
    "id": "s3q17",
    "title": "Renting a School Bus (S3 Q17)",
    "type": "linear_relations",
    "level": "sec3",
    "concepts": 6
  }
]
```

---

## GET /api/cartridge/:id

Returns a **safe subset** of one cartridge. Solution data is stripped before responding.

**Fields never sent to the browser:**
`evidence_keywords`, `formula_explanation`, `misconceptions`, `solution_path`, `final_answer`, `guardrails`, `strategy_overview`

**Example:** `GET /api/cartridge/s3q17`

**Response**
```json
{
  "question_id": "s3q17",
  "question_title": "Renting a School Bus (S3 Q17)",
  "question_type": "linear_relations",
  "level": "sec3",
  "problem_text": "A school is organizing a trip...",
  "diagram": {
    "type": "crafted_svg",
    "svg": "<svg viewBox='0 0 720 480'>...</svg>",
    "description": "Table showing rental options"
  },
  "diagram_visible": true,
  "concept_tag": "Relations and functions",
  "study_tip": "Check both patterns: constant rate of change and constant product.",
  "formulas": "Rate of change = Δy / Δx",
  "concept_order": ["understands_goal", "finds_option1_rule", "identifies_option1_cost", "finds_option2_rule", "identifies_option2_cost", "compares_and_concludes"],
  "concepts": {
    "understands_goal": {
      "description": "understands we need to find cost per person and compare",
      "depends_on": [],
      "state": "UNLIT"
    }
  },
  "global_config": { "units": "$", "locale": "quebec" }
}
```

**Formula-mode questions** (`diagram_visible: false`) return `"diagram": null`.

---

## POST /api/start

Start a tutoring session. Resets any existing session for this `cartridge_id + session_id` pair and delivers the tutor's opening message.

**Request**
```json
{
  "cartridge_id": "s3q17",
  "session_id": "session-1710765432100"
}
```

**Response**
```json
{
  "response": "Welcome! Let's work through the School Bus problem together. You have two bus rental options in front of you — what do you think the goal of this problem is?",
  "concept_states": {
    "understands_goal": "BLOCKED",
    "finds_option1_rule": "UNLIT",
    "identifies_option1_cost": "UNLIT",
    "finds_option2_rule": "UNLIT",
    "identifies_option2_cost": "UNLIT",
    "compares_and_concludes": "UNLIT"
  },
  "lit_count": 0,
  "total_concepts": 6,
  "diagram": { "type": "crafted_svg", "svg": "<svg...>" },
  "problem_text": "..."
}
```

---

## POST /api/chat

Send a student message and receive a Socratic tutoring response.

**Request**
```json
{
  "cartridge_id": "s3q17",
  "message": "I think the slope is 12 dollars per person for the first option",
  "session_id": "session-1710765432100"
}
```

**Response**
```json
{
  "response": "You've got it — the rate for Option 1 is $12 per person. Now let's look at Option 2. Can you spot a pattern in those numbers?",
  "concept_states": {
    "understands_goal": "LIT",
    "finds_option1_rule": "LIT",
    "identifies_option1_cost": "UNLIT",
    "finds_option2_rule": "BLOCKED",
    "identifies_option2_cost": "UNLIT",
    "compares_and_concludes": "UNLIT"
  },
  "lit_count": 2,
  "total_concepts": 6,
  "all_lit": false,
  "session_complete": false,
  "mode": "grok"
}
```

**`mode` values:**

| Value | Meaning |
|---|---|
| `grok` | xAI Grok answered |
| `ollama` | Local Ollama model answered |
| `local-fallback` | No LLM available — keyword-based local response |

**When `all_lit: true`:**
The response includes a celebration message. The server begins delivering `final_reflection` questions one at a time.

**When `session_complete: true`:**
The session is finished. The "Next Question" button appears in the UI.

---

## POST /api/reset/:id

Delete a session.

**Query param:** `?session_id=session-1710765432100`

**Response**
```json
{ "ok": true }
```

---

## GET /api/provider

Get the current AI provider status.

**Response**
```json
{
  "provider": "xai",
  "model": "grok-4-1-fast-reasoning",
  "available": true,
  "grok_disabled": false
}
```

---

## POST /api/provider

Switch the active AI provider at runtime. No restart needed.

**Request**
```json
{ "provider": "ollama" }
```

Valid values: `"xai"` | `"ollama"`

Switching to `"xai"` also resets the circuit breaker (`grok_disabled → false`).

**Response**
```json
{
  "ok": true,
  "provider": "ollama",
  "model": "qwen3.5:9b"
}
```
