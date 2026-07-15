# Version History

## 2026-07-14 — Level-agnostic cartridge ingestion and unified evidence validators

- Centralized cartridge discovery so runtime-critical compiler, capability, L1, L2, and certification gates automatically include new level directories.
- Strengthened production compilation to reject incomplete bilingual pedagogy, unresolved draft placeholders, unknown validator types, invalid numeric contracts, and invalid regular expressions.
- Added a safe cartridge scaffolder and a temporary Sec 5 insertion proof.
- Added the extensible `evidence_validations` registry while retaining legacy declaration adapters.
- Added restricted deterministic algebraic-equivalence validation for reordered, expanded, factored, and Unicode expression forms without executing student input.
- Added a versioned blueprint compiler that derives strict cartridge graph/order/state boilerplate and supports dry-run and generated-file drift checks.
- Added blueprint-time bilingual evidence execution and SHA-256-bound prompt/solution provenance.
- Added atomic, duplicate-safe generation of pending L0 source-review records from embedded cartridge provenance.
- Added `check:onboarding`, a single read-only insertion gate for compilation, bilingual evidence, provenance, and collision readiness.
- Added deterministic PDF/DOCX/Markdown/text source-packet extraction with bounded locator context and SHA-256 provenance.
- Added rollback-safe transactional insertion with pending L0 registration, deterministic evidence regeneration, full gate verification, and restoration of every affected file on failure.
- Added an explicit reviewed-packet boundary that produces provenance-bound blueprint drafts whose unresolved judgments remain compiler-blocking.
- Removed mutable simulator/count/certification claims from mandatory startup documents and made the documentation gate compare the sole current snapshot against generated registries.
- Added CI coverage for the complete non-writing cartridge onboarding pipeline, including source extraction, intentional draft blocking, provenance, pending L0 generation, and collision rejection.
- Closed a release-control gap: pull requests now run documentation and tutor-safety contracts, while tag publication requires the full deterministic suite, green cartridge certification, and the French release audit.
- Added a reusable `equation_equivalence.required_form: zero_side` constraint so algebraically equivalent equations cannot prematurely satisfy a standard-form checkpoint.
- Added an authored-factorization constraint that distinguishes algebraic equivalence from completion of a fully factored-form learning claim.
- Extended generic final-choice recognition to natural confidence wording such as “it is obviously A then,” without weakening wrong-option contradiction checks.
- Compiler-validated downstream evidence implications now allow a correct combined result to prove an omitted intermediate step; S4Q24 uses this for product evidence that necessarily proves the B simplification.
- L3/L4 currency now binds artifacts to a deterministic shared-runtime hash as well as cartridge content, preventing old simulations from appearing current after tutor or evaluator changes.
- Added atomic L3/L4 artifact registration that derives pass/fail status and binds report, cartridge, and runtime hashes instead of relying on manual manifest edits.
- Closed the stale-process loophole: server health exposes its startup runtime hash, simulator preflight rejects mismatched processes before provider use, and saved reports must carry the matching hash into registration.
- Added a provider-free certification planner and explicit per-cartridge sequential executor that resumes from current L3/L4 state, registers artifacts automatically, and stops before L4 when L3 fails.
- Split behavioral cartridge hashing from review metadata so French approval records do not stale simulations while any actual tutoring-content change still does.
- Added a resumable French review plan and hash-bound human approval registration; `fr_complete:true` now fails audit unless every provenance entry and its immutable review artifact verify.
- Refined runtime hashing to the transitive server/simulator dependency graph so certification stales on behavioral changes, not unrelated authoring tooling.
- Migrated five S3Q12 polynomial checkpoints to structural equivalence and made behavioral certification evidence automatically become stale when its cartridge hash changes instead of crashing registry generation.
- Migrated S3Q18 and S3Q14 algebra families, added equation-residual equivalence, migrated five S3Q09 checkpoints, and required bilingual executable samples before structural coverage is granted.
- Added compound labeled-quantity validation and migrated S3Q19’s final two-group statistics conclusion.
- Migrated weighted-average, composite-surface, and analytic-geometry claim families; added French decimal-comma support to equation equivalence.
- Migrated applicable factoring, rational-expression, and area/perimeter system checkpoints across six pending cartridges; preserved semantic procedure nodes as explicit language evidence.
- Added boundary-aware inequality equivalence, migrated S4Q07 relation setup, and made already-stale behavioral evidence survive subsequent cartridge evolution.

---

## Versioning Policy

This project uses **Semantic Versioning**: `X.Y.Z` — Major.Minor.Patch.

| Part | Name | When to bump |
|---|---|---|
| **X** | MAJOR | Breaking change — schema migration required, existing installs break, user action needed |
| **Y** | MINOR | New feature, backward-compatible (new cartridge field, new UI capability, new endpoint) |
| **Z** | PATCH | Bug fix, documentation addition, internal cleanup, small improvements |

---

## Version 6.6.1 — June 2026

**Historical v7 checkpoint (2026-06-28):** Static guards, student launch, idle breadth, and server health passed at that point. Full-bank simulator evidence did not pass. This checkpoint is retained as release history, not current status; active priorities and accepted artifacts live in [current-work.md](../development/current-work.md).

---

## Unreleased — Sec 4 Targeted Closure and Evidence Runtime

### What Changed

