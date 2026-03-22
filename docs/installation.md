# Installation Guide

**47 cartridges · Sec 3 + Sec 4 CST · Works on macOS, Linux, and Windows**

This guide covers three ways to install MAESTRO:

| Method | Best for | Time |
|---|---|---|
| [**Automatic Installer**](#automatic-installer-recommended) | Everyone — no technical knowledge needed | ~10 min |
| [**Manual (Developer)**](#manual-installation-developers) | Developers who already have Node.js | ~3 min |
| [**Troubleshooting**](#troubleshooting) | Something went wrong | — |

---

## Automatic Installer *(Recommended)*

The installer handles everything: Node.js, npm dependencies, Ollama, the AI model, and your API key. You only need to answer a few prompts.

### Prerequisites

- **Download the project** — either `git clone` or download the ZIP from the GitHub repository page and unzip it
- **macOS / Linux**: nothing else required
- **Windows**: right-click the `.bat` file and choose *Run as Administrator* (needed to install software)

---

### macOS / Linux

Open a terminal in the project folder and run:

```bash
bash install.sh
```

> **Tip — macOS shortcut**: right-click the project folder in Finder → *Open Terminal Here*, then paste the command above.

The installer will walk you through 5 steps with clear prompts:

```
Step 1/5  xAI API key  (collected first — rest of install is fully automatic)
Step 2/5  Node.js
Step 3/5  npm dependencies
Step 4/5  Ollama
Step 5/5  AI model  (qwen3.5:9b — ~6.6 GB, one-time download, skippable)
```

When it finishes, type `Y` to launch MAESTRO immediately, or run it yourself later:

```bash
bash start.sh
```

---

### Windows

1. In File Explorer, open the project folder
2. Double-click **`install.bat`**
3. If Windows asks *"Do you want to allow this app to make changes?"* — click **Yes**
4. Follow the prompts in the terminal window that opens

When the installer finishes, double-click **`start.bat`** to launch MAESTRO at any time.

> **Windows Defender SmartScreen**: If you see a blue warning screen saying *"Windows protected your PC"*, click **More info** → **Run anyway**. This is normal for scripts that aren't code-signed.

---

### What the installer does

| Step | Action |
|---|---|
| 1 | **Asks for your xAI API key** (masked — characters hidden as you type). Writes `.env` immediately so the rest of the install is fully automatic. Press Enter to skip and use Ollama only. |
| 2 | Checks if Node.js ≥ 18 is installed. Installs it if not (via Homebrew on macOS, NodeSource on Linux, winget on Windows) |
| 3 | Runs `npm install` to fetch the 4 project dependencies |
| 4 | Checks if Ollama is installed. Installs and starts it if not (~1.6 GB download) |
| 5 | Asks whether to download the `qwen3.5:9b` model (~6.6 GB). Shows available disk space. You can skip this if you only want to use xAI Grok |

The installer writes a `.env` file with your settings. **It will ask before overwriting an existing `.env`.** Running the installer again is safe.

> **Disk space**: The full install (Ollama + model) downloads ~8 GB total. Make sure you have at least 8 GB free. The model download is skippable if you are using xAI Grok (cloud) exclusively.

---

## Manual Installation *(Developers)*

Use this path if you already have Node.js installed and are comfortable with a terminal.

### 1. Clone or download

```bash
git clone https://github.com/ElefanteAI/Maistro.git
cd Maistro
```

### 2. Install dependencies

```bash
npm install
```

### 3. Create your `.env` file

```bash
cp .env.example .env
```

Then open `.env` and configure your AI provider. Pick one:

---

#### Option A — xAI Grok *(cloud, best quality)*

1. Get an API key from [console.x.ai](https://console.x.ai)
2. Edit `.env`:

```dotenv
XAI_API_KEY=xai-your-key-here
DEFAULT_PROVIDER=xai
```

**Cost**: roughly $0.01–$0.10 per tutoring session. Testing all 47 questions end-to-end typically costs $0.80–$2.00 total.

---

#### Option B — Ollama *(local, free, works offline)*

1. Download and install Ollama from [ollama.com](https://ollama.com)
2. Pull the model (one time, ~6 GB):

```bash
ollama pull qwen3.5:9b
```

3. Edit `.env`:

```dotenv
DEFAULT_PROVIDER=ollama
OLLAMA_MODEL=qwen3.5:9b
```

---

### 4. Start the server

```bash
npm start
```

Expected output:

```
MAESTRO V6 running on port 3001
Loaded 47 cartridges (20 sec3, 27 sec4)
Provider: xai / grok-4-1-fast-reasoning
```

Open **http://localhost:3001** in your browser.

---

## Using MAESTRO for the First Time

When the app opens you'll see three columns:

| Column | What's here |
|---|---|
| **Left** | Question picker — Sec 3 / Sec 4 tabs, 47 questions total, prev/next navigation |
| **Center** | The tutoring area — diagram, problem text, conversation |
| **Right** | Concept tracker — what the student has understood so far |

**To start a session:**

1. Select a question from the left panel
2. MAESTRO opens the problem and asks the student an opening question
3. Type a response in the chat box and press **Send**
4. Nodes in the right panel turn green as understanding is demonstrated

**Switching AI provider**: Use the dropdown at the top of the screen to switch between xAI Grok and Ollama at runtime — no restart needed.

---

## Troubleshooting

### Server won't start

**"Port 3001 is already in use"**

Another process is holding the port. Kill it:

```bash
# macOS / Linux
lsof -ti :3001 | xargs kill -9

# Windows (PowerShell)
Get-NetTCPConnection -LocalPort 3001 | ForEach-Object { Stop-Process -Id $_.OwningProcess -Force }
```

Then run `npm start` again (or `bash start.sh` / `start.bat`).

---

**Server exits silently / immediately (exit code 137)**

This is an out-of-memory kill on macOS. Another Node.js process is likely already running. Kill all Node processes and retry:

```bash
pkill -f node
npm start
```

---

**"Cannot find module" / "require is not defined"**

The `node_modules` folder is missing. Run:

```bash
npm install
```

---

### AI not responding

**"LLM unavailable" banner in the UI**

Check in this order:

1. **Is `.env` present?**
   ```bash
   cat .env          # macOS / Linux
   type .env         # Windows
   ```
   If the file is missing, run `cp .env.example .env` and fill in your key or set `DEFAULT_PROVIDER=ollama`.

2. **xAI key problems** — the key must start with `xai-` and must be on a **single line** in `.env` (no line breaks inside the key). Make sure there are no extra spaces or quotes around it.

3. **Ollama not running** — verify:
   ```bash
   curl http://localhost:11434           # should return "Ollama is running"
   ollama list                           # should show qwen3.5:9b
   ```
   If Ollama isn't running: `ollama serve`
   If the model isn't downloaded: `ollama pull qwen3.5:9b`

4. **Circuit breaker** — after 3 consecutive API failures MAESTRO automatically disables the failing provider. Use the UI dropdown to switch providers, then switch back to reset it.

---

**Tutor gives the same generic hint every turn**

The circuit breaker has triggered and MAESTRO is running in keyword-only mode. Switch the provider in the UI dropdown once to reset it.

---

### Cartridges not loading

**Terminal says "Error loading cartridge" with a filename**

There is a JSON syntax error in that file. To identify it:

```bash
node -e "require('./data/cartridges/sec3/s3qXX_name.json')"
# Replace s3qXX_name.json with the filename shown in the error
```

The error message will show the exact line and column of the problem.

---

### Blank diagram panel

This is intentional for formula-type questions (e.g., algebraic identities). These questions have no geometric diagram — the equation is displayed in the problem text, and the diagram panel is deliberately empty.

---

### Installer-specific issues

**macOS: "bash: permission denied"**

The script file lost its execute permission. Fix it:

```bash
chmod +x install.sh start.sh
bash install.sh
```

**macOS: "zsh: command not found: brew"** (during Node.js install)

Homebrew is not installed. The installer will use the NodeSource apt/dnf method as a fallback on Linux. On macOS without Homebrew, install Homebrew first:

```bash
/bin/bash -c "$(curl -fsSL https://raw.githubusercontent.com/Homebrew/install/HEAD/install.sh)"
```

Then re-run `bash install.sh`.

**Windows: script opens and closes instantly**

The script must be run from an elevated (Administrator) PowerShell or Command Prompt — not double-clicked from File Explorer on all Windows configurations. Right-click `install.bat` → **Run as Administrator**.

**Windows: "running scripts is disabled on this system"**

PowerShell's execution policy is blocking the script. The `.bat` files set `-ExecutionPolicy Bypass` automatically, so use those entry points rather than running the `.ps1` files directly.

---

### Checking the health endpoint

At any time you can verify MAESTRO is running correctly:

```bash
curl http://localhost:3001/api/health
```

Expected response:

```json
{
  "status": "ok",
  "cartridges_loaded": 47,
  "providers": { "xai": true, "ollama": true }
}
```

If `cartridges_loaded` is less than 47, check the server terminal output for JSON parse errors.

---

## Environment Variables Reference

All variables live in `.env` at the project root. The installer writes this file for you. Only set what you need.

| Variable | Default | Required | Description |
|---|---|:---:|---|
| `XAI_API_KEY` | — | If using xAI | Your xAI Grok API key (`xai-…`) |
| `XAI_MODEL` | `grok-4-1-fast-reasoning` | No | Grok model name |
| `XAI_BASE_URL` | `https://api.x.ai/v1` | No | xAI API base URL |
| `OLLAMA_BASE_URL` | `http://127.0.0.1:11434` | No | Local Ollama endpoint |
| `OLLAMA_MODEL` | `qwen3.5:9b` | No | Ollama model to use |
| `DEFAULT_PROVIDER` | `xai` | No | Active provider on startup: `xai` or `ollama` |
| `PORT` | `3001` | No | HTTP port for the MAESTRO server |

**Minimal `.env` for xAI Grok:**
```dotenv
XAI_API_KEY=xai-your-key-here
DEFAULT_PROVIDER=xai
```

**Minimal `.env` for Ollama (no API key needed):**
```dotenv
DEFAULT_PROVIDER=ollama
```

---

## Development Mode

To restart the server automatically whenever you edit `server.js` or any cartridge file:

```bash
npm run dev
```

---

## Production Deployment

If you plan to expose MAESTRO on the internet:

| Concern | Action |
|---|---|
| HTTPS | Put nginx or Caddy in front with TLS — never serve HTTP publicly |
| Rate limiting | Add `express-rate-limit` — 10 req/min per IP is generous |
| CORS | Restrict `Access-Control-Allow-Origin` to your domain |
| Authentication | None built-in — add a reverse-proxy auth layer if exposing publicly |
| Uptime | Use PM2 or systemd so the server restarts if it crashes |

MAESTRO stores **no student data** — sessions are in-memory and lost on restart. There is nothing to protect from a data-persistence standpoint.
