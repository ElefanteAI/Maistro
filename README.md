# MAESTRO

**Math Assistive Engine for Socratic Tutoring and Reasoning Orchestration**

MAESTRO is an AI-powered Socratic math tutor for Quebec secondary school students preparing for CST standardized exams. It presents real exam problems, guides students through discovery using questions (never giving answers directly), and tracks conceptual understanding through a live dependency graph.

**47 cartridges · 280 concepts · 467 solution steps · Sec 3 + Sec 4 CST**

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
3. Use the in-app key modal if you want xAI cloud mode
4. Double-click **`start.bat`** anytime to launch again

First-time Windows walkthrough: [docs/windows-first-run.md](docs/windows-first-run.md)

Pristine Windows validation runbook: [docs/windows-pristine-validation.md](docs/windows-pristine-validation.md)

> **Disk space**: Local mode uses about 8 GB total for Ollama plus the default model. The browser can open before the model finishes downloading, so local tutoring may become ready a little later on first run.

The installer uses one shared cross-platform engine. On a new install it defaults to local Ollama, preserves an existing `.env` on reruns, and still honors `MAESTRO_XAI_API_KEY` or `MAESTRO_PROVIDER=ollama` if you set them before install.

The launcher is shared too: `start.bat` and `start.sh` both call `start.py`.

---

### Manual install *(developers)*

```bash
git clone https://github.com/ElefanteAI/Maistro.git
cd Maistro
npm install
cp .env.example .env   # then edit .env for xAI or local mode
npm start              # → http://localhost:3001
```

---

**Full installation guide, debugging, and env reference** → [docs/installation.md](docs/installation.md)

**Windows first-run guide** → [docs/windows-first-run.md](docs/windows-first-run.md)

**Pristine Windows validation runbook** → [docs/windows-pristine-validation.md](docs/windows-pristine-validation.md)

| Provider | Model | Setup | Cost |
|---|---|---|---|
| **xAI Grok** (recommended) | `grok-4-1-fast-reasoning` | Add key in the UI after first launch, or set `MAESTRO_XAI_API_KEY` before install | ~$0.002–0.005/turn |
| **Ollama** (free, offline) | `qwen3.5:9b` | Installer sets local mode automatically and downloads the model if needed | Free |

Switch providers at runtime via the UI dropdown — no restart needed.

---

## What It Does

- **Presents** real exam problems with SVG diagrams traced from official Quebec CST booklets
- **Guides** students through the Socratic method — asking questions, never giving answers directly → [How it works](docs/architecture.md)
- **Tracks** conceptual mastery via a live dependency graph (⬜ Unlit → 🔶 Blocked → ✅ Lit) → [Concept engine](docs/architecture.md#the-concept-tracker)
- **Adapts** to student behavior — escalating hints for stuck students, targeted misconception corrections, re-engagement for disengaged students

**What it does NOT do**: calculate answers, grade work, store student data, or generate new problems. All 47 questions are hand-crafted from real exam materials.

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
│  Dual Evaluator ───── Keywords (always) + LLM-as-Judge          │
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

→ Full architecture details: [docs/architecture.md](docs/architecture.md)

---

## Key Concepts

### Cartridges
Each of the 47 questions is a self-contained JSON file — problem, diagram, solution, concept graph, hints, and guardrails all in one place. Adding a new question is just dropping a file and restarting.

→ [docs/cartridges.md](docs/cartridges.md) — full question bank, concept graph explained, diagram types

### Concept Engine
Every problem models understanding as a dependency graph. The tutor can't ask about costs until the student understands the rules. Concepts unlock sequentially. Understanding is detected by keyword matching (always on) and LLM-as-Judge (additive — both can fire, neither can veto).

→ [docs/architecture.md#the-concept-tracker](docs/architecture.md#the-concept-tracker)

### Dual LLM Provider
xAI Grok for production quality. Ollama (`qwen3.5:9b`) for free local development. Both use the same OpenAI-compatible API. Switchable at runtime. Circuit breaker auto-disables cloud if it fails.

→ [docs/installation.md](docs/installation.md)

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
│   ├── personas.js                    # 3 student archetypes (Malik, Yasmine, Thomas)
│   └── run.js                         # CLI runner (single, batch, parallel)
│
├── docs/                              # Documentation
│   ├── installation.md               # Setup guide
│   ├── cartridges.md                 # Question bank & cartridge format
│   ├── architecture.md               # How MAESTRO works
│   ├── api.md                        # API reference (7 endpoints)
│   ├── student-simulator.md          # Automated testing with personas
│   └── dev/                          # Developer resources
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
| **LLM** | xAI Grok (cloud) / Ollama (local) via OpenAI-compatible API |
| **Math rendering** | KaTeX (CDN) |
| **Data format** | JSON cartridges — self-contained, no database |
| **Dependencies** | 4 npm packages: `express`, `cors`, `dotenv`, `openai` |

---

## Documentation

| File | Description |
|---|---|
| [docs/installation.md](docs/installation.md) | Step-by-step setup — Node.js, API key, Ollama local inference |
| [docs/cartridges.md](docs/cartridges.md) | What cartridges are, the full 47-question bank, concept graph |
| [docs/architecture.md](docs/architecture.md) | Socratic method, concept engine, dual evaluation, guardrails |
| [docs/api.md](docs/api.md) | All 7 REST endpoints with typed request/response examples |
| [docs/student-simulator.md](docs/student-simulator.md) | Automated testing with 3 student personas |
| [docs/dev/version-history.md](docs/dev/version-history.md) | Version history, platform cleanup log, and major fix summaries |
| [docs/dev/agent-prompt.md](docs/dev/agent-prompt.md) | AI development agent system prompt |

---

## License

Proprietary — ElefanteAI. All rights reserved.
