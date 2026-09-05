# Current Development Work

> **Question answered:** What is the verified project state, blocker, priority, and exact resume point now?
> **Type:** Mutable current-state snapshot
> **Authority:** Sole documentation authority for active engineering priorities and resume context
> **Last verified release evidence:** 2026-09-05
> **Last verified local candidate:** 2026-09-05
> **Branch:** `fix/tutor-recovery-complete-uninstall`
> **Rule:** Replace stale facts; never append cycle history here. Git and `CHANGELOG.md` hold history.

## Product direction

MAESTRO is a cartridge-driven Socratic math tutor. The server owns evidence, graph progression, safety, and completion; the LLM writes bounded tutoring language. The active objective is a scalable path where a new cartridge or level can be authored, compiled, validated, certified, and served without question-specific production code.

## Takeover from GitHub only

This file is the handoff. The prior machine, working folder, terminal sessions, conversation, `.env`, provider credentials, live server, and ignored `student-engine/results/` artifacts are not available to the next agent. Reconstruct state from tracked GitHub content and freshly generated evidence. The raw desktop artifact named by the production manifest is preserved under `data/benchmarks/release-evidence/` and must be present in a clean checkout.

Repository and working branch:

```bash
git clone https://github.com/ElefanteAI/Maistro.git
cd Maistro
git switch main
git pull --ff-only origin main
git status --short
```

The `main` tip containing this file is the resume authority. Do not resume from an old development branch, an old commit, an archived handoff, conversation memory, or a sibling folder named `Maestro`.

Mandatory reading order:

1. `AGENTS.md`
2. `.github/skills/maestro-v6/SKILL.md`
3. this file
4. exactly one owner selected through `docs/README.md`

Bootstrap a new machine from `.env.example`; never commit secrets. `student-engine/results/` and `.env` are intentionally gitignored, so old behavioral artifact paths in the registry provide provenance but not reusable local files. Before changing code, run `npm ci` and `npm run verify:all` to establish the new checkout's deterministic baseline.

## Current verified state

| Area | Current evidence |
|---|---|
| Runtime | Live process state is not documented; verify `/api/health` and its runtime hash before use |
| Bank | `47` cartridges, `312` concepts |
| Source/L0 | `47/47` cleared: `41` verified, `6` adjudicated |
| Compiler | `47/47` green under strict bilingual/validator contract |
| Capability | `312/312` covered; `155` structured/answer, `157` justified language/manual, `0` unsupported |
| L1 | `47/47` green |
| L2 | `47/47` green; `188` executions, `582` canonical turns; `0` stale turns; `0` active/evidence mismatches; `434` wrong-claim probes blocked; `618` corrective-evidence routing probes accepted |
| English production gate | Green: `47/47` L0-L2, current-runtime Gemma desktop evidence `300/300`, `0` current L3/L4 failures |
| Exhaustive registry | `0/47` certified, `47` pending, `0` source-blocked; diagnostic, not the English release gate |
| Behavioral evidence | L3: `0` pass, `0` fail, `46` stale; L4: `0` pass, `0` fail, `34` stale |
| Current certification workload | `188` sequential runs would be required for exhaustive L3/L4 currency; this low-signal bank sweep is not authorized or required for English production |
| French review | `0/2,657` provenance fields reviewed across `0/47` complete cartridges |
| Windows packaged lifecycle | v6.10.2 source contract green: exact-target uninstall, owned-model name/digest tracking, pre-existing/changed/unrelated-model preservation, process/port release, shortcut/registration cleanup, and verified deferred folder deletion. Native x64/ARM64 packaging is pending. |
| Windows partner install | A prior native x64 payload launched on the partner machine; `/api/health` reported `47/47`, and a local lesson started. The v6.10.1 tutoring-expert pass, same-machine repair/uninstall, and trusted signing remain unproven. |
| Guided activity journey | **v6.10.2 source behavior and final desktop model green; native candidate and tutoring-expert evaluation pending.** Exact S3Q01 recovery and final held-out S4Q17 review are green. |

These counts come from current generated JSON and verifiers. Do not copy older counts from logs or conversation.

## Implemented scalable path

