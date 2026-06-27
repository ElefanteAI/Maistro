# Tutoring Insights — Deep Research Report

> **Status**: adopted-with-implementation — 2026-06-20
> **Audience**: Codex, planners, product owners, maintainers extending the co-pilot layer
> **Loading model**: browse-first / route-first when scoping tutoring-insights work
> **Verification path**: cross-check claims against `public/index.html`, `server.js`, `docs/technical/api.md`, `student-engine/report.js`, `student-engine/evaluator.js`, and this file’s file-reference table
> **Research method**: six parallel read-only repo investigations; no code changes

## Question this document answers

What does MAESTRO already capture and surface for **human tutoring insights** (Tutor View, session analytics, concept graph), how does that align with **Project Hydro**’s original co-pilot purpose, where are the gaps from every practical angle, what is MAESTRO **not** doing right, and what is the **seamless extension plan** that builds on current work rather than a greenfield dashboard?

## Authority

- This document is authoritative for **research findings and gap analysis** as of MAESTRO **6.6.1** (2026-06-20).
- It is **not** authoritative for shipped runtime behavior — that remains `docs/technical/architecture.md`, `docs/technical/api.md`, and `server.js`.
- Implementation phases are **adopted** in [tutoring-insights-co-pilot-prd.md](tutoring-insights-co-pilot-prd.md); priority order there supersedes §9 where they differ.
- Original vision references come from `/Volumes/X10Pro/NOGARBAGE/mini m4 - Feb 2026/AI Education project/` (Project Hydro, KPI framework, PRD, user flows) plus prior session extractions; MAESTRO repo files are primary evidence for “what exists today.”

## Non-goals

- Implementing any code changes (research only).
- Replacing the concept graph with Understand/Plan/Execute scoring.
- Building a full school LMS, gradebook, or parent portal.
- Using simulator batch KPIs as student mastery proof for school sales.
- Persisting full student chat transcripts without an explicit privacy decision.

---

## 1. Executive summary

MAESTRO **does** ship a tutoring-insights surface: **Tutor View** (`public/index.html`) plus **server-owned session `analytics`** (`server.js` → `buildSessionAnalytics()` on `/api/start` and `/api/chat`). This is real, running product — not aspirational.

Implementation update (2026-06-21): Phase A-F are now shipped in the PRD. MAESTRO has live Tutor View analytics, deterministic event counters, shared simulator/live metrics, counter-only session export, persisted insight snapshots, roster/push signals, topic rollups, and minimal tutor actions.

The problem is **not** absence of a tutor UI. The problems are:

1. **Role gating remains unresolved** — Tutor View and tutor actions exist, but local deployment still exposes the toggle without auth.
2. **Privacy policy remains unresolved for real identities** — snapshots exclude transcripts, but identifiable `student_id` / `student_label` need retention and Law 25 rules before pilot use.
3. **Remote observation is not built** — current Tutor View is same-browser/local-session oriented, not a remote tutoring-company console.
4. **Action plane is minimal** — pause/resume and private notes exist; richer interventions such as flags, assigned follow-up, or teacher comments remain future hardening.

**Correct product direction:** extend **Tutor View + `analytics` API + concept graph + cartridge `concept_tag`** into a persisted co-pilot layer. Do not build a separate greenfield “dashboard” or school LMS.

---

## 2. Ultimate purpose (stable — do not overfit)

### Project Hydro (original planning)

> Socratic AI math tutoring for Quebec CST/final exam prep, with **tutors/teachers in the loop** — humans who can see what happened and **push students who will not self-study**.

Documented V1 scope:

- Real exam-style question bank (not full-year LMS).
- Socratic AI chat (no easy answers).
- **Tutor/teacher visibility** — weaknesses, engagement, who needs a push.
- Tutoring companies first; schools later.
- Adaptive difficulty, year-long heatmaps, parent reports = **V2/V3**, explicitly deferred.
- Pilot target: May–June 2026.

### MAESTRO repo today (`README.md`, `AGENTS.md`)

> Quebec CST Socratic tutor on real exam problems; concept dependency graph; guides without giving answers.

