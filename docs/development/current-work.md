# Current Development Work

> **Question answered:** What is the verified project state, blocker, priority, and exact resume point now?
> **Type:** Mutable current-state snapshot
> **Authority:** Sole documentation authority for active engineering priorities and resume context
> **Last verified:** 2026-07-15
> **Branch:** `codex/local-first-ollama-tutor-contract`
> **Rule:** Replace stale facts; never append cycle history here. Git and `CHANGELOG.md` hold history.

## Product direction

MAESTRO is a cartridge-driven Socratic math tutor. The server owns evidence, graph progression, safety, and completion; the LLM writes bounded tutoring language. The active objective is a scalable path where a new cartridge or level can be authored, compiled, validated, certified, and served without question-specific production code.

## Takeover from GitHub only

This file is the handoff. The prior machine, working folder, terminal sessions, conversation, `.env`, provider credentials, live server, and `student-engine/results/` artifacts are not available to the next agent. Reconstruct state only from tracked GitHub content and freshly generated evidence.

Repository and working branch:

```bash
git clone https://github.com/ElefanteAI/Maistro.git
cd Maistro
git switch codex/local-first-ollama-tutor-contract
git pull --ff-only origin codex/local-first-ollama-tutor-contract
git status --short
```

The branch tip containing this file is the resume authority. Do not resume from `main`, an old commit, an archived handoff, conversation memory, or a sibling folder named `Maestro`.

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
| L2 | `47/47` green; `188` executions, `584` canonical turns; `0` stale turns; `0` active/evidence mismatches; `434` wrong-claim probes blocked; `618` corrective-evidence routing probes accepted |
| Release registry | `0/47` certified, `47` pending, `0` source-blocked |
| Behavioral evidence | L3: `0` pass, `0` fail, `46` stale; L4: `0` pass, `0` fail, `34` stale |
| Current certification workload | `188` sequential runs (`47` L3 + `141` L4), with L4 conditional on L3 pass |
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
- `npm run verify:all` is the current deterministic aggregate. Pull requests run documentation, tutor-safety, onboarding, and cartridge gates; tag publication additionally requires fully green certification and the French release audit.
- `npm run verify:runtime` covers notation grammar, coach exports, all `47` public bank payloads, student API/start privacy, TutorBrief construction, and an isolated fake-provider LLM runtime. Live provider matrices remain manual and are never included in deterministic CI.
- `npm run register:source -- --cartridge <cartridge.json>` verifies embedded hashes and atomically registers pending prompt/solution L0 reviews without duplicating provenance metadata.
- `lib/evidence-validator-registry.js` provides reusable declarative validators with legacy adapters.
- Current shared validator families: sine law, trig ratio, product formula, solve relation, factored fraction, expression equivalence, equation equivalence, relation equivalence, and compound quantity claims.
- Required-form constraints distinguish mere algebraic equivalence from zero-form and complete-factorization learning claims; compiler-checked downstream implications let correct combined work prove an omitted prerequisite.
- Capability coverage requires an executable authored sample in English and French; keyword fallback cannot mask a broken structural declaration.
- Cartridge changes automatically make obsolete L3/L4 evidence stale, including repeated changes to already-stale cartridges, while retaining immutable hash-bound artifacts.
- Shared tutor/evaluator changes also stale L3/L4 evidence through `npm run hash:runtime`; behavioral currency no longer relies on cartridge hashes alone.
- Behavioral cartridge hashes exclude review-only French metadata, so recording human review does not invalidate simulations; changing translated or mathematical content still does.
- Simulator preflight compares the live server’s startup runtime hash to the worktree before provider use; reports persist that hash and registration requires it.
- Runtime hashing follows actual server/simulator import dependencies rather than every library file, preventing unrelated authoring-tool edits from invalidating certification.
- `npm run register:behavior -- ...` validates and atomically registers L3/L4 reports with artifact, cartridge, and runtime hashes; failed evidence cannot be registered without an explicit failure summary.
- `npm run certify:queue` derives a current-runtime resume plan without provider use. `--execute --question <id>` runs L3 then L4 sequentially at concurrency 1, registers each immutable artifact, stops on failure, and resumes from registry state.
- `npm run review:fr:plan` derives exact French field/review counts. `register:fr-review` accepts only a matching hash-bound human approval covering every provenance path, then atomically marks the cartridge reviewed.
- Documentation has one retrieval map, one current-state owner, one future-outcome owner, shipped-contract and runbook surfaces, and isolated archive/generated evidence. `npm run verify:docs` rejects unindexed active files, ambiguous purposes, stale retired paths, dated active documents, and unauthorized surface growth.

