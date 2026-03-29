# Pristine Windows Validation Runbook

Use this runbook to validate the MAESTRO one-click installer on a truly new Windows environment.

## Goal

Prove that a first-time Windows user can:

- download or clone MAESTRO
- run `install.bat`
- approve UAC
- complete the full install
- launch MAESTRO successfully

with comprehensive logs saved for postmortem debugging.

## Required Environment

Use a fresh Windows VM or cloud image with these assumptions:

- no Python installed
- no Node.js installed
- no Ollama installed
- no MAESTRO-specific environment variables
- default PowerShell execution policy
- standard Windows Defender and UAC enabled

## Validation Steps

1. Create or boot a pristine Windows VM.
2. Download or clone the repository.
3. Open the project folder in File Explorer.
4. Start the install using `install.bat`.
5. Approve the UAC prompt.
6. Choose one provider path:
   - paste a real xAI key, or
   - press Enter for local Ollama mode
7. Wait for the installer to finish.
8. Confirm the browser opens or the launcher reports `MAESTRO is running`.

## Files To Collect

Collect these files from the project root after the run:

- `.maestro-install-status.txt`
- `.maestro-install-summary.txt`
- `.maestro-install.log`
- `.maestro-launch-status.txt`
- `.maestro-launch.log`
- `.env`

If the install fails before launch, the first four files are still required.

## Success Criteria

The run passes if all of these are true:

- `install.bat` completed without manual repair steps
- `.maestro-install-summary.txt` shows all install checkpoints completed
- `.maestro-launch-status.txt` shows `state=running`
- MAESTRO is reachable at `http://localhost:3001`
- local mode only: Ollama is reachable at `127.0.0.1:11434`

## Failure Triage Order

If the run fails, inspect in this order:

1. `.maestro-install-summary.txt`
2. `.maestro-install.log`
3. `.maestro-launch-status.txt`
4. `.maestro-launch.log`

## What To Record In A Bug Report

Include:

- Windows edition and version
- whether UAC prompt appeared
- whether UAC was approved
- whether cloud mode or local mode was selected
- the last completed checkpoint from `.maestro-install-summary.txt`
- the last 100 lines of `.maestro-install.log`
- the full contents of `.maestro-launch-status.txt`
- the last 100 lines of `.maestro-launch.log`

## Why This Matters

Clean-folder validation on an already prepared machine is useful, but it is not the same as a pristine Windows validation.

This runbook closes that gap by standardizing how to test and how to collect evidence when the installer succeeds or fails.