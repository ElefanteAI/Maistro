# Student Simulator Runbook

> **Question answered:** How are current MAESTRO tutoring sessions simulated, interpreted, saved, and registered?
> **Authority:** Simulator operation only; status belongs to `development/current-work.md`
> **Implementation:** `student-engine/run.js`, `student-engine/simulator.js`, `student-engine/report.js`

## Preconditions

1. Start MAESTRO with the intended tutor profile.
2. Confirm `/api/health` reports the same runtime hash as `npm run hash:runtime`. The simulator also fail-closes unless every selected cartridge's live-server behavioral hash matches the current worktree.
3. Confirm provider, locale, cartridge, persona, run count, cost, and authorization.
4. Use concurrency `1` unless a current explicit decision states otherwise.

The simulator refuses a missing or mismatched live runtime hash before provider use. Saved reports include `tutor_runtime_sha256`.

## Commands

### Guarded English Hermes behavioral recording

The runner is maintained in `scripts/hermes-{config,lesson}.mjs`, not ignored `tmp/` copies. `scripts/hermes-assess.mjs` is disabled for live use and retained only for offline historical-format tests. See `docs/development/current-work.md` for the current objective and blockers. These commands produce diagnostic recordings, not automatic L3/L4 registration or release qualification.

- Scope comes from a predeclared run-authorization manifest, not the historical three-anchor candidate. English only; one lesson at a time.
- Use `X-Maestro-Response-Plane: student` with separate authenticated `X-Maestro-Test-Insights: 1`. The old `test-insights` response-plane value selects a different delivery path and cannot prove the Student UI experience.
- The existing runner generates Hermes **students**, through `upstage/solar-pro4:free`; it must not review, assess or adjudicate. The isolated development-tutor adapter reuses Hermes/Nous authentication behind the actual MAESTRO pipeline. `scripts/freeze-hermes-development.mjs` creates a one-case synthetic diagnostic manifest; `scripts/start-hermes-development.py` launches an isolated server with that manifest. The maintained lesson runner uses `MAESTRO_DEV_TUTOR_PIN` and `MAESTRO_HERMES_RUN_AUTHORIZATION`, plus its existing lock and authenticated Student test-insights path. Server admission rejects unrecorded sessions/history; no ordinary student traffic is authorized remotely. See `docs/development/current-work.md` for the active task, accepted evidence and permitted next run. The final-local runner requires the exact local model and digest pinned in `data/benchmarks/demo-candidate.json` and reads the expected inference settings from that manifest. Candidate selection does not authorize a run or qualify the model; unavailable live settings remain unknown, as described below. Independent review owns acceptance; no Hermes role grades itself.
- Freeze a new single-case authorization only after current user approval, with a unique run name and explicit approval reference: `node scripts/freeze-hermes-development.mjs <unique-run-name> <question> <persona> "<approval reference>"`. The reference is copied into the immutable manifest; the command never reuses a historical approval citation.
- Student isolation applies in both development and final-local modes: no solutions, private graph or review material may enter its context. The development tutor may receive the existing compiled teaching context but no autonomous tools, hidden memory or authority over state. A separate preparation job may extract supplied synthetic facts under verified tool isolation; it cannot grade teaching or approve readiness. Current-work owns concrete assignments; documentation is not proof those controls are implemented.
- On Windows, Hermes profile discovery uses `HERMES_HOME` or `%LOCALAPPDATA%\\hermes` and reads its active `auth.json`; it does not need to spawn the installed `.cmd` shim. A missing shell PATH entry does not establish Hermes is unavailable. Never silently substitute local Qwen.
- The metered direct Nous student transport is selected only when `NOUS_API_KEY` is supplied in the runner process environment. Keep that credential process-only: never put it in command arguments, manifests, lesson artifacts, or logs. It makes one exact-model request per student turn and preserves the provider's explicit zero-cost check; otherwise the runner uses the Hermes CLI transport.
- Set `MAESTRO_URL` to the deliberately launched candidate server (default port 3011) and `MAESTRO_TUTOR_TOKEN` through the environment, not a committed credential. Check the launched server's inference settings against the candidate; unavailable live settings are unknown, not attested.

The live runner fails closed unless `MAESTRO_HERMES_RUN_AUTHORIZATION` names an existing `maestro-hermes-run-authorization-v1` JSON manifest. The manifest must be `ACTIVE`, unexpired, bound to the exact runtime, student harness, candidate-pin, and per-case cartridge hashes, identify the approving decision, and list each allowed question/persona with `max_attempts` of 1 or 2. Each claim is atomically recorded beside the manifest before any network/provider call; failed or interrupted attempts still consume budget. Once claimed, the manifest is immutable. Create or replace an authorization only after the active owner permits that behavioral wave; do not generate one merely to bypass this guard.

Historical authorization provenance: older manifests recorded `approved_by: "user; current-work Remote development authorization 2026-09-21"`. The underlying decision is preserved in [the delivery checkpoint archive](../archive/incidents/maestro-delivery-checkpoints-through-2026-09-26.md), under **Remote development authorization — 2026-09-21**. That attribution is historical evidence, not a new or automatically renewed permission. New manifests must use the explicit approval reference supplied to `scripts/freeze-hermes-development.mjs`; historical attribution does not authorize a new wave, renew an expired manifest, or bypass a blocked data transfer.

