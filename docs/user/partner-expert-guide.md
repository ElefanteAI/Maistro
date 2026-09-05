# Partner Tutoring-Expert Guide

> **Question answered:** How does a tutoring expert install, use, and evaluate a MAESTRO partner build?
> **Authority:** Canonical partner usage and expert-evaluation procedure

Use this guide to evaluate the learning experience, not only whether the software opens. MAESTRO is a cartridge-driven Socratic tutor for authored Quebec CST activities. It is not a course platform, LMS, gradebook, or replacement for a human tutor.

## Current Partner Candidate

Use the authorized private v6.10.2 candidate supplied by the maintainer. It is intentionally unsigned and remains a private test build, not a public release. Choose exactly one setup file:

- [Maestro-6.10.2-Windows-x64-Setup.exe](https://github.com/ElefanteAI/Maistro/releases/download/untagged-94b97c2c863f0a6189e8/Maestro-6.10.2-Windows-x64-Setup.exe) for standard Intel/AMD Windows ([checksum](https://github.com/ElefanteAI/Maistro/releases/download/untagged-94b97c2c863f0a6189e8/Maestro-6.10.2-Windows-x64-Setup.exe.sha256)).
- [Maestro-6.10.2-Windows-arm64-Setup.exe](https://github.com/ElefanteAI/Maistro/releases/download/untagged-94b97c2c863f0a6189e8/Maestro-6.10.2-Windows-arm64-Setup.exe) only for Windows on ARM ([checksum](https://github.com/ElefanteAI/Maistro/releases/download/untagged-94b97c2c863f0a6189e8/Maestro-6.10.2-Windows-arm64-Setup.exe.sha256)).

Sign in to GitHub with the collaborator account before opening these private-draft links.

The matching `.sha256` and `self-test.json` files must come from the same private draft. Compare the setup with the supplied checksum before running it. If the draft is not visible, ask the maintainer for the exact candidate; do not substitute v6.10.1 or an older setup.

## Before the Session

Ask the maintainer for:

- the exact Windows x64 or ARM64 setup file for the candidate;
- its SHA-256 checksum;
- confirmation that the build is signed or, for an authorized private prototype, that a SmartScreen warning is expected;
- the Tutor View access method for this test. For the authorized v6.10 partner flow, the Tutor password is `1234`.

Use a standard Windows account, a reliable connection for the first local-model download, at least 15 GB of free disk space, and synthetic learner work rather than real student information. English is the active production slice. French may be checked for layout and navigation parity, but this test must not be reported as qualified French pedagogical review.

## Install and Open MAESTRO

1. Verify that the setup architecture matches the computer.
2. Verify the downloaded file against the supplied SHA-256 checksum.
3. Run setup. An authorized unsigned partner candidate may require **More info** and **Run anyway**; the supported per-user installer must not ask for an Administrator password.
4. Keep the progress window open while MAESTRO prepares its local runtime and model.
5. Confirm that the launcher opens `http://127.0.0.1:3001` and presents the guided entry experience.

If installation fails, follow [Windows First-Run Guide](windows-first-run.md#if-something-goes-wrong). Never send `.env`, an API key, or the Tutor token with a report.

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
- Check whether MAESTRO asks one useful next question instead of giving the method or answer.
- Use **Change activity**, then cancel once and confirm that the current work remains intact.

### 2. Plausible misconception or uncertainty

- Give one mathematically plausible wrong step, or say what is confusing.
- Check whether MAESTRO identifies the current gap without labelling the learner.
- Continue after the correction and note whether the next prompt is specific enough to make progress.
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
- why the current teaching move fits;
- what a human tutor should watch for next.

Then check the available support controls: pause/resume, private note, history or report, and return to Student View. Tutor actions must not count as student evidence. Lens signals are decision support, not grades, predictions, or diagnoses.

## Expert Evaluation Questions

For each item, record `clear`, `partly clear`, or `unclear`, followed by one sentence of evidence.

- Could a new learner find and start an activity without technical help?
- Was the Level → Topic → Activity structure understandable?
- Was the active location and **Change activity** action always findable?
- Did the prompts preserve learner agency and mathematical reasoning?
- Were misconceptions corrected at the right depth and time?
- Did valid alternative or downstream reasoning receive appropriate credit?
- Did completion make the next choices obvious without forcing progression?
- Did Tutor View add useful professional insight without turning evidence into a grade?
- Did the visual hierarchy feel calm, legible, and trustworthy?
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

Installing v6.10.2 over v6.10.1 is the supported upgrade path; uninstalling first is unnecessary. For a deliberate clean-removal check, use Windows Settings > Apps > Installed apps after the session. The new uninstaller removes MAESTRO's application folder and its matching owned model, while preserving Ollama and unrelated models. A model inherited from an older installation is named explicitly and removed only if you choose **Yes**.
