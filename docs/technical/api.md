# API Reference

> **Question answered:** What request and response contract does the shipped MAESTRO server expose?
> **Authority:** Canonical shipped API contract

Base URL: `http://127.0.0.1:3001`

All responses include `Cache-Control: no-store, no-cache, must-revalidate`.

Provider metadata is driven by `data/providers/llm.json`. Add OpenAI-compatible providers there first, then expose any provider-specific environment variables in `.env.example` and installer docs.

---

## Request planes and example scope

Example model names and labels illustrate response shapes; they do not select the release candidate or authorise a provider/model change. Use provider metadata for configuration and [current work](../development/current-work.md) for candidate identity and qualification.

The Student workspace sends `X-Maestro-Response-Plane: student` on `/api/start`, `/api/chat` and the student cartridge request. This selects response shaping; it is not authentication. Tutor-only endpoints separately require the Tutor token.

- Ordinary Student turn responses include visible reply, progress, input affordances and completion/resume fields. They omit `concept_states`, `analytics`, internal routing/coherence, `mode` and detailed `usage`.
- Student cartridge responses omit `concept_order` and `concepts`.
- Requests without the student-plane header retain the full shapes illustrated below. Do not treat these examples as the browser Student payload.
- `X-Maestro-Test-Insights: 1` selects diagnostic student output with graph/analytics and routing fields. Its `usage` exposes provider/model/source identity rather than token totals. Diagnostic selection does not replace Tutor endpoint authorization.

`X-Maestro-Tutor-Profile` separately selects an available `local`, `test`, `production` or isolated `development` profile. Without a valid explicit header, LLM-primary requests use `local`; otherwise the environment/default profile applies. Model labels in examples are illustrative: inspect `/api/health` for the running configuration and current work for qualification.

Implementation owners: `lib/tutor-profile.js`, `lib/student-api.js`, `lib/turn-bundle.js` and corresponding `server.js` routes.

---

## Locale contract

Content endpoints accept locale from, in priority order:

1. `?locale=en|fr`
2. JSON body field `"locale": "en" | "fr"`
3. `Accept-Language` header (`en-US` resolves to `en`, `fr-CA` resolves to `fr`)

Supported locales are `en` and `fr`; default is `en`. An explicit unsupported locale returns `400`:

```json
{
  "error": "Unsupported locale",
  "locale": "es",
  "source": "query",
  "supported": ["en", "fr"]
}
```

During the bilingual rollout, missing French cartridge leaves fall back to English and the response or item includes:

```json
{ "meta": { "locale": "fr", "locale_fallback": "en" } }
```

No fallback metadata means the returned localized fields were available in the requested locale.

---

## Session analytics contract

Full and diagnostic `POST /api/start` and `POST /api/chat` responses expose server-owned `analytics`. Ordinary Student-plane responses omit it; authenticated Tutor View obtains the same session's evidence through Tutor APIs. Clients must not reconstruct learning health from local UI counters.

Live analytics are tied to `session_id + cartridge_id` and reset by `/api/start` when `resume` is false or by `/api/reset/:id`. Sessions produce persisted session insight snapshots when `MAESTRO_SESSION_INSIGHTS_ENABLED` is not `false`. Both live analytics and persisted snapshots store counters, concept states, and event metadata only — not student message text or chat history.

```json
{
  "analytics": {
    "started_at": "2026-06-12T01:23:45.000Z",
    "elapsed_seconds": 18,
    "mastery": {
      "lit": 2,
      "total": 6,
      "percent": 33,
      "completed": false,
      "completion_turn": null,
      "active_concept_id": "finds_option1_rule",
      "active_concept_description": "finds the rule for option 1",
      "pending_evidence_count": 0,
      "last_concept_delta": 1
    },
    "turns": {
      "student": 3,
      "productive": 2,
      "idle": 1,
      "idle_ratio": 0.333,
      "current_idle_streak": 0,
      "max_idle_streak": 1,
      "turns_per_lit_concept": 1.5
    },
    "modes": {
      "current": "deepseek",
      "counts": { "deepseek": 3 }
    }
  }
}
```

### Intervention and quality counters (shipped)

Deterministic intervention and quality counters are additions to the full/diagnostic `analytics` object. Ordinary Student-plane responses omit that object. No student message text is included.

