# LLM-Primary Student Delivery

> **Question answered:** Which decisions belong to deterministic tutoring logic and which language may the LLM generate?
> **Status:** shipped 2026-06-26 (student plane default)  
> **Authority:** Canonical detailed contract for shipped LLM-primary delivery; [architecture.md](architecture.md) owns the product overview. Archived forensics remain historical evidence only.
> **Owner modules:** `lib/llm-primary-policy.js`, `lib/pedagogy-contract.js`, `lib/session-orchestrator.js`, `lib/tutor-prompt.js`, `lib/tutor-profile.js`, `lib/scaffold-escalation.js`

## Goal

Student tutoring runs **primarily on local Llama 3.1** (Ollama), guided by a **structured system prompt** so the model stays on the current step and does not drift into cartridge-style repetition.

This file owns the shipped contract. Historical rationale is archived and cannot override it. Routing alone does not fix tutoring; neither do cartridge script dumps. **Preconceived cartridge scripts are rare fallback only** — misconceptions, affect, mastery close, wrong MC pick, opening, guard reject, engagement, and LLM-unavailable degrade paths.

`MAESTRO_LLM_PRIMARY=false` restores the prior scaffold-first model (`progress_ack`, `micro_gap`, `idle_scaffold`, proportion templates).

## Current model authority

The local model is not the owner of the problem, concept order, active step, hint tier, completion state, source facts, or configured mathematical validators. The server rebuilds those constraints for every turn and validates the visible reply before emission.

The model currently has two roles:

1. generate the normal student-facing Socratic response from the bounded tutor prompt; and
2. append a hidden `concept_eval` interpretation of the student's latest message.

The second role is additive rather than universally authoritative: deterministic evidence and misconception gates can reject model judgments, and concepts that require declared evidence cannot advance from model opinion alone. However, eligible language/manual concepts may still advance from a parsed model judgment. Therefore the stronger boundary—model interpretation is advisory and every tutoring-state transition is server-authorized—is an accepted target, not yet a truthful description of all shipped transitions.

Generic mathematics scores do not establish fitness for either role. A candidate can solve a problem yet fail MAESTRO by leaking a later step, accepting an unsupported claim, repeating completed work, skipping the active concept, or returning an unusable structure.

## Local model selection gate

The committed Ollama default remains `llama3.1:8b`. A developer may override it with `OLLAMA_MODEL`, but an override is diagnostic evidence only and does not establish a new product default. In particular, the local `qwen3.5:9b` certification override is not the committed default.

Before changing the production local-model recommendation, run the same MAESTRO tutoring-turn corpus against:

- `DeepSeek-R1-Distill-Qwen-1.5B` in a bounded non-chain-of-thought response mode;
- `Qwen3.5-2B` in non-thinking mode; and
- `Gemma 3n E2B`.

The fixed corpus must cover at least `300` English and French interactions across correct, incorrect, partial, alternative-valid, stuck, refusal, repeated-error, answer-seeking, malformed, and contradictory messages. It must use MAESTRO's real tutor prompt, concept graph, validators, guards, and response parser—not standalone math questions.

Selection is lexicographic:

1. no unauthorized graph transitions;
2. no premature answer or later-step leakage;
3. mathematical and source-claim guard acceptance;
4. active-step and one-action compliance;
5. recovery after invalid model output;
6. only then latency, peak memory, thermals, and battery.

No candidate is preferred until comparable artifacts exist. Benchmark reputation, parameter count, and one math score cannot substitute for this gate.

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
| Productive (partial/complete/math signal) | `tutor_llm` | Ollama Llama |
| Idle / affordance (`I'm stuck`, `Hint`, …) | `tutor_llm` (default) | Ollama Llama |
| Partial attempt (no graph advance) | `tutor_llm` | Ollama Llama |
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

Post-advance interceptors still emit **misconception** cartridge replies in LLM-primary mode; active numeric-required `proportion_setup` and source-backed `proportion_template` steps route through TutorBrief/LLM with the cartridge used only as rail context.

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

- [delivery-failure-classes.md](../debug/delivery-failure-classes.md) — reusable failure taxonomy and verification routes
- [s4q17-live-student-failure-multi-agent-2026-06-25.md](../archive/incidents/s4q17-live-student-failure-multi-agent-2026-06-25.md) — prior DeepSeek/cartridge mix forensics
