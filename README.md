# MAESTRO

**Math Assistive Engine for Socratic Tutoring and Reasoning Orchestration**

MAESTRO is a Socratic math tutoring system for Quebec secondary school students preparing for CST standardized exams. It presents real exam problems, guides students to discover solutions through questioning (never giving answers directly), and tracks conceptual understanding via a live dependency graph.

**47 cartridges** · **280 concepts** · **467 solution steps** · **Sec 3 + Sec 4 CST**

---

## Quick Start

```bash
# 1. Clone
git clone https://github.com/ElefanteAI/Maistro.git
cd Maistro

# 2. Install (4 dependencies: express, cors, dotenv, openai)
npm install

# 3. Configure
cp .env.example .env
# Edit .env — add your xAI API key (or use Ollama for free local inference)

# 4. Run
npm start          # → http://localhost:3001
npm run dev        # → same, with hot reload (--watch)
```

### LLM Providers

| Provider | Model | Setup | Cost |
|----------|-------|-------|------|
| **xAI Grok** (primary) | `grok-4-1-fast-reasoning` | Set `XAI_API_KEY` in `.env` | ~$0.002–0.005/turn |
| **Ollama** (fallback) | `qwen3.5:9b` (configurable) | Install [Ollama](https://ollama.com), pull model | Free |

Switch providers at runtime via the UI dropdown or `POST /api/provider`.

---

## What It Does

1. **Presents** exam-quality math problems with SVG diagrams traced from real exam booklets
2. **Guides** students through the Socratic method — asking questions, never giving answers
3. **Tracks** conceptual mastery via a dependency graph (UNLIT → BLOCKED → LIT)
4. **Adapts** to student behavior — escalating hints for stuck students, correcting misconceptions, re-engaging disengaged students
5. **Prevents** answer leakage at every surface — diagrams, titles, tutor messages, API responses

### What It Does NOT Do

- Not a calculator or homework solver
- Does not grade student work
- Does not store student data (sessions are ephemeral, in-memory)
- Does not generate new problems — all content is hand-crafted from real exam materials

---

## Architecture

```
┌─────────────────────────────────────────────────────────────────┐
│                      BROWSER  (SPA)                             │
│  ┌────────────┐  ┌─────────────────────┐  ┌─────────────────┐  │
│  │  Question   │  │    Main Panel       │  │ Concept Tracker  │  │
│  │  Picker     │  │  Diagram (SVG)      │  │                  │  │
│  │  Sec 3 (20) │  │  Problem Text       │  │  ⬜ UNLIT        │  │
│  │  Sec 4 (27) │  │  Chat (Socratic)    │  │  🔶 BLOCKED      │  │
│  └────────────┘  └─────────────────────┘  │  ✅ LIT           │  │
│                                            └─────────────────┘  │
└─────────────────────────┬───────────────────────────────────────┘
                          │ REST API (JSON)
                          ▼
┌─────────────────────────────────────────────────────────────────┐
│                    EXPRESS SERVER  (server.js)                   │
│                                                                  │
│  Cartridge Loader ─── Auto-discovers data/cartridges/{level}/   │
│  Session Store ────── In-memory Map (ephemeral, no DB)          │
│  Concept Engine ───── DAG: UNLIT → BLOCKED → LIT               │
│  Dual Evaluator ───── Keywords (always) + LLM-as-Judge (when   │
│                        available) — additive, never exclusive   │
│  System Prompt ────── Rebuilt per-turn with live concept states  │
│  Guardrails ─────── Anti-leakage pattern injection              │
└─────────────────────────┬───────────────────────────────────────┘
                          │ OpenAI-compatible API
                          ▼
┌─────────────────────────────────────────────────────────────────┐
│  LLM: xAI Grok (cloud) or Ollama (local)                       │
│  Circuit breaker: auto-disables Grok after 3 failures           │
└─────────────────────────────────────────────────────────────────┘
```

### Key Design Decisions

| Decision | Rationale |
|----------|-----------|
| Single HTML file, no build step | Zero-friction deployment — any static host works |
| In-memory sessions | No database needed; privacy by design |
| Cartridge JSON = single source of truth | Content, diagrams, solutions, pedagogy in one auditable file |
| Auto-discover level directories | Adding `sec5/` is just dropping JSON files in a new folder |
| Dual LLM provider | Cloud for quality, local for offline/free development |
| Dual evaluation (keywords + LLM-as-Judge) | Deterministic fallback + semantic understanding |

---

## Repository Structure

```
MAESTRO_V6/
├── server.js                          # Express backend (all tutoring logic)
├── public/
│   └── index.html                     # Frontend SPA (3-column layout)
├── package.json                       # ESM, 4 dependencies
├── .env.example                       # Environment variable template
│
├── data/
│   ├── cartridges/                    # JSON cartridges — SOLE SOURCE OF TRUTH
│   │   ├── sec3/                      # 20 Sec 3 cartridges (s3q01–s3q20)
│   │   └── sec4/                      # 27 Sec 4 cartridges (q01–q27)
│   ├── diagrams/                      # SVG exports (synced FROM cartridges)
│   │   ├── sec3/                      # 40 SVGs (20 × 2 naming styles)
│   │   └── sec4/                      # 54 SVGs (27 × 2 naming styles)
│   └── images/                        # Source exam images (PNG/JPEG/GIF/WDP)
│       ├── sec3/Raw/                  # 20 reference PNGs
│       └── sec4/                      # 37 images extracted from .docx
│
├── student-engine/                    # Automated student simulation
│   ├── simulator.js                   # LLM-driven student simulation engine
│   ├── personas.js                    # 3 student archetypes (Malik, Yasmine, Thomas)
│   └── run.js                         # CLI runner (single, batch, parallel)
│
├── docs/                              # Detailed documentation
│   ├── architecture.md                # System design, providers, sessions
│   ├── cartridge-schema.md            # V5.0 JSON schema reference
│   ├── concept-engine.md              # State machine, dual eval, cascade logic
│   ├── tutoring-design.md             # Socratic method, hints, misconceptions
│   ├── api-reference.md               # REST API endpoints
│   ├── frontend.md                    # SPA layout, audience separation
│   ├── student-simulator.md           # Personas, simulation mechanics
│   ├── content-authoring.md           # Source-first workflow, SVG protocol
│   ├── cartridge-inventory.md         # All 47 cartridges with stats
│   └── deployment.md                  # Setup, env vars, production guide
│
├── Documentation/                     # Source reference materials
│   ├── Sec 4 Math SO Solutions.md     # Sec 4 official solutions (markdown)
│   └── Secondary3/                    # Sec 3 reference materials
│
├── SKILL.md                           # Agent build rules and lessons learned
├── MAESTRO.md                         # Legacy framework doc (see docs/)
├── STATUS.md                          # Legacy status doc (see docs/)
└── maestro_system_prompt.md           # Development agent system prompt
```

---

## Cartridge System

A **cartridge** is a self-contained JSON file encoding everything needed to tutor one exam question: the problem, the solution, the concept dependency graph, the SVG diagram, pedagogical anchors, misconception handlers, and anti-leakage guardrails.

**47 cartridges total**: 20 Secondary 3 + 27 Secondary 4

Each cartridge is hand-crafted from real Quebec CST exam materials — never auto-generated. The source workflow is:

```
Exam booklet (verbatim text)  ──→  problem_text
Official solutions            ──→  solution_path, final_answer, concepts
Source diagrams               ──→  SVG (HALT-INVENTORY-BUILD-VERIFY protocol)
Pedagogical analysis          ──→  misconceptions, hints, scaffolding
```

→ Full schema reference: [docs/cartridge-schema.md](docs/cartridge-schema.md)  
→ Complete inventory: [docs/cartridge-inventory.md](docs/cartridge-inventory.md)

---

## Concept Engine

The concept engine is MAESTRO's core pedagogical mechanism. It models each problem as a **directed acyclic graph (DAG)** of concepts the student must demonstrate understanding of.

### States

```
UNLIT ──(prerequisites LIT)──→ BLOCKED ──(student demonstrates)──→ LIT
```

- **UNLIT**: Dependencies not met — hidden from active guidance
- **BLOCKED**: Active frontier — the tutor focuses questions here
- **LIT**: Student demonstrated understanding — unlocks downstream concepts

### Dual Evaluation Pipeline

| Pipeline | When | How |
|----------|------|-----|
| **Keywords** (deterministic) | Always runs | Boundary-aware matching with Unicode normalization |
| **LLM-as-Judge** (semantic) | When LLM available | LLM appends structured `concept_eval` block, parsed by server |

Both pipelines are **additive** — either can light a concept, they never contradict. This ensures the system works offline (keywords only) while achieving semantic accuracy when the LLM is available.

→ Full details: [docs/concept-engine.md](docs/concept-engine.md)

---

## Socratic Tutoring

MAESTRO implements strict Socratic tutoring — the tutor **never gives answers directly**, always guiding discovery through questions.

### Session Flow

```
INTRO HOOK → GUIDED EXPLORATION (loop) → ALL CONCEPTS LIT → REFLECTION → SESSION COMPLETE
```

### Adaptive Behavior

| Student State | Response |
|---------------|----------|
| **Stuck** ("idk", "help") | 3-level hint escalation: redirect → scaffold → walkthrough |
| **Misconception** | Targeted correction from cartridge misconception handlers |
| **Disengaged** ("boring", "skip") | Empathy + real-world connection + choices |
| **Making progress** | Encouragement + next guiding question |

### Anti-Leakage

Every surface is governed to prevent premature answer disclosure:

| Surface | Shows | Never Shows |
|---------|-------|-------------|
| **Diagram** | Setup geometry/data only | Computed values, formulas, answer hints |
| **Problem text** | Verbatim exam question | Tips, coaching, extra info |
| **Tutor opening** | Orientation + one question | Strategy steps, measurements, answer |
| **API responses** | Concept descriptions only | Keywords, solutions, guardrails |

→ Full details: [docs/tutoring-design.md](docs/tutoring-design.md)

---

## API

| Endpoint | Method | Purpose |
|----------|--------|---------|
| `/api/health` | GET | Server status, cartridge count, provider info |
| `/api/cartridges` | GET | List cartridges (optional `?level=sec3\|sec4` filter) |
| `/api/cartridge/:id` | GET | Safe subset of one cartridge (no solutions/answers) |
| `/api/start` | POST | Start tutoring session |
| `/api/chat` | POST | Send student message, receive Socratic response |
| `/api/reset/:id` | POST | Delete a session |
| `/api/provider` | GET/POST | Get or switch LLM provider |

→ Full reference with examples: [docs/api-reference.md](docs/api-reference.md)

---

## Student Simulation Engine

Automated testing with three LLM-driven student personas:

| Persona | Name | Behavior |
|---------|------|----------|
| **Lazy** | Malik | Disengaged, terse, "idk" — tests scaffolding |
| **Challenger** | Yasmine | Smart, oppositional, alternative approaches — tests depth |
| **Normal** | Thomas | Cooperative, unsure, honest mistakes — tests standard flow |

```bash
node student-engine/run.js -p normal -q s3q17 -t 20 --save    # Single run
node student-engine/run.js -p all -q s3q07 --save              # All personas
node student-engine/run.js --batch sec3 --save --quiet          # Full Sec 3 batch
```

→ Full details: [docs/student-simulator.md](docs/student-simulator.md)

---

## Documentation Index

| Document | What It Covers |
|----------|----------------|
| [docs/architecture.md](docs/architecture.md) | System design, LLM providers, session management, data flow |
| [docs/cartridge-schema.md](docs/cartridge-schema.md) | V5.0 JSON schema, field reference, concept graph rules |
| [docs/concept-engine.md](docs/concept-engine.md) | State machine, dual evaluation pipeline, Unicode normalization, cascade logic, session lifecycle |
| [docs/tutoring-design.md](docs/tutoring-design.md) | Socratic method, hint escalation, misconception handling, guardrails |
| [docs/api-reference.md](docs/api-reference.md) | REST endpoints with request/response examples |
| [docs/frontend.md](docs/frontend.md) | SPA layout, audience separation (student vs developer), design language |
| [docs/student-simulator.md](docs/student-simulator.md) | Personas, simulation mechanics, CLI usage, KPIs |
| [docs/content-authoring.md](docs/content-authoring.md) | Source-first workflow, MC fidelity, SVG protocol (HALT-INVENTORY-BUILD-VERIFY) |
| [docs/cartridge-inventory.md](docs/cartridge-inventory.md) | All 47 cartridges with types, step counts, concept counts |
| [docs/deployment.md](docs/deployment.md) | Environment setup, adding content, production security checklist |

---

## Tech Stack

| Component | Technology |
|-----------|-----------|
| **Backend** | Node.js / Express (ESM) |
| **Frontend** | Vanilla HTML/CSS/JS — single file, zero build tools |
| **LLM** | xAI Grok (cloud) / Ollama (local) via OpenAI-compatible API |
| **Math rendering** | KaTeX (CDN) |
| **Data format** | JSON cartridges (self-contained, no database) |
| **Dependencies** | 4 npm packages: `express`, `cors`, `dotenv`, `openai` |

---

## License

Proprietary — ElefanteAI. All rights reserved.
