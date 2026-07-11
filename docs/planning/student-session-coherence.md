# Student Session Coherence — Process Architecture Diagnosis

> **Status**: adopted — 2026-06-24 (architectural foundation for next implementation phase)
> **Audience**: maintainer, AI coding agent, pilot stakeholders
> **Loading model**: browse-first — read **before** implementing [student-experience-enhancements-prd.md](student-experience-enhancements-prd.md)
> **Verification path**: S3Q05 live replay + simulator desync metrics + per-turn bundle contract tests
> **Evidence instance:** user-pasted S3Q05 student log — [debug/s3q05-swarm-analysis-2026-06-24.md](../archive/incidents/s3q05-swarm-analysis-2026-06-24.md)

---

## Question this document answers

Why does a live student session read like **several independent agents** all “working on understanding” — while the learner experiences **one broken conversation**?

This is not a leak checklist. It is a **process architecture** diagnosis: what runs, in what order, with what authority, and where subsystems diverge without reconciliation.

S3Q05 is the **forensic instance**. The failure class applies to **all 47 cartridges** whenever the same orchestration runs.

---

## Thesis

MAESTRO does not have one tutoring process. It has **parallel measurement planes** and **parallel delivery planes** stitched together at `/api/chat` and `/api/start`.

The student log is trustworthy because it shows **cross-plane incoherence in real time**:

| Plane | What it optimizes | What the student experiences |
|-------|-------------------|------------------------------|
| **Concept graph** | `lit_count` / `concept_states` | Progress chip “4 / 5” |
| **Tutor LLM** | Fluent Socratic prose | Chat bubbles |
| **LLM judge** (`concept_eval`) | YES/NO on evidence | Nothing — unless it leaks |
| **Keyword matcher** | `evidence_keywords` hits | Nothing — but moves progress |
| **UI composer** | Problem fidelity + tips | Tip wall before first question |
| **Analytics observer** | `desync_events`, idle streak | Nothing — coach-only |

None of these planes shares a **single authoritative “where we are in the problem”** state at reply time. They advance on different evidence, speak from different snapshots, and the student sees the **concatenation**.

That is the underlying issue the S3Q05 log exposes.

**Multi-agent forensic pass (2026-06-24):** four parallel analysts (server turn archaeology, UI composition, simulator gap, orchestrator design) confirmed the failure is **architectural incoherence across thirteen agents**, not fixable by strip/chip/progress tweaks alone. Implementation spec: [session-orchestrator-spec.md](session-orchestrator-spec.md).

---

## Thirteen agents, not one tutor

On each student turn, **thirteen subsystems** participate (twelve server-side hooks + **UI composer**). None is coordinated by a session state machine.

