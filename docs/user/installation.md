# Installation Guide

> **Question answered:** How does a user install, configure, start, and troubleshoot MAESTRO?
> **Authority:** Canonical cross-platform installation instructions

MAESTRO supports two installation paths.

| Method | Best for | Result |
|---|---|---|
| One-click installer | Most users | Installs or repairs prerequisites, writes or repairs `.env`, and launches the app |
| Manual installation | Developers | Installs the app with direct control over each step |

This guide matches the current shared scripts:

- the Windows `Maestro-<version>-Windows-<arch>-Setup.exe` provides the branded graphical path
- `install.bat` and `install.sh` call `install.py`
- the installed `Maestro.exe`, `start.bat`, and `start.sh` call `start.py`

## Before You Start

Important facts:

- New installs default to local Ollama mode.
- Rerunning the installer preserves an existing `.env` unless you provide a valid environment override.
- Selected candidate version, model, qualification and download availability are recorded in [current work](../development/current-work.md). Allow about 12 GB for the local runtime and model, subject to the supplied package's requirements.
- An earlier expert-preview setup and checksum do not identify a later candidate. Use the exact package identity supplied by the maintainer.
- The repository `.env.example` remains a historical source-install baseline; when manually setting up the current candidate, use the Gemma 4 value in this guide. The packaged Windows installer uses its pinned runtime default on a fresh install.
- The installer verifies that Ollama and the configured local model are installed and available before it marks setup complete.
- The Windows graphical setup is per-user and does not require an Administrator password. An unsigned private test can still show a SmartScreen warning.

Provider selection rules:

- Set `MAESTRO_XAI_API_KEY` before install to force xAI cloud mode.
- Set `MAESTRO_DEEPSEEK_API_KEY` before install to force DeepSeek cloud mode.
- Set `MAESTRO_OPENAI_API_KEY` before install to force OpenAI cloud mode.
- Set `MAESTRO_OPENROUTER_API_KEY` before install to force OpenRouter cloud mode.
- Set `MAESTRO_PROVIDER=ollama` before install to force local mode.
- `MAESTRO_PROVIDER=xai`, `deepseek`, `openai`, or `openrouter` by itself is ignored unless that provider already has a real key in `.env`.
- If you do nothing, MAESTRO starts in local mode on a new install.
- If you already have a valid `.env`, rerunning the installer preserves the current provider, key, model, base URLs, and port. Ollama and the configured local baseline model are still checked because local mode is the default/fallback development path.

## One-Click Install

This is the recommended path.

### What the installer does

The one-click installer runs these checkpoints:

| Stage | What happens |
|---|---|
| Runtime bootstrap | The Windows executable includes Python and portable Node.js; source wrappers find or install Python and Node.js |
| Step 1 | Verifies or installs Node.js 18+ |
| Step 2 | Runs `npm install` |
| Step 3 | Verifies or installs Ollama |
| Step 4 | Verifies the configured Ollama model and downloads it synchronously if missing |
| Step 5 | Writes or repairs `.env` |
| Launch handoff | Starts `start.py`, which launches the app and opens the browser |

### Status files

The installer and launcher always write these files in the project root:

- `.maestro-install-status.txt`: current installer phase
- `.maestro-install-summary.txt`: full installer checkpoint list
- `.maestro-install.log`: readable installer transcript with environment snapshot
- `.maestro-launch-status.txt`: launcher and server state
- `.maestro-launch.log`: readable launcher transcript with environment snapshot

`Launch: done` in `.maestro-install-summary.txt` means the installer has handed off to `start.py`.
The server runtime state then lives in `.maestro-launch-status.txt`.

### Windows

If this is your first time on Windows, start here:

- [docs/user/windows-first-run.md](../user/windows-first-run.md)
- [docs/developer/windows-pristine-validation.md](../developer/windows-pristine-validation.md)

Recommended workflow:

1. For a published release, use the signed x64 or ARM64 setup and matching checksum from its explicitly labelled GitHub Release. For a private preview, use only the exact candidate and checksum supplied by the maintainer.
2. Double-click it. For an unsigned private test, approve the SmartScreen warning; the supported setup does not request Administrator elevation.
3. Wait for the progress window to complete all phases, including the large local model download.
4. Let the launcher open MAESTRO in your browser.
5. Choose a level, a topic, and an authored activity in the Activity Library, then begin in Student View.
6. Use the desktop or Start menu shortcut for later launches.
7. When you are finished, choose **Stop MAESTRO** from the Start menu to close its local server and background processes.

New installations use local Ollama mode. Cloud-provider keys are configured through the local environment or `.env` by a maintainer/developer; Student View does not collect or display provider credentials.

