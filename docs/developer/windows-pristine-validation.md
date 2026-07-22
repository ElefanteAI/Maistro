# Pristine Windows Validation Runbook

> **Question answered:** How is a first-time Windows installation proven on a genuinely clean machine?
> **Authority:** Executable pristine-Windows validation workflow

Use this runbook to validate the MAESTRO one-click installer on a truly new Windows environment.

## Goal

Prove that a first-time Windows user can:

- download the correct native MAESTRO setup
- run the graphical installer
- approve UAC
- complete the install without manual repair
- launch MAESTRO successfully

with logs saved for debugging.

## Required Environment

Run the procedure separately on native x64 and native ARM64 Windows environments with these assumptions:

- no Node.js installed
- no Ollama installed
- no MAESTRO-specific environment variables
- default PowerShell execution policy
- standard Windows Defender and UAC enabled

## Native CI Build Gate

Run the `Windows installers` workflow manually on `main`. It builds one artifact on `windows-2022` x64 and one on `windows-11-arm` ARM64, executes the embedded `--self-test`, and emits a SHA-256 file beside each setup executable. For release-candidate proof, enable `require_signing` and leave `release_tag` blank. The workflow then requires `WINDOWS_SIGNING_PFX_BASE64` and `WINDOWS_SIGNING_PFX_PASSWORD`, verifies both Authenticode signatures, and produces signed artifacts without publishing them. Use those exact artifacts for the pristine-machine checks below. Supplying an existing `release_tag`, or triggering the workflow from a tag, also requires signing and attaches the builds to that release.

## Validation Steps

1. Boot a pristine Windows VM.
2. Download the x64 or ARM64 release asset matching the VM architecture and its `.sha256` file.
3. Verify the setup SHA-256 with `Get-FileHash`.
4. Start the graphical setup.
5. Approve the UAC prompt.
6. Wait for the five install steps to finish.
7. Confirm the browser opens or the launcher reports `MAESTRO is running`.
8. Confirm the desktop and Start menu shortcuts launch the installed app.
9. Rerun setup and confirm repair preserves `.env` and local session insight data.
10. Uninstall from Windows Settings and confirm the app and shortcuts are removed while the Ollama model remains.

## Files To Collect

Collect these files from `%LOCALAPPDATA%\Programs\Maestro` after the run:

- `.maestro-install-status.txt`
- `.maestro-install-summary.txt`
- `.maestro-install.log`
- `.maestro-launch-status.txt`
- `.maestro-launch.log`
- `.env`

If the install fails before launch, the first four files are still required.

## Success Criteria

The run passes if all of these are true:

- the native graphical setup completed without manual repair steps
- `.maestro-install-summary.txt` shows the installer checkpoints completed
- `.maestro-launch-status.txt` shows `state=running`
- MAESTRO is reachable at `http://localhost:3001`
- local mode only: Ollama is reachable at `127.0.0.1:11434`
- local mode only: the configured Ollama model is installed and verified before the launcher reports readiness
- the wrong-architecture installer refuses to proceed with a clear error
- repair preserves `.env`
- uninstall removes MAESTRO registration and shortcuts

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

GitHub Actions additionally builds and executes `--self-test` on `windows-2022` x64 and `windows-11-arm` ARM64. That packaged self-test is a release gate, but it does not replace this pristine first-run test because CI does not download and run the full Ollama model installation path.