```
┌──────────────────────────────────────────────────────────────────────────┐
│ A. UI COMPOSER (public/index.html) — runs at session open, not per chat │
│    • Renders problem, diagram, MC options                                 │
│    • appendMessage('tip', concept_tag + study_tip + formulas)             │
│    • Then renders /api/start intro as first assistant bubble              │
└──────────────────────────────────────────────────────────────────────────┘

┌──────────────────────────────────────────────────────────────────────────┐
│ B. OPENING TUTOR (POST /api/start)                                        │
│    • buildSystemPrompt() with full tracker + solution_path + final_answer │
│    • LLM writes warm opener (or buildLocalOpening)                        │
│    • stripConceptEval only — NOT full stripInternalTrackerLanguage chain  │
└──────────────────────────────────────────────────────────────────────────┘

Per turn (POST /api/chat):

┌──────────────────────────────────────────────────────────────────────────┐
│ C. PRE-LLM INTERCEPTORS (deterministic, student-message only)           │
│    injection guard → numeric mismatch → misconception → guided-step       │
│    Each can short-circuit with finalizeReply() BEFORE graph evaluation    │
└──────────────────────────────────────────────────────────────────────────┘

┌──────────────────────────────────────────────────────────────────────────┐
│ D. PROMPT SNAPSHOT AGENT — buildSystemPrompt(cart, session)               │
│    Built BEFORE any concept advancement on this turn                        │
│    Embeds: BLOCKED/UNLIT/LIT lines, target concept, formula hints,        │
│            solution_path slice, strategy, final_answer, Progress N/M      │
└──────────────────────────────────────────────────────────────────────────┘

┌──────────────────────────────────────────────────────────────────────────┐
│ E. TUTOR + JUDGE (single LLM completion)                                  │
│    Role 1: Socratic reply for student                                    │
│    Role 2: Mandatory ```concept_eval``` block judging BLOCKED/UNLIT       │
│    Both conditioned on snapshot D — not post-evaluation graph              │
└──────────────────────────────────────────────────────────────────────────┘

┌──────────────────────────────────────────────────────────────────────────┐
│ F. KEYWORD EVALUATOR — advanceConcepts(session, message)                    │
│    Deterministic evidence_keywords + cascade + pending evidence           │
│    Can light concepts tutor never taught correctly                          │
└──────────────────────────────────────────────────────────────────────────┘

┌──────────────────────────────────────────────────────────────────────────┐
│ G. LLM JUDGMENT APPLIER — advanceConceptsFromLLM(judgments)               │
│    Applies judge YES from E — may disagree with F and with tutor prose      │
└──────────────────────────────────────────────────────────────────────────┘

┌──────────────────────────────────────────────────────────────────────────┐
│ H. POST-ADVANCE INTERCEPTORS                                              │
│    misconception + numeric mismatch re-check on NEW graph state           │
└──────────────────────────────────────────────────────────────────────────┘

┌──────────────────────────────────────────────────────────────────────────┐
│ I. NARROW FALLBACK SELECTOR                                               │
│    Replaces LLM reply only if: unusable, idle+recovery_scaffold,          │
│    or praise-without-progress (tutorReplyLooksLikePraise + no delta)      │
│    Wrong-but-fluent math typically PASSES → raw LLM shown                 │
└──────────────────────────────────────────────────────────────────────────┘

┌──────────────────────────────────────────────────────────────────────────┐
│ J. REPLY SANITIZER — finalizeReply()                                      │
│    stripInternalTrackerLanguage → redactPreMasteryLeakage (with earned protection) → boundary (see architecture.md Earned Evidence Rule)        │
│    Operates on text chosen in I — does not rewrite pedagogy               │
└──────────────────────────────────────────────────────────────────────────┘

┌──────────────────────────────────────────────────────────────────────────┐
│ K. PROGRESS EMITTER — lit_count / total in JSON                           │
│    UI updateProgress() — numeric concept counter                          │
└──────────────────────────────────────────────────────────────────────────┘

┌──────────────────────────────────────────────────────────────────────────┐
│ L. ANALYTICS OBSERVER — recordSessionTurn()                               │
│    Records desync (praise + zero delta), idle, leakage redactions           │
│    Does not feed back into student-visible reply selection                  │
└──────────────────────────────────────────────────────────────────────────┘
```

**Critical design fact:** D and E run on graph state **at turn start**. F, G, H mutate the graph **after** E already committed to pedagogy. K reports the **post-mutation** count. J cleans surface text but **cannot align** teaching target with graph.

This temporal split is the root cause — not any single regex miss.

### Agent M — UI composer (`public/index.html`)

A **thirteenth agent** runs outside `/api/chat` and is not in the coherence doc’s original twelve:

| UI owns | Server does not control |
|---------|-------------------------|
| `GET /api/cartridge` then `POST /api/start` — **two snapshots** | Opening tips built from cartridge GET, not start response |
| `appendMessage('tip', concept_tag + study_tip + formulas)` **before** assistant opener | `/api/start` also told to paraphrase same `study_tip` |
| `updateProgress(lit, total)` — numeric only | `analytics.mastery.active_concept_description` computed but **hidden** in student-deploy |
| MC click → templated sentence, not structured `answer_pick` | Server classifies as free text |
| Mastery tip + Next-Q button — client-only third channel | Not in any server bundle |
| `concept_tag` on problem badge + session meta + tip bubble | Triple surfacing before first question |

