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