For source-based development, clone or unzip the repository and run `install.bat`; use `start.bat` later.

What you should see:

```text
Step 1/5  Node.js
Step 2/5  Project dependencies
Step 3/5  Ollama
Step 4/5  AI model
Step 5/5  Configuration
```

If the local model is missing, the installer downloads it before setup completes.

### macOS and Linux

From the project root:

```bash
bash install.sh
```

The installer launches MAESTRO automatically on first run.

For later launches:

```bash
bash start.sh
```

If the local model is missing on a later local launch, the launcher downloads it before starting MAESTRO.

### Optional environment overrides

macOS and Linux:

```bash
export MAESTRO_XAI_API_KEY=xai-your-key-here
bash install.sh
```

```bash
export MAESTRO_DEEPSEEK_API_KEY=your-deepseek-key
bash install.sh
```

```bash
export MAESTRO_OPENAI_API_KEY=your-openai-key
bash install.sh
```

```bash
export MAESTRO_OPENROUTER_API_KEY=your-openrouter-key
bash install.sh
```

```bash
export MAESTRO_PROVIDER=ollama
bash install.sh
```

Windows PowerShell:

```powershell
$env:MAESTRO_XAI_API_KEY = 'xai-your-key-here'
.\install.bat
```

```powershell
$env:MAESTRO_DEEPSEEK_API_KEY = 'your-deepseek-key'
.\install.bat
```

```powershell
$env:MAESTRO_OPENAI_API_KEY = 'your-openai-key'
.\install.bat
```

```powershell
$env:MAESTRO_OPENROUTER_API_KEY = 'your-openrouter-key'
.\install.bat
```

```powershell
$env:MAESTRO_PROVIDER = 'ollama'
.\install.bat
```

## In-App Product Guide

After a local Windows launch without an explicit activity, **Choose where to begin** offers a short task-focused path through **Level → Topic → Activity**. It opens the selected activity in Student View without placing Tutor or Developer controls around the learner.

The longer bilingual product guide is separate and remains available through **How Maestro works**. It covers the learning loop, Tutor View, measured evidence, persona probes, privacy, repair, Québec context, and product boundaries without blocking the first activity.

### Is local mode private?

By default, the Ollama tutor runs on this computer through `127.0.0.1`. Active sessions live in server memory. Optional session-history snapshots contain counters, concept states, and content-free events; they do not contain student message text.

If a tutor deliberately selects a cloud provider, prompts are sent to that provider under its terms. MAESTRO does not describe cloud mode as local.

The browser presentation serves its bundled KaTeX, Fraunces, and Manrope assets from the local MAESTRO server; it does not contact a presentation CDN. Their license files are included with the installed assets. After the initial runtime/model installation, the default Ollama learning path can render its interface and tutor locally. Selecting a configured cloud provider remains an explicit networked mode governed by that provider's terms.

### Why does the first install take time?

The configured model can require a multi-gigabyte download. Its size comes from the supplied package's runtime manifest; an older package can use a different model. The installer shows the current phase and a plain-language explanation throughout the download. Keep setup open until MAESTRO launches.

### What happens if an older MAESTRO is still installed?

Run the new setup over the existing installation. It checks the current-user uninstall record and previous install folder, invokes the shared **Stop MAESTRO** shutdown, then repairs the files in place. The shutdown closes the MAESTRO launcher, local Node.js server, duplicate MAESTRO processes, and an Ollama service only when MAESTRO started it. Repair preserves `.env` and optional counter-only session summaries. You do not need to hunt down a PID or manually kill random processes.

If Windows still says a file is in use, close any open MAESTRO window and run the setup again. The installer records the upgrade scan in `.maestro-installer-engine.log`.

### What happens if an older MAESTRO is still installed?

Run the new setup over the existing installation. It checks the current-user uninstall record and the previous install folder, stops only MAESTRO launcher/server processes belonging to those folders, and repairs the files in place. It preserves `.env` and optional counter-only session summaries. You do not need to hunt down an old PID or manually kill random processes.

If Windows still says a file is in use, close any open MAESTRO window and run the setup again. The installer records the upgrade scan in `.maestro-installer-engine.log`.

### What is the MAESTRO core?

Each cartridge defines a problem, dependency-ordered concept graph, authored evidence, known misconceptions, recovery scaffolds, and leakage rules. The configured model selects eligible authored teaching by default; the server renders it unchanged, with bounded generation where supported. Server-owned checks decide whether evidence is sufficient and when the graph advances.

### What happens on each turn?

