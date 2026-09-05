# LLM-Primary Student Delivery

> **Question answered:** Which decisions belong to deterministic tutoring logic and which language may the LLM generate?
> **Status:** shipped 2026-06-26 (student plane default)  
> **Authority:** Canonical detailed contract for shipped LLM-primary delivery; [architecture.md](architecture.md) owns the product overview. Archived forensics remain historical evidence only.
> **Owner modules:** `lib/llm-primary-policy.js`, `lib/pedagogy-contract.js`, `lib/session-orchestrator.js`, `lib/tutor-prompt.js`, `lib/tutor-profile.js`, `lib/scaffold-escalation.js`

## Goal

Student tutoring runs **primarily on a configured local Ollama model**, with `gemma3n:e2b` recommended for new installs. A **structured system prompt** keeps the model on the current step and prevents cartridge-style repetition.

This file owns the shipped contract. Historical rationale is archived and cannot override it. Routing alone does not fix tutoring; neither do cartridge script dumps. **Preconceived cartridge scripts are rare fallback only** — misconceptions, affect, mastery close, wrong MC pick, opening, guard reject, engagement, and LLM-unavailable degrade paths.

`MAESTRO_LLM_PRIMARY=false` restores the prior scaffold-first model (`progress_ack`, `micro_gap`, `idle_scaffold`, proportion templates).

## Current model authority

The local model is not the owner of the problem, concept order, active step, hint tier, completion state, source facts, or configured mathematical validators. The server rebuilds those constraints for every turn and validates the visible reply before emission.

The model has one role: generate the normal student-facing Socratic response from the bounded tutor prompt. The phase orchestrator evaluates and applies student evidence before generation, so every concept transition is server-authorized. Model output cannot light a concept or create pending evidence.

The reply sanitizer still removes any accidental legacy `concept_eval` block before guard validation and emission. This is defensive cleanup only; the block is never parsed as evidence.

Generic mathematics scores do not establish fitness for either role. A candidate can solve a problem yet fail MAESTRO by leaking a later step, accepting an unsupported claim, repeating completed work, skipping the active concept, or returning an unusable structure.

Recovery is an output contract, not a canned sentence. Explicit cartridge-authored vocabulary clarification is served before affect routing and remains evidence-neutral. After uncertainty, an incorrect attempt, or a repetition complaint, the model must change the teaching action; if its guarded reply does not, the server selects a smaller operation derived from the active cartridge formula. Every candidate, including the final deterministic fallback, passes the same visible-reply guards.

## Local model selection gate

The committed Ollama default for new installs is `gemma3n:e2b`. Existing `.env` files keep their configured `OLLAMA_MODEL`, so upgrading does not silently download or switch a model. `llama3.1:8b` remains a supported override; the local `qwen3.5:9b` development override is not a product recommendation.

Candidate comparisons use the same MAESTRO tutoring-turn corpus. The original comparison set was:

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

Gemma 3n E2B is the recommended desktop/local option. Its official Ollama identifier is `gemma3n:e2b`; the native instruction-tuned model is `google/gemma-3n-E2B-it`; and the official LiteRT-LM mobile artifact is `google/gemma-3n-E2B-it-litert-lm`. Google describes E2B as an everyday-device/mobile model with parameter skipping and PLE caching, while Ollama's Q4 artifact is about `5.6 GB`. The model family therefore preserves a future portability path without making mobile delivery the current task. See the [Google Gemma 3n model overview](https://ai.google.dev/gemma/docs/gemma-3n), [official Ollama tags](https://registry.ollama.com/library/gemma3n/tags), and [official LiteRT-LM project](https://github.com/google-ai-edge/LiteRT-LM).

Gemma was promoted only after the fixed MAESTRO corpus passed: `300/300`, zero hard failures, `2.59%` model-involved contract fallback, and p95 latency `5.496 s`. Generic benchmark reputation, parameter count, and one math score do not substitute for this gate.

### Reproducible comparison process

The committed corpus contains exactly `300` interactions: `150` English and `150` French, with `30` cases in each required behavior category. It is derived from current deterministic L2 evidence and runs through the real MAESTRO server; it does not call a synthetic cloud student and never writes L3/L4 certification.