`/api/start` uses `redactPreMasteryLeakage` only — **no** `stripInternalTrackerLanguage` (chat path has both). Same chat log, different trust boundary.

### Authority matrix (who owns what, when)

| Phase | Teaching step | Progress | Graph mutation |
|-------|---------------|----------|----------------|
| Turn start | `getNextBlockedConcept` → G₀ | `litAtTurnStart` | frozen |
| Pre-LLM interceptors | G₀ target | frozen | **frozen** — valid evidence ignored |
| `buildSystemPrompt` + LLM | **stale G₀** in prompt | LLM asked to judge (not applied yet) | none during inference |
| Post-LLM `advanceConcepts` ×2 + judge | N/A | server owns | keyword + judge + cascade → G₃ |
| Post-advance interceptors | post-G₃ | may have `conceptDelta>0` | frozen |
| Idle / praise guards | **`targetIdAtTurnStart`** not post-G₃ | `recordBlockedIdleTurn` on old id | frozen |
| `finalizeReply` | may overlay mastery close | `conceptDelta = lit - litAtTurnStart` | frozen |
| UI `updateProgress` | hidden `active_concept_description` | **lit/total only** | displays post-response count |

**Three clocks:** turn-start target, prompt-time target (always G₀ on LLM path), reply-time target (post-advance in `buildLocalTutorReply`).

### Sixteen split-brain desync points (code-evidenced)

| ID | Failure mode |
|----|--------------|
| D1 | LLM coaches G₀ step; graph advances to G₃ before student reads reply |
| D2 | Praise + zero delta — guard only if same blocked id at turn start |
| D3 | `conceptDelta>0` but misconception interceptor replaces with correction |
| D4 | Keyword LIT; LLM judged NO — keyword never revoked |
| D5 | Judge LIT; reply replaced by idle scaffold — no celebration |
| D6 | Pre-LLM misconception returns before any advance |
| D7 | Cartridge misconceptions in prompt **and** deterministic interceptors — dual authority |
| D8 | Numeric mismatch blocks advance; evidence path would have lit |
| D9 | Idle streak tracked on `targetIdAtTurnStart` after concept changed |
| D10 | Scaffold uses post-advance step; idle count uses turn-start id |
| D11 | Mastery overlay skipped when `mode === 'local-fallback'` on completion turn |
| D12 | Analytics `active_concept_id` ≠ coached concept in visible reply |
| D13 | `pendingConceptEvidence` invisible until cascade — silent graph move |
| D14 | Downstream implication lights parent; prompt still lists parent as CURRENT STEP |
| D15 | Prompt forbids tracker words but mandates `concept_eval` with concept IDs |
| D16 | `recordNoProgressRepeat` defined, **never called** — escalation unwired |

### One LLM call, six conflicting roles

Same `chat.completions.create` on `/api/chat` must simultaneously: Socratic tutor, per-concept judge, misconception responder (prompt), leakage avoider, completion narrator, target-step enforcer — all from a prompt that becomes **wrong** if keywords light concepts before judge judgments are applied. Visible reply is **not regenerated** for post-mutation graph.

---

## Per-turn timeline (where coherence breaks)

```mermaid
sequenceDiagram
  participant S as Student
  participant UI as UI Composer
  participant P as Prompt Snapshot (D)
  participant LLM as Tutor+Judge (E)
  participant K as Keyword Eval (F)
  participant J as LLM Judgments (G)
  participant R as Reply Selector (I)
  participant X as Sanitizer (J)
  participant PR as Progress (K)

  S->>UI: message
  Note over P: buildSystemPrompt — graph G₀
  P->>LLM: system + history + user
  LLM-->>R: reply R₀ + concept_eval
  K->>K: advanceConcepts → G₁
  J->>J: advanceConceptsFromLLM → G₂
  K->>K: cascade re-scan → G₃
  R->>R: maybe fallback (narrow rules)
  R->>X: chosen reply
  X->>UI: visible text
  PR->>UI: lit_count from G₃
  Note over UI,S: Student sees R₀ phrasing + G₃ progress — often mismatched
```