```json
{
  "analytics": {
    "interventions": {
      "misconceptions": 2,
      "scaffolds": 5,
      "scaffold_max_tier": 3,
      "engagement_triggers": 1
    },
    "quality": {
      "concepts_per_turn": 0.42,
      "tutor_question_ratio": 0.48,
      "desync_events": 1,
      "leakage_redactions": 0,
      "idle_ratio_status": "review",
      "max_idle_streak_status": "pass"
    }
  }
}
```

| Block | Field | Meaning |
|-------|-------|---------|
| `interventions` | `misconceptions` | Count of deterministic misconception replies (`mode: misconception`) |
| `interventions` | `scaffolds` | Count of stuck-tier hint escalations from `stuckCounts` |
| `interventions` | `scaffold_max_tier` | Highest scaffold level fired this session (1–3) |
| `interventions` | `engagement_triggers` | Count of disengagement recovery paths fired |
| `quality` | `concepts_per_turn` | `mastery.lit / turns.student` |
| `quality` | `tutor_question_ratio` | Fraction of tutor turns containing `?` (shared with simulator) |
| `quality` | `desync_events` | Turns where positive acknowledgement fired with `last_concept_delta === 0` before mastery |
| `quality` | `leakage_redactions` | Count of `redactPreMasteryLeakage` applications (pattern text not exposed) |
| `quality` | `idle_ratio_status` | `pass` (&lt; 0.30) \| `review` (0.30–0.40) \| `warn` (&gt; 0.40) |
| `quality` | `max_idle_streak_status` | `pass` (&lt; 3) \| `warn` (≥ 3) |

Definitions are shared with `lib/session-metrics.js` and `student-engine/evaluator.js` so live Tutor View and simulator reports use one threshold set. Live counter state and event append are owned by `lib/session-analytics.js`; `server.js` only wires cartridge/session context into that owner.

### Session export

`GET /api/session/export?session_id=&cartridge_id=&locale=` returns a tutor-safe JSON snapshot: final `analytics`, `concept_states`, `events[]` (counter-only), and mode totals. No `history` or student message text.

Missing sessions return `404`; the export endpoint does not create a new session.

### Persisted session insight reports

The server persists the latest counter-only snapshot on start, progress, resume, and completion. Completed sessions include `completed_at`.

Storage defaults:

| Setting | Default | Meaning |
|---------|---------|---------|
| `MAESTRO_SESSION_INSIGHTS_ENABLED` | enabled unless set to `false` | Enables counter-only snapshot persistence |
| `MAESTRO_SESSION_INSIGHT_DIR` | `data/session-insights/` | Local JSON snapshot directory |

Snapshot files are runtime artifacts and are ignored by git. They are session insight snapshots, not a chat archive.

`GET /api/session/report?session_id=&cartridge_id=` returns a persisted `maestro-session-insight-v1` snapshot:

```json
{
  "schema": "maestro-session-insight-v1",
  "session_id": "session-1710765432100",
  "cartridge_id": "s4q04",
  "student_id": "local-student-id",
  "student_label": null,
  "source": "session_complete",
  "completed_at": "2026-06-21T12:00:00.000Z",
  "analytics": {},
  "concept_states": {},
  "concept_states_summary": { "LIT": 3, "BLOCKED": 0, "UNLIT": 0 },
  "mastery_summary": { "lit": 3, "total": 3, "percent": 100, "completed": true },
  "modes_summary": {},
  "events": []
}
```

`GET /api/tutor/sessions?student_id=&cartridge_id=&limit=` returns summary rows for the Tutor View History tab. The response excludes full events and transcripts:

```json
{
  "sessions": [
    {
      "session_id": "session-1710765432100",
      "cartridge_id": "s4q04",
      "student_id": "local-student-id",
      "completed_at": "2026-06-21T12:00:00.000Z",
      "mastery_summary": { "percent": 100, "completed": true },
      "turns": { "student": 1 },
      "interventions": {},
      "quality": {}
    }
  ],
  "meta": {
    "persistence": "session insight snapshots",
    "includes_transcripts": false
  }
}
```

### Tutor authentication

Tutor-only endpoints require the shared secret configured as `MAESTRO_TUTOR_TOKEN` in `.env`. If omitted on first boot, MAESTRO generates a token and persists it to `.env`.

Send the token on every tutor-only request:

- Header: `X-Maestro-Tutor-Token: <token>`
- Query fallback: `?tutor_token=<token>` (use only when headers are unavailable)

