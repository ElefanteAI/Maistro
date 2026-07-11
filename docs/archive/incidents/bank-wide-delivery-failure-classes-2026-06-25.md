# Bank-Wide Delivery Failure Classes (2026-06-25)

> **Scope:** All **47** English cartridges · **310** concepts · Sec 3 + Sec 4  
> **Not in scope:** Per-question keyword patches, S4Q17-only hacks, simulator oracle proofs as live quality certificates  
> **Authority:** When this doc disagrees with a single-cartridge debug log or CHANGELOG "Fixed" bullet, **this doc wins** for scalability expectations.  
> **Exemplar sessions:** [live-student-incident-registry-2026-06-25.md](live-student-incident-registry-2026-06-25.md) § Part II — S3Q05 and S4Q17 are where classes **surfaced**, not what we fix in isolation.  
> **Delivery mode (2026-06-26):** Student LLM-primary — [llm-primary-delivery.md](../technical/llm-primary-delivery.md). FC rows are class-level; FC-02 **PARTIAL** on student plane until live re-sign-off.

---

## Why this exists

Live pasted sessions proved MAESTRO's **delivery plane** is broken bank-wide. Prior work documented and patched **S4Q17** symptoms while claiming simulator GREEN — that is not scalable engineering.

**Scalable rule:** Every fix must apply by **`question_type` + declarative cartridge fields**, never by question ID. If a change only makes sense in `s4q17_trapezoid_area.json`, it is a **symptom patch** and must not close a failure class.

---

## Bank inventory (what scales)

| Dimension | Count | Scalable hook |
|-----------|------:|---------------|
| Cartridges | **47** | `cart.id`, `cart.question_type` |
| Concepts | **310** | `concepts[stepId]` fields |
| `question_type` values | 6 | `geometry` (10), `algebra` (20), `statistics` (7), `linear_relations` (6), `trigonometry` (3), `composite` (1) |
| Cartridges with `diagram` | **34** | `diagram.description` → tutor emit guards |
| Concepts with `recovery_scaffold` | **26** | Checkpoint loop class — any step with this field |
| Concepts with `misconceptions` | **135** | Interceptor + tutor-output symmetry |
| Concepts with `numeric_validation` | **54** | False numeric-mismatch class |
| Concepts with `proportion_validation` | **3** on **1** cartridge (`s4q17`: `finds_bc_and_ab`, `finds_ab`, `sets_angle_d_sine_law`) | Declarative pattern must **spread** to all trig/sine-law steps — not stay S4Q17-only |
| Concepts with `llm_judge_requires_evidence` | **20** | Measurement vs delivery split |

---

## Failure class index (FC = bank-wide)

| Class | Name | Affected cartridges | Exemplar incident | Status |
|-------|------|---------------------|-------------------|--------|
| **FC-01** | Two-plane incoherence | **47/47** | INC-002 (0/9 honest graph, dishonest tutor) | **OPEN** |
| **FC-02** | Cartridge-first interceptor stack | **47/47** (legacy / coach plane) | INC-003 (productive → checkpoint) | **PARTIAL** (student LLM-primary 2026-06-26) |
| **FC-03** | Static `recovery_scaffold` loop | **26** concepts · **7** cartridges | INC-003 (`NO`/`Hint`/`Step by step`) | **OPEN** |
| **FC-04** | Affordance → same script | **47/47** | INC-003 | **OPEN** |
| **FC-05** | Valid work not advancing (notation) | **47/47** (keyword + declarative evidence) | INC-003 (`SIN(D)=49.33X…`) | **OPEN** |
| **FC-06** | Unvalidated tutor output | **34** diagram + **10** geometry + SA items | INC-001 (cubic as base), INC-002 (35°) | **PARTIAL** |
| **FC-07** | Affect / distress mis-routing | **47/47** | INC-001 (profanity refusal), INC-002 (engagement menu) | **PARTIAL** |
| **FC-08** | Student-surface leaks | **47/47** | INC-001 (Concept Evaluation, tracker jargon) | **PARTIAL** |
| **FC-09** | Progress chip ≠ understandable steps | **47/47** | INC-001 (4/5 while lost) | **OPEN** |
| **FC-10** | Verification certifies wrong plane | **47/47** (release process) | Sim GREEN while live RED | **OPEN** |

