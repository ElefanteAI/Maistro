# MAESTRO — Complete Framework Documentation

**Version**: 6.0 (Schema V5.0)  
**Date**: 2026-03-17  
**Author**: MAESTRO Engineering Team  
**Status**: Production — 47 cartridges live (20 Sec 3, 27 Sec 4)

---

## Table of Contents

1. [What Is MAESTRO](#1-what-is-maestro)
2. [Architecture Overview](#2-architecture-overview)
3. [Cartridge System](#3-cartridge-system)
4. [Concept Engine](#4-concept-engine)
5. [Socratic Tutoring Approach](#5-socratic-tutoring-approach)
6. [LLM Integration](#6-llm-integration)
7. [Student Simulation Engine](#7-student-simulation-engine)
8. [Frontend (SPA)](#8-frontend-spa)
9. [API Reference](#9-api-reference)
10. [KPI Framework](#10-kpi-framework)
11. [Security & Privacy](#11-security--privacy)
12. [Cost Analysis](#12-cost-analysis)
13. [Known Limitations](#13-known-limitations)
14. [Content Governance](#14-content-governance)
15. [Deployment & Operations](#15-deployment--operations)

---

## 1. What Is MAESTRO

MAESTRO (**M**ath **A**ssistive **E**ngine for **S**ocratic **T**utoring and **R**easoning **O**rchestration) is a Socratic math tutoring system designed for Quebec secondary school students preparing for CST standardized exams.

### What It Does

1. **Presents** exam-quality math problems with visual diagrams
2. **Guides** students through problems using the Socratic method — asking questions, never giving answers directly
3. **Tracks** conceptual understanding via a dependency graph that lights up as the student demonstrates mastery
4. **Adapts** to student behavior — escalating hints for stuck students, redirecting misconceptions, maintaining engagement for disengaged students
5. **Prevents** answer leakage at every surface — diagrams, titles, tutor messages, metadata

### What It Does NOT Do

- It is **not** a calculator or homework solver
- It does **not** grade student work
- It does **not** store student data persistently (sessions are in-memory)
- It does **not** generate new math problems — all content comes from hand-crafted cartridges built from real exam questions

---

## 2. Architecture Overview

```
┌───────────────────────────────────────────────────────────────────────────┐
│                           BROWSER (SPA)                                  │
│  ┌──────────┐  ┌───────────────────────────┐  ┌─────────────────────┐   │
│  │ Question  │  │      Main Panel            │  │   Concept Tracker   │   │
│  │ Picker    │  │  ┌─────────────────┐       │  │                     │   │
│  │           │  │  │  Diagram (SVG)  │       │  │  ⬜ UNLIT           │   │
│  │ Sec 3 (20)│  │  └─────────────────┘       │  │  🔶 BLOCKED         │   │
│  │ Sec 4 (27)│  │  ┌─────────────────┐       │  │  ✅ LIT             │   │
│  │           │  │  │  Problem Text   │       │  │                     │   │
│  │           │  │  └─────────────────┘       │  │  Dependencies shown │   │
│  │           │  │  ┌─────────────────┐       │  │  live as student    │   │
│  │           │  │  │  Chat Window    │       │  │  progresses         │   │
│  │           │  │  │  (Tutor ↔ Stu.) │       │  │                     │   │
│  │           │  │  └─────────────────┘       │  │                     │   │
│  └──────────┘  └───────────────────────────┘  └─────────────────────┘   │
└──────────────────────────────┬────────────────────────────────────────────┘
                               │ HTTP (REST JSON)
                               ▼
┌───────────────────────────────────────────────────────────────────────────┐
│                         EXPRESS SERVER (server.js)                        │
│                                                                           │
│  Cartridge Loader ─── Auto-discovers data/cartridges/{sec3,sec4}/*.json  │
│  Session Store ────── In-memory Map (keyed sessionId:cartridgeId)         │
│  Concept Engine ───── DAG traversal: UNLIT → BLOCKED → LIT               │
│  System Prompt ────── Builds per-turn Socratic instructions for LLM      │
│  Concept Evaluator ── LLM-as-Judge (primary) / Keywords (fallback)       │
│  Local Fallback ───── Rule-based tutor when LLM is unavailable           │
│  Guardrails ─────── Anti-leakage pattern injection                       │
│                                                                           │
│  Providers:  xAI Grok (cloud)  |  Ollama (local)                        │
│              Switchable at runtime via /api/provider                      │
└──────────────────────────────┬────────────────────────────────────────────┘
                               │ OpenAI-compatible API
                               ▼
┌───────────────────────────────────────────────────────────────────────────┐
│                        LLM PROVIDER                                       │
│                                                                           │
│  Primary:   xAI Grok (grok-4-1-fast-reasoning)                          │
│  Fallback:  Ollama local (qwen3.5:9b or configured model)               │
│  Circuit:   Auto-disables Grok after 3 consecutive failures             │
└───────────────────────────────────────────────────────────────────────────┘
```

### Key Design Decisions

| Decision | Rationale |
|----------|-----------|
| Single HTML file (no build step) | Zero friction deployment; any static host works |
| In-memory sessions | No database dependency; privacy by design (nothing persists) |
| Cartridge JSON as source of truth | All content, diagrams, solutions, pedagogy in one auditable file |
| Auto-discover level directories | Adding sec5/ is just putting JSON files in a new folder |
| Dual LLM provider | Cloud for quality, local for offline/cost-free development |
| LLM-as-Judge concept evaluation | Semantic understanding prevents false positives/negatives from keyword matching |

---

## 3. Cartridge System

A **cartridge** is a self-contained JSON file that encodes everything needed to tutor a single exam question: the problem, the solution, the concept dependency graph, the diagram, pedagogical anchors, guardrails, and misconception handlers.

### 3.1 Schema (V5.0)

```json
{
  "cartridge_version": "5.0",
  "question_id": "s3q17",
  "question_type": "linear_relations",
  "question_title": "Renting a School Bus (S3 Q17)",
  "problem_text": "Full exam question verbatim...",
  "strategy_overview": "Brief solving approach for the LLM's reference",
  "final_answer": "Option 2 ($24/person vs $36.80/person)",
  "solution_path": [
    "Step 1: Find slope...",
    "Step 2: Find y-intercept...",
    "..."
  ],
  "global_config": { "units": "$", "locale": "quebec" },
  "conversation_anchors": {
    "intro_hook": "Welcome! Here is the problem...",
    "novice_scaffold": { "opening": "...", "first_question": "...", "options": "..." },
    "engagement_response": { "empathy": "...", "why_it_matters": "...", "choices": ["..."] },
    "clarification_responses": { "topic_key": "Quick definition..." }
  },
  "diagram": { "type": "crafted_svg", "svg": "<svg ...>", "description": "..." },
  "guardrails": { "leakage_patterns": ["option 2", "$24", "$36.80"] },
  "final_reflection": ["Why is Option 1 linear?", "What if 50 people?"],
  "concept_order": ["understands_goal", "finds_option1_rule", "..."],
  "concepts": {
    "understands_goal": {
      "description": "understands we need to find cost per person and compare",
      "evidence_keywords": ["compare", "cost per person", "cheaper"],
      "depends_on": [],
      "formula_explanation": "We need to find the rule for each option...",
      "misconceptions": { "wrong_idea": "correction response" }
    }
  },
  "concept_tag": "Relations and functions",
  "study_tip": "Check both patterns: constant rate of change and constant product.",
  "diagram_visible": true
}
```

### 3.2 Cartridge Generation Workflow

Cartridges are **not auto-generated**. Each one is hand-crafted from real exam materials:

```
Source Materials                    Cartridge Construction Process
─────────────────                  ──────────────────────────────
1. Exam booklet (.docx/PDF)  ───→  Extract problem_text verbatim
2. Official solutions (.docx) ──→  Build solution_path step by step
3. Source diagram (image)    ───→  Trace to SVG (HALT-INVENTORY-BUILD-VERIFY)
4. Pedagogical analysis      ───→  Identify concepts, dependencies, misconceptions
5. Answer key               ───→  Set final_answer, guardrails, leakage_patterns
```

**Critical rules for cartridge creation:**
- MC options are **copied verbatim** from the source — never generated, paraphrased, or "improved"
- Question structure is **preserved exactly** — "Which statement is true?" stays as-is, never converted to "What is X?"
- Distractors carry **pedagogical weight** — each wrong answer catches a specific misconception
- One wrong number cascades everywhere — grep the entire cartridge when fixing content errors

### 3.3 Diagram Types

| Type | Field | Served As | Usage |
|------|-------|-----------|-------|
| Crafted SVG | `diagram.svg` (inline string) | Embedded in API response | Most questions — hand-traced from source |
| Source Image | `diagram.image_file` | `/images/{filename}` (static file) | Questions with complex figures extracted from .docx |
| Text Fallback | Auto-generated | Inline SVG | Only when no diagram is provided (auto-built from title + problem text) |

SVG design standards: warm paper background (`#faf8f4`), Georgia serif font, primary red (`#b64828`), secondary teal (`#1a6b62`), gold accent (`#d2a73b`). Canvas utilization must be ≥40%.

### 3.4 Current Inventory

| Level | Count | Question IDs | Types |
|-------|-------|-------------|-------|
| Secondary 3 | 20 | s3q01–s3q20 | statistics, algebra, geometry, linear_relations |
| Secondary 4 | 27 | q01–q27 | algebra, geometry, trigonometry, statistics, linear_relations, composite, probability |
| **Total** | **47** | | |

Concept graph: 280 total concepts, 467 total solution steps. Average 6 concepts and 10 steps per question. Hardest: Q18 (11 concepts, 23 steps — 4-phase triangle area comparison).

---

## 4. Concept Engine

The concept engine is the **core pedagogical mechanism** of MAESTRO. It tracks what the student has demonstrated understanding of, gates what the tutor reveals, and determines when the problem is solved.

### 4.1 Concept States (Finite State Machine)

```
UNLIT ──── (prerequisites become LIT) ────→ BLOCKED ──── (student demonstrates) ────→ LIT
  │                                            │
  │  Cannot be worked on yet.                  │  Ready for the student to work on.
  │  Dependencies not met.                     │  Tutor focuses questions here.
  │                                            │
  └────────────────────────────────────────────┘
```

- **UNLIT**: Prerequisites not yet met. Invisible to the tutor's active guidance.
- **BLOCKED**: All dependencies are LIT. This is the **active frontier** — the tutor guides the student toward these concepts.
- **LIT**: Student has demonstrated understanding. Unlocks downstream concepts.

### 4.2 Dependency Graph (DAG)

Concepts form a **directed acyclic graph**. Every cartridge starts with `understands_goal` (no dependencies) and ends with `identifies_answer` or `compares_and_concludes` (depends on all prior concepts).

Example dependency chain (s3q17 — Bus Rental):
```
understands_goal ─┬─→ finds_option1_rule → computes_option1_cost ─┬─→ compares_and_concludes
                  └─→ finds_option2_rule → computes_option2_cost ─┘
```

The student can work on Option 1 and Option 2 in **any order** — the graph supports parallel branches.

### 4.3 Concept Evaluation — LLM-as-Judge (Primary)

**Problem solved in V6.1**: The original system used keyword string matching to determine concept mastery. This caused:
- **False positives**: "Is it inverse?" (a question) matched keyword "inverse" → concept lit without understanding
- **False negatives**: Student explains perfectly but uses different words → no keyword hit → stays BLOCKED
- **Negation blindness**: "I don't think it's 24" matched "24" → concept lit despite disagreement

**V6.1 solution**: The LLM evaluates each BLOCKED concept semantically as part of its tutoring response. The system prompt instructs:

```
For EACH concept in BLOCKED state, judge whether the student's LATEST message
demonstrates understanding.

Rules:
- A question ("is it inverse?") is NOT evidence
- A negation ("I don't think it's 24") is NOT evidence
- Paraphrasing counts — exact keywords not required
- Partial understanding with correct reasoning counts
- Copying the tutor's words back without reasoning does NOT count
```

The LLM appends a structured evaluation block:
```
concept_id: YES | reason: student computed slope=12 and stated it
concept_id: NO  | reason: student asked about it but didn't demonstrate
```

The server **parses** this block, advances concepts based on semantic judgment, and **strips** the eval block before sending the response to the student.

**Fallback**: When the LLM is unavailable (offline, API failure, circuit breaker tripped), the system falls back to keyword matching + regex validation — the V6.0 mechanism — ensuring the system always functions.

### 4.4 Cascade Logic

When a concept is lit, the engine immediately checks all UNLIT concepts to see if their dependencies are now fully met. If so, they transition to BLOCKED. This cascade repeats until no more transitions are possible.

A rich student message that addresses multiple concepts can light them all in a single turn, with cascading unlocks propagating through the graph.

---

## 5. Socratic Tutoring Approach

### 5.1 Core Principles

MAESTRO implements a strict Socratic method:

1. **Never give answers directly** — guide the student to discover them
2. **One question at a time** — wait for the student's response before advancing
3. **Graduated hint escalation** — rephrase → sub-example → partial reveal → walk-through
4. **Information timing** — correct math delivered too early is still a bad output
5. **Encourage, don't condescend** — "it's easy" is forbidden; "let's take it step by step" is preferred

### 5.2 Conversation Flow

```
Session Start
    │
    ▼
INTRO HOOK ── Warm welcome, topic mention, one guiding question
    │          Never restates the problem. Never names the answer.
    ▼
GUIDED EXPLORATION ── Loop:
    │  1. Tutor asks about the next BLOCKED concept
    │  2. Student responds
    │  3. LLM evaluates → concept LIT or stays BLOCKED
    │  4. If stuck: escalate hints (Level 1 → Level 2 → Level 3)
    │  5. If misconception detected: targeted correction
    │  6. If disengaged: empathy + real-world connection + choices
    │
    ▼
ALL CONCEPTS LIT
    │
    ▼
CELEBRATION + REFLECTION ── Congratulations, final answer revealed,
                            2-3 extension questions for deeper thinking
```

### 5.3 Stuck Detection & Hint Escalation

The system detects when students are stuck via keyword analysis ("idk", "stuck", "help", "no idea", "confused") and escalates:

| Level | Trigger | Response Strategy |
|-------|---------|-------------------|
| **1** | First "stuck" signal | Gentle redirect: "Let's step by step → here's the concept → try it" |
| **2** | Second stuck on same concept | Novice scaffold: simplified first question with options |
| **3** | Third+ stuck on same concept | Direct formula walkthrough with guided completion |

### 5.4 Misconception Handling

Each concept node can define `misconceptions` — known wrong answers paired with targeted corrections:

```json
"misconceptions": {
  "mode confusion": "Remember: the mode is the most frequent value, not the middle one. The middle value is the median.",
  "mean equals median": "The mean and median are different measures — try computing both separately."
}
```

When the student's message matches a misconception pattern, the tutor delivers the targeted correction instead of a generic response.

### 5.5 Disengagement Recovery

Each cartridge includes an `engagement_response` with:
- **Empathy**: Validate the student's frustration
- **Why it matters**: Real-world connection to the math concept
- **Choices**: Skip / Try one more thing / Just give me the answer

This prevents losing the student entirely when they say "this is boring" or "just tell me the answer."

### 5.6 Guardrails — Anti-Leakage

Every cartridge defines **leakage patterns** — phrases that would spoil the answer if the tutor said them. These are injected into the system prompt as forbidden phrases:

```
GUARDRAILS — NEVER say these phrases directly:
  - "option 2"
  - "$24"
  - "$36.80"
  - "920 divided by 25"
Guide the student to discover these ideas themselves.
```

The guardrail system extends to all surfaces:

| Surface | What's Allowed | What's Forbidden |
|---------|---------------|-----------------|
| Problem panel | Source text verbatim | Tips, coaching, inferred summaries |
| Diagram | Structural visual info only | Formulas, answer values, worked hints |
| Title/labels | Neutral identification | Method names that collapse the problem |
| Tutor opening | Orientation + one question | Restating the problem, naming the answer |

---

## 6. LLM Integration

### 6.1 Provider Architecture

MAESTRO supports two LLM providers, switchable at runtime:

| Provider | Model | Use Case | Cost |
|----------|-------|----------|------|
| **xAI Grok** | `grok-4-1-fast-reasoning` | Primary — production tutoring | ~$0.002–0.005/turn |
| **Ollama** | `qwen3.5:9b` (configurable) | Local development, offline mode | Free (local compute) |

A **circuit breaker** auto-disables Grok after 3 consecutive API failures and falls back to local responses until manually re-enabled.

### 6.2 System Prompt Construction

Every tutoring turn sends a fresh system prompt to the LLM containing:

1. **Role definition** — Socratic tutor rules, tone guidelines
2. **Problem context** — question type, topic, full problem text
3. **Teaching tip** — pedagogical hint to paraphrase (never quote verbatim)
4. **Strategy & solution path** — for the tutor's reference only (never reveal directly)
5. **Concept state map** — UNLIT/BLOCKED/LIT status for every concept
6. **Guardrails** — phrases the tutor must never say
7. **Misconception handlers** — known wrong answers and corrections
8. **Formula hints** — detailed math walkthroughs for stuck students
9. **Final answer** — revealed only after ALL concepts are LIT
10. **Reflection questions** — asked after completion
11. **Concept evaluation instructions** — LLM-as-Judge protocol (V6.1)

The prompt is rebuilt **every turn** with the latest concept states, ensuring the LLM always knows what the student has and hasn't mastered.

### 6.3 Temperature & Token Settings

| Endpoint | Temperature | Max Tokens | Purpose |
|----------|-------------|------------|---------|
| `/api/chat` | 0.4 | 1,500 | Tutoring responses — lower temp for consistency |
| `/api/start` | 0.6 | 300 | Opening messages — slightly higher for natural variation |
| Student simulator | 0.8 | 200 | Student responses — high temp for realistic variability |

### 6.4 Local Fallback (`buildLocalTutorReply`)

When no LLM is available, the server provides rule-based responses using:
- Misconception matching (string comparison against known wrong answers)
- Clarification matching (topic-based lookup)
- Stuck detection with graduated hint escalation
- Disengagement recovery with empathy + choices
- Default: acknowledge progress and guide to next BLOCKED concept

This ensures the system is **always functional**, even without internet access.

### 6.5 Thinking Token Cleanup

Some models (e.g., Qwen3) emit `<think>...</think>` blocks. The server strips these before processing:
```js
response.replace(/<think>[\s\S]*?<\/think>\s*/g, '').trim()
```

---

## 7. Student Simulation Engine

### 7.1 Purpose

The student simulation engine (`student-engine/`) is an automated testing system that plays the role of different student archetypes against MAESTRO's tutor. It validates that the tutoring system works end-to-end: opening hooks, concept progression, hint escalation, misconception handling, and completion.

### 7.2 Architecture

```
Student Engine                          MAESTRO Server
─────────────────                       ──────────────
1. Load persona config
2. Call /api/start (get intro)     ──→  Start session, send intro_hook
3. Generate student response       ←──  LLM plays as student persona
4. Call /api/chat (send response)  ──→  Evaluate concepts, generate tutor reply
5. Parse concept states
6. Loop until all_lit or max_turns
7. Save results to JSON
```

### 7.3 Personas

Three psychologically distinct student archetypes, each with calibrated behavioral parameters:

| Persona | Name | Effort | Accuracy | Attention | Personality |
|---------|------|--------|----------|-----------|-------------|
| **Lazy** | Malik | 0.20 | 0.45 | 5 turns | Disengaged, minimal effort, terse ("idk", "ok", "whatever"). Not unintelligent — just checked out. Occasionally surprises with correct intuition. |
| **Challenger** | Yasmine | 0.70 | 0.65 | 12 turns | Smart, oppositional, questions everything. Tries alternative approaches. Gets excited when deep understanding clicks ("OHHH wait, that's cool"). |
| **Normal** | Thomas | 0.55 | 0.50 | 15 turns | Average motivation, cooperative, lacks confidence. Second-guesses correct answers. Makes classic student mistakes. Learns genuinely. |

Each persona has:
- **System prompt**: Full character description for the LLM to role-play
- **Trait parameters**: `effort_level`, `frustration_threshold`, `curiosity`, `accuracy_base`, `verbosity`, `attention_span`
- **Behavior templates**: Opening reactions, stuck responses, disengaged phrases, micro-success moments, wrong attempt patterns
- **Dynamic modifiers**: Frustration increases over time, attention drifts for low-span personas, careless errors injected probabilistically

### 7.4 Simulation Mechanics

- **Error injection**: Based on `accuracy_base`, the student LLM is instructed to make realistic mistakes (concept confusion, arithmetic slips, skipped steps)
- **Attention drift**: When `turnNumber > attention_span` and `random > effort_level`, student gives short/disengaged answers
- **Stale detection**: If no concept advances for 6 consecutive turns, simulation ends (prevents infinite loops)
- **Conversation windowing**: History capped at 20 messages (last 20) to keep LLM context manageable
- **Parallel batching**: `--concurrency N` runs N simulations concurrently. Each individual conversation remains sequential (turn N waits for turn N-1), but independent persona×question pairs run in parallel. Default: 1 (sequential). Recommended: 5–10 for cloud APIs.

### 7.5 CLI Usage

```bash
# Single persona, single question
node student-engine/run.js -p normal -q s3q17 -t 20 --save

# All personas against one question
node student-engine/run.js -p all -q s3q07 --save

# Batch: all personas × all Sec 3 questions (sequential)
node student-engine/run.js --batch sec3 --save

# Parallel batch: 8 simulations at once
node student-engine/run.js --batch sec3 --save --quiet -c 8

# With local model
node student-engine/run.js -p lazy -q s3q01 --provider ollama
```

Results saved to `student-engine/results/` as timestamped JSON with full conversation logs.

---

## 8. Frontend (SPA)

A single `index.html` file (zero build tools, zero frontend dependencies). Three-column grid: `320px | flex | 320px`.

The UI serves **two audiences simultaneously** during development: the developer/tutor expert who needs to test and debug the system, and the student who needs a clean learning interface. Sections are classified below by their intended audience and whether they should be hideable in a student-facing deployment.

### 8.1 Column 1 — Question Bank (Left Sidebar) `DEVELOPER ONLY · HIDEABLE`

**Purpose**: Browse and select which cartridge to load. A content navigation tool for testing all 47 questions.

| Element | What it does |
|---------|-------------|
| Level tabs (Sec 3 / Sec 4) | Filters the question list by curriculum level |
| Cartridge count ("20 cartridges") | Shows how many questions exist at that level |
| Question buttons | Each shows `ID · Title`, `type · N concepts`. Clicking loads that cartridge into all other panels |
| Active/Loaded legend | Red swatch = currently selected, teal = previously loaded |

**Student context**: A student should receive ONE question assigned by their teacher — not a browsable menu of the entire question bank. This sidebar exists so the developer can jump between cartridges during testing.

### 8.2 Column 2 — Main Panel (Center) `MIXED`

Four stacked cards, top to bottom:

#### Card 1: Hero Banner `MIXED — developer-heavy`

| Element | Audience | Purpose |
|---------|----------|---------|
| "MAESTRO" eyebrow + tagline | Both | Branding — "Playable Socratic tutor for Quebec secondary math" |
| Subtitle (e.g., "S3Q17 · linear_relations") | Developer | Shows active cartridge ID and `question_type` — meaningless to a student |
| Provider selector dropdown (xAI Grok / Ollama) | **Developer only** | Switches the LLM backend at runtime. A student must never see or touch this. |
| Mode chip ("Mode: Grok (grok-4-1-fast-reasoning)") | **Developer only** | Shows which model is responding. Infrastructure diagnostics. |
| Server chip ("Server: 47 cartridges") | **Developer only** | Confirms backend health and cartridge load count. |
| Progress chip ("Progress: 3 / 6") | **Both** | Concept lit count vs total — the only chip meaningful to students. |

**Hideable elements**: Provider selector, Mode chip, Server chip, subtitle cartridge ID. Only the progress chip and branding belong in a student view.

#### Card 2: Diagram `STUDENT`

**Purpose**: Display the visual asset for the current problem — the geometric figure, graph, table, or statistical chart the student needs while solving.

| Element | Purpose |
|---------|---------|
| "Diagram" eyebrow | Section label |
| Title | Shows question ID (e.g., "S3Q17") as a neutral identifier — never reveals the answer |
| Caption | "Visual representation for the current problem" |
| Diagram stage | Renders inline SVG or referenced image (`/images/{file}`) in a warm paper container with dashed border |

**Critical rule**: The diagram shows **setup only** — never computed values, formulas, solution steps, or answer hints. This is the student's reference material, equivalent to the printed exam booklet's figure. Hidden entirely when `diagram_visible: false` in the cartridge.

#### Card 3: Problem `STUDENT`

**Purpose**: Display the verbatim exam question text, exactly as it appears in the source exam booklet.

| Element | Purpose |
|---------|---------|
| Topic badge (e.g., "RELATIONS AND FUNCTIONS") | Optional `concept_tag` — orientation for the student, not a hint |
| "Prompt" heading | Section label |
| Problem text (`<div class="problem-copy">`) | The full question, whitespace-preserved (`white-space: pre-wrap`), 16px serif |
| Study tip zone | Currently hidden in-panel — study tips are delivered as gold tip bubbles in the Conversation card instead |

**Critical rule**: This card is **read-only source material**. No coaching, no tips, no "helpful" rewording. The text must match the exam source verbatim.

#### Card 4: Conversation `STUDENT — primary interaction surface`

**Purpose**: The Socratic tutoring dialogue. This is where all learning happens.

| Element | Purpose |
|---------|---------|
| Chat log (scrollable, max-height 480px) | Message history — tutor messages (teal bg), student messages (red bg), tip bubbles (gold bg) |
| Tip bubbles | Gold messages delivered at session start: concept tag, study tip, formulas. Also: celebration on full mastery. |
| Thinking indicators | "⏳ Starting session..." / "⏳ Thinking..." — shown during LLM calls, removed on response |
| Textarea | Student types their response. Enter sends, Shift+Enter for newline. |
| Send button (red gradient) | Submit message to `/api/chat` |
| Restart button (teal gradient) | Reset session (new `session_id`), reload same cartridge from scratch |
| Muted note | "If no real xAI key is configured..." — developer context, should be hidden for students |

**Message rendering**: Text is HTML-escaped, then `**bold**` converted to `<strong>`, numbered lists formatted, newlines to `<br>`. No raw HTML injection.

### 8.3 Column 3 — Concept Engine (Right Sidebar) `DEVELOPER ONLY · HIDEABLE`

**Purpose**: Live visualization of the concept DAG state machine. Shows every concept node's current state in real time as the conversation progresses.

| Element | Purpose |
|---------|---------|
| "Concept Engine" eyebrow + "Live mastery map" heading | Section identification |
| Legend | Color key: UNLIT (grey `#b7b5af`), BLOCKED (gold `#d2a73b`), LIT (teal `#1a6b62`) |
| Concept cards (one per concept in `concept_order`) | Each shows: concept ID (bold), description, current state label |

**Why developer-only**: Students don't need to see the internal concept graph. Knowing "finds_option1_rule is BLOCKED" is meaningless to them and could distort learning (gaming the system to light specific nodes). A developer uses this to:
- Verify LLM-as-Judge is advancing concepts correctly
- Spot stuck concepts that never light
- Watch cascade unlocks propagate in real time
- Debug false positives / false negatives

### 8.4 Audience Separation Summary

| Section | Developer | Student | Should Be Hideable |
|---------|-----------|---------|-------------------|
| **Question Bank** (left sidebar) | Navigate all 47 cartridges | Not needed — student gets assigned question | **Yes** |
| **Provider selector** | Switch Grok ↔ Ollama | Never | **Yes** |
| **Mode chip** | See active model | Never | **Yes** |
| **Server chip** | Confirm health | Never | **Yes** |
| **Progress chip** | Track concept advancement | See own progress | No |
| **Diagram** | Verify SVG fidelity | Reference material for solving | No |
| **Problem** | Verify verbatim source text | Read the question | No |
| **Conversation** | Test tutoring flow end-to-end | Primary interaction surface | No |
| **Concept Engine** (right sidebar) | Watch DAG state machine live | Not needed — could game system | **Yes** |

**The student-facing surface is**: Progress chip + Diagram + Problem + Conversation. Everything else is developer instrumentation that should collapse behind a toggle or be removed in student-facing deployment.

### 8.5 Design Language

Warm academic aesthetic with Georgia serif typography:
- Background: Subtle radial gradients (red top-left, teal top-right) over warm paper (`#f3efe6`)
- Panels: Frosted glass with `backdrop-filter: blur(10px)`, sepia shadows (`rgba(42, 32, 20, 0.14)`)
- Colors: Accent red (`#b64828`), teal (`#1a6b62`), gold (`#d2a73b`), muted sage (`#5a6660`)
- Radius: 24px panels, 18px inner elements, 999px pills/chips
- Message bubbles: red-tinted (student), teal-tinted (tutor), gold-tinted (tips/celebrations)

### 8.6 Responsive Design

- < 1180px: Single column layout, sidebars lose `position: sticky`
- < 760px: Full-width cards, stacked composer (textarea above buttons)

---

## 9. API Reference

Base URL: `http://localhost:3001`

### `GET /api/health`
Returns server status.
```json
{
  "ok": true,
  "cartridges_loaded": 47,
  "grok_configured": true,
  "provider": "xai",
  "model": "grok-4-1-fast-reasoning",
  "llm_available": true
}
```

### `GET /api/cartridges?level={sec3|sec4}`
Lists available cartridges. Optional `level` filter.
```json
[
  { "id": "s3q01", "title": "Statistical Distribution", "type": "statistics", "level": "sec3", "concepts": 6 },
  ...
]
```

### `GET /api/cartridge/:id`
Returns a **safe subset** of a cartridge (no solution, no answer, no guardrails). Used by the browser.
```json
{
  "question_id": "s3q17",
  "question_title": "Renting a School Bus (S3 Q17)",
  "problem_text": "...",
  "diagram": { "type": "crafted_svg", "svg": "..." },
  "concept_order": ["understands_goal", "..."],
  "concepts": { "understands_goal": { "description": "..." } }
}
```

**Security note**: `evidence_keywords`, `formula_explanation`, `misconceptions`, `solution_path`, `final_answer`, and `guardrails` are **never sent to the browser**. Only `description` is exposed per concept.

### `POST /api/start`
Starts a new tutoring session. Resets any existing session.
```json
// Request
{ "cartridge_id": "s3q17", "session_id": "session-123" }

// Response
{
  "response": "Welcome! Here is the problem...",
  "concept_states": { "understands_goal": "BLOCKED", ... },
  "lit_count": 0,
  "total_concepts": 6,
  "diagram": { ... },
  "problem_text": "..."
}
```

### `POST /api/chat`
Sends a student message and receives a tutor response.
```json
// Request
{ "cartridge_id": "s3q17", "message": "The slope is 12 dollars per km", "session_id": "session-123" }

// Response
{
  "response": "Exactly right! Now to build the full rule...",
  "concept_states": { "understands_goal": "LIT", "finds_option1_rule": "LIT", ... },
  "lit_count": 2,
  "total_concepts": 6,
  "all_lit": false,
  "mode": "grok"
}
```

### `POST /api/reset/:id?session_id={sid}`
Deletes a session. Returns `{ "ok": true }`.

### `GET /api/provider` and `POST /api/provider`
Get or switch the active LLM provider (`"xai"` or `"ollama"`).

---

## 10. KPI Framework

### 10.1 Per-Session KPIs (Measurable Today)

These KPIs are extracted from student simulation results and live sessions:

| KPI | Formula | Target | What It Measures |
|-----|---------|--------|-----------------|
| **Completion Rate** | `lit_count / total_concepts × 100` | ≥ 85% | Did the student master the problem? |
| **Turns to Completion** | Total student turns when `all_lit = true` | ≤ 2× concept count | Efficiency of the Socratic guidance |
| **Concepts per Turn** | `concepts_lit / turns_used` | ≥ 0.4 | How much learning happens per interaction |
| **Stale Turn Ratio** | `turns_without_progress / total_turns` | ≤ 30% | Is the tutor getting stuck in loops? |
| **First-Attempt Success** | Concepts lit on first relevant student message | Track per concept | Which concepts are well-scaffolded? |
| **Hint Escalation Depth** | Average stuck_level reached per concept | ≤ 1.5 | Is the tutor escalating too aggressively? |
| **Misconception Detection Rate** | Misconceptions caught and corrected / total misconceptions exhibited | ≥ 80% | Does the tutor catch student errors? |
| **Mode Distribution** | `grok` vs `local-fallback` turns ratio | ≥ 95% grok | System health — are we hitting the LLM? |

### 10.2 Per-Persona KPIs (Student Simulation)

Comparing tutoring effectiveness across student archetypes reveals pedagogical weaknesses:

| KPI | Lazy (Malik) | Challenger (Yasmine) | Normal (Thomas) | Interpretation |
|-----|-------------|---------------------|-----------------|----------------|
| Completion Rate | Expected lower | Expected high | Expected moderate | If Lazy finishes 0% → scaffolding is too complex |
| Turns to Complete | Expected higher | Expected lower | Baseline | If Challenger takes MORE turns → tutor is talking down |
| Stale Turns | Expected higher | Expected lower | Baseline | If Normal has high stale → concept keywords too narrow |
| Disengagement Count | Expected higher | Expected lower | Near zero | If Lazy never disengages → personas need tuning |

### 10.3 Per-Cartridge KPIs (Content Quality)

| KPI | Formula | Red Flag |
|-----|---------|----------|
| **Always-LIT concepts** | Concepts that light in the first turn across all personas | Too-easy keywords (e.g., matching letter "a") |
| **Never-LIT concepts** | Concepts that never light across all personas | Missing evidence pathways |
| **Bottleneck concepts** | Concepts where ≥2 personas get stuck for ≥3 turns | Insufficient hint escalation |
| **Leakage incidents** | Tutor messages that contain guardrail patterns | Prompt engineering failures |
| **Answer-before-LIT** | Student states final answer before last concept lit | Concept graph too permissive |

### 10.4 System-Level KPIs

| KPI | Method | Target |
|-----|--------|--------|
| **LLM Latency** | Time from chat request to response | < 5s p95 |
| **Eval Block Reliability** | % of LLM responses that include parseable concept_eval | ≥ 90% |
| **Keyword Fallback Rate** | % of turns using keyword matching instead of LLM-as-Judge | ≤ 10% |
| **Session Abandonment** | Sessions started but not completed (no all_lit) | Track trend |
| **Token Efficiency** | Average tokens per tutoring turn | Track for cost |

### 10.5 Measuring Against Teaching Approach

The `/Documentation/Sec 4 Math SO Solutions.md` defines the official solving methodology per question. KPI validation against this document:

1. **Solution path fidelity**: Does the tutor's guided path match the official solution steps?
2. **Method adherence**: Does the tutor use the same mathematical approach (e.g., sine law vs cosine law for Q6)?
3. **Step ordering**: Does the concept_order respect the pedagogical sequence in the solutions doc?
4. **Intermediate values**: Do the concepts track the same intermediate computations as the official solution?

---

## 11. Security & Privacy

### 11.1 Data Protection

| Aspect | Implementation |
|--------|---------------|
| **Student data** | Zero persistence. Sessions exist only in-memory and are lost on server restart. |
| **PII** | No student names, emails, or identifiers collected. Session IDs are client-generated timestamps. |
| **Answer security** | `/api/cartridge/:id` strips solutions, evidence keywords, formula explanations, misconceptions, and guardrails before sending to browser. |
| **API keys** | Stored in `.env` (gitignored). Never sent to browser. Never logged. |

### 11.2 Anti-Leakage Architecture

The #1 security concern in MAESTRO is **premature answer disclosure**. Multiple layers prevent this:

1. **API layer**: `GET /api/cartridge/:id` returns only `description` per concept — no evidence keywords, no formula hints, no solution path
2. **Prompt layer**: Guardrail patterns injected into every system prompt with "NEVER say these phrases"
3. **Diagram layer**: SVGs are audited to never contain answer values, computed coordinates, or worked solutions
4. **Title layer**: Neutral titles (e.g., "Two Linear Equations") instead of answer-revealing ones (e.g., "Perpendicular Lines")
5. **Tutor behavior**: System prompt forbids restating the problem, naming the correct answer, or specifying which formula to use

### 11.3 Infrastructure Security

| Aspect | Status |
|--------|--------|
| **CORS** | Enabled (open — suitable for local dev; restrict for production deployment) |
| **Input validation** | `cartridge_id` and `message` required on `/api/chat`; cartridge existence checked |
| **Rate limiting** | Not implemented (add for production) |
| **HTTPS** | Not included (handled by deployment platform/reverse proxy) |
| **Dependency security** | 4 dependencies (express, cors, dotenv, openai) — minimal attack surface |
| **Cache busting** | All responses include `no-store, no-cache` headers to prevent stale content |
| **LLM prompt injection** | Student messages go through the system prompt which constrains LLM behavior. The LLM-as-Judge eval block is parsed with strict regex — malformed blocks fall back to keyword matching. |

### 11.4 Recommendations for Production

- Add rate limiting (e.g., 60 requests/minute per IP)
- Restrict CORS to specific origins
- Deploy behind HTTPS reverse proxy
- Add request size limits for message field
- Consider content filtering on student input (profanity, off-topic)
- Add session expiry (e.g., 2 hours TTL)

---

## 12. Cost Analysis

### 12.1 Per-Interaction Costs (xAI Grok)

| Metric | Value | Notes |
|--------|-------|-------|
| **System prompt size** | ~1,500–2,500 tokens | Varies by cartridge complexity |
| **History context** | ~200–1,500 tokens | Grows with conversation, capped at 30 messages |
| **Student message** | ~20–100 tokens | Student responses are typically short |
| **LLM response** | ~150–400 tokens | Tutoring reply + concept eval block |
| **Total per turn** | ~2,000–4,500 tokens | Input + output |

At Grok's current pricing (~$0.001–0.003 per 1K tokens depending on tier):

| Scenario | Turns | Estimated Cost |
|----------|-------|---------------|
| Quick question (4 concepts) | ~5 turns | ~$0.01–0.02 |
| Medium question (6 concepts) | ~10 turns | ~$0.02–0.05 |
| Complex question (11 concepts) | ~20 turns | ~$0.04–0.10 |
| Full 47-question exam prep | ~400 turns | ~$0.80–2.00 |

### 12.2 Simulation Costs

Running the student simulation engine doubles the LLM cost (student LLM + tutor LLM):

| Scenario | Cost |
|----------|------|
| 1 persona × 1 question | ~$0.05–0.15 |
| 3 personas × 1 question | ~$0.15–0.45 |
| 3 personas × 47 questions | ~$7–21 |

### 12.3 Free Alternative

Using Ollama with a local model (e.g., `qwen3.5:9b`) costs $0 for inference. Trade-off: lower quality tutoring and less reliable concept evaluation. Suitable for development and testing.

---

## 13. Known Limitations

### 13.1 Technical Limitations

| Limitation | Impact | Mitigation |
|------------|--------|------------|
| **In-memory sessions** | All progress lost on server restart | Acceptable for tutoring (sessions are short). Add persistence for analytics. |
| **No authentication** | Anyone with server access can use all features | Add auth layer for multi-user deployment |
| **No student history** | Can't track progress across sessions | Add optional progress persistence |
| **Single-threaded** | One Node.js process handles all requests | Sufficient for single-classroom scale. Add clustering for larger deployments. |
| **No streaming** | Tutor responses arrive all at once | Add SSE/WebSocket streaming for better UX |
| **30-message history cap** | Long sessions lose early context | Acceptable — key context is in the system prompt (concept states), not conversation history |

### 13.2 Pedagogical Limitations

| Limitation | Impact | Mitigation |
|------------|--------|------------|
| **Fixed question bank** | Only 47 questions from two exam papers | Add more cartridges from other exam years |
| **No adaptive difficulty** | System doesn't select questions based on student level | Could add question recommendation based on completion patterns |
| **LLM-as-Judge reliability** | LLM may occasionally misjudge concept mastery | Keyword fallback catches most cases; human review via simulation |
| **No handwriting/drawing** | Students can't draw geometric constructions | Text-only interaction limits geometry problems |
| **Quebec-specific** | Content tied to Quebec CST curriculum and French mathematical notation | Cartridge system is generic — other curricula can use same framework |
| **Concept granularity** | Some concepts bundle too much (or too little) in one node | Requires per-cartridge pedagogical review |

### 13.3 Content Limitations

| Limitation | Impact | Mitigation |
|------------|--------|------------|
| **SVG fidelity** | Some diagrams are traced approximations of source images | HALT-INVENTORY-BUILD-VERIFY protocol (see SKILL.md §13) |
| **Distractor hallucination risk** | MC options can be fabricated if not sourced carefully | Mandatory source-first workflow + `validate_integrity.py` gate |
| **Question restructuring risk** | "Which statement is true?" can become "What is X?" destroying pedagogy | Content governance rules prohibit restructuring |

---

## 14. Content Governance

### 14.1 The Core Failure Mode

The main failure mode in MAESTRO is **not** syntax, rendering, or LLM behavior. It is **premature information disclosure across multiple surfaces**, often caused by:

1. One layer adds "helpful" explanation
2. Another layer assumes metadata is safe to display
3. A fallback path bypasses the stricter path
4. A maintenance script re-injects older wording

This is a **policy drift problem**, not a bug.

### 14.2 Design Rule

> **Optimize for information timing, not just correctness.**

Correct math delivered too early is still a bad output. A neutral label is better than an explanatory one. If a field can reach the UI, it is user-facing content.

### 14.3 Content Creation Rules

| Rule | Description |
|------|-------------|
| **Source-first** | Read the source exam document before creating any cartridge content |
| **MC options are sacred** | All four options must come from the source verbatim |
| **No restructuring** | "Which is true?" stays as "Which is true?" — never convert to "What is X?" |
| **Distractor pedagogy** | Each wrong answer tests a specific misconception — understand what, then write `misconceptions` |
| **One bad number cascades** | A wrong value in `problem_text` propagates to solution_path, concepts, guardrails, reflections |
| **Diagrams show setup, not solutions** | Never put computed values, formulas, or solving hints in diagrams |

### 14.4 Mandatory Audit on Every Edit

When editing any cartridge:

1. Run topology audit on source image (for geometry)
2. Regenerate SVG if applicable (HALT-INVENTORY-BUILD-VERIFY)
3. Check all ingress paths: JSON fields, SVG, prompts, fallback responses
4. Restart server
5. Verify live in browser (not just file content)
6. Update SKILL.md with new lesson if pattern repeats

---

## 15. Deployment & Operations

### 15.1 Environment Variables

```bash
# .env
XAI_API_KEY=xai-...        # xAI Grok API key
XAI_MODEL=grok-4-1-fast-reasoning
XAI_BASE_URL=https://api.x.ai/v1

OLLAMA_BASE_URL=http://127.0.0.1:11434   # Local Ollama instance
OLLAMA_MODEL=qwen3.5:9b

DEFAULT_PROVIDER=xai        # 'xai' | 'ollama'
PORT=3001
```

### 15.2 Running

```bash
npm install          # Install 4 dependencies
npm start            # Start server on PORT (default 3001)
npm run dev          # Start with --watch for hot reload
```

Open `http://localhost:3001` in browser.

### 15.3 Adding New Content

To add a new level (e.g., Secondary 5):

1. Create `data/cartridges/sec5/` directory
2. Add cartridge JSON files following V5.0 schema
3. Restart server — auto-discovered
4. Add a level tab button in `index.html` (optional — UI enhancement)

To add a new question to an existing level:

1. Create `data/cartridges/{level}/q##_descriptive_name.json`
2. Follow source-first workflow (§14.3)
3. Restart server

### 15.4 File Summary

| File | Lines | Purpose |
|------|-------|---------|
| `server.js` | ~680 | Express backend — all tutoring logic |
| `public/index.html` | ~840 | Frontend SPA — UI, API calls, rendering |
| `student-engine/simulator.js` | ~370 | Student simulation engine |
| `student-engine/personas.js` | ~280 | Three student persona definitions |
| `student-engine/run.js` | ~160 | CLI runner for simulations |
| `SKILL.md` | ~630 | Build rules, cartridge schema, agent instructions |
| `STATUS.md` | ~290 | Project status, cartridge inventory, validation |
| `MAESTRO.md` | This file | Complete framework documentation |
| `package.json` | ~15 | npm config, 4 dependencies |

### 15.5 Dependencies

| Package | Version | Purpose |
|---------|---------|---------|
| `express` | ^4.21.2 | HTTP server framework |
| `cors` | ^2.8.5 | Cross-origin resource sharing |
| `dotenv` | ^16.4.7 | Environment variable loading |
| `openai` | ^4.78.1 | OpenAI-compatible API client (used for both xAI and Ollama) |

Zero frontend dependencies. Zero build tools. Zero database.

---

## Appendix A: Concept Evaluation — Before and After

### The Problem (V6.0 — Keyword Matching)

```
Student: "Is it inverse variation?"
System:  keyword "inverse" matched → concept LIT ✓ (FALSE POSITIVE)

Student: "I don't think the answer is 24"
System:  keyword "24" matched → concept LIT ✓ (FALSE POSITIVE)

Student: "The rate of change is 12 dollars for every kilometer"
System:  no keyword "slope 12" or "y = 12x + 200" → stays BLOCKED (FALSE NEGATIVE)
```

### The Fix (V6.1 — LLM-as-Judge)

```
Student: "Is it inverse variation?"
LLM:     NO | reason: student asked about inverse but didn't demonstrate understanding
Result:  stays BLOCKED ✓

Student: "I don't think the answer is 24"
LLM:     NO | reason: student negated the value, expressed doubt not understanding
Result:  stays BLOCKED ✓

Student: "The rate of change is 12 dollars for every kilometer"
LLM:     YES | reason: student identified the constant rate of change as 12, demonstrating linear relationship
Result:  LIT ✓
```

### Fallback Guarantee

When the LLM is unavailable or fails to produce a parseable `concept_eval` block, the system falls back to V6.0 keyword matching. This means:
- System **always functions** (offline, API down, rate limited)
- Keyword matching covers ~80% of cases adequately
- LLM-as-Judge covers the remaining 20% where nuance matters
- Zero downtime from the upgrade
