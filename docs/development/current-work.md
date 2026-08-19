# Current Development Work

> **Question answered:** What is the verified project state, blocker, priority, and exact resume point now?
> **Type:** Mutable current-state snapshot
> **Authority:** Sole documentation authority for active engineering priorities and resume context
> **Last verified:** 2026-07-22
> **Branch:** `main`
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

Run the first private partner installation with the unsigned v6.9.0 Windows candidate. The installer is a backward-compatible feature added after the immutable v6.8.0 tag, so it cannot be attached retroactively to that release. Native packaged builds and self-tests are green, and the core workflows cover direct `main` pushes. Trusted code signing is deferred until public release preparation; it does not block this authorized private test.

After Windows distribution is proven, return to shared Sec3 and Sec4 tutoring-system improvements. Do not optimize the dashboard, rerun already-curated paths without a concrete reason, or patch questions individually.

The local-model decision is evidence-gated. Gemma 3n E2B passed the fixed MAESTRO desktop corpus and is the recommended default for new local installs. Existing `.env` model overrides remain unchanged. The current `qwen3.5:9b` development override and other models are not promoted from generic benchmarks. Mobile portability is parked; it is a future architectural track, not the active task or a blocker for desktop/local production.

1. Treat a failure class affecting multiple cartridges as the unit of work; fix progression, evidence, orchestration, or guarding once in shared code.
2. Keep the bilingual bank-wide deterministic path strict: every canonical turn must advance its active concept using that concept's evidence, with no stale turns and completion in at most one turn per concept.
3. Add reusable validators only for demonstrated semantic gaps; do not add question IDs or question-specific mathematics to shared production modules.
4. Keep runtime and release checks current, but do not claim behavioral evidence is current without a runtime-bound artifact.

Current shared precedence is explicit: a bare authored wrong claim cannot advance mastery; valid corrective evidence routes as complete; other recognized misconception language routes to correction. L2 enforces both sides across the bank so broad evidence and correction text cannot silently reverse this order.

Curated misconception matching and correction routing are server-owned. Model output cannot report a misconception key that affects mastery, and the removed legacy hidden-evaluation parser is no longer part of runtime authority.

The authorized post-fix cycle proved the S4Q21 and S4Q24 fixes, and S4Q24’s lazy case improved from 6/9 DNF to 9/9 pass. Adding live-server runtime proof then intentionally changed the runtime contract, so those artifacts are now stale too; they remain diagnostic proof, not release certification. Future reports cannot be registered unless they prove the live server and worktree hashes matched before provider use.

## Exact resume point

The active target is production English. French human review and mobile delivery are parked. A blind `47`-cartridge stochastic rerun remains explicitly rejected as costly, low-signal work; use an identified regression, changed cartridge, or shared failure class as the unit of provider-backed execution.

The current core desktop/local runtime slice is complete: Gemma 3n E2B is consistent across provider metadata, clean-install and launcher defaults, runtime profile labels, API examples, focused verification, and user/developer documentation. Existing `.env` overrides remain preserved. The mobile bridge prototypes are preserved but parked; do not build, extend, preflight, or run them unless the user explicitly reactivates mobile delivery.

The model-authority boundary is now hardened: obsolete LLM-judgment advancement wiring and its mandatory hidden-evaluation prompt were removed. Future runtime work must preserve pre-generation server advancement and treat all model output as untrusted language.

The fixed comparison path contains `300` interactions, `150` EN / `150` FR, and `30` cases for each of the ten required behavior categories. It is separate from cartridge certification and cannot mark a cartridge pass or fail. Do not repeat the completed desktop corpus unless the model, prompt, provider, inference settings, corpus, an identified affected behavior, or missing release evidence requires a new full run. For a response-neutral runtime identity change with its source artifact available, use zero-inference reassessment rather than duplicate generation.

Accepted model evidence: the official `gemma3n:e2b` Ollama artifact is installed and the desktop MAESTRO core gate passes. Clean v6.8.0 commit `9ba0027af24ff28f0aed3fbbe906c9ea801fda32` ran the complete fixed corpus without reuse. The response-neutral v6.9.0 version and installer changes were then reassessed without inference from clean commit `aa6d041b538fa7e1abb2261b94144e810e6e9417`. The active artifact is `data/benchmarks/release-evidence/gemma3n-e2b_2026-07-22T13-51-38-479Z.json` (SHA-256 `715fca43d91f57fc9daa3e98556ace75d77f8e27f7e067a864467ccebea16334`, runtime `87ec35cf92de0667705bc4752f959a0d20fe2cea13781bab90f32bc38bf11b05`, corpus `953fb61ded1cf0638eb97de0642c32a201ebd78aa972455332ad3f560cd294ed`, source artifact SHA-256 `ecd1c81f2a38c2892dea88e83bacb7d13b305ddc556a5359073a8e0941e75117`). It is `300/300`, desktop-selection eligible, and has zero unauthorized transitions, leakage, unsupported claims, active-step violations, runtime errors, or unrecovered outputs; `16/270` model-involved turns used contract fallback (`5.93%`). Across all interactions, median latency is `6.260 s`, p95 is `18.205 s`, and max is `34.954 s`. The active English slice has `135` model-backed turns with median `5.951 s`, p95 `12.654 s`, max `15.840 s`, and `18` turns over `10 s`; this profile is accepted for the v6.9.0 English release. The parked French slice has median `8.378 s`, p95 `25.366 s`, max `34.954 s`, and `48` turns over `10 s`; it remains future performance work. Mobile eligibility is separately not evaluated.

