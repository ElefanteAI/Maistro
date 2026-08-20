# MAESTRO

> **Question answered:** High-level overview, quick start, and routing to details for MAESTRO (Socratic math tutor).
> **Primary consumer:** Any entrant (users, devs, agents).
> **Loading model:** route-first (first doc read).
> **Authority + Verify:** High-level door. Rules/truth: .github/skills/maestro-v6/SKILL.md. Map: docs/README.md. Structural evidence: docs/technical/architecture.md + cartridges.md (hasProportionSetupEvidence, snapshotBlockedStepTurn; declarative primary). Guards linked below.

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

**Windows — official release 6.9.1** — download the matching setup directly. This prototype is unsigned; Windows may show a SmartScreen warning before you choose **Run anyway**:
[x64 installer](https://github.com/ElefanteAI/Maistro/releases/download/v6.9.1/Maestro-6.9.1-Windows-x64-Setup.exe) ·
[ARM64 installer](https://github.com/ElefanteAI/Maistro/releases/download/v6.9.1/Maestro-6.9.1-Windows-arm64-Setup.exe) ·
[release notes and checksums](https://github.com/ElefanteAI/Maistro/releases/tag/v6.9.1)

1. Choose `Windows-x64-Setup.exe` for Intel/AMD computers or `Windows-arm64-Setup.exe` for Windows on ARM.
2. Double-click the setup and keep its guided progress window open while it installs MAESTRO, Ollama, the local model, and all cartridges. The supported setup is per-user and does not request Administrator elevation.
3. MAESTRO opens automatically. Read the welcome guide, begin in Student View, and switch to Tutor View for the live MAESTRO Lens.
4. When finished, choose **Stop MAESTRO** from the Windows Start menu. Repair and uninstall use the same complete shutdown automatically.

The repository `install.bat` path remains available for developers and source installs.

First-time Windows walkthrough: [docs/user/windows-first-run.md](docs/user/windows-first-run.md)

Pristine Windows validation runbook: [docs/developer/windows-pristine-validation.md](docs/developer/windows-pristine-validation.md)

> **Disk space**: Local mode uses about 12 GB total for Ollama plus the recommended `gemma3n:e2b` model. The installer waits until Ollama and the model are available before the install is considered complete.

The installer uses one shared cross-platform engine. On a new install it defaults to local Ollama, preserves an existing `.env` on reruns, and still honors `MAESTRO_XAI_API_KEY`, `MAESTRO_DEEPSEEK_API_KEY`, `MAESTRO_OPENAI_API_KEY`, `MAESTRO_OPENROUTER_API_KEY`, or `MAESTRO_PROVIDER=ollama` if you set them before install. Ollama and the local baseline model are still installed for cloud-mode development machines.

The launcher is shared too: the installed `Maestro.exe`, `start.bat`, and `start.sh` all delegate to `start.py`.
For a source install, `py start.py --stop` closes the MAESTRO server and its owned background processes.

---

### Manual install *(developers)*

```bash
git clone https://github.com/ElefanteAI/Maistro.git
cd Maistro
npm install
cp .env.example .env   # then edit .env if you want a cloud provider
bash start.sh          # verifies local Ollama/model readiness, then opens http://localhost:3001
```

For direct Node development, `npm start` is still available, but it assumes the configured provider is already ready. In local mode, that means Ollama is running and the configured model is installed (`gemma3n:e2b` on new installs).

---

**Full installation guide, debugging, and env reference** → [docs/user/installation.md](docs/user/installation.md)

**Windows first-run guide** → [docs/user/windows-first-run.md](docs/user/windows-first-run.md)

**Pristine Windows validation runbook** → [docs/developer/windows-pristine-validation.md](docs/developer/windows-pristine-validation.md)

**Documentation map** → [docs/README.md](docs/README.md)

**Partner showroom** → pre-meeting gate: `./scripts/showroom-gate.sh` · browse URL: `/?partner=1&q=s3q05`

Provider details, models, setup, costs: see the single canonical source [.github/skills/maestro-v6/SKILL.md](.github/skills/maestro-v6/SKILL.md). Provider metadata is in `data/providers/llm.json`.

Switch providers at runtime via the UI dropdown — no restart needed. Adding a provider requires the matching env, installer, i18n, docs, and validation updates.

---

## What It Does

- **Presents** real exam problems with SVG diagrams traced from official Quebec CST booklets
- **Guides** students through the Socratic method — asking questions, never giving answers directly → [How it works](docs/technical/architecture.md)
- **Tracks** conceptual mastery via a live dependency graph (⬜ Unlit → 🔶 Blocked → ✅ Lit) → [Concept engine](docs/technical/architecture.md#the-concept-tracker)
- **Adapts** to student behavior — escalating hints for stuck students, targeted misconception corrections, re-engagement for disengaged students
- **Enlightens** human tutors with the MAESTRO Lens: what the student evidenced, why the teaching move was chosen, and what to watch next—plus live analytics, history, reports, roster signals, and pause/private-note controls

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
│  Evaluator ─────────── Server-owned deterministic evidence      │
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
Every problem models understanding as a dependency graph. The tutor can't ask about costs until the student understands the rules. Concepts unlock sequentially. Understanding is detected by server-owned evidence checks: boundary-safe language evidence, numeric validation, equivalent forms, and structural validators. The LLM writes tutoring language but cannot light a concept from its own judgment.

→ [docs/technical/architecture.md#the-concept-tracker](docs/technical/architecture.md#the-concept-tracker)

### Multi-Provider LLM Runtime
See [.github/skills/maestro-v6/SKILL.md](.github/skills/maestro-v6/SKILL.md) for canonical provider list, models, circuit breaker, and DeepSeek policy. Provider metadata in `data/providers/llm.json`.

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
├── installer/windows/                 # Branded x64/ARM64 executable build and payload tooling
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
│   ├── development/                  # Sole current state and concise future roadmap
│   └── agent/                        # Agent-loaded protocols (system prompts, etc.)
│
├── Documentation/                     # Source reference materials (exam PDFs/DOCX)
│
├── mobile/
│   ├── android-bridge/                # Native LiteRT-LM loopback runtime + device telemetry
│   └── ios-bridge/                    # Swift loopback protocol package; iPhone host pending Xcode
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
| **Mobile LLM** | LiteRT-LM 0.14.0 Android bridge; Gemma 3n E2B candidate |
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
| [CHANGELOG.md](CHANGELOG.md) | Release history and major shipped changes |
| [.github/skills/maestro-v6/SKILL.md](.github/skills/maestro-v6/SKILL.md) | AI development execution protocol |
| [docs/development/roadmap.md](docs/development/roadmap.md) | Accepted non-active future outcomes |
| [docs/debug/](docs/debug/) | Failure runbooks, post-mortems, validation routines |

---

## License

Proprietary — © 2026 LUMIA&SUBIABRE. All rights reserved.
