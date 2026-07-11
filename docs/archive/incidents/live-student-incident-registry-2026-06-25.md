# Live Student Incident Registry (2026-06-25)

> **Authority:** Live pasted sessions are the product acceptance test. When this registry disagrees with simulator GREEN or CHANGELOG "Fixed" bullets, **this registry wins**.
>
> **Scalability:** This file records **where** failures were observed. **What** is broken bank-wide and **how** to fix it scalably lives in **[bank-wide-delivery-failure-classes-2026-06-25.md](bank-wide-delivery-failure-classes-2026-06-25.md)** — **47 cartridges**, failure classes FC-01–FC-10, fixes by `question_type` + cartridge fields, **not** by question ID.

---

## Part I — Bank-wide status (read first)

| Doc | Role |
|-----|------|
| **[bank-wide-delivery-failure-classes-2026-06-25.md](bank-wide-delivery-failure-classes-2026-06-25.md)** | **PRIMARY** — FC-01–FC-10, 47-cartridge inventory, scalable P0 roadmap, anti-patterns |
| [session-orchestrator-spec.md](../planning/session-orchestrator-spec.md) | Target architecture — single `runChatTurn()` |
| [student-session-coherence.md](../planning/student-session-coherence.md) | Why two planes diverge |
| [llm-primary-delivery.md](../technical/llm-primary-delivery.md) | Student routing (2026-06-26); INC-001–004 predate this |
| [math-state-tutoring-architecture.md](../planning/math-state-tutoring-architecture.md) | **P0 fix** for tutoring incoherence (postmortem RC1–RC5) |

### Executive status (47-cartridge plane)

| Plane | Status | Evidence |
|-------|--------|----------|
| **Delivery failure classes FC-01–FC-10** | **OPEN** (most) / **PARTIAL** (FC-06–08) | See bank-wide doc |
| **Idle-loop (showcase gate)** | **GREEN** | `verify-student-idle-loop.js` **5/5** showcase (2026-06-25 post-P0) |
| **Idle-loop (bank-wide)** | **GREEN** | `IDLE_LOOP_ALL=1 verify-student-idle-loop.js` **47/47** (2026-06-25 post-P0) |
| **Live coherence breadth (L3)** | **GREEN** | `verify-live-coherence-breadth.js` **16/16** — 13-cart matrix + INC-001/002/003 replays |
| **Idle breadth (single-turn)** | GREEN | `verify-student-idle-breadth.js` **47/47** — necessary, insufficient |
| **Keyword probes** | GREEN | `check_keyword_matching.js` **88/88** — includes LLM-primary routing cases |
| **Live exemplar sessions** | **PARTIAL** | INC-001/002/003 L3 replay GREEN; partner UI manual bar remains |

**Bottom line:** Delivery sim gates are **GREEN** (idle-loop 47/47, L3 coherence 15/15). Partner UI manual confirmation for INC-001/002/003 remains the release bar; failure classes FC-01–FC-10 are still **mostly OPEN** at the class level.

---

## Part II — Exemplar incidents (where classes surfaced)

These are **instances** of bank-wide classes — not the scope of engineering.

| ID | Cartridge | Classes surfaced | Detail | Status |
|----|-----------|------------------|--------|--------|
| **INC-001** | `s3q05` | FC-03, FC-06, FC-07, FC-08, FC-09 | [s3q05-live-ux-postmortem](../archive/incidents/s3q05-live-ux-postmortem-2026-06-24.md) | **PARTIAL** |
| **INC-002** | `s4q17` | FC-01, FC-06, FC-07, FC-10 | [s4q17 forensic](../archive/incidents/s4q17-live-student-failure-multi-agent-2026-06-25.md) § Session A | **PARTIAL** — L3 replay GREEN; partner UI unconfirmed |
| **INC-003** | `s4q17` | FC-02, FC-03, FC-04, FC-05 | [s4q17 forensic](../archive/incidents/s4q17-live-student-failure-multi-agent-2026-06-25.md) § Session B | **PARTIAL** — `verify-partner-inc003.js` API GREEN @ 3/9; **browser sign-off pending** |
| **INC-004** | `s4q17` | FC-01, FC-03, FC-05, FC-06 | [INC-004 evolution](../archive/incidents/s4q17-inc004-evolution-and-discovery-2026-06-25.md) · [forensic](../archive/incidents/s4q17-live-student-failure-multi-agent-2026-06-25.md) § Session C | **PARTIAL** — `verify-partner-s4q17-student-card.js` API GREEN @ 6/9 `finds_bd`; RC5 LLM guards open |

