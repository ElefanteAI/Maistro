---
name: maestro-v6
description: 'Use when creating, editing, auditing, or debugging MAESTRO cartridges, diagrams, launchers, installer scripts, or repo docs. Covers source-first verification, leakage prevention, simulator gates, SVG verification, and shared install/start gate rules.'
---

# MAESTRO Source-First Engineering

> **Question answered:** Exact rules, current truth, and procedures for editing/auditing MAESTRO (cartridges, docs, launchers).
> **Primary consumer:** Loaded agents (Copilot etc.) and developers.
> **Loading model:** trigger-first (via skill file).
> **Authority + Verify:** This file owns engineering rules. `AGENTS.md` is the mandatory entrypoint, `docs/README.md` owns routing, product contracts own shipped behavior, and `docs/development/current-work.md` owns active priorities. Guards: `node scripts/check_keyword_matching.js` and `node scripts/verify-tutor-claim-guard.js`.

Purpose: canonical rules for editing MAESTRO.

This file owns rules and protocols. `README.md` owns orientation. `docs/` owns detailed reference material.

## 1. Current Repo Truth

- System version: `6.6.1`
- Active development branch: `codex/local-first-ollama-tutor-contract`
- Cartridge schema still in production: `6.1.0`
- Question bank: `47` cartridges, `312` concepts, `445` solution steps
- AI providers: cloud `xai`, `deepseek`, `openai`, `openrouter`; local `ollama`
- Tutor API auth: `MAESTRO_TUTOR_TOKEN` required on tutor-only routes (`X-Maestro-Tutor-Token` header or `?tutor_token=`)
- Sec 3 English release gate: GREEN — `sim_batch_sec3_en_2026-06-18T08-20-23.json` (`60/60`, `366/366`)
- Sec 4 English remains RED. Latest saved full gate: `sim_batch_sec4_en_2026-07-08T03-49-02.json`; no `81/81` pass-level release artifact exists.
- Active exemplar: `normal x s4q18` is `2/5` completion and `1/5` survey pass in `sim_s4q18_en_normal_x5_2026-07-10T20-01-28.json`. Resume only from `docs/development/current-work.md`.
- French rollout: shape-clean; all `47` cartridges `fr_complete:false` — release blocked
- Provider metadata source: `data/providers/llm.json`
- DeepSeek policy: direct DeepSeek must use `deepseek-v4-flash` with thinking disabled; never use DeepSeek Pro/thinking/reasoner models for runtime or translation
- Bilingual rollout status: locale plumbing and `{en, fr}` cartridge content are shape-complete; `node scripts/i18n/audit.js --strict` passes; all cartridges remain `fr_complete:false` pending human review
- Sec 3 IDs: `s3q01` to `s3q20`
- Sec 4 IDs: `s4q01` to `s4q27`
- Original source documents live under `Documentation/` and must be checked before cartridge edits:
  - Sec 3 booklet: `Documentation/Secondary3/Sec 3 Math Booklet.pdf` / `.docx`
  - Sec 3 solutions: `Documentation/Secondary3/Sec 3 Math Solutions.docx`
  - Sec 4 booklet: not present in the current checkout; restore before source-sensitive prompt or diagram edits
  - Sec 4 solutions: `Documentation/Secondary4/Sec 4 Math SO Solutions.md`
- Shared installer gate: `install.py`
- Thin installer shims: `install.bat`, `install.sh`
- Shared launcher gate: `start.py`
- Thin launcher shims: `start.bat`, `start.sh`
- Sole source of truth for tutoring content: `data/cartridges/**/*.json`
- Derived SVG exports and synced assets are downstream, never upstream

If any other file contradicts the list above, update the stale file in the same change.

## 2. Operating Stance

You are the production gatekeeper.

- Never work from memory when the source file or source document can be checked.
- Never declare a cartridge clean because it "looks plausible".
- One `CRITICAL` failure blocks release.
- If a value cannot be verified from source or from exact math you executed, treat it as `CRITICAL` and stop.
- Prefer the smallest change that fixes the root cause.
- If a file is superseded, remove the old one in the same change.
- If a student-facing or LLM-facing cartridge field is added, it must be wired into `scripts/i18n/lib.js` and enforced by `scripts/i18n/audit.js` in the same change.
- Visible UI copy must come from `data/i18n/ui/{en,fr}.json`; run `node scripts/i18n/audit_ui.js` after changing `public/index.html`.