MAESTRO classifies the learner's move, verifies it against authored evidence, advances only the server-owned graph, responds with one bounded teaching move, and checks again on the next turn. Correct downstream work can wait for an unmet prerequisite and apply later, so the student is not asked to repeat sound reasoning.

### What does Tutor View explain?

An authenticated local owner sees the **Student / Tutor** switch and **Review as tutor**. Choosing Tutor opens a password popup; a wrong password or cancel keeps Student View unchanged. The server token remains the underlying authorization boundary, so without a valid Tutor token the switch is unavailable. The MAESTRO Lens observes the same transcript-free session snapshot and explains three things:

1. what evidence the student showed in the latest turn
2. why the current teaching move is appropriate
3. what a tutor should watch for next

Its operating recipe is deliberately simple: observe the learner's work and concern, verify evidence, choose relevant teaching, and re-check the graph on the next turn. Teaching selection and any bounded generation cannot create learning evidence; the server owns the proof.

Tutor View also includes live support signals, private notes, pause/resume, history, roster and topic rollups, and a local JSON report export. The learning composer and quick student prompts are disabled while observing as a tutor, so tutor actions cannot be mistaken for student evidence. These signals support professional judgment; they are not grades or predictions about an individual student.

### How were the guardrails tested?

The exact current English release evidence is maintained in [Current Development Work](../development/current-work.md), where generated gates can verify it. Across development, repeated automated sessions model low participation, typical progress, challenge-seeking, disengagement, persistent misconceptions, notation pressure, and answer fishing. Patterns found in those sessions are used to iterate the evidence rules, scaffolds, engagement recovery, and answer-protection guardrails. Personas are test probes; they never label or predict a real student.

Historical L3/L4 persona artifacts that are stale are not presented as current certification.

### What does MAESTRO deliberately not do?

MAESTRO does not assign school marks, archive chat transcripts, invent new exam problems, manage courses or enrollment, or replace a teacher. English is the current production slice. French requires qualified human review before a production claim, and mobile delivery remains future work.

### What is the Québec connection?

Problem structure and topic coverage draw from public Québec secondary mathematics program and examination material. MAESTRO emphasizes mathematical reasoning and competency-oriented practice. It is an independent research prototype and is not endorsed by the Gouvernement du Québec.

Official references:

- [Québec secondary mathematics programs](https://www.quebec.ca/en/education/preschool-elementary-and-secondary-schools/programs-training-evaluation/quebec-education-program/secondary/mathematics)
- [Ministerial examinations and evaluation of learning](https://www.quebec.ca/en/education/preschool-elementary-and-secondary-schools/programs-training-evaluation/ministerial-examinations-evaluation-learning/ministerial-examinations/about)
- [Québec evaluation frameworks](https://www.quebec.ca/en/education/preschool-elementary-and-secondary-schools/programs-training-evaluation/ministerial-examinations-evaluation-learning/evaluation-frameworks/elementary-secondary-school)

## Manual Installation

Use this path only if you intentionally want to bypass the one-click installer.

### 1. Clone the repository

```bash
git clone https://github.com/ElefanteAI/Maistro.git
cd Maistro
```

### 2. Install Node.js

MAESTRO requires Node.js 18 or newer.

```bash
node --version
```

### 3. Install dependencies

```bash
npm install
```

If PowerShell blocks `npm`, use one of these:

```powershell
Set-ExecutionPolicy -Scope CurrentUser -ExecutionPolicy RemoteSigned
```

```powershell
npm.cmd install
```

### 4. Create `.env`

```bash
cp .env.example .env
```

### 5. Configure your provider

Option A: Ollama local default

```bash
ollama pull gemma4:e2b-it-qat
```

```dotenv
DEFAULT_PROVIDER=ollama
OLLAMA_MODEL=gemma4:e2b-it-qat
OLLAMA_BASE_URL=http://127.0.0.1:11434
```

Option B: DeepSeek development proof

```dotenv
DEEPSEEK_API_KEY=your-deepseek-key
DEEPSEEK_MODEL=deepseek-v4-flash
DEFAULT_PROVIDER=deepseek
```

Direct DeepSeek mode is kept for development proof and pinned to `deepseek-v4-flash`; Pro, thinking, reasoner, and reasoning overrides are not used.

Option C: OpenAI developer option

```dotenv
OPENAI_API_KEY=your-openai-key
OPENAI_MODEL=gpt-5.4-nano-2026-03-17
DEFAULT_PROVIDER=openai
```

Option D: xAI Grok developer option

```dotenv
XAI_API_KEY=xai-your-key-here
XAI_MODEL=grok-4.20-0309-non-reasoning
XAI_REASONING_EFFORT=none
DEFAULT_PROVIDER=xai
```

Option E: OpenRouter legacy/optional router

```dotenv
OPENROUTER_API_KEY=your-openrouter-key
OPENROUTER_MODEL=deepseek/deepseek-v4-flash
DEFAULT_PROVIDER=openrouter
```

### 6. Start the app

```bash
npm start
```

Expected server output includes:

```text
Loaded <discovered count> cartridges total
MAESTRO running on http://127.0.0.1:3001
```

## Verifying A Successful Install

Browser check:

- an Activity Library that discovers available levels, topics, and activities
- a focused Student View with the selected problem, diagram when present, Socratic conversation, current activity context, progress, and **Change activity**
- no provider controls, answer-bearing data, full concept graph, or Tutor analytics in Student View
- after at least one student turn, changing activities asks for confirmation and preserves that activity for later resume
- after mastery, **Activity complete** offers **Choose another activity**, **Next in _topic_** when available, or an explicit **Explore _next level_** only at the catalog boundary

An authenticated local owner can additionally use **Review as tutor** to observe the same synthetic session. Tutor View is not part of the unauthenticated student success check.

Health endpoint:

```bash
curl http://127.0.0.1:3001/api/health
```

Expected fields include `ok: true`, a positive `cartridges_loaded` count discovered from the installed bank, and `provider: "ollama"` for the default local path.

If you are using a cloud provider, `provider` is `xai`, `deepseek`, `openai`, or `openrouter` instead.

Local model check:

```bash
ollama show gemma4:e2b-it-qat
```

## Troubleshooting

### Local model is missing

Root cause: the configured Ollama model is missing or was removed after installation.

Check:

```bash
ollama show gemma4:e2b-it-qat
```

If needed, run:

```bash
ollama pull gemma4:e2b-it-qat
```

### `.env` is missing or wrong

Root cause: setup did not complete or the configuration file was edited incorrectly.

Fix:

- rerun `install.bat` or `bash install.sh`
- or rebuild `.env` from `.env.example`

The current installer preserves valid existing values on rerun.

### Ollama is configured but does not respond

Check:

```bash
curl http://127.0.0.1:11434/api/version
```

If needed:

```bash
ollama serve
```

### Port 3001 is already in use

For an installed Windows copy, open Start and choose **Stop MAESTRO**, wait for the success confirmation, then launch it again. Repair and uninstall call the same shutdown engine.

For a source install:

```powershell
py start.py --stop
```

Then use `start.bat` on Windows or the platform launcher below. Do not force-stop an arbitrary process merely because it owns port 3001; the shared launcher records which MAESTRO processes it owns and leaves a pre-existing Ollama service alone.

macOS and Linux source install:

```bash
python3 start.py --stop
```

### MAESTRO opened, but an older launcher still showed an error

A second launch can intentionally replace the existing local server. The shared launcher waits for the replacement server and treats a healthy handoff as success. If a current build still shows an error, read `.maestro-launch-status.txt` and `.maestro-launch.log`; do not reinstall when the status says `state=running`.

### The installer terminal is gone

Do not guess.

Read these files in order:

1. `.maestro-setup.log`
2. `.maestro-install-summary.txt`
3. `.maestro-install.log`
4. `.maestro-launch-status.txt`
5. `.maestro-launch.log`

## Environment Variables Reference

All configuration lives in `.env` at the repository root.

| Variable | Default | Required | Purpose |
|---|---|---|---|
| `XAI_API_KEY` | `placeholder` | Only for xAI mode | xAI API key |
| `XAI_MODEL` | `grok-4.20-0309-non-reasoning` | No | xAI model name |
| `XAI_BASE_URL` | `https://api.x.ai/v1` | No | xAI API base URL |
| `XAI_REASONING_EFFORT` | `none` | No | xAI reasoning effort override; keep `none` for the non-reasoning model |
| `DEEPSEEK_API_KEY` | `placeholder` | Only for DeepSeek mode | DeepSeek API key |
| `DEEPSEEK_MODEL` | `deepseek-v4-flash` | No | Direct DeepSeek model name; only `deepseek-v4-flash` is allowed |
| `DEEPSEEK_BASE_URL` | `https://api.deepseek.com` | No | DeepSeek OpenAI-compatible API base URL |
| `OPENAI_API_KEY` | `placeholder` | Only for OpenAI mode | OpenAI API key |
| `OPENAI_MODEL` | `gpt-5.4-nano-2026-03-17` | No | OpenAI model snapshot |
| `OPENAI_BASE_URL` | `https://api.openai.com/v1` | No | OpenAI API base URL |
| `OPENROUTER_API_KEY` | `placeholder` | Only for OpenRouter mode | OpenRouter API key |
| `OPENROUTER_MODEL` | `deepseek/deepseek-v4-flash` | No | OpenRouter model slug |
| `OPENROUTER_BASE_URL` | `https://openrouter.ai/api/v1` | No | OpenRouter OpenAI-compatible API base URL |
| `OPENROUTER_HTTP_REFERER` | empty | No | Optional OpenRouter ranking header |
| `OPENROUTER_TITLE` | `MAESTRO` | No | Optional OpenRouter ranking title |
| `OLLAMA_BASE_URL` | `http://127.0.0.1:11434` | No | Local Ollama endpoint |
| `OLLAMA_MODEL` | `gemma4:e2b-it-qat` | No | Local model in the 6.11.0 Expert Preview. Existing installs preserve their configured override. |
| `DEFAULT_PROVIDER` | `ollama` on new installs | Yes | Active provider |
| `MAESTRO_LLM_PRIMARY` | `true` in `.env.example`; implicit `true` on student plane when unset | No | The configured local model teaches on student UI; cartridge scripts are rare fallback. Set `false` for scaffold-first legacy routing. |
| `MAESTRO_TUTOR_PROFILE` | `local` in `.env.example` | No | `local` → configured Ollama model · `test` → Ollama · `production` → DeepSeek (coach/sim; student plane still uses `local` when LLM-primary) |
| `MAESTRO_IDLE_ROUTE_LLM` | unset (inherits LLM-primary default) | No | Force idle/stuck turns to the configured LLM (`true`) or cartridge scaffold (`false`) |
| `MAESTRO_TUTOR_BRIEF` | `on` | No | Keeps the TutorBrief prompt block enabled for v7 LLM-primary tutoring. Set `off` only for legacy comparison. |
| `MAESTRO_TUTOR_TOKEN` | auto-generated on first boot if omitted | Yes for Tutor View | Shared secret for tutor-only APIs (`X-Maestro-Tutor-Token`). Share only with coaches/tutors. |
| `PORT` | `3001` | No | Server port |

Minimal xAI configuration:

```dotenv
XAI_API_KEY=xai-your-key-here
DEFAULT_PROVIDER=xai
```

Minimal DeepSeek configuration:

```dotenv
DEEPSEEK_API_KEY=your-deepseek-key
DEFAULT_PROVIDER=deepseek
```

Minimal OpenAI configuration:

```dotenv
OPENAI_API_KEY=your-openai-key
DEFAULT_PROVIDER=openai
```

Minimal OpenRouter configuration:

```dotenv
OPENROUTER_API_KEY=your-openrouter-key
DEFAULT_PROVIDER=openrouter
```

Minimal Ollama configuration:

```dotenv
DEFAULT_PROVIDER=ollama
```

## Launching Later

Use the platform launcher instead of reinstalling:

- Windows executable install: desktop or Start menu `MAESTRO` shortcut
- Windows source install: `start.bat`
- macOS and Linux: `bash start.sh`

The launcher checks `.env`, checks Node.js, checks Ollama, verifies the configured local model, and starts MAESTRO only after local-mode readiness passes.

## Stopping MAESTRO and Cleaning an Install

For the Windows executable install, open Start and choose **Stop MAESTRO**. It closes the launcher, local Node.js server, duplicate MAESTRO processes, and only an Ollama service that MAESTRO itself started. Wait for the confirmation before deleting files.

Repair and Windows uninstall run the same shutdown automatically. Uninstall is available under Windows Settings > Apps > Installed apps. It removes the entire per-user MAESTRO application folder after its uninstaller exits. A model downloaded by this MAESTRO installation is removed only when its recorded name and digest still match; Ollama itself and unrelated models are kept. If the configured model existed before MAESTRO managed it, uninstall names that exact model and asks whether to remove it; **No** preserves it.

For a source install:

```powershell
py start.py --stop
```

Successful shutdown is recorded as `state=stopped` in `.maestro-launch-status.txt`. If an old empty browser session reappears after reinstall, choose **Restart activity** once to rotate away from the phantom snapshot.

## Recommended Path Summary

Windows:

1. Download the native x64 or ARM64 setup.
2. Run the setup.
3. For an unsigned private test, approve the SmartScreen warning. The supported setup does not request Administrator elevation.
4. Wait for the progress window and model download.
5. Let the browser open.
6. Choose Level → Topic → Activity and begin in Student View.
7. Use the MAESTRO shortcut later; use Start > **Stop MAESTRO** when finished.

macOS and Linux:

1. Clone the repo.
2. Run `bash install.sh`.
3. Wait for the five install steps.
4. Let the browser open.
5. Use `bash start.sh` later.
