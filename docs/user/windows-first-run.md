# Windows First-Run Guide

> **Question answered:** What does a first-time Windows user do from download through first launch?
> **Authority:** Canonical Windows first-run instructions

This guide is for a new Windows user who wants the simplest possible MAESTRO install.

## What you do

1. Download or clone the MAESTRO folder.
2. Open the MAESTRO folder in File Explorer.
3. Double-click `install.bat`.
4. When Windows shows the User Account Control prompt, click `Yes`.
5. Keep the installer window open.
6. Wait for the five install steps to finish.
7. Let MAESTRO open in your browser.
8. If you want cloud mode, use the in-app provider/key modal after launch.

That is the full first-run process.

## Why Administrator access is required

On Windows, the installer may need to install or repair:

- Python
- Node.js
- Ollama
- PATH updates needed for those tools to work immediately

For that reason, the installer must run with Administrator privileges.

## What MAESTRO installs for you

The one-click installer can install or configure:

- Python 3.8+
- Node.js 18+
- npm dependencies
- Ollama for local mode
- the recommended local model `gemma3n:e2b` if it is missing
- the project `.env` configuration

## What you will see on screen

The installer window shows five numbered steps:

1. Node.js
2. Project dependencies
3. Ollama
4. AI model
5. Configuration

If the local model is missing, the installer downloads and verifies it before setup is considered complete.
The launcher also blocks local mode until the configured model is ready.

## Files that show progress

The installer writes these files in the MAESTRO folder:

- `.maestro-install-status.txt`
- `.maestro-install-summary.txt`
- `.maestro-install.log`
- `.maestro-launch-status.txt`
- `.maestro-launch.log`

If the window disappears or closes, these files are the source of truth.

## What counts as success

The install succeeded when:

- the browser opens to `http://localhost:3001`
- the launcher says MAESTRO is running
- `.env` exists in the project root
- `.maestro-install-summary.txt` shows the installer phases completed
- `.maestro-launch-status.txt` shows `state=running`

## If something goes wrong

Read these files first:

1. `.maestro-install-summary.txt`
2. `.maestro-install.log`
3. `.maestro-launch-status.txt`
4. `.maestro-launch.log`

For a clean validation on a fresh Windows machine or VM, use [docs/developer/windows-pristine-validation.md](../developer/windows-pristine-validation.md).

If the installer does not continue past UAC, close it and try again by right-clicking `install.bat` and choosing `Run as administrator`.

## Future launches

After the first install, launch MAESTRO by double-clicking `start.bat`.

You only need the installer again if you want to repair or rebuild the setup.