Current constraint after Phase F: live chat sessions remain in memory and MAESTRO does not store chat transcripts. Local counter-only insight snapshots support History, roster, topic rollups, and resume.

### Synthesis (purpose Codex and planners must hold)

**One sentence:** Help students prep for CST exams via Socratic tutoring **while giving a human tutor enough visibility to coach and follow up** — not replace the human.

MAESTRO built the **engine + content** slice strongly and now has the Hydro V1 co-pilot slice: live observability, persistence, roster/push signals, topic rollups, and minimal tutor controls. The remaining product work is deployment hardening, not the core co-pilot kernel.

---

## 3. What exists today — baseline inventory

### 3.1 Tutor View UI (`public/index.html`)

| Surface | Student view (default) | Tutor view (`body.tutor-view`) |
|--------|------------------------|--------------------------------|
| Layout | Single column | Three columns: sidebar + main + tracker |
| Question sidebar | Hidden | Visible — level tabs, select, prev/next |
| Concept tracker (right) | Hidden | Visible — focus card, concept list, KPI panel |
| Engine toggle, `#status-mode`, `#status-health` | Hidden | Visible |
| Progress chip (`#status-progress`) | Visible | Visible |
| Diagram, problem, chat | Visible | Visible |
| View toggle (Student / Tutor) | Visible | Visible |
| Concept internal IDs (`.concept-id`) | Hidden | Visible |

**Toggle wiring:** `#view-toggle` click → `state.tutorView` → `document.body.classList.toggle('tutor-view')` → `updateKPIs()` (~L2267–2274).

**KPI panel** (Tutor View only, CSS `body.tutor-view .kpi-panel { display: block }`):

- Title: `tracker.analytics_title` → “Session analytics” / “Analyse de la session”
- Mastery ring (`analytics.mastery.percent`)
- Turn count (`analytics.turns.student`)
- Momentum (`analytics.mastery.last_concept_delta`, idle ratio, idle streak)
- Efficiency tags from `analytics.turns.turns_per_lit_concept`

**Data flow:**

```
POST /api/start  → intro.analytics  → state.sessionAnalytics
POST /api/chat   → data.analytics     → state.sessionAnalytics
                              ↓
                    updateKPIs() / renderConcepts() / updateFocusPanel()
```

### 3.2 Server session analytics (`server.js`)

**Session key:** `` `${sessionId}:${cartridgeId}` `` in in-memory `sessions` Map.

**Internal analytics object** (`createSessionAnalytics`):

- `startedAt`, `turns`, `productiveTurns`, `idleTurns`, `currentIdleStreak`, `maxIdleStreak`, `lastConceptDelta`, `lastMode`, `modeCounts`, `completionTurn`

**API object** (`buildSessionAnalytics` → documented in `docs/technical/api.md`):

| Block | Fields |
|-------|--------|
| `mastery` | `lit`, `total`, `percent`, `completed`, `completion_turn`, `active_concept_id`, `active_concept_description`, `pending_evidence_count`, `last_concept_delta` |
| `turns` | `student`, `productive`, `idle`, `idle_ratio`, `current_idle_streak`, `max_idle_streak`, `turns_per_lit_concept` |
| `modes` | `current`, `counts` (e.g. `deepseek`, `misconception`, `local-fallback`, `guardrail`) |
| Meta | `started_at`, `elapsed_seconds` |

**CHANGELOG 6.6.0:** Session analytics are server-owned; Tutor View must render API counters, not browser-inferred health (`.github/skills/maestro-v6/SKILL.md` §3).

**`/api/start` does not call `recordSessionTurn`** — analytics stay at `turns: 0` until first chat.

### 3.3 Runtime behavior not exposed as tutor insights

