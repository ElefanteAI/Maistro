# Pristine Windows Validation Runbook

> **Question answered:** How is a first-time Windows installation proven on a genuinely clean machine?
> **Authority:** Executable pristine-Windows validation workflow

Use this runbook to validate the MAESTRO one-click installer on a truly new Windows environment.

## Goal

Prove that a first-time Windows user can:

- download or clone MAESTRO
- run `install.bat`
- approve UAC
- complete the install without manual repair
- launch MAESTRO successfully

with logs saved for debugging.

## Required Environment

Use a fresh Windows VM or cloud image with these assumptions:

- no Python installed
- no Node.js installed
- no Ollama installed
- no MAESTRO-specific environment variables
- default PowerShell execution policy
- standard Windows Defender and UAC enabled

## Validation Steps

1. Boot a pristine Windows VM.
2. Download or clone the repository.
3. Open the project folder in File Explorer.
4. Start the install with `install.bat`.
5. Approve the UAC prompt.
6. Wait for the five install steps to finish.
7. Confirm the browser opens or the launcher reports `MAESTRO is running`.
8. If validating xAI startup, add a real key through the in-app key modal after launch, or preset `MAESTRO_XAI_API_KEY` before running the installer.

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
- `.maestro-install-summary.txt` shows the installer checkpoints completed
- `.maestro-launch-status.txt` shows `state=running`
- MAESTRO is reachable at `http://localhost:3001`
- local mode only: Ollama is reachable at `127.0.0.1:11434`
- local mode only: the configured Ollama model is installed and verified before the launcher reports readiness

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
- the last completed checkpoint from `.maestro-install-summary.txt`
- the full contents of `.maestro-launch-status.txt`
- the last 100 lines of `.maestro-install.log`
- the last 100 lines of `.maestro-launch.log`
- whether the local model was already present, missing, or still downloading

## Why This Matters

Prepared-machine validation is useful, but it does not prove first-run reliability.

This runbook standardizes how to test the full Windows install path and how to collect evidence when it succeeds or fails.