**Idle-loop gate already proves FC-02/03/04 on non-S4Q17 cartridges:** `verify-student-idle-loop.js` showcase fails **`s3q05`** (geometry/SA) and **`s4q09`** (trigonometry) — not only S4Q17.

---

## FC-01 — Two-plane incoherence

**Mechanism:** Concept graph (measurement) and tutor voice (delivery) obey different rules.

| Plane | Job | Can be honest while other lies? |
|-------|-----|--------------------------------|
| Measurement | `proposeConceptDeltas` → evidence keywords, proportions, numerics | Yes |
| Delivery | `select(reply)` → LLM, interceptors, scaffolds | Yes |

**Applies to:** Every cartridge. Sec 3 SA, Sec 4 trig, algebra rational equations — same split.

**Scalable fix (P0):** Enforce TurnBundle invariant in one owner — [session-orchestrator-spec.md](../planning/session-orchestrator-spec.md):

```
evaluate → apply(graph') → target(active_step_id) → select(reply) → validate → emit
```

**Not scalable:** Tweaking `s4q17` evidence_keywords so graph moves while tutor still loops.

---

## FC-02 — Cartridge-first interceptor stack

**Mechanism:** Cartridge interceptors (template, wrong-tool, misconception, numeric mismatch, guided-step) can short-circuit **after** graph apply on the phase path, or **before** advance on the legacy path. Productive student math can be classified `productive` while interceptors still emit `local-fallback · cartridge`.

**Applies to:** All cartridges on every chat turn. Severity rises when step has `misconceptions`, `numeric_validation`, or `proportion_validation`.

**Partial today:** Student + `MAESTRO_LLM_PRIMARY` → productive/partial/graph-advanced/idle to `tutor_llm` (`llm-primary-policy.js`, `session-orchestrator.js`). **Still OPEN:** `MAESTRO_LLM_PRIMARY=false`, coach plane, legacy path, unhandled `cartridge_probe` routes (swarm audit).

**Scalable fix (P0):** Complete extraction per [session-orchestrator-spec.md](../planning/session-orchestrator-spec.md):

- Graph advance on this turn → **skip** post-eval interceptors on stale message
- `classifyStepAttempt` = complete/partial → route to **tutor LLM**, cartridge as fallback
- Interceptors only for true misconception or empty attempt

**Bank-wide modules (partial today):** `pedagogy-contract.js`, `pedagogy-selector.js`, `interceptor-reply.js`, `step-attempt.js` — see [swarm-plan-audit-2026-06-25.md](../archive/incidents/swarm-plan-audit-2026-06-25.md)

**Proof required:** `IDLE_LOOP_ALL=1 node scripts/verify-student-idle-loop.js` — **47/47**, not showcase 5.

---

## FC-03 — Static `recovery_scaffold` loop

**Mechanism:** When student is stuck, system emits full `recovery_scaffold` text from active concept. Same fingerprint on repeat. No tier shrink, no LLM paraphrase, no micro-gap.

**Applies to:** **26 concepts** across cartridges with `recovery_scaffold` field — currently `algebra` (4 carts), `geometry` (3 carts). Pattern will grow as more steps add scaffolds.

**Scalable fix (P0):** Bank-wide escalation policy in `lib/scaffold-escalation.js`:

| Tier | Source | When |
|------|--------|------|
| 0 | One focus question from step | First idle on step |
| 1 | `novice_scaffold` or slim micro-gap | Second repeat |
| 2 | `recovery_scaffold` (abbreviated) | Third repeat |
| 3 | Tutor LLM with narrow prompt | `deterministicEmitCount >= 2` or student rejection |

**Not scalable:** Rewriting one checkpoint string in `s4q17_trapezoid_area.json`.

---

## FC-04 — Affordance tokens → same script

**Mechanism:** UI sends `Hint`, `Step by step`, `NO` as student messages. `reply-routing-policy.js` maps these to scaffold paths that repeat the same checkpoint.

**Applies to:** **47/47** — partner UI and dev UI both use affordances.

**Scalable fix (P0):** `lib/reply-routing-policy.js` affordance table:

| Token | Must not | Must |
|-------|----------|------|
| `Hint` | Re-emit full checkpoint | Tier-0 focus or formula_hint (on demand) |
| `Step by step` | Same as `Hint` | Escalate tier or LLM walkthrough |
| `NO` | Repeat prior reply fingerprint | Acknowledge rejection + different pedagogy path |

**Proof:** Same idle-loop script with affordance lines — all 47 cartridges.

---

## FC-05 — Valid work not advancing (notation / algebra shape)

**Mechanism:** Evidence layer only recognizes narrow canonical forms — and **over-recognizes** substring false positives. Human paraphrases (caps, `X` for `×`, solved-form vs ratio-form, inverted ratios) fail → tutor punishes valid setup. Idle phrases can light concepts (`tan` ⊂ `understand` on `s4q09` → `opening_goal_cascade`) while delivery stays stuck.

**Applies to:** **All 47** via `conceptHasEvidence` / `matching.js`. Worst where declarative validators exist but are under-deployed:

| Field | Cartridges today | Should spread to |
|-------|------------------|------------------|
| `proportion_validation` | 3 concepts / 1 cart (`s4q17`) | All `geometry` + `trigonometry` trig/sine-law steps |
| `numeric_validation` | 54 concepts | Any step with computed numeric result |
| Keyword lists | 310 concepts | **Deprecated** as primary path → `MAESTRO_STUDENT_JUDGE` + normalizers |

**Scalable fix (P0):**

1. **`lib/proportion-evidence.js`** — algebra normalizer: cross-multiply, solved-form, product-form, `X`/`×`, case — **not** S4Q17 sine literals hardcoded in server
2. **`MAESTRO_STUDENT_JUDGE`** — semantic pass/fail against `concept.description` + `evidence_keywords` intent
3. **Declarative `proportion_validation`** on every trig-ratio and sine-law concept site-wide

**Not scalable:** Adding `SIN(D)=49.33X(SIN135/73` to one keyword array.

---

## FC-06 — Unvalidated tutor output

**Mechanism:** Tutor LLM output is not validated against cartridge truth before emit. Diagram facts, SA vs volume, angle bindings — prompt hints only.

**Applies by `question_type`:**

| `question_type` | Risk | Validator source |
|-----------------|------|------------------|
| `geometry` (10) | Wrong angles, wrong sides, CE-as-height | `diagram.description`, `misconceptions` |
| `algebra` (20) | Wrong equivalence, factor drop | `misconceptions`, numeric guards |
| `trigonometry` (3) | Wrong ratio pairing | `proportion_validation` |
| SA subclasses | Volume taught as area | `tutor-claim-guard` volume-as-SA |

**Scalable fix (P1):** Extend `lib/tutor-claim-guard.js` + `evaluateTutorReply()` with declarative validators (spec in [s4q17-live-student-failure-multi-agent-2026-06-25.md](../archive/incidents/s4q17-live-student-failure-multi-agent-2026-06-25.md) § P1 table) — wired for **all** cartridges with `diagram` or `misconceptions`, not geometry guard if `cart.id === 's4q17'`.

**Partial today:** `verify-tutor-claim-guard.js` runs bank-wide samples — but live arcs not replayed.

---

## FC-07 — Affect / distress mis-routing

**Mechanism:** Profanity, hostility, `none`/`you're wrong` should pre-empt LLM per [session-orchestrator-spec.md](../planning/session-orchestrator-spec.md) Phase 0.

**Partial today:** `distress` / `epistemic_challenge` / `quit` short-circuit via `selectPreLlmReply` when `MAESTRO_AFFECT≠off` (default) — `buildDistressScaffoldReply` on first distress turn, engagement menu after `distressStreak >= 2`. **Still OPEN:** profanity + epistemic cue → epistemic not distress; profanity + math → `productive` may reach LLM; live INC-001/002 symptoms persist.

**Applies to:** **47/47**

**Scalable fix (P0):** Harden `classifyStudentMove` priority; never forward raw profanity to provider; distress → empathy + one micro-step, not skip menu on turn 1.

---

## FC-08 — Student-surface leaks

**Mechanism:** Engine jargon, fenced `concept_eval`, tracker dumps, opening tip walls reach student UI.

**Applies to:** **47/47** on `/api/start` and `/api/chat` student-deploy plane.

