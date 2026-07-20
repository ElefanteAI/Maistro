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
- Local mode needs about 12 GB total for Ollama plus the recommended `gemma3n:e2b` model.
- The installer verifies that Ollama and the configured local model are installed and available before it marks setup complete.
- On Windows, the installer still requires Administrator approval for first-run prerequisite repair.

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

1. Download the x64 or ARM64 setup matching the computer from GitHub Releases.
2. Double-click it and approve the UAC prompt.
3. Wait for the progress window to complete all phases, including the large local model download.
4. Let the launcher open MAESTRO in your browser.
5. If you want a cloud provider, add the provider key in the in-app key modal after launch.
6. Use the desktop or Start menu shortcut for later launches.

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
install.bat
```

```powershell
$env:MAESTRO_DEEPSEEK_API_KEY = 'your-deepseek-key'
install.bat
```

```powershell
$env:MAESTRO_OPENAI_API_KEY = 'your-openai-key'
install.bat
```

```powershell
$env:MAESTRO_OPENROUTER_API_KEY = 'your-openrouter-key'
install.bat
```

```powershell
$env:MAESTRO_PROVIDER = 'ollama'
install.bat
```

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
ollama pull gemma3n:e2b
```

```dotenv
DEFAULT_PROVIDER=ollama
OLLAMA_MODEL=gemma3n:e2b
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
Loaded 47 cartridges total
MAESTRO running on http://localhost:3001
```

## Verifying A Successful Install

Browser check:

- left column with Sec 3 and Sec 4 questions
- center tutoring panel with problem text and chat
- right concept tracker panel

Health endpoint:

```bash
curl http://localhost:3001/api/health
```

Expected fields include:

```json
{
  "ok": true,
  "cartridges_loaded": 47,
  "provider": "ollama"
}
```

If you are using a cloud provider, `provider` is `xai`, `deepseek`, `openai`, or `openrouter` instead.

Local model check:

```bash
ollama show gemma3n:e2b
```

## Troubleshooting

### Local model is missing

Root cause: the configured Ollama model is missing or was removed after installation.

Check:

```bash
ollama show gemma3n:e2b
```

If needed, run:

```bash
ollama pull gemma3n:e2b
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

Windows PowerShell:

```powershell
Get-NetTCPConnection -LocalPort 3001 | ForEach-Object { Stop-Process -Id $_.OwningProcess -Force }
```

macOS and Linux:

```bash
lsof -ti :3001 | xargs kill -9
```

### The installer terminal is gone

Do not guess.

Read these files in order:

1. `.maestro-install-summary.txt`
2. `.maestro-install.log`
3. `.maestro-launch-status.txt`
4. `.maestro-launch.log`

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
| `OLLAMA_MODEL` | `gemma3n:e2b` | No | Local model name. Existing installs preserve their configured override. |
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

## Recommended Path Summary

Windows:

1. Download the native x64 or ARM64 setup.
2. Run the setup.
3. Approve UAC.
4. Wait for the progress window and model download.
5. Let the browser open.
6. Use the MAESTRO shortcut later.

macOS and Linux:

1. Clone the repo.
2. Run `bash install.sh`.
3. Wait for the five install steps.
4. Let the browser open.
5. Use `bash start.sh` later.