## Active priority

Drive Sec3 and Sec4 through shared tutoring-system improvements. Do not optimize the dashboard, rerun already-curated paths without a concrete reason, or patch questions individually.

The local-model decision is now explicitly evidence-gated. Do not promote the current `qwen3.5:9b` development override, the committed `llama3.1:8b` default, or another small model from generic benchmarks. The comparison must use MAESTRO's actual bilingual tutor prompt, concept graph, deterministic validators, guard/repair path, and response parser. The accepted candidates are DeepSeek-R1-Distill-Qwen-1.5B, Qwen3.5-2B, and Gemma 3n E2B; none is currently selected.

1. Treat a failure class affecting multiple cartridges as the unit of work; fix progression, evidence, orchestration, or guarding once in shared code.
2. Keep the bilingual bank-wide deterministic path strict: every canonical turn must advance its active concept using that concept's evidence, with no stale turns and completion in at most one turn per concept.
3. Add reusable validators only for demonstrated semantic gaps; do not add question IDs or question-specific mathematics to shared production modules.
4. Keep runtime and release checks current, but do not claim behavioral evidence is current without a runtime-bound artifact.

Current shared precedence is explicit: a bare authored wrong claim cannot advance mastery; valid corrective evidence routes as complete; other recognized misconception language routes to correction. L2 enforces both sides across the bank so broad evidence and correction text cannot silently reverse this order.

All `575` curated misconception keys also execute through the hidden LLM concept-evaluation protocol. The model must return `NONE` or an exact curated key for each judgment; any reported key fails closed and cannot advance mastery. Legacy YES/NO lines remain parseable for diagnostics but are contract-invalid and cannot grant mastery.

The authorized post-fix cycle proved the S4Q21 and S4Q24 fixes, and S4Q24’s lazy case improved from 6/9 DNF to 9/9 pass. Adding live-server runtime proof then intentionally changed the runtime contract, so those artifacts are now stale too; they remain diagnostic proof, not release certification. Future reports cannot be registered unless they prove the live server and worktree hashes matched before provider use.

## Exact resume point

The deterministic product is green; production release is not. The next evidence-producing step is the current-runtime L3/L4 certification queue, not more speculative refactoring and not replaying old artifacts.

Current-runtime `s3q01` L3 attempts first exposed local Ollama request timeouts, then a simulator evidence-loss defect. After partial-evidence preservation shipped, `student-engine/results/sim_challenger_s3q01_en_2026-07-15T18-50-14.json` retained `19` student turns, `4/7` concepts, `38` log entries, session identity, and token usage before a localhost `fetch failed` abort. The simulator now uses an explicit 15-minute MAESTRO transport bound instead of the implicit five-minute fetch header wait. The transcript also shows a concrete FC-05 signal: source-valid `Q3 = 18` followed by `IQR = Q3 − Q1 = 18 − 14 = 4` did not light `checks_iqr`; do not change its source-bound declarative contract until the original Sec 3 source documents are available for the mandatory source gate. Resume only after the focused V7 verifier and full deterministic aggregate pass, restart the server, confirm the new runtime hash, and retry `s3q01` L3 once. Stop again on any current failure.

Before changing the local model default, add a question-ID-agnostic comparison path that replays at least `300` fixed English/French MAESTRO interactions through each candidate and emits comparable immutable artifacts. Measure unauthorized state transitions, leakage, unsupported claims, active-step compliance, invalid-output recovery, latency, and resource use. Keep the existing certification queue separate: model-comparison results choose a runtime candidate but do not certify cartridges. Installed Ollama inventory currently contains `qwen3.5:9b`, `gemma4:e4b`, and `gemma4:12b`; the three comparison targets are unavailable locally, so do not report benchmark results yet.

