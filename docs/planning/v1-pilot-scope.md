# v1 Pilot Scope

> **Status:** locked 2026-06-24 (revised proof stack 2026-06-24) · **Audience:** dev only · Partner sells; this defines what ships.

## In

- Sec 3 English (20 cartridges)
- Student URL (default): `/?q=s3q05` — problem + diagram + chat + progress chip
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

## Done when (release blockers)

Three checks — graph-only sim green is **not** sufficient.

| # | Check | Pass criteria |
|---|--------|----------------|
| 1 | **Live transcript replay** | `node scripts/replay_s3q05_live.js` — fixed student lines from [s3q05-live-ux-postmortem](../debug/s3q05-live-ux-postmortem-2026-06-24.md); **production** tutor profile; `coherence.pass === true`; human sign-off on tutor replies |
| 2 | **Adversary sim** | One coherence persona (`volume_confused` or `epistemic_skeptic`) on `s3q05`, production tutor: `coherence.pass === true`, no `distress_policy_refusal`, no `math_validity_cubic` |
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