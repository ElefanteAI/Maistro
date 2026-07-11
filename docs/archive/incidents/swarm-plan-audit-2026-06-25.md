# Swarm Plan Audit — Codebase vs Documentation (2026-06-25)

> **Mission:** Verify [bank-wide-delivery-swarm-plan-2026-06-25.md](../planning/bank-wide-delivery-swarm-plan-2026-06-25.md) and related debug docs against the **actual repo** — flag duplicate work, wrong claims, and confirmed gaps.  
> **Superseded (2026-06-26):** Idle/scaffold-first and production-DeepSeek student claims = **pre-LLM-primary**. Current: [llm-primary-delivery.md](../technical/llm-primary-delivery.md).  
> **Method:** Pass 1 — grep + read `server.js`, `lib/*`, docs. Pass 2 — **five swarm agent lenses** + root-cause simulation of failing gates. Ran `verify-student-idle-loop.js` → **3/5**; reproduced `s4q09` phantom advance in isolation.

---

## Executive summary

| Verdict | Detail |
|---------|--------|
| **Swarm plan direction** | **Correct** — FC-01–FC-10, orchestrator extraction, L3 gates are the right priorities |
| **Swarm plan framing** | **Needs correction** — ~23 PRs overlap S1–S9; **PR-7 duplicates `buildMicroGapReply`**; PR-6 partially exists in `buildLocalTutorReply` tiers |
| **First-pass audit missed** | Idle **scaffold-first on production** (not LLM-first); `s4q09` phantom root cause (`tan` ⊂ `understand`); unhandled `pedagogyRoute` values; PRD Law 2 violated |
| **Forensic doc errors** | Distress wiring, proportion count, FC-02 pre-apply, **idle LLM default** — all corrected below |
| **Do not re-implement** | Pedagogy contract, affect pre-LLM, post-apply interceptors (phase path), `buildMicroGapReply`, tutor-claim-guard, proportion-evidence parsers, scaffold escalation policy, turn-bundle builder |
| **Still not done** | `session-orchestrator.js`, `emitTurnBundle()`, tier-0/1 **composer** (not full `recovery_scaffold` dump), block idle→graph evidence, `algebra-normalizer.js`, validate on **all** emits, `verify-live-coherence-breadth.js` |

---

## Multi-agent audit (pass 2)

Each lens owns a plane. Findings are **independent**; conflicts resolved by live-session authority (INC-001/002/003).

### ORCHESTRATOR — turn pipeline owner (FC-01, FC-02)

| Finding | Severity | Evidence |
|---------|----------|----------|
| Phase path order is **mostly correct** | Partial ship | Affect-only pre-LLM → `applyOrchestratorAdvancement` → `resolvePedagogyRoute` → interceptors/scaffold/LLM (`server.js` L2429–2676) |
| `resolvePedagogyRoute` routes **not handled** in `server.js` | **Bug** | `affect`, `interceptor`, `cartridge_probe` have **no** `if (route === …)` branch — fall through to LLM. If `MAESTRO_AFFECT=off`, distress hits LLM |
| `useOrchestrator` in `reply-selector.js` is **dead** | Debt | Dep declared L16, never read — split incomplete |
| `opening_goal_cascade` advances graph on **idle** turns | **Bug** | `I don't understand` → substring `tan` → `PENDING` on child → parent `understands_goal` LIT (`concept-evaluator.js` L110–127) |
| `shouldBlockGraphDelta` skips idle/guided/affordance | **Bug** | Only blocks epistemic/quit/injection — idle messages can still propose keyword deltas (FC-02 + FC-05) |
| Extraction still required | Gap | No `session-orchestrator.js`; `finalizeReply` is sole emit (~70 lines inline) |

**ORCHESTRATOR verdict:** Swarm PR-4/5 direction correct, but PR-5 must add **idle move class → block positive graph deltas** and handle all `resolvePedagogyRoute` routes explicitly.

---

### PEDAGOGY — escalation / anti-loop (FC-03, FC-04, FC-07)