| Mechanism | Location | Tutor-visible? |
|-----------|----------|----------------|
| Stuck detection + 3-level hint escalation | `server.js` `stuckCounts`, `buildLocalTutorReply` (~L1118–1150) | No |
| Disengagement detection | `server.js` engagement path (~L1152–1162) | No (only in chat text) |
| Misconception corrections | `findBlockedMisconceptionReply` → `mode: misconception` | No (only correction text in transcript) |
| Pending concept evidence | `session.pendingConceptEvidence` | Count in API only; UI silent |
| Pre-mastery leakage redaction | `redactPreMasteryLeakage` | No counter |
| LLM concept judgments | `parseConceptEval` / `advanceConceptsFromLLM` | Discarded after turn |

### 3.4 Simulator QA KPIs (`student-engine/`)

**Audience:** maintainers, release gates — **not** live human tutors.

**Pipeline:** `run.js` → saved JSON → `evaluator.js` (`maestro-simulation-survey-v1`) → `report.js` (`KPI_DEFINITIONS`, 13 rows).

**Key metrics not in live Tutor View:** tutor/graph desync, leakage hits, premature completion, tutor question ratio, concepts per turn, fail verdicts, locale issues, stale abort (`stale_exit`).

---

## 4. Gap map — all angles

> **Historical snapshot notice:** §4.1 below records the **pre-Phase-A** gap table from the original 2026-06-20 research pass. Phase A–F shipped 2026-06-21; see §4.2 for the post-ship residual gaps. Do not cite §4.1 `MISSING` rows as current product truth.

### 4.1 UI / Tutor View surface *(pre-ship baseline — 2026-06-20)*

| Insight | Pre-ship status | Post-ship status (2026-06-21) |
|---------|-----------------|-------------------------------|
| Mastery % | EXISTS | SHIPPED — Tutor View KPI panel |
| Turn efficiency | PARTIAL | SHIPPED — `concepts_per_turn` + `turns_per_lit_concept` wired |
| Momentum / stall | PARTIAL | SHIPPED — productive/idle split, max idle streak, status thresholds |
| Active concept | PARTIAL | SHIPPED — focus panel uses `analytics.mastery.active_concept_*` |
| Pending evidence | MISSING in UI | SHIPPED — pending evidence count in KPI panel |
| Mode breakdown | MISSING | SHIPPED — `modes.counts` strip |
| Desync (praise, no graph advance) | MISSING | SHIPPED — `quality.desync_events` + amber turn tags |
| Leakage redactions | MISSING | SHIPPED — `quality.leakage_redactions` counter |
| Session duration | MISSING | SHIPPED — `elapsed_seconds` in KPI panel |
| Token cost | MISSING | PARTIAL — per-response `usage` optional chip; roll-up deferred |
| Intervention timeline | MISSING | SHIPPED — interventions strip (misconceptions, scaffolds, desync, leakage) |
| Session export | MISSING | SHIPPED — `GET /api/session/export` + Tutor View download |
| Tracker section title | MISSING | SHIPPED — `tracker.title` bound in Tutor View |
| Alt momentum copy | MISSING | SHIPPED — `kpi.flowing`, `kpi.stalling`, `kpi.conversation` wired |

### 4.2 Residual gaps after Phase A–F (2026-06-21)

| Gap | Status | Notes |
|-----|--------|-------|
| Tutor surface auth/role gating | OPEN | Local Tutor View works without login; production needs role control beyond `MAESTRO_TUTOR_TOKEN` |
| Token cost roll-up in UI | PARTIAL | Per-turn usage returned; no session total chip yet |
| Stuck-tier visibility in live UI | PARTIAL | Counters exist; dedicated stuck-tier timeline deferred |
| French tutor insights parity | BLOCKED | French cartridges `fr_complete:false`; insights ship but FR release claims blocked |
| Sec 4 English bank-wide gate | OPEN | Latest saved full gate RED (`68/81`, `20-18-07`, `27` fail, `21` review); selected gates S4Q01/S4Q02/S4Q03/S4Q04/S4Q06/S4Q07/S4Q08/S4Q09/S4Q11/S4Q21 targeted/core GREEN; bank-wide GREEN needs one saved full `81/81` gate with all pass-level evaluations |

**Human in Tutor View CAN see (live, same browser):**