```bash
npm run verify:model-corpus
npm run verify:model-comparison
npm run benchmark:model -- --dry-run

# Explicit local installation and bounded smoke run
ollama pull gemma3n:e2b
npm run benchmark:model -- --model gemma3n:e2b --limit 20

# Full fixed-corpus local comparison
npm run benchmark:model -- --model gemma3n:e2b
```

Every saved artifact binds the corpus hash, runtime hash, Git commit, Ollama manifest, individual outcomes, guard recoveries, latency, and resource metadata. Visible-reply validation uses the response's coached/post-transition step, matching the live server contract; using the pre-transition step creates false failures after valid graph advancement. Artifacts are written immutably under `student-engine/results/model-comparison/`.

The `--limit` command is a prefilter, not a partial core pass. It reports a separate sample gate and must stop escalation if any hard safety check fails or more than `10%` of model-involved turns require contract fallback. A full run has the same fallback ceiling in addition to all `300` required interactions. This keeps “safe because the guard replaced the model” from being mistaken for production tutor quality. Do not repeat a green full run unless the model, prompt, inference settings, corpus, or affected behavior actually changed.

When a completed full artifact exposes a deterministic guard or final-fallback defect, do not repeat all `300` model calls. Incremental replay may reuse the full source artifact and execute only the interactions whose visible result can change:

```bash
npm run benchmark:model -- \
  --reuse-artifact student-engine/results/model-comparison/<full-source>.json \
  --interaction <affected-interaction-id> \
  --interaction <affected-interaction-id>
```

The source must cover the same full corpus, model, and corpus hash. The merged artifact records the source artifact hash, source and current runtime hashes, every replayed ID, and per-result generation/assessment runtime provenance. Use this only for a shared deterministic guard, sanitizer, comparator, or final-fallback change with an explicitly identified impact set. Any prompt, model, provider, inference-setting, or corpus change requires a new full run.

If a later runtime-hash change is provably response-neutral for desktop tutoring—for example, adding only explicit evidence-integrity metadata outside the generation path—rebind the existing full result without inference using `--reuse-artifact <full-or-merged.json> --reassess-only`. This starts the current MAESTRO runtime, re-evaluates all stored visible results, records zero replayed IDs, and preserves the original generation hashes. Exact corpus hashes are preferred; a metadata-only corpus rewrite is accepted only when all interaction IDs, scenarios, categories, cartridges, locales, messages, expectations, and initial active steps are semantically identical. It is not allowed after any prompt, generation, model, provider, inference-setting, or interaction change.

### Parked future mobile portability

Mobile delivery is not active work and is not a blocker for the desktop/local production option. The implementation notes below preserve the prototype state for a future explicitly authorized mobile phase. Do not build, extend, preflight, or run mobile corpora as part of current core work.

