# Current Development Work

> **Question answered:** What is the verified project state, blocker, priority, and exact resume point now?
> **Type:** Mutable current-state snapshot
> **Authority:** Sole documentation authority for active engineering priorities and resume context
> **Last verified:** 2026-09-03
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
| English production gate | **Blocked:** L0-L2 remain green, but current runtime `61f8dbbe31fd98fa95636a5446457b0cfa35afa33de4cc8ce7a553b222489767` has no matching Gemma attestation after active tutoring-control changes |
| Exhaustive registry | `0/47` certified, `47` pending, `0` source-blocked; diagnostic, not the English release gate |
| Behavioral evidence | L3: `0` pass, `0` fail, `46` stale; L4: `0` pass, `0` fail, `34` stale |
| Current certification workload | `188` sequential runs would be required for exhaustive L3/L4 currency; this low-signal bank sweep is not authorized or required for English production |
| French review | `0/2,657` provenance fields reviewed across `0/47` complete cartridges |
| Windows partner install | Native x64 installed payload launches on the partner machine; `/api/health` reports `47/47`, and a local lesson starts. Repair/uninstall and public signing remain unproven. |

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

Close the S4Q18 tutoring-control blocker on the current local runtime before resuming Windows release work. The installed x64 payload launches, loads all 47 cartridges, and starts a lesson, but that path cannot be promoted while current tutoring evidence is stale and the focused S4Q18 flow is red. Trusted signing remains a separate public-release gate.

The experience is now one path: phase-aware install, automatic browser launch, bilingual local/privacy guide, Student/Tutor switch, and the MAESTRO Lens. The Lens explains observed evidence, the reason for the teaching move, and what to watch next from server-owned, transcript-free session insights. Its signals are not grades.

After Windows distribution is closed, return to shared Sec3/Sec4 tutoring-system work. Mobile remains parked.

## Exact resume point

Production English remains active. Current bank evidence remains 47/47 L0, 47/47 L1, 47/47 L2, and 300/300 fixed desktop-model interactions, with zero current L3/L4 failures. Stale persona history is diagnostic only.

The first real partner installation now succeeds. The payload contains `student-engine`; native packaging gates installed-file completeness and an actual installed launch; health reports all 47 cartridges; and a local lesson begins. A planned second launch now treats a healthy replacement server PID as a clean handoff, preventing the old false crash dialog.

The tutoring runtime now enforces direct numerical-completion questions, resets graph-stall recovery on validated partial evidence, blocks future graph entities, and reconnects the deterministic misconception interceptors to the phase orchestrator. Compute nudges now require the active step's own structured contract when one exists; upstream evidence cannot validate a conflicting active formula.

The latest clean Gemma artifact is `300/300` with zero hard failures on intermediate runtime `647b4288e0a5c632a52cfb5857bd4ad4b1a5c31c14006478a8f34a4b05ecbced`: `data/benchmarks/release-evidence/gemma3n-e2b_2026-09-03T17-11-48-848Z.json`. It is historical after the later control-flow changes; current runtime `61f8dbbe31fd98fa95636a5446457b0cfa35afa33de4cc8ce7a553b222489767` requires a fresh full attestation only after the focused blocker improves.

The pre-merge DeepSeek-student S4Q18 hammer improved from `4/5` completion and `2/5` survey pass to `5/5` for both, but it does not certify the merged runtime. The merged production-profile rerun could not start because the required DeepSeek tutor credential is absent; `sim_s4q18_en_normal_x5_2026-09-03T17-14-12.json` is a `0/5` runtime-error artifact, not a tutoring KPI. Zero-cost same-model diagnostics then reached only `1/9` in three capped trials (`17-33-57`, `17-42-30`, `17-55-37`) and are not independent student-plane evidence.

Stop-loop is active. The current systemic failure is that a structurally invalid trig attempt can be labelled `partial`, which sets `acknowledgement_supported=true` and permits false tutor praise while graph state correctly remains blocked. Do not add another S4Q18 phrase guard, rerun the 300-case model corpus, or launch five more simulations. First make `partial` require validator-supported active-step structure and route invalid structured attempts to deterministic misconception recovery; prove that contract in the fake-provider HTTP gate, then run one independent S4Q18 trial before any x5 hammer.

After the S4Q18 blocker and current-runtime model attestation are green, resume the private x64 setup checks, repair, and uninstall while preserving `.env` and optional counter-only session insights. Do not describe the unsigned candidate as a public release.

## Live blockers

- Same-machine repair/uninstall of the refined candidate is still required.
- Authenticode signing remains mandatory before a public executable release claim.
- S4Q18 is blocked on active-step attempt classification; current same-model diagnostics stop at `1/9` and cannot substitute for independent student-plane evidence.
- The production profile requires DeepSeek, but no DeepSeek credential is configured in the verified environment; do not repeat the failed `0/5` start-only hammer unchanged.
- French human review and mobile delivery remain parked.
- Gemma 3n E2B remains the desktop default, but its latest `300/300` artifact is stale for current runtime `61f8dbbe31fd98fa95636a5446457b0cfa35afa33de4cc8ce7a553b222489767`.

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
