# v1 Pilot Scope

> **Status:** locked 2026-06-24 · **Audience:** dev only · Partner sells; this defines what ships.

## In

- Sec 3 English (20 cartridges)
- Student URL (default): `/?q=s3q05` — problem + diagram + chat + progress chip
- Coach URL: `/?tutor=1&tutor_token=<secret>&q=s3q05`
- Developer: `/?dev=1` (full UI)
- Coach: Tutor View + roster `needs_push` + topic CSV export
- Tutor v1 default: **Ollama `llama3.1:8b`** (pilot A/B 2026-06-24: **10/10** on 5 Sec3 × lazy+normal — DeepSeek tutor arm skipped)
- `MAESTRO_TUTOR_TOKEN` on tutor routes

## Out

- Sec 4 bank as v1 requirement
- French (`fr_complete`)
- Full `81/81` simulator gate as ship blocker
- New features / LMS / parent portal

## Done when

| Check | Target |
|---|---|
| Tutor A/B (10 Sec3 slices × lazy+normal) | ≥90% completed, full concepts |
| Student mode | Default deploy; dev chrome hidden (`public/index.html` `student-deploy`) |
| Manual coach walkthrough | Roster + export works |

## Kill if

- Tutor A/B winner &lt;70% completion → change tutor before UI polish
- Student UI test: naive user lost in &lt;2 min → block partner handoff

## Plane

- **B** reliability + **C** packaging only until v1 handoff
- Plane A (engine) — Sec 3 EN green; no broad Sec 4 work without adversary note