Authorization preserved for takeover: execute the missing Sec3 and Sec4 L3/L4 work sequentially at concurrency `1`, including S3Q17 L3. This authorizes the defined certification workflow; it does not authorize weaker gates, parallel runs, unrelated product scope, secret disclosure, or publishing a release while release gates remain red.

On the new machine:

1. Run `npm run certify:queue` without `--execute`; confirm the queue is still derived from the checked-out registry and runtime.
2. Configure a valid tutor provider and synthetic-student provider locally from `.env.example` and [the simulator runbook](../developer/student-simulator.md). Credentials do not exist in GitHub.
3. Start the intended tutor with `npm start` in a dedicated terminal.
4. Compare `npm run hash:runtime` with `/api/health`. Do not spend provider calls unless they match exactly.
5. Execute one queue item at a time:

   ```bash
   QUESTION_ID=s3q01 # replace with the first ID in the freshly derived queue
   npm run certify:queue -- --execute --question "$QUESTION_ID" --provider deepseek --locale en
   ```

6. The command runs L3 first, registers its immutable result, runs L4 only after L3 passes, regenerates the certification registry, and stops on failure. Re-run `npm run certify:queue` after each item; follow its derived next item rather than a copied list.
7. On a failure, stop paid execution. Confirm the artifact is current, diagnose the first shared failure class through `docs/debug/delivery-failure-classes.md`, make a high-level fix only if the evidence shows a reusable defect, run the focused regression plus `npm run verify:all`, then resume from the regenerated queue.
8. After every accepted state change, replace stale facts in this file, update `CHANGELOG.md` for systemic changes, run `npm run verify:docs` and `git diff --check`, then commit and push the same branch. Do not accumulate an undocumented local-only batch.

Completion means all discovered cartridges pass L0-L4, `npm run gate:certifications` is green, qualified human French review is complete, `node scripts/i18n/audit.js --strict --release` is green, `npm run verify:all` is green, the current state is documented, and the branch is pushed with a clean worktree. Until then, state the precise remaining blocker; never call the project production-green.

## Live blockers

- Blueprint authoring, pedagogy preflight, and source registration are automated; extracting source content from PDF/DOCX remains manual.
- `157` concepts intentionally remain language/manual. This is not automatically a defect: semantic strategy, explanation, comparison, and misconception concepts need justified language or a new reusable validator family. Do not chase the count blindly.
- Full release is not green: all `47` cartridges lack complete evidence from the new live-server-bound runtime contract. There are currently `0` proven current-runtime tutoring failures; the prior operational L3 failures are stale after the simulator evidence-preservation fix and remain diagnosis only. Continue only with explicitly authorized current-code certification work or a new concrete signal.
- A tracked pilot DeepSeek credential was removed from the server and simulator on takeover. It must be revoked with DeepSeek before release, and a replacement credential must be configured only in the local environment before certification resumes.
- Human French review remains a release concern where translation provenance is unreviewed.
- No MAESTRO-native small-model comparison artifact exists. DeepSeek-R1-Distill-Qwen-1.5B, Qwen3.5-2B, and Gemma 3n E2B are not installed locally, so model preference is `UNKNOWN`.

## Stop conditions

- Do not use superseded counts, PIDs, artifacts, or next steps as current direction.
- Do not resume legacy per-cartridge L3/L4 runs without explicit authorization.
- Do not add question IDs or question-specific mathematics to shared production modules.
- Do not grant structural coverage unless bilingual authored samples execute through the declared validator.
- Do not claim release readiness while the blocking certification gate is red.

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
node scripts/verify-tutor-claim-guard.js
node scripts/verify-simulator-v7-contract.js
git diff --check
```

`npm run verify:all` runs this deterministic stack plus keyword, i18n, UI-i18n, and version-drift checks. A tag release additionally runs `npm run gate:certifications` and `node scripts/i18n/audit.js --strict --release`; red production evidence cannot publish a GitHub release.

Regenerate only intentionally changed generated evidence with the matching `write:*` command before verification.