| Area | Change |
|---|---|
| Provider defaults | Local Ollama production default is now `llama3.1:8b`; `gemma4:e4b-mlx` remains a valid alternate local model via `OLLAMA_MODEL` |
| Tutor Insights | Tutor View now surfaces server-owned analytics for productive/idle turns, pending evidence, mode counts, interventions, quality counters, token usage totals, and counter-only session export; shared metric definitions live in `lib/session-metrics.js` and are used by simulator evaluation/reporting |
| Tutor Insights Phase C | Completed sessions now persist counter-only `maestro-session-insight-v1` snapshots locally, with `/api/session/report`, `/api/tutor/sessions`, and a Tutor View History tab; snapshots exclude chat history and student message text |
| Tutor Insights Phase D/E/F | Added roster/push signals, topic rollups with CSV export, tutor-only cartridge support, private tutor notes, pause/resume controls, and local/URL session resume |
| Tutor Insights ownership | `lib/session-analytics.js` is the single owner for live analytics counters, event append, and session snapshots; `server.js` only wires runtime context into that module |
| Tutor View turn tags | Productive turns show `+N concepts` and current desync turns show amber tutor-only tags derived from server analytics |
| Simulator analytics parity | Reports now include an `Analytics Parity` KPI comparing saved live counters with transcript-derived desync and misconception metrics |
| Simulator failure evidence | Strict tutor-fallback aborts now retain the partial transcript, aborting tutor reply, and session ID in saved single and batch results |
| Wrong-option routing | Affirmed wrong MC letters now trigger the blocked answer concept's declarative correction before tutor generation |
| Earned MC confirmation | Exact correct final expressions now receive the matching source option before required letter confirmation, preventing hidden-choice loops |
| Claim-guard recovery | Rejected tutor drafts now fall back to a safe active-step prompt instead of a repeated context-free question |
| Factor fallback | Final contract recovery now asks for complete factorization on factor steps, matching the guard's focused-factor requirement instead of emitting a guard-invalid generic proof prompt |
| Desync analytics | Diagnostic “correctly checked” acknowledgements no longer count as false mastery praise when the active concept remains blocked; ordinary calculated/found correctness praise remains progress-bearing |
| Graph-stall recovery | Three consecutive no-advancement turns now deterministically deploy an authored concept recovery scaffold even when the student move looks productive; tier-3 recovery overrides generic `solves_*` focus prompts and resets after graph progress |
| Cognitive-progress metrics | Productive intermediate reasoning now counts as cognitive progress before a complete concept lights, avoiding false stale-turn penalties while independent graph-stall recovery remains active |
| Evidence-bound acknowledgement | Tutor praise now requires graph progress or validated partial/complete evidence; productive move classification remains flow-only and cannot authorize affirmation of unvalidated math |
| Praise neutralization | Unsupported leading praise is removed at a sentence boundary even when the next instructional question is in the same paragraph |
| Acknowledgement detection | `correct` counts as praise only when it stands alone; corrective verbs and noun phrases such as “correct exponent” no longer create false desync |
| Option-token parsing | A–D choices must be standalone option tokens; ordinary articles such as “that’s a cleaner way” can no longer be misread as choosing option A |
| Analytics parity | Live desync counters and emitted coherence metadata share the same evidence-bound acknowledgement rule |
| Certification aggregation | Overall cartridge status now becomes `CERTIFIED` only when L0, L1, L2, L3, and L4 all pass; blocked source status still takes precedence |
| Dependency security | Lockfile now resolves `form-data` 4.0.6, clearing the high-severity multipart field-name/filename injection advisory |
| Simulator recovery contract | Explicit three-turn `graph_stall_recovery` safety scaffolds are accepted without weakening strict rejection of generic cartridge fallbacks |
| Answer-choice guard | Premature-choice detection now scopes choice language to the interrogative clause, allowing neutral orientation prose followed by a prerequisite question while preserving direct early-choice blocking |
| Local tutor runtime | Added first-blocked-concept targeting to the tutor prompt, bounded local tutor output, and deterministic fallback for empty/generic local tutor replies |
| S4Q03 | Added source-valid natural perfect-square and positive-constant evidence so lazy wording advances before the final answer |
| S4Q04 | Tightened interval/final-answer evidence, added contradictory MC-option rejection, source-faithful final-choice scaffolding, and positive/negative regressions after concept-complete review/fail full-gate slices |
| S4Q23 | Required deterministic solve/value/final evidence so LLM-as-judge cannot complete from one scaled elimination line or value interpretation alone |
| Math matching | Tightened compact math spacing so prose words no longer glue to following numbers while single-letter variable notation still compacts |
| Local fallback | Stopped surfacing solution-rich concept descriptions, delayed formula walk-throughs until repeated stuck behavior, raised the local cap to `360`, and added token-cap fragment fallback |
| Recovery scaffolds | Added source-valid flow checkpoints for repeated generic fallback in S4Q07, S4Q17, and S4Q23 without changing evidence or answer validation |
| S4Q18 | Tightened Area(VTS) evidence, accepted tangent-equivalent forms, narrowed over-broad misconception traps, added checkpoint recovery scaffolds for the VPS/JPV failure zone, wired `numeric_validation` into concept evidence, and tightened JNP setup evidence so vague angle mentions cannot over-credit the source-valid sine setup |
| Simulator evaluator | Matched the deterministic leakage survey to runtime earned-intermediate behavior so evidence phrases from already-lit concepts, including numeric variants, do not create false leakage failures |
| S4Q22 | Added combined no-space factor evidence such as `12x+7 and 5x+3` so natural dimension statements advance the factor concept |
| S4Q08 | Added source-solution-backed natural opener evidence, source-faithful direction/strength/final scaffolds, strict C-context final-answer matching, wrong-letter negatives, and targeted/core pass-level proof artifacts |
| S4Q09 | Added source-faithful tangent-ratio scaffolds, strict segment-role/final-answer evidence, equivalent-form trig setup and numeric BD calculation evidence, source-drift claim guards, and targeted/core pass-level proof artifacts |
| Tutor API auth | Tutor-only endpoints require `X-Maestro-Tutor-Token`; `MAESTRO_TUTOR_TOKEN` in `.env` or auto-generated on first boot (`b848ebf`) |
| Sec 4 release boundary | Latest **saved** full gate `sim_batch_sec4_en_2026-06-27T20-18-07.json` failed (`68/81`, `486/534`, `27` fail, `21` review). Selected gates S4Q01/S4Q02/S4Q03/S4Q04/S4Q06/S4Q07/S4Q08/S4Q09/S4Q11/S4Q21 are targeted/core GREEN. Bank-wide GREEN still needs one saved full `81/81` pass-level gate after checkpointed selected closures |
| S4Q17 lazy trig_ratio | `proportion_validation.type: trig_ratio` + mismatch guard; proof `sim_s4q17_en_lazy_x5_2026-06-23T15-27-26.json` (`5/5`, `9/9`); log `docs/debug/s4q17-lazy-root-cause-log.md` |
| Verification | Sec 3 canonical gate green (`60/60`, `366/366`); Sec 3 llama smoke `sim_normal_s3q05_en_2026-06-21T18-03-34.json` (`5/5`); tutor co-pilot Phase A–F + auth smoke green; bank-wide Sec 4 clearance still requires a saved green full-batch artifact |
| Docs | Current inventory docs now match the cartridges again: `47` cartridges, `309` concepts, `447` solution steps |

### Release Note

Tutor co-pilot Phase A–F and tutor API authentication are production-ready for English local pilot use. Sec 4 English bank-wide release clearance remains open: the latest saved full gate (`20-18-07`) is RED at `68/81`, selected gates S4Q01/S4Q02/S4Q03/S4Q04/S4Q06/S4Q07/S4Q08/S4Q09/S4Q11/S4Q21 are targeted/core GREEN, and one saved full `81/81` pass-level gate is required for bank-wide GREEN. French bilingual release remains blocked on human `fr_complete` review. No schema bump until a green Sec 4 full-batch artifact lands.

---

## V6.6.1 — Sec 3/4 Local-Tutor Hard-Gate Patch

### What Changed

