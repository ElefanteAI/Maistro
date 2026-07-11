# S4Q17 INC-004 — Evolution, Root Causes, and How to Discover This Class

> **Trigger:** Load when a live or partner session shows **graph stuck while tutor chat moves forward**, **idle recovery re-asks completed steps**, or **simulator GREEN but student-card notation fails**.
>
> **Diagnostic question:** Is this a repeat of INC-003, a new layer of the same failure class, or a different class — and how would we catch it before a human pastes a 20-turn transcript?
>
> **Authority chain:** [bank-wide-delivery-failure-classes-2026-06-25.md](bank-wide-delivery-failure-classes-2026-06-25.md) (classes) → [live-student-incident-registry-2026-06-25.md](live-student-incident-registry-2026-06-25.md) (exemplars) → this doc (INC-004 lineage + discovery).

---

## Part I — What came before (you must read this first)

S4Q17 is not one bug. It is a **stack of exemplar sessions**, each proving a different slice of bank-wide failure classes FC-01–FC-10.

| Exemplar | Session | Student profile | Progress | Primary classes | What it proved |
|----------|---------|-----------------|----------|-----------------|----------------|
| **INC-002** | A | Lost, no structure | **0/9** | FC-01, FC-06, FC-07, FC-10 | Graph honest, **tutor dishonest** — wrong angles, CE-as-height, 59 idle turns |
| **INC-003** | B | Compact notation, affordances | **3/9** stuck | FC-02, FC-03, FC-04, FC-05 | **Cartridge loop** at sine-law — `SIN(D)=49.33X…`, `NO`/`Hint` repeat checkpoint |
| **INC-004** | C | Student-card / natural algebra | **3/9** → **6/9** after fix | FC-01, FC-03, FC-05 (+ FC-06 LLM) | **Graph/delivery desync** — tutor asks for angle D while panel says step 4; parser gaps on *human* notation |

**Same cartridge. Three different failure surfaces.** Fixing INC-003 compact `X` notation did **not** close INC-004. That is expected, not regression.

### Timeline (how understanding evolved)

```
2026-06-22  Simulator lazy concept-complete/no-fail hammer (9/9 oracle student)
     ↓      Evidence policy fixed for keyword-shaped lazy persona — NOT live lost student
2026-06-25  INC-002 Session A pasted — "0/9 honest graph, dishonest tutor"
     ↓      Named FC-01 two-plane incoherence; delivery ≠ measurement
2026-06-25  INC-003 Session B pasted — partner UI @ 3/9, checkpoint loop
     ↓      Named FC-05 notation + FC-03 scaffold loop; patched compact solved-form
2026-06-25  Gates GREEN (idle-loop 47/47, L3 16/16) — claimed PARTIAL closure
     ↓      **False confidence:** gates used notation parsers already accepted
2026-06-25  INC-004 Session C (ChatGPT Pro student-card live test)
     ↓      **New discovery layer:** natural student notation + reject_bands + history rescan
2026-06-25  Parser + reconcileHistoryEvidence shipped; student-card API 6/9 GREEN
```

**Lesson:** Each layer looked like "the same loop" in the UI but had a **different root mechanism**. Treating them as one S4Q17 bug causes whack-a-mole.

---

## Part II — How INC-004 is new (not "INC-003 again")

### What looked the same (symptoms)

- Progress stuck at **3/9** · `sets_angle_d_sine_law`
- "I'm stuck" → "Write the sine-law proportion…"
- TESTING panel: `local-fallback · cartridge · move idle`
- Student had **already** written valid sine-law work

### What was actually different (mechanisms)

| Dimension | INC-003 (Session B) | INC-004 (Session C) |
|-----------|---------------------|---------------------|
| **Student notation** | Compact exam shorthand: `SIN(D)=49.33X(SIN135/73` | **Natural homework notation:** `sin(D) = 49.33sin(135)/73`, parentheses, `×`, full substitution line |
| **Parser failure mode** | Missing solved-form for `X` / no-space compact | **Juxtaposition** (`49.33sin`), **parenthetical numerator**, **reject_bands** killing multi-number lines |
| **Tutor behavior** | Mostly cartridge checkpoint loop | **Split brain:** LLM advanced ("use inverse sine") while **graph frozen** |
| **New student inputs** | `NO` ×3, `Hint`, `Step by step` | `sin(135°) = √2/2`, combined line with `0.7071`, wrong calc `119.867`, angle sum work through `A ≈ 16.5°` |
| **Proof of desync** | Productive classifier + cartridge fallback | Student completed steps 4–6 in chat; panel still step 4 |

INC-004 is the **first exemplar** that proves:

