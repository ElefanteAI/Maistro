# Bank-Wide Delivery Swarm Plan (2026-06-25)

> **Mission:** Close FC-01–FC-10 across **all 47 cartridges** with agile, intelligent tutoring — not checkpoint spam, not S4Q17 patches, not simulator-only GREEN.  
> **Failure taxonomy:** [delivery-failure-classes.md](../debug/delivery-failure-classes.md)
> **Historical evidence:** [June 25 class report](../archive/incidents/bank-wide-delivery-failure-classes-2026-06-25.md) · [incident registry](../archive/incidents/live-student-incident-registry-2026-06-25.md)
> **Spec:** [session-orchestrator-spec.md](session-orchestrator-spec.md)  
> **Audit:** [swarm-plan-audit-2026-06-25.md](../archive/incidents/swarm-plan-audit-2026-06-25.md) — codebase verification; duplicate vs gap map

---

## Lineage (not greenfield)

This plan **completes** work started 2026-06-24 — it does not replace prior specs.

| Prior artifact | Relationship |
|----------------|--------------|
| [session-orchestrator-spec.md](session-orchestrator-spec.md) S1–S9 | Refactor order; swarm Wave 1–2 = S1, S4–S5, S8 |
| [production-overhaul-2026-06-24.md](production-overhaul-2026-06-24.md) | Phase orchestrator + affect + TurnBundle **partially shipped** in `server.js` + libs |
| [student-experience-enhancements-prd.md](student-experience-enhancements-prd.md) | TurnBundle laws → GUARD agent (PR-1, PR-14) |
| [student-session-coherence.md](student-session-coherence.md) | Two-plane diagnosis → FC-01 |

---

## Already shipped (do not re-implement)

Verified 2026-06-25 — full table in [swarm-plan-audit-2026-06-25.md](../archive/incidents/swarm-plan-audit-2026-06-25.md).

| Shipped | Gap swarm closes |
|---------|------------------|
| Phase orchestrator **logic** in `server.js` (`MAESTRO_ORCHESTRATOR=phase`) | Extract `session-orchestrator.js`; `/api/chat` ≤ 50 lines |
| Affect-only pre-LLM on phase path | `selectPostEvalReply` split; legacy path removal |
| `pedagogy-contract.js`, post-apply interceptors | Productive → tutor_llm; no cartridge short-circuit on valid work |
| `scaffold-escalation.js`, `buildMicroGapReply` (≈ PR-7) | `scaffold-composer.js` — tier-1 still dumps full `recovery_scaffold`; **PR-7 largely duplicate** |
| `tutor-claim-guard.js` + `evaluateTutorReply` (LLM path) | Registry refactor (PR-12); validate **all** emit paths |
| `proportion-evidence.js`; 3× `proportion_validation` on `s4q17` | `algebra-normalizer.js`; spread to 6+ carts (PR-15) |
| `buildTurnBundle` | `emitTurnBundle()` sole emit (PR-1) |
| `replay_s3q05_live.js`, `verify-tutor-claim-guard.js` | `verify-live-coherence-breadth.js` (PR-18) |

**Baseline today:** `verify-student-idle-loop.js` **3/5** (fails `s3q05`, `s4q09`).

---

## Swarm composition

Five specialist agents produced this plan. Each owns a **plane**; work merges through a single PR DAG and one acceptance pyramid.

| Agent | Plane | Closes | Primary modules |
|-------|-------|--------|-----------------|
| **ORCHESTRATOR** | Turn pipeline owner | FC-01, FC-02 | `session-orchestrator.js`, `turn-bundle.js`, `reply-selector` split |
| **PEDAGOGY** | Smart escalation / anti-loop | FC-03, FC-04, FC-07 | `scaffold-composer.js`, `scaffold-micro-asks.js`, affordance routing |
| **EVIDENCE** | Measurement / notation | FC-05 | `algebra-normalizer.js`, `proportion-evidence.js`, `MAESTRO_STUDENT_JUDGE` |
| **GUARD** | Tutor output + emit gates | FC-06, FC-08 | `tutor-validator-registry.js`, `emitTurnBundle`, opening gate |
| **VERIFY** | Delivery certification | FC-10 | `verify-live-coherence-breadth.js`, replay class scripts, pilot-gate |

**Scalable rule (all agents):** Fix by `question_type` + declarative cartridge fields. **Zero** `if (cart.id === 's4q17')` in engine code.

---

## North star

A real student on **any** of 47 questions can:

