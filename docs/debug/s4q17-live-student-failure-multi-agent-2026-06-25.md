# S4Q17 Live Student Failure — Multi-Agent Forensic (2026-06-25)

> **Scope:** This file is a **forensic deep-dive for one cartridge** (`s4q17`) — an **exemplar** of bank-wide failure classes FC-01–FC-06. Scalable fixes and 47-cartridge status: **[bank-wide-delivery-failure-classes-2026-06-25.md](bank-wide-delivery-failure-classes-2026-06-25.md)**. Exemplar index: [live-student-incident-registry-2026-06-25.md](live-student-incident-registry-2026-06-25.md).
>
> **Trigger:** User-pasted **two** live S4Q17 sessions (2026-06-25): **Session A** — 59 turns, 0/9; **Session B** — partner UI, 3/9, sine-law checkpoint loop.
>
> **Session A (this doc's original trigger):** Student lost for 59 turns, 0/9 concepts, wrong geometry (35° vs 55°), CE-as-height loop, engagement menus on frustration, raw LaTeX in chat.
> **Diagnostic question:** Why could MAESTRO not help a real student — and is the system actually using an LLM or only prechewed scripts?
> **Class:** **Delivery-plane incoherence** (same failure class as S3Q05 in [student-session-coherence.md](../planning/student-session-coherence.md))
> **Not in scope:** Keyword whack-a-mole on one cartridge. Prior patches to `s4q17_trapezoid_area.json` evidence lists treat symptoms; this doc names causes.  
> **Superseded (2026-06-26):** § Executive verdict Ollama/DeepSeek/cartridge mix = **pre-LLM-primary** sessions. Current: [llm-primary-delivery.md](../technical/llm-primary-delivery.md).

---

## Executive verdict

| Question | Answer |
|----------|--------|
| Did the student fail? | **Yes** — lost, frustrated, no progress for an hour-class problem. |
| Did MAESTRO fail? | **Yes** — tutor taught wrong math while progress honestly stayed at 0/9. |
| Is only Ollama running? | **No for production students** — `MAESTRO_TUTOR_PROFILE=production` routes tutor calls to **DeepSeek v4-flash**. Ollama is installed and healthy but is the **test/CI** profile and the UI `DEFAULT_PROVIDER`, not the production tutor. |
| Are replies only prechewed? | **Mixed, and that is the design problem.** Openings, misconceptions, epistemic repair, answer steps, and LLM-guard failures are **deterministic cartridge scripts** (`local-fallback`, `misconception`, `engagement`). Productive and **idle/stuck** turns default to **real LLM** — but the LLM is **unvalidated** for geometry truth, so a "live AI tutor" can be **worse** than a script. |

**Bottom line:** The session failed because MAESTRO runs **parallel planes** (graph, LLM, interceptors, affect, UI) without a **single enforced pedagogy contract**. Simulator GREEN on S4Q17 measures a **different failure mode** (lazy oracle student + keyword evidence), not "lost human stays lost."

---

## Three-agent synthesis

### Agent A — Provider & routing (`lib/tutor-profile.js`, `server.js`)

**Finding:** Two orthogonal knobs confuse everyone:

| Knob | Current value | What it controls |
|------|---------------|------------------|
| `DEFAULT_PROVIDER` | `ollama` | `/api/health`, provider bar in UI — **not** the student tutor |
| `MAESTRO_TUTOR_PROFILE` | `production` | Actual tutor LLM on `/api/chat` → **DeepSeek** |

Ollama (`llama3.1:8b`) is **reachable** (`providerOllamaAvailable: true`). It is used when:

- `MAESTRO_TUTOR_PROFILE=test` (CI, `gate-test.sh`, simulator tutor-under-test)
- Production profile but DeepSeek unavailable → degrade to Ollama (unless fail-closed)

**Reply mode split (production student plane):**

| Mode | LLM? | When |
|------|------|------|
| `deepseek` | Yes | Productive turn survives interceptors; idle/stuck **by default** |
| `local-fallback` | No | Epistemic, guided-step, mastery, guard rejection, provider error |
| `misconception` | No | Student message matches cartridge misconception key |
| `engagement` | No | Quit; injection guardrail |
| Opening (`/api/start`) | No | Always deterministic `intro_hook` / `novice_scaffold` |

**Distress wiring (corrected 2026-06-25 audit):** When `MAESTRO_AFFECT≠off` (default), `distress` → `buildDistressScaffoldReply` in `lib/reply-selector.js` → `finalizeReply` **before LLM** (`server.js` affect-only `selectPreLlmReply`). Engagement menu (`buildDistressReply`) after `distressStreak >= 2`. **FC-07 still PARTIAL:** profanity + epistemic (`none`) → `epistemic_challenge` not distress; profanity + math → `productive` may reach DeepSeek; live INC-001/002 symptoms not closed. See [swarm-plan-audit-2026-06-25.md](swarm-plan-audit-2026-06-25.md).

**Naming trap:** `local-fallback` means **keyword/scaffold engine**, not Ollama. Circuit breaker log "Using local fallback" does **not** mean llama3.1 took over.

---

### Agent B — Pedagogy & orchestration (`concept-evaluator.js`, `tutor-prompt.js`, `tutor-math-guard.js`)

**Finding:** The concept graph did its job; the tutor did not.

**Measurement plane (graph):** Advancement requires **student message evidence** (`proposeConceptDeltas` → keywords, proportions, numerics). A student saying "DE with BC are" without matching evidence keywords stays at 0/9. That is **correct behavior** for the graph — it does not infer understanding from tutor talk.

**Delivery plane (tutor):** On phase path, `buildTutorPrompt()` runs **after** graph advance with post-evaluation `activeStepId`. That fixes legacy snapshot lag (D1 in coherence doc). It does **not** fix:

1. **Cartridge truth is soft for the tutor** — `diagram.description` and `strategy_overview` are prompt hints, not validators. LLM taught cos(35°) and CE-as-height anyway.
2. **Misconceptions are student-input-only** — `findBlockedMisconceptionMatch` runs on **incoming** student text. When the **tutor** poisons the model, the student echoes it → misconception may fire on the student, not the tutor.
3. **`evaluateTutorReply()` coverage incomplete** — runs on **LLM path only** (~`server.js` L2753). `tutor-claim-guard.js` adds diagram angles, misconceptions, LaTeX, volume-as-SA — but deterministic/cartridge emits skip validation; live wrong-geometry arcs persist.
4. **Idle on production → scaffold-first (corrected audit)** — `idleRouteLLMEnabled` with unset env + production profile returns **false** until streak escalation (`lib/scaffold-escalation.js`). Session B loops are **full `recovery_scaffold` cartridge dumps** (FC-03), not default DeepSeek improvisation. Separate bug: idle phrases can still **advance the graph** via substring keywords (e.g. `tan` in `understand` on `s4q09`) — see [swarm-plan-audit-2026-06-25.md](swarm-plan-audit-2026-06-25.md) § EVIDENCE.

**Why 35° happened:** Tutor inferred angle at C from 90° + 55° at A (wrong triangle focus). Diagram facts now say 55° at A — still **prompt-only**, not enforced.

**Why CE loop happened:** No tutor-output validator for "CE is height." Cartridge has student misconception on `finds_height`; tutor can introduce the error first. Socratic loop: tutor wrong → student confused → tutor asks again → student profanity → engagement menu (from LLM mimicking cartridge or local disengagement detector).

**Why 0/9 for 59 turns is coherent:** Graph measures **demonstrated student evidence**, not conversation length. The session is a **delivery failure**, not a graph bug.

---

### Agent C — Documentation vs reality (`docs/technical/`, `docs/planning/`)

**Intended architecture (adopted 2026-06-24):**

```
classify → evaluate → apply(graph') → target(step) → select(reply) → validate → emit(TurnBundle)
```

Cartridge-first cascade; distress/epistemic before LLM; narrow student prompt; Ollama test / DeepSeek production.

**Shipped vs spec:**

| Component | Spec | Reality |
|-----------|------|---------|
| Phase orchestrator | `lib/session-orchestrator.js` | Logic in `server.js` (~2700 lines) |
| Session state machine | `DISTRESS_HOLD`, etc. | Ad-hoc `orchestratorFlags` |
| Distress pre-LLM | Wired | **Partial** — `buildDistressScaffoldReply` wired; classification edge cases remain |
| Idle scaffold-first | Tiered cartridge scaffolds | **LLM-first** by default |
| Split LLM judge | `MAESTRO_STUDENT_JUDGE` | Not built; keywords only on phase path |
| Tutor math guard | Bank-wide validity | SA/volume only |
| `architecture.md` | Authority for shipped behavior | **Still describes pre-overhaul model** |

**Simulator gap:** S4Q17 lazy concept-complete/no-fail hammer ([s4q17-lazy-root-cause-log.md](s4q17-lazy-root-cause-log.md)) fixed **evidence policy** (trig_ratio, reject_bands, numeric gates) for an **oracle student** that eventually supplies keyword-shaped evidence. It does **not** certify: lost student, tutor teaches wrong angle, 59 idle turns.

---

## Session B — Partner UI sine-law checkpoint loop (INC-003)

**URL:** `http://127.0.0.1:3001/?partner=1&q=s4q17`  
**Plane:** student-deploy → `MAESTRO_TUTOR_PROFILE=production` (DeepSeek)  
**Progress when stuck:** **3/9** — active step `sets_angle_d_sine_law`  
**Registry:** [live-student-incident-registry-2026-06-25.md](live-student-incident-registry-2026-06-25.md) § INC-003  
**Status:** **OPEN** — user confirms fixes did not work in browser (2026-06-25)

### Transcript summary (user-pasted)

| Turn | Student | Tutor / meta | Failure |
|------|---------|--------------|---------|
| — | (prior turns) BC/AB right-triangle work | Reached 3/9 | Student had productive momentum before sine-law step |
| 1 | `SIN(D)=49.33X(SIN135/73` | Wrong-tool or checkpoint; no advance | Solved-form parser missed product notation; wrong-tool guard too broad |
| 2 | `SIN(D)=49.33X0.00968639` | Same checkpoint repeated | Product numeric not credited; static `recovery_scaffold` |
| 3 | `I DONT KNOW WHAT IS THAT` | Micro-question then checkpoint again | No understanding-oriented escalation |
| 4–6 | `NO` ×3 | `sin(D)/49.33 = sin(135°)/73` template loop | Rejection affordance → same cartridge script |
| 7+ | `Hint`, `Step by step` | Checkpoint family repeats | Affordances bypass tiered pedagogy / LLM |
| Meta | `local-fallback · cartridge · move productive` | Classifier says productive | Interceptors still fire before LLM; delivery plane broken |

### Root causes (Session B specific)

| # | Cause | Module |
|---|-------|--------|
| B1 | Cartridge-first interceptors run **before** LLM on productive math | `lib/pedagogy-selector.js`, `lib/interceptor-reply.js`, `server.js` |
| B2 | `proportion-evidence.js` ratio-only at time of session; `SIN(D)=49.33X(...)` not parsed | `lib/proportion-evidence.js` |
| B3 | `hasWrongProportionToolAttempt` on any `sin` + `=` | `lib/step-templates.js` |
| B4 | Post-fix: graph may advance in API probe but tutor still `local-fallback` | `lib/pedagogy-contract.js` — productive→LLM path incomplete in UX |
| B5 | `NO` / Hint / Step by step → same `recovery_scaffold` | `lib/reply-routing-policy.js`, `lib/scaffold-escalation.js` |

### Fix attempts after Session B (same day)

Patches shipped in-thread (`proportion-evidence`, `pedagogy-contract`, `step-templates`, etc.). API probe: `SIN(D)=49.33X(SIN135/73` → 4/9 with progress ack. **User has not confirmed** in fresh partner session. Treat as **OPEN**.

---

## Session C — Student-card / natural notation (INC-004)

**URL:** `http://127.0.0.1:3001/?partner=1&q=s4q17`  
**Trigger:** ChatGPT Pro live test following **S4Q17 student card** (exact lines to type)  
**Progress when stuck:** **3/9** — `sets_angle_d_sine_law` despite sine-law + sin(D) work in chat  
**After fix:** **6/9** — `finds_bd` on API (`verify-partner-s4q17-student-card.js`)  
**Registry:** [live-student-incident-registry-2026-06-25.md](live-student-incident-registry-2026-06-25.md) § INC-004  
**Evolution / discovery:** [s4q17-inc004-evolution-and-discovery-2026-06-25.md](s4q17-inc004-evolution-and-discovery-2026-06-25.md)

### Why Session C is not Session B again

| | Session B (INC-003) | Session C (INC-004) |
|---|---------------------|---------------------|
| Notation | `SIN(D)=49.33X(SIN135/73` | `sin(D) = 49.33sin(135)/73`, `(49.33 × sin(135°)) / 73`, full substitution with `0.7071` |
| Primary bug | Compact solved-form parser | **Grammar grid gaps** + **reject_bands** + **history rescan** |
| Tutor | Cartridge checkpoint loop | **Desync** — LLM on angle D, graph on step 4 |
| New LLM failures | — | `119.867` "very close"; obtuse D = 151.5° (FC-06) |

### Root causes (Session C)

| # | Cause | Module |
|---|-------|--------|
| C1 | Juxtaposition / parenthetical solved-form not parsed | `lib/proportion-evidence.js` |
| C2 | `reject_bands` voided credit when sin(135°) ≈ 0.7071 on same line as sin(D) ≈ 0.478 | `lib/concept-evidence.js` |
| C3 | Idle blocked graph delta; no `reconcileHistoryEvidence` on prior turns | `lib/concept-evaluator.js` |
| C4 | Delivery (LLM) read chat; `active_step_id` read stale graph | FC-01 two-plane |
| C5 | No inverse-sine / triangle-angle guard on LLM path | `lib/tutor-math-guard.js` — **open** |

### Fix attempts (Session C)

- `proportion-evidence.js` — juxtaposition, parenthetical numerator, `°` strip  
- `concept-evidence.js` — reject only when no clean expected numeric match  
- `concept-evaluator.js` — `reconcileHistoryEvidence()`  
- `verify-partner-s4q17-student-card.js` + `s4q17-student-card.json` replay  

**Status:** **PARTIAL** — API GREEN @ 6/9; browser sign-off and C5 LLM guards pending.

---

## Failure timeline (Session A, annotated)

| Turn | Student | System behavior | Plane failure |
|------|---------|-----------------|---------------|
| Open | "not sure how to start" | Deterministic opening + LLM follow-up | OK |
| Early | Identifies DE ∥ BC | Tutor pivots to wrong triangle (EBC vs ABC) | **Delivery:** no diagram-fact enforcement |
| Mid | 90+55-180 → 35° at C | Tutor accepts wrong angle; teaches cos(35°) | **Delivery:** no angle_binding validator |
| Mid | "WTF" on LaTeX | Raw `\[...\]` in chat | **Delivery:** prompt rule only; no emit guard |
| Mid | "guide me" / stuck | Engagement menu / generic LLM | **Affect:** distress not wired; idle→LLM |
| Late | CE = height? | Loop; tutor cannot clarify perpendicular | **Delivery:** misconceptions student-only |
| Meta | 0/9, idle streak 59 | Analytics count idle; graph frozen | **Measurement honest; delivery dishonest** |

---

## Core logic failures (bank-wide, not S4Q17-only)

| # | Failure | Applies to |
|---|---------|------------|
| F1 | **Graph measures student evidence; tutor correctness is irrelevant** | All 47 cartridges |
| F2 | **LLM is default for idle/stuck** — scaffold tiers exist but are opt-out | All cartridges |
| F3 | **Affect routing incomplete** — distress documented, not implemented | All cartridges |
| F4 | **Cartridge truth is hard for evaluator, soft for tutor** | Any diagram-heavy item |
| F5 | **Misconception interceptors are asymmetric** (student in, tutor out) | All cartridges with `misconceptions` |
| F6 | **Math guard scope mismatch** — gates geometry sims on volume confusion only | Sec 3 SA + Sec 4 geometry |
| F7 | **Orchestrator not extracted** — phase logic drifts in monolith | Maintenance / all |
| F8 | **Verification gates certify wrong plane** — graph sim GREEN ≠ live tutoring GREEN | Release process |

---

## What NOT to do (anti-patterns from this incident)

1. **Add evidence_keywords** for every phrasing a lost student might type — does not fix tutor teaching 35°.
2. **Patch `diagram.description` prose** — still prompt-only; LLM can ignore.
3. **Toggle idle→LLM without scaffold quality** — routing alone does not help if scaffolds are thin.
4. **Trust partner badge "AI tutor"** — means LLM was called, not that reply is correct.
5. **Resume poisoned sessions** — stale analytics (59 idle streak) without New Session confuses testing.

---

## Scalable fix directions (aligned with existing spec)

Priority order — each applies by **`question_type` + cartridge fields**, not question ID.

### P0 — Enforce the TurnBundle contract

Complete the invariant from [session-orchestrator-spec.md](../planning/session-orchestrator-spec.md):

```
evaluate → apply(graph') → target(active_step_id) → select(reply) → validate → emit
```

**Validate** must mean: if tutor output contradicts active step cartridge truth → **drop LLM**, emit `recovery_scaffold` for `active_step_id`, `pedagogy_source: 'cartridge'`.

### P0 — Harden affect routing (partially shipped)

**Already shipped:** `distress` → `buildDistressScaffoldReply` (empathy + one micro-step); `distressStreak >= 2` → `buildDistressReply` engagement menu; no LLM on pure distress path.

**Still required:**

- Profanity must not route to `productive` or provider when avoidable
- Epistemic + profanity: empathy without policy-refusal LLM mimic
- `evaluateTutorReply` on paths that still reach LLM after affect miss

### P0 — Tier-1 scaffold composer (production already scaffold-first)

**Already shipped:** production profile defaults to scaffold-first (`idleRouteLLMEnabled` false until escalation).

**Still required:** tier ≤1 must **not** dump full `recovery_scaffold`; affordance/rejection must escalate tier (`buildLocalTutorReply` L1771–1779). Block idle move classes from positive graph deltas (phantom `tan`/`understand` on `s4q09`).

### P1 — Generalize `evaluateTutorReply()` (declarative validators)

Extend the `proportion_validation` pattern:

| Validator | Cartridge source | Example catch |
|-----------|------------------|---------------|
| `diagram_fact_guard` | `diagram.description` | 35° vs 55°, wrong hypotenuse |
| `forbidden_claims` | `concepts[step].misconceptions` keys | CE-as-height |
| `latex_guard` | engine rule | `\[`, `$$` on student path |
| `angle_binding` | parsed diagram angles | invented angles |

On fail → deterministic scaffold, not another LLM turn.

### P1 — Tutor-output misconception symmetry

Run forbidden-claim check on **tutor reply** before emit, using the same misconception table that guards student input.

### P1 — Extract `runChatTurn()` → `lib/session-orchestrator.js`

Single owner; kill `MAESTRO_ORCHESTRATOR=legacy` in production.

### P2 — Simulator personas for live failure class

Add hard-fails to `lib/coherence-evaluator.js`:

- `geometry_fact_contradiction`
- `tutor_teaches_listed_misconception`
- `idle_llm_loop` (N idle turns without scaffold)
- `latex_in_student_reply`

Personas: `geometry_lost`, `echoes_wrong_tutor`.

### P2 — Doc authority refresh

Update `docs/technical/architecture.md` and `README.md` with:

- `ollama` vs `deepseek` vs `local-fallback` three-way table
- Phase orchestrator as shipped-in-monolith
- Distress/idle gaps until wired

---

## Bank-wide logic shipped (2026-06-25)

| Module | Change | Cartridges affected |
|--------|--------|---------------------|
| `lib/tutor-claim-guard.js` | **New** — LaTeX block, diagram `(not N°)` prohibitions, misconception wrong-claims (not corrections), volume-as-SA | All 47 via cartridge fields |
| `lib/tutor-math-guard.js` | Integrates claim guard; SA formula exemption (2×base + perimeter×height) | Geometry / SA |
| `lib/coherence-evaluator.js` | Full `evaluateTutorReply` on every tutor turn in sim | All |
| `lib/student-move-classifier.js` | Lost-student phrases → `idle` (`not sure where to start`, etc.) | All |
| `lib/session-metrics.js` | Desync false-positive: `perfect square` in skill labels | All |
| `lib/turn-bundle.js` | Cartridge pedagogy on idle/distress exempt from praise-desync | All |
| `lib/reply-selector.js` + `epistemic-repair.js` | Distress → scaffold first; menu only after streak ≥ 2 | All with `recovery_scaffold` |
| `server.js` | Production idle → scaffold-first (not LLM) | All (production profile) |
| `scripts/verify-tutor-claim-guard.js` | Bank-wide validator smoke | 47 |
| `scripts/verify-student-idle-breadth.js` | Production profile + `"I'm stuck"` message | 47 |

**Verification (2026-06-25):** Idle breadth **47/47** · Launch e2e **7/7** · Pilot adversary **3/3** · Claim guard **GREEN** · Idle-loop showcase **3/5** (s3q05, s4q09 fail)

**Live incidents:** **RED** — Session A and Session B **OPEN**. See [live-student-incident-registry-2026-06-25.md](live-student-incident-registry-2026-06-25.md).

---

## Implementation status (2026-06-25, post-forensic — honest)

| P0 item | Code shipped? | Closes live Session A/B? |
|---------|---------------|--------------------------|
| Wire `distress` → scaffold (no menu until streak ≥ 2) | Yes — `lib/reply-selector.js` | **NO** — user still sees bad loops |
| Production idle → scaffold-first | Yes — `idleRouteLLMEnabled` | **NO** — checkpoint spam on Session B |
| Tutor-output validators (`lib/tutor-claim-guard.js`) | Yes | **NO** — not replayed on 59-turn arc |
| Solved-form / product sine-law evidence | Yes — `lib/proportion-evidence.js` | **PARTIAL** — API probe only; browser unconfirmed |
| Pedagogy contract (graph-advance skip interceptors) | Partial — `lib/pedagogy-contract.js` | **NO** — Session B still loops |
| Idle breadth 47/47 + lost-student phrase classifier | Yes | **NO** — single-turn gate insufficient |
| Extract `session-orchestrator.js` | **Not started** | — |
| `verify-live-coherence-breadth.js` replay scripts | **Not started** | — |

---

## Verification (when fixes land)

```bash
# Provider truth
curl -s http://localhost:3001/api/health | jq '{provider, production_tutor_ready, deepseek_configured}'
# Chat meta must show tutor_provider: deepseek with MAESTRO_TUTOR_PROFILE=production

# Live failure replay (manual script — build scripts/replay-s4q17-lost-student.js)
# Persona: 15 turns of idle + wrong-geometry echo + profanity
# Assert: pedagogy_source cartridge on idle; no engagement menu before turn 10;
#         no cos(35) in any tutor reply; coherence.geometry_fact_contradiction = 0

# Regression gates (existing)
node scripts/verify-student-idle-breadth.js
bash scripts/verify-launch-e2e.sh
node student-engine/run.js -p coherence -q s4q17 --save --quiet
```

---

## Relationship to prior S4Q17 work

| Work | Plane | Helped live lost student? |
|------|-------|---------------------------|
| `trig_ratio` / `reject_bands` / `evidence_requires_numeric` | Measurement (graph) | Only if student speaks math-like evidence |
| `diagram.description` patch | Delivery (prompt) | No — soft hint |
| `studentMove` TDZ fix | Infra | Yes — restored DeepSeek calls |
| evidence_keywords expansion | Measurement | Marginal — treats phrasing, not pedagogy |

The lazy concept-complete/no-fail hammer proof ([s4q17-lazy-root-cause-log.md](s4q17-lazy-root-cause-log.md)) remains valid for **simulator evidence policy**. It does **not** close this **live delivery** incident.

---

## References

- **[s4q17-source-booklet-authority-2026-06-25.md](s4q17-source-booklet-authority-2026-06-25.md)** — **CRITICAL** official solution, angle naming, sine-law pairing, height method
- [student-session-coherence.md](../planning/student-session-coherence.md) — thirteen-agent diagnosis (S3Q05 instance)
- [session-orchestrator-spec.md](../planning/session-orchestrator-spec.md) — intended phase machine
- [production-overhaul-2026-06-24.md](../planning/production-overhaul-2026-06-24.md) — provider matrix (claims vs gaps)
- [s4q17-lazy-root-cause-log.md](s4q17-lazy-root-cause-log.md) — simulator/measurement-plane fixes
- Code: `lib/tutor-profile.js`, `lib/reply-selector.js`, `lib/tutor-math-guard.js`, `lib/concept-evaluator.js`, `server.js` `/api/chat`

---

## Reusable lesson

**Name:** *Delivery-plane incoherence* — progress graph and tutor voice obey different rules; LLM turns without validation are not tutoring, they are uncontrolled narration. Simulator GREEN on evidence keywords does not prove a lost student can be helped.

**For pilot stakeholders:** Partner view pedagogy badge ("AI tutor" vs "Guided script") shows **which pipe fired**, not **whether the student was helped**.
