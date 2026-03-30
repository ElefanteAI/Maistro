# Installation Guide

MAESTRO supports two installation paths.

| Method | Best for | Result |
|---|---|---|
| One-click installer | Most users | Installs or repairs prerequisites, writes or repairs `.env`, and launches the app |
| Manual installation | Developers | Installs the app with direct control over each step |

This guide matches the current shared scripts:

- `install.bat` and `install.sh` call `install.py`
- `start.bat` and `start.sh` call `start.py`

## Before You Start

Important facts:

- New installs default to local Ollama mode.
- Rerunning the installer preserves an existing `.env` unless you provide a valid environment override.
- Local mode needs about 8 GB total for Ollama plus the default model.
- The browser can open before the local model finishes downloading.
- On Windows, the installer still requires Administrator approval for first-run prerequisite repair.

Provider selection rules:

- Set `MAESTRO_XAI_API_KEY` before install to force xAI cloud mode.
- Set `MAESTRO_PROVIDER=ollama` before install to force local mode.
- `MAESTRO_PROVIDER=xai` by itself is ignored.
- If you do nothing, MAESTRO starts in local mode on a new install.
- If you already have a valid `.env`, rerunning the installer preserves the current provider, key, model, base URLs, and port.

## One-Click Install

This is the recommended path.

### What the installer does

The one-click installer runs these checkpoints:

| Stage | What happens |
|---|---|
| Python bootstrap | Shell wrapper finds Python 3.8+ or installs it first |
| Step 1 | Verifies or installs Node.js 18+ |
| Step 2 | Runs `npm install` |
| Step 3 | Verifies or installs Ollama for local mode |
| Step 4 | Verifies the configured Ollama model and starts a background download if missing |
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

- [docs/windows-first-run.md](docs/windows-first-run.md)
- [docs/windows-pristine-validation.md](docs/windows-pristine-validation.md)

Recommended workflow:

1. Clone the repository or download the ZIP.
2. Open the project folder in File Explorer.
3. Double-click `install.bat`.
4. Approve the UAC prompt.
5. Wait for the five install steps to complete.
6. Let the launcher open MAESTRO in your browser.
7. If you want xAI, add the key in the in-app key modal after launch, or preset `MAESTRO_XAI_API_KEY` before install.
8. Use `start.bat` for later launches.

What you should see:

```text
Step 1/5  Node.js
Step 2/5  Project dependencies
Step 3/5  Ollama
Step 4/5  AI model
Step 5/5  Configuration
```

If the local model is missing, the launcher warns that local tutoring is not ready yet and starts a background download.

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

If the local model is missing, MAESTRO still opens, but the launcher warns that local tutoring is not ready until the model finishes downloading.

### Optional environment overrides

macOS and Linux:

```bash
export MAESTRO_XAI_API_KEY=xai-your-key-here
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

Option A: xAI Grok

```dotenv
XAI_API_KEY=xai-your-key-here
DEFAULT_PROVIDER=xai
```

Option B: Ollama

```bash
ollama pull qwen3.5:9b
```

```dotenv
DEFAULT_PROVIDER=ollama
OLLAMA_MODEL=qwen3.5:9b
OLLAMA_BASE_URL=http://127.0.0.1:11434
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

If you are using xAI, `provider` is `xai` instead.

Local model check:

```bash
ollama show qwen3.5:9b
```

## Troubleshooting

### The app opened, but local tutoring is not ready

Root cause: the Ollama model is still downloading or missing.

Check:

```bash
ollama show qwen3.5:9b
```

If needed, run:

```bash
ollama pull qwen3.5:9b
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
| `XAI_MODEL` | `grok-4-1-fast-reasoning` | No | xAI model name |
| `XAI_BASE_URL` | `https://api.x.ai/v1` | No | xAI API base URL |
| `OLLAMA_BASE_URL` | `http://127.0.0.1:11434` | No | Local Ollama endpoint |
| `OLLAMA_MODEL` | `qwen3.5:9b` | No | Local model name |
| `DEFAULT_PROVIDER` | `ollama` on new installs | Yes | Active provider |
| `PORT` | `3001` | No | Server port |

Minimal xAI configuration:

```dotenv
XAI_API_KEY=xai-your-key-here
DEFAULT_PROVIDER=xai
```

Minimal Ollama configuration:

```dotenv
DEFAULT_PROVIDER=ollama
```

## Launching Later

Use the platform launcher instead of reinstalling:

- Windows: `start.bat`
- macOS and Linux: `bash start.sh`

The launcher checks `.env`, checks Node.js, checks Ollama, warns if the local model is not ready, and then starts MAESTRO.

## Recommended Path Summary

Windows:

1. Clone or unzip the repo.
2. Run `install.bat`.
3. Approve UAC.
4. Wait for the five install steps.
5. Let the browser open.
6. Use `start.bat` later.

macOS and Linux:

1. Clone the repo.
2. Run `bash install.sh`.
3. Wait for the five install steps.
4. Let the browser open.
5. Use `bash start.sh` later.