1. Write valid math in natural notation → **graph advances**
2. Get **understanding-oriented** replies (tiered scaffold → LLM), not identical checkpoints
3. Use `Hint` / `NO` / `Step by step` → **different** pedagogy paths
4. Never see engine jargon, wrong tutor geometry, or volume-as-SA on surface-area items
5. Pass **L3 delivery gates** (idle-loop + live-coherence), not just keyword probes

---

## Unified architecture (post-swarm)

```
student message
  │
  ▼
┌─────────────────────────────────────────────────────────────┐
│  lib/session-orchestrator.js  — runChatTurn()               │
│  CLASSIFY → EVALUATE → APPLY → TARGET → ROUTE → REPLY        │
│                              → VALIDATE → EMIT              │
└─────────────────────────────────────────────────────────────┘
  │              │                    │              │
  ▼              ▼                    ▼              ▼
move-classifier  concept-evaluator   pedagogy-      tutor-validator-
                 + algebra-normalizer contract      registry
                 + student-judge     + scaffold-    + turn-bundle
                                     composer       emitTurnBundle
```

**Invariant (every turn, every cartridge):**

```
evaluate → apply(graph') → target(active_step_id) → select(reply) → validate → emit(TurnBundle)
```

---

## Sprint map (7 sprints → partner DONE)

| Sprint | Swarm focus | Key deliverables | Gate that flips |
|--------|-------------|------------------|-----------------|
| **S1** | ORCHESTRATOR + PEDAGOGY core | `emitTurnBundle`, reply-selector split, `session-orchestrator.js`, fix pre-apply interceptors | Idle-loop showcase **5/5** |
| **S2** | PEDAGOGY tiers | `scaffold-composer.js`, `scaffold-micro-asks.js`, affordance/rejection routing | `fc03` + `fc04` classes green on 8/13 matrix |
| **S3** | EVIDENCE | `algebra-normalizer.js`, extend proportion extractors, `classifyStepAttempt` → LLM route | INC-003 notation probes; trig matrix rows |
| **S4** | GUARD | `tutor-validator-registry.js`, validate phase, opening overload gate | `verify-tutor-claim-guard` 47-cart fixtures |
| **S5** | VERIFY + EVIDENCE spread | `verify-live-coherence-breadth.js`, replay class library, `proportion_validation` Phase 1 (6 carts) | Live-coherence **13/13** |
| **S6** | ORCHESTRATOR harden + JUDGE | Shadow mode off; `MAESTRO_STUDENT_JUDGE` optional; legacy path removed | `IDLE_LOOP_ALL=1` → **47/47** |
| **S7** | Partner packaging | `showroom-gate.sh` + shame test + INC exemplar replays | **L4 DONE** (§ Verification pyramid) |

---

## Master PR DAG (cross-swarm)

Merge order respects dependencies. **No cartridge JSON** in PR-1–7 except PR-15 (declarative field rollout).

```
Wave 1 — Foundation (S1)
  PR-1   emitTurnBundle extraction                    [ORCHESTRATOR]
  PR-2   reply-selector split (affect vs post-eval)   [ORCHESTRATOR]
  PR-2b  post-advance-interceptors.js extract         [ORCHESTRATOR]

Wave 2 — Pipeline owner (S1)
  PR-3   orchestrator-deps + TurnContext types        [ORCHESTRATOR]
  PR-4   session-orchestrator.js shadow mode          [ORCHESTRATOR]
  PR-5   Wire phase machine; delete pre-apply stack   [ORCHESTRATOR] ← closes FC-02 root

Wave 3 — Smart pedagogy (S2)
  PR-6   scaffold-composer.js tier 0–3                [PEDAGOGY]
  PR-7   scaffold-micro-asks.js by question_type      [PEDAGOGY]
  PR-8   rejection + affordance routing hardening     [PEDAGOGY]

Wave 4 — Measurement (S3)
  PR-9   algebra-normalizer.js                        [EVIDENCE]
  PR-10  pedagogy route: partial/complete → tutor_llm [EVIDENCE + ORCHESTRATOR]
  PR-11  step-templates: slim template, no full recovery [PEDAGOGY]

Wave 5 — Validation + emit (S4)
  PR-12  tutor-validator-registry.js (refactor claim-guard) [GUARD]
  PR-13  validateTutorOutput in orchestrator          [GUARD]
  PR-14  opening overload gate on /api/start          [GUARD]

Wave 6 — Declarative spread (S5)
  PR-15  proportion_validation Phase 1 (6 trig carts) [EVIDENCE]
  PR-16  student-judge.js + shadow mode               [EVIDENCE]

Wave 7 — Certification (S5–S6)
  PR-17  replay/lib/replay-runner.js + class JSONs    [VERIFY]
  PR-18  verify-live-coherence-breadth.js             [VERIFY]
  PR-19  verify-tutor-claim-guard fixture expansion   [GUARD]
  PR-20  coherence-evaluator hard-fails               [GUARD + VERIFY]

Wave 8 — Harden (S6–S7)
  PR-21  MAESTRO_ORCHESTRATOR=phase only; remove legacy [ORCHESTRATOR]
  PR-22  pilot-gate + showroom-gate L3 steps          [VERIFY]
  PR-23  INC-002/003 replay scripts                   [VERIFY]
```