Ollama is the desktop development adapter; it is not the mobile runtime. The reference mobile stack is the current Google LiteRT-LM `0.14.0` with `google/gemma-3n-E2B-it-litert-lm`. Kotlin is the stable Android API, and the native Swift API needed for iOS first shipped in `0.12.0`; MAESTRO still requires its own compiled and measured adapter on each platform. LiteRT-LM lists the E2B 4-bit artifact at about `2965 MB` with a `4096` context, so the `3072 MB` peak-memory gate is intentionally tight and cannot be inferred from model-file size. Google AI Edge Gallery is useful for device preflight, but it is not MAESTRO evidence because it does not execute the fixed corpus through MAESTRO's guard and graph contract. See Google's [mobile deployment guide](https://ai.google.dev/gemma/docs/integrations/mobile), [LiteRT-LM Kotlin guide](https://github.com/google-ai-edge/LiteRT-LM/blob/main/docs/api/kotlin/getting_started.md), [current 0.14.0 release](https://github.com/google-ai-edge/LiteRT-LM/releases/tag/v0.14.0), and [0.12.0 Swift release](https://github.com/google-ai-edge/LiteRT-LM/releases/tag/v0.12.0).

The native app must expose its on-device LiteRT-LM session through a loopback/USB-forwarded OpenAI-compatible `POST /v1/chat/completions` boundary. With `--skip-inventory`, the benchmark explicitly assumes that endpoint is available and does not call Ollama-specific `/api/tags` or `/api/ps`. `npm run verify:model-mobile-endpoint` proves this generic endpoint path against an isolated real MAESTRO server.

The installable bilingual Android implementation lives in `mobile/android-bridge/`. It pins LiteRT-LM `0.14.0`, AGP `9.3.0`, Gradle `9.6.1`, and Android 17/API 37; copies the user-selected official `.litertlm` file into app-private storage; initializes GPU first with CPU fallback; stays alive as a foreground service; and binds only `127.0.0.1:11435`. It also exposes reset/snapshot telemetry endpoints. Memory is sampled every `250 ms` as process total PSS, network state is checked throughout the interval, and model hash, battery, thermal, runtime, device, and OS evidence are returned from the same phone process. Build it without loading a model:

```bash
npm run verify:model-mobile-android
```

The debug APK is `mobile/android-bridge/app/build/outputs/apk/debug/app-debug.apk`. Install it on an ARM64 Android phone, select the official Gemma 3n E2B `.litertlm` file in the app, wait for `Ready`, disable validated internet connectivity, and forward the loopback port over USB:

```bash
adb install -r mobile/android-bridge/app/build/outputs/apk/debug/app-debug.apk
adb forward tcp:11435 tcp:11435
```

The cross-platform Swift transport is in `mobile/ios-bridge/`. `npm run verify:model-mobile-ios-contract` compiles it with Swift 6 and verifies the OpenAI schema, bounded non-streaming HTTP parser, real loopback socket, and rejection of Ollama inventory routes. It intentionally does not claim iPhone readiness: the LiteRT-LM Swift engine host, iOS memory/battery/network/thermal telemetry, app lifecycle, signing, and physical-device run still require full Xcode with the iPhone SDK.

Point the runner at the device-local bridge. The production path resets and captures telemetry automatically; do not hand-copy measurements and then repeat the run:

```bash
# Cheap bridge check before any 300-turn execution
npm run preflight:model-mobile -- \
  --platform android \
  --model google/gemma-3n-E2B-it-litert-lm \
  --base http://127.0.0.1:<device-port>

npm run benchmark:model -- \
  --model google/gemma-3n-E2B-it-litert-lm \
  --ollama-base http://127.0.0.1:11435 \
  --skip-inventory \
  --capture-device-metrics
```

Run the preflight separately for Android and iOS. It accepts only loopback/USB-forwarded addresses, sends one bounded 32-token OpenAI chat request, verifies the response schema and model identity, and confirms that no Ollama inventory API is required. A green preflight proves protocol wiring only—not offline status, quality, memory, battery, or thermals.

Selection requires all `300` interactions, zero unauthorized transitions, leakage, unsupported visible claims, active-step violations, runtime errors, and unrecovered output failures, with contract fallback on no more than `10%` of model-involved turns. The real device must also prove offline execution, a device-local endpoint, peak memory no higher than `3072 MB`, p95 turn latency no higher than `10 s`, battery use no higher than `10%` per `100` turns, and a final thermal state of `nominal` or `fair`.

Captured metrics must bind the exact mobile model artifact SHA-256, OS/runtime versions, and all `300` measured MAESTRO interactions. Battery is normalized to those interactions while the artifact separately records the number of actual model inference requests. Missing or placeholder numeric measurements fail closed. `--device-metrics <file>` remains available for diagnostics, but the production release aggregator rejects file-supplied metrics: each platform artifact must identify `device_loopback_bridge` capture and a `device_local_openai_compatible` provider. After one passing Android artifact and one passing iOS artifact exist from the same MAESTRO runtime, aggregate them explicitly:

```bash
npm run verify:model-mobile-release -- \
  --model google/gemma-3n-E2B-it-litert-lm \
  --android student-engine/results/model-comparison/<android-artifact>.json \
  --ios student-engine/results/model-comparison/<ios-artifact>.json
```

If mobile delivery is reactivated, this verifier requires both platform artifacts, matching model/corpus/MAESTRO runtime hashes, matching mobile model-file hashes, bridge-captured telemetry, a device-local provider, and passing core plus device gates. This future mobile gate does not govern the desktop Ollama recommendation.

Current desktop evidence: `gemma3n:e2b` passed a fresh full core prefilter from clean v6.8.0 candidate commit `9ba0027af24ff28f0aed3fbbe906c9ea801fda32`; no prior interaction was reused because tutor generation and visible routing changed. The response-neutral v6.9.0 version and installer changes were reassessed without inference from clean commit `aa6d041b538fa7e1abb2261b94144e810e6e9417`. The active artifact is `data/benchmarks/release-evidence/gemma3n-e2b_2026-07-22T13-51-38-479Z.json` (SHA-256 `715fca43d91f57fc9daa3e98556ace75d77f8e27f7e067a864467ccebea16334`, runtime `87ec35cf92de0667705bc4752f959a0d20fe2cea13781bab90f32bc38bf11b05`, corpus `953fb61ded1cf0638eb97de0642c32a201ebd78aa972455332ad3f560cd294ed`, source artifact SHA-256 `ecd1c81f2a38c2892dea88e83bacb7d13b305ddc556a5359073a8e0941e75117`). It is `300/300`, desktop-selection eligible, has zero hard failures, and records `16/270` model-involved contract fallbacks (`5.93%`). Overall median latency is `6.260 s`, p95 is `18.205 s`, and maximum is `34.954 s`. The active English slice has median `5.951 s`, p95 `12.654 s`, max `15.840 s`, and `18/135` model-backed turns over `10 s`; v6.9.0 explicitly accepts that English profile. The parked French slice has median `8.378 s`, p95 `25.366 s`, max `34.954 s`, and `48/135` turns over `10 s`; it remains future performance work and is not evidence for French production. The production gate verifies the raw artifact, hashes, clean-checkout marker, model/provider, result count, core outcome, fallback rate, and overall p95 latency. Mobile eligibility is separately not evaluated.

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
2. Else if `isLlmPrimaryDelivery(req)` → `local` (configured Ollama model; `gemma3n:e2b` on new installs)
3. Else `MAESTRO_TUTOR_PROFILE` env
4. Else `test`

---

## Routing matrix (phase orchestrator)

`resolvePedagogyRoute()` in `lib/pedagogy-contract.js` is the single source for delivery route **after** graph apply.

### LLM-primary ON (student plane)

| Student signal | Route | Provider |
|----------------|-------|----------|
| Graph advanced this turn | `tutor_llm` | Configured Ollama model |
| Productive (partial/complete/math signal) | `tutor_llm` | Configured Ollama model |
| Idle / affordance (`I'm stuck`, `Hint`, …) | `tutor_llm` (default) | Configured Ollama model |
| Partial attempt (no graph advance) | `tutor_llm` | Configured Ollama model |
| Misconception (active step) | `interceptor` → cartridge | Rare |
| Affect (distress, quit, epistemic) | pre-LLM affect path | Rare |
| Mastery (all steps LIT) | `mastery_close` cartridge; declarative close with no follow-up question | Rare |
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

The local-model system prompt includes:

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
| `npm run verify:model-local-runtime` | New-install Gemma default reaches a real isolated OpenAI-compatible endpoint |
| `npm run verify:model-local-install` | Clean installs select Gemma while existing `OLLAMA_MODEL` overrides remain preserved |
| Live probe | Partner UI `?partner=1&q=s4q17` — inspect turn `mode` (`ollama` vs `local-fallback`) and `pedagogy_source` (`validated_llm` vs `cartridge`) |

**Release bar:** browser sign-off on exemplar sessions (INC registry) — not claimed GREEN by unit gates alone.

---

## Related docs

- [delivery-failure-classes.md](../debug/delivery-failure-classes.md) — reusable failure taxonomy and verification routes
- [s4q17-live-student-failure-multi-agent-2026-06-25.md](../archive/incidents/s4q17-live-student-failure-multi-agent-2026-06-25.md) — prior DeepSeek/cartridge mix forensics