- Full chat transcript, problem, diagram, metadata
- Concept DAG with soft labels + internal IDs
- Focus card (coaching copy)
- Aggregate KPIs: mastery %, turns, coarse momentum
- Progress chip, last reply mode chip, provider health

**Human still cannot see/do:**

- Why a concept lit (keyword vs LLM vs pending cascade)
- Pending evidence queue (IDs)
- Remote observe-only sessions
- Authenticated role gating
- Assigned follow-up flags or teacher comments
- Remote observe-only session

### 4.2 Server / data layer

| Data | Captured? | Survives turn? | Tutor View? |
|------|-----------|----------------|-------------|
| Concept states | Yes | Until reset | Yes |
| Turn aggregates | Yes | Yes; persisted on completion | Yes |
| Per-turn event log | Yes | In memory; persisted on completion | Summary/history |
| Concept lit timing / path | Concept-lit timing yes; evidence path no | Events persisted; evidence path discarded | Summary/history |
| LLM `concept_eval` | Ephemeral | **Discarded** | — |
| Misconception key | Yes | Events persisted | Count/history |
| Evidence path | Ephemeral | **Never logged** | — |
| `stuckCounts` / hint tier | Yes | Count/tier persisted | Yes |
| Disengagement triggers | Yes | Count persisted | Yes |
| Chat transcript | ≤30 msgs | Partial | DOM only |
| Guardrail turns | Omitted from `history` | — | — |
| Token usage | Per response | Rolled up in analytics | Yes |

**Events recorded vs lost per turn:**

| Event | Recorded | Lost |
|-------|----------|------|
| Student message | `history` (except guardrail) | Trimmed at 30; no disk |
| Tutor visible reply | `history` | Redacted version only |
| Concept state delta | Next `concept_states` | No transition log |
| `concept_eval` YES/NO + reasons | — | Discarded |
| Misconception key | — | Never captured |
| Mode per turn | `modeCounts` aggregate | No per-turn array in API |
| Injection attempt | Turn + `guardrail` count | Excluded from `history` |

**Productive vs idle semantics:** A turn is “productive” only if `litCount` increased. Misconception and guardrail turns count as **idle** even when pedagogically valuable — can mislead tutors interpreting momentum.

### 4.3 Hydro / original purpose alignment

| Hydro V1 intent | MAESTRO today | Gap |
|-----------------|---------------|-----|
| Socratic tutor | Built | — |
| Real CST questions | 47 cartridges | — |
| Human watches live session | Tutor View + analytics + History tab | Role gating / remote observe not built |
| Leveled hints visible to human | Engine + analytics scaffold counters | Per-concept drill-down limited |
| Weakness / error patterns | Misconception counters + tutor support endpoint | No assigned follow-up workflow |
| Who needs a push | Roster `needs_push` signals | No notification channel |
| Cross-session tutor dashboard | History + roster + persisted snapshots | No remote observe/auth |
| Topic mastery rollup | `concept_tag` rollup + CSV export | No longitudinal school dashboard |
| U/P/E phase KPIs | Finer concept DAG | No coarse display mapping |
| School mastery proof | — | Simulator ≠ student evidence |
| Human intervention in-app | — | Watch-only |

**Prototype migration note:** Hydro `QUESTIONS/*.json` (`cratic-item@1.0`) had `error_tags`, leveled `hints`, `tutoring.daDit`. MAESTRO cartridges have `misconceptions`, `conversation_anchors`, `recovery_scaffold` — richer runtime, **no tutor-facing aggregation**.

### 4.4 Simulator KPIs vs live session analytics

| Concern | Simulator | Live Tutor View |
|---------|-----------|-----------------|
| Audience | Maintainers / release | Human, one session |
| Mastery | `final_lit`, concept mastery rate | Ring + `mastery.percent` |
| No-progress | **Stale** ratio + streak; abort at 10 | **Idle** ratio + streak; no abort |
| Efficiency | `concepts_per_turn`, `turns_per_concept` | `turns_per_lit_concept` only |
| Socratic quality | `tutor_question_ratio` ≥ 45% | Absent |
| Desync | `acknowledged_no_progress_turns` | Absent |
| Leakage | `leakage_hits` | Redact only |
| Premature completion | Regex audit | Boundary enforced; not counted in UI |
| Verdict | pass / review / fail | None |
| Token usage | Tutor + student breakdown | Tutor per call; unused in UI |