---

## Agent deliverables (detail)

### ORCHESTRATOR — single turn owner

**Root fix for FC-01/02:** Phase path already runs affect-only pre-LLM, then graph apply, then post-apply interceptors (`server.js`). **Still broken:** productive/partial work loses to cartridge short-circuits; legacy path runs interceptors pre-apply; monolithic `selectPreLlmReply`. Target:

```
selectAffectReply ONLY → applyOrchestratorAdvancement → resolvePedagogyRoute → selectPostEvalReply
```

| Deliverable | Closes |
|-------------|--------|
| `lib/session-orchestrator.js` — `runChatTurn()`, `runStartTurn()` | FC-01 |
| `lib/turn-bundle.js` — `emitTurnBundle()` sole emit path | FC-01, FC-08 |
| `lib/reply-selector.js` — `selectAffectReply` / `selectPostEvalReply` | FC-02 |
| `lib/orchestrator-deps.js` — injectable deps, no cart.id branches | Scalability |
| `lib/turn-debug-bundle.js` — coach-plane phase trace | Agility |
| Flags: `MAESTRO_ORCHESTRATOR=phase\|shadow\|legacy`, `MAESTRO_TURN_DEBUG=on` | Rollback |

**Acceptance:** `server.js` `/api/chat` ≤ 50 lines; zero routing in monolith.

---

### PEDAGOGY — agile escalation, not scripts

**Root fix for FC-03/04:** Tier 0–1 never emit full `recovery_scaffold`. Affordances map to **different** tiers.

| Tier | When | Content source |
|------|------|----------------|
| 0 | First idle | `formula_explanation` + type-aware micro-ask |
| 1 | Hint / streak 1 | Formula line only — **not** recovery block |
| 2 | Rejection / streak 3 | Micro-action one-liner |
| 3 | Repeat fingerprint | 2 sentences of recovery → **LLM rephrase** |

| `question_type` | Micro-ask pattern |
|-----------------|-------------------|
| `trigonometry` | Sine-law pairing / trig ratio |
| `algebra` | Equation or simplified expression |
| `geometry` | Length/area relationship |
| `statistics` | Data pattern / option comparison |
| `linear_relations` | Slope, intercept, coordinate |
| `composite` | First evidence keyword as target |

**Acceptance:** `IDLE_LOOP_ALL=1 verify-student-idle-loop.js` → **47/47**.

---

### EVIDENCE — semantic measurement without keyword bloat

**Root fix for FC-05:** `algebra-normalizer.js` pipeline (N0–N8) before all matchers.

| Stage | Example |
|-------|---------|
| `X`/`×` normalize | `SIN(D)=49.33X(SIN135/73` → parseable |
| Solved-form | `sin(d)=49.33*sin(135)/73` |
| Cross-multiply | `sin(d)*73 = sin(135)*49.33` |
| Inverted ratio | `sin(135)/73 = sin(d)/49.33` |

**Declarative rollout:** `proportion_validation` from **3 concepts on `s4q17` today** → **~24 concepts on 6 carts** (s4q06, s4q09, s4q17, s4q18, s4q26 + trig steps).

**`MAESTRO_STUDENT_JUDGE=on` (optional):** Separate call on residual blocked concepts; cannot override misconception block or `llm_judge_requires_evidence` without deterministic signal.

**Acceptance:** `check_keyword_matching.js` + new `verify-semantic-evidence.js`; productive paraphrase → `tutor_llm` not checkpoint.

---

### GUARD — tutor truth before student sees text

**Root fix for FC-06/08:** Registry validators sourced from cartridge fields, filtered by `question_type` profile.

| Validator | Source | Carts |
|-----------|--------|-------|
| `diagram_fact_guard` | `diagram.description` | 34 |
| `forbidden_claims` | `misconceptions` | 45 |
| `volume_as_sa` | geometry subclass detector | SA items (e.g. s3q05) |
| `latex_guard` | engine rule | 47 |
| Opening gate | `buildStudentOpening` | 47 |

**On validate fail:** Tiered cartridge scaffold — **never** retry LLM same turn.

**Acceptance:** `verify-tutor-claim-guard.js` auto-fixtures per cart; `replay_s3q05_live.js` no volume-as-SA.

---

