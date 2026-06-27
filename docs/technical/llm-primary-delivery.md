# LLM-Primary Student Delivery

> **Status:** shipped 2026-06-26 (student plane default)  
> **Authority:** Supersedes conflicting **current-behavior** claims in pre-2026-06-26 forensics (`s4q17-live-student-failure-*`, `swarm-plan-audit-*`). Those docs remain valid for **historical** sessions only.  
> **Owner modules:** `lib/llm-primary-policy.js`, `lib/pedagogy-contract.js`, `lib/session-orchestrator.js`, `lib/tutor-prompt.js`, `lib/tutor-profile.js`, `lib/scaffold-escalation.js`

## Goal

Student tutoring runs **primarily on local Llama 3.1** (Ollama), guided by a **structured system prompt** so the model stays on the current step and does not drift into cartridge-style repetition.

**Subordinate to:** [math-state-tutoring-architecture.md](../planning/math-state-tutoring-architecture.md) (cartridge-guided LLM brief + evidence ledger). Routing alone does not fix tutoring; neither do cartridge script dumps. **Preconceived cartridge scripts are rare fallback only** — misconceptions, affect, mastery close, wrong MC pick, opening, guard reject, engagement, and LLM-unavailable degrade paths.

`MAESTRO_LLM_PRIMARY=false` restores the prior scaffold-first model (`progress_ack`, `micro_gap`, `idle_scaffold`, proportion templates).

---

## Activation

| Signal | Effect |
|--------|--------|
| `MAESTRO_LLM_PRIMARY=true` (default in `.env.example`) | LLM-primary on all planes that opt in |
| `MAESTRO_LLM_PRIMARY` unset + `X-Maestro-Response-Plane: student` | LLM-primary on partner/student UI |
| `MAESTRO_LLM_PRIMARY=false` | Legacy cartridge-first routing |
| `X-Maestro-Tutor-Profile: production` header | Explicit DeepSeek (overrides local default) |
| `MAESTRO_TUTOR_PROFILE=production` in `.env` | DeepSeek for **non-student** planes only; student plane still uses `local` when LLM-primary |

**Tutor profile resolution** (`lib/tutor-profile.js`):

1. Request header `x-maestro-tutor-profile` if valid
2. Else if `isLlmPrimaryDelivery(req)` → `local` (Ollama `llama3.1:8b`)
3. Else `MAESTRO_TUTOR_PROFILE` env
4. Else `test`

---

## Routing matrix (phase orchestrator)

`resolvePedagogyRoute()` in `lib/pedagogy-contract.js` is the single source for delivery route **after** graph apply.

### LLM-primary ON (student plane)

| Student signal | Route | Provider |
|----------------|-------|----------|
| Graph advanced this turn | `tutor_llm` | Ollama Llama |
| Productive (partial/complete/math signal) | `tutor_llm`; active proportion setup without a valid proportion may use `cartridge_probe` | Ollama Llama or cartridge proportion template |
| Idle / affordance (`I'm stuck`, `Hint`, …) | `tutor_llm` (default) | Ollama Llama |
| Partial attempt (no graph advance) | `tutor_llm`; active numeric-required proportion setup uses `micro_gap` | Ollama Llama or cartridge compute nudge |
| Misconception (active step) | `interceptor` → cartridge | Rare |
| Affect (distress, quit, epistemic) | pre-LLM affect path | Rare |
| Mastery (all steps LIT) | `mastery_close` cartridge | Rare |
| Wrong MC polynomial pick | `mc_wrong_pick` cartridge | Rare |
| LLM unavailable / guard reject / repeat limit | `local-fallback` cartridge | Degrade |

### LLM-primary OFF (legacy)

| Signal | Route |
|--------|-------|
| Graph advanced | `progress_ack` cartridge |
| Partial attempt | `micro_gap` cartridge |
| Idle (production profile) | `idle_scaffold` until streak escalation |
| Productive | `tutor_llm` when `shouldRouteProductiveToTutor` |

---

## Anti-drift structure (`lib/tutor-prompt.js`)

The Llama system prompt includes:

- **Current step** label + at most one formula hint (rephrased)
- **Completed steps** list — explicit “do not redo or repeat the same advice”
- **Graph advance ack** — one-sentence praise when `litDelta > 0`, then coach current step only
- **One next operation** — no lists, no full recap
- Diagram facts, leakage guardrails, stuck/frustrated signals (unchanged)

Recovery scaffold text is passed as “rephrase, do not quote” — never dumped verbatim.

---

## Cartridge short-circuit gate (`lib/session-orchestrator.js`)

When LLM-primary is on, the orchestrator **skips** cartridge short-circuits unless `cartridgeFallbackAllowed(req, reason)`:

```js
skipCartridgeShortCircuit =
  pedagogyRoute.route === 'tutor_llm'
  || (llmPrimary && !cartridgeFallbackAllowed(req, pedagogyRoute.reason));
```

Post-advance interceptors still emit **misconception** cartridge replies in LLM-primary mode; scaffold/template interceptors are skipped except active numeric-required `proportion_setup` compute nudges and active source-backed `proportion_template` setup prompts.

---

## Idle routing (`lib/scaffold-escalation.js`)

`idleRouteLLMEnabled()`:

1. `MAESTRO_IDLE_ROUTE_LLM=true|false` — hard override
2. `llmPrimaryIdleRouting(req)` — default **true** when LLM-primary
3. Legacy: production profile → scaffold until `shouldEscalateIdleToLLM` (streak ≥2, stuck ≥3, repeat ≥3)
4. Test profile → LLM

---

## Verification

| Script | What it proves |
|--------|----------------|
| `node scripts/check_keyword_matching.js` | `resolvePedagogyRoute` LLM-primary cases (graph_advanced, partial, legacy `progress_ack`) |
| `node scripts/verify-notation-grammar-grid.js` | Notation evidence (unchanged) |
| `node scripts/verify-tutor-claim-guard.js` | Tutor output guard (unchanged) |
| Live probe | Partner UI `?partner=1&q=s4q17` — inspect turn `mode` (`ollama` vs `local-fallback`) and `pedagogy_source` (`validated_llm` vs `cartridge`) |

**Release bar:** browser sign-off on exemplar sessions (INC registry) — not claimed GREEN by unit gates alone.

---

## Related docs

- [session-orchestrator-spec.md](../planning/session-orchestrator-spec.md) — phase machine (updated § LLM-primary)
- [bank-wide-delivery-failure-classes-2026-06-25.md](../debug/bank-wide-delivery-failure-classes-2026-06-25.md) — FC-02 **PARTIAL** on student plane
- [s4q17-live-student-failure-multi-agent-2026-06-25.md](../debug/s4q17-live-student-failure-multi-agent-2026-06-25.md) — prior DeepSeek/cartridge mix forensics