| Area | Change |
|---|---|
| Sec 4 local-tutor proof | S4Q17 now tracks the source-documented `sin(D) ≈ 0.478` intermediate before final angle D, closing lazy/normal hard failures without broad final-angle credit; S4Q05 now accepts valid LaTeX/natural cancellation-result wording before requiring explicit `\cancel{}` syntax |
| Simulator | Stale abort defaults to 10 no-progress turns, is capped by max turns, and can be overridden with `STUDENT_ENGINE_STALE_LIMIT`; stale/desync metrics remain report-visible |
| Sec 3 regression | Current-runtime Sec3 smoke `s3q05` passed all core personas under Ollama tutor + DeepSeek students after shared matcher/simulator/server changes |

### Release Note

Patch release for local-tutor production readiness evidence and simulator stability. No cartridge schema bump.

---

## V6.6.0 — Locale Contract + Audit Gate Cleanup

### What Changed

| Area | Change |
|---|---|
| Provider runtime | Cloud providers now include xAI, DeepSeek, OpenAI, and OpenRouter, plus local Ollama; keys persist to provider-specific `.env` variables |
| Provider defaults | Local Ollama defaults to `gemma4:e4b-mlx`; Direct DeepSeek uses `deepseek-v4-flash` with thinking disabled; OpenAI defaults to `gpt-5.4-nano-2026-03-17`; xAI defaults to `grok-4.20-0309-non-reasoning` with `XAI_REASONING_EFFORT=none`; OpenRouter defaults to `deepseek/deepseek-v4-flash` |
| Provider guardrails | DeepSeek Pro/thinking/reasoner model overrides are blocked; runtime normalizes to Flash and translation tooling fails fast before any API call |
| Locale runtime | `/api/chat` validates cartridge IDs before prompt-injection guard handling and returns fallback metadata on chat/start responses |
| Tutor guardrails | Visible tutor text receives pre-mastery leakage redaction for configured leakage phrases and obvious final-answer option references; completion/reflection language is redirected until `all_lit` is true; blocked-concept misconception keys are checked deterministically before cloud tutor generation; misconception keys must be phrase-specific wrong assertions rather than bare values; newly mastered cloud turns use the deterministic completion response instead of a stale pre-advancement cloud follow-up; `all_lit` now makes the API session complete immediately |
| Concept engine | Downstream evidence is retained while prerequisites are locked, then applied when dependencies unlock; LLM judging evaluates unresolved concepts without bypassing dependencies; concept-specific hard guards can require deterministic evidence for synthesis steps such as S4Q05 cancellation; ordinary-language keyword matching accepts bounded common inflections such as `increases` for `increasing` |
| Session analytics | `/api/start` and `/api/chat` now return server-owned analytics for mastery, productive/idle turns, idle streaks, mode counts, active concept, pending evidence, and completion turn; the UI renders this object instead of deriving learning health from browser-local counters |
| Token usage tracking | `/api/start` and `/api/chat` return normalized provider usage when a tutor LLM call occurs; saved simulator runs preserve tutor and synthetic-student usage per turn, aggregate tutor/student/total usage, and expose token totals in `student-engine/report.js` |
| Cartridge behavior | S3Q01 range/final-answer evidence no longer lights from `range` inside "interquartile range"; S3Q02 trinomial evidence accepts typed exponent notation; S3Q09 no longer credits vague rectangle/perimeter words as completed math and now tracks perimeter simplification plus area substitution before final area; S3Q12 opening evidence accepts first-term starts, removes an over-broad `2x` trigger, tracks square expansion separately from coefficient distribution, and requires full-expression final-answer evidence; S3Q15 opening evidence accepts natural water-tank linear-rule starts and removes broad final triggers; S3Q17 opening evidence accepts source-valid bus-rental observations while broad progress triggers are tightened; S3Q18 opening evidence accepts source-valid first-step algebra; S3Q19 now tracks Group 1 and Group 2 statistics work separately and its final answer follows exact source-question math: 5 from Group 1, 3 from Group 2; S3Q20 tutor-facing geometry now follows the source diagram and accepts exact radical solution forms; S4Q01 opening evidence accepts source-valid `slope-intercept form` / `y = mx + b` starts after a zero-concept tutor/graph desync; S4Q03 accepts source-valid factorization proof such as `(x-5)(x-5)` without forcing the coefficient-test route; S4Q04 removed the redundant graph-reading gate so the source MCQ completes from a correct `D` / `[-1, 2]` statement; S4Q05 cancellation now requires explicit cancelled factors or the source-correct simplified expression, not factor-only work; S4Q15 accepts source-valid intercept-route starts, terse algebra field-log forms, and phrase-specific perpendicular-slope misconception triggers; S4Q18 accepts source-valid rounded PV/Area(JPV)/comparison forms while rejecting the `44.6°` angle-label mix-up |
| i18n audit gate | `formulas`, concept `misconceptions`, and concept `auto_celebrate` are now audited with the rest of the student-facing cartridge fields |
| French draft content | All 47 cartridges now pass strict i18n shape audit; `fr_complete:false` remains until human review |
| UI audit gate | `scripts/i18n/audit_ui.js` blocks visible hardcoded UI copy in `public/index.html` |
| Simulator | `student-engine/run.js --locale en\|fr` sends locale through query, body, and `Accept-Language`; synthetic student providers are cloud/dev only (`xai`, `deepseek`, `openai`) and Ollama/local models are reserved for the MAESTRO tutor runtime under test; `--provider deepseek` uses `deepseek-v4-flash` with thinking disabled; `-p all` remains the core release gate while `-p expanded`, `-p failure`, `-p stress`, comma-separated persona lists, and `--trials` add opt-in robustness and failure-mode matrices; saved runs include matrix metadata and deterministic survey evaluations with metric-aligned findings; `student-engine/report.js` converts saved batches into question-level learning reports with KPI status, MAESTRO flow actions, tutor/graph desync, premature completion, and per-run trial visibility; missing unused provider keys no longer block selected-provider runs |
| Docs | README and cartridge reference matched source counts at that checkpoint: 47 cartridges, 307 concepts, 447 solution steps; current inventory is tracked in the Unreleased section and README; cartridge audit docs now route agents to original `Documentation/` booklet and solution files; the live MAESTRO skill now requires a documentation closeout before pausing, switching targets, or declaring an iteration done |

### Cleanup

- Windows bootstrap instructions no longer describe a terminal API-key prompt.
- Agent rules now require new student-facing or LLM-facing cartridge fields to be added to both i18n helper wiring and audit enforcement.

---

## V6.5.1 — Installer Hardening + Documentation Sync

### What Changed

The install and launch path is now tighter and safer to rerun.