- `lib/cartridge-discovery.js` discovers arbitrary level directories for core gates.
- `lib/cartridge-compiler.js` rejects incomplete bilingual pedagogy, bad graphs, placeholders, invalid regex/numeric contracts, and unsupported validators.
- `npm run create:cartridge -- --level <level> --id <id>` creates a safe non-releasable draft; unresolved `TODO` fields fail compilation.
- `npm run extract:sources -- ...` extracts bounded PDF/DOCX/Markdown/text source packets with locators and hashes, without interpreting content or granting review status.
- `npm run create:blueprint -- ... --reviewed` converts a reviewed packet into a provenance-bound, intentionally non-releasable blueprint draft; strict compilation rejects its remaining `TODO` judgments.
- `npm run build:cartridge -- --from <blueprint.json>` compiles a concise versioned blueprint into strict runtime JSON, deriving concept order, default dependency chaining, and initial graph states. It executes bilingual evidence preflight, rejects unrelated evidence, SHA-256-binds prompt/solution sources and locators, and supports dry-run/drift checking.
- `npm run check:onboarding -- --from <blueprint.json>` performs the complete read-only insertion preflight and rejects source, identifier, target, or manifest collisions before any write.
- `npm run insert:cartridge -- --from <blueprint.json>` transactionally writes the cartridge and pending L0 registration, regenerates all deterministic evidence, verifies it, and rolls back every affected file on failure.
- `npm run verify:onboarding` exercises extraction, compiler-blocked drafting, strict build, readiness, pending L0 and runtime-bound L3 registration, non-writing transaction preview, and duplicate rejection; CI runs it for every pull request.
- `npm run verify:all` is the deterministic aggregate. English tag publication additionally runs `npm run gate:production:en`; exhaustive L3/L4 and qualified French review have separate gates and do not block the active English release.
- `npm run verify:runtime` covers notation grammar, coach exports, all `47` public bank payloads, student API/start privacy, TutorBrief construction, and an isolated fake-provider LLM runtime. Live provider matrices remain manual and are never included in deterministic CI.
- `npm run register:source -- --cartridge <cartridge.json>` verifies embedded hashes and atomically registers pending prompt/solution L0 reviews without duplicating provenance metadata.
- `lib/evidence-validator-registry.js` provides reusable declarative validators with legacy adapters.
- Current shared validator families: sine law, trig ratio, product formula, solve relation, factored fraction, expression equivalence, equation equivalence, relation equivalence, and compound quantity claims.
- Required-form constraints distinguish mere algebraic equivalence from zero-form and complete-factorization learning claims; compiler-checked downstream implications let correct combined work prove an omitted prerequisite.
- Capability coverage requires an executable authored sample in English and French; keyword fallback cannot mask a broken structural declaration.
- Cartridge changes automatically make obsolete L3/L4 evidence stale, including repeated changes to already-stale cartridges, while retaining immutable hash-bound artifacts.
- Shared tutor/evaluator changes also stale L3/L4 evidence through `npm run hash:runtime`; behavioral currency no longer relies on cartridge hashes alone.
- Behavioral cartridge hashes exclude review-only French metadata, so recording human review does not invalidate simulations; changing translated or mathematical content still does.
- Simulator preflight compares both the live server’s startup runtime hash and every selected cartridge behavioral hash to the worktree before provider use. Reports persist both proofs, and registration rejects missing or stale runtime or cartridge binding.
- Runtime hashing follows actual server/simulator import dependencies rather than every library file, preventing unrelated authoring-tool edits from invalidating certification.
- The phase orchestrator applies student evidence before LLM generation. The local/cloud model writes bounded tutoring language only; it cannot authorize a graph transition or create pending evidence. Accidental legacy `concept_eval` blocks are stripped as untrusted output.
- `npm run register:behavior -- ...` validates and atomically registers L3/L4 reports with artifact, cartridge, and runtime hashes; failed evidence cannot be registered without an explicit failure summary.
- `npm run certify:queue` derives a current-runtime resume plan without provider use. `--execute --question <id>` runs L3 then L4 sequentially at concurrency 1, registers each immutable artifact, stops on failure, and resumes from registry state.
- `npm run benchmark:model` runs a fixed `300`-interaction bilingual corpus through the real MAESTRO prompt, graph, validators, guard/repair path, and parser. It emits immutable model-comparison artifacts without touching L3/L4 certification.
- `npm run review:fr:plan` derives exact French field/review counts. `register:fr-review` accepts only a matching hash-bound human approval covering every provenance path, then atomically marks the cartridge reviewed.
- Documentation has one retrieval map, one current-state owner, one future-outcome owner, shipped-contract and runbook surfaces, and isolated archive/generated evidence. `npm run verify:docs` rejects unindexed active files, ambiguous purposes, stale retired paths, dated active documents, and unauthorized surface growth.

## Active priority

Publish and evaluate one understandable path through the existing tutor:

```text
Activity Library → Student learning → contextual completion → authenticated Tutor debrief
```

