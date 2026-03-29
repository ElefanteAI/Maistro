# Installation Guide

MAESTRO supports two installation paths:

| Method | Best for | Result |
|---|---|---|
| One-click installer | Most users | Installs prerequisites, dependencies, configuration, and launches the app |
| Manual installation | Developers | Installs the app with direct control over each step |

This guide matches the actual repository scripts:

- `install.bat` and `install.sh` are the official installer entrypoints
- both call the shared cross-platform installer in `install.py`
- `start.bat` and `start.sh` are the official launch entrypoints
- both call the shared launcher in `start.py`

## Before You Start

Choose your AI provider:

| Provider | Best for | Internet required | Extra download | What you need |
|---|---|---|---|---|
| xAI Grok | Best quality, fastest setup | Yes | No large model download | An xAI API key |
| Ollama | Free local mode | No, after install | Yes, about 6.6 GB for the model | Enough disk space |

Important notes:

- Local Ollama mode downloads the Ollama runtime plus the `qwen3.5:9b` model.
- Plan for about 8 GB of free disk space if you choose local mode.
- The installer asks exactly one question: your xAI API key. If you press Enter with no key, it switches to local Ollama mode automatically.
- On Windows, the installer runs with Administrator privileges and will request UAC approval if needed.

## One-Click Install

This is the recommended path.

### What the installer does

The one-click installer runs these checkpoints in order:

| Checkpoint | What happens |
|---|---|
| Python bootstrap | Windows launcher finds or installs Python 3.8+ if needed |
| Step 1 | Installs or verifies Node.js 18+ |
| Step 2 | Runs `npm install` |
| Step 3 | Installs Ollama if you chose local mode |
| Step 4 | Downloads `qwen3.5:9b` if you chose local mode |
| Step 5 | Writes `.env` automatically |
| Launch | Starts MAESTRO using the shared launcher |

### Windows

If this is your first time on Windows, start here:

- [docs/windows-first-run.md](docs/windows-first-run.md)
- [docs/windows-pristine-validation.md](docs/windows-pristine-validation.md)

#### Recommended workflow

1. Clone the repository or download the ZIP.
2. Open the project folder in File Explorer.
3. Double-click `install.bat`.
4. When Windows shows the User Account Control prompt, click `Yes`.
5. Wait for the terminal window titled `MAESTRO Installer`.
6. When prompted, either:
   - paste your xAI API key and press Enter, or
   - press Enter with no input to use local Ollama mode
7. Let the installer finish.
8. For future launches, double-click `start.bat`.

During install, the current phase is also written to `.maestro-install-status.txt` in the project root.
The full checkpoint list is written to `.maestro-install-summary.txt`.
The readable installer transcript is written to `.maestro-install.log` and includes an environment snapshot plus step-by-step events.
The launcher also writes `.maestro-launch-status.txt` and `.maestro-launch.log`, including launch environment and startup events.

#### What you should see

The Windows installer is interactive and visible. You should see:

1. Python detection or Python installation if missing
2. A prompt that looks like this:

```text
x.ai API Key (press Enter for local Ollama + qwen3.5:9b):
```

3. A numbered install sequence similar to this:

```text
Step 1/5  Node.js
Step 2/5  Project dependencies
Step 3/5  Ollama
Step 4/5  AI model (qwen3.5:9b)
Step 5/5  Configuration
```

4. A final launch message indicating MAESTRO is starting

#### Windows status checklist

Use this if you need to understand progress while the installer is running:

| Area | Meaning |
|---|---|
| Clone | Repository is present locally |
| Prerequisites | Python and Node.js are installed and visible in the current shell |
| Dependencies | `npm install` completed |
| Configuration | `.env` was written |
| Bootstrap | Ollama and model setup completed if local mode was selected |
| Launch | The server started and the browser opened |

#### Windows visibility and safety notes

- If the terminal opens and closes too fast, do not guess. Run `install.bat` from Command Prompt so the output stays visible.
- If the installer is waiting for input, the only expected prompt is the xAI key prompt shown above.
- If you cannot see the terminal window, the install is not safely recoverable by guesswork. Re-open the installer in a visible terminal rather than assuming it is complete.
- If you choose local mode by pressing Enter, expect a larger download and a longer wait during the model step.
- If you lose the installer window, check `.maestro-install-status.txt` for the last recorded phase.
- If Windows asks for Administrator permission, approve the UAC prompt so the installer can add missing prerequisites safely.

#### If you prefer Command Prompt or PowerShell

From the project root:

```bat
install.bat
```

That is still the official installer path on Windows.

For the safest first run, right-click `install.bat` and choose `Run as administrator`.

#### Optional non-interactive override

If you are launching the installer from another tool and need to avoid the provider prompt, you can preselect the mode with environment variables:

```powershell
$env:MAESTRO_PROVIDER = 'ollama'
install.bat
```

or:

```powershell
$env:MAESTRO_XAI_API_KEY = 'xai-your-key-here'
install.bat
```

`MAESTRO_PROVIDER=xai` is not valid by itself and must be paired with `MAESTRO_XAI_API_KEY`.

### macOS and Linux

From the project root:

```bash
bash install.sh
```

You will be asked the same one question about the xAI API key. After that, the installer completes the same shared five-step flow used on Windows.

For future launches:

```bash
bash start.sh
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

Verify your version:

```bash
node --version
```

### 3. Install dependencies

```bash
npm install
```

On Windows PowerShell, if `npm` is blocked by execution policy, use one of these fixes:

```powershell
Set-ExecutionPolicy -Scope CurrentUser -ExecutionPolicy RemoteSigned
```

or:

```powershell
npm.cmd install
```

### 4. Create `.env`

Copy the template:

```bash
cp .env.example .env
```

On Windows Command Prompt:

```bat
copy .env.example .env
```

On Windows PowerShell:

```powershell
Copy-Item .env.example .env
```

### 5. Configure your provider

#### Option A: xAI Grok

Edit `.env` so it contains at least:

```dotenv
XAI_API_KEY=xai-your-key-here
DEFAULT_PROVIDER=xai
```

The default model and base URL already match the app defaults:

```dotenv
XAI_MODEL=grok-4-1-fast-reasoning
XAI_BASE_URL=https://api.x.ai/v1
```

#### Option B: Ollama

Install Ollama from `https://ollama.com`, then pull the local model:

```bash
ollama pull qwen3.5:9b
```

Edit `.env` so it contains at least:

```dotenv
DEFAULT_PROVIDER=ollama
OLLAMA_MODEL=qwen3.5:9b
OLLAMA_BASE_URL=http://127.0.0.1:11434
```

### 6. Start the app

```bash
npm start
```

Expected server startup output includes:

```text
Loaded 47 cartridges total
MAESTRO running on http://localhost:3001
```

Then open:

```text
http://localhost:3001
```

## Verifying a Successful Install

### Browser check

After launch, you should see:

- a left column with Sec 3 and Sec 4 questions
- a center tutoring panel with problem text and chat
- a right concept tracker panel

### Health endpoint check

You can verify server health directly:

```bash
curl http://localhost:3001/api/health
```

Expected fields include:

```json
{
  "ok": true,
  "cartridges_loaded": 47,
  "provider": "xai"
}
```

If you are using Ollama, `provider` may be `ollama` instead.

## Troubleshooting

### `git` is not recognized on Windows

Git is not on `PATH`.

Try one of these:

- install Git for Windows
- reopen the terminal after installation
- use the full path if Git is already installed, commonly:

```text
C:\Program Files\Git\cmd\git.exe
```

### `python` opens the Microsoft Store or says Python was not found

That means the Windows Store alias was found instead of a real interpreter.

Fix:

1. Install Python 3.8 or newer
2. Reopen the terminal or refresh `PATH`
3. Re-run `install.bat`

The official Windows installer already attempts to install Python automatically before launching `install.py`.

### `npm.ps1` cannot be loaded because running scripts is disabled

This is a PowerShell execution policy issue.

Fix it with either:

```powershell
Set-ExecutionPolicy -Scope CurrentUser -ExecutionPolicy RemoteSigned
```

or use:

```powershell
npm.cmd install
```

### The installer is waiting and I do not know why

In normal operation, the installer asks only one direct question:

```text
x.ai API Key (press Enter for local Ollama + qwen3.5:9b):
```

If you see a pause around this point, it is waiting for your answer.

- paste your xAI key for cloud mode
- press Enter for local mode

### The terminal is not visible

If you cannot see the installer terminal, do not assume the install completed.

Use a visible shell from the project root:

```bat
install.bat
```

That preserves the official workflow while keeping the prompt visible.

### `.env` is missing

The launcher may prompt you to run the installer again if `.env` does not exist.

Fix:

- rerun `install.bat` or `bash install.sh`, or
- create `.env` manually from `.env.example`

### Ollama is configured but does not respond

Check whether the service is running:

```bash
curl http://127.0.0.1:11434/api/version
```

If needed, start it manually:

```bash
ollama serve
```

Then ensure the model exists:

```bash
ollama list
ollama pull qwen3.5:9b
```

### Port 3001 is already in use

On Windows PowerShell:

```powershell
Get-NetTCPConnection -LocalPort 3001 | ForEach-Object { Stop-Process -Id $_.OwningProcess -Force }
```

On macOS or Linux:

```bash
lsof -ti :3001 | xargs kill -9
```

Then relaunch MAESTRO.

### Cartridges fail to load

If the server reports a cartridge JSON error, validate the named file directly:

```bash
node -e "require('./data/cartridges/sec3/s3qXX_name.json')"
```

Replace the filename with the one shown in the server output.

## Environment Variables Reference

All configuration lives in `.env` at the repository root.

| Variable | Default | Required | Purpose |
|---|---|---|---|
| `XAI_API_KEY` | `placeholder` when written by installer | Only for xAI mode | xAI API key |
| `XAI_MODEL` | `grok-4-1-fast-reasoning` | No | xAI model name |
| `XAI_BASE_URL` | `https://api.x.ai/v1` | No | xAI API base URL |
| `OLLAMA_BASE_URL` | `http://127.0.0.1:11434` | No | Local Ollama endpoint |
| `OLLAMA_MODEL` | `qwen3.5:9b` | No | Local model name |
| `DEFAULT_PROVIDER` | `xai` or `ollama` | Yes | Active provider |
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

Use the platform launcher instead of rebuilding the environment:

- Windows: `start.bat`
- macOS and Linux: `bash start.sh`

The launcher checks for `.env`, checks for Node.js, and can reroute you back into the installer if setup is incomplete.

## Recommended Path Summary

If you want the shortest reliable route:

### Windows

1. Clone or unzip the repo
2. Run `install.bat`
3. Paste xAI key or press Enter for local mode
4. Wait for the five installer steps to complete
5. Use `start.bat` for future launches

### macOS and Linux

1. Clone the repo
2. Run `bash install.sh`
3. Paste xAI key or press Enter for local mode
4. Wait for the five installer steps to complete
5. Use `bash start.sh` for future launches