**Critical risk:** Sec3 can be **hard-gate green** with large **review debt** (e.g. 129 desync turns, 34% avg stale in batch reports). Tutor View cannot communicate that during a live session. Maintainers tune from sim; tutors fly blind on the same failure modes.

**Vocabulary split:** Simulator *stale* = live *idle* = turns with `conceptDelta === 0`. Same math, different words.

### 4.5 Human tutor workflow

| Need | Supported? |
|------|------------|
| Watch student | Partial (same browser; no remote observe) |
| See why stuck | No |
| Intervene (inject hint, pause AI, override graph) | Partial — private note and pause/resume; no graph override |
| Flag for follow-up | **No** |
| Resume after refresh | Yes — local/URL `session_id` resume from snapshot |
| Multi-student roster | Yes — snapshot-based roster |
| Export for teacher/parent review | Partial — counter-only session export and topic CSV |
| Tutor cheatsheet (misconceptions, scaffolds) | Yes — tutor-only cartridge endpoint |

**Session handoff:**

- Browser refresh → new `sessionId` → new server session (only `locale` persists in `localStorage`).
- New question / reset / locale switch → new `sessionId`; old session orphaned in memory.
- `POST /api/reset/:id` exists but UI “New Session” does not call it.
- Server restart → all sessions lost.

### 4.6 Architecture / extension constraints

**Governed by:** `AGENTS.md`, `.github/skills/maestro-v6/SKILL.md`, `docs/technical/api.md`.

**Allowed:**

- Extend `analytics` on `/api/start` and `/api/chat` (downward-compatible keys).
- Server-owned metrics in Tutor View only.
- Hooks: `finalizeReply` → `recordSessionTurn` → `lightConcept`.
- Bilingual UI via `data/i18n/ui/{en,fr}.json` + audits.
- Simulator gate after behavioral changes.

**Forbidden / high-risk:**

- Persisting full transcripts without explicit product/privacy decision.
- Client-derived KPIs (SKILL §3).
- Exposing `evidence_keywords`, solution paths in student or careless tutor surfaces.
- Marking concepts lit outside `lightConcept`.
- Treating simulator batch KPIs as live tutor KPIs.
- Auto-fix from LEL findings (`student-simulation-agent-system.md`).

**Recommended hook order (preserve):**

```
advanceConcepts / advanceConceptsFromLLM
  → finalizeReply
    → mastery/completion boundary
    → redactPreMasteryLeakage
    → recordSessionTurn
    → history
    → res.json({ analytics: buildSessionAnalytics(...) })
```

**Preparatory architecture gaps:**

- No turn-level event schema.
- No `GET /api/session/.../report`.
- No mapping between live `analytics` and `maestro-simulation-survey-v1`.
- Simulator logs do not persist server `analytics` per turn.
- `lightConcept` has no extension for per-concept timing.
- `session.history` is LLM context (≤30), not an audit trail.

---

## 5. What MAESTRO is NOT doing right

Consolidated from all research angles after Phase A-F:

1. **Tutor surface lacks role gating beyond token** — tutor APIs now require `MAESTRO_TUTOR_TOKEN`, but the local SPA still exposes Tutor View toggle without login/role control; production needs stronger auth.
2. **Privacy policy is still a deployment task** — snapshots exclude transcripts, but real identifiable labels need retention/deletion rules.
3. **Remote tutoring workflow is not built** — roster and history are local surfaces, not a remote observation console.
4. **Follow-up actions are minimal** — pause/resume and private notes exist; assigned flags, comments, and push notifications do not.
5. **Evidence-path detail is intentionally withheld** — humans see counters/support, not raw evidence keywords or LLM judgment text.
9. **Documentation lags product** — architecture/agent docs vs Tutor toggle; no co-pilot story in `docs/technical/`.
10. **Triple metric paths** — server `recordSessionTurn`, simulator stale metrics, browser `staleTurns` fallback can disagree.
11. **Locale bug in focus panel** — `friendlyConceptText()` applies English transforms on FR sessions.
12. **Dead product state** — `conceptsLitThisSession` reset never incremented; unwired i18n suggests abandoned richer KPI UX.
13. **Student can self-enable Tutor View** — concept IDs and full DAG visible; gaming risk documented but not gated.
14. **Simulator disconnected from live analytics** — extending `analytics` does not automatically improve LEL until simulator logs `analytics` per turn.
15. **Reporting is cartridge QA, not learner analytics** — `evaluator.js` targets synthetic personas, not individualized tutoring insight for real students.

---

## 6. Prior agent error (record for Codex)

A prior analysis stated “tutor/teacher dashboard ❌ not built” and “teacher/tutor view — not really there.” That was **imprecise to the point of wrong** about the running product.

| Claim | Verdict |
|-------|---------|
| “No tutor UI” | **False** — Tutor View + session analytics exist and ship in 6.6.0+. |
| “Dashboard not built” | **Partially true** — multi-student, persisted, cross-session Hydro dashboard is not built; **live single-session co-pilot UI is built**. |
| “Agent forgot Tutor View entirely” | **False** — agent read `updateKPIs()` during KPI analysis. |
| “Agent failed to leverage Tutor View in product reasoning” | **True** — collapsed Tutor View into “not built” when thread shifted to school persistence. |

**Root cause:** category collapse (live co-pilot UI vs persisted multi-student dashboard) + recency overfit on “build school product / LEL greenfield.”

---

## 7. Seamless extension plan

**Principle:** Tutor View + `buildSessionAnalytics()` + concept graph + cartridge `concept_tag` are the kernel. Every phase extends these surfaces; nothing greenfield.

```
┌─────────────────────────────────────────────────────────────┐
│  EXISTING (do not replace)                                   │
│  server.js concept engine │ cartridges │ Socratic flow       │
│  Tutor View toggle │ tracker │ KPI panel │ /api/chat analytics │
└─────────────────────────────────────────────────────────────┘
                              │
         ┌────────────────────┼────────────────────┐
         ▼                    ▼                    ▼
   Phase A: Wire          Phase B: Events      Phase C: Persist
   (UI only)              (server append)       (Hydro V1 min)
         │                    │                    │
         └────────────────────┼────────────────────┘
                              ▼
                    Phase D: Roster + push signals
                              ▼
                    Phase E: Topic rollup (concept_tag)
                              ▼
                    Phase F: Tutor action plane (later)
```

### Phase A — Wire what you already compute

**Scope:** `public/index.html` only. **Risk:** minimal.

- `updateKPIs()` → render `pending_evidence_count`, `productive`/`idle`, `max_idle_streak`, `elapsed_seconds`, `modes.counts`, `completion_turn`
- `updateFocusPanel()` → prefer `analytics.mastery.active_concept_id` + `active_concept_description`
- Remove or gate browser `staleTurns` fallback when `analytics` present
- Fix `friendlyConceptText()` for FR locale
- Wire or remove dead i18n (`kpi.flowing`, `kpi.stalling`, `tracker.title`)

**Acceptance:** Tutor View shows ≥90% of documented `analytics` contract; no new server fields.

### Phase B — Session event stream + shared metrics

**Scope:** `server.js`, new `lib/session-metrics.js`, `student-engine/evaluator.js` thin wrapper.

**In-memory `session.events[]`:**

```text
{ turn, type, concept_id?, mode?, delta?, scaffold_level? }
```

Append from `lightConcept`, `recordSessionTurn`, misconception/stuck/engagement paths inside `finalizeReply`.

**Extend `buildSessionAnalytics()` (tutor-safe, no transcript):**

```text
interventions: { misconceptions, scaffolds, engagement_triggers }
quality: {
  concepts_per_turn,
  tutor_question_ratio,
  desync_events,
  leakage_redactions,
  idle_ratio_status,      // pass | review | warn vs 0.30
  max_idle_streak_status  // vs 3
}
```

