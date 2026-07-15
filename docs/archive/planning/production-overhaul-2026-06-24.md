# Production Overhaul — Sec 3 + Sec 4 Student UX

> **Status**: in progress — 2026-06-24
> **Goal**: Full production student UX for all 47 cartridges — logically universal, not per-question patches
> **Tutor strategy**: **Ollama = test gate** · **DeepSeek = production student path**

---

## Architecture (shipped in this phase)

| Layer | Change |
|-------|--------|
| **Orchestrator** | `MAESTRO_ORCHESTRATOR=phase` — classify → **advance graph** → post-apply interceptors → narrow `buildTutorPrompt`; `lib/reply-selector.js` for affect/injection |
| **Affect** | `MAESTRO_AFFECT=on` — distress / epistemic / quit before LLM |
| **Math guard** | `lib/tutor-math-guard.js` — cubic-on-SA, policy refusal, template-empty |
| **TurnBundle** | `progress_label`, `active_step_id`, `input_affordances`, `coherence` on `/api/chat` + `/api/start` |
| **UI** | Student-deploy: skill label progress; no client tip wall; `X-Maestro-Tutor-Profile: production` |
| **Simulator** | `coherence` dimension hard-fail; personas `volume_confused`, `epistemic_skeptic`, `distressed` |

---

## Provider matrix

| Context | Profile | Provider | Env |
|---------|---------|----------|-----|
| CI / dev / `run.js` default server | `test` | Ollama `llama3.1:8b` | `MAESTRO_TUTOR_PROFILE=test` |
| Student URL (no `?dev=1`) | `production` | DeepSeek Flash | Header + `DEEPSEEK_API_KEY` |
| Coach / `?dev=1` | `test` or manual switch | User choice | `/api/provider` |

Student simulator **always** uses DeepSeek (or xai) for synthetic student; tutor under test = server profile.

---

## Universal logic (no overfitting)

Rules apply by **`question_type` + shape**, not cartridge ID:

1. **Turn order** — classify → advance (keyword) → target step → cartridge-first reply → validate → bundle
2. **Distress** — never forward profanity to cloud/local LLM
3. **Epistemic** — `none` / `not in list` freezes graph + repair scaffold
4. **Geometry SA** — reject cubic tutor output on base-area steps
5. **Opening** — one `intro_hook` bubble; no duplicate study_tip channel
6. **Progress** — human `progress_label`, not `4/5` in student-deploy

Cartridge supplies: `description`, `evidence_keywords`, `misconceptions`, `recovery_scaffold`, `conversation_anchors` — engine owns pipeline.

---

## Verification gates

### Test gate (Ollama tutor)

```bash
# Server: MAESTRO_TUTOR_PROFILE=test DEFAULT_PROVIDER=ollama
node student-engine/run.js -p all -q s3q05 --save --quiet
node student-engine/run.js --batch sec3 --save --quiet
node student-engine/run.js -p coherence -q s3q05 --save --quiet
```

### Production gate (DeepSeek tutor)

```bash
# Server: DEEPSEEK_API_KEY set; student requests use profile production
node student-engine/run.js -p core -q s3q05 --save --quiet
# Manual: http://localhost:3001/?q=s3q05 (no dev=1)
```

### Sec 4

Same commands with `--batch sec4` when Sec 4 cartridges in production set.

**Release blocker**: graph pass **and** `coherence.pass` **and** no `distress_policy_refusal` on coherence personas.

---

## Remaining work

| Item | Status |
|------|--------|
| Split LLM judge call (`MAESTRO_STUDENT_JUDGE`) | Planned |
| Input chips wired in UI | **Shipped** — stuck/guided/hint + **A–D MC chips** at `identifies_answer` |
| `lib/session-orchestrator.js` extract | Planned (logic in `server.js` + libs today) |
| Final-answer expression → `identifies_answer` | **Shipped** — `studentMatchesFinalAnswer()` universal |
| `replay_s3q05_live` deterministic script | **Shipped** — `scripts/replay_s3q05_live.js` |
| Sec 4 full batch under coherence gate | Pending run |
| French student path | Out of scope until `fr_complete` |

---

## Docs chain

1. [student-session-coherence.md](student-session-coherence.md) — why
2. [session-orchestrator-spec.md](session-orchestrator-spec.md) — how
3. [student-experience-enhancements-prd.md](student-experience-enhancements-prd.md) — laws
4. This file — rollout + gates