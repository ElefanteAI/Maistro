# How MAESTRO Works

> **Question answered:** How does the shipped product turn student evidence into a safe tutoring response?
> **Authority:** Canonical overview of shipped product architecture
> **Owner modules:** `server.js`, `lib/session-orchestrator.js`, `lib/pedagogy-contract.js`, `lib/concept-evaluator.js`, `lib/tutor-prompt.js`, `lib/tutor-math-guard.js`, `lib/turn-bundle.js`
> **Verification:** `node scripts/check_keyword_matching.js`, `node scripts/verify-tutor-claim-guard.js`, and the API contract checks

MAESTRO is a **Socratic math tutor**. It uses a cartridge-defined concept graph and source-authored teaching. The configured local model selects eligible authored support by default; the server renders the selected text unchanged. Bounded generation and recovery remain available where supported. Evidence, routing, math validation, and leakage guards remain server-owned.

This document describes the implemented mechanisms and their intended contracts, not proof that every live reply satisfies them. Observed gaps, experimental flags and exact candidate qualification belong only in [current work](../development/current-work.md). A dependency graph is not a compulsory dialogue script, and ordinary mathematical validation does not establish general semantic understanding.

The [cartridge contract](cartridges.md#source-selected-teaching-and-optional-verified-solution-routes) owns the booklet teaching rule. The cartridge supplies source facts, mathematical relationships and the taught process; shared interpretation assesses the learner's work; response selection chooses relevant teaching; Tutor reporting preserves what was demonstrated, assisted, mistaken or unassessed. These consumers currently use capability-specific paths. Successful concept or route validation does not prove that contradictory work was detected, addressed or reported consistently across those paths. The required reconciliation and its evidence remain in current-work; this architecture overview does not assert that a unified claim contract is already implemented.

---

## The Socratic Method

Every tutoring session follows this flow:

```
Introduction  →  Guided Exploration  →  Demonstrated Concept Work  →  Complete
```

1. **Introduction** — The tutor introduces the problem and asks one opening question. It never names the solving strategy ("today we'll use the Pythagorean theorem") — that would collapse the problem before the student has thought about it.

2. **Guided Exploration** — The tutor asks questions that build understanding step by step. When a student is stuck, the tutor escalates progressively:
   - **Level 1** — gentle redirect with a focus question
   - **Level 2** — simplified scaffold: the simplest possible version of the problem
   - **Level 3** — direct walkthrough of the formula or method

3. **Completion** — The server may complete a lesson when all concepts are LIT or a cartridge-declared solution route has a validated receipt. An unresolved learner concern can keep the session open in either case. Unused methods remain unassessed; completion does not invent their mastery. The completion boundary chooses the visible close or concern response from that verified state.

4. **Complete** — The student chooses a contextual next action: another activity, the next activity in the topic when available, or the next level only at its catalog boundary.

Understanding is demonstrated within the problem's resolution: valid setup, application, correction, and conclusions provide the authored evidence. A concept graph is a teaching map, not one compulsory question per node. Do not add automatic restatement or “explain in your own words” checkpoints, repeat already-proven work, or require a separate reflection interview to finish. Explanations and smaller tasks respond to a learner's difficulty; they are not mandatory detours for every learner.

The size of a teaching question is distinct from the evidence needed to complete a concept. A source-valid algebra operation, factor selection, or cancellation can be useful before a complete result is available. The reply guard must not veto such a move solely for being smaller than the whole step. Mathematical validity, answer disclosure, active-topic scope, and already-demonstrated work remain separate checks; allowing a tutor question never grants learner evidence.

A relevant cartridge-authored method or meaning may be discussed before its numerical result is earned. The downstream-topic guard distinguishes that teaching framing from a request to calculate the later result. Topic authority remains in the cartridge's clarification declarations and active/learner context; any method body or additional task is still scanned, and numerical disclosure is not exempted. This bounded language check permits teaching choices; it does not require a recall question or certify arbitrary prose as mathematically true.

A closed goal introduction may explicitly lead into the current prerequisite and a focused question; a closed relevant transition needs no prescribed connector sentence. Validate teaching intent across the reply; transition wording alone does not make a reply generic. For declared source collections, an adopted grouping criterion requires its own verification even when its operation follows in a separate sentence: valid member arithmetic or interval coverage does not prove an additional free-text rule. A recognized unsupported criterion blocks delivery and task ownership and requests clarification of the representation; neutral source groups and supported selections remain usable. A supported position or value criterion is proven by the corresponding selector type; discussion and rejected ideas do not adopt a plan. This is bounded recognition, not general semantic verification of every explanation.

Tentative mathematical work can be evidence even when the learner asks whether it is right. The graph's learner-candidate path retains that proposed work for complete validation; direct requests for an explanation or definition remain evidence-neutral. Tutor questions are not treated as supplied answers. Provenance excludes copied numbers, equations, and syntax-equivalent expressions before current, pending, or historical advancement; unrelated extra arithmetic cannot make a copied expression independent. A genuinely new transformation remains eligible. This is bounded provenance checking, not a general claim to detect semantic copying or certify deep understanding from any correct answer.

---

## Turn Pipeline and Delivery

`POST /api/chat` delegates each student turn to `runChatTurn()` in `lib/session-orchestrator.js`. The orchestrator owns one ordered pipeline:

```text
classify → evaluate → apply → target → route → validate → emit
```

1. Classify the student move and extract deterministic evidence.
2. Apply valid evidence to the concept graph before choosing a reply.
3. Select the next blocked concept and build a bounded tutor brief.
4. Build a guard-checked catalog of relevant cartridge-authored support. The configured local model selects among eligible entries; a sole eligible entry may need no model call. Render selected source text unchanged.
5. Use bounded generation, clarification, completion and recovery where their contracts apply. Provider configuration and the Windows manifest select the model; preparation is not qualification. Exact candidate evidence belongs to [current work](../development/current-work.md).
6. Validate visible text with math, repetition, internal-language, completion, and leakage guards.
7. Emit one `TurnBundle` containing reply text, graph delta, mode, pedagogy source, analytics, and input affordances.

The cartridge defines the problem, diagram, concept graph, validations, source-backed facts and learner-facing teaching support. Source selection changes delivery, not graph authority. See [llm-primary-delivery.md](llm-primary-delivery.md) for activation and routing details.

Direct vocabulary questions can use cartridge-authored clarification responses before affect routing and do not count as mastery evidence. When a learner remains unsure, repeats an incorrect value, or says the tutor already asked, the recovery contract requires a different, relevant teaching action. Smaller calculations are one supported recovery mechanism, not a requirement to reduce every learner to elementary steps. Reply guards check full-step repetition, praise, numeric claims, downstream prompts and internal language; their bounded coverage must not be described as preventing every semantic error.

---

## The Concept Tracker

Every problem has a **concept graph**—a dependency chain of ideas the student must understand. Student View shows only simple progress; authenticated Tutor View and explicit Developer View can inspect the full live tracker.

| State | Icon | What it means |
|---|---|---|
| **Unlit** | ⬜ | Prerequisites not yet met — not addressed |
| **Blocked** | 🔶 | Active frontier — tutor is guiding here |
| **Lit** | ✅ | Student demonstrated understanding |

When a concept lights up, its dependents immediately become active. If a student demonstrates a downstream concept before its prerequisite is lit, the server keeps that evidence pending and applies it as soon as the prerequisite unlocks, so one clear, well-reasoned student message can cascade through several concepts without asking the student to repeat work.

---

## The Understanding Evaluation System

The shipped chat pipeline uses server-owned evidence checks to detect demonstrated understanding. Eligible evidence paths are evaluated against the cartridge's declarations and dependencies; normal LLM replies do not judge or authorize concept advancement.

### Evidence (structural/shared-lib first)

Core math uses declarative specs + shared lib (not keyword bloat):

- `hasProportionSetupEvidence` / `messageHasProportionForStep` for setup (trig_ratio, sine_law, product_formula, solve_relation).
- `arithmetic_relation` for explicit numeric proof such as `18 − 14 = 4`, with declared operands, operation, result, tolerance, and concept aliases.
- `conceptHasEvidence` prioritizes structural; `evidence_requires_numeric` separates setup (partial/nudge) from numeric completion.
- Test shipped path: `snapshotBlockedStepTurn` (getNextBlocked + classify + nudge builders).
- Parsers live in `lib/proportion-evidence.js` (productFormulaEvidence etc), `lib/concept-evidence.js`, `lib/step-templates.js`.

Keywords are legacy fallback only. The production direction is spec-driven structural verification: cartridges declare `proportion_validation`, `numeric_validation`, `rational_form_validation` etc.; the shared libs (proportion-evidence.js, concept-evidence.js) parse student claims and verify the mathematical relationship against the spec + diagram facts. This avoids per-question text arms races and scales to the bank.

See "Earned Evidence Rule" below for how lit concepts make their values/expressions available to the tutor without redaction.

Declared misconception checks and supported numeric/structural validation patterns are deterministic within their implemented coverage. Missing declarations, unsupported syntax or gaps between consumers can leave a wrong claim undetected; these checks do not guarantee complete error diagnosis. The LLM supplies or selects tutoring language, not additional mastery evidence.

### 2. Numeric Validation and Validation Patterns *(always on when configured)*

Concepts can define `numeric_validation.expected` with a tolerance for computed intermediate values, or `validation_pattern` for final-answer and tightly formatted evidence. Numeric validation reads localized number formats such as `1 754`, `1,754`, and `1754ish`, so author tolerances carefully to avoid crediting nearby givens, angles, or common wrong paths.

Concepts may also declare **`proportion_validation`** for setup work that should not depend on brittle keyword lists:

| `type` | Use when | Parser |
|---|---|---|
| `sine_law` | Side-angle pairing in sine-law proportions | `lib/proportion-evidence.js` |
| `trig_ratio` | SOH-CAH-TOA setup such as `sin(55°) = BC/86` | `lib/proportion-evidence.js` |
| `arithmetic_relation` | A numeric operation that proves a result, including Unicode and localized operation forms | `lib/arithmetic-relation-evidence.js` |

When `evidence_requires_numeric` is true, proportion setup alone is partial work and does not complete the result-bearing concept; required numeric or result-bearing evidence must also validate. `findNumericMismatchFeedback` skips messages that match proportion setup so angle/hypotenuse literals are not treated as wrong numeric answers. If `numeric_validation.required_keywords` names the active quantity, a differently labelled equation or value is not an active-step error; cartridge evidence may classify it as partial supporting work instead. A bare numeric response still belongs to the active question and can receive correction. Optional `reject_bands` override tolerance for known lazy-rounding paths (for example `BC = 70`).

### 3. Server-owned advancement

The phase orchestrator evaluates and applies student evidence before it asks the LLM for tutoring language. Every graph transition comes from server-owned evidence, validators, misconception rules, and dependency checks. Model output cannot light a concept or create pending evidence.

Language-heavy concepts use authored bilingual evidence phrases with boundary-safe matching. Mathematical concepts use numeric, equivalence, relation, or structural validators where available. Valid downstream evidence may be retained until its prerequisites unlock, but that pending state comes from the student's message—not from a model opinion.

An `arithmetic_relation` is result-bearing structural evidence. When it matches, it satisfies numeric proof even if a legacy `required_keyword_groups` list would otherwise demand redundant labels. Dependency ordering still applies: valid downstream relations and answer choices are retained as pending evidence and released in the same turn when the active prerequisite becomes LIT.

The visible reply path defensively strips any accidental legacy `concept_eval` block before validation and emission. This sanitizer does not parse or authorize the block.

---

## The Guardrails

MAESTRO enforces strict **anti-leakage** rules across every surface:

| Surface | Shows | Never shows |
|---|---|---|
| **Diagram** | Setup geometry, source data only | Computed values, formulas, answer hints |
| **Problem text** | Verbatim source question | Tips, coaching, extra context |
| **Tutor opening** | Topic orientation + one question | Solving strategy, measurements, answer |
| **API responses** | Concept descriptions | Keywords, solutions, guardrails, answers |

The server injects a "forbidden phrases" list into the AI's system prompt — the final answer, key intermediate results, and overly specific method names. The AI is instructed never to output these directly. Before all concepts are mastered, the server also redacts configured leakage phrases and obvious final-answer option references from visible tutor text as a deterministic safety net.

Leakage is **stateful**, not a static string ban. Once the student has lit the direct concept that owns an intermediate value, expression, or setup, that expression is no longer leakage; it is earned evidence and the tutor may use it to guide the next step. This applies to numeric validations, evidence keywords, and formula snippets attached to lit concepts. When the same direct-evidence phrase appears on an earlier broad concept and a later specific concept, the later non-answer concept owns it; lighting the broad concept alone cannot reveal the later result. Example: before `finds_base_perimeter` is lit, `6x + 4` may be a protected intermediate; after that concept is lit, MAESTRO can say "use `(6x + 4)(x + 1)`" instead of hiding it. The redactor protects earned expressions as atomic chunks before applying future-answer redaction, so a forbidden substring inside earned work does not become a vague placeholder.

**Earned Evidence Rule (core invariant):** Leakage redaction is stateful and direct-owner concept-owned. Once a student has LIT the concept that produced an intermediate value, expression, setup, or numeric result, that expression is earned evidence. It must be preserved in tutor replies (the redactor protects it before pre-mastery redaction runs). The tutor can and should name and use it to guide the next step. It is no longer "leakage." A duplicate shortcut keyword on a broader prerequisite does not transfer that ownership early.

The redactor must never emit vague/orphaned placeholders such as "that result" for earned work. Unearned future answers redact to pedagogically usable agnostic language such as "the expression to check" or "the statement to check." The system remains agnostic about unearned answers while using earned student work.

**Scope across the question bank**:
- The Earned Evidence Rule + stateful redaction (protect earned before redacting, use actual student values post-LIT, never "that result" for earned) is implemented in the shared `lib/leakage-redaction.js` and called on **all** reply paths. It applies bank-wide.
- Deterministic evidence covers every discovered concept in both locales. The generated capability matrix is the authority for the current structural versus justified language/manual split; do not copy those mutable counts into architecture prose. Language evidence remains a deliberate channel for semantic reasoning, while behavioral certification covers end-to-end tutoring quality.
- Multiple-choice option identification + result comparison: The core `studentMatchesFinalAnswer` / `messageContradictsFinalOption` logic in `concept-evidence.js` is general for any cart with lettered `final_answer`. The explicit tutor guidance (prompt comparison using earned result, correct wrong-letter claims) was added to the main reply flow in `server.js` and applies to **all** lettered MC questions (~20+ in the bank that use "identifies_answer" or equivalent). The S3Q05 example was used for testing; the code is not S3Q05-specific.
- Not every problem is MC (some are pure numerical open-response or diagram-only). For those, the earned redaction and structural evidence still apply to procedural steps.

See `scripts/check_keyword_matching.js` for bank-wide regression tests covering earned protection and MC cases. Audits confirm the behaviors hold across the bank where the patterns are declared.

For multiple-choice questions, the "identifies_answer" (or similar) concept requires the student to match their computed result to the correct option letter (via validation_pattern or letter affirmation without contradiction). The tutor explicitly compares the student's result (using earned values from prior steps) to the options and corrects misidentifications (e.g. "you got 10x² + 18x + 4, which matches B not D"). Only credits on correct match; uses misconceptions for wrong choices. Guard in server.js forces comparison prompt when the final expression is produced (general for any lettered final_answer). Prevents premature mastery or unhelpful repeats. See server.js MC logic and concept-evidence studentMatchesFinalAnswer + messageContradicts.

This addresses the root cause of shallow tutor responses: treating all guardrail strings as static bans instead of respecting earned state from the concept tracker.

---

## Architecture

The guided interface contract is shown below. Its current implementation and verification status is owned by [Current Development Work](../development/current-work.md); this contract alone is not a release-readiness claim.

```
┌─────────────────────────────────────────────────────────────────┐
│                      BROWSER  (SPA)                             │
│                                                                 │
│  Activity Library                                               │
│  Level → Topic → Activity                                       │
│            │                                                    │
│            ▼                                                    │
│  Student learning workspace                                     │
│  Problem · Diagram · Socratic chat · Progress · Change activity │
│            │                                                    │
│            ▼                                                    │
│  Activity complete                                              │
│  Choose another · Next in topic · Explicit next-level explore   │
│            │                                                    │
│            ▼ valid Tutor authentication                         │
│  Tutor debrief                                                   │
│  Observing Lens · Notes · Pause · History · Reports              │
└─────────────────────────┬───────────────────────────────────────┘
                          │ REST API (JSON)
                          ▼
┌─────────────────────────────────────────────────────────────────┐
│                    EXPRESS SERVER  (server.js)                   │
│                                                                  │
│  Cartridge Loader ─── Auto-discovers data/cartridges/{level}/   │
│  Session Store ────── In-memory Map (ephemeral, no DB)          │
│  Concept Engine ───── DAG: UNLIT → BLOCKED → LIT               │
│  Orchestrator ─────── Classify → evaluate → route → validate    │
│  Tutor Brief ──────── Rebuilt per turn from live graph state    │
│  Guardrails ───────── Math, leakage, repetition, completion     │
└─────────────────────────┬───────────────────────────────────────┘
                          │ OpenAI-compatible API
                          ▼
┌─────────────────────────────────────────────────────────────────┐
│  Student default: local Ollama, manifest-selected model        │
│  Explicit profiles: DeepSeek or other configured cloud clients  │
│  Failure path: bounded cartridge response                        │
└─────────────────────────────────────────────────────────────────┘
```

---

## Key Design Decisions

| Decision | Rationale |
|---|---|
| **Single HTML file, no build step** | Opens in any browser — no Node.js or build tools needed for the frontend |
| **In-memory live sessions + transcript-free snapshots** | Live chat stays in memory; start, progress, resume and completion persist concept states and content-free insight events locally when enabled |
| **Cartridge JSON = problem source of truth** | Content, diagrams, concepts, validations, solutions, and fallback pedagogy remain auditable without scripting normal replies |
| **Auto-discover level directories** | Adding Sec 5 is just creating `data/cartridges/sec5/` and dropping JSON files |
| **Dynamic student-safe navigation** | The Activity Library groups safe cartridge metadata by discovered level and topic; it does not hardcode IDs, invent a course schema, or expose answer-bearing fields |
| **Isolated interaction planes** | Student controls, authenticated Tutor observation, and Developer/provider diagnostics remain separate even though the SPA hosts them |
| **Source-selected, server-governed delivery** | The local model selects eligible authored teaching; the server renders it unchanged, with bounded generation/recovery where supported. Deterministic graph updates and guards retain authority |
| **Multi-provider runtime** | Explicit tutor profiles support cloud providers for development comparison and controlled proof |
| **Server-owned evidence evaluation** | Authored evidence and shared validators govern every transition; model output cannot create mastery or pending evidence |

---

## Sessions

Live chat is **ephemeral** — transcript text lives in server memory and is lost when the server restarts. Local JSON insight snapshots preserve counters, concept states and content-free event metadata on start, progress, resume and completion. Resuming restores this recorded progress, not the old conversation or unrecorded reasoning. Unfinished sessions can therefore retain Tutor evidence without becoming a transcript archive.

- Each session is keyed by `sessionId + cartridgeId`
- Conversation history is capped at 30 messages (sliding window)
- Restarting a question resets the session instantly
- The browser keeps a per-activity session reference so the library can say **Start activity** or **Resume activity** truthfully; it does not infer a bank-wide completion record.
- After a student turn, **Change activity** requires confirmation and leaves that activity ready to resume.
- A completed or resumed-complete session returns the same contextual actions: **Choose another activity**, **Next in _topic_** when one exists, and an explicit **Explore _next level_** only at a catalog boundary.
- Session analytics are server-owned counters returned from `/api/start` and `/api/chat`; the browser renders them but does not derive learning health from local UI counters.
- Session insight snapshots, including unfinished work, are written to `data/session-insights/` by default, can be redirected with `MAESTRO_SESSION_INSIGHT_DIR`, and can be disabled with `MAESTRO_SESSION_INSIGHTS_ENABLED=false`.
- Tutor roster, topic rollups, and History are derived from those snapshots. Tutor pause and private notes are live session controls; private notes are prompt context, not student-visible chat text.

### Session Analytics

The analytics object tracks counters and content-free events: turns, productive/idle turns, modes, concept evidence, intervention/source identifiers and quality signals. It does not store student text. Snapshots preserve this recorded state for resume and Tutor View. Supplied support, observed difficulty and unavailable help are distinct; later support cannot retroactively discredit earlier evidence. Unavailable help remains an unresolved MAESTRO limitation, not proof of student weakness. Source identifiers and event turns survive the snapshot privacy filter; legacy snapshots lacking these identifiers cannot recover them retrospectively.

---

## The Circuit Breaker

Provider failures never bypass the tutoring contract. When the selected tutor LLM is unavailable or a generated reply cannot pass repair and validation, the orchestrator emits a bounded cartridge response with `mode: local-fallback` and `pedagogy_source: cartridge`. Explicit production profiles can instead reject startup or turn handling when their required provider is unavailable.

Cloud providers retain per-provider failure counters. Switching provider via the UI or `POST /api/provider` resets the selected provider's counter. The student-plane default remains the local tutor profile unless a valid request header explicitly selects another profile.

---

## Student View vs Tutor View

`public/index.html` hosts distinct navigation and interaction planes in the same SPA:

| Plane | Audience | APIs | What it shows |
|---|---|---|---|
| **Activity Library** | Student | Safe cartridge index (`/api/cartridges`) plus browser-local session references | Dynamically discovered Level → Topic → Activity choices and truthful Start/Resume actions |
| **Student View** | Student | Unauthenticated student routes (`/api/start`, `/api/chat`, `/api/cartridge/:id`, etc.) | Problem, diagram, Socratic chat, breadcrumb, progress chip, and persistent **Change activity** |
| **Tutor View** | Authenticated human tutor / coach | Tutor-authenticated routes (see `docs/technical/api.md`) | Observation-only Lens, live analytics, concept focus, intervention strip, roster, history, topic rollups, pause/note controls |
| **Developer diagnostics** | Maintainer | Explicit development/provider controls | Provider and runtime diagnostics; never part of Student View |

Tutor-only endpoints require `MAESTRO_TUTOR_TOKEN` via header `X-Maestro-Tutor-Token` or query `?tutor_token=`. The token is set in `.env` or auto-generated on first boot. A local owner sees the **Student / Tutor** selector and **Review as tutor** only when that authentication is valid; choosing Tutor adds the partner password popup before the view changes. There is no permission-free role selector, and the popup does not replace API authorization. Tutor View observes the current session with its student composer and quick prompts disabled. `GET /api/cartridge/:id/tutor` returns a tutor-safe cartridge subset with final-answer concepts redacted.

Session analytics are server-owned in `lib/session-analytics.js`. The browser renders server analytics and hydrates the private Tutor plane through authenticated endpoints; it must not derive learning-health metrics from local UI counters. Unfinished and completed sessions can persist transcript-free insight snapshots for Tutor View history. Absent private Student-plane analytics is unknown, not evidence that a resumed session was empty.

MAESTRO navigation uses **levels**, **topics**, and authored **activities**. It does not model courses, enrollment, grades, or placement. Topic labels may be localized for navigation, but their source remains cartridge metadata rather than a second curriculum database.

---

## Frontend

A single `public/index.html` file. No framework and no frontend build step.

The browser serves KaTeX, Fraunces, and Manrope from `public/vendor/`; it does not require a presentation CDN at runtime. KaTeX's license is preserved at `public/vendor/katex/LICENSE.txt`, and the font licenses are preserved beside the font files. Local Ollama tutoring, server state, cartridge data, and presentation assets therefore remain local by default. Selecting a configured cloud tutor is still an explicit exception governed by that provider's terms.

**Student journey:**

```
Choose where to begin
Level → Topic → Activity
          ↓
Focused learning workspace
          ↓
Contextual completion choices
```

The library and learning workspace are responsive rather than a desktop-only three-column shell. Student navigation remains available without keeping the full catalog beside the problem. Tutor View may use a denser analytical layout, but it remains visually and behaviorally distinct from Student View.

On a fresh launch without an explicit activity, **Choose where to begin** is the primary screen; MAESTRO does not start an unseen default question behind it. Activity cards say **Start activity** when no saved session exists and **Resume activity** when one does. They do not infer or display a bank-wide completion state.

**Visual design**: Warm paper surfaces over a quiet sage field, Fraunces display type, Manrope interface type, terracotta (`#c4623a`), teal (`#146b62`), and brass (`#c79a2b`). Motion is brief and purposeful, and reduced-motion preferences must be respected.

**Element ownership:**

| Element | Audience | Notes |
|---|---|---|
| Level, topic, activity library | Student | Safe metadata only; dynamic and question-ID agnostic |
| Diagram, problem text, chat | Student | Core tutoring experience |
| Breadcrumb, progress, Change activity | Student | Keeps location and exit visible without exposing the full bank |
| Progress chip ("3 / 6 concepts") | Both | Visible during tutoring |
| MAESTRO Lens, notes, pause, history, reports | Tutor | Authenticated observation and support; not grades |
| Provider selector, mode chip | Developer | Infrastructure diagnostics |
| Full concept tracker | Tutor, Developer | Authenticated Tutor evidence review and explicit Developer diagnostics; students seeing the full DAG could game the system |

Student View never exposes provider controls, answer-bearing data, the full concept graph, Tutor analytics, or a permission-free Tutor switch.