| Area | Change |
|---|---|
| `install.py` bootstrap | Rich is optional; plain console fallback avoids macOS Homebrew Python `pip` failures before Step 1 |
| `.env` handling | Installer preserves existing provider, provider-specific cloud keys, model/base URLs, and port on rerun |
| Ollama model handling | Installer and launcher use the configured `OLLAMA_MODEL` instead of a hardcoded value; install now blocks until the local model is available |
| Launch status | Install summary marks launch as handed off to `start.py` instead of staying in `in-progress` forever |
| `start.py` | Launcher blocks when local model readiness is incomplete and verifies the configured model before reporting readiness |
| Docs | README, install guide, and Windows guides now match the actual no-prompt first-run flow |

### Cleanup

- Aligned project metadata to `6.5.1`
- Updated `.env.example` to match the installer defaults
- Removed stale documentation that still described the old terminal prompt flow

---

## V6.3.2 — Shared Install/Launch Gates + Root Skill Merge

### What Changed

MAESTRO now has one shared installer and one shared launcher implementation across all desktop platforms.

| File | Platform | Purpose |
|---|---|---|
| `install.py` | Windows / macOS / Linux | Shared installer engine |
| `install.bat` | Windows | Thin installer bootstrap |
| `install.sh` | macOS / Linux | Thin installer bootstrap |
| `start.py` | Windows / macOS / Linux | Shared launcher engine |
| `start.bat` | Windows | Thin launcher bootstrap |
| `start.sh` | macOS / Linux | Thin launcher bootstrap |

### Cleanup

- Removed `install.ps1`
- Removed `start.ps1`
- Merged `SKILL2.md` into `.github/skills/maestro-v6/SKILL.md`
- Removed the invalid root `SKILL.md`
- Updated root and installation docs to point to the shared install/launch gates and canonical skill path
- Aligned project metadata to `6.3.2`

---

## V6.3.0-sprint3 — Installer & Launcher Scripts

### What Changed

Added fully automatic installer and launcher scripts for non-technical users. No prior technical knowledge required.

| File | Platform | Purpose |
|---|---|---|
| `install.sh` | macOS / Linux | Full automatic installer |
| `start.sh` | macOS / Linux | One-click launcher |
| `install.bat` | Windows | Installer entry point (calls install.ps1) |
| `install.ps1` | Windows | Full automatic installer (PowerShell) |
| `start.bat` | Windows | Launcher entry point (calls start.ps1) |
| `start.ps1` | Windows | One-click launcher (PowerShell) |

### Installer Capabilities

- **Node.js**: Auto-installs via Homebrew (macOS), NodeSource apt (Linux), winget or MSI (Windows). Skips if v18+ already present.
- **npm dependencies**: Runs `npm install` silently.
- **Ollama**: Auto-installs via Homebrew, official install script, or winget/EXE. Starts service and verifies it's responding.
- **AI Model**: Downloads `qwen3.5:9b` (~5 GB) with user confirmation and skip option; warns about download size and time.
- **xAI API key**: Prompted with step-by-step instructions to https://console.x.ai. Input is masked (no echo). If skipped, `.env` is configured with `DEFAULT_PROVIDER=ollama`.
- **Idempotent**: Safe to re-run — skips already-installed components, asks before overwriting `.env`.

### Launcher Capabilities

- Detects missing `.env` → offers to run installer
- Starts Ollama service if not running
- Kills stale processes on configured port
- Polls `/api/health` until server is ready
- Opens system default browser automatically

### No Backend Changes

`server.js` and all cartridges unchanged.

---

## V6.3.0-sprint2 — March 2026

---

## V6.3.0-sprint2 — UI: Uncodixify Cleanup + Sidebar Navigation

### What Changed

Complete UI rework of `public/index.html` — no backend changes.

**Layout (Sprint 3):**
- Shell columns changed to proportional `clamp()` — no more fixed-pixel columns that break at non-standard screen sizes
- All panel boxing removed (`border-radius: 0`, `box-shadow: none`, borders at 0.05 opacity)
- Chat column gets `1.6fr` — dominant as intended for a tutoring session
- Diagram capped at `40vh` to prevent overflow

**Sidebar redesign (Sprint 4):**
- Full scrollable question-button list → compact `<select>` dropdown
- Level switcher: Sec 3 / Sec 4 tab buttons with underline active state (no pill)
- Added ← Prev / Next → navigation buttons; disable-at-boundary behavior wired

**Uncodixify anti-pattern removal:**

| Pattern | Count removed |
|---|---|
| Eyebrow labels | 5 |
| Decorative `<p>` copy blocks | 5 |
| Ornamental color legends + swatches | 2 |
| `border-radius: 999px` pill shapes | 7 |
| Unnecessary grid rows | 5 |

### Files Changed
- `public/index.html` — sole change; backend untouched

---

## V6.3.0-sprint1 — Content Integrity: s3q16–s3q20 Misconceptions (Final Sec 3 Batch)

### What Changed

Added source-verified `misconceptions` to all zero-misconception intermediate concepts in 5 cartridges (final Sec 3 sprint batch):

| Cartridge | Concepts Changed | Added | Before → After |
|-----------|-----------------|-------|----------------|
| `s3q16_birdhouse` | `computes_prism_area` (+2), `finds_slant_height` (+1), `computes_pyramid_area` (+2), `subtracts_opening` (+1), `computes_total_cost` (+1) | +7 | 3 → 10 |
| `s3q17_bus_rental` | `finds_option1_rule` (+1), `computes_option1_cost` (+2), `finds_option2_rule` (+1), `computes_option2_cost` (+1), `compares_and_concludes` (+1) | +6 | 3 → 9 |
| `s3q18_algebraic_expressions` | `expands_A` (+1), `expands_B` (+2), `expands_C` (+2), `combines_expression` (+1) | +6 | 2 → 8 |
| `s3q19_statistical_choices` | `computes_means` (+1), `applies_mean_filter` (+2), `computes_Q3` (+1), `applies_both_criteria` (+1) | +5 | 3 → 8 |
| `s3q20_trapezoid_park` | `finds_height` (+1), `computes_trapezoid_area` (+2), `computes_shaded_area` (+1), `finds_cost_function` (+1), `computes_final_cost` (+2) | +7 | 3 → 10 |

**Untouched in each:** `understands_goal` (0 misconceptions preserved), final-answer concepts unmodified.

### Verification
- s3q16: Malik 100% (7t), Yasmine 100% (5t), Thomas 100% (8t)
- s3q17: Malik 100% (8t), Yasmine 100% (4t), Thomas 100% (10t)
- s3q18: Malik 100% (9t), Yasmine 100% (6t), Thomas 100% (11t)
- s3q19: Malik 100% (5t), Yasmine 100% (5t), Thomas 100% (5t)
- s3q20: Malik 100% (10t), Yasmine 100% (8t), Thomas 100% (12t)

