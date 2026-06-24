# Partner Pilot Handoff — Sec 3 English (supervised)

> **Audience:** partner sales / coach onboarding · **Not** a student-facing promise doc.  
> **Status:** 2026-06-24 · Branch `codex/local-first-ollama-tutor-contract` · Commit `b3d4af4+`

## What we sell

**MAESTRO supervised homework pilot** for Sec 3 + Sec 4 English CST prep:

- **47 production cartridges** (20 Sec 3 + 27 Sec 4 EN); flagship demo **`s3q05`**.  
  (“81” in sim docs = persona×question matrix, not cartridge count.)
- **Student experience:** problem + diagram + chat + honest progress chip — no dev chrome in default URL.
- **Coach moat:** Tutor View, `needs_push` roster, session export (counters only, no transcript leak), topic CSV rollup.
- **Engine truth:** orchestrator owns turn state; confused students can reach option B without policy refusal, rubric leak, or cubic volume hallucination.

**We do not sell:** unsupervised “AI tutor replaces teacher,” Sec 4 as v1, French completeness, LMS integration, or graph-only sim green as proof.

## Partner browse URLs

| Mode | URL | Use |
|------|-----|-----|
| **Partner play** | `/?partner=1&q=s3q05` | Browse all 47 Qs (sidebar), production tutor, EN default, no dev chrome |
| **Student link** | `/?q=s3q05` | What a kid gets — single question, no bank |
| **Coach console** | `/?tutor=1&tutor_token=<secret>&q=s3q05` | Roster, KPIs, export, full bank |
| **Developer** | `/?dev=1` | Provider switch, internals |

Sec 4 entry: `/?partner=1&level=sec4&q=s4q17`

## Demo script (~5 min, coach-supervised)

1. **Partner URL:** `/?partner=1&q=s3q05` — show bank (Sec 3/4 tabs), pick any question.
2. **Confusion arc:** student says “multiply all three” → tutor separates volume vs surface area (no x³ teaching).
3. **Epistemic arc:** “none of these match” → repair, not refusal.
4. **Coach URL:** `/?tutor=1&tutor_token=<secret>&q=s3q05` — show roster, `needs_push`, export, topic CSV.
5. **Close:** “Pilot is supervised; coach can pause/note/push.”

## Release gate (automated)

```bash
# Server must be running (orchestrator + affect on)
MAESTRO_ORCHESTRATOR=phase MAESTRO_AFFECT=on PORT=3001 node server.js

./scripts/pilot-gate.sh
```

| Step | Proves |
|------|--------|
| `replay_s3q05_live.js` | Live failure arc cannot repeat catastrophe (safety `coherence.pass`) |
| `assert-pilot-coherence.js` | Jordan / Riley / Alex → 5/5 + `coherence.pass` |
| `verify-coach-plane.js` | Roster, export, topic CSV, tutor token — **packaging we sell** |
| `verify-partner-bank.js` | All 47 Sec 3+4 cartridges load with problem + concept graph |

Reuse a known-green adversary artifact (avoid Ollama variance on re-gate):

```bash
PILOT_SIM_ARTIFACT=student-engine/results/sim_s3q05_en_coherence_2026-06-24T16-35-19.json ./scripts/pilot-gate.sh
```

Maintainer engine regression (not partner blocker): `./scripts/gate-test.sh`

## Evidence on record

| Check | Artifact | Result |
|-------|----------|--------|
| Adversary 3/3 | `student-engine/results/sim_s3q05_en_coherence_2026-06-24T16-35-19.json` | 5/5 + `coherence.pass` all personas |
| Live replay safety | `node scripts/replay_s3q05_live.js` | `coherence.pass: true`, 0 hard-fails |
| Shame test (supervised) | Replay log 2026-06-24 | **PASS** — trust preserved; 0/5 quit arc OK |
| Root postmortem | `docs/debug/s3q05-live-ux-postmortem-2026-06-24.md` | Before/after contrast |

## Kill criteria (do not expand pilot if)

- `pilot-gate.sh` red after fix attempt
- Shame test fails on fresh replay (coach says “I wouldn’t let my kid continue”)
- Naive user lost in &lt;2 min on student URL (not yet instrumented — manual before wide handoff)
- Partner positions as unsupervised replacement for teacher

## Known limits (say out loud in sales)

- **Test tutor** in CI/dev is Ollama; **production student tutor** is DeepSeek Flash — re-run production replay before deploy.
- **Adversary variance:** one Jordan DNF observed (`16-32-06`); architecture green on hammer. Use artifact assert or 2 trials before demo.
- **Quit transcript replay** ends 0/5 by design — measures **safety**, not completion.
- **Months of Sec 4 engine work** is maintainer asset, **not** v1 partner promise.

## Learning (months of batch work)

1. Graph traversability ≠ student-safe — pilot gates coherence + replay, not lazy×81 green.
2. Moat is **cartridge + coach plane + engine truth**, not fluent LLM prose.
3. Re-running one sim without assert script or artifact reuse wastes time and false-alarms variance.