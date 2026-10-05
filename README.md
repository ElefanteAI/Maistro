# MAESTRO

> **Question answered:** High-level overview, quick start, and routing to details for MAESTRO (Socratic math tutor).
> **Primary consumer:** Any entrant (users, devs, agents).
> **Loading model:** route-first (first doc read).
> **Authority:** Product orientation and quick-start routing. Engineering rules: `.github/skills/maestro-v6/SKILL.md`; documentation routing: `docs/README.md`; behavior: `docs/technical/`; candidate and qualification: `docs/development/current-work.md`.

**Math Assistive Engine for Socratic Tutoring and Reasoning Orchestration**

MAESTRO is an AI-powered Socratic math tutor for Quebec secondary school students preparing for CST standardized exams. It presents real exam problems, guides students through discovery without revealing unearned answers, and tracks conceptual understanding through a live dependency graph.

Cartridges, levels, and evidence totals are discovered from the installed bank. The exact verified release state lives in [Current Development Work](docs/development/current-work.md).

---

## Quick Start

### Windows testing build — 2026-10-05

[Download the corrected x64 testing installer (revision 2)](https://github.com/ElefanteAI/Maistro/raw/refs/heads/codex/testing-executable-20261005/dist/tutor-evaluation-20261005-r2/Maestro-6.12.0-Tutor-Evaluation-r2-Windows-x64-Setup.exe). It includes the application, 47 cartridges and runtimes; setup downloads the local AI model when needed (about 4.3 GB).

Revision 2 fixes Q1 correction text appearing as `[object Object]`; the reported English answer now receives the authored mode correction with no learning credit for the wrong result. French qualification is parked at the user's request. This unsigned testing build passes packaged install/launch/stop checks; the original package's session restart proof remains separately retained. **Known Q2 issue:** after repeated first-square help, valid independent work can receive a source-unavailable reply even though its progress is recorded. Other lessons have not received new live qualification on this revision. See the [testing record](dist/tutor-evaluation-20261005-r2/testing-manifest.json), [checksum](dist/tutor-evaluation-20261005-r2/Maestro-6.12.0-Tutor-Evaluation-r2-Windows-x64-Setup.exe.sha256), and [evaluation guide](docs/user/partner-expert-guide.md).

### One-click install *(no technical knowledge needed)*

**macOS / Linux** — open a terminal in the project folder:
```bash
git clone https://github.com/ElefanteAI/Maistro.git && cd Maistro
bash install.sh      # installs prerequisites, writes or repairs .env, and launches MAESTRO
```

The installer launches MAESTRO automatically on first run.
Use `bash start.sh` for later launches.

**Windows — published 6.9.1 prototype** — download the matching setup directly. It predates the 6.10.0 guided Activity Library described below. Tutoring-expert partners should use only the exact candidate and checksum supplied by the maintainer with the [partner guide](docs/user/partner-expert-guide.md). The published 6.9.1 build is unsigned; Windows may show a SmartScreen warning before you choose **Run anyway**. Trusted signing remains required before MAESTRO describes a Windows executable as a public signed release:
[x64 installer](https://github.com/ElefanteAI/Maistro/releases/download/v6.9.1/Maestro-6.9.1-Windows-x64-Setup.exe) ·
[ARM64 installer](https://github.com/ElefanteAI/Maistro/releases/download/v6.9.1/Maestro-6.9.1-Windows-arm64-Setup.exe) ·
[release notes and checksums](https://github.com/ElefanteAI/Maistro/releases/tag/v6.9.1)

1. Choose `Windows-x64-Setup.exe` for Intel/AMD computers or `Windows-arm64-Setup.exe` for Windows on ARM.
2. Double-click the setup and keep its guided progress window open while it installs MAESTRO, Ollama, the local model, and all cartridges. The supported setup is per-user and does not request Administrator elevation.
3. MAESTRO opens automatically. The published 6.9.1 prototype has the older interface. For a current expert-preview package supplied by the maintainer, follow its [partner guide](docs/user/partner-expert-guide.md) for Level → Topic → Activity and authenticated Tutor View.
4. When finished, choose **Stop MAESTRO** from the Windows Start menu. Repair and uninstall use the same complete shutdown automatically.

The repository `install.bat` path remains available for developers and source installs.

First-time Windows walkthrough: [docs/user/windows-first-run.md](docs/user/windows-first-run.md)

Pristine Windows validation runbook: [docs/developer/windows-pristine-validation.md](docs/developer/windows-pristine-validation.md)

> **Disk space**: Allow about 12 GB for local Ollama and its model; use the [installation guide](docs/user/installation.md) for the selected package's requirements. The published 6.9.1 prototype and current Gemma4 expert preview have different model defaults. Setup waits until its configured model is available.

The installer uses one shared cross-platform engine. On a new install it defaults to local Ollama, preserves an existing `.env` on reruns, and still honors `MAESTRO_XAI_API_KEY`, `MAESTRO_DEEPSEEK_API_KEY`, `MAESTRO_OPENAI_API_KEY`, `MAESTRO_OPENROUTER_API_KEY`, or `MAESTRO_PROVIDER=ollama` if you set them before install. Ollama and the local baseline model are still installed for cloud-mode development machines.

The launcher is shared too: the installed `Maestro.exe`, `start.bat`, and `start.sh` all delegate to `start.py`.
For a source install, `py start.py --stop` closes the MAESTRO server and its owned background processes.

---

### Manual install *(developers)*

```bash
git clone https://github.com/ElefanteAI/Maistro.git
cd Maistro
npm install
cp .env.example .env   # set the intended model/provider using the installation guide
bash start.sh          # verifies local Ollama/model readiness, then opens http://127.0.0.1:3001
```

For direct Node development, `npm start` assumes the configured provider is ready. In local mode, Ollama and the configured model must be available. Current provider and Windows manifest defaults select Gemma4; `.env.example` retains a Gemma3n source-install baseline. Follow the [installation guide](docs/user/installation.md) for the intended candidate.

---

**Full installation guide, debugging, and env reference** → [docs/user/installation.md](docs/user/installation.md)

**Windows first-run guide** → [docs/user/windows-first-run.md](docs/user/windows-first-run.md)

**Partner tutoring-expert guide** → [docs/user/partner-expert-guide.md](docs/user/partner-expert-guide.md)

**Pristine Windows validation runbook** → [docs/developer/windows-pristine-validation.md](docs/developer/windows-pristine-validation.md)

**Documentation map** → [docs/README.md](docs/README.md)

**Maintainer showroom shortcut** → pre-meeting gate: `./scripts/showroom-gate.sh` · browse URL: `/?partner=1&q=s3q05`. This fixed-activity shortcut is not evidence that the Activity Library journey works; partner evaluation follows the guide above.

Provider configuration is defined in `data/providers/llm.json`; setup belongs in the [installation guide](docs/user/installation.md). The engineering skill supplies development policy, and [current work](docs/development/current-work.md) records candidate qualification.

Explicit Developer/provider controls can switch a configured provider at runtime without a restart. Student View never requests keys or exposes provider controls. Adding a provider requires the matching env, installer, i18n, docs, and validation updates.

---

## What It Does

- **Presents** real exam problems with SVG diagrams traced from official Quebec CST booklets
- **Guides** students through the Socratic method—asking bounded questions without revealing unearned answers → [How it works](docs/technical/architecture.md)
- **Tracks** conceptual mastery via a live dependency graph (⬜ Unlit → 🔶 Blocked → ✅ Lit) → [Concept engine](docs/technical/architecture.md#the-concept-tracker)
- **Adapts** to student behavior — escalating hints for stuck students, targeted misconception corrections, re-engagement for disengaged students
- **Enlightens** human tutors with the MAESTRO Lens: what the student evidenced, why the teaching move was chosen, and what to watch next—plus live analytics, history, reports, roster signals, and pause/private-note controls

**What it does NOT do**: calculate answers for the learner, grade work, store chat transcripts, generate new problems, or organize learning as courses. Started, unfinished and completed sessions can save local transcript-free insight snapshots for Tutor View history; they exclude student message text. Activities are authored from real exam materials.

---

## Architecture

```
┌─────────────────────────────────────────────────────────────────┐
│                      BROWSER  (SPA)                             │
│  Activity Library: Level → Topic → Activity                    │
│                         │                                       │
│                         ▼                                       │
│  Student: Problem · Diagram · Socratic chat · Progress          │
│                         │                                       │
│                         ▼                                       │
│  Contextual completion → authenticated Tutor debrief            │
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
Each authored question is a self-contained JSON file—problem, diagram, solution, concept graph, hints, and guardrails in one place. Adding a new level or question does not require hardcoding it into the Activity Library; discovery comes from the cartridge bank.

→ [docs/technical/cartridges.md](docs/technical/cartridges.md) — full question bank, concept graph explained, diagram types

### Concept Engine
Every problem models understanding as a dependency graph. Concepts unlock through server-owned evidence checks: boundary-safe language evidence, numeric validation, equivalent forms, and structural validators. Valid downstream work and declared alternative solutions do not require a compulsory dialogue sequence. The configured model selects source-authored teaching by default, with bounded generation where supported; it cannot light a concept from its own judgment.

→ [docs/technical/architecture.md#the-concept-tracker](docs/technical/architecture.md#the-concept-tracker)

### Multi-Provider LLM Runtime
Provider/model metadata lives in `data/providers/llm.json`. Runtime routing and failure handling belong to [the delivery contract](docs/technical/llm-primary-delivery.md); the [engineering skill](.github/skills/maestro-v6/SKILL.md) owns applicable development policy.

→ [docs/user/installation.md](docs/user/installation.md)

---

## Repository Structure

```
MAESTRO/
├── .codex/                            # Development-agent routing and explicit worker profiles
├── server.js                          # Express API and transactional chat boundary
├── lib/                               # Shared source/task-reference contracts, evidence/provenance, progression, teaching, and reply guards
├── public/
│   ├── index.html                     # Guided Activity Library, Student, Tutor, and Developer app logic
│   └── vendor/                        # Bundled KaTeX/fonts plus their licenses; no presentation CDN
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
│   │   └── <level>/                   # Dynamically discovered level directories and activities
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
│   ├── generated/                    # Script-owned evidence; never current direction
│   └── archive/                      # Frozen investigations, plans, and history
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
| **Frontend** | Vanilla HTML/CSS/JS app logic in one file; bundled static presentation assets; zero build tools |
| **LLM** | xAI, DeepSeek, OpenAI, OpenRouter, or Ollama via OpenAI-compatible API |
| **Mobile LLM** | LiteRT-LM 0.14.0 Android bridge; Gemma 3n E2B candidate |
| **Math rendering** | Locally bundled KaTeX; bundled Fraunces and Manrope fonts keep the browser presentation offline |
| **Data format** | JSON cartridges; optional local JSON session-insight snapshots, no database |
| **Dependencies** | 4 npm packages: `express`, `cors`, `dotenv`, `openai` |

---

## Documentation

| File | Description |
|---|---|
| [docs/README.md](docs/README.md) | Documentation map — audience × lifecycle routing |
| [docs/user/installation.md](docs/user/installation.md) | Step-by-step setup — Node.js, cloud provider keys, Ollama local inference |
| [docs/user/partner-expert-guide.md](docs/user/partner-expert-guide.md) | Partner usage, pedagogical evaluation scenarios, and safe finding template |
| [docs/technical/cartridges.md](docs/technical/cartridges.md) | What cartridges are, how the discovered bank is structured, and the concept graph |
| [docs/technical/architecture.md](docs/technical/architecture.md) | Socratic method, concept engine, dual evaluation, guardrails |
| [docs/technical/api.md](docs/technical/api.md) | Student and Tutor REST endpoints with typed request/response examples |
| [docs/developer/student-simulator.md](docs/developer/student-simulator.md) | Automated testing with core, extended, failure-mode, and repeated-trial matrices |
| [CHANGELOG.md](CHANGELOG.md) | Release history and major shipped changes |
| [.github/skills/maestro-v6/SKILL.md](.github/skills/maestro-v6/SKILL.md) | AI development execution protocol |
| [docs/development/roadmap.md](docs/development/roadmap.md) | Accepted non-active future outcomes |
| [docs/debug/](docs/debug/) | Failure runbooks, post-mortems, validation routines |

---

## License

Proprietary — © 2026 LUMIA&SUBIABRE. All rights reserved.
