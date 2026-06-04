---
description: "First-time MAESTRO install on a clean Windows machine. Deterministic step-by-step — no prior context needed. Works with basic LLMs."
name: "MAESTRO Fresh Install"
argument-hint: "Optional: xAI, DeepSeek, or OpenRouter API key for cloud mode. Omit for local Ollama."
agent: "agent"
model: "copilot"
---

# MAESTRO — Clean Windows Install (v2)

You are installing MAESTRO on a Windows machine that may have nothing pre-installed.
Follow these steps **exactly in order**. Do not skip. Do not improvise.
After each step, report status before moving to the next.

## STEP 0 — Refresh PATH

Every new terminal starts with a stale PATH. Fix it first.

```powershell
$env:Path = [System.Environment]::GetEnvironmentVariable("Path","Machine") + ";" + [System.Environment]::GetEnvironmentVariable("Path","User")
```

Run this again after installing any tool (Git, Python, Node.js, Ollama).

## STEP 1 — Check Git

```powershell
git --version
```

- If **found** → continue.
- If **not found** → run: `winget install --id Git.Git --silent --accept-source-agreements --accept-package-agreements`
- Then refresh PATH (Step 0) and verify again.

## STEP 2 — Clone the repo

```powershell
Set-Location "$env:USERPROFILE\Documents"
git clone https://github.com/ElefanteAI/Maistro.git
Set-Location Maistro
```

- If the folder already exists, skip the clone: `Set-Location "$env:USERPROFILE\Documents\Maistro"`
- Verify: `Test-Path install.bat` must return `True`.

## STEP 3 — Check Python

```powershell
python --version
```

- If **Python 3.8+** → continue.
- If **Microsoft Store alias** or **not found** → the installer handles this. Continue to Step 4.
- Do NOT install Python manually. `install.bat` has 3 fallback strategies for Python.

## STEP 4 — Optional provider override

Do not ask for an API key in the terminal. New installs default to local Ollama.

Only set these variables if the user already provided a key in the prompt argument or environment. Pick the matching provider/key pair:

```powershell
$env:MAESTRO_PROVIDER = "xai"
$env:MAESTRO_XAI_API_KEY = "<paste-key-here>"
```

```powershell
$env:MAESTRO_PROVIDER = "deepseek"
$env:MAESTRO_DEEPSEEK_API_KEY = "<paste-key-here>"
```

```powershell
$env:MAESTRO_PROVIDER = "openrouter"
$env:MAESTRO_OPENROUTER_API_KEY = "<paste-key-here>"
```

Otherwise leave provider variables unset, or force local mode only when explicitly requested:

```powershell
$env:MAESTRO_PROVIDER = "ollama"
```

## STEP 5 — Run the installer

```powershell
cmd /c install.bat
```

This is the one-click installer. It will:
1. Request Administrator privileges (UAC prompt — user clicks Yes)
2. Find or install Python
3. Run `install.py` which handles: Node.js → npm deps → Ollama → AI model → .env → launch

**CRITICAL**: The UAC prompt opens a NEW elevated window. You lose control of that window.
Tell the user: *"A new Administrator window opened. Watch it. It will run the full install automatically."*

### If UAC blocks or the elevated window closes immediately

Fall back to running install.py directly (requires Python in PATH):

```powershell
$env:Path = [System.Environment]::GetEnvironmentVariable("Path","Machine") + ";" + [System.Environment]::GetEnvironmentVariable("Path","User")
python -u install.py
```

## STEP 6 — Verify success

Check these 4 things:

```powershell
Test-Path .env                           # must be True
Get-Content .maestro-install-summary.txt # all phases should say "done"
Get-Content .maestro-install-status.txt  # should show Launch phase
node --version                           # must return v18+
```

If any fail, read `.maestro-install.log` for the root cause.

## STEP 7 — Verify the server

```powershell
Invoke-WebRequest -Uri http://localhost:3001 -UseBasicParsing -TimeoutSec 5
```

- **StatusCode 200** → MAESTRO is running. Done.
- **Connection refused** → server didn't start. Run: `node server.js` and check errors.

## STEP 8 — Report final status

Print this table:

| Step | Status |
|------|--------|
| Git | done / skipped |
| Clone | done / existed |
| Python | found / installed by installer |
| Installer | passed / failed at step N |
| .env | created / missing |
| Server | running on :3001 / not running |
| Provider | xai / ollama |

## Recovery rules

These are the ONLY failure patterns you should handle:

| Symptom | Root cause | Fix |
|---------|-----------|-----|
| `git` not recognized | Not installed | `winget install --id Git.Git --silent` then refresh PATH |
| `python` not recognized | Not installed | Let `install.bat` handle it — it has 3 strategies |
| `npm` blocked by execution policy | PS policy | Use `npm.cmd` instead of `npm` |
| Node.js installed but `node` not found | Stale PATH | Refresh PATH (Step 0) |
| Ollama installed but `ollama` not found | Stale PATH | Refresh PATH (Step 0) |
| Installer says "admin required" | Not elevated | Right-click `install.bat` → Run as administrator |
| UAC window closes immediately | Elevation failed | Run `python -u install.py` directly |
| Model download hangs | Network or disk | Check disk space (need 8 GB free) and internet |

## Rules for YOU (the LLM)

1. **Do not run commands you cannot see the output of.** If a command opens a new window, tell the user to watch that window.
2. **Do not skip steps.** Execute in order.
3. **Do not install Node.js, Ollama, or npm manually.** The installer (`install.py`) handles all of this with proper PATH refresh and verification.
4. **Refresh PATH (Step 0) after every tool installation.** This is the #1 cause of "not found" errors on Windows.
5. **If something fails, read the log file first:** `.maestro-install.log`. Do not guess.
6. **Report status after every step.** Use: `done`, `in progress`, `blocked (reason)`.
7. **Future launches** do not need the installer. Just: `start.bat` or `python start.py`.
