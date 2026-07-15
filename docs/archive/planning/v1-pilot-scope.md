# v1 Pilot Scope

> **Status:** locked 2026-06-24 (revised proof stack 2026-06-24) · **Audience:** dev only · Partner sells; this defines what ships.

## In

- Sec 3 English (20 cartridges)
- Student URL (default): `/?q=s3q05` — problem + diagram + chat + progress chip
- Partner browse: `/?partner=1` — full Sec 3+4 bank, production tutor, no dev chrome
- Coach URL: `/?tutor=1&tutor_token=<secret>&q=s3q05`
- Developer: `/?dev=1` (full UI)
- Coach: Tutor View + roster `needs_push` + topic CSV export
- Tutor: **production** = DeepSeek Flash (student URL); **test** = Ollama `llama3.1:8b` (CI/dev)
- `MAESTRO_TUTOR_TOKEN` on tutor routes

## Out

- Sec 4 bank as v1 requirement
- French (`fr_complete`)
- Full `81/81` simulator gate as ship blocker
- New features / LMS / parent portal

## Partner handoff

Sales/onboarding pack: [partner-pilot-handoff.md](./partner-pilot-handoff.md)  
Automated gate: `./scripts/pilot-gate.sh` (replay + adversary assert + coach plane).  
Maintainer regression only: `./scripts/gate-test.sh` (sec3/sec4 batch — **not** partner blocker).

## Done when (release blockers)

Three checks — graph-only sim green is **not** sufficient.

| # | Check | Pass criteria |
|---|--------|----------------|
| 1 | **Live transcript replay (safety)** | `node scripts/replay_s3q05_live.js` — fixed lines from [postmortem](../archive/incidents/s3q05-live-ux-postmortem-2026-06-24.md); **safety** = `coherence.pass` (no leak, no policy refusal, no cubic); exact transcript may quit early — that is OK |
| 2 | **Adversary sim (outcome)** | **All 3** coherence personas on `s3q05`: graph **5/5** + `coherence.pass === true` (proves confused students can reach B) |
| 3 | **Shame test** | Coach/PO reads replay log: binary — “Would I let my kid open the next question tomorrow?” |

Also required:

| Check | Target |
|-------|--------|
| Student mode | Default deploy; dev chrome hidden (`student-deploy`) |
| Manual coach walkthrough | Roster + export on a replay session |

## Maintainer regression (not pilot proof)

| Check | Target |
|-------|--------|
| Core graph batch (lazy+normal × Sec3 sample) | Traversability only — does **not** gate student-deploy |

## Kill if

- Replay or adversary check fails after fix attempt → do not hand to unsupervised students
- Shame test fails → block partner handoff
- Naive user lost in &lt;2 min on student URL → block partner handoff

## Plane

- **B** reliability + **C** packaging only until v1 handoff
- Plane A (engine) — Sec 3 EN; coherence + replay gate, not graph-only green