1. **FC-05 has depth** — fixing one notation family (`X`, compact) leaves others (juxtaposition, parentheses).
2. **FC-01 manifests mid-progress** — not only "0/9 lost student" (INC-002) but **partial credit desync** at 3/9.
3. **reject_bands** is a **measurement bug**, not delivery — intermediate trig constants poison numeric credit.
4. **Idle policy + no history rescan** turns measurement gaps into **active regression** (RC3 in forensic).

### Root-cause stack (INC-004, causal order)

```
RC1  Evidence parser too narrow (proportion-evidence.js)
       → sets_angle_d_sine_law never LIT for natural algebra
RC2  reject_bands applied to all numbers in message (concept-evidence.js)
       → computes_sin_d rejected when sin(135°) ≈ 0.7071 on same line
RC3  Graph advancement current-turn-only; idle blocks delta; no history rescan
       → "I'm stuck" anchors to stale BLOCKED step → recovery_scaffold regression
RC4  active_step_id from graph only; delivery reads chat (LLM) separately
       → tutor teaches step 6, panel shows step 4
RC5  LLM calculator/geometry (separate class, FC-06)
       → 119.867 "very close"; obtuse D = 151.5° — not fixed by RC1–RC3
```

**INC-003 fixes addressed RC1 partially** (compact `X` form). **INC-004 exposed RC1b, RC2, RC3** — which INC-003 replay never triggered.

---

## Part III — How this is evolving (product + engineering)

### Evolution axis 1: Student fidelity

| Era | Who tests | What they type | What breaks |
|-----|-----------|----------------|-------------|
| Simulator oracle | Lazy Malik / hammer personas | Keyword-shaped evidence eventually | Graph policy, lazy shortcuts |
| INC-003 replay | Scripted compact lines | `SIN(D)=49.33X…` | Cartridge loop, affordances |
| **INC-004 student-card** | **Human-faithful lines** | Spaces, `≈`, √2/2, juxtaposition, "I'm stuck" | **Measurement grammar** + desync |

The test harness is **converging on real students**. Each convergence exposes a layer simulators were blind to.

### Evolution axis 2: Failure class maturity

| Class | INC-002 | INC-003 | INC-004 |
|-------|---------|---------|---------|
| FC-01 two-plane | Tutor wrong, graph 0/9 | Partial | **Graph lags chat at 3/9** |
| FC-05 notation | — | Compact form | **Natural algebra + reject_bands** |
| FC-03 scaffold | Engagement menus | Checkpoint loop | Regression **after** valid work in history |
| FC-06 tutor truth | Wrong geometry | — | **Inverse sine / obtuse angle** |

FC-01 and FC-05 are **deepening**, not closing. FC-10 (verification certifies wrong plane) remains open: gates passed while INC-004 was RED.

### Evolution axis 3: Fixes (what shipped for INC-004)

| Module | Change | Closes |
|--------|--------|--------|
| `lib/proportion-evidence.js` | Juxtaposition, parenthetical solved-form, `°` strip | RC1b |
| `lib/concept-evidence.js` | reject_bands only when no **clean** expected match | RC2 |
| `lib/concept-evaluator.js` | `reconcileHistoryEvidence()` before idle | RC3 |
| `lib/student-move-classifier.js` | `DEFAULT_LOCALE` import | CLI/guard crash |
| `scripts/verify-partner-s4q17-student-card.js` | Live-faithful replay gate | FC-10 discovery |
| `scripts/replay/carts/s4q17-student-card.json` | Canonical transcript | Regression |

**Still open:** RC5 (LLM guards), FC-01 full sync (delivery always keyed to reconciled graph), spreading `proportion_validation` beyond 3 concepts on one cart.

---

## Part IV — How you discover this (before a human pastes 20 turns)

### Discovery principle

> **Simulators certify personas. Live sessions certify notation.**
>
> A failure is discoverable when you **vary the input grammar** while holding the **math constant**.

### Method 1 — Notation matrix (unit probe)

Run `conceptHasEvidence()` across a **grammar grid**, not one golden line:

```bash
cd /Users/m4pro/Documents/Codex/Maistro
node -e "
import { conceptHasEvidence } from './lib/concept-evidence.js';
import { readFileSync } from 'fs';
const cart = JSON.parse(readFileSync('./data/cartridges/sec4/s4q17_trapezoid_area.json','utf8'));
const grid = [
  'sin(D)/49.33 = sin(135)/73',
  'sin(D) = 49.33*sin(135)/73',
  'sin(D) = 49.33sin(135)/73',
  'sin(D) = (49.33 × sin(135°)) / 73',
  'sin(D) = (49.33 × 0.7071) / 73 ≈ 0.478',
];
for (const m of grid) {
  const s = conceptHasEvidence(cart.concepts.sets_angle_d_sine_law, m);
  const c = conceptHasEvidence(cart.concepts.computes_sin_d, m);
  console.log({ m, sets_angle_d_sine_law: s, computes_sin_d: c });
}
"
```