### Incoherence modes (all appeared in S3Q05)

| Mode | Mechanism | S3Q05 symptom |
|------|-----------|---------------|
| **Snapshot lag** | Tutor speaks from G₀; progress shows G₃ | “4/5” while lost on base area |
| **Split evaluators** | F lights on keyword; G lights on judge YES; E teaches wrong step | Volume math while `finds_base_area` “done” |
| **Delivery without validation** | I only rejects unusable/praise-idle; not wrong math | 2x³+… taught as base area |
| **Dual opening channels** | A + B both surface strategy | Tip dump + lecture opener |
| **Tracker in prompt → chat** | D embeds IDs; E echoes; J partial strip | `(Concepts BLOCKED ou UNLIT: …)` |
| **Judge leak** | E emits unfenced eval header | “Concept Evaluation” visible |
| **Distress bypass** | Profanity goes to E, not engagement anchor | Policy refusal, not tutoring |
| **Observer without control** | L counts desync; I rarely overrides | Analytics know; student doesn’t |

---

## S3Q05 transcript mapped to subsystem failures

| Student turn (paraphrased) | Subsystems involved | Coherence break |
|----------------------------|---------------------|-----------------|
| Session open | A, B | Two strategy surfaces (UI tip + LLM opener); no single “first question” owner |
| “i dont understand” | D, E | Tutor lectures 6-face model — acceptable — but no **bottleneck lock** to `understands_goal` |
| “we multiply the whole thing” | E, (no H) | Volume template — misconception interceptor missed or fired too early |
| “l×h” / algebra drift | E, F, G | Tutor computes cubic “base area”; graph may still advance on partial algebra keywords |
| repeated “idk” | I | Idle fallback requires `recovery_scaffold` + streak; LLM paragraphs pass as “usable” |
| “none” / “you fucked up” | E, K | Epistemic gold (no MC match) — not routed to scaffold reset; progress still 4/5 |
| profanity | C (miss), E | No pre-LLM distress routing → model policy response |
| quit | E, J | Eval header leak; apology loop — no session salvage state |

**Student was epistemically correct** when no option matched. The architecture has **no plane** that treats “none of the choices fit” as a first-class signal to **freeze progress** and **force cartridge-verified math**.

---

## Why the simulator goes green while humans red-line

The student-engine evaluator (`student-engine/evaluator.js`) primarily certifies:

1. **Graph completion** — all concepts LIT within turn budget
2. **Leakage patterns** — guardrail phrases in tutor text before mastery
3. **Stale / idle ratios** — no-progress streaks
4. **Desync** — praise without `conceptDelta` (narrow regex)

It does **not** certify:

- Tutor math matches cartridge `solution_path`
- Student cognitive state matches `lit_count`
- MC answer proximity (degree, option letter)
- Human distress, profanity, abandonment
- Opening channel count
- Pedagogical target === `getNextBlockedConcept()` content

Synthetic personas **cooperate** with keyword shapes and complete the graph. They do not swear, quit, challenge authority when the tutor is wrong, or experience **identity threat** from a lying progress chip.

Simulator green on `sim_s3q05_en_all_2026-06-19` is **graph-or-flow correctness under synthetic students** — not **session coherence under real students**.

### Why simulator green is mechanistically unrelated to live catastrophe

| Mechanism | Effect |
|-----------|--------|
| `completed: allLit` | Success = graph lit, not correct pedagogy or MC proximity |
| DeepSeek student >> Ollama tutor | Student oracle supplies `2x²+4x`, `10x²+18x+4`, `B` — lights graph in 3 turns while tutor affirms |
| `advanceConcepts(studentMsg)` | Progress driven by **student keywords**, not tutor correctness |
| Evaluator factuality | Explicitly disclaims math proof; leakage patterns only |
| API-only loop | No UI tip plane, no progress chip psychology, no opening sanitizer split |
| Verdict hard-fails | leakage, premature completion, runtime error — **not** wrong math, distress, epistemic `none` |
| Personas | No profanity, no `epistemic_skeptic`, no `volume_confused` with held-wrong-math |