| Finding | Severity | Evidence |
|---------|----------|----------|
| Production idle is **scaffold-first**, not LLM-first | **Doc wrong** | `idleRouteLLMEnabled`: unset + production profile → **false** unless streak ≥2 (`scaffold-escalation.js` L70–76). Test profile → LLM |
| Session B loop is **cartridge spam**, not DeepSeek improvisation | Reframes INC-003 | Tier ≤1 in `buildLocalTutorReply` still emits **full** `recovery_scaffold` (L1771–1779) — FC-03 root |
| Affordance routing **exists** | Partial ship | `isStudentRejection`, `isEngagementAffordance` → idle scaffold path (`reply-routing-policy.js`) |
| `buildMicroGapReply` + `gateDeterministicReply` **exist** | Duplicate PR-7 | `lib/pedagogy-selector.js` — slim partial-work replies + repeat guard |
| `scaffold-composer.js` still needed | Gap | Tier policy spread across `server.js` `buildLocalTutorReply` (~250 lines) — not one bank-wide composer |
| Distress **wired** | Partial ship | `buildDistressScaffoldReply` pre-LLM; menu only at `distressStreak >= 2` |

**PEDAGOGY verdict:** Forensic doc claim “idle → LLM default” is **inverted** for production. Real pain = **deterministic checkpoint dump** + affordance tier not escalating (FC-03/04). PR-6 = extract/refactor tiers, not invent policy from scratch.

---

### EVIDENCE — measurement / notation (FC-05)

| Finding | Severity | Evidence |
|---------|----------|----------|
| `s4q09` phantom advance **reproduced** | **Root cause** | Turn 4 `I don't understand` → `keywordMatch(msg, 'tan')` true (substring) → `selects_tangent_ratio` PENDING → `opening_goal_cascade` lights `understands_goal` |
| `check_keyword_matching.js` 86/86 **misses this** | FC-10 | Probes use **intentional** math strings, not idle phrases — measurement plane GREEN while delivery gate RED |
| `proportion_validation` | Partial | 3 concepts on `s4q17` only; parsers in `proportion-evidence.js` shipped |
| `algebra-normalizer.js` | Gap | Not in repo — still needed for INC-003 solved-form notation |
| `MAESTRO_STUDENT_JUDGE` | Gap | Not built; keywords remain primary on phase path |
| `classifyStepAttempt` | Partial ship | `lib/step-attempt.js` routes partial/complete toward tutor_llm |

**EVIDENCE verdict:** PR-9 + PR-16 correct. **New P0:** idle/stuck move classes must not create `PENDING` or `LIT` proposals; short math keywords (`tan`, `sin`, `cos`) need boundary rules in `keywordMatch` or `evidence-hygiene.js`.

---

### GUARD — tutor output + emit gates (FC-06, FC-08)

| Finding | Severity | Evidence |
|---------|----------|----------|
| `tutor-claim-guard.js` **shipped** | Partial | Diagram angles, misconceptions, LaTeX, volume-as-SA |
| `evaluateTutorReply` **LLM-only** | **PRD violation** | `server.js` ~L2753 — cartridge/`local-fallback`/`misconception` paths skip guard |
| PRD Law 2: “validators on **every** tutor reply” | **Not met** | [student-experience-enhancements-prd.md](../planning/student-experience-enhancements-prd.md) § Law 2 |
| `finalizeReply` strips leaks | Partial | `stripInternalTrackerLanguage` + `redactPreMasteryLeakage` on all paths — FC-08 partial |
| `emitTurnBundle` | Gap | `buildTurnBundle` exists; no sole emit owner |
| PR-12 | Refactor | Registry wrap of existing guards — not new architecture |

**GUARD verdict:** PR-13 is the real blocker for FC-06 live closure — run `evaluateTutorReply` (or registry) inside `finalizeReply` before `recordSessionTurn`, with cartridge fallback on fail.

---

### VERIFY — delivery certification (FC-10)

| Finding | Severity | Evidence |
|---------|----------|----------|
| Idle-loop **3/5** | Honest RED | `s3q05`: `progress_reply_desync` turn 10; `s4q09`: phantom lit from idle script |
| Idle-breadth **47/47** | Weak signal | Single-turn `"I'm stuck"` — misses multi-turn loops |
| Keyword **86/86** | Wrong plane | Does not probe idle-phrase substring false positives |
| `verify-live-coherence-breadth.js` | Missing | Swarm PR-18 still required |
| Script header mismatch | Minor | Idle-loop sends `X-Maestro-Response-Plane: student-deploy`; UI sends `student` (`public/index.html` L3082) — shaping differs; gate still catches delivery failures |
| `coherence-evaluator.js` | Partial | Simulator hard-fails exist — not wired to partner release gate |

**VERIFY verdict:** Three gates certify **three different planes**. Only idle-loop + live replay certify delivery. Add probe: idle script must keep `lit_count === 0` (bank-wide).

---

### Cross-agent synthesis