**Red flag:** Same math, different grammar → different booleans. That is FC-05 discoverable **without** starting the server.

INC-004 was found exactly this way after the live paste — the grid above was RED before the fix.

### Method 2 — Partner API replay (delivery + graph)

```bash
MAESTRO_TUTOR_PROFILE=production node server.js
MAESTRO_TUTOR_PROFILE=production node scripts/verify-partner-s4q17-student-card.js
MAESTRO_TUTOR_PROFILE=production node scripts/verify-partner-inc003.js
```

| Script | Notation family | Min lit | Active step |
|--------|-----------------|---------|-------------|
| `verify-partner-inc003.js` | Compact `X` | 4+ | advances past sine setup |
| `verify-partner-s4q17-student-card.js` | Natural + stuck | **6** | **`finds_bd`** |

**Red flag:** INC-003 GREEN + student-card RED = **notation depth gap** (FC-10).

### Method 3 — Desync detector (two-plane)

After each chat turn, assert:

```
graph_advanced === (lit_count increased)
active_step_id === first BLOCKED in concept_order
tutor_reply does not ask for work matching a LIT or evidenced step in session.history
```

**INC-004 signature:** `lit_count` flat, tutor mentions inverse sine / angle D, panel still `sets_angle_d_sine_law`.

Automatable from `X-Maestro-Test-Insights: 1` response fields: `lit_count`, `active_step_id`, `coherence.progress_reply_aligned`.

### Method 4 — Idle-after-progress fuzz

Sequence pattern:

1. Send **productive** line that should credit step N
2. Send `I'm stuck` / `Hint` / `NO`
3. Assert reply does **not** contain `recovery_scaffold` for step N−1 or N

**INC-004 / RC3 signature:** step 4 scaffold after step 4–5 math already in history.

`reconcileHistoryEvidence()` was the scalable fix; fuzz belongs in L3 gate as INC-004 replay.

### Method 5 — Student-card as product artifact

The ChatGPT Pro **student card** is a **discovery document**, not just UX:

- Exact lines students are told to type
- Expected MAESTRO behavior per line
- Explicit **acceptance rules** (e.g. accept `√2/2` and `0.7071`)

**Process:** When writing a student card, run each line through Method 1 **before** classroom use. Mismatch → FC-05 bug, not "student error."

---

## Part V — Verification bar (INC-004 closure)

| Check | Command / artifact | Status (2026-06-25) |
|-------|-------------------|---------------------|
| Notation grid | `check_keyword_matching.js` (+ new asserts) | ✅ 88 cases |
| Student-card API | `verify-partner-s4q17-student-card.js` | ✅ 6/9 @ `finds_bd` |
| INC-003 regression | `verify-partner-inc003.js` | ✅ |
| L3 breadth | `verify-live-coherence-breadth.js` | ✅ 16/16 (add student-card to L3 — **recommended**) |
| Browser partner UI | Manual New Session on `?partner=1&q=s4q17` | ⏳ pending |
| LLM 119.867 / obtuse D | Tutor math guard | ❌ open (RC5) |

**INC-004 status:** **PARTIAL** — measurement chain fixed in API; browser sign-off and RC5 open.

---

## Part VI — Reusable lessons (for any cartridge)

1. **One GREEN gate per notation family is insufficient** — FC-05 requires grammar grids.
2. **Same symptom ≠ same root cause** — checkpoint loop can be parser, scaffold, or desync.
3. **Graph honesty is not product quality** — INC-002 had honest 0/9; INC-004 had dishonest *sync* at 3/9.
4. **Idle is correct to block current-turn credit** — wrong was failing to **reconcile history**.
5. **reject_bands must know target vs intermediate** — any multi-number trig line can retrigger this.
6. **Student cards are test specs** — if the card says to type a line, that line must be in CI.

---

## References

- [live-student-incident-registry-2026-06-25.md](live-student-incident-registry-2026-06-25.md) — INC-004 row
- [s4q17-live-student-failure-multi-agent-2026-06-25.md](s4q17-live-student-failure-multi-agent-2026-06-25.md) — § Session C
- [bank-wide-delivery-failure-classes-2026-06-25.md](bank-wide-delivery-failure-classes-2026-06-25.md) — FC-01, FC-05, FC-10
- [s4q17-lazy-root-cause-log.md](s4q17-lazy-root-cause-log.md) — sim-only (do not confuse with live)
- `scripts/replay/carts/s4q17-student-card.json`
- `scripts/verify-partner-s4q17-student-card.js`