**7 live failures → 0 fully covered by current evaluator, 2 partial, 5 absent.**

Required additions: `coherence.internal_leak`, `math_validity`, `step_alignment`, `epistemic_repair`, `distress`, `progress_honesty` — plus personas `volume_confused`, `epistemic_skeptic`, `distressed`, deterministic `replay_s3q05_live`.

---

## What “coherence” means (the contract to implement)

A coherent turn emits **one bundle** derived from **one post-evaluation authoritative state**:

```ts
TurnBundle {
  active_step_id: string          // cartridge concept or scaffold step
  active_step_label: string       // human skill language for UI
  graph_delta: ConceptDelta[]     // what changed and why (coach plane)
  pedagogy_source: 'cartridge' | 'validated_llm' | 'engagement' | 'misconception'
  student_reply: string           // single bubble text
  progress_display: string        // e.g. "Find base area" — not "4/5"
  input_affordances: Chip[]       // stuck / reset / MC taps
}
```

**Rule:** `student_reply` and `progress_display` must be computed from the **same** `active_step_id` **after** evidence evaluation — never from a pre-LLM snapshot.

The 7 laws in [student-experience-enhancements-prd.md](student-experience-enhancements-prd.md) are **constraints on this bundle**, not parallel patches:

| Law | Coherence interpretation |
|-----|--------------------------|
| Engine invisibility | Bundle student fields never contain graph ontology |
| Competence before conversation | `pedagogy_source` cannot be `validated_llm` until cartridge validators pass |
| Dignity before policy | Distress classification runs **before** E; may set `pedagogy_source: engagement` |
| One small move | Bundle includes `input_affordances`; reply is one ask |
| Honest progress | `progress_display` = `active_step_label`, not `lit_count` |
| Opening discipline | A and B merge into **one** opening bundle owner |
| Bank-wide gate | Contract tests on TurnBundle shape for all cartridges |

---

## Redesign: unified session orchestrator

Full implementable spec: **[session-orchestrator-spec.md](session-orchestrator-spec.md)** (TurnBundle schema, new modules, feature flags, refactor order S1–S9).

Replace hook ordering with an explicit **phase machine** inside `/api/chat` (and `/api/start`).

### Phase 0 — Classify student move

```
productive | idle | distress | epistemic_challenge | injection | answer_pick
```

- `distress` / profanity → engagement anchor path; **do not call E**
- `epistemic_challenge` (“none match”, “that’s wrong”) → freeze graph delta; force verified scaffold

### Phase 1 — Evaluate evidence once

Run **one** evaluation pass that produces `proposed_delta` with provenance:

```
{ concept_id, from, to, source: keyword|llm_judge|misconception|numeric, evidence }
```

Conflict policy (required):

- Misconception on active step → **blocks** positive delta for that step
- `epistemic_challenge` → **blocks** all positive deltas until repair turn
- LLM judge YES without keyword evidence on guarded concepts → defer or require confirmation (cartridge `llm_judge_requires_evidence`)

Apply delta → `session'` (authoritative graph).

### Phase 2 — Select pedagogy target

```
active_step_id = getNextBlockedConcept(session') || completion
```

All teaching references **this** id — not whatever the LLM inferred from stale prompt.

### Phase 3 — Choose reply source (priority order)

1. Misconception / numeric cartridge response (if triggered on active step)
2. Engagement anchor (distress)
3. `recovery_scaffold` / `novice_scaffold` / `clarification_responses` for `active_step_id`
4. LLM **narration slot** — prompt contains only: problem, active step description, **one** hint line, student message, recent history **without** full tracker dump
5. Mastery close when all LIT

### Phase 4 — Validate before emit

Cartridge-agnostic validators on candidate reply:

- MC answer-shape (degree, format)
- Template-empty fragments
- Leakage patterns
- Numeric class vs blocked concept