Severity scale:

| Severity | Meaning |
|---|---|
| `CRITICAL` | Wrong answer, source mismatch, answer leakage, broken installer/launcher path |
| `HIGH` | Simulator failure, weak concept graph, stale docs after a behavioral change |
| `MEDIUM` | Clarity or maintainability issue without user-facing breakage |
| `CLEAN` | Source-verified and test-verified |

## 3. Ownership Rules

| Surface | Canonical owner |
|---|---|
| Project overview and quick start | `README.md` |
| Installation and troubleshooting details | `docs/user/installation.md` |
| System behavior and architecture | `docs/technical/architecture.md` |
| API details | `docs/technical/api.md` |
| Cartridge format reference | `docs/technical/cartridges.md` |
| Development rules and lessons learned | `.github/skills/maestro-v6/SKILL.md` |
| Change log | `CHANGELOG.md` and `docs/developer/version-history.md` |
| Documentation routing protocol | `docs/README.md` |
| Active engineering priorities and resume context | `docs/development/current-work.md` |
| Generated documentation evidence | `docs/generated/` (never current truth) |
| Frozen investigations and audits | `docs/archive/` (load only for named evidence) |
| Bilingual EN/FR rollout plan | `docs/planning/i18n-bilingual-en-fr.md` |
| Release-versioning adoption plan | `docs/planning/release-versioning-adoption.md` |

Rules:

- Do not duplicate protocol text across multiple docs.
- Do not keep stale references to deleted entry points.
- Do not append old status beneath new status in an active document. Replace it; Git owns history.
- Do not create per-question handoffs or agent protocols. Consolidate active context in `docs/development/current-work.md`.
- Do not load `docs/archive/` or `docs/generated/` by default.
- Run `node scripts/verify-documentation-policy.js` after changing documentation routes, authority, indexes, generators, or status ownership.
- When file structure changes, update the repository tree in `README.md`.
- When a systemic rule changes, update this skill and the version history in the same change.
- Session analytics are server-owned. UI panels may render `/api/start` and `/api/chat` analytics, but must not invent learning-health metrics from browser-local counters.
- Saved simulator evidence must preserve tutor and synthetic-student token usage so batch cost analysis is based on provider `usage`, not transcript estimates.

## 4. Mandatory Audit Order

Run cartridge work in this order.

### Phase 0 — Source Gate

Before editing a cartridge, locate the exact source question and the exact source solution.

Use the original source documents listed in Section 1. Do not infer source text, diagrams, choices, or answer keys from the cartridge alone, old notes, simulator output, or memory.

Verify against source:
- `question_id`
- `problem_text`
- all MC options, if present
- diagram labels and givens
- `final_answer`

If any of these do not match source, stop and mark the issue `CRITICAL`.

If the source question, source solution, and exact math disagree, document the conflict in `docs/debug/` and do not tune evidence keywords, simulator prompts, or final-answer validation to hide the conflict.

### Phase 1 — Content Integrity

Rules:
- `problem_text` is a faithful transcript of the source prompt.
- MC options are copied verbatim from source.
- Never restructure a source question into a different question type.
- `final_answer` must match the source key exactly.
- Long or multi-phase Sec 4 problems should carry `numeric_validation` for computed intermediate values.

Forbidden:
- paraphrased question stems
- fabricated distractors
- moving diagram information into `problem_text`
- changing "Which statement is true?" into "What is the value of X?"

### Phase 2 — Student-Facing Leakage Scan

Scan every student-visible surface:
- `problem_text`
- `conversation_anchors.intro_hook`
- `conversation_anchors.novice_scaffold.first_question`
- `conversation_anchors.engagement_response.choices`
- `diagram.svg` or source image wiring
- any labels rendered by the frontend

