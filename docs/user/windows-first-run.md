# Windows First-Run Guide

> **Question answered:** What does a first-time Windows user do from download through first launch?
> **Authority:** Canonical Windows first-run instructions

This guide is for a new Windows user who wants the simplest possible MAESTRO install.

## What you do

For a public signed release:

1. Open the MAESTRO page on [GitHub Releases](https://github.com/ElefanteAI/Maistro/releases).
2. Download the x64 setup for an Intel/AMD computer, or the ARM64 setup for Windows on ARM. Windows Settings > System > About shows the system type.
3. Double-click the downloaded setup.
4. Keep the MAESTRO progress window open. It explains each phase; the selected package's local-model download is the longest stage.
5. MAESTRO opens in your browser when installation is complete—no separate launch step.
6. On **Choose where to begin**, select a level, a topic, and an authored activity, then begin in Student View.
7. If you were given authenticated Tutor access, choose **Tutor**, enter the supplied password in the popup, and review that same synthetic session after the student run.

That is the full first-run process.

New installations use the local Ollama tutor by default. Cloud-provider configuration is a maintainer/developer operation through the local `.env`; Student View does not request or display provider keys.

## Private Partner Test

Receive the exact candidate and SHA-256 checksum from the MAESTRO maintainer. Most Intel/AMD Windows laptops use the x64 setup; Snapdragon Windows laptops use the ARM64 setup. The filename identifies the candidate version and architecture.

1. Double-click the setup.
2. If Windows displays `Windows protected your PC`, click `More info`, then `Run anyway`.
3. Keep the progress window open until MAESTRO opens in the browser.

The extra Windows warning is expected for a private unsigned test. A public release requires trusted code signing. First install needs a reliable internet connection for Ollama and the selected model, plus at least 15 GB of free disk space. The current 6.12.0 candidate manifest specifies approximately 4.34 GB for the model; the signed release is not yet available.

Tutoring experts should continue with the [Partner Tutoring-Expert Guide](partner-expert-guide.md), which separates software checks from pedagogical evaluation and provides a safe report template.

## No Administrator access required

The graphical setup installs only for the current Windows account:

- MAESTRO and its bundled Node.js runtime go under `%LOCALAPPDATA%\Programs\Maestro`
- Ollama uses its supported per-user Windows installation
- shortcuts and uninstall registration belong to the current user

The supported setup must not request an Administrator password. SmartScreen approval for an unsigned private test is separate from Administrator access.

## What MAESTRO installs for you

The one-click installer can install or configure:

- a private MAESTRO application folder with every current cartridge
- a bundled, architecture-matched Node.js runtime and production dependencies
- an architecture-matched, checksum-verified Ollama runtime
- the checksum-verified `gemma4:e2b-it-qat` local model pinned for the current candidate or matching published release
- the project `.env` configuration
- desktop and Start menu launch shortcuts, plus **Stop MAESTRO** in the Start menu

## What you will see on screen

The graphical progress window reports these engine phases:

1. Node.js
2. Project dependencies
3. Ollama
4. AI model
5. Configuration

If the local model is missing or differs from the release digest, the installer downloads and verifies it before setup is considered complete.
The launcher also blocks local mode until the configured model is ready.

## The guided first experience

The installer pairs every technical phase with a short explanation of what is happening: preparing the local tutoring runtime, installing the local AI runtime, downloading the model, verifying the payload, and opening MAESTRO. The longest download includes light Italian humour, but the status and logs remain exact.

Local Ollama keeps tutoring prompts on this computer by default. The browser also serves its bundled KaTeX, Fraunces, and Manrope assets from the local MAESTRO server, with their license files included in the installation. After the first runtime/model installation, the default learning path does not require a presentation CDN. A deliberately configured cloud tutor remains a networked mode under that provider's terms.

When an older MAESTRO is present, setup checks the registered install location and the current payload folder, runs the same complete shutdown available to the user, then repairs the same user-owned installation. It closes the MAESTRO launcher and local server, plus the Ollama service only when MAESTRO started and recorded it. It preserves `.env` and counter-only session summaries. No Administrator password is required.

After launch, a short guided entry takes the learner through **Level → Topic → Activity**. Levels, topics, and activities come from the installed cartridge bank rather than a hardcoded course list. MAESTRO does not model courses, enrollment, grades, or placement.

The Activity Library leads into a focused Student View containing the problem, source diagram when present, Socratic conversation, current activity context, simple progress, and an always-findable **Change activity** action. Changing active work requires an explicit choice. Completion offers contextual next actions rather than silently moving the learner to another level.

Detailed material about the turn loop, local privacy, cartridge/graph architecture, evidence, repair, Québec context, and product limits remains available through the non-blocking product guide.

The setup itself uses a minimalist MAESTRO design: a small geometric mark, a six-stage rail, precise status copy, and one calm content area. The footer identifies `© 2026 LUMIA&SUBIABRE`.

Authenticated Tutor View is designed for professional interpretation after or alongside a learner session. Its MAESTRO Lens explains the latest turn as:

- what the student demonstrated
- why MAESTRO chose the teaching move
- what evidence or behaviour to watch next

The Lens comes from the authenticated, transcript-free session snapshot. It never converts its counters into a school mark.

The visible **Student / Tutor** switch appears only on an authenticated local-owner launch. Choosing Tutor opens the password popup; cancelling or entering a wrong password leaves the learner in Student View.

Provider controls, answer-bearing data, the full concept graph, and Tutor analytics are not part of Student View.

If the browser is recycling an empty session from an earlier build, MAESTRO rotates to a fresh session and removes only that empty snapshot. A deliberate restart is always available through **Restart activity**.

## Files that show progress

The installer writes these files under `%LOCALAPPDATA%\Programs\Maestro`:

- `.maestro-setup.log`
- `.maestro-install-status.txt`
- `.maestro-install-summary.txt`
- `.maestro-install.log`
- `.maestro-installer-engine.log`
- `.maestro-launch-status.txt`
- `.maestro-launch.log`

If the window disappears or closes, these files are the source of truth.

## What counts as success

The install succeeded when:

- the browser opens to `http://127.0.0.1:3001`
- the launcher says MAESTRO is running
- `.env` exists in the project root
- `.maestro-install-summary.txt` shows the installer phases completed
- `.maestro-launch-status.txt` shows `state=running`
- the Activity Library can open an authored activity through Level → Topic → Activity
- Student View shows the learning workspace without Tutor/Developer controls

If authenticated Tutor access was supplied for the test, success also includes opening the MAESTRO Lens for the same synthetic session. This optional expert check is not required for an ordinary student installation.

## If something goes wrong

Read these files first:

1. `.maestro-setup.log`
2. `.maestro-install-summary.txt`
3. `.maestro-installer-engine.log`
4. `.maestro-install.log`
5. `.maestro-launch-status.txt`
6. `.maestro-launch.log`

For a clean validation on a fresh Windows machine or VM, use [docs/developer/windows-pristine-validation.md](../developer/windows-pristine-validation.md).

If setup asks for an Administrator password, stop and report the installer filename. The supported per-user setup should not request elevation.

## If MAESTRO is already open

Using the shortcut again replaces the existing local server cleanly. The earlier launcher recognizes the healthy replacement and exits without showing a false crash message.

## Stop MAESTRO completely

Open the Windows Start menu and choose **Stop MAESTRO**. A confirmation appears only after the launcher, local Node.js server, and any duplicate MAESTRO processes have closed. If MAESTRO started the Ollama service itself, that owned service closes too; an Ollama service that was already running is left alone.

Use **Stop MAESTRO** before manually deleting the install folder. Repair and uninstall call this same shutdown automatically. A successful stop writes `state=stopped` to `.maestro-launch-status.txt` and removes the runtime PID files.

For a source install, run:

```powershell
py start.py --stop
```

## Future launches

After the first install, launch MAESTRO from the desktop shortcut or the Start menu.

Rerun the same setup to repair or upgrade the installation; uninstalling first is not required. Uninstall through Windows Settings > Apps > Installed apps. It stops MAESTRO, removes the complete MAESTRO application folder, and removes only a matching model recorded as downloaded by MAESTRO. It preserves Ollama, unrelated models, and changed or pre-existing models unless you explicitly choose the named pre-existing model.

## Source-install fallback

Developers can still clone or unzip the repository and run `install.bat`. That wrapper bootstraps Python and delegates to the same `install.py` engine used by the graphical setup.
