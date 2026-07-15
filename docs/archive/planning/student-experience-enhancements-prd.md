# Student Experience Enhancements PRD (Next Phase)

> **Status**: adopted — 2026-06-24 (next implementation phase)
> **Audience**: maintainer, AI coding agent, partner/pilot stakeholders, cartridge authors
> **Loading model**: browse-first / route-first when scoping **any** student-facing work
> **Scope**: **All 47 cartridges · Sec 3 + Sec 4 · EN + FR student paths** — not one question
> **Verification path**: universal contract tests + stratified cartridge sample (see § Bank-wide gate)
> **Evidence instance (not spec):** S3Q05 live session — [debug/s3q05-swarm-analysis-2026-06-24.md](../archive/incidents/s3q05-swarm-analysis-2026-06-24.md)
> **Architectural foundation (read first):** [student-session-coherence.md](student-session-coherence.md) — why parallel subsystems break the student log; TurnBundle + phase machine

---

## High-level view

MAESTRO has **two planes** that must never be confused:

```
┌─────────────────────────────────────────────────────────────────┐
│  COACH / ENGINE PLANE (tutor-view, server, concept graph)       │
│  concept IDs · BLOCKED/UNLIT/LIT · concept_eval · analytics     │
└───────────────────────────────┬─────────────────────────────────┘
                                │ one-way boundary (always on)
                                ▼
┌─────────────────────────────────────────────────────────────────┐
│  STUDENT PLANE (every question, every locale, every provider)   │
│  exam-like problem · dignified chat · honest steps · tap input    │
└─────────────────────────────────────────────────────────────────┘
```

**This PRD owns the student plane contract.** Rules below apply to **every** tutoring turn on **every** cartridge. S3Q05 is the case that proved the contract was broken — not a special case.

The live log failed because **measurement, pedagogy, and UI progress are three uncoordinated processes** — see [student-session-coherence.md](student-session-coherence.md). The seven laws below are **constraints on a single TurnBundle**, not independent patches to `stripInternalTrackerLanguage` or the progress chip.

### What “always” means

| Always | Never cartridge-specific exception |
|--------|-----------------------------------|
| Student never sees engine ontology | “Only fix s3q05” |
| Tutor never shows confident wrong math | “Geometry only” |
| Distress short-circuits before LLM policy | “Lazy persona only” |
| Progress = human step, not concept counter | “Hide tracker on one URL” |
| Input offers tap before type | “MC items only” |
| Cartridge scaffolds override weak LLM | “When we remember” |

Implementation may **configure** behavior per `question_type` and cartridge anchors — but **cannot opt out** of the contract.

---

## Question this PRD answers

What **universal logic** must MAESTRO enforce so **any** Quebec CST cartridge produces a trustworthy student session — and how do we implement that logic once in `server.js` / `public/index.html` / shared libs?

---

## The Student Plane Contract (7 laws)

These laws are **release blockers** for student-deploy. Each maps to pillars A–H (implementation), not to individual questions.

### Law 1 — Engine invisibility

**Logic:** The student session is an exam workbook + tutor. The concept graph, eval block, and analytics are **coach-only**.

**Always:**
- Strip internal tokens from **every** student-visible string path (`/api/start`, `/api/chat`, errors, tips, completion).
- Tutor-view may show concept IDs; student-deploy may not.

**Applies to:** all cartridges, all locales, resumed sessions.

---

### Law 2 — Competence before conversation

**Logic:** A fluent chat that teaches wrong math is worse than silence. The **cartridge** is source of truth for math class; LLM narrates inside guards.

**Always:**
- Post-LLM validators run on **every** tutor reply before display.
- Validators are keyed by **`question_type` + item shape** (MC degree, numeric validation, proportion setup), not question ID.
- On guard fire → deterministic `local-fallback` using `novice_scaffold`, `recovery_scaffold`, `clarification_responses`, `misconceptions` from **that** cartridge.
- Student saying final answer / “none match” / “not in the list” is **epistemic signal** → reset scaffold, not apology loop.

**Applies to:** geometry, algebra, statistics, probability, all Sec 3/4 types.

**Validator families (cartridge-agnostic):**

| Family | Detect | Example misfit (any item) |
|--------|--------|---------------------------|
| **Answer-shape** | Tutor result incompatible with MC option degree/format | Cubic term when all choices quadratic |
| **Template-empty** | Placeholder fragments without numbers | `Perimeter = 2 + 2`, `that result`, `the current step` |
| **Leakage** | Pre-mastery guardrail phrase | Existing `guardrails.leakage_patterns` |
| **Numeric-class** | Contradicts `numeric_validation` / `validation_pattern` on blocked concept | Wrong slope sign, wrong count |
| **Unusable** | No question, truncated, token-starved | Existing `isUnusableTutorReply` |