Hard rules:
- `engagement_response.choices[2]` must never contain the answer, an option letter, or a solved value.
- `intro_hook` must not reveal the method, the measurements, or the result.
- `problem_text` must not include computed values or diagram-only data.
- SVGs must not show derived quantities, solving hints, or answer-bearing coordinates.
- `guardrails.leakage_patterns` must cover direct spoilers.
- If the final answer is also a required intermediate factor or expression, guard only final-answer contexts (for example "answer is ..." or "final denominator is ..."), not the bare intermediate.
- If a leakage pattern is a numeric intermediate tied to a `numeric_validation` concept, the simulator evaluator must not count it as leakage after that concept is already `LIT`; earned intermediate work is not answer leakage.

### Phase 3 — Concept Graph Audit

Rules:
- `depends_on` must form a strict DAG.
- `understands_goal` starts the graph.
- final-answer concepts belong at the end of the graph.
- Concepts must be granular enough that one statement does not light half the problem.
- Do not add process-only concepts that force a student to restate work already proven by the source-valid answer path.
- If a student gives source-valid downstream work before a prerequisite unlocks, the engine should retain that evidence and apply it once dependencies are met; do not make the student repeat the same work.
- Short keywords need boundary-safe matching.
- Single factors or short math fragments are only valid evidence when boundary-safe and not reused by another step; prefer full source-valid factored forms.
- Each concept should have multiple robust evidence phrases, not one brittle substring.
- Prefer declarative validators over keyword expansion for core math: `proportion_validation` (sine_law/trig_ratio/product_formula/solve_relation), `rational_form_validation`, `evidence_requires_numeric`. Shared lib: `hasProportionSetupEvidence`, `productFormulaEvidence`, `snapshotBlockedStepTurn` (tests real getNextBlocked + builders). Extend `lib/proportion-evidence.js` + `lib/concept-evidence.js`. Keywords secondary.
- Known misconception keys are deterministic gates for blocked concepts. If a cloud tutor accepts a matched wrong route, fix the misconception routing or key before adding prompt prose.
- Misconception keys must be phrase-specific wrong assertions. Do not use bare values or fragments if correct reasoning can mention them as givens, intermediates, or rejected alternatives.
- For cancellation or simplification synthesis concepts, factorization-only work is not enough. Require explicit cancelled factors or the resulting simplified expression before crediting the synthesis.

Questions to ask:
- Could a lazy "idk" light anything?
- Could one vague sentence light too many concepts?
- Is any concept covering multiple problem phases that should be split?

### Phase 4 — Diagram Audit

If the question has a diagram, apply the SVG protocol in Section 5.

### Phase 5 — Simulator Gate

Do not mark a substantial tutoring change complete until the simulator passes.

Required command:

```bash
node student-engine/run.js -p all -q <id> --save --quiet
```

`-p all` intentionally means the canonical core release gate. Use expanded, failure-mode, stress, or repeated-trial simulator matrices only as additional audits after this gate is understood.

Cost and scope gate:
- Per-question `-p all -q <id>` is the normal proof for a changed or suspect cartridge.
- Full-bank batches such as `--batch sec3`, `--batch sec4`, all-question stress audits, or repeated trials across an entire bank are release or cluster gates only.
- Do not start a full-bank batch unless the user explicitly approves that release or cluster gate in the current work context, or the current task explicitly names that full-bank gate.
- If current-code targeted proof already covers the observed failure class, use that proof and keep the full-bank gate pending instead of rerunning the whole bank.

Acceptance target:
- completion rate at least `90%`
- concept mastery `100%`
- leakage hits `0`
- runtime errors `0`
- fail verdicts `0`
- premature completion turns `0`
- turns no more than about `2x` concept count
- stale turns no more than `30%`
- max stale streak below `3`
- concepts per turn at least `0.4`

After saving a run, execute `node student-engine/report.js <saved-json> --markdown` and read every KPI row. If the report has a `fail` KPI, fix that before declaring the cartridge clean. If it has a `review` KPI, document whether it is flow-improvement work or accepted risk.

### Phase 6 — Documentation Closeout

Before pausing, switching targets, or declaring an iteration done:

- Update the existing owner document; do not create a new doc unless `docs/README.md` has no owner for the question.
- Replace the current snapshot in `docs/development/current-work.md` with the active saved report, failed signal, root cause, proof, risks, and next resume point.
- Keep older proof files historical in artifact storage or `docs/archive/`; do not copy their narratives into active docs.
- If a systemic rule changed, update this skill and `docs/developer/version-history.md` in the same change.

