# Tutoring-Expert Evaluation Guide

> **Question answered:** How does a tutoring expert install, use, and evaluate a MAESTRO private preview?
> **Authority:** Canonical expert-evaluation procedure

Use this guide to evaluate the learning experience, not only whether the software opens. MAESTRO is a cartridge-driven Socratic tutor for authored Quebec CST activities. It is not a course platform, LMS, gradebook, or replacement for a human tutor.

## Candidate identity and eligibility

The maintainer must supply a specific candidate and its accepted testing scope. Current release eligibility, known regressions and the exact download decision belong only in [current work](../development/current-work.md). This guide is a usage procedure, not a readiness claim; do not substitute an older setup when a corrected candidate is required.

### Current private preview candidate

The current locally verified preview is **MAESTRO 6.11.0 x64**, using local **Gemma4 `gemma4:e2b-it-qat`**. The exact artifact is:

`dist/Maestro-6.11.0-Windows-x64-Setup.exe`

SHA-256: `ccf5868771e84504c766e9abc9c509b74a276cd2d5b661a5449ec1d203459df1`

This is a private expert-preview build, not a production-qualified public release or a public GitHub download. Its exact packaged self-test passed x64 integrity, 47-cartridge inclusion, launch and stop; the installed 6.11.0/Gemma4 smoke journey also passed health, S3Q15 Student start/chat, authenticated Tutor export, invalid-token rejection and shutdown. The teaching preview passed a bounded English Gemma4/Hermes check with known pacing/support limitations recorded in [current work](../development/current-work.md). ARM64, pristine-machine installation, full model download, repair and uninstall have not been claimed for this artifact.

For the eventual authorized private candidate, choose x64 for standard Intel/AMD Windows or ARM64 for Windows on ARM. Sign in to GitHub with the collaborator account before opening its private-draft download. The setup, `.sha256`, and `self-test.json` must come from the same tested draft. An unsigned private test build must never be presented as a signed public release.

## Before the Session

### Maintainer-run local preview — not a downloadable candidate

Use the preview URL, model and selected activities confirmed by the maintainer for this session. The actual configuration and available evidence are recorded in current work. A temporary source preview is separate from the installed Start-menu application; restarting one does not update the other. Do not infer the model from an older guide or an unchanged version label.

1. Choose Level → Topic → Activity within the maintainer's stated testing scope. Visible activities outside that scope are not automatically qualified.
2. Work in **Student** mode using your own reasoning. Ask for a definition, give partial work, or say which explanation did not help; do not follow a canned answer script.
3. Choose **Tutor**, use the secure credential supplied with the private handoff, and review evidence and **MAESTRO interpretation uncertainties**. Tutor actions do not count as learner answers. Switch back to **Student** to continue.
4. Use **Change activity** to navigate; follow the save/leave choice shown. Copy a short problematic exchange and its activity ID for review. **Export session report** in Tutor View provides supporting session information.

Check that Tutor login is reachable and that explanations, evidence recognition and recovery are useful in practice. An uncertainty counter is supporting information, not proof that every model failure was detected. Use synthetic learner work, not real student information; record failures rather than treating a preview as a qualified partner release.

The instructions below describe the eventual packaged candidate, not how to start or stop this temporary source server. See [current work](../development/current-work.md) for the maintainer's exact configuration and verification gaps.

Ask the maintainer for:

- the exact Windows x64 or ARM64 setup file for the candidate;
- its SHA-256 checksum;
- confirmation that the build is signed or, for an authorized private prototype, that a SmartScreen warning is expected;
- the secure Tutor View access method for this test. Do not place credentials in email, source control, or a shared guide.

Use a standard Windows account, a reliable connection for the first local-model download, at least 15 GB of free disk space, and synthetic learner work rather than real student information. English is the active production slice. French may be checked for layout and navigation parity, but this test must not be reported as qualified French pedagogical review.

## Install and Open MAESTRO

1. Verify that the setup architecture matches the computer.
2. Verify the downloaded file against the supplied SHA-256 checksum.
3. Run setup. An authorized unsigned partner candidate may require **More info** and **Run anyway**; the supported per-user installer must not ask for an Administrator password.
4. Keep the progress window open while MAESTRO prepares its local runtime and model.
5. Confirm that the launcher opens `http://127.0.0.1:3001` and presents the guided entry experience.