```
                    ORCHESTRATOR                PEDAGOGY                 EVIDENCE
                    ─────────────               ────────                 ────────
Idle turn flow:     advance graph (BUG)    →    dump recovery_scaffold  ←  "tan" in "understand"
                    route gaps if AFFECT=off     (not LLM on prod)          phantom parent cascade
                           │                        │                         │
                           └────────────┬───────────┴─────────────────────────┘
                                        ▼
                              GUARD: no validate on cartridge path
                                        ▼
                              VERIFY: 3/5 idle-loop RED (honest)
```

**Agreement across all five agents:** Extraction (`session-orchestrator.js` + `emitTurnBundle`) is necessary but **not sufficient** — without idle-graph block + tier-1 composer + validate-all-emits, extraction recreates the same loops in a new file.

---

## Lineage map (swarm plan is a continuation, not a restart)

| Prior doc | Adopted | Swarm overlap |
|-----------|---------|---------------|
| [session-orchestrator-spec.md](../planning/session-orchestrator-spec.md) | 2026-06-24 | S1–S9 refactor order = swarm Wave 1–2 (ORCHESTRATOR agent) |
| [production-overhaul-2026-06-24.md](../planning/production-overhaul-2026-06-24.md) | in progress | Phase orchestrator, affect routing, TurnBundle fields, math guard — **partially shipped** |
| [student-experience-enhancements-prd.md](../planning/student-experience-enhancements-prd.md) | 2026-06-24 | TurnBundle laws, opening gate, progress_label — swarm GUARD + FC-08 |
| [student-session-coherence.md](../planning/student-session-coherence.md) | diagnosis | Two-plane FC-01 — same root cause |
| [bank-wide-delivery-failure-classes-2026-06-25.md](bank-wide-delivery-failure-classes-2026-06-25.md) | authority | FC classes swarm agents map to |

**Rule:** New PRs should say **“completes S4”** or **“extracts S1”**, not “introduces phase orchestrator.”

---

## Already shipped (do not treat as net-new in swarm PRs)

| Module / behavior | Location | Closes (partial) | Swarm PR that duplicates |
|-------------------|----------|------------------|--------------------------|
| Phase orchestrator **logic** (not file extract) | `server.js` `/api/chat` when `MAESTRO_ORCHESTRATOR≠legacy` | FC-01 partial, FC-02 partial | PR-4, PR-5 (partially done) |
| Affect-only pre-LLM (phase path) | `server.js` L2429–2457 — `selectPreLlmReply` with **affect deps only** | FC-07 partial | PR-2 (split **incomplete**, affect half done) |
| Post-apply interceptors (phase path) | `server.js` `runPostAdvanceInterceptors()` after `applyOrchestratorAdvancement` | FC-02 partial | PR-2b (extract only) |
| `buildTurnPedagogyContext`, `resolvePedagogyRoute`, `shouldRouteProductiveToTutor` | `lib/pedagogy-contract.js` | FC-02 | — |
| `classifyStepAttempt` | `lib/step-attempt.js` | FC-05 partial | PR-10 (extend, not create) |
| `buildMicroGapReply`, `gateDeterministicReply` | `lib/pedagogy-selector.js` | FC-03 partial | PR-6/7 (tier composer still missing) |
| Scaffold tiers + repeat detection + `idleRouteLLMEnabled` | `lib/scaffold-escalation.js` | FC-03 partial | PR-6 (needs composer, not policy) |
| Distress / epistemic / quit pre-LLM | `lib/reply-selector.js` + `lib/epistemic-repair.js` | FC-07 partial | P0 in forensic doc — **already wired** |
| `sineLawSolvedFormEvidence`, trig ratio parsers | `lib/proportion-evidence.js` | FC-05 partial (s4q17) | PR-9 (normalizer still missing) |
| `proportion_validation` on 3 concepts | `data/cartridges/sec4/s4q17_trapezoid_area.json` | FC-05 partial | PR-15 (spread, not first deploy) |
| Tutor claim guard (diagram angles, misconceptions, LaTeX, volume-as-SA) | `lib/tutor-claim-guard.js` → `evaluateTutorReply()` in `lib/tutor-math-guard.js` | FC-06 partial | PR-12 should be **registry refactor**, not new architecture |
| `buildTurnBundle`, coherence fields | `lib/turn-bundle.js` | FC-08 partial | PR-1 (`emitTurnBundle` **not** extracted) |
| Student opening gate | `lib/student-opening.js` + `resolveSessionOpening` | FC-08 partial | PR-14 (harden opening overload) |
| INC-003 pedagogy probes | `scripts/check_keyword_matching.js` (86/86) | FC-05 measurement only | Not live delivery proof |
| `replay_s3q05_live.js`, `verify-tutor-claim-guard.js`, idle-breadth 47/47 | `scripts/` | FC-08/10 partial | PR-17/19 extend |