`GET /api/health` returns `tutor_auth_required: true` but never exposes the token.

`POST /api/settings/tutor-token` validates a submitted token for Tutor View setup:

```json
{ "token": "your-maestro-tutor-token" }
```

Returns `200 { "ok": true }` on success or `401` on failure.

Protected routes:

- `GET /api/session/export`
- `GET /api/session/report`
- `GET /api/tutor/sessions`
- `GET /api/tutor/roster`
- `GET /api/tutor/topics`
- `GET /api/cartridge/:id/tutor`
- `POST /api/tutor/note`
- `POST /api/tutor/session-control`

Student routes (`/api/start`, `/api/chat`, `/api/cartridge/:id`, etc.) do not require the tutor token.

### Tutor roster, topics, and action plane

`GET /api/tutor/roster?student_id=&limit=` aggregates snapshots by student and returns `needs_push` when an incomplete session has mastery below `80%` plus an idle/engagement risk signal.

`GET /api/tutor/topics?student_id=&limit=&format=json|csv` rolls snapshots up by cartridge `concept_tag`. `format=csv` returns `text/csv` for pilot exports.

`GET /api/cartridge/:id/tutor?locale=` returns tutor-only support fields: authored `concept_order`, concept descriptions, recovery scaffolds, formula hints, and misconception replies. Final-answer concepts are redacted and their answer-bearing `formula_hint` values are omitted. The endpoint does not return answer keys, solution paths, evidence keywords, or guardrails. Requires tutor authentication; the Student cartridge remains graph-free even when requested with a valid Tutor token.

`POST /api/tutor/note` stores private coaching context for the next tutor reply:

```json
{
  "cartridge_id": "s4q04",
  "session_id": "session-1710765432100",
  "note": "Ask for the interval before the answer letter."
}
```

`POST /api/tutor/session-control` pauses or resumes one live session:

```json
{
  "cartridge_id": "s4q04",
  "session_id": "session-1710765432100",
  "paused": true
}
```

When paused, `POST /api/chat` returns `423` with the current counter state and does not call a tutor model.

Additional fields on full/diagnostic analytics responses:

| Field | Meaning |
|-------|---------|
| `usage_totals` | Rolled-up tutor token counters for the session |
| `last_turn_flags.desync` | Whether the latest tutor turn was flagged as tutor/graph desync |
| `last_turn_flags.scaffold_level` | Last hint tier fired (1–3), if any |

Tutor View uses `mastery.last_concept_delta` and `last_turn_flags.desync` for turn-level margin tags in Tutor View only. These tags are derived from the server analytics response; the browser does not compute a separate desync definition.

## Token usage contract

Full `POST /api/chat` responses include `usage` when a tutor provider call was made; deterministic replies with no call return `"usage": null`. `/api/start` currently uses a deterministic opening/resume response and returns null usage in its full payload. Ordinary Student-plane responses omit usage; diagnostic output exposes identity only.

Saved simulator runs preserve this object on each tutor log entry, add synthetic-student usage on each student log entry, and aggregate totals in each run summary plus the saved batch matrix.

```json
{
  "usage": {
    "provider": "deepseek",
    "model": "deepseek-v4-flash",
    "source": "maestro_tutor_chat",
    "calls": 1,
    "prompt_tokens": 4821,
    "completion_tokens": 176,
    "total_tokens": 4997,
    "cached_tokens": 0,
    "cache_miss_tokens": 4821,
    "reasoning_tokens": 0,
    "raw": {}
  }
}
```

---

## GET /api/health

Server status check.

**Response**
```json
{
  "ok": true,
  "cartridges_loaded": 47,
  "cartridges_total": 47,
  "cartridges_excluded": [],
  "grok_configured": false,
  "cloud_configured": false,
  "provider": "ollama",
  "provider_label": "Ollama (gemma3n:e2b)",
  "model": "gemma3n:e2b",
  "llm_available": true,
  "providerOllamaAvailable": true,
  "runtime_contract_sha256": "<sha256>",
  "cartridge_behavior_sha256": {
    "s3q01": "<sha256>",
    "...": "one entry per loaded cartridge"
  }
}
```

The simulator uses both hash surfaces as a fail-closed preflight: its worktree runtime and every selected cartridge must match what this server loaded at startup before any provider call begins.

---

## GET /api/locales

List supported UI/content locales.

**Response**
```json
{
  "supported": ["en", "fr"],
  "default": "en"
}
```

