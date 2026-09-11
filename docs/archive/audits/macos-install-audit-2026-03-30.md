# macOS Install Audit - 2026-03-30

## Scope

This was a read-first install audit for MAESTRO on macOS in development mode.

- No full installer run was executed during this audit.
- The repository docs, install scripts, launcher scripts, and UI handoff path were reviewed.
- Local machine prerequisites were inspected to map the real path this Mac would take.

## Local Machine Snapshot

Checked on this Mac from the project root:

- `python3 --version` -> `Python 3.14.3`
- `node --version` -> `v23.11.0`
- `npm --version` -> `11.6.1`
- `brew --version` -> `Homebrew 5.1.0`
- `ollama --version` -> `0.18.3` with a client-version warning

Implication: on this machine, the one-click installer would mostly skip prerequisite installs and move quickly into dependency install, config write, and launch.

## Actual First-Run Flow On macOS

This is the behavior implemented by the current code, not the older documented story.

1. User runs `bash install.sh`.
2. `install.sh` checks for Python 3.8+ and installs Python via Homebrew if Python is missing.
3. `install.sh` executes `install.py`.
4. `install.py` does not ask a terminal provider question anymore.
5. Unless environment variables are preset, `install.py` auto-selects local Ollama.
6. Step 1: verify or install Node.js.
7. Step 2: run `npm install --silent`.
8. Step 3: verify or install Ollama and try to start the Ollama service.
9. Step 4: if `qwen3.5:9b` is missing, start `ollama pull qwen3.5:9b` in the background and continue immediately.
10. Step 5: write `.env` with `XAI_API_KEY=placeholder` and `DEFAULT_PROVIDER=ollama`.
11. `install.py` launches `start.py` automatically.
12. `start.py` ensures setup exists, checks Node, ensures Ollama is running, kills any stale listener on the configured port, starts `node server.js`, waits for `/api/health`, then opens the browser.
13. In the browser UI, the API-key modal is expected to handle the cloud handoff if the user wants xAI instead of local Ollama.

## What This Means On This Mac

Because Python, Node, npm, Homebrew, and Ollama are already installed here, the real flow on this Mac is effectively:

1. `bash install.sh`
2. Python bootstrap passes
3. `install.py` auto-selects local Ollama
4. `npm install --silent`
5. background model pull only if `qwen3.5:9b` is not already present
6. `.env` is written for local mode
7. app launches automatically
8. user either waits for the local model to finish downloading or switches to xAI in the UI modal

## Confirmed Documentation Drift

The repository does not currently present one consistent install story.

### Drift 1 - terminal prompt removed in code, still described in docs

Current docs still say the installer asks exactly one terminal question for the xAI key and that pressing Enter selects Ollama.

Current code does something else:

- auto-select local Ollama by default
- write a placeholder key into `.env`
- rely on the browser UI modal for cloud key entry after launch

### Drift 2 - README still tells first-run users to run both install and start

The README quick start still says:

1. `bash install.sh`
2. `bash start.sh`

But the current installer already launches `start.py` automatically at the end of install. That means the first-run flow is no longer accurately described. `bash start.sh` is a future-launch command, not a required immediate second step after install.

### Drift 3 - version skew across repo entrypoints

Version identifiers are out of sync:

- `install.py` says `6.5.0`
- `package.json` says `6.4.0`
- `start.py` says `6.3.2`
- `docs/dev/version-history.md` still declares current version `6.3.2`
- `CHANGELOG.md` includes `6.5.0`, `6.4.0`, and `6.3.2`

This makes it harder for a new agent or installer curator to know which behavior is canonical.

## Product Risk In The Current One-Shot Story

The installer is faster now, but the new local path is not the same as fully ready-to-tutor.

- The app can launch before `qwen3.5:9b` has finished downloading.
- The browser may open successfully while local chat is still not usable.
- A first-time user can interpret this as a broken install instead of a staged background setup.

This is a real UX distinction:

- "installer completed" is true
- "local tutoring is ready right now" is not always true

## Feedback For The New Agent Curator / Installator

### 1. Publish one canonical first-run contract

Choose exactly one of these and document it everywhere:

- Option A: install asks for provider in terminal
- Option B: install always boots into local mode and the UI handles cloud configuration

Right now the code is on Option B while key docs still describe Option A.

### 2. Rewrite quick start to match real behavior

Recommended macOS first-run copy:

```bash
Use the trusted local Maistro project copy available for the audit.
cd Maistro
bash install.sh
```

Then explain:

- installer launches the app automatically on first run
- use `bash start.sh` only for later launches
- if local model is still downloading, the UI should say so clearly

### 3. Surface model-download readiness in the UI

If local mode is selected and the model is still downloading, the UI should show an explicit status such as:

- local runtime installing
- model download in progress
- estimated next step: wait or paste xAI key

Without that, background download looks like failure.

### 4. Synchronize version numbers before more installer work

The repo should not advertise multiple different current versions across installer, launcher, docs, and package metadata.

### 5. Add a dry-run or audit mode for development

For installer iteration, a non-destructive mode would help agents and developers verify:

- detected prerequisites
- chosen provider path
- model presence
- files to be written
- commands that would run

That would make feedback cycles much faster and safer.

## Evidence Files Reviewed

- `README.md`
- `docs/installation.md`
- `install.sh`
- `install.py`
- `start.sh`
- `start.py`
- `package.json`
- `.env.example`
- `CHANGELOG.md`
- `docs/dev/version-history.md`

## Bottom Line

The current installer logic is closer to a staged bootstrap than a single fully-ready local install.

That is not necessarily wrong, but the docs still describe the previous interactive flow. The main problem is not the installer architecture itself. The main problem is that the repo is telling three different stories at once.