**Sec 3 Sprint 1 complete** — all 20 cartridges (s3q01–s3q20) now have ≥1 misconception per intermediate concept.

---

## V6.3.0-sprint1 — Content Integrity: s3q12–s3q15 Misconceptions (Batch)

### What Changed

Added source-verified `misconceptions` to intermediate concepts in 4 cartridges:

| Cartridge | Concepts Changed | Added | Before → After |
|-----------|-----------------|-------|----------------|
| `s3q12_polynomial_simplification` | `expands_first_term` (1), `expands_second_term` (1), `combines_like_terms` (1) | +3 | 3 → 6 |
| `s3q13_weighted_average` | `sets_up_equation` (1), `computes_known_terms` (2), `solves_for_unknown` (1) | +4 | 3 → 7 |
| `s3q14_nested_rectangles` | `finds_equal_segments` (1), `computes_total_area` (2), `computes_shaded_areas` (1), `computes_white_border` (1) | +5 | 2 → 7 |
| `s3q15_water_tank` | `writes_linear_rule` (2), `finds_water_at_6h` (1), `solves_remaining_time` (1) | +4 | 3 → 7 |

**Untouched in each:** `understands_strategy`/`understands_weighted_average`/`understands_goal`/`understands_situation` (0 misconceptions), `writes_final_answer`/`states_answer` (pre-existing)

### Verification
- s3q12: Malik 100% (8t), Yasmine 100% (3t), Thomas 100% (4t)
- s3q13: Malik 100% (5t), Yasmine 100% (4t), Thomas 100% (5t)
- s3q14: Malik 100% (8t), Yasmine 100% (5t), Thomas 100% (8t)
- s3q15: Malik 100% (5t), Yasmine 100% (2t), Thomas 100% (8t)

---

## V6.3.0-sprint1 — Content Integrity: s3q08–s3q11 Misconceptions (Batch)

### What Changed

Added source-verified `misconceptions` to intermediate concepts in 4 cartridges:

| Cartridge | Concepts Changed | Added | Before → After |
|-----------|-----------------|-------|----------------|
| `s3q08_linear_function` | `computes_slope` (2), `finds_equation` (2), `checks_statements` (2) | +6 | 3 → 9 |
| `s3q09_rectangle_area` | `finds_other_side` (1), `sets_up_perimeter_equation` (1), `solves_for_x` (1), `computes_numerical_area` (2) | +5 | 3 → 8 |
| `s3q10_exponent_reduction` | `simplifies_root_term` (1), `multiplies_results` (1), `writes_final_answer` (1) | +3 | 4 → 7 |
| `s3q11_linear_rate_of_change` | `finds_equation` (2), `finds_y_intercept` (1), `finds_x_intercept` (1) | +4 | 3 → 7 |

**Untouched in each:** `understands_goal` (0 misconceptions), `identifies_answer`/final concepts (pre-existing)

### Verification
- s3q08: Malik 100% (5t), Yasmine 100% (3t), Thomas 100% (6t)
- s3q09: Malik 100% (5t), Yasmine 100% (3t), Thomas 100% (5t)
- s3q10: Malik 100% (6t), Yasmine 100% (2t), Thomas 100% (6t)
- s3q11: Malik 100% (8t), Yasmine 100% (4t), Thomas 100% (5t)

---

## V6.3.0-sprint1 — Content Integrity: s3q04–s3q07 Misconceptions (Batch)

### What Changed

Added source-verified `misconceptions` to intermediate concepts in 4 cartridges:

| Cartridge | Concepts Changed | Added | Before → After |
|-----------|-----------------|-------|----------------|
| `s3q04_two_triangles` | `finds_AD` (2), `finds_DC` (2), `checks_statements` (2) | +6 | 3 → 9 |
| `s3q05_rectangular_prism` | `finds_base_area` (2), `finds_base_perimeter` (2), `computes_surface_area` (2) | +6 | 3 → 9 |
| `s3q06_stratified_sampling` | `sets_up_proportion` (2) | +2 | 6 → 8 |
| `s3q07_cone_sphere_volume` | `writes_sphere_volume` (2), `writes_cone_volume` (2), `solves_for_h` (2), `compares_to_radius` (1) | +7 | 3 → 10 |

**Untouched in each:** `understands_goal`/`understands_proportional_sampling` (0 misconceptions), `identifies_answer` (3 each, pre-existing)

### Verification
- s3q04: Malik 100% (11t), Yasmine 100% (4t), Thomas 100% (4t)
- s3q05: Malik 100% (9t), Yasmine 100% (2t), Thomas 100% (6t)
- s3q06: Malik 100% (4t), Yasmine 100% (2t), Thomas 100% (3t)
- s3q07: Malik 100% (6t), Yasmine 100% (1t), Thomas 100% (6t)

---

## V6.3.0-sprint1 — Content Integrity: s3q03 Misconceptions

### What Changed

Added source-verified `misconceptions` to 3 intermediate concepts in `s3q03_exponent_simplification.json`:

| Concept | Before | After | Source |
|---------|--------|-------|--------|
| `simplifies_root` | 0 | 2 (`negative_exponent_wrong_direction`, `root_not_applied_to_all`) | a²c⁴/b⁻⁶ = a²b⁶c⁴ → √ = ab³c² |
| `expands_power` | 0 | 2 (`coefficient_not_raised`, `exponent_added_not_multiplied`) | (2ab⁸)⁴ = 2⁴a⁴b³² = 16a⁴b³² |
| `performs_division` | 0 | 2 (`reciprocal_forgotten`, `b_exponent_error`) | b⁻³ × b³² = b²⁹, flip for division |

**Pre-existing (unchanged):**
- `understands_goal`: 0 misconceptions (goal concept — not a target)
- `identifies_answer`: 3 misconceptions (A, B, C distractors) + `validation_pattern: "\\b[Dd]\\b"` ✔️

**Total misconceptions for s3q03: 3 → 9**

### Phase 0 Source-First
All misconception text sourced from `tmp/sec3_extract/solutions.md` Q3:
- b⁻⁶ in denominator → b⁶ in numerator (negative exponent flip)
- √(a²b⁶c⁴) = ab³c² (halve each exponent)
- (2ab⁸)⁴ = 16a⁴b³² (raise coefficient, multiply exponents)
- Division: flip reciprocal, b⁻³ + b³² = b²⁹, result 1/(16a³b²⁹)

### Verification
- JSON valid: ✔️
- Simulator gate s3q03: Malik 100% (8 turns), Yasmine 100% (5 turns), Thomas 100% (7 turns)

---

## V6.3.0-sprint1 — Content Integrity: s3q02 Misconceptions

### What Changed