Authors add **cartridge-specific** leakage patterns and numeric expectations; **engine owns the guard pipeline**.

**Leakage state rule (Earned Evidence):** see docs/technical/architecture.md § "Earned Evidence Rule". Once LIT, intermediates are preserved and usable by the tutor; unearned redact to "the expression to check". The redactor protects earned first. No "that result" for earned work.

---

### Law 3 — Dignity before policy

**Logic:** Frustration, profanity, `idk`, and quit tokens are **pedagogical signals**, not content-policy events.

**Always:**
- Match distress / disengagement / guided-step intents **before** LLM call on **every** message.
- Route to `conversation_anchors.engagement_response` when present; else localized generic empathy + smaller step.
- **Never** forward raw profanity to student-path LLM providers.
- Quit tokens get one respectful close — no eval block, no guilt loop.

**Applies to:** all personas, all questions (human students ≠ simulator personas).

---

### Law 4 — One small move per turn (input)

**Logic:** Doing math ≠ typing math. The UI must accept **partial, messy, tap, and letter** input on every question.

**Always:**
- Universal response chips on student-deploy (stuck, step-by-step, reset, guide me).
- MC option cards remain first-class send path on **any** MC cartridge.
- `keywordMatch` / `compactMathForMatch` normalize human typing (`lxh`, `8x2`, spaced numbers, FR formats) on **every** message.
- Optional per-cartridge `response_chips` extend universal set — never replace it.

**Structured pickers** are **question_type plugins** (geometry faces, number line, table row, etc.) — plugin interface is universal; geometry is first plugin.

---

### Law 5 — Low extraneous load at open

**Logic:** First turn sets adoption. Meta belongs in optional hint, not chat preamble.

**Always (student-deploy):**
- Problem panel: stem, diagram, MC — unchanged from source.
- Chat start: **one** short tutor question (deterministic `intro_hook` preferred).
- Concept tag / study tip / formulas: **on demand** (Hint control), not auto-messages.
- LLM start instruction must not duplicate study tip.

**Applies to:** Sec 3 Q1–Q20, Sec 4 Q1–Q27 equally.

---

### Law 6 — Honest progress

**Logic:** Progress must track **what the student understands in human language**, not engine checklist position.

**Always:**
- Student bar shows **step label** derived from first `BLOCKED` concept in `concept_order` (localized description).
- Raw `{lit}/{total}` and concept IDs **coach-only**.
- **Opening-goal cap:** if root goal concept not `LIT`, display must not imply near-completion (prevents false 4/5 on all items with `understands_goal`).

**Applies to:** 5-concept and 9-concept cartridges alike.

---

### Law 7 — Conditional Socratic (Quebec CST)

**Logic:** CST is applied, time-bounded, formula-friendly — not SN proof discourse. Socratic **questioning** sits inside a **frame** the tutor supplies when the student lacks structure.

**Always:**

| Session phase | Tutor mode (all cartridges) |
|---------------|----------------------------|
| Diagnose | Student voice first — what is the task type? |
| Frame | Name representation (table, graph, formula, net, etc.) — from cartridge, not LLM invention |
| Compute | Micro-questions, one step |
| Verify | Match to MC / numeric / validation pattern |

**Locale:** workbook register; no mixed-language engine enums on student plane (FR CST + EN EMSB).

---

## Universal pipelines (implement once)

These pipelines run on **every** turn. Cartridges **configure** anchors; they do not bypass pipelines.

### Reply pipeline (student-visible text)

```
LLM or local reply draft
  → parseConceptEval (strip fenced eval)
  → tutor-math-guard (Law 2 families)
  → stripInternalTrackerLanguage (Law 1)
  → redactPreMasteryLeakage (Law 2 leakage; protect earned evidence first)
  → enforcePreMasteryCompletionBoundary
  → student sees result
```

**`/api/start` intro must use the same strip/guard chain as `/api/chat`** — no alternate path.

### Message pipeline (student input)

```
student message (typed | chip | MC tap)
  → normalizeUnicode / compactMath / profanity strip for matching
  → prompt-injection guard
  → distress & guided-step short-circuit (Law 3) — may return without LLM
  → misconception match (cartridge config)
  → numeric / proportion validation (cartridge config)
  → advanceConcepts (keyword + pending evidence)
  → LLM tutor (if available and not short-circuited)
  → reply pipeline above
```

### Opening pipeline (session start)