Falsifiable hypothesis: users fail to discover how to begin or change an activity because selection is structurally absent from Student View and the long first-run guide prioritizes explanation over the first task. A short, student-safe Activity Library plus an always-findable **Change activity** action will make selection evident without exposing Tutor/Developer data or changing the tutoring engine.

The library must discover levels and topics from current cartridge metadata. MAESTRO has authored levels, topics, and activities—not courses. The change must not introduce an LMS, gradebook, placement system, generated problem bank, or question-specific production logic.

Local source acceptance is recorded for all of these behaviors:

- a fresh user can choose Level → Topic → Activity and start without technical help;
- every installed activity remains reachable through dynamically discovered metadata;
- Student View retains the problem, diagram, Socratic conversation, current location, simple progress, and **Change activity**, while provider controls, answer-bearing data, the full concept graph, and Tutor analytics remain absent;
- after a student turn, leaving active work requires an explicit choice and keeps that work ready to resume; completion always offers **Choose another activity**, offers **Next in _topic_** when available, and offers **Explore _next level_** only at a catalog boundary;
- Tutor View remains authenticated and explains the same session through transcript-free server evidence; Tutor actions never count as student evidence;
- English and French UI structures remain paired, while only English may carry a production-readiness claim;
- keyboard, focus, contrast, reduced-motion, responsive, and offline-asset checks pass;
- the partner expert procedure in `docs/user/partner-expert-guide.md` matches the tested candidate.

The current patch closes the shared Sec3/Sec4 regression before partner distribution. Mobile remains parked.

## Exact resume point

The v6.10.2 patch repairs a shared recovery regression without changing cartridges or introducing question-specific production logic. The root cause was a compound routing failure: direct clarification was hidden behind recovery, generic uncertainty was treated as productive work, active-step labels caused false downstream guard rejection, and the final fallback could reuse the same full-step request. The repaired pipeline answers authored vocabulary questions without evidence, rejects false praise and unchanged requests, and derives a smaller active-step operation when the model does not adapt.

The exact local S3Q01 transcript is green through the real Student API and `gemma3n:e2b`. The curated live breadth suite is `17/17` across 13 representative cartridges and four incident dialogues. Complete held-out S4Q17 inspection first found that the active angle-D step could ask for downstream BD and emit a wrong side-angle pairing; a later whole-sequence review then found that labelled supporting values such as `sin(135°) ≈ 0.7071` and `A ≈ 16.5°` were misowned as wrong active-step answers, allowing a full BD correction and later backtracking. Required numeric context now governs mismatch ownership, the authored BD concept recognizes angle A as partial work, and its prompt boundary keeps the tutor on BD plus angle A/sine law. A bank-wide geometry guard rejects segment-as-area and segment-as-point language. The final held-out sequence has zero automated issues and human review confirms progressive, concrete help through `BD/sin(A) = AD/sin(B)` and the smaller `sin(A)` calculation.

The definitive desktop evidence is promoted at `data/benchmarks/release-evidence/gemma3n-e2b_2026-09-05T18-19-48-369Z.json`. It is a clean `300/300` reassessment bound to commit `6a13634`, runtime `05406012…d5aa`, corpus `6b29aa59…2998`, and exact Ollama digest `719372f8…f6fd`. It reuses all responses from the tracked full artifact `gemma3n-e2b_2026-09-05T18-13-00-259Z.json` (SHA-256 `f8023c38…0c70`) after a response-neutral generated source-hash refresh; the 30 scenario bodies are byte-for-byte identical, so no inference was repeated. All six hard-failure counts are zero, model contract fallback is `5.19%`, and p95 latency is `8.228 s`.

The first v6.10.2 package jobs exposed two separate packaging regressions. The frozen Stop command classified its own PyInstaller parent as a removable MAESTRO runtime and terminated itself before recording `stopped`; the process scan now protects both the active Stop process and its frozen launcher parent. A local packaged launcher reproduced the original `exit=1`/`state=in-progress` failure, then passed with `exit=0`/`state=stopped`. GitHub's PyInstaller environment also omitted the repository root from its module search path, so the new shared model-ownership module could not load and the windowed executable waited at a hidden import-error dialog. Both frozen builds now receive the explicit root path, self-tests report bounded stage evidence, and package jobs have a 15-minute fail-closed timeout.