### VERIFY — certify delivery, not graph

**Verification pyramid:**

```
L4  Partner pilot (showroom-gate + shame test)
L3  Multi-turn delivery ← FIX LIVES HERE
    idle-loop 47/47 + live-coherence-breadth 13/13 + class replays
L2  Single-turn (launch 47/47 + idle-breadth 47/47) ✅ today
L1  Bank shape (partner-bank + tutor-claim-guard)
L0  Notation (check_keyword_matching)
```

**New:** `scripts/verify-live-coherence-breadth.js` + `scripts/replay/classes/*.json` (FC-class keyed, not question-keyed).

**Showcase matrix (13 carts):**

| Type | Carts |
|------|-------|
| geometry SA | s3q05, s3q16 |
| geometry diagram | s4q18, s4q26 |
| trigonometry | s4q09, s4q06 |
| algebra | s4q05, s4q24 |
| linear_relations | s4q15, s3q08 |
| statistics | s3q01, s4q08 |
| composite | s4q16 |

**Definition of DONE:** `showroom-gate.sh` GREEN + idle-loop 5/5 + live-coherence 13/13 + shame test pass.

---

## Agility mechanisms (smart + scalable)

| Mechanism | Purpose |
|-----------|---------|
| **Phase trace** (`MAESTRO_TURN_DEBUG`) | Coach sees CLASSIFY→EMIT path per turn |
| **Shadow orchestrator** | Dual-run legacy vs phase; diff bundles in CI |
| **Tiered scaffold** | Deterministic early, LLM only when counters demand |
| **Student judge (optional)** | Semantic pass on paraphrases keywords miss |
| **Class-based replays** | New cart inherits FC tests via matrix, not new scripts |
| **Validator registry** | New diagram fact = edit cartridge description, not server.js |
| **Feature flags** | Rollback without redeploy |

---

## Anti-patterns (swarm rejects)

1. S4Q17-only `evidence_keywords` rows  
2. Single-message API probe as "fixed"  
3. Simulator lazy GREEN as partner sign-off  
4. New interceptors in `server.js`  
5. Full `recovery_scaffold` at tier 1  
6. LLM retry on validate fail  
7. Per-question replay scripts instead of FC-class scripts  

---

## Immediate execution order (next 48h)

| # | Action | Owner agent | Unblocks |
|---|--------|-------------|----------|
| 1 | PR-1 `emitTurnBundle` | ORCHESTRATOR | All emit gates |
| 2 | PR-2 reply-selector split | ORCHESTRATOR | FC-02 ordering |
| 3 | PR-6 `scaffold-composer` tier 0–1 | PEDAGOGY | s3q05/s4q09 idle-loop |
| 4 | PR-9 `algebra-normalizer` | EVIDENCE | INC-003 notation |
| 5 | PR-17 replay-runner skeleton + `fc04-affordance.json` | VERIFY | Measurable progress |
| 6 | Run showcase idle-loop; document failures | VERIFY | Honest baseline |

```bash
# Baseline before Wave 1
MAESTRO_TUTOR_PROFILE=production node scripts/verify-student-idle-loop.js
node scripts/check_keyword_matching.js
```

---

## Success metrics

| Metric | Today | Target |
|--------|------:|-------:|
| Failure classes OPEN | 8/10 | **0/10** |
| Idle-loop showcase | 3/5 | **5/5** → **47/47** |
| Live-coherence matrix | 0/13 | **13/13** |
| `proportion_validation` carts | 1 (`s4q17`, 3 concepts) | **6+** |
| `server.js` chat handler lines | ~570 | **≤50** |
| Exemplar INC sessions | OPEN | **CLOSED** |
| Partner pilot L4 | Partial | **DONE** |

---

## References

| Doc | Role |
|-----|------|
| [delivery-failure-classes.md](../debug/delivery-failure-classes.md) | Active FC-01–FC-10 taxonomy and verification routes |
| [live-student-incident-registry-2026-06-25.md](../archive/incidents/live-student-incident-registry-2026-06-25.md) | Historical exemplar sessions |
| [session-orchestrator-spec.md](session-orchestrator-spec.md) | Phase machine spec |
| [student-session-coherence.md](student-session-coherence.md) | Two-plane diagnosis |
| [student-experience-enhancements-prd.md](student-experience-enhancements-prd.md) | TurnBundle constraints |

---

## Reusable lesson

**Swarm without orchestrator extraction is another symptom layer.** The five agents agree: **one `runChatTurn()` owner**, **tiered pedagogy**, **declarative evidence**, **emit validation**, and **L3 delivery gates** — applied by `question_type` and cartridge fields — is the only scalable path to close all 47 questions.