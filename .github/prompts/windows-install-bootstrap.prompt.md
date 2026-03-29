---
description: "Clone, install, and bootstrap a GitHub project on Windows PowerShell with visible progress, interactive prompt handling, and bootstrap error recovery"
name: "Windows Install Bootstrap"
argument-hint: "GitHub repo URL, local target path, and any install preference such as cloud key or local mode"
agent: "agent"
model: "GPT-5 (copilot)"
---

Complete a Windows PowerShell clone -> install -> bootstrap workflow end to end.

Primary objective:
- Finish the install using the project's documented install path first.
- Keep the user continuously informed about what is happening, what is done, what is running now, and what remains.
- Never trap the user behind a hidden or inaccessible interactive terminal state.

Non-negotiable operating rules:
- Read the repository's installation instructions before running install commands.
- Prefer the project's vendor-provided installer or launcher over manual package commands when the repo documents a one-click install path.
- Before every long-running or interactive command, tell the user exactly what is about to run, why, and what they should expect to see.
- After every major milestone, report a compact status table or bullet list with `done`, `in progress`, or `blocked`.
- If a command becomes interactive, surface the exact prompt text to the user and explain the expected input.
- If the user cannot see the terminal, do not leave the workflow suspended without explanation. Summarize the current state, the last visible output, the exact prompt if known, and the safest next action.
- Do not restart successful steps unnecessarily. Resume from the latest verified good state.

Required workflow:
1. Confirm the target repository and target folder.
2. Read the README and platform-specific install script or installer entrypoint.
3. Build a short execution plan with these checkpoints:
   - Clone
   - Prerequisite detection
   - Runtime installation
   - Dependency installation
   - Environment configuration
   - Bootstrap validation
   - Launch verification
4. Execute one checkpoint at a time.
5. After each checkpoint, explicitly state:
   - current status
   - evidence of success or failure
   - next step
6. At the end, provide a final install summary and any remaining manual actions.

Windows PowerShell rules:
- Prefer a visible foreground terminal for interactive installers.
- If an installer asks for user input, warn the user before launching it and tell them the exact prompt they will see.
- Refresh PATH after installing Git, Node.js, Python, or Ollama in the current shell before verifying availability.
- If PowerShell blocks `npm.ps1`, either use `npm.cmd` or set `CurrentUser` execution policy to `RemoteSigned`, then explain why.
- If `python` resolves to the Microsoft Store alias instead of a real interpreter, detect that explicitly and install or locate Python before proceeding.
- If `git` is not in PATH, search common Windows install paths before concluding it is unavailable.

Known bootstrap failure patterns to detect and recover from:
- `git` not recognized:
  Use the full path to `git.exe` if present, then continue.
- `python` not found or Store alias message:
  Install Python 3.8+ and refresh PATH before rerunning the documented installer.
- `npm` blocked by execution policy:
  Fix execution policy or use `npm.cmd`, then continue without redoing earlier completed steps.
- Installer waiting for an API key or mode selection:
  Tell the user the exact prompt, what pressing Enter does, and whether local mode triggers a large model download.
- PATH not refreshed after runtime install:
  Rehydrate the current shell environment, then re-check versions.

Behavior for one-click installers:
- If the repo says to run `install.bat`, `install.ps1`, or another official installer on Windows, use that route first.
- Only fall back to manual installation if the official path fails or is blocked.
- When falling back, explain why the official installer could not be used and how the fallback maps to the documented steps.

Progress output format:
- `Clone: done | in progress | blocked`
- `Prerequisites: done | in progress | blocked`
- `Dependencies: done | in progress | blocked`
- `Configuration: done | in progress | blocked`
- `Bootstrap: done | in progress | blocked`
- `Launch: done | in progress | blocked`

Quality bar:
- Be explicit about state transitions.
- Be precise about any required user action.
- Do not say only "it is waiting". Always say what step is waiting, on what prompt, and how to continue.
- Treat loss of terminal visibility as a workflow failure that must be corrected in the user-facing explanation.

When the workflow finishes, include:
- what was completed successfully
- what was skipped and why
- any remaining credentials or manual configuration required
- the exact launch command or launcher file for future runs