---

## Confirmed gaps (swarm plan correct — still required)

| Item | Evidence | Swarm PR |
|------|----------|----------|
| `lib/session-orchestrator.js` | File does not exist; ~570 lines orchestration in `server.js` | PR-3, PR-4, PR-21 |
| `emitTurnBundle()` sole emit | `finalizeReply` inline in `server.js`; no `emitTurnBundle` export | PR-1 |
| `selectAffectReply` / `selectPostEvalReply` split | `selectPreLlmReply` still monolithic; `useOrchestrator` dep **unused** in `reply-selector.js` | PR-2 |
| Legacy path pre-apply interceptors | `server.js` L2677–2680 — `MAESTRO_ORCHESTRATOR=legacy` runs interceptors before advance | PR-5 (legacy removal) |
| `scaffold-composer.js` | Not in repo; tier-1 still dumps full `recovery_scaffold` via `buildIdleAwareLocalFallback` | PR-6 |
| `algebra-normalizer.js` | Not in repo | PR-9 |
| `MAESTRO_STUDENT_JUDGE` / `student-judge.js` | Not in repo | PR-16 |
| `verify-live-coherence-breadth.js` | Not in repo | PR-18 |
| `evaluateTutorReply` on all paths | Only LLM path ~L2753; deterministic/cartridge emits skip guard | PR-13 |
| Idle-loop delivery gate | **3/5** showcase; `s3q05` desync, `s4q09` phantom advance | S1 acceptance |

---

## Documentation errors corrected (2026-06-25)

### 1. Distress “not wired” — **WRONG**

**Was claimed in:** [s4q17-live-student-failure-multi-agent-2026-06-25.md](s4q17-live-student-failure-multi-agent-2026-06-25.md) § Agent A/C.

**Reality:** When `MAESTRO_AFFECT≠off` (default), `classifyStudentMove` → `distress` → `selectPreLlmReply` → `buildDistressScaffoldReply` → `finalizeReply` **before any LLM call** (`server.js` L2429–2457, `reply-selector.js` L71–82).

**Remaining FC-07 gaps (why status stays PARTIAL):**

- Profanity + epistemic cue (`none`, etc.) → `epistemic_challenge`, not `distress` (`student-move-classifier.js` L81–86)
- Profanity + math signal → `productive` → may reach LLM (L96–102)
- `evaluateTutorReply` not run on distress/cartridge paths
- Live INC-001/002 symptoms may predate wiring or hit classification edge cases

### 2. `proportion_validation` count — **WRONG**

**Was claimed:** “1 concept” / “1 cartridge” in [bank-wide-delivery-failure-classes-2026-06-25.md](bank-wide-delivery-failure-classes-2026-06-25.md).

**Reality:** **3 concepts** on **1 cartridge** (`s4q17`): `finds_bc_and_ab`, `finds_ab`, `sets_angle_d_sine_law`. No other cartridge has the field yet. Swarm target “6+ cartridges” remains valid.

### 3. FC-02 “interceptors before graph apply” — **OVERSTATED for phase path**

**Was claimed:** All turns run cartridge interceptors pre-apply.

**Reality (phase path, default):**

1. Affect-only `selectPreLlmReply` (no volume/numeric/misconception/guided in deps)
2. `applyOrchestratorAdvancement`
3. `resolvePedagogyRoute` → optional post-apply interceptors, proportion templates, idle scaffold

**Still broken (FC-02 OPEN):** Productive/partial work can still lose to post-apply cartridge short-circuits when `skipCartridgeShortCircuit` is false; legacy path unchanged; double-gate risk (`gateDeterministicReply` + interceptors).

### 4. PR-12 `tutor-validator-registry.js` — **reframe**

Not greenfield. Refactor `tutor-claim-guard.js` + `evaluateTutorReply()` into a registry; wire validate phase in orchestrator **before** emit on **every** path.

### 5. Idle “LLM-first by default” — **WRONG** (pass 2)

**Was claimed in:** [s4q17-live-student-failure-multi-agent-2026-06-25.md](s4q17-live-student-failure-multi-agent-2026-06-25.md) § Agent B L70, P0 flip `MAESTRO_IDLE_ROUTE_LLM=false`.

