# Tutoring Insights Co-Pilot PRD

> **Status**: adopted — 2026-06-20
> **Implementation status**: Phase A+B+C+D+E+F shipped — 2026-06-21
> **Audience**: Codex, planners, maintainers implementing Tutor View and session analytics
> **Loading model**: browse-first / route-first when scoping tutoring-insights work
> **Verification path**: cross-check implementation against `public/index.html`, `server.js`, `lib/session-analytics.js`, `docs/technical/api.md`, and targeted simulator artifacts; simulator alignment against `student-engine/evaluator.js`
> **Research basis**: [tutoring-insights-research-2026-06-20.md](tutoring-insights-research-2026-06-20.md) (adopted-with-implementation)

## Question this PRD answers

How do we extend MAESTRO’s existing Tutor View and server-owned `analytics` into a usable co-pilot layer **without** a greenfield dashboard, while holding corrected engineering priorities and explicit provider boundaries?

## Decision

Adopt the Phase A-F implementation anchored on Tutor View + `buildSessionAnalytics()` + concept graph. The shipped co-pilot layer now covers live analytics, deterministic events, counter-only persistence, roster/push signals, topic rollups, and a minimal tutor action plane without a greenfield dashboard or chat transcript archive.

### Corrected priorities (2026-06-20)

These supersede the priority table in the research report §9 where they differ:

| Priority | Work | Rationale |
|----------|------|-----------|
| **P0** | **Metrics-first** — Phase A then Phase B | Tutor View already computes ~60% unused analytics; wiring and event counters deliver immediate co-pilot value without engine behavior risk |
| **P1** | **Local `llama3.1:8b` tutor default** | Ollama is the production tutor runtime under test; `llama3.1:8b` is the adopted local default for cost-controlled tutoring proofs |
| **P2** | **French secondary** | French cartridge human review and `fr_complete:true` continue, but do not block or preempt tutoring-insights phases |
| **P3** | **Sec 4 — no full reruns** | After a pilot or targeted proof passes, do not rerun covered question/persona pairs; continue with remaining paths only unless a release gate explicitly requires one saved full-batch artifact (same cost discipline as Sec 3 French diagnostics) |

### Provider boundary (non-negotiable)

| Role | Allowed providers | Forbidden |
|------|-------------------|-----------|
| **MAESTRO tutor** (live + simulator under test) | Ollama local (`llama3.1:8b` default), cloud providers for dev comparison | — |
| **Synthetic student** (simulator only) | Cloud/dev models: DeepSeek Flash, xAI, OpenAI, OpenRouter | **Ollama / any local model** |

`student-engine` must reject Ollama as a student provider. All-Ollama probes mix two variables and are invalid for tutor-quality conclusions. Ollama is **tutor only**.

---

## Authority

- This PRD is authoritative for **Phase A-F scope, acceptance, and priorities** as of MAESTRO **6.6.1**.
- Shipped runtime behavior remains `docs/technical/architecture.md`, `docs/technical/api.md`, and `server.js`.
- Gap analysis and Hydro alignment remain in the research report; this PRD is the **implementation adoption record**.

---

## Phase A — Wire server analytics + session export

**Scope:** `public/index.html`, `server.js` (export endpoint only), `data/i18n/ui/{en,fr}.json` as needed.

**Goal:** Tutor View renders ≥90% of the **current** documented `analytics` contract; human tutors can download a session snapshot without transcript persistence.

### A.1 — Wire existing `analytics` fields in Tutor View

| Field / block | UI target | Notes |
|---------------|-----------|-------|
| `mastery.pending_evidence_count` | KPI panel row | “Almost there” signal |
| `mastery.active_concept_id`, `active_concept_description` | Focus panel | Prefer API over client recompute from `concept_states` |
| `mastery.completion_turn` | KPI panel | Show when `completed: true` |
| `turns.productive`, `turns.idle` | KPI panel | Separate from momentum tags |
| `turns.max_idle_streak` | KPI panel | Align with sim gate threshold (3) |
| `turns.idle_ratio` | KPI panel or momentum | Server-owned; remove browser `staleTurns` fallback when `analytics` present |
| `modes.counts` | KPI panel “Modes” strip | Surface misconception / local-fallback / guardrail loops |
| `elapsed_seconds` | KPI panel | Session duration |
| `usage` (per response) | Optional tutor-only chip | Roll-up not required in Phase A |