**Scalable fix (P0):** `emitTurnBundle()` gates — `stripInternalTrackerLanguage` on **all** emit paths including `/api/start`; one opening question per TurnBundle ([student-experience-enhancements-prd.md](../planning/student-experience-enhancements-prd.md)).

---

## FC-09 — Progress chip ≠ understandable steps

**Mechanism:** UI shows `N/M concepts lit` while student cannot articulate where they are or reach MC answer.

**Applies to:** **47/47**

**Scalable fix (P1):** `lib/session-progress.js` — human step labels; optional "understandable step" KPI in coherence evaluator.

---

## FC-10 — Verification certifies wrong plane

**Mechanism:** Release gates optimize graph completion with oracle students, not delivery quality with human paraphrase + affordances.

| Gate | Scope | Certifies | Does not certify |
|------|-------|-----------|------------------|
| `check_keyword_matching.js` | Probes | Notation parsing | Tutoring |
| `verify-student-idle-breadth.js` | **47/47** | 1× `"I'm stuck"` | 10-turn loops |
| `verify-student-idle-loop.js` | 5 showcase | Multi-turn repeat | **Fails s3q05, s4q09** today |
| Simulator lazy/coherence | Per cartridge | Oracle path | Partner UI |
| `replay_s3q05_live.js` | 1 script | Safety only | Pedagogy |

**Scalable fix (P0):** `scripts/verify-live-coherence-breadth.js` — production profile, **class-based scripts** per FC, run across **showcase matrix** (min 10 cartridges: 2 per `question_type`).

---

## Scalable fix roadmap (priority order)

| P | Deliverable | Closes classes | Touches |
|---|-------------|----------------|---------|
| **P0** | `lib/session-orchestrator.js` — `runChatTurn()` | FC-01, FC-02 | 47 carts |
| **P0** | Pedagogy contract wired in orchestrator only | FC-02, FC-03, FC-04 | 47 carts |
| **P0** | Scaffold tier + repeat guard + affordance table | FC-03, FC-04 | 47 carts |
| **P0** | Algebra / evidence normalizer + judge hook | FC-05 | 47 carts |
| **P0** | `verify-student-idle-loop.js` → **47/47** GREEN | FC-02–04, FC-10 | 47 carts |
| **P0** | `verify-live-coherence-breadth.js` | FC-10 | Showcase matrix |
| **P1** | Declarative tutor validators from cartridge fields | FC-06 | 34+ carts |
| **P1** | Spread `proportion_validation` to all trig/sine steps | FC-05 | geometry + trig types |
| **P1** | Progress / coherence KPI | FC-09 | 47 carts |

---

## Anti-patterns (explicitly rejected)

1. **S4Q17-only evidence_keywords** for each live paraphrase  
2. **S4Q17-only** `proportion_validation` while other sine-law carts use raw keywords  
3. **API probe on one message** as "fixed" without 47-cartridge idle-loop + live replay  
4. **Simulator lazy GREEN** as partner-pilot quality sign-off  
5. **New interceptors in `server.js`** without orchestrator extraction — monolith drift  

---

## Showcase cartridge matrix (idle-loop / live replay)

Minimum bank-wide proof set — **not** S4Q17-only:

| `question_type` | Showcase cartridges | FC most visible |
|-----------------|---------------------|-----------------|
| geometry (SA) | `s3q05`, `s3q16` | FC-06, FC-03 (`s3q05` **fails** idle-loop) |
| geometry (diagram) | `s4q18`, `s4q26` | FC-06, FC-03 |
| trigonometry | `s4q09`, `s4q06` | FC-05, FC-02 (`s4q09` **fails** idle-loop) |
| algebra | `s4q05`, `s4q24` | FC-05, FC-03 |
| linear_relations | `s4q15`, `s3q08` | FC-05 |
| statistics | `s3q01`, `s4q08` | FC-08 |
| composite | `s4q23` | FC-01 |

S4Q17 (`s4q17`) is **one geometry/trig exemplar** in this matrix — not the scope boundary.

---

## References

- [live-student-incident-registry-2026-06-25.md](live-student-incident-registry-2026-06-25.md) — exemplar sessions only (Part II)
- [student-session-coherence.md](../planning/student-session-coherence.md)
- [session-orchestrator-spec.md](../planning/session-orchestrator-spec.md)
- [technical/cartridges.md](../technical/cartridges.md) — schema for declarative fields