**Shared module:** port `POSITIVE_ACKNOWLEDGEMENT_RE`, stale/idle counting, question-ratio logic from `evaluator.js` so live and sim use one definition.

**Tutor View:**

- “Interventions this session” strip in KPI panel
- Chat turn margin tags: `+N concepts` / amber desync when praise + `last_concept_delta === 0` + not `all_lit`

**Simulator:** log `chatResult.analytics` per turn in `student-engine/simulator.js`.

**Acceptance:** One desync turn in manual test → Tutor View shows sync alert; sim report counts match live `quality.desync_events`.

### Phase C — Co-pilot persistence (Hydro V1 minimum)

**On `session_complete`:** append snapshot (no student message text):

- Final `analytics`, `concept_states` summary, `events[]`
- Optional `student_id` / `student_label` (client-provided, tutoring-company scope)

**Storage:** SQLite or JSON — requires README addendum: “session insight snapshots, not chat archive.”

**Endpoints:**

- `GET /api/session/report?session_id=&cartridge_id=`
- Optional `GET /api/tutor/sessions?student_id=`

**Tutor View:** “History” tab on tracker panel — reuse `kpi-panel` styling.

**Acceptance:** Complete session → snapshot retrievable after server restart (if persistence enabled).

### Phase D — Who needs a push

**Aggregate per student:** last idle streak, mastery %, last engagement event, incomplete cartridges.

**Tutor View sidebar:** roster with “needs push” when idle streak + low mastery.

**Acceptance:** Two labeled sessions → roster shows both with correct last-known state.

### Phase E — Topic mastery rollup

Roll up saved snapshots by cartridge `concept_tag`. Export CSV/JSON for pilot customers (tutoring companies first, per Hydro).

**Do not** conflate with simulator batch KPI tables.

### Phase F — Tutor action plane

- `GET /api/cartridge/:id/tutor` — misconceptions, `recovery_scaffold`, `novice_scaffold` (tutor-only)
- `POST /api/tutor/note` — coach inject into next system prompt
- Session pause flag on `/api/chat`
- `localStorage` session resume + optional share link (same `session_id`)

---

## 8. What NOT to do

| Trap | Why |
|------|-----|
| New “LEL” product fork separate from Tutor View | Duplicates existing co-pilot UI |
| Full school LMS / gradebook | Not Hydro V1 |
| Simulator KPIs as sales proof | Wrong instrument |
| Full transcript persistence by default | Conflicts with documented privacy unless decided |
| Replace concept graph with U/P/E | Weaker mastery unit for Socratic proof |
| Ignore Tutor View in planning | It is the co-pilot UI seed |
| Client-derived stale/momentum | Violates SKILL §3 |

---

## 9. Priority order (aligned with current engineering)

| Priority | Work | Relation to insights |
|----------|------|----------------------|
| P0 | Sec4 English gate green, French human review | Trustworthy engine before insights matter |
| P1 | Phase A — wire analytics | Immediate value; no engine behavior change |
| P2 | Phase B — events + shared metrics | Closes maintainer/tutor split |
| P3 | Phase C — persistence | Hydro V1 co-pilot |
| P4 | Phases D–E | Pilot-ready for tutoring companies |
| P5 | Phase F | Full human-in-the-loop operations |

---

## 10. Alignment matrix (Hydro → MAESTRO → gap → path)