For `remote_development` only, the runner saves its default lesson JSON beside that authorization manifest, inside its `data/benchmarks/bank-recordings/<run>/` folder. The synthetic-session admission boundary reads only artifacts under `bank-recordings`; therefore an explicit remote-development output path or directory outside the authorization's run folder is rejected **before** the attempt is claimed. Final-local candidate output remains under `data/benchmarks/lessons/`. Keep the authorization, claim ledger, lesson and Tutor export in the same run folder so the admission check can bind the session to its exact evidence.

```powershell
npm run verify:hermes-harness
# Only after deterministic gates and the active owner authorize the exact case:
$env:MAESTRO_HERMES_RUN_AUTHORIZATION='data/benchmarks/<approved-manifest>.json'
npm run hermes:lesson -- <question> <persona> 14
# Submit the exact saved lesson and Tutor export to an independent reviewer.
# hermes:assess is disabled; do not re-enable it for this workflow.
```

Canonical persona IDs remain `normal`, `lazy`, `challenger`, `misconception` for compatibility; `steady` and `low_engagement` are accepted aliases for the first two. Use “low engagement” in user-facing descriptions. Do not change the manifest identifiers independently of evidence migration.

The runner checks live runtime/model identity before lesson generation, includes the public opening/options, preserves chronological messages without truncation, records every retry, and checkpoints before/after external calls. Inspect the saved `preflight`, `model_identity`, `messages`, `turns[].chat_attempts`, and unfinished `active_external_call` after interruption. A checkpoint preserves evidence; it does not authorize blindly replaying an uncertain submitted turn. The independent Codex/human review must bind its verdict to the exact transcript and cartridge hashes and identify the reviewer and criteria. Completed graphs do not establish teaching acceptance. An incomplete lesson may pass only as a reviewed, genuinely voluntary learner stop under the existing PASS_LEARNER_STOP contract; a stop caused by ineffective teaching, missing help or a terminal runtime failure does not pass. Use the current-work acceptance criteria, not completion counters. Historical Hermes assessments remain diagnostic evidence only, and the Hermes assessment CLI/provider path is disabled. Preserve and adjudicate reviewer disagreement rather than rerunning to obtain a preferred opinion. A cartridge reference can itself contain a source error.

### Existing certification simulator

```bash
# One persona and cartridge
node student-engine/run.js --persona challenger --question s3q01 --locale en --provider deepseek --save

# Core lazy, normal, challenger matrix
node student-engine/run.js --persona all --question s3q01 --locale en --provider deepseek --save

# Failure-mode personas
node student-engine/run.js --persona failure --question s3q01 --locale en --provider deepseek --save

# Current resumable certification plan (no provider use)
npm run certify:queue

# Explicitly authorized sequential L3/L4 cycle
npm run certify:queue -- --execute --question s3q01

# Report from a saved artifact
node student-engine/report.js student-engine/results/<artifact>.json
```

Use `node student-engine/run.js --help` for the current option surface. Do not copy old batch commands from archived reports.

## Personas

- Core: `lazy`, `normal`, `challenger`.
- Failure modes: notation pressure, persistent misconception, and answer fishing.
- Extended personas are diagnostic, not automatic release requirements.

## Evidence levels

| Level | Evidence |
|---|---|
| L0 | Source, schema, bilingual structure, graph validity |
| L1 | Deterministic positive/negative evidence and boundaries |
| L2 | Deterministic bilingual graph replays and adversarial contracts |
| L3 | One current-runtime targeted challenger run |
| L4 | Current-runtime lazy, normal, and challenger matrix |

L3/L4 artifacts are valid only when the saved report proves both the exact cartridge behavioral hash and tutor runtime hash remain current. Registration rejects missing or stale proof for either hash.

## Interpret a run

Inspect, in order:

1. runtime/provider error or degraded path;
2. completion and final concept count;
3. leakage, premature completion, and math-guard failures;
4. tutor/graph desynchronization and analytics parity;
5. stale ratio and maximum no-progress streak;
6. survey verdict and exact findings;
7. transcript turns around the first failure.

A historical failure is diagnostic evidence, not proof that current code fails. Fix shared logic only from current-runtime evidence or a deterministic reproduction.

## Save and register

`--save` writes an immutable result artifact. Register accepted evidence through:

```bash
npm run register:behavior -- --level l3 --artifact student-engine/results/<artifact>.json
npm run register:behavior -- --level l4 --artifact student-engine/results/<artifact>.json
npm run write:certifications
```

Failing evidence requires an explicit failure summary. Never edit certification manifests or artifact hashes by hand.

## Stop conditions

- Stop on runtime-hash mismatch, provider error, unexpected paid scope, or a failing L3 before L4.
- Do not rerun curated cartridges merely to create activity.
- Do not use archived aggregate logs as current status.
- Update `current-work.md` only when accepted diagnosis, evidence, priority, blocker, or next action changes.

The former mixed runbook and dated Sec4 execution history is frozen at `docs/archive/runbooks/student-simulator-with-history-2026-07-15.md`.