```
load cartridge
  → render problem + diagram + MC (UI)
  → student-deploy: NO auto tip messages (Law 5)
  → intro = deterministic intro_hook OR guarded short LLM open
  → reply pipeline on intro
  → single assistant message in chat
```

---

## Configuration surface (per cartridge, not per law)

Cartridges **do not** implement student-plane laws. They **supply content** to universal pipelines:

| Cartridge field | Used by (universal) |
|-----------------|---------------------|
| `intro_hook` | Opening pipeline |
| `novice_scaffold`, `recovery_scaffold` | Competence fallback, idle escalation |
| `engagement_response` | Law 3 distress |
| `clarification_responses` | Law 2 reset |
| `misconceptions` | Message pipeline |
| `guardrails.leakage_patterns` | Reply pipeline |
| `concepts.*.evidence_keywords` | advanceConcepts |
| `concepts.*.numeric_validation` | Math guard family |
| `concept_order` + descriptions | Law 6 progress labels |
| `response_chips` (optional schema) | Law 4 extensions |

**Authoring rule:** If a cartridge lacks `engagement_response`, universal localized fallback still applies — law stands, content may be generic.

---

## Question-type matrix (logic scales by type)

Guards and input plugins key off **`question_type`** (and MC presence), not question ID:

| `question_type` | Law 2 emphasis | Law 4 input plugin | Law 7 frame |
|-----------------|----------------|--------------------|-------------|
| `geometry` | Answer-shape degree; formula class (area vs volume) | Face/edge picker | Net or decomposition |
| `algebra` | Symbolic class; equivalence | Expression chips | Isolate / substitute |
| `statistics` | Table/graph consistency | Row/column picker | Mean/median/IQR intent |
| `probability` | Counting constraints | Outcome picker | Sample space |
| `functions` | Graph feature vocabulary | Point/interval picker | Read graph → rule |
| MC present | Option-letter + shape checks | Tap letter (always) | Verify against choices |

New Sec 4 items **inherit** the same matrix when typed correctly in cartridge schema.

---

## Implementation pillars (A–H map to laws)

| Pillar | Laws | One-line deliverable |
|--------|------|----------------------|
| **A** Surface integrity | 1 | Universal reply strip on all paths |
| **B** Competence guards | 2 | `tutor-math-guard` families + fallback |
| **C** Affect protocol | 3 | Pre-LLM distress short-circuit |
| **D** Input UX | 4 | Chips + MC + matchers + type plugins |
| **E** Opening | 5 | Hint gating + deterministic open |
| **F** Progress | 6 | Step labels + goal cap |
| **G** Provider policy | 2, 7 | Student-path runtime competence bar |
| **H** CST register | 7 | i18n + conditional Socratic docs |

Priority unchanged: **A + B + C** (P0) → **E + F + D** (P1) → **G + H** (P2).

---

## Pillar specifications (universal first)

### A — Surface integrity

- **Universal:** patterns in `lib/matching.js`; applied in `finalizeReply` and start handler.
- **Strip list:** fenced/unfenced eval, eval headers EN/FR, `BLOCKED|UNLIT|LIT` + concept IDs, compound `Concepts … : id, id`.
- **Preserve:** valid math (`sin(D)`, `(x+2)`) — regression in `check_keyword_matching.js`.
- **Acceptance:** automated strip tests + **random 5-cartridge** manual grep after change.

### B — Competence guards

- **Universal module:** `lib/tutor-math-guard.js` — `evaluateTutorReply({ cart, session, draft, studentMessage, locale })`.
- **Returns:** `{ allow, reason, fallbackMode }` — server always prefers cartridge scaffold on `allow: false`.
- **S3Q05** is regression fixture for geometry answer-shape — not the only test.

### C — Affect protocol

- **Universal:** `classifyStudentAffect(message, locale)` → `none | distress | guided | quit`.
- **Cartridge enriches** via `engagement_response`; law applies even without it.

### D — Input UX

- **Universal chips** in `data/i18n/ui/{en,fr}.json` — always rendered student-deploy.
- **Plugins:** `question_type === 'geometry'` first; interface `renderInputAssist(cart, blockedConcept)`.
- **Matchers:** global improvements in `lib/matching.js`.

### E — Opening

- **Universal flag:** `MAESTRO_STUDENT_OPENING=deterministic|llm` — default deterministic student-deploy.
- **UI:** `student-deploy` class gates tip auto-append — applies to all `startQuestion()` calls.

### F — Progress

- **Universal function:** `studentProgressLabel(cart, session, locale)` from `concept_order` + states + goal cap rule.
- Works for 3-step and 12-step concept graphs.

### G — Provider policy

- **Universal:** `MAESTRO_STUDENT_TUTOR_PROVIDER` — student-deploy path only; dev/sim unchanged.
- Health exposes `student_tutor_mode` for all deployments.