**Note:** INC-002, INC-003, and INC-004 share a cartridge but prove **different** failure surfaces. Fixing INC-003 compact `X` notation does **not** close INC-004 natural algebra; neither closes INC-002 wrong-geometry delivery.

---

## INC-001 — `s3q05` (geometry / surface area)

**Classes:** FC-03, FC-06, FC-07, FC-08, FC-09  
**Registry role:** Proves SA/volume confusion and stuck loops are **not S4Q17-specific** — idle-loop and L3 replay **pass** on production profile (2026-06-25); live browser UX may still differ.

| Symptom | Class |
|---------|-------|
| Volume taught as base area | FC-06 |
| `idk` loops, placeholder scaffold | FC-03 |
| Profanity → model refusal | FC-07 |
| Concept Evaluation / tracker leak | FC-08 |
| 4/5 progress while lost | FC-09 |

**Status:** **PARTIAL** — `replay_s3q05_live.js` safety GREEN; FC-03/06/09 **OPEN**.

---

## INC-002 — `s4q17` Session A (lost student)

**Classes:** FC-01, FC-06, FC-07, FC-10  
**Outcome:** 59 turns, **0/9** — honest graph, dishonest tutor

| Symptom | Class |
|---------|-------|
| Tutor teaches wrong angles / CE-as-height | FC-06 |
| 59 idle turns, engagement menus | FC-01, FC-07 |
| Sim GREEN ≠ live help | FC-10 |

**Status:** **PARTIAL** — `s4q17-inc002.json` replay passes L3 gate (2026-06-25); partner UI browser confirmation still required.

---

## INC-003 — `s4q17` Session B (partner UI checkpoint loop)

**Classes:** FC-02, FC-03, FC-04, FC-05  
**URL:** `http://127.0.0.1:3001/?partner=1&q=s4q17`  
**Outcome:** **3/9** stuck @ `sets_angle_d_sine_law`

| Turn | Student | Classes |
|------|---------|---------|
| 1–2 | `SIN(D)=49.33X…` valid setup | FC-05, FC-02 |
| 3 | `I DONT KNOW WHAT IS THAT` | FC-03 |
| 4–6 | `NO` ×3 | FC-04, FC-03 |
| 7+ | `Hint`, `Step by step` | FC-04 |

**Status:** **PARTIAL** — `verify-partner-inc003.js` passes with partner headers @ 3/9 warmup (sine setup advances, `NO`/Hint escalate); **browser confirmation still required**.

---

## INC-004 — `s4q17` Session C (student-card / natural notation)

**Classes:** FC-01, FC-03, FC-05, FC-06  
**URL:** `http://127.0.0.1:3001/?partner=1&q=s4q17`  
**Trigger:** ChatGPT Pro guided live test with **student card** exact lines  
**Outcome:** **3/9** stuck @ `sets_angle_d_sine_law` despite valid sine-law + sin(D) work in chat → **6/9** @ `finds_bd` after parser + history reconcile fix

| Symptom | Class | New vs INC-003? |
|---------|-------|-----------------|
| `sin(D) = 49.33sin(135)/73` not credited | FC-05 | **Yes** — juxtaposition, not compact `X` |
| Full line with `0.7071` rejects `computes_sin_d` | FC-05 | **Yes** — reject_bands vs intermediate |
| Tutor asks angle D; panel still step 4 | FC-01 | **Yes** — mid-progress desync |
| "I'm stuck" → sine-law setup again | FC-03 | Same symptom, **new cause** — no history rescan |
| `119.867` "very close"; obtuse D | FC-06 | **Yes** — LLM calculator/geometry |

**Discovery doc:** [s4q17-inc004-evolution-and-discovery-2026-06-25.md](../archive/incidents/s4q17-inc004-evolution-and-discovery-2026-06-25.md)

**Status:** **PARTIAL** — `verify-partner-s4q17-student-card.js` API GREEN; browser + RC5 guards pending.

---

## Part III — Fix-attempt ledger (bank-wide modules only)