---

## GET /api/locale/:locale

Return the UI string catalog for one locale. Invalid locale returns `400`.

**Example:** `GET /api/locale/fr`

**Response**
```json
{
  "$meta": {
    "locale": "fr",
    "language": "Français (Québec)"
  },
  "app": {
    "title": "MAESTRO"
  }
}
```

---

## GET /api/cartridges

List all cartridges. Optional query params: `?level=<discovered-level>&locale=fr` (for example, `level=sec3`). Obtain level values from the unfiltered response; they are not a fixed API enum.

Production-excluded cartridges are omitted from this list. There are no default exclusions after the S4Q07 source correction; set `MAESTRO_PRODUCTION_EXCLUDED_CARTRIDGES` explicitly only for a known unresolved source or production-risk override.

**Response** — array, sorted by level then numeric ID:
```json
[
  {
    "id": "s3q17",
    "title": "Renting a School Bus (S3 Q17)",
    "type": "linear_relations",
    "level": "sec3",
    "concepts": 6,
    "meta": { "locale": "en" }
  }
]
```

---

## GET /api/cartridge/:id

Returns a **safe subset** of one cartridge. Solution data is stripped before responding.

Production-excluded cartridges return `404`.

**Fields omitted by this endpoint:**
`evidence_keywords`, `formula_explanation`, `misconceptions`, `solution_path`, `final_answer`, `guardrails`, `strategy_overview`

**Example:** `GET /api/cartridge/s3q17?locale=fr`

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
      "description": "understands we need to find cost per person and compare"
    }
  },
  "meta": {
    "locale": "fr",
    "locale_fallback": "en"
  }
}
```

**Formula-mode questions** (`diagram_visible: false`) return `"diagram": null`.

---

## POST /api/start

Start a tutoring session. By default this resets any existing session for this `cartridge_id + session_id` pair and delivers the tutor's opening message. With `"resume": true`, MAESTRO reuses an in-memory session or restores the latest counter-only snapshot for that `session_id + cartridge_id` without restoring a transcript.

Production-excluded cartridges return `404`.

**Request**
```json
{
  "cartridge_id": "s3q17",
  "session_id": "session-1710765432100",
  "student_id": "student-123",
  "student_label": "Student A",
  "resume": true,
  "locale": "fr"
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
  "problem_text": "...",
  "analytics": {
    "mastery": { "lit": 0, "total": 6, "percent": 0 },
    "turns": { "student": 0, "productive": 0, "idle": 0 }
  },
  "usage": null,
  "meta": {
    "locale": "fr",
    "locale_fallback": "en"
  }
}
```

---

## POST /api/chat

Send a student message and receive a Socratic tutoring response.

Production-excluded cartridges return `404`.

For a cartridge with a source-backed `problem_contract`, every chat request must include `learner_action` as `"work"` or `"help"`. The Student must choose whether the message submits work or asks for help; the server does not infer that choice from message text. An omitted action returns `400` with `error: "learner_action_required"` before session lookup or turn processing. This requirement does not change the legacy chat contract for cartridges without a `problem_contract`.

For these cartridges, completed mathematical work may be entered separately as the optional `completed_calculation` string with `completed_calculation_version: 1`. The field is never populated from the dialogue, Tutor response, or answer choice. When supplied, it is validated as one complete calculation and stored separately from `message`; an empty dialogue is allowed when the calculation is non-empty. The entire field is assessed, so unsupported prefixes, tails, or rows are not silently discarded. A missing field leaves dialogue available for help and does not assert that a calculation was completed. The field is limited to 4,000 characters; malformed or unsupported versions return `400` before session processing. Cartridges without `problem_contract` retain their legacy message contract.

**Request**
```json
{
  "cartridge_id": "s3q17",
  "message": "I think the slope is 12 dollars per person for the first option",
  "session_id": "session-1710765432100",
  "locale": "en"
}
```

For a `problem_contract` cartridge, add the explicit action, for example:

```json
{
  "cartridge_id": "s3q02",
  "message": "I expanded the square and got ...",
  "session_id": "session-1710765432100",
  "learner_action": "work",
  "completed_calculation": "(4*x - 1)^2 = 16*x^2 - 8*x + 1",
  "completed_calculation_version": 1,
  "locale": "en"
}
```

The dialogue and calculation can be submitted independently. For a calculation-only submission, use `"message": ""` and provide the non-empty version-1 calculation field. A clicked answer choice remains a choice selection and does not replace this calculation field.

The only accepted `learner_action` values are `"work"` and `"help"`; any other value returns `400` before turn processing.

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
  "mode": "xai",
  "analytics": {
    "mastery": { "lit": 2, "total": 6, "percent": 33, "last_concept_delta": 2 },
    "turns": { "student": 1, "productive": 1, "idle": 0, "idle_ratio": 0 }
  },
  "usage": {
    "provider": "xai",
    "model": "grok-4.20-0309-non-reasoning",
    "source": "maestro_tutor_chat",
    "calls": 1,
    "prompt_tokens": 5088,
    "completion_tokens": 211,
    "total_tokens": 5299,
    "cached_tokens": 0,
    "cache_miss_tokens": 5088,
    "reasoning_tokens": 0,
    "raw": {}
  },
  "meta": { "locale": "en" }
}
```