Fail → drop to step 3 priority 3 (deterministic scaffold).

### Phase 5 — Emit TurnBundle

Single JSON to UI: `{ response, progress_label, active_step_id, lit_count (coach/dev only), chips, analytics }`.

### Split LLM roles (student path)

| Current | Proposed |
|---------|----------|
| One call: tutor + judge + full tracker context | **Tutor call:** narrow context, no `concept_eval` in student path |
| Judge influences graph after tutor spoke | **Judge call:** separate, smaller — or deterministic-only for v1 pilot |
| `buildSystemPrompt` 250+ lines | **Scaffold prompt:** ~40 lines per active step |

Coach/tutor-view may retain full tracker prompt for human co-pilot — **student path must not**.

---

## UI coherence (same bundle)

`public/index.html` must stop being a second author:

| Current | Target |
|---------|--------|
| Client renders `study_tip` + `concept_tag` before server intro | Server opening bundle includes optional **one** hint line |
| `updateProgress(lit, total)` | `updateProgress(label)` from bundle |
| Chat + tips as separate channels | One assistant stream unless bundle marks `kind: hint` |

---

## Migration phases (orchestration before cosmetics)

| Phase | Work | Unblocks |
|-------|------|----------|
| **0 — Document** | This file + PRD cross-links | Shared mental model |
| **1 — TurnBundle skeleton** | `finalizeReply` emits `active_step_label`; UI uses label in student-deploy | Honest progress |
| **2 — Phase machine** | Reorder `/api/chat` to evaluate-before-prompt | Snapshot lag |
| **3 — Split LLM** | Remove `concept_eval` from student-path tutor call; narrow prompt | Leaks + echo |
| **4 — Validators** | Math / shape guards with scaffold fallback | S3Q05-class wrong math |
| **5 — Distress + epistemic** | Pre-LLM classification | Profanity / “none” |
| **6 — Opening unify** | Single opening bundle | Tip dump |
| **7 — Simulator coherence tests** | Assert tutor step === `active_step_id`; math shape checks | Stop false green |

Phases 1–3 are **architectural**. Phases 4–6 are **constraints on the bundle**. Phase 7 aligns proof with live failure.

---

## Acceptance (session coherence, not symptom checklist)

Replay `http://localhost:3001/?q=s3q05` with a human-frustration script (idk ×3, volume language, “none”, profanity). Pass requires:

1. **No turn** where `progress_label` advances while `student_reply` teaches a different step than `active_step_id`
2. **No turn** where tutor output contains cubic terms for base-area step on this cartridge
3. **No** tracker tokens in any student-visible string (intro + chat)
4. Distress turns never return provider policy refusals
5. “none” / “not in the list” triggers repair scaffold, not apology loop
6. Simulator adds **coherence dimension** — graph-only pass insufficient for student-deploy gate

---

## Authority & relationships

| Document | Role |
|----------|------|
| **This file** | **Why** the process is broken — orchestration diagnosis |
| [student-experience-enhancements-prd.md](student-experience-enhancements-prd.md) | **What** to ship — laws as bundle constraints |
| [debug/s3q05-swarm-analysis-2026-06-24.md](../archive/incidents/s3q05-swarm-analysis-2026-06-24.md) | Evidence instance — psychology + pedagogy + Quebec |
| [technical/architecture.md](../technical/architecture.md) | Update after Phase 2 with new turn machine |
| [agent/agent-prompt.md](../agent/agent-prompt.md) | Dual-eval section superseded for **student path** after Phase 3 |

---

## Residual risk

- Narrowing tutor context may reduce “natural” chat — acceptable trade for competence
- Split LLM adds latency — student path may prefer deterministic tutor for v1 pilot (already in PRD)
- Cartridge authors must ensure `recovery_scaffold` covers predictable failure modes — orchestration exposes gaps that LLM used to paper over

---

## Non-goals

- Per-cartridge `if (cartridge_id === 's3q05')` branches
- Hiding progress in CSS without changing bundle semantics
- Declaring victory on simulator graph pass alone