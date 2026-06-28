# MAESTRO

**Math Assistive Engine for Socratic Tutoring and Reasoning Orchestration**

MAESTRO is an AI-powered Socratic math tutor for Quebec secondary school students preparing for CST standardized exams. It presents real exam problems, guides students through discovery using questions (never giving answers directly), and tracks conceptual understanding through a live dependency graph.

**47 cartridges · 312 concepts · 445 solution_path steps · Sec 3 + Sec 4 CST** (counts derived from data/cartridges/*/*.json)

---

## Quick Start

### One-click install *(no technical knowledge needed)*

**macOS / Linux** — open a terminal in the project folder:
```bash
git clone https://github.com/ElefanteAI/Maistro.git && cd Maistro
bash install.sh      # installs prerequisites, writes or repairs .env, and launches MAESTRO
```

The installer launches MAESTRO automatically on first run.
Use `bash start.sh` for later launches.

**Windows** — after cloning or downloading the ZIP:
1. Double-click **`install.bat`** and approve the UAC prompt — it runs with Administrator privileges, installs Python if needed, then runs the shared cross-platform installer
2. Wait for the installer to finish and open your browser
3. For cloud providers, set the corresponding MAESTRO_*_API_KEY in .env (or use the UI after launch in supported modes). The launcher uses an embedded pilot path for DeepSeek during pilot/development.
4. Double-click **`start.bat`** anytime to launch again

First-time Windows walkthrough: [docs/user/windows-first-run.md](docs/user/windows-first-run.md)

Pristine Windows validation runbook: [docs/debug/windows-pristine-validation.md](docs/debug/windows-pristine-validation.md)

> **Disk space**: Local mode uses about 12 GB total for Ollama plus the default `llama3.1:8b` model. The installer waits until Ollama and the model are available before the install is considered complete.

The installer uses one shared cross-platform engine. On a new install it defaults to local Ollama, preserves an existing `.env` on reruns, and still honors `MAESTRO_XAI_API_KEY`, `MAESTRO_DEEPSEEK_API_KEY`, `MAESTRO_OPENAI_API_KEY`, `MAESTRO_OPENROUTER_API_KEY`, or `MAESTRO_PROVIDER=ollama` if you set them before install. Ollama and the local baseline model are still installed for cloud-mode development machines.

The launcher is shared too: `start.bat` and `start.sh` both call `start.py`.

---

### Manual install *(developers)*

```bash
git clone https://github.com/ElefanteAI/Maistro.git
cd Maistro
npm install
cp .env.example .env   # then edit .env if you want a cloud provider
bash start.sh          # verifies local Ollama/model readiness, then opens http://localhost:3001
```

For direct Node development, `npm start` is still available, but it assumes the configured provider is already ready. In local mode, that means Ollama is running and `llama3.1:8b` is installed.

---

**Full installation guide, debugging, and env reference** → [docs/user/installation.md](docs/user/installation.md)

**Windows first-run guide** → [docs/user/windows-first-run.md](docs/user/windows-first-run.md)

**Pristine Windows validation runbook** → [docs/debug/windows-pristine-validation.md](docs/debug/windows-pristine-validation.md)

**Documentation map** → [docs/README.md](docs/README.md)

**Partner showroom** → [docs/planning/partner-pilot-handoff.md](docs/planning/partner-pilot-handoff.md) · pre-meeting gate: `./scripts/showroom-gate.sh` · browse URL: `/?partner=1&q=s3q05`

| Provider | Model | Setup | Cost |
|---|---|---|---|
| **Ollama** (recommended local default) | `llama3.1:8b` | Installer installs/starts Ollama and blocks until the model is available | Free |
| **DeepSeek** (development proof) | `deepseek-v4-flash` only | Add key in the UI after first launch, or set `MAESTRO_DEEPSEEK_API_KEY` before install | Provider pricing |
| **OpenAI** (developer option) | `gpt-5.4-nano-2026-03-17` | Add key in the UI after first launch, or set `MAESTRO_OPENAI_API_KEY` before install | Provider pricing |
| **xAI Grok** (developer option) | `grok-4.20-0309-non-reasoning`; `.env.example` sets `XAI_REASONING_EFFORT=none` | Add key in the UI after first launch, or set `MAESTRO_XAI_API_KEY` before install | Provider pricing |
| **OpenRouter** (legacy/optional router) | `deepseek/deepseek-v4-flash` | Set `MAESTRO_OPENROUTER_API_KEY` before install or in `.env` | Model/provider pricing |

Switch providers at runtime via the UI dropdown — no restart needed.
Provider defaults and UI metadata are centralized in `data/providers/llm.json`. Adding a provider still requires the matching `.env.example`, installer, i18n, documentation, and validation updates.

---

## What It Does

- **Presents** real exam problems with SVG diagrams traced from official Quebec CST booklets
- **Guides** students through the Socratic method — asking questions, never giving answers directly → [How it works](docs/technical/architecture.md)
- **Tracks** conceptual mastery via a live dependency graph (⬜ Unlit → 🔶 Blocked → ✅ Lit) → [Concept engine](docs/technical/architecture.md#the-concept-tracker)
- **Adapts** to student behavior — escalating hints for stuck students, targeted misconception corrections, re-engagement for disengaged students
- **Supports** human tutors with live analytics, session history, roster push signals, topic rollups, and pause/private-note controls

**What it does NOT do**: calculate answers, grade work, store chat transcripts, or generate new problems. Completed sessions can save local counter-only insight snapshots for Tutor View history; they exclude student message text. All 47 questions are hand-crafted from real exam materials.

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
│  Evaluator ─────────── Deterministic evidence + LLM-as-Judge    │
│  System Prompt ────── Rebuilt per-turn with live concept states  │
│  Guardrails ─────── Anti-leakage pattern injection              │
└─────────────────────────┬───────────────────────────────────────┘
                          │ OpenAI-compatible API
                          ▼
┌─────────────────────────────────────────────────────────────────┐
│  LLM: xAI / DeepSeek / OpenAI / OpenRouter (cloud) or Ollama    │
│       (local)                                                    │
│  Circuit breaker: auto-disables failing cloud providers         │
└─────────────────────────────────────────────────────────────────┘
```

→ Full architecture details: [docs/technical/architecture.md](docs/technical/architecture.md)

---

## Key Concepts

### Cartridges
Each of the 47 questions is a self-contained JSON file — problem, diagram, solution, concept graph, hints, and guardrails all in one place. Adding a new question is just dropping a file and restarting.

→ [docs/technical/cartridges.md](docs/technical/cartridges.md) — full question bank, concept graph explained, diagram types

### Concept Engine
Every problem models understanding as a dependency graph. The tutor can't ask about costs until the student understands the rules. Concepts unlock sequentially. Understanding is detected by deterministic evidence checks (keywords, numeric validation, and validation patterns) plus LLM-as-Judge. These paths are additive; any valid path can light a concept, while guarded concepts can require deterministic evidence before credit.

→ [docs/technical/architecture.md#the-concept-tracker](docs/technical/architecture.md#the-concept-tracker)

### Multi-Provider LLM Runtime
Ollama (`llama3.1:8b`) is the recommended default. DeepSeek Flash remains configured for development proof runs while local-model quality is benchmarked. OpenAI, xAI, and OpenRouter are optional cloud providers. All providers use the same OpenAI-compatible runtime and are switchable at runtime. Provider metadata lives in `data/providers/llm.json`; the circuit breaker auto-disables a failing cloud provider after repeated failures.

→ [docs/user/installation.md](docs/user/installation.md)

---

## Repository Structure

```
MAESTRO/
├── server.js                          # Express backend (all tutoring logic)
├── public/
│   └── index.html                     # Frontend SPA (3-column layout)
├── package.json                       # ESM, 4 dependencies
├── .env.example                       # Environment variable template
│
├── install.bat                        # Windows installer (thin Python bootstrap)
├── install.sh                         # macOS/Linux installer (thin Python bootstrap)
├── install.py                         # Shared install engine (Windows / macOS / Linux)
├── start.bat                          # Windows launcher (thin Python bootstrap)
├── start.sh                           # macOS/Linux launcher (thin Python bootstrap)
├── start.py                           # Shared launch engine (Windows / macOS / Linux)
│
├── data/
│   ├── cartridges/                    # JSON cartridges — SOLE SOURCE OF TRUTH
│   │   ├── sec3/                      # 20 Sec 3 cartridges (s3q01–s3q20)
│   │   └── sec4/                      # 27 Sec 4 cartridges (s4q01–s4q27)
│   ├── diagrams/                      # SVG reference exports (synced from cartridges)
│   └── images/                        # Source exam images (PNG/JPEG/GIF/WDP)
│
├── student-engine/                    # Automated student simulation
│   ├── simulator.js                   # LLM-driven student simulation engine
│   ├── personas.js                    # Core + extended + failure-mode student archetypes
│   └── run.js                         # CLI runner (single, batch, parallel, trials)
│
├── docs/                              # Documentation (audience × lifecycle split)
│   ├── README.md                     # Documentation map / routing index
│   ├── user/                         # Operator-facing setup, install, first-run
│   ├── developer/                    # Build, debug, simulator, version history
│   ├── technical/                    # Shipped behavior contracts (architecture, API, cartridge format)
│   ├── debug/                        # Failure runbooks, post-mortems, validation routines
│   ├── planning/                     # PRDs and in-flight design (i18n, release governance, doc strategy)
│   └── agent/                        # Agent-loaded protocols (system prompts, etc.)
│
├── Documentation/                     # Source reference materials (exam PDFs/DOCX)
│
└── .github/skills/maestro-v6/SKILL.md # Agent build rules (Copilot skill)
```

---

## Tech Stack

| Component | Technology |
|---|---|
| **Backend** | Node.js / Express (ESM) |
| **Frontend** | Vanilla HTML/CSS/JS — single file, zero build tools |
| **LLM** | xAI, DeepSeek, OpenAI, OpenRouter, or Ollama via OpenAI-compatible API |
| **Math rendering** | KaTeX (CDN) |
| **Data format** | JSON cartridges; optional local JSON session-insight snapshots, no database |
| **Dependencies** | 4 npm packages: `express`, `cors`, `dotenv`, `openai` |

---

## Documentation

| File | Description |
|---|---|
| [docs/README.md](docs/README.md) | Documentation map — audience × lifecycle routing |
| [docs/user/installation.md](docs/user/installation.md) | Step-by-step setup — Node.js, cloud provider keys, Ollama local inference |
| [docs/technical/cartridges.md](docs/technical/cartridges.md) | What cartridges are, the full 47-question bank, concept graph |
| [docs/technical/architecture.md](docs/technical/architecture.md) | Socratic method, concept engine, dual evaluation, guardrails |
| [docs/technical/api.md](docs/technical/api.md) | All 20 REST endpoints (student + tutor planes) with typed request/response examples |
| [docs/developer/student-simulator.md](docs/developer/student-simulator.md) | Automated testing with core, extended, failure-mode, and repeated-trial matrices |
| [docs/developer/version-history.md](docs/developer/version-history.md) | Version history, platform cleanup log, and major fix summaries |
| [docs/agent/agent-prompt.md](docs/agent/agent-prompt.md) | AI development agent system prompt |
| [docs/planning/](docs/planning/) | PRDs, in-flight design (i18n, release governance, doc strategy) |
| [docs/debug/](docs/debug/) | Failure runbooks, post-mortems, validation routines |

---

## License

Proprietary — ElefanteAI. All rights reserved.