| Module | Failure classes | Cartridge scope | Closes exemplar? |
|--------|-----------------|-----------------|------------------|
| `lib/session-orchestrator.js` | FC-01, FC-02 | **47** — **shipped** (`runChatTurn`, `prepareVisibleReply`) | Partial — legacy paths remain |
| `lib/pedagogy-contract.js` | FC-02 | **47** — partial in `server.js` | INC-003 **NO** |
| `lib/scaffold-escalation.js` | FC-03 | **47** | INC-001/003 **NO** |
| `lib/reply-routing-policy.js` | FC-04 | **47** | INC-003 **NO** |
| `lib/proportion-evidence.js` | FC-05 | All concepts with proportion/ratio evidence | INC-003 partial; INC-004 **partial** (grammar grid) |
| `lib/concept-evidence.js` (reject_bands) | FC-05 | Concepts with `numeric_validation.reject_bands` | INC-004 **partial** |
| `lib/concept-evaluator.js` (`reconcileHistoryEvidence`) | FC-01, FC-03 | **47** — idle/stuck paths | INC-004 **partial** |
| `lib/tutor-claim-guard.js` | FC-06 | Diagram + misconception carts | INC-002 **NO** |
| `lib/reply-selector.js` | FC-07 | **47** | Partial |
| `emitTurnBundle` / strip gates | FC-08 | **47** | INC-001 partial |

**Rejected (not bank-wide):** S4Q17-only keyword rows, single-message API probes, `s4q17` sim hammer as live sign-off.

---

## Part IV — Verification (bank-wide bar)

| Gate | Scope | Pass today | Closes FC |
|------|-------|------------|-----------|
| `verify-student-idle-breadth.js` | **47/47** | ✅ | FC-03 weakly |
| `verify-student-idle-loop.js` | 5 showcase | ✅ **5/5** | FC-02–04 |
| `IDLE_LOOP_ALL=1` idle-loop | **47** | ✅ **47/47** | FC-02–04 |
| `verify-live-coherence-breadth.js` | 13-cart matrix + INC replays | ✅ **16/16** | FC-10 |
| `replay_s3q05_live.js` | INC-001 safety | ✅ | FC-08 partial |
| `scripts/replay/carts/s3q05-inc001.json` | INC-001 L3 replay | ✅ | FC-03/06/08 |
| `scripts/replay/carts/s4q17-inc002.json` | INC-002 L3 replay | ✅ | FC-01/06/07/10 |
| `scripts/replay/carts/s4q17-inc003.json` | INC-003 L3 replay | ✅ | FC-02–05 |
| `scripts/verify-partner-s4q17-student-card.js` | INC-004 natural notation | ✅ API @ 6/9 | FC-05, FC-10 |
| `scripts/replay/carts/s4q17-student-card.json` | INC-004 transcript | ✅ | FC-05 |

**Pass criteria for scalable closure:**

1. ✅ `IDLE_LOOP_ALL=1 node scripts/verify-student-idle-loop.js` → **47/47**
2. ✅ Showcase matrix passes `verify-live-coherence-breadth.js` → **16/16**
3. ⏳ Exemplar INC-001/002/003 replay GREEN; partner UI manual confirmation still required
4. No fix merged that only touches one `cart.id` without a class link in [bank-wide doc](bank-wide-delivery-failure-classes-2026-06-25.md)

---

## How to verify

```bash
MAESTRO_TUTOR_PROFILE=production node server.js

# Bank-wide (necessary)
IDLE_BREADTH_ALL=1 node scripts/verify-student-idle-breadth.js   # 47/47
node scripts/verify-student-idle-loop.js                          # 5 showcase — must be 5/5

# Bank-wide (sufficient when run)
IDLE_LOOP_ALL=1 node scripts/verify-student-idle-loop.js          # 47/47
MAESTRO_TUTOR_PROFILE=production node scripts/verify-live-coherence-breadth.js  # 16/16
MAESTRO_TUTOR_PROFILE=production node scripts/verify-partner-inc003.js          # INC-003 @ 3/9
MAESTRO_TUTOR_PROFILE=production node scripts/verify-partner-s4q17-student-card.js  # INC-004 @ 6/9

# Exemplar replays
node scripts/replay_s3q05_live.js
# INC-001/002/003: scripts/replay/carts/s3q05-inc001.json, s4q17-inc002.json, s4q17-inc003.json
```

---

## References

- **[bank-wide-delivery-failure-classes-2026-06-25.md](bank-wide-delivery-failure-classes-2026-06-25.md)** — scalability authority
- [s3q05-live-ux-postmortem-2026-06-24.md](../archive/incidents/s3q05-live-ux-postmortem-2026-06-24.md)
- [s4q17-live-student-failure-multi-agent-2026-06-25.md](../archive/incidents/s4q17-live-student-failure-multi-agent-2026-06-25.md)
- [s4q17-lazy-root-cause-log.md](../archive/simulator/s4q17-lazy-root-cause-log.md) — sim only, not live