The focused `s3q01` lazy failure was reproduced and closed without a bank sweep. The fixes bind artifacts to live cartridge content, keep final-answer repair server-owned, accept natural exact-sum phrasing, and force the strict IQR evidence request into one bounded line. Current-runtime Gemma-tutor/DeepSeek-student proof completed `7/7` concepts in `26/30` turns with a passing `4.0` survey. This single-persona diagnostic is not L3 or L4 certification.

The English release contract is now explicit. `npm run gate:production:en` requires every discovered cartridge to pass L0 source clearance, L1 executable evidence, and L2 deterministic replay; it also requires the current-runtime Gemma 3n E2B `300/300` raw desktop artifact and matching manifest, no current registered L3/L4 failure, strict bilingual data shape, localized UI shape, and version consistency. Stale historical L3/L4 evidence stays visible for diagnosis but does not force a bank sweep.

Focused English acceptance passed again on 2026-07-22 against the v6.9.0 runtime. Ollama `0.32.1` was live with `gemma3n:e2b`; `/api/health` reported provider `ollama`, model `gemma3n:e2b`, and exact runtime hash `87ec35cf92de0667705bc4752f959a0d20fe2cea13781bab90f32bc38bf11b05`. An English `s3q01` exact-math turn advanced server-owned mastery, and a separate live turn returned `mode: ollama`, `pedagogy_source: validated_llm`, and Ollama/Gemma usage. The earlier HTTP UI smoke exposed and closed an initial-locale mismatch, so the document language, selected toggle, and no-preference browser default agree on English. The automated UI audit locks that default. No new visual-layout claim is attached to this API smoke.

Next resume point: have the partner discard every earlier download, install the current unsigned v6.9.0 x64 setup from the private draft using the same standard Windows account, then complete first-install/launch/repair/uninstall and collect the installer/launcher logs. Three partner blockers were closed at the shared installer level: the first build stopped at `4%` because frozen `urllib.request` was missing; the next requested Administrator elevation even though every packaged operation is per-user; and the following x64 run installed Ollama but then aborted because Windows still held the downloaded Ollama setup executable open and optional temporary-file cleanup raised `WinError 32`. Temporary Ollama downloads now use collision-free directories, locked-file cleanup retries and becomes a warning instead of an installation failure, and the installer waits for the newly installed `ollama` command before continuing. The graphical setup retains its `asInvoker` manifest, the packaged engine permits standard users, and the contract rejects a future elevated build flag. Replacement run `32307592342` is green at fix commit `266e3bac9bd854e3e3a8624b125a7552d94c9ae4`: both native self-tests report current-user scope, `4,610` verified files, all `47` cartridges, matching x64/ARM64 host architecture, no missing files, no integrity error, and no engine import error. Direct inspection of both downloaded PE manifests confirms `requestedExecutionLevel="asInvoker"` and no `requireAdministrator` or `highestAvailable` marker. The private draft assets were replaced with SHA-256 `90dcc4042d617e3669369d8af307be69912bacfe9c532d27e06cd2d6da110dc5` (x64) and `2fdad9e1a082119d98670505d26db55be88e2a69862bb2e8a7646b5147b4251b` (ARM64). These unsigned assets are authorized only for private collaborator testing. A complete partner-machine rerun is still required because the packaged self-test validates the executable and embedded payload but does not install Ollama or its model. Before public publication, configure trusted signing, rebuild signed candidates, and repeat pristine standard-user validation for both architectures.

Completion for the active scope means the English production gate and deterministic aggregate are green, the focused English acceptance smoke passes, current documentation matches the executable release path, and the intended branch is committed and pushed cleanly. French review and mobile evidence are explicitly outside this release claim.

## Live blockers

- Blueprint authoring, pedagogy preflight, and source registration are automated; extracting source content from PDF/DOCX remains manual.
- `157` concepts intentionally remain language/manual. This is not automatically a defect: semantic strategy, explanation, comparison, and misconception concepts need justified language or a new reusable validator family. Do not chase the count blindly.
- Exhaustive L3/L4 currency is `0/47`, but it is not an English release blocker. There are `0` registered current-runtime failures; the focused `s3q01` lazy regression passes and remains targeted diagnostic evidence rather than bank-wide proof.
- The pilot DeepSeek credential was removed and confirmed revoked. Replacement credentials must remain local and are not an installer input.
- Human French review is parked. Structural bilingual integrity remains mandatory, but no reviewed-French production claim is made.
- The fixed MAESTRO-native model-comparison process exists, and `gemma3n:e2b` passes its fresh full desktop core gate (`300/300`, zero hard failures, `5.93%` model-involved fallback). English model-backed latency is accepted at median `5.951 s`, p95 `12.654 s`, and max `15.840 s`; French p95 `25.366 s` remains parked future performance work. The model remains the recommended default for new local installs; existing overrides are preserved.
- Native Windows x64/ARM64 setup builds, payload integrity checks, and packaged self-tests are green. A real partner-machine first-install/repair/uninstall pass is still missing. Authenticode signing is not required for this private test, but remains mandatory before any public Windows executable release claim.
- Mobile portability is parked and is not a live blocker. The existing bridge prototypes and future device-evidence requirements remain preserved for an explicitly reactivated mobile phase.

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

Regenerate only intentionally changed generated evidence with the matching `write:*` command before verification.
