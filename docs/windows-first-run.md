# Windows First-Run Guide

This guide is for a brand-new Windows user who wants the simplest possible MAESTRO install.

## What you do

1. Download the MAESTRO folder or clone it from GitHub.
2. Open the MAESTRO folder in File Explorer.
3. Double-click `install.bat`.
4. When Windows shows the User Account Control prompt, click `Yes`.
5. Keep the installer window open.
6. When asked for an xAI key:
   - paste your key and press Enter for cloud mode, or
   - press Enter with nothing typed for free local mode
7. Wait until MAESTRO launches in your browser.

That is the full first-run process.

## Why Administrator access is required

On Windows, the one-click installer may need to install system software and repair missing prerequisites.

That includes:

- Python
- Node.js
- Ollama
- PATH updates required for those tools to work immediately

For that reason, the installer must run with Administrator privileges.
If you start it normally, MAESTRO will request elevation and Windows will show a UAC prompt.

## What MAESTRO installs for you

On Windows, the one-click installer can install or configure:

- Python 3.8+
- Node.js 18+
- npm dependencies
- Ollama, if you choose local mode
- the local model `qwen3.5:9b`, if you choose local mode
- the project `.env` configuration

## What you will see on screen

The installer window stays open and shows a numbered process:

1. Provider selection
2. Node.js
3. Project dependencies
4. Ollama
5. AI model
6. Configuration
7. Launch

If you choose local mode, the AI model step can take the longest.

## Files that show progress

The installer writes these files in the MAESTRO folder while it runs:

- `.maestro-install-status.txt`
  - current phase only
- `.maestro-install-summary.txt`
  - all checkpoints with `pending`, `in-progress`, or `done`
- `.maestro-install.log`
  - readable installer transcript with environment snapshot and step-by-step events
- `.maestro-launch-status.txt`
  - launcher and server state
- `.maestro-launch.log`
  - launcher transcript with environment snapshot and startup events

If the terminal disappears or you close it by mistake, these files tell you exactly what happened.

## What counts as success

You know the install succeeded when:

- the browser opens to `http://localhost:3001`
- the launcher says MAESTRO is running
- `.env` exists in the project root
- `.maestro-install-summary.txt` shows all install checkpoints completed

## If something goes wrong

Open these files first:

1. `.maestro-install-summary.txt`
2. `.maestro-install.log`
3. `.maestro-launch-status.txt`
4. `.maestro-launch.log`

These files are the source of truth for support and debugging.

For release validation on a truly new Windows machine or VM, use:

- [docs/windows-pristine-validation.md](docs/windows-pristine-validation.md)

If the installer does not continue past the UAC step, close it and try again by right-clicking `install.bat` and choosing `Run as administrator`.

## Future launches

After the first install, launch MAESTRO by double-clicking:

- `start.bat`

You do not need to run the installer again unless you want to change or repair the setup.