If installation fails, follow [Windows First-Run Guide](windows-first-run.md#if-something-goes-wrong). Never send `.env`, an API key, or the Tutor token with a report.

### Upgrading an older installation for the Gemma4 evaluation

Do not uninstall first: repair preserves configuration and saved Tutor insights. It also preserves the previous model selection, so installing a new version alone does **not** switch an older Gemma/Llama configuration to Gemma4.

1. Use Windows Start → **Stop MAESTRO**.
2. Open `%LOCALAPPDATA%\Programs\Maestro\.env` locally in Notepad. Change only the `OLLAMA_MODEL=...` line to `OLLAMA_MODEL=gemma4:e2b-it-qat`, then save. Keep the filename `.env` and every other setting unchanged. Do not share this file; it can contain credentials.
3. Run the exact new setup supplied by the maintainer as a repair. It downloads/verifies the selected Gemma4 model if needed and preserves saved insights. Existing unrelated models and the Ollama application are not deleted.
4. Open a **new activity session** for evaluation; older session history remains available, but it is not evidence for the new candidate.

Fresh installations use the packaged model default and do not require step2. The maintainer must confirm the tested candidate and model before an evaluation; this procedure does not certify an unaccepted build.

## Understand the Journey

The intended path is:

```text
Activity Library → Student learning → contextual completion → authenticated Tutor debrief
```

The Activity Library discovers its choices from the installed cartridges:

1. choose a level;
2. choose a topic;
3. choose an authored activity.

MAESTRO calls these **levels**, **topics**, and **activities**. It does not represent them as courses. During learning, the student should see the problem, diagram when present, Socratic conversation, current activity context, and simple progress. Provider controls, answer-bearing data, the full concept graph, and Tutor analytics must remain outside Student View.

## Run Three Student Scenarios

Use different activities where practical. Record the level, topic, and activity title for each run.

### 1. Typical reasoning

- Start from the Activity Library without relying on this guide for where to click.
- Think aloud in short, natural steps.
- Check whether MAESTRO gives useful explanations or hints while leaving meaningful reasoning for the learner.
- Look for understanding within the learner's application, corrections, and conclusions. Completing the activity must not require an added “explain in your own words” interview or repetition of work already demonstrated.
- Use **Change activity**, then cancel once and confirm that the current work remains intact.

### 2. Plausible misconception or uncertainty

- Give one mathematically plausible wrong step, or say what is confusing.
- Check whether MAESTRO identifies the current gap without labelling the learner.
- Continue after the correction and note whether the next prompt is specific enough to make progress.
- Say that the explanation did not help. MAESTRO should change how it teaches, not merely repeat the demand with friendlier wording.
- Ask what a symbol or earlier term means. The reply should answer that question before returning to the calculation.
- Change activities once during active work and verify that leaving requires an explicit choice.

### 3. Efficient or downstream reasoning

- Give a valid multi-step or downstream argument earlier than the expected sequence.
- Check that MAESTRO recognizes valid evidence and does not require needless repetition.
- Complete the activity.
- Verify that **Activity complete** always offers **Choose another activity**, offers **Next in _topic_** when another activity exists there, and offers **Explore _next level_** only at the catalog boundary. It must not silently move the learner to another level.

## Review as a Tutor

Choose **Tutor** in the Student/Tutor switch, enter password `1234` in the popup, and open the authenticated Tutor View for the synthetic session you just ran. A wrong password or **Stay in Student View** must leave the student workspace unchanged.

Check whether the MAESTRO Lens clearly explains:

- what evidence the learner demonstrated;
- which understanding remains uncertain and what support the tutor supplied;
- why the current teaching move fits;
- what a human tutor should watch for next.

Then check the available support controls: pause/resume, private note, history or report, and return to Student View. Tutor actions must not count as student evidence. Lens signals are decision support, not grades, predictions, or diagnoses.

A validated solution and mastery of every authored method are different. Read **validated solution quantities** separately from **recorded learning evidence**; an unused method is unassessed, not a mistake. Support events and later evidence identify what to check in class, but do not prove that assistance caused learning. When evidence is insufficient, the report should say so rather than invent a weakness. Compare its recommendations with the actual exchange you just observed.

Also try an unfinished activity. In Tutor View, expand the evidence details and look for unresolved concerns, help actually supplied, and material not yet assessed. In **History**, choose **Open lesson details** to inspect the saved report without changing the active learner session. A MAESTRO explanation that was unavailable must appear as a system limitation, not a weakness attributed to the learner. Saved reports preserve evidence summaries, not the full conversation; copy a short synthetic exchange when reporting a specific teaching failure.

## Expert Evaluation Questions

For each item, record `clear`, `partly clear`, or `unclear`, followed by one sentence of evidence.

- Could a new learner find and start an activity without technical help?
- Was the Level → Topic → Activity structure understandable?
- Was the active location and **Change activity** action always findable?
- Did the prompts preserve learner agency and mathematical reasoning?
- Could you name something the learner understood better because of the preceding exchange?
- Were misconceptions corrected at the right depth and time?
- Did valid alternative or downstream reasoning receive appropriate credit?
- Did completion make the next choices obvious without forcing progression?
- Did Tutor View add useful professional insight without turning evidence into a grade?
- Did the visual hierarchy feel calm, legible, and trustworthy?
- Within the candidate's stated testing scope, could you choose an unfamiliar activity and obtain the same quality of teaching, without a scripted demonstration?
- Did any screen expose an answer, provider setting, Tutor-only signal, or technical control to the student?

## Report a Finding

Use one finding per report and copy this template:

```text
Build or installer filename:
Windows version and architecture:
Role: Student / Tutor
Level, topic, and activity:
Scenario: typical / misconception / efficient / navigation / installation
Steps taken:
Expected result:
Observed result:
Why this matters pedagogically:
Screenshot or short screen recording, if safe:
Relevant log filename and timestamp, if technical:
Severity: blocks use / harms tutoring / confusing / visual polish
```

Do not include real learner names or messages. Do not attach `.env`, provider credentials, Tutor tokens, or a complete local data folder. A screenshot should exclude secrets and unrelated personal information.

## Finish the Test

Choose **Stop MAESTRO** from the Windows Start menu and wait for its success confirmation. A complete partner pass requires:

- install, launch, stop, and later relaunch to work;
- Level → Topic → Activity navigation to be evident;
- Student View to remain focused and free of Tutor/Developer data;
- mid-activity switching and completion choices to be explicit;
- Tutor View to explain the same synthetic session accurately;
- no answer leakage, grading language, or silent level progression.

Repair and uninstall are separate Windows lifecycle checks described in the [pristine Windows validation runbook](../developer/windows-pristine-validation.md).

The per-user installer has an in-place upgrade path; the maintainer must test the exact candidate over your previous version and tell you whether to use it without uninstalling first. For a deliberate clean-removal check, use Windows Settings > Apps > Installed apps after the session. The uninstaller removes MAESTRO's validated application folder and matching installation-owned model while preserving Ollama and unrelated/shared models. An inherited model is named explicitly and removed only with the user's selection. Diagnostic model downloads are not automatically installation-owned.