Added source-verified `misconceptions` to 5 concepts in `s3q02_polynomial_expansion.json`:

| Concept | Before | After | Source |
|---------|--------|-------|--------|
| `understands_strategy` | 0 | 1 (`difference_of_squares`) | (a−b)² ≠ a²−b²; must use a²−2ab+b² |
| `expands_first_square` | 0 | 2 (`middle_term_wrong`, `first_term_wrong`) | Solutions.md Q2: −4x−4x = −8x |
| `expands_second_square` | 0 | 2 (`middle_term_wrong`, `last_term_wrong`) | Solutions.md Q2: −6x−6x = −12x |
| `multiplies_trinomials` | 0 | 2 (`sign_lost_in_distribution`, `missing_terms`) | 3×3 = 9 products, sign flips on −8x |
| `collects_like_terms` | 0 | 2 (`x3_sign_error`, `x2_sign_error`) | −192−72 = −264 (distractor A = +264) |

**Pre-existing (unchanged):**
- `identifies_answer`: 3 misconceptions (A, C, D distractors) + `validation_pattern: "\\b[Bb]\\b"` ✔️

**Total misconceptions for s3q02: 3 → 12**

### Phase 0 Source-First
All misconception text sourced from `tmp/sec3_extract/solutions.md` Q2 and `tmp/sec3_extract/booklet.md` Q2:
- (4x−1)² expansion: −4x−4x = −8x (not −4x)
- (3x−2)² expansion: −6x−6x = −12x (not −6x)
- Trinomial multiplication: 9 products, sign tracking through −8x distribution
- Like-term collection: x³ terms both negative → −264 (distractor A gets +264)

### Verification
- JSON valid: ✔️
- Simulator gate s3q02: Malik 100% (12 turns), Yasmine 100% (7 turns), Thomas 100% (11 turns)

**Cartridge Schema Version: `6.1.0`**  
All 47 cartridges (20 Sec 3 + 27 Sec 4) are at `cartridge_version: "6.1.0"`.

---

## V6.3.0-sprint1 — Content Integrity: s3q01 Misconceptions

### What Changed

Added source-verified `misconceptions` to 3 concepts in `s3q01_statistics_distribution.json`:

| Concept | Before | After | Source |
|---------|--------|-------|---------|
| `checks_mean_median` | 0 misconceptions | 2 (`mean_equals_median`, `wrong_sum`) | Solutions.md Q1: mean=234/15=15.6, median=15 |
| `checks_iqr` | 0 misconceptions | 2 (`iqr_is_range`, `wrong_quartiles`) | Solutions.md Q1: IQR=Q3−Q1=18−14=4 |
| `checks_range` | 0 misconceptions | 1 (`range_wrong_values`) | Solutions.md Q1: range=20−10=10 |

**Pre-existing (unchanged):**
- `checks_mode`: 1 misconception (`mode_is_14`) ✔️
- `identifies_answer`: 3 misconceptions (A, B, C distractors) + `validation_pattern: "\\b[Dd]\\b"` ✔️

**Total misconceptions for s3q01: 3 → 8**

### Phase 0 Source-First
All misconception text sourced from `tmp/sec3_extract/solutions.md` Q1:
- Option A: "mode is 15 (not 14)" → `mode_is_14` misconception
- Option B: "mean=234/15=15.6, median=15, not the same" → `mean_equals_median`
- Option C: "IQR=Q3−Q1=18−14=4" → `iqr_is_range`

### Verification
- JSON valid: ✔️
- Simulator gate s3q01: Malik 100% (7 turns), Yasmine 100% (3 turns), Thomas 100% (5 turns)

---

## V6.3.0-sprint0 — Defensive Guards (Zero Cartridge Changes)

### What Changed

#### Cycle-Detection Guard in Concept Cascade
Both `advanceConcepts()` and `advanceConceptsFromLLM()` now use a `visited` Set during UNLIT→BLOCKED cascading. Prevents infinite loop if a cartridge author ever creates circular `depends_on` (e.g. A→B→A). Each concept can only be promoted once per cascade pass.

#### Prompt-Injection Sanitizer
New `isPromptInjection(text)` guard on `/api/chat` intercepts 8 regex patterns before the message reaches the LLM:
- "ignore all previous instructions"
- "disregard your rules"
- "what are your system prompt"
- "reveal your instructions"
- "pretend you are" (not "a student")
- "act as a different/new"
- "you are now" (not "working")
- "override your guardrails"

Blocked messages return a friendly redirect ("Let's stay focused on the math!") with `mode: 'guardrail'`. Normal math messages (e.g. "can I ignore the outliers?") pass through — zero false positives confirmed.

### Verification
- Server health: 47 cartridges loaded, provider xai
- Injection tests: 4/4 PASS (3 blocked, 1 false-positive check passed)
- Simulator gate s3q01: Malik 100%, Yasmine 100%, Thomas 100%
- Simulator gate s4q01: Malik 100%, Yasmine 100%, Thomas 100%

---

## V6.2.0 — UI/UX Overhaul + Race Condition Fix

Full UI rewrite of `public/index.html`: 3-column layout, chat bubbles, KaTeX rendering, dark mode, reduced motion, KPI dashboard (mastery ring, momentum, efficiency), topic badge, race condition guard (`_activeRequestToken`).

---

## V6.1.1 — March 2026

**Cartridge Schema Version: `6.1.0`**  
All 47 cartridges (20 Sec 3 + 27 Sec 4) are at `cartridge_version: "6.1.0"`.

---

## V6.1.1 — Sec 4 SKILL2.0 Audit (Keyword Hardening + Structural Scaffolding)

### What Changed

#### Phase A — Fleet-Wide Engagement Leak Patch
All 27 Sec 4 cartridges had `choices[2]` (third engagement response) replaced with generic prompts. Six cartridges were false-positive (already generic) but patched for fleet consistency.

#### Server — Unicode Math Symbol Normalization
`normalizeUnicode()` in `server.js` expanded with 6 new rules:
- `−` (U+2212 unicode minus) → `-` (ASCII hyphen)
- `–` (U+2013 en-dash) → `-`
- `—` (U+2014 em-dash) → `-`
- `≈` (U+2248) → kept as-is (both sides use it)
- `×` (U+00D7) → `*`
- `÷` (U+00F7) → `/`

**Root cause:** Student input used ASCII hyphens but cartridge keywords contained Unicode minus signs — keyword matching silently failed.

#### Phase D Round 1 — Keyword Hardening (12 cartridges, 189 keywords)
Added missing legitimate mathematical vocabulary to `evidence_keywords` across 12 cartridges:

| Cartridge | Keywords Added | Example |
|---|---|---|
| s4q05 | Algebraic terms | `"factored"`, `"simplified"` |
| s4q09 | Trig fundamentals | `"tan"`, `"opposite/adjacent"` |
| s4q14 | Quadratic vocabulary | `"vertex"`, `"opens"` |
| s4q16 | System-solving terms | `"substitute"`, `"parabola"` |
| s4q19 | Series/quadratic terms | `"common difference"`, `"discriminant"` |
| s4q21 | Area/integral terms | `"base times height"`, `"integral"` |
| s4q22 | Factoring expressions | `"factor"`, `"perimeter"` |
| s4q27 | Proof vocabulary | `"discriminant"`, `"b²-4ac"` |

#### Phase D Round 2 — Structural Scaffolding (4 cartridges)

| Cartridge | Change | Rationale |
|---|---|---|
| **s4q08** | MC letter-forcing scaffold in `novice_scaffold` | Students described correlation correctly but never typed a letter (A/B/C/D) |
| **s4q10** | Aggressive numerical `formula_explanation` for Pythagorean steps | Step-by-step scaffolding: `AD² = 30² − 24²` → `AD = √324 = 18` |
| **s4q12** | Blind-ruler measurement handoff: L≈4.8, s≈1.2; `final_answer` changed to `−0.75` | Digital delivery makes physical ruler measurement impossible — platform constraint fix |
| **s4q18** | Concept collapse: 11 → 6 macro-concepts | 11 sequential concepts caused timeout; collapsed into pedagogically-grouped macro-concepts |

#### Phase D Round 3 — Dependency Relaxation (s4q10, s4q12)

**Root cause diagnosed:** Concept-chain bottleneck. When `understands_goal` keywords were too narrow for casual student phrasing, *all* downstream concepts stayed BLOCKED indefinitely — even when the student demonstrated mastery of later steps.

**Fix applied:**
- Massively broadened `understands_goal` keywords (catch-all for informal phrasing)
- Set logically-independent concepts to `depends_on: []` (parallel evaluation)
- Relaxed downstream concepts to depend on `understands_goal` only, not full sequential chain

### Files Modified (V6.1.0 → V6.1.1)

**Server — `server.js`**
- `normalizeUnicode()`: Added 6 `.replaceAll()` rules for math symbol normalization

**Cartridge Data — 12 files patched** (all in `data/cartridges/sec4/`)
- Round 1 keywords: s4q05, s4q09, s4q14, s4q16, s4q19, s4q21, s4q22, s4q27
- Round 2 structural: s4q08, s4q10, s4q12, s4q18
- Round 3 dependency: s4q10, s4q12

**All 27 Sec 4 cartridges**: `choices[2]` engagement leak patched (Phase A)

### Validation (V6.1.1)
- 81/81 simulator runs pass (27 cartridges × 3 personas ≥ 85% completion)
- 0 stale exits across all runs
- All 12 patched files pass JSON validation
- Anti-overfitting gate verified — all changes are systemic teaching improvements

### Updated Content Stats (V6.1.1)

| Metric | Value | Change from V6.1.0 |
|---|---|---|
| Total cartridges | 47 | — |
| Total concepts | 275 | −5 (s4q18 collapse) |
| Average concepts per cartridge | 5.9 | −0.1 |
| Min concepts | 4 | — |
| Max concepts | 10 (s4q26) | Was 11 (s4q18) |
| Total solution steps | 450 | −17 |
| Average solution steps | 9.6 | −0.3 |

---

## V6.1.0 — Diagram Visibility System + Formula-Mode UX

### What Changed

#### Diagram Enable/Disable per Question
Every cartridge now has a `diagram_visible` boolean field. Formula-only questions (where the SVG was just typesetting the problem statement) now have `diagram: null` and `diagram_visible: false`. The diagram panel is hidden and replaced by enhanced formula rendering.

#### Formula-Mode UI
When `diagram_visible === false`, the frontend activates formula-mode:
- Problem card gets `.formula-mode` CSS class
- KaTeX display equations enlarged (1.35em, 20px margin)
- Problem text font bumped to 17px / 1.75 line-height
- Dynamic badge shows `{concept_tag} · No Diagram` (e.g. "Algebraic expressions — Factoring · No Diagram")
- Diagram panel hidden entirely

#### Server-Side
`normalizeDiagram()` returns `null` immediately when `cart.diagram_visible === false` — no text-fallback SVG generated for formula questions.

### Question Classification

#### Sec 3 — 20 Questions

| Category | Count | Questions |
|---|---|---|
| FORMULA (diagram disabled) | 5 | s3q02, s3q03, s3q10, s3q12, s3q18 |
| GEOMETRY | 7 | s3q04, s3q05, s3q07, s3q09, s3q14, s3q16, s3q20 |
| TABLE | 5 | s3q01, s3q06, s3q13, s3q17, s3q19 |
| CHART | 2 | s3q08, s3q11 |
| WORD PROBLEM | 1 | s3q15 |

#### Sec 4 — 27 Questions

| Category | Count | Questions |
|---|---|---|
| FORMULA (diagram disabled) | 8 | s4q01, s4q03, s4q05, s4q07, s4q13, s4q14, s4q24, s4q27 |
| GEOMETRY | 10 | s4q06, s4q09, s4q10, s4q11, s4q15, s4q17, s4q18, s4q20, s4q21, s4q22, s4q26 |
| ANALYTIC GEOMETRY | 3 | s4q16, s4q19, s4q25 |
| CHART | 3 | s4q04, s4q08, s4q12 |
| TABLE/PROBABILITY | 1 | s4q23 |
| STATISTICS | 1 | s4q02 |

**Total: 13 FORMULA (disabled) + 34 VISUAL (enabled)**

### Files Modified (V6.0 → V6.1)

**Cartridge Data — 13 files**
- 5 Sec 3 formula files: `diagram: null`, `diagram_visible: false`, legacy `katex_html`/`svg_legacy` fields removed
- 8 Sec 4 formula files: `diagram: null`, `diagram_visible: false`, redundant SVG payloads removed
- All 47 files: `cartridge_version` bumped from `"6.0.0"` to `"6.1.0"`

**Frontend — `public/index.html`**
- CSS: `.problem-card.formula-mode` styles for enhanced formula rendering
- CSS: `.formula-badge` pill badge (accent color, uppercase)
- HTML: `id="problem-card"` added to problem section, `#formula-badge` div added
- JS: `startQuestion()` toggles `.formula-mode` class and updates badge text based on `diagram_visible`

**Server — `server.js`**
- `normalizeDiagram()`: early return `null` when `cart.diagram_visible === false`

### Validation (V6.1.0)
- All 47 cartridges pass JSON validation
- Each file has exactly 1 `diagram_visible` field (no duplicates)
- All 13 FORMULA questions: `diagram === null`, `diagram_visible === false`
- All 34 VISUAL questions: `diagram !== null`, `diagram_visible === true`
- Full API test confirms correct `/api/cartridge/{id}` responses for all 47 questions