**Fixes bundled in Phase A:**

- `friendlyConceptText()` — apply FR locale transforms on FR sessions (research §5 item 11).
- Wire or remove dead i18n: `kpi.flowing`, `kpi.stalling`, `tracker.title`.

### A.2 — Session export

**Endpoint (new):** `GET /api/session/export`

**Query params:** `session_id`, `cartridge_id`, optional `locale`

**Response:** JSON snapshot — **no student message text**:

```json
{
  "session_id": "session-1710765432100",
  "cartridge_id": "s3q17",
  "exported_at": "2026-06-20T12:00:00.000Z",
  "analytics": { },
  "concept_states": { },
  "mastery_summary": {
    "lit": 4,
    "total": 6,
    "percent": 67,
    "completed": false
  },
  "modes_summary": { "deepseek": 5, "misconception": 1 }
}
```

**Tutor View:** “Export session” control in KPI panel (Tutor View only). Download as `maestro-session-{cartridge_id}-{session_id}.json`.

**Privacy:** Export contains counters and concept states only — not `history`, not student messages. Aligns with documented “no student data” stance for chat; snapshots are an explicit scoped exception.

### Phase A — Non-goals

- New server analytics fields beyond export wrapper (Phase B).
- Turn-level `events[]` array.
- Cross-session persistence, roster, or SQLite.
- Tutor action plane (pause, inject, override graph).
- Role gating or auth for Tutor View toggle.
- Full transcript archive or parent portal.
- Simulator changes.
- Cartridge or `lightConcept` behavior changes.

### Phase A — Acceptance

- [x] Tutor View displays all fields in §A.1 when present in API responses.
- [x] Focus panel uses `analytics.mastery.active_concept_*` when available.
- [x] No client-derived idle/stale counters when `state.sessionAnalytics` is set.
- [x] FR session: focus panel concept labels respect locale (manual `?locale=fr` walkthrough).
- [x] `GET /api/session/export` returns valid JSON for an in-progress session; 404 when session missing.
- [x] Export file contains no student `message` text or `history` entries.
- [x] Manual test script: start session → 3+ chat turns with at least one misconception or idle turn → toggle Tutor View → confirm KPI rows → export → validate JSON schema.

### Phase A — Verification paths

| Check | Path |
|-------|------|
| Analytics contract | `docs/technical/api.md` § Session analytics contract |
| UI wiring | `public/index.html` — `updateKPIs`, `updateFocusPanel`, export handler |
| Export endpoint | `server.js` — `GET /api/session/export` |
| i18n | `node scripts/i18n/audit_ui.js` |
| No engine regression | Existing simulator targeted proof on one Sec 3 + one Sec 4 cartridge (no full batch) |

---

## Phase B — Deterministic event counters + shared metrics

**Scope:** `server.js`, `lib/session-analytics.js`, `lib/session-metrics.js`, `public/index.html` (intervention strip and turn tags), `student-engine/simulator.js` (log `analytics` per turn), thin wrapper in `student-engine/evaluator.js`.

**Goal:** Live Tutor View and simulator use **one definition** for misconception hits, stuck tier, desync, and leakage redactions. Counters are deterministic — no new LLM calls.

### B.1 — In-memory event append

Append to `session.events[]` from existing hooks inside `finalizeReply` / `lightConcept` / `recordSessionTurn`:

```text
{ turn, type, concept_id?, mode?, delta?, scaffold_level?, misconception_key? }
```

**Event types (Phase B minimum):**