**Common `mode` values on full/diagnostic responses:**

| Value | Meaning |
|---|---|
| `xai` | xAI Grok answered |
| `deepseek` | DeepSeek answered |
| `openai` | OpenAI answered |
| `openrouter` | OpenRouter answered |
| `ollama` | Local Ollama model answered |
| `local-fallback` | Bounded cartridge fallback after unavailability, rejected delivery or another recovery condition |
| `guardrail` | Prompt-injection guard blocked the student message |

**When `all_lit: true`:**
Every graph concept is LIT. This alone does not imply `session_complete:true`: an unresolved learner concern can keep the session open. Conversely, a validated cartridge-declared solution route can complete a lesson while unused method concepts remain unassessed. Read `session_complete` for the server's completion decision. Reflection remains optional.

**When `session_complete: true`:**
The activity is finished. The UI offers contextual choices: another activity, the next activity in the same topic when one exists, and the next level only at the catalog boundary.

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
  "active": "xai",
  "providers": [
    {
      "id": "xai",
      "kind": "cloud",
      "name": "xAI Grok",
      "short_label": "xAI",
      "icon": "☁️",
      "label": "xAI Grok (grok-4.20-0309-non-reasoning)",
      "model": "grok-4.20-0309-non-reasoning",
      "cloud": true,
      "key_required": true,
      "key_hint": "xai-<alphanumeric>",
      "key_placeholder": "xai-...",
      "configured": true,
      "available": true
    },
    {
      "id": "deepseek",
      "label": "DeepSeek (deepseek-v4-flash)",
      "model": "deepseek-v4-flash",
      "cloud": true,
      "key_required": true,
      "configured": false,
      "available": false
    },
    {
      "id": "openai",
      "label": "OpenAI (gpt-5.4-nano-2026-03-17)",
      "model": "gpt-5.4-nano-2026-03-17",
      "cloud": true,
      "key_required": true,
      "configured": false,
      "available": false
    },
    {
      "id": "openrouter",
      "label": "OpenRouter (deepseek/deepseek-v4-flash)",
      "model": "deepseek/deepseek-v4-flash",
      "cloud": true,
      "key_required": true,
      "configured": false,
      "available": false
    },
    {
      "id": "ollama",
      "label": "Ollama (gemma3n:e2b)",
      "model": "gemma3n:e2b",
      "cloud": false,
      "key_required": false,
      "configured": true,
      "available": true
    }
  ]
}
```

---

## POST /api/provider

Switch the active AI provider at runtime. No restart needed.

**Request**
```json
{ "provider": "ollama" }
```

Valid values: `"xai"` | `"deepseek"` | `"openai"` | `"openrouter"` | `"ollama"`

Switching to a cloud provider resets that provider's circuit breaker.

**Response**
```json
{
  "active": "ollama",
  "model": "gemma3n:e2b",
  "label": "Ollama (gemma3n:e2b)",
  "cloud": false,
  "configured": true
}
```

---

## POST /api/settings/apikey

Set a cloud provider API key at runtime and persist it to `.env`. xAI keys must match `xai-<alphanumeric>`; DeepSeek, OpenAI, and OpenRouter keys must be 10-500 characters with no spaces.

**Request**
```json
{ "provider": "deepseek", "key": "..." }
```

**Response**
```json
{
  "ok": true,
  "provider": "deepseek",
  "model": "deepseek-v4-flash",
  "label": "DeepSeek (deepseek-v4-flash)"
}
```
