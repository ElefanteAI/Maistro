# Partner Pilot Handoff — Sec 3 English (supervised)

> **Audience:** partner sales / coach onboarding · **Not** a student-facing promise doc.  
> **Status:** 2026-06-24 · Branch `codex/local-first-ollama-tutor-contract`

## What we sell

**MAESTRO supervised homework pilot** for Sec 3 + Sec 4 English CST prep:

- **47 production cartridges** (20 Sec 3 + 27 Sec 4 EN); flagship demo **`s3q05`**.  
  (“81” in sim docs = persona×question matrix, not cartridge count.)
- **Student experience:** problem + diagram + chat + honest progress chip — no dev chrome in default URL.
- **Coach moat:** Tutor View, `needs_push` roster, session export (counters only, no transcript leak), topic CSV rollup.
- **Engine truth:** orchestrator owns turn state; confused students can reach option B without policy refusal, rubric leak, or cubic volume hallucination.

**We do not sell:** unsupervised “AI tutor replaces teacher,” Sec 4 as v1 promise, French completeness, LMS integration, or “every cartridge sim-certified.”

---

## Showroom URLs (partner meeting)

| Mode | URL | Say this |
|------|-----|----------|
| **Showroom** | `/?partner=1&q=s3q05` | “Browse 47 questions — same experience a student gets, plus bank.” |
| **Student link** | `/?q=s3q05` | “What a kid gets — one question, no bank.” |
| **Coach console** | `/?tutor=1&tutor_token=<secret>&q=s3q05` | “Coach sees roster, who needs a push, export — no chat leak.” |
| **Developer** | `/?dev=1` | Internal only — provider switch, internals. |

Sec 4 sample: `/?partner=1&level=sec4&q=s4q17`

---

## 5-minute demo script

1. **Open showroom** — `/?partner=1&q=s3q05` — point at green banner + question bank (Sec 3/4, search).
2. **Confusion arc** — student types: *“we multiply the whole thing”* → tutor separates volume vs surface area (no x³).
3. **Epistemic arc** — *“none of these match”* → repair, not refusal.
4. **Coach URL** — roster, `needs_push`, export JSON, topic CSV.
5. **Close** — “Pilot is **supervised**; coach can pause, note, push. Not homework replacement.”

---

## One-command showroom gate (run before every partner meeting)

```bash
# One command: installs env, starts server, opens partner showroom (DeepSeek production)
bash start.sh

# Then verify before the meeting (server must be running)
./scripts/showroom-gate.sh
```

| Step | Proves |
|------|--------|
| `replay_s3q05_live.js` | Live failure arc cannot repeat (safety) |
| `assert-pilot-coherence.js` | Jordan / Riley / Alex → 5/5 + coherence |
| `verify-showroom-demo.js` | Automated 5-min script (confusion + epistemic + coach) |
| `verify-coach-plane.js` | Roster, export, topic CSV |
| `verify-partner-bank.js` | 47 cartridges load |
| `verify-student-launch.js` | 47 cartridges open on student plane |
| `verify-student-idle-breadth.js` | Stuck-student reply on all 47 |
| Lib + i18n hygiene | Keyword matching, UI i18n, cartridge shape |

Reuse known-green adversary artifact (avoid Ollama variance):

```bash
PILOT_SIM_ARTIFACT=student-engine/results/sim_s3q05_en_coherence_2026-06-24T16-35-19.json ./scripts/showroom-gate.sh
```

Maintainer engine regression (not partner blocker): `./scripts/gate-test.sh`

---

## Evidence on record

| Check | Artifact | Result |
|-------|----------|--------|
| Adversary 3/3 | `sim_s3q05_en_coherence_2026-06-24T16-35-19.json` | 5/5 + coherence all personas |
| Live replay safety | `replay_s3q05_live.js` | coherence.pass, 0 hard-fails |
| Showroom demo | `verify-showroom-demo.js` | confusion + epistemic + coach GREEN |
| Student launch | `verify-student-launch.js` | 47/47 |
| Idle breadth | `verify-student-idle-breadth.js` | 47/47 |

---

## Kill criteria (do not expand pilot if)

- `showroom-gate.sh` red after fix attempt
- Shame test fails on fresh replay (coach: “I wouldn’t let my kid continue”)
- Naive user lost in &lt;2 min on student URL (manual before wide handoff)
- Partner positions as unsupervised replacement for teacher

---

## Known limits (say out loud in sales)

- **Production student tutor** = DeepSeek Flash; **dev/CI test tutor** = Ollama.
- **Flagship proof** is `s3q05`; bank launches all 47 but is not “every question adversary-certified.”
- **Sec 4** cartridges are in the bank for browse; v1 promise is supervised pilot, not Sec 4 rollout.
- **French** — shape-clean, not `fr_complete`; English pilot only.
- **Quit replay** ends 0/5 by design — measures safety, not completion.