| `type` | Source | Tutor-safe payload |
|--------|--------|-------------------|
| `concept_lit` | `lightConcept` | `concept_id`, `delta` |
| `misconception` | `findBlockedMisconceptionReply` | `misconception_key`, `concept_id` |
| `scaffold` | `buildLocalTutorReply` / `stuckCounts` | `concept_id`, `scaffold_level` (1–3) |
| `desync` | shared `POSITIVE_ACKNOWLEDGEMENT_RE` + `last_concept_delta === 0` | `turn` |
| `leakage_redaction` | `redactPreMasteryLeakage` | count only; no matched pattern text in API |
| `engagement` | disengagement path | count only |
| `mode` | `recordSessionTurn` | `mode` |

### B.2 — Extend `buildSessionAnalytics()` (shipped contract)

New blocks documented in `docs/technical/api.md` § Session analytics contract — shipped 2026-06-21:

```json
{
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
```

**Status field semantics** (shared with simulator thresholds):

| Field | `pass` | `review` | `warn` |
|-------|--------|----------|--------|
| `idle_ratio_status` | &lt; 0.30 | 0.30–0.40 | &gt; 0.40 |
| `max_idle_streak_status` | &lt; 3 | — | ≥ 3 |

**Shared module:** `lib/session-metrics.js` ports `POSITIVE_ACKNOWLEDGEMENT_RE`, idle/stale counting, question-ratio logic, and desync detection from `student-engine/evaluator.js` so live and sim definitions cannot drift.

**Analytics owner:** `lib/session-analytics.js` owns live counter state, event append, and analytics snapshot construction. `server.js` only supplies session/cartridge context and calls the shared owner.

### B.3 — Tutor View (Phase B additions)

- “Interventions this session” strip: misconceptions, scaffolds (max tier), desync count, leakage redactions.
- Chat turn margin tags: `+N concepts` on productive turns; amber desync tag when server flags desync on that turn.
- Quality status chips for `idle_ratio_status` and `max_idle_streak_status`.

### B.4 — Simulator alignment

- `student-engine/simulator.js` logs `chatResult.analytics` on each tutor turn in saved JSON.
- Evaluator can compare live `quality.desync_events` and `interventions.*` against transcript-derived metrics; discrepancies are bugs.

### Phase B — Non-goals

- Persisting `events[]` across server restart (Phase C).
- Exposing `evidence_keywords`, solution paths, or leakage pattern text to tutor UI.
- Changing `lightConcept` timing or Socratic completion boundaries.
- Replacing concept graph with Understand/Plan/Execute scoring.
- Using simulator batch KPIs as live tutor KPIs without shared-module parity.
- Full Sec 4 batch rerun for metrics validation — use targeted proofs only.

### Phase B — Acceptance

- [x] One manual desync turn (praise + no graph advance) increments `quality.desync_events` and shows amber tag in Tutor View.
- [x] Misconception reply increments `interventions.misconceptions` and appends `events[]` entry with `misconception_key`.
- [x] Stuck escalation increments `interventions.scaffolds` and records `scaffold_level` 1–3.
- [x] `redactPreMasteryLeakage` increments `quality.leakage_redactions` without exposing pattern text.
- [x] Saved simulator run includes per-turn `analytics`; `quality.desync_events` matches evaluator count for same session.
- [x] `idle_ratio_status` and `max_idle_streak_status` match simulator pass/review thresholds on a known review-level proof artifact.
- [x] No change to concept lit timing on regression cartridge pair (one Sec 3 + one Sec 4 targeted sim).

### Phase B — Verification paths

| Check | Path |
|-------|------|
| Planned API contract | `docs/technical/api.md` § Session analytics contract — Phase B extensions |
| Shared metrics | `lib/session-metrics.js` |
| Server counters | `server.js` — `buildSessionAnalytics`, `finalizeReply` hooks |
| Sim logging | `student-engine/simulator.js` per-turn `analytics` |
| Parity | Compare live session export + sim JSON on same cartridge with scripted turns |
| Cost discipline | Targeted sim only — no Sec 4 full batch unless release gate |

---

## Implementation closeout — 2026-06-21