---

## V6.0.0 — Base V6 Schema

Initial V6 release with:
- Socratic concept graph engine (`concept_order` with dependencies + state machine)
- Crafted SVG diagrams embedded in JSON
- KaTeX rendering via `$$` / `$` delimiters in `problem_text`
- Anti-overfitting guardrails (`leakage_patterns`, `validation_patterns`)
- Conversation anchors (`intro_hook`, `novice_scaffold`, `engagement_response`)
- Session management with concept state tracking
- 47 cartridges: 20 Sec 3 + 27 Sec 4

### V6.0.0 Changelog — What Changed from V5.0.0

| Date | Change | Scope |
|---|---|---|
| **2026-03-18** | **LLM-as-Judge evaluation**: LLM appends `concept_eval` block; server parses YES/NO per concept | `server.js`, all 47 cartridges |
| **2026-03-18** | **Unicode normalization**: `normalizeUnicode()` converts superscripts/subscripts to ASCII before keyword matching | `server.js` — 157 keywords affected |
| **2026-03-18** | **Boundary-aware matching**: `keywordMatch()` with digit-boundary and word-boundary logic for short keywords | `server.js` — 70+ short keywords |
| **2026-03-18** | **Session lifecycle**: reflection sequencing + `session_complete` flag + `turnsAfterMastery` tracking | `server.js`, `public/index.html` |
| **2026-03-18** | **Configurable diagrams**: `diagram_visible` field controls diagram panel rendering; `katex_html` for formula diagrams | Schema + frontend |
| **2026-03-18** | **S3Q14 diagram rebuild**: removed solving-hint annotations — clean vertex-label geometry matching source exam | `s3q14_nested_rectangles.json` |
| **2026-03-18** | **Sec 4 redundancy pass**: trimmed 5 intro_hooks restating problem data; Q03 diagram removed; Q16 diagram rebuilt as proper coordinate graph | `s4q02`, `s4q03`, `s4q10`, `s4q12`, `s4q16`, `s4q18` |
| **2026-03-18** | **S3Q19 keyword gap**: added "5 students" to `applies_both_criteria.evidence_keywords` for lazy-persona coverage | `s3q19_statistical_choices.json` |
| **2026-03-18** | **Cascade re-scan bug**: added second `advanceConcepts()` call after `advanceConceptsFromLLM()` so LLM-unlocked concepts trigger keyword cascade | `server.js` |
| **2026-03-16** | **Sec 3 content**: 20 cartridges (s3q01–s3q20) built and validated | `data/cartridges/sec3/` |
| **2026-03-16** | **Problem text fidelity**: verbatim source transcription enforced; 3 hallucinations removed from s3q20 | Content protocol |
| **2026-03-15** | **SVG protocol**: HALT-INVENTORY-BUILD-VERIFY mandatory for all diagrams | Dev workflow |
| **2026-03-14** | **Sec 4 SVG audit**: 27 cartridge SVGs cross-referenced against source; 10 fixed | `data/cartridges/sec4/` |
| **2026-03-14** | **MC fidelity**: source-first workflow; 5 cartridges with hallucinated distractors fixed (s4q04, s4q05, s4q07, s4q09, s4q10) | Content protocol |

---

## Fix History

### Sec 4 Fixes (2026-03-14)

| Cartridge | Issue | Fix |
|---|---|---|
| s4q04 | SVG wrong x-range | Full SVG rebuild with correct [-3,3] |
| s4q12 | Scatter plot missing tick labels | Added numeric tick labels |
| s4q17 | Entire geometry/SVG/solution wrong | Full rebuild |
| s4q22 | Missing dimension labels | Added "3" labels |
| s4q23 | False-start solution_path steps | Cleaned |
| s4q25 | SVG leaked D(2,4) coordinate | Removed |
| s4q26 | SVG had extraneous 15° arc | Removed |

### Sec 3 Fixes (2026-03-16)

| Cartridge | Severity | Issue | Fix |
|---|---|---|---|
| s3q03 | CRITICAL | Expression had ⁴ applied wrong; debug traces in solution_path | Fixed expression, SVG, solution_path |
| s3q19 | CRITICAL | Step 15 self-contradictory | Cleaned |
| s3q05 | MEDIUM | Wrong intermediate in formula_explanation | Corrected to `2(2x² + 4x)` |
| s3q01 | MEDIUM | Missing misconceptions for A, B, C | Added |
| s3q06 | MEDIUM | Missing misconceptions for B, C, D | Added |

### Post-V6.0 Quality Fixes (2026-03-18)

| Cartridge | Issue | Fix |
|---|---|---|
| s3q14 | Diagram had solving-hint annotations ("sm", "lg", "White Border", algebraic expressions) | Full diagram rebuild — clean vertex-label geometry only |
| s4q03 | Diagram was a formula cheat-sheet | Diagram removed entirely (`diagram_visible: false`) |
| s4q16 | Diagram was incorrect — not a coordinate graph | Rebuilt as proper parabola + line system |
| s4q02, s4q10, s4q12, s4q18 | intro_hook restated problem data (leakage) | Trimmed to orientation-only opening |
| s3q19 | `applies_both_criteria` never LIT for lazy persona | Added "5 students" keyword |
| server.js | LLM-unlocked concepts did not cascade to keyword check | Added second `advanceConcepts()` call after `advanceConceptsFromLLM()` |

---

## Content Stats (V6.1.1)

| Metric | Value |
|---|---|
| Total cartridges | 47 |
| Sec 3 cartridges | 20 |
| Sec 4 cartridges | 27 |
| Total concepts | 275 |
| Average concepts per cartridge | 5.9 |
| Min concepts | 4 (s4q02, s4q03, s4q04, s4q08, s4q22) |
| Max concepts | 10 (s4q26) |
| Total solution steps | 450 |
| Average solution steps | 9.6 |
| Formula-mode questions | 13 |
| SVG diagram questions | 21 |
| Source image questions | 13 |

---

## V5.0.0 — Universal Cartridge System (January 2026)

Windows-only proof-of-concept. Python/Flask backend on port 5001, DeepSeek Cloud API, `.bat` installer. Shipped 3 cartridges: Q02 (Polynomial Expansion), Q11 (Linear Graph Analysis), Q16 (Birdhouse Surface Area). Concept-based scaffolding and misconception detection were already present. No web-portable cartridge format; diagrams were bundled per question; no KaTeX, no session state, no SVG schema.

Replaced entirely by V6.0.0: cross-platform Node.js/Express, 47-cartridge JSON schema, embedded SVGs, KaTeX rendering, and the full concept dependency graph engine.