The private unsigned v6.10.2 candidate is published in draft `windows-installer-pr-16`, targeted to build commit `1c7a9e7`. Native x64 and ARM64 jobs both verified 4,646 payload files, 47 cartridges, installed launch state `running`, and installed stop state `stopped`. The x64 setup SHA-256 is `e4e118029db109ecf3f107620a6a9e1d0e03d135f7320cc8c5c963411e32f229`; ARM64 is `be3045e7fa5b285a0666c834c0d3c0fcdac0491ae46e4f984f725bf28e290d13`. Do not reuse the v6.10.1 draft or describe this unsigned candidate as a public release.

## Live blockers

- Same-machine partner repair/uninstall of the exact v6.10.2 candidate, including the chosen model-removal path, is still required.
- The tutoring-expert partner evaluation has not yet run against the exact v6.10.2 candidate.
- Authenticode signing remains mandatory before a public executable release claim.
- French human review and mobile delivery remain parked.
- Gemma 3n E2B remains the desktop default; the final v6.10.2 desktop evidence is promoted and mobile eligibility remains parked.

## Stop conditions

- Do not use superseded counts, PIDs, artifacts, or next steps as current direction.
- Do not resume legacy per-cartridge L3/L4 runs without explicit authorization.
- Do not add question IDs or question-specific mathematics to shared production modules.
- Do not grant structural coverage unless bilingual authored samples execute through the declared validator.
- Do not claim French production readiness while the qualified human-review gate is red.
- Do not treat stale L3/L4 history as current proof or as an automatic reason for a bank sweep.

## Current verification ledger

Run after architecture or cartridge changes:

```bash
npm run verify:cartridges
npm run verify:onboarding
npm run verify:capabilities
npm run verify:l1
npm run verify:l2
npm run verify:certifications
npm run verify:docs
npm run verify:model-comparison
npm run verify:model-local-runtime
npm run verify:model-local-install
node scripts/verify-english-production.js
node scripts/verify-tutor-claim-guard.js
node scripts/verify-simulator-v7-contract.js
git diff --check
```

`npm run verify:all` runs this deterministic stack plus keyword, i18n, UI-i18n, and version-drift checks. An English tag release additionally runs `npm run gate:production:en`. The parked French path remains fail-closed behind `npm run gate:production:fr`.

Guided-journey proof status: **V6.10.2 SOURCE BEHAVIOR, FINAL DESKTOP MODEL, AND NATIVE PACKAGES GREEN; PARTNER EVALUATION PENDING**.

- `npm run verify:ui`: `336` paired UI leaves; `47` activities, `2` discovered levels, `6` topics; invalid Tutor auth fails closed.
- `npm run verify:runtime`: `47/47` Student launches, `47/47` partner-bank loads, Tutor endpoints reject missing/invalid tokens, and tutor note/pause/resume actions remain student-evidence neutral.
- Browser procedure: inspected fresh Student, active Student, completion, reload/resume, authenticated Tutor, invalid-token Tutor, and Developer views at `1440×1000`, `1024×1000`, and `390×844`; no horizontal overflow or console errors were observed.
- Completion procedure: an interior activity offered **Next in topic** plus **Choose another**; the final Secondary 3 activity offered **Explore Secondary 4** only at the level boundary; completed work resumed after reload.
- Accessibility/offline procedure: initial dialog focus and required-dialog Escape behavior passed; controls remain native semantic buttons with a focus trap and visible focus styles; reduced-motion CSS disables transitions/animations; all `15` inspected page assets were local, with no third-party request.
- Isolation procedure: Student view had no provider or Tutor analytics; a valid server-checked token opened transcript-free Tutor evidence with no student composer; an invalid token was removed from the URL and returned to Student view; Developer controls required `?dev=1`.
- Password-popup procedure: on the v6.10.1 candidate, a wrong password left Tutor View false and showed the localized error; the approved password opened Tutor View and hid the student composer; switching back to Student and choosing Tutor prompted again; cancel stayed Student; the field cleared after every close. English, French, `1280×720`, and `390×844` checks passed without horizontal overflow.
- Regression proof: `node scripts/verify-s3q01-recovery.js` passes the exact mode/mean-sum failure arc on the real local Student plane; `node scripts/verify-live-coherence-breadth.js` supplies the existing curated Sec3/Sec4 breadth check.
- Model evidence: final clean `300/300` desktop reassessment promoted from the tracked full artifact after a response-neutral source-hash refresh; zero hard failures, `5.19%` model contract fallback, `8.228 s` p95, exact runtime/corpus/commit/model-digest binding.
- Distribution proof: private v6.10.2 x64/ARM64 workflow draft published with matching checksums and green packaged install/launch/stop reports; partner acceptance remains pending.

Regenerate only intentionally changed generated evidence with the matching `write:*` command before verification.