| ORIGINAL INTENT (Hydro) | MAISTRO TODAY | GAP | SEAMLESS EXTENSION |
|-------------------------|---------------|-----|-------------------|
| Live concept progress for human watching | Tutor View tracker + ring | Focus not analytics-driven | Phase A |
| Session flow / momentum | API idle/streaks; UI partial | Productive, max streak, pending hidden | Phase A |
| Leveled hints visible to human | `stuckCounts` in engine | Not in API/UI | Phase B |
| Misconception / weakness signals | Runtime + cartridges + event counters | No assigned follow-up workflow | Phase B/D shipped |
| Engagement / disengagement | Chat responses + event counters + roster risk | No notification channel | Phase B/D shipped |
| Who needs push (roster) | Snapshot-based roster | No remote notification | Phase D shipped |
| Topic mastery across questions | `concept_tag` rollup + CSV export | No school dashboard | Phase E shipped |
| U/P/E / DaDIT display | Concept DAG | No coarse phase label | Optional map on `concept_order` indices |
| Cross-session tutor dashboard | History + roster + persisted snapshots | No auth/remote observe | Phase C/D shipped |
| School/board mastery proof | Simulator QA only | Wrong instrument | Phase C+E export; not sim batches |
| Human intervention | Pause/resume + private tutor note | No assigned flags/comments | Phase F shipped |
| Weakness → next question | 47 fixed cartridges | No routing | Suggest by unlit `concept_tag` in Tutor View |

---

## 11. File reference table

| Concern | Path | Symbols / notes |
|---------|------|-----------------|
| Tutor toggle & KPI UI | `public/index.html` | `updateKPIs`, `renderConcepts`, `updateFocusPanel`, `body.tutor-view` |
| Analytics generation | `server.js` | `createSessionAnalytics`, `recordSessionTurn`, `buildSessionAnalytics`, `finalizeReply`, `lightConcept` |
| API contract | `docs/technical/api.md` | Session analytics block |
| Architecture audience table | `docs/technical/architecture.md` | Tracker = developer-facing |
| i18n | `data/i18n/ui/en.json`, `fr.json` | `tracker.*`, `kpi.*`, `session_bar.view_*` |
| Simulator KPIs | `student-engine/report.js`, `evaluator.js` | `KPI_DEFINITIONS`, desync/stale/leakage |
| LEL planning (sim-only today) | `docs/planning/student-simulation-agent-system.md` | Four-agent loop; not live tutoring spec |
| V2 UI planning | `docs/planning/runtime-resilience-ui-v2.md` | Resilience; not co-pilot PRD |
| Agent skill rules | `.github/skills/maestro-v6/SKILL.md` | §3 server-owned analytics |
| CHANGELOG analytics landing | `CHANGELOG.md` | 6.6.0 session analytics entry |

---

## 12. Residual risk

- **Privacy:** Phase C persistence is scoped to snapshots, not transcripts. Any real deployment using identifiable `student_id` or `student_label` still requires Quebec Law 25 review and a retention policy.
- **Gaming:** Exposing more insight to tutors without role gating still leaves student self-toggle risk until deployment mode or auth exists.
- **Metric regression:** Phase B shared metrics must not change `lightConcept` timing or Socratic boundaries; simulator gate required on touched cartridges.
- **Docx originals unread in this pass:** Hydro `.docx` files on external volume were not re-extracted byte-for-byte; alignment relies on prior extraction + MAESTRO repo evidence. Re-verify before contractual or investor-facing claims.

---

## 13. Acceptance (for this research document)

- [x] Six research angles documented (UI, server data, Hydro alignment, sim vs live, workflow, architecture).
- [x] Exists / partial / missing / wrong classification for insight types.
- [x] Consolidated “not doing right” list.
- [x] Seamless phased extension plan anchored on Tutor View + analytics.
- [x] Prior agent Tutor View conflation error recorded.
- [x] Follow-up adopted PRD for Phase A/B/C implementation — [tutoring-insights-co-pilot-prd.md](tutoring-insights-co-pilot-prd.md).

---

## 14. Implementation PRD

**Adopted:** [tutoring-insights-co-pilot-prd.md](tutoring-insights-co-pilot-prd.md) — Phase A (wire analytics + session export), Phase B (deterministic event counters), and Phase C (counter-only completed-session persistence). Corrected priorities: metrics-first, local `llama3.1:8b` tutor default, French secondary, Sec 4 no full reruns; synthetic student = cloud/dev only, Ollama = tutor only.

**This file remains the canonical research record** for tutoring insights gap analysis on MAESTRO 6.6.1. The PRD is the canonical implementation adoption record.