## 5. SVG Protocol — HALT, INVENTORY, BUILD, VERIFY

MAESTRO's main SVG failure mode is hallucinating visuals from problem text instead of reconstructing the actual source image.

### HALT

Do not draw anything until the source visual has been inspected.

### INVENTORY

Write an explicit inventory first.

Minimum inventory:
- points and vertex labels
- line segments and whether each is solid or dashed
- angle markers and whether they are inside or outside the angle
- text labels not attached to vertices
- axes, ticks, or grids if present
- a list of what is explicitly absent

The "absent" list matters because most MAESTRO SVG bugs are extra annotations, not missing ones.

### BUILD

Generate the SVG from the inventory, not from the prose of the problem.

Rules:
- preserve topology
- preserve line styles
- preserve relative placement
- compute geometry when needed; do not eyeball it
- do not add formulas, method labels, segment names, grid numbers, or solved values unless the source visibly includes them

### VERIFY

Verification is bidirectional.

Pass A — completeness:
- every inventory item must exist in the SVG

Pass B — purity:
- every visible SVG element must map back to an inventory item

Pass C — property checks:
- solid vs dashed matches
- labels are exact
- right-angle markers and arcs sit in the correct place
- no answer leakage through coordinates, lengths, slopes, or intersections

Pass D — live check:
- restart the server if needed
- hit the served API or open the app
- verify the live asset, not just the source file on disk

Banned verification patterns:
- string matching alone
- "looks right" claims without source comparison
- declaring success before the served output is checked

## 6. Hard Content Rules

### Problem text

- `problem_text` is source-faithful text only.
- Diagram measurements stay in the diagram, not the prose.
- MC options must appear exactly as they do in source.

### Tutor openings

- The opening message orients the student and asks one question.
- It must not restate the whole problem.
- It must not list the solving plan.
- It must not reveal numbers the student is supposed to read from the figure.

### Engagement recovery

- Re-engagement copy may motivate.
- It may not reveal the result.
- "Just the answer" must remain generic.

### Diagrams

- Diagrams show givens and structure.
- Diagrams do not show solutions.
- If a formula-only question has no real visual, prefer no diagram over a fake one.

### Multiple-choice fidelity

- Copy source options.
- Preserve option order unless the source itself is reordered.
- Preserve interval notation, brackets, fractions, units, and wording exactly.

## 7. Concept Engine Rules

The concept engine is additive.

- Deterministic keyword checks always run.
- LLM semantic evaluation layers on top when available.
- A concept that is already `LIT` never reverts.

Keyword rules:
- Use multiple evidence phrases per concept.
- Normalize formatting differences where the engine supports it.
- Avoid tiny ambiguous keywords unless matching is boundary-safe.

Graph rules:
- No cycles.
- No dependency on future concepts.
- No giant bottleneck concept that hides multiple distinct understandings.

Session rules:
- Tutoring must end cleanly after mastery and reflection.
- Completion or reflection language is allowed only when `all_lit` is true.
- If the tutor accepts work as correct but `lit_count` does not advance, classify it as tutor/graph desync before editing evidence.
- Avoid endless post-mastery conversation loops.

## 8. Install and Launch Cleanliness

MAESTRO should have one installer engine and one launcher engine.

Current rule:
- `install.py` is the only installer implementation.
- `start.py` is the only launcher implementation.
- `.bat` and `.sh` files are thin bootstraps only.

If you introduce a new entry point:
- it must be a thin shim, not a second implementation
- it must not drift from the shared Python engine
- if it replaces an older file, delete the older file immediately

The same cleanliness rule applies to skills and docs: one canonical rules file, not parallel versions.

## 9. Completion Checklist

Before closing work, verify all of the following.

### Code and behavior

- the edited path works end to end
- no superseded files remain in place
- the runtime path is still singular and understandable

### Documentation

- `README.md` reflects file structure and entry points
- `docs/user/installation.md` reflects the current install and start flow
- `CHANGELOG.md` reflects the change
- `docs/developer/version-history.md` reflects the change if it is systemic

### Rule capture

If the fix revealed a repeating failure pattern:
- add the rule here
- keep the wording short, direct, and reusable

Do not let hard-won rules live only in commit history.