Phase A-F are implemented as a server-owned co-pilot layer with one shared analytics owner, one shared metric threshold source, local JSON session-insight persistence, roster/push aggregation, topic rollup/export, and minimal tutor controls.

Phase C shipped behavior:

- `/api/start` and `/api/chat` persist the latest `maestro-session-insight-v1` snapshot when persistence is enabled; completed snapshots carry `completed_at`.
- Snapshots contain final `analytics`, `concept_states`, `concept_states_summary`, `events[]`, and optional client-provided `student_id` / `student_label`.
- Snapshots explicitly exclude `history` and student message text.
- `GET /api/session/report?session_id=&cartridge_id=` retrieves persisted reports after server restart.
- `GET /api/tutor/sessions?student_id=&cartridge_id=&limit=` returns summary rows for the Tutor View History tab.
- Persistence defaults to `data/session-insights/`, can be disabled with `MAESTRO_SESSION_INSIGHTS_ENABLED=false`, and can be redirected with `MAESTRO_SESSION_INSIGHT_DIR`.
- Runtime snapshots are ignored by git.

Phase D/E/F shipped behavior:

- `GET /api/tutor/roster` aggregates snapshots by student and flags `needs_push` when an incomplete session has low mastery plus idle/engagement risk.
- `GET /api/tutor/topics` rolls snapshots up by `concept_tag` and supports JSON plus CSV export via `?format=csv`.
- `GET /api/cartridge/:id/tutor` exposes tutor-only scaffolds/misconception support while redacting final-answer concepts and omitting answer-bearing `formula_hint` values. Tutor-only endpoints require `X-Maestro-Tutor-Token` (see `MAESTRO_TUTOR_TOKEN` in `.env`).
- `POST /api/tutor/note` stores a private note injected into the next tutor prompt without exposing it to the student.
- `POST /api/tutor/session-control` pauses/resumes a live session; paused `/api/chat` returns `423`.
- Tutor View surfaces roster, topic rollup, note/pause controls, tutor support, History, and local/URL session resume (`?q=&session_id=`).

Verified checks:

- `node --check server.js lib/session-analytics.js lib/session-metrics.js student-engine/evaluator.js student-engine/report.js student-engine/simulator.js`
- `node scripts/i18n/audit_ui.js`
- `node scripts/i18n/audit.js --strict`
- `node scripts/check_keyword_matching.js`
- `node scripts/release/bump_version.js --check`
- `git diff --check`
- Browserless parse of the inline UI script in `public/index.html`
- No-paid API smoke on port `3114`: `/api/start`, two `/api/chat` turns, `/api/session/export`; export had events, no `history`, and `0` token usage
- Counter probe: misconception, scaffold tier, engagement, desync, leakage-redaction, usage totals, and last-turn flags all incremented through `lib/session-analytics.js`
- No-paid Phase C API smoke on port `3198`: missing export returned `404`; `s4q04` completed `3/3` concepts through deterministic fallback; report persisted as `maestro-session-insight-v1`; `/api/session/report` and `/api/tutor/sessions` still returned the snapshot after server restart; report contained no `history`, `message`, or student transcript text
- No-paid Phase D/E/F API smoke on port `3200`: two labeled sessions produced correct roster rows; only the idle/low-mastery student was flagged `needs_push`; topic JSON and CSV export returned `concept_tag` rollups; tutor-only cartridge endpoint exposed no forbidden solution fields; tutor note saved; pause made `/api/chat` return `423`; completed session resumed from snapshot after restart with `3/3` concepts
- Saved report compatibility: `student-engine/results/sim_s4q23_en_challenger-normal_2026-06-20T20-19-17.json` reports `0` analytics parity issues
- Targeted local-tutor proof only: `student-engine/results/sim_normal_s4q23_en_2026-06-21T05-48-24.json` with MAESTRO tutor on Ollama `llama3.1:8b` and DeepSeek synthetic student completed `5/5` concepts, with `0` leakage, `0` runtime errors, `0` fail verdicts, `0` desync, and `0` analytics parity issues

Known non-blocking risk:

- The targeted local-tutor proof is `review`, not `pass`, because flow-efficiency KPIs remain high (`67%` stale ratio, max stale streak `3`, tutor question ratio `40%`). This is the intended next optimization surface for Tutor Insights; it is not a hard correctness failure and does not justify a full Sec 4 rerun.

Cost discipline:

- Tutor Insights implementation did not require a full Sec 4 batch for co-pilot correctness. Sec 4 English engine release remains governed separately by the simulator full gate in `docs/debug/sec4-english-simulator-baseline-2026-06-10.md`.
- As of 2026-06-27, the latest **saved** Sec 4 full gate is **RED** (`sim_batch_sec4_en_2026-06-27T20-18-07.json`: `68/81`, `486/534`, `27` fail, `21` review). Selected gates S4Q01/S4Q02/S4Q03/S4Q04/S4Q06/S4Q07/S4Q08/S4Q09/S4Q11/S4Q21 have targeted/core pass-level proofs, but older hammers are concept-complete/no-fail evidence only. Treat co-pilot features as shipped; Sec 4 bank clearance needs one saved full `81/81` gate with all pass-level evaluations.

---

## Future hardening (reference only)

| Area | Scope | Trigger |
|-------|-------|---------|
| Role gating | Hide Tutor View/action plane behind deployment auth or role mode | Before real student deployment |
| Retention policy | Snapshot retention, deletion, and identifiable-label rules | Before pilot with real student identities |
| Remote observe | Shareable tutor observation flow beyond same-browser Tutor View | Tutoring-company pilot |

---

## Residual risk

- **Metric regression:** Phase B shared metrics must not alter `lightConcept` or completion boundaries; targeted sim required on touched code paths.
- **Gaming:** Tutor View and tutor actions remain ungated in the local app; real deployment needs auth/role gating.
- **Privacy:** Persistence is counter-only and excludes transcripts, but any real deployment using identifiable `student_id` or `student_label` still needs Quebec Law 25 review and retention policy.
- **Model default drift:** Current config and operating docs now use `llama3.1:8b` as the local tutor default. Historical proof artifacts may still name `gemma4:e4b-mlx`; treat those as provenance for the old run, not as current default guidance.
- **Vocabulary:** Live UI uses “idle”; simulator reports use “stale” — same math (`conceptDelta === 0`); Phase B status fields unify thresholds, not necessarily labels.

---

## File reference

| Concern | Path |
|---------|------|
| Tutor View UI | `public/index.html` |
| Analytics owner | `lib/session-analytics.js` |
| Analytics wiring + export | `server.js` |
| API contract | `docs/technical/api.md` |
| Roster/topic/action plane | `server.js`, `public/index.html` |
| Shared metrics (Phase B) | `lib/session-metrics.js` |
| Simulator parity | `student-engine/evaluator.js`, `simulator.js` |
| Research / gaps | `docs/planning/tutoring-insights-research-2026-06-20.md` |
| Provider boundary | `student-engine/simulator.js`, `docs/developer/student-simulator.md` |
| Agent rules | `.github/skills/maestro-v6/SKILL.md` §3 |

---

## Acceptance (this PRD)

- [x] Corrected priorities documented (metrics-first, `llama3.1:8b` tutor default, French secondary, Sec 4 no full reruns).
- [x] Phase A scope: wire analytics + session export with acceptance and verification.
- [x] Phase B scope: deterministic counters (misconception, stuck tier, desync, leakage redactions) with acceptance and verification.
- [x] Provider boundary explicit: synthetic student = cloud/dev only; Ollama = tutor only.
- [x] Non-goals and deferred phases recorded.
- [x] Phase A implementation shipped.
- [x] Phase B implementation shipped.
- [x] Phase C implementation shipped with counter-only persistence, report retrieval after restart, and Tutor View History tab.
- [x] Phase D implementation shipped with roster/push aggregation.
- [x] Phase E implementation shipped with topic rollup and CSV export.
- [x] Phase F implementation shipped with tutor-only cartridge support, private tutor notes, pause/resume, and session resume links.