### H — CST pedagogy

- Document conditional Socratic in `docs/technical/architecture.md` as **student-plane law 7** — applies to all future cartridges.

---

## Evidence appendix (instance, not scope)

S3Q05 live session demonstrated **multiple law violations at once** — see [swarm analysis](../archive/incidents/s3q05-swarm-analysis-2026-06-24.md). Any single violation on any high-traffic cartridge is sufficient to block partner handoff.

**Simulator gap (universal):** synthetic students do not exhaust human affect or epistemic “none match” reasoning — bank-wide gates require **human checklist** + simulator.

---

## Implementation phases

```
Phase 1 (P0): Universal reply pipeline + affect + guard module (A,B,C)
Phase 2 (P1): Universal opening + progress (E,F)
Phase 3 (P1): Universal input layer + geometry plugin (D)
Phase 4 (P2): Student provider policy + architecture migration (G,H)
```

### PR stack (engine-first, all cartridges)

| PR | Universal scope |
|----|-----------------|
| PR-1 | Reply pipeline parity + strip tests |
| PR-2 | `classifyStudentAffect` + pre-LLM short-circuit |
| PR-3 | `tutor-math-guard` + fallback wiring |
| PR-4 | Opening + hint gating (all cartridges) |
| PR-5 | `studentProgressLabel` (all cartridges) |
| PR-6 | Composer chips + MC polish (all cartridges) |
| PR-7 | Matcher normalization (all messages) |
| PR-8 | Student provider env + health |

---

## Bank-wide gate (not one question)

Every phase must pass **stratified sample** — minimum:

| Stratum | Cartridges (examples) | Why |
|---------|----------------------|-----|
| Geometry MC | `s3q05`, `s3q16`, `s4q06` | Answer-shape, composite solids |
| Algebra MC | `s3q02`, `s4q05` | Symbolic, factoring |
| Statistics | `s3q01`, `s4q02` | Table/graph vocabulary |
| Long / multi-step | `s3q15`, `s4q18` | Idle escalation, progress cap |
| Lazy persona each | above subset | Competence under minimal typing |

**Per law checklist (all sampled cartridges):**

- [ ] Law 1: no engine tokens in student UI transcript
- [ ] Law 2: injected bad reply blocked
- [ ] Law 3: profanity → engagement, not policy
- [ ] Law 4: at least one non-typing path advances session
- [ ] Law 5: ≤1 opener message, tips on demand
- [ ] Law 6: step label honest when goal blocked
- [ ] Law 7: frame before drill (manual rubric)

---

## Pilot gate alignment

Updates [v1-pilot-scope.md](v1-pilot-scope.md) **kill if** (any cartridge, any student session):

- Engine ontology visible
- Content-policy response to distress
- Confident wrong math on validator-covered class
- False near-completion progress with blocked root goal

**Done when:** Phase 1–2 green on bank-wide sample + naive user on 2 strata (geometry + non-geometry).

---

## API / schema (optional extensions)

Universal chips require **no** cartridge change. Optional:

```json
"conversation_anchors": {
  "response_chips": { "en": [{ "label": "...", "message": "..." }], "fr": [] }
}
```

`meta.reply_source` / `guard_reason` — **tutor-view only**, all cartridges.

---

## Non-goals

- Per-question special cases in `server.js` (`if (cartridge_id === 's3q05')`) — **forbidden**
- Replacing concept graph
- Full UI V2, LMS, voice, OCR
- `fr_complete` human review (separate track)

---

## Authority & migration

- **Authoritative** for student-plane **universal** behavior until migrated to `docs/technical/architecture.md` § Student Plane Contract.
- Coach plane: [tutoring-insights-co-pilot-prd.md](tutoring-insights-co-pilot-prd.md) unchanged.
- On ship: add **Student Plane Contract** section to architecture.md; reference this PRD as adoption record.

---

## Related artifacts

| Artifact | Role |
|----------|------|
| [debug/s3q05-swarm-analysis-2026-06-24.md](../archive/incidents/s3q05-swarm-analysis-2026-06-24.md) | Evidence **instance** |
| [planning/v1-pilot-scope.md](v1-pilot-scope.md) | Pilot boundaries |
| [technical/architecture.md](../technical/architecture.md) | Shipped engine (migrate laws here) |
| [technical/cartridges.md](../technical/cartridges.md) | Per-cartridge **configuration** surface |

---

## Acceptance

PRD adopted as **universal student-plane contract**. Implementation complete when **7 laws** pass bank-wide sample — S3Q05 alone is necessary regression, not sufficient proof.