**Reality:** Unset env + `MAESTRO_TUTOR_PROFILE=production` → `idleRouteLLMEnabled` returns **false** until streak counters escalate (`scaffold-escalation.js` L70–76). Production is already scaffold-first; Session B loops are **cartridge checkpoint repetition** (FC-03), not default DeepSeek idle.

### 6. `s4q09` phantom advancement — **root cause found** (pass 2)

**Symptom:** `verify-student-idle-loop.js` — lit 1 from idle-only script.

**Mechanism:** Turn 4 `I don't understand` → `keywordMatch` hits `tan` in `selects_tangent_ratio` evidence → `keyword_deferred` PENDING → `opening_goal_cascade` lights `understands_goal`. Reproduced in Node simulation against `s4q09_tangent_ratio.json`.

**Fix class:** FC-05 + ORCHESTRATOR — block positive deltas on `idle`/`guided_step`/affordance moves; tighten short trig keyword boundaries.

---

## PR deduplication guide

| Swarm PR | Status today | Action |
|----------|--------------|--------|
| PR-1 `emitTurnBundle` | Not done | **Do** — extract from `finalizeReply` |
| PR-2 reply-selector split | **Half done** (affect pre-apply on phase path) | **Do** — `selectPostEvalReply`; wire `useOrchestrator`; remove legacy monolith |
| PR-2b post-advance-interceptors extract | Logic exists inline | **Do** — file extract only |
| PR-4 session-orchestrator.js | Not done | **Do** |
| PR-5 delete pre-apply stack | Done for phase; legacy remains | **Do** — legacy removal + PR-21 |
| PR-6 scaffold-composer | Tier logic in `buildLocalTutorReply`; tier≤1 dumps full scaffold | **Extract/refactor**, not greenfield |
| PR-7 scaffold-micro-asks | **`buildMicroGapReply` exists** | **Cancel or merge** into PR-6 |
| PR-9 algebra-normalizer | Not done | **Do** |
| **NEW** idle-graph block | `shouldBlockGraphDelta` omits idle/guided | **Add** — blocks phantom + desync |
| PR-12 tutor-validator-registry | Guards exist | **Refactor**, not new design |
| PR-15 proportion_validation Phase 1 | 3 concepts on s4q17 exist | **Spread** to 6 carts, don't redeploy s4q17 |
| PR-16 student-judge | Not done | **Do** |
| PR-18 verify-live-coherence-breadth | Not done | **Do** |

---

## Verification snapshot (2026-06-25)

**Pass 2 (pre-P0):**

```bash
node scripts/verify-student-idle-loop.js
# IDLE LOOP: 3/5 ok
#   s3q05: turn 10: progress_reply_desync
#   s4q09: phantom_advancement: lit 1 from idle-only script

node scripts/check_keyword_matching.js   # 86/86 (measurement plane)
node scripts/verify-student-idle-breadth.js  # 47/47 (weak FC-03 signal)
```

**Post-P0 (2026-06-25):**

```bash
MAESTRO_TUTOR_PROFILE=production node scripts/verify-student-idle-loop.js          # 5/5 GREEN
IDLE_LOOP_ALL=1 MAESTRO_TUTOR_PROFILE=production node scripts/verify-student-idle-loop.js  # 47/47 GREEN
MAESTRO_TUTOR_PROFILE=production node scripts/verify-live-coherence-breadth.js     # 16/16 GREEN
node scripts/check_keyword_matching.js   # 89/89
```

Shipped since audit: `lib/session-orchestrator.js`, `emitTurnBundle()`, `shouldBlockGraphDelta` idle block, `composeTierScaffoldReply`, trig word boundaries, `scripts/verify-live-coherence-breadth.js`, `scripts/replay/`.

**Authority:** Live pasted sessions (INC-001/002/003) > L3 coherence breadth > idle-loop > keyword probes > sim GREEN.

---

## References

| Doc | Role |
|-----|------|
| [bank-wide-delivery-swarm-plan-2026-06-25.md](../planning/bank-wide-delivery-swarm-plan-2026-06-25.md) | Execution DAG (updated with lineage + already-shipped) |
| [bank-wide-delivery-failure-classes-2026-06-25.md](bank-wide-delivery-failure-classes-2026-06-25.md) | FC definitions (proportion count corrected) |
| [live-student-incident-registry-2026-06-25.md](live-student-incident-registry-2026-06-25.md) | Exemplar sessions |
| [session-orchestrator-spec.md](../planning/session-orchestrator-spec.md) | S1–S9 source of truth for refactor order |