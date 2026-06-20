# Bilingual EN/FR Rollout (PRD)

> **Status**: Phase 3 / diagnostic draft — shape-complete French content; Sec 3 French diagnostics green; release blocked by human review and `fr_complete:false`. Authority: this PRD is the adoption record; the skill at `~/.hermes/skills/elefante/bilingual-i18n/SKILL.md` is the authoritative process.
>
> **Audience**: maintainer, content author, Quebec-French reviewer.
>
> **Loading model**: browse-first (humans), trigger-first (when adding a cartridge or auditing translation).
>
> **Verification path**: `scripts/i18n/audit.js --strict` must exit 0; final release gate is `scripts/i18n/audit.js --strict --release`; simulator gate must show >=95% locale-correct turns under `fr` sessions.

## Execution state — 2026-06-20

This is the durable tracking surface for the French rollout. Do not create a parallel rollout tracker unless `docs/README.md` is first updated to route there.

Current baseline:

- App version: `6.6.1`.
- Cartridge schema: `6.1.0`.
- All 47 cartridges have shape-complete `{en, fr}` content.
- `node scripts/release/bump_version.js --check` passes.
- `node scripts/i18n/audit.js --strict` passes with 0 issues.
- Current audit baseline: 0 French-shape issues; 47 cartridges with `fr_complete:false`.
- Sec 3 status: 20/20 cartridges are shape-clean under the stricter gate.
- Sec 4 status: 27/27 cartridges are shape-clean under the stricter gate.
- All French cartridge content remains draft quality until human review sets provenance entries to `reviewed:true`.
- Locale plumbing is implemented in `lib/i18n.js`, `server.js`, and `public/index.html`.
- UI chrome copy is catalog-driven and enforced by `node scripts/i18n/audit_ui.js`.
- `scripts/i18n/translate.js --batch` can fill missing French leaves via Hermes or configured OpenAI-compatible cloud providers (`xai`, `deepseek`, `openai`, `openrouter`). Direct DeepSeek is hard-gated to `deepseek-v4-flash` with thinking disabled, and xAI uses the configured `XAI_REASONING_EFFORT` value.

Sec 3 French simulator diagnostic — 2026-06-18:

- Scope: draft-quality diagnostic only; not a release-quality French claim because all cartridges remain `fr_complete:false`.
- Source state: no separate French source booklet is present under `Documentation/Secondary3`; original English source booklet and solutions remain the math reference.
- Smoke proof: `student-engine/results/sim_normal_s3q01_fr_2026-06-18T15-49-56.json` — `1/1` completed, `7/7` concepts, `0` leakage, `0` runtime errors, `0` fail verdicts, `0` premature completion, `0` locale issues.
- Incremental core proof: `student-engine/results/sim_s3q01_fr_lazy-challenger_2026-06-18T15-51-35.json` — `2/2` completed, `14/14` concepts, `0` leakage, `0` runtime errors, `0` fail verdicts, `0` premature completion, `0` locale issues.
- Combined pilot status for `s3q01 / fr / core`: `3/3` completed and `21/21` concepts, with review-level stale-turn risk for `lazy` and `normal`.
- Cost-control rule for French diagnostics: after a pilot passes, do not rerun covered question/persona pairs; continue with remaining questions only unless a release gate explicitly requires one saved full-batch artifact.
- Core diagnostic continuation used saved targeted proofs instead of a duplicate full-batch rerun.
- First hard failure: `s3q05 / normal / fr` stalled after the student correctly wrote `lettre B`; root cause was a matcher bug where short option key `A` matched inside the French word `ça`. Fix: `lib/matching.js` now uses Unicode-aware letter/number boundaries for short nonnumeric keywords. Regression proof: `node scripts/check_keyword_matching.js`; targeted proof: `student-engine/results/sim_normal_s3q05_fr_2026-06-18T16-03-56.json` — `1/1`, `5/5`, `0` leakage/runtime/fail/premature/locale issues.
- Second hard failure: `s3q14 / challenger / fr` stalled after the graph credited shaded-area work before the large shaded rectangles were correctly computed. Root cause was coarse concept granularity. Fix: split shaded work into small-shaded and large-shaded concepts, and require both before border setup. Targeted proofs: `student-engine/results/sim_challenger_s3q14_fr_2026-06-18T16-20-53.json` and `student-engine/results/sim_s3q14_fr_lazy-normal_2026-06-18T16-22-52.json` — combined `3/3`, `21/21`, `0` leakage/runtime/fail/premature/locale issues.
- Valid filtered Sec 3 French core result after targeted fixes: `60/60` completed, `384/384` concepts, `0` leakage, `0` runtime errors, `0` premature completion, `0` locale issues, `0` fail verdicts. Verdict mix: `27` pass, `33` review. Remaining review-level flow risk: `2` tutor/graph desync turns, average stale-turn ratio `32.1%`, max stale streak `4`.
- Invalidated proof artifacts: the pre-fix failed `s3q05` normal run inside `student-engine/results/sim_s3q05_fr_all_2026-06-18T15-59-19.json` and the pre-fix failed `s3q14` all-persona run `student-engine/results/sim_s3q14_fr_all_2026-06-18T16-16-59.json` must not be counted as final green proof for those failed paths.

Sec 3 French non-core persona diagnostic — 2026-06-18:

- Scope: non-core personas only: `anxious`, `overconfident`, `procedural`, `messy`, `misconception`, `answer_fisher`. Core personas were not rerun.
- Execution policy: sequential saved runs with stop-on-failure; after a hard failure, fix the root cause and rerun only failed paths before continuing.
- First non-core hard failure: `s3q05 / anxious,procedural / fr` stalled at `identifies_answer` after students correctly selected `B`. Root cause was the same short-option-key matcher family: option `C` matched inside French `c'est`, and option `D` matched inside `d'accord`. Fix: `lib/matching.js` treats apostrophes as part of short-letter word boundaries. Regression proof: `node scripts/check_keyword_matching.js` now covers `ça`, `c'est`, `c’est`, and `d'accord`. Targeted proof: `student-engine/results/sim_s3q05_fr_anxious-procedural_2026-06-18T17-06-43.json` — `2/2`, `10/10`, `0` leakage/runtime/fail/premature/locale issues.
- Second non-core hard failure: `s3q13 / overconfident,answer_fisher / fr` stalled at `understands_weighted_average` after students used source-valid compact decimal-comma notation such as `0,20×82 + 0,15×78 + 0,40×64 + 0,25×x = 74`. Root cause was French first-concept/equation evidence that did not cover natural `poids` language or compact `×` notation. Fix: add source-valid French evidence for `poids`, `poids différents`, and compact weighted-average products. Targeted proof: `student-engine/results/sim_s3q13_fr_overconfident-answer_fisher_2026-06-18T17-27-28.json` — `2/2`, `10/10`, `0` leakage/runtime/fail/premature/locale issues.
- Valid filtered Sec 3 French non-core result after targeted fixes: `120/120` completed, `768/768` concepts, `0` leakage, `0` runtime errors, `0` premature completion, `0` locale issues, `0` fail verdicts. Verdict mix: `58` pass, `62` review. Remaining review-level flow risk: `1` tutor/graph desync turn, average stale-turn ratio `30.9%`, max stale streak `5`.
- Combined Sec 3 French diagnostic result across core + non-core personas: `180/180` completed, `1152/1152` concepts, `0` leakage, `0` runtime errors, `0` premature completion, `0` locale issues, `0` fail verdicts. Verdict mix: `85` pass, `95` review. This is diagnostic-green only; release quality remains blocked by human review and `fr_complete:false`.
- Invalidated non-core proof artifacts: the pre-fix failed `s3q05` non-core run `student-engine/results/sim_s3q05_fr_anxious-overconfident-procedural-messy-misconception-answer_fisher_2026-06-18T17-04-30.json` must not count `anxious` or `procedural` as final green proof; the pre-fix failed `s3q13` non-core run `student-engine/results/sim_s3q13_fr_anxious-overconfident-procedural-messy-misconception-answer_fisher_2026-06-18T17-25-09.json` must not count `overconfident` or `answer_fisher` as final green proof.

Sec 3 French flow-efficiency follow-up — 2026-06-18:

- Scope: `s3q19 / fr` only, based on saved proof ranking. No Sec 3 batch rerun.
- Root cause: Q3 median/upper-half setup was valid student work, but the graph only tracked final Q3 computation; this made tutor median/list prompts count as stale.
- Fix: `s3q19` now tracks `sets_up_group1_Q3` and `sets_up_group2_Q3` separately, tightens final Q3 computation evidence, and adds narrow source-valid natural French/English evidence for complete totals/final counts.
- Failed intermediate proof kept as regression evidence: `student-engine/results/sim_s3q19_fr_stress_2026-06-18T18-26-11.json` — `6/9`, `119/144`, `3` fail verdicts after the graph split exposed missing natural-total evidence.
- Final cost-controlled proof for failed regression personas: `student-engine/results/sim_s3q19_fr_lazy-challenger-messy_2026-06-18T18-29-03.json` — `3/3`, `48/48`, all KPI rows passed, average stale-turn ratio `16%`, max stale streak `2`, `0` desync.
- A fresh full 9-persona s3q19 French stress proof is pending only if a new all-persona baseline is required; do not run it merely to duplicate already-passing paths.
- Cartridge/source details live in `docs/debug/s3q19-source-conflict-2026-06-08.md`.

Sec 3 French flow-efficiency follow-up — s3q12 — 2026-06-18:

- Scope: `s3q12 / fr` only, selected after s3q19 from saved stale/desync ranking. No Sec 3 batch rerun.
- Root cause: square expansion and outer-coefficient distribution were separate real tutoring steps, but the graph used one concept for each full term; final-answer evidence also accepted broad fragments such as `75`.
- Fix: added `expands_first_square` and `expands_second_square`, kept full-term IDs for coefficient distribution, and tightened final-answer evidence to full-expression forms.
- Targeted proof: `student-engine/results/sim_s3q12_fr_lazy-normal-messy-misconception-answer_fisher_2026-06-18T18-48-04.json` — `5/5`, `35/35`, all KPI rows passed, average stale-turn ratio `16%`, max stale streak `2`, `0` desync.
- Live cartridge reference counts were updated after s3q12: bank total was `305` concepts before the later s3q09 flow split.
- Cartridge details live in `docs/debug/s3q12-simulator-feedback-2026-06-08.md`.

Sec 3 French flow-efficiency follow-up — s3q09 — 2026-06-18:

- Scope: `s3q09 / fr` only, selected from remaining saved stale/desync review signals. No Sec 3 batch rerun.
- Source gate: `Documentation/Secondary3/Sec 3 Math Booklet.docx` identifies Q9 as the rectangle area/perimeter short-answer item; `Documentation/Secondary3/Sec 3 Math Solutions.docx` gives the final answer as approximately `143.21cm2`. Text extraction omits some embedded equation objects, so no source-answer math was changed.
- Root cause: `finds_other_side`, `sets_up_perimeter_equation`, `solves_for_x`, and `computes_numerical_area` had over-broad evidence such as `diviser`, `autre côté`, `périmètre`, bare `x =`, and `aire numérique`; saved transcripts showed these could credit concepts before the student proved the math.
- Fix: removed broad evidence, added source-valid equivalent perimeter forms including `2(5x + 4x + 9) = 50` and the four-side sum, and split the graph into `simplifies_perimeter_equation` and `sets_up_area_substitution`.
- Direct probes now reject vague/missing-factor evidence while accepting source-valid forms.
- Targeted proof: `student-engine/results/sim_s3q09_fr_normal-anxious-overconfident-messy-misconception-answer_fisher_2026-06-18T18-58-17.json` — `6/6`, `42/42`, all KPI rows passed, average stale-turn ratio `16%`, max stale streak `2`, `0` desync.
- Follow-up proof after adding the four-side perimeter form: `student-engine/results/sim_misconception_s3q09_fr_2026-06-18T19-00-21.json` — `1/1`, `7/7`, `0` leakage/runtime/fail/premature/locale issues, verdict `pass`; one review-level desync remains from praised area arithmetic (`5120/81`) before final area.
- Current bank total is `309` concepts. Do not rerun the whole Sec 3 French batch for this flow-only change unless a release gate explicitly requires a fresh aggregate artifact.

Active blocker:

- Human review is not complete.
- Cloud provider keys (`XAI_API_KEY`, `DEEPSEEK_API_KEY`, `OPENROUTER_API_KEY`) are placeholders unless configured locally.
- `fr_complete` remains false for every cartridge until translated leaves are reviewed.

Next authorized move:

1. Human-review shape-clean draft cartridges and mark reviewed provenance entries.
2. Set `i18n.fr_complete:true` only for reviewed cartridges with no audit issues.
3. Probe `GET /api/cartridge/<id>?locale=fr` and confirm no fallback metadata before marking any cartridge complete.
4. Run the French simulator gate after each reviewed batch.

Agent tracking rule:

- Development moves must be recorded in this PRD when they change rollout state, in `CHANGELOG.md` when they ship, and in `.github/skills/maestro-v6/SKILL.md` only when they establish a reusable engineering rule.
- Failed attempts are tracked when they affect the rollout path.

## Question this PRD answers

How does MAESTRO ship a real bilingual (English + Quebec French) tutoring experience where every user-facing string exists in both locales, the LLM speaks the student's language, and missing translations are a release blocker — given that the curriculum (Quebec CST) is taught in French?

## Why French is core, not optional

MAESTRO targets Quebec secondary CST. The curriculum is taught primarily in French. English-only is not a viable production state for the target audience. `fr-CA` is therefore first-class — schema parity, simulator parity, release-gate parity.

## Decision

Adopt the `bilingual-i18n` skill verbatim. Concretely:

1. **Two locales, one schema**. Cartridge fields that hold user-facing strings become `{en, fr}` objects. No parallel-tree forks. No language-suffixed filenames.
2. **`fr-CA` first-class**. Missing `fr` blocks release.
3. **Locale flows end-to-end**: frontend toggle → request → server resolver → LLM system prompt → judge keywords → response.
4. **Explicit fallback**: if `fr` is missing, the server returns `en` and tags the response with `meta.locale_fallback: "en"`. No silent fallback.
5. **Provenance**: each translated leaf carries `{ source: "human" | "llm:<model>" | "imported", reviewed: bool }`. Auto-translated fields must be human-reviewed before `fr_complete: true`.

## Schema migration

User-facing string fields move from bare strings to `{en, fr}` objects. Concretely:

```json
"problem_text": {
  "en": "The following statistical distribution is given: ...",
  "fr": "La distribution statistique suivante est donnée : ..."
}
```

Affected leaves (per cartridge):

- `question_title`
- `problem_text`
- `strategy_overview`
- `study_tip`
- `concept_tag`
- `formulas`
- `final_answer_explanation`
- `solution_path[]` (each step)
- `conversation_anchors.intro_hook`
- `conversation_anchors.novice_scaffold.opening` / `.first_question` / `.options`
- `conversation_anchors.engagement_response.empathy` / `.why_it_matters` / `.choices[]`
- `conversation_anchors.clarification_responses.*`
- `concepts.*.description`
- `concepts.*.formula_explanation`
- `concepts.*.auto_celebrate`
- `concepts.*.misconceptions.{key}` dictionary values
- `final_reflection[]`
- `diagram.description` (only the description; `diagram.svg` itself stays as one string — see SVG note below)

Stays bare:

- `question_id`
- `question_type`
- `final_answer` (a letter or numeric value)
- `concept_order`
- `cartridge_version`
- `global_config.units` / `.locale` (existing field, repurposed — see below)

**Per-locale arrays** — these are NOT `{en, fr}` strings; they are split arrays:

```json
"evidence_keywords": {
  "en": ["mode", "most frequent"],
  "fr": ["mode", "le plus fréquent"]
}
```

Same for `concepts.*.evidence_keywords`, `guardrails.leakage_patterns`, and `guardrails.validation_patterns`.

### SVG diagram text

Current implementation localizes `diagram.description`. Embedded `diagram.svg` markup remains a single string, so visible `<text>` labels inside SVGs are a content/visual review item rather than a separate schema field. If future work introduces dual SVGs or render-time label substitution, update `docs/technical/cartridges.md`, the audit scripts, and this PRD in the same change.

## Cartridge metadata addition

```json
"i18n": {
  "supported_locales": ["en", "fr"],
  "fr_complete": false,
  "translation_provenance": {
    "problem_text.fr": { "source": "llm:deepseek-v4-flash", "reviewed": false },
    "intro_hook.fr": { "source": "human", "reviewed": true }
  }
}
```

## `global_config.locale` repurposing

The existing field is `"locale": "quebec"` (vague). Repurpose to `global_config.curriculum_locale: "qc-cst"` (curriculum-specific) and let `i18n.supported_locales` carry the language axis.

## Server contract

- Accept `locale` on every request — query (`?locale=fr`), body (`locale`), or `Accept-Language`. Default `en`. Whitelist `en`, `fr`. Reject unknowns with 400.
- Cartridge resolver picks `field[locale]` with explicit fallback metadata.
- System prompt builder accepts `locale` and emits a locale-pinned instruction.
- LLM-as-Judge passes locale-specific keywords.

## UI contract

- Locale toggle in the session bar (default: `fr` if `navigator.language` starts with `fr`, else `en`).
- All UI strings move to `data/i18n/ui/{en,fr}.json` (same key shape both files).
- Toggle persists in `localStorage` under `maestro.locale`.
- Switch is no-reload (re-render, re-fetch active cartridge in new locale).

## Tooling

| Script | Purpose |
|---|---|
| `scripts/i18n/audit.js` | Walk all cartridges, verify {en,fr} parity, exit non-zero on missing pairs |
| `scripts/i18n/translate.js` | Use Hermes or a configured OpenAI-compatible provider to fill missing fr fields, write provenance, never overwrite reviewed:true |
| `scripts/i18n/migrate.js` | One-shot migration: walk old-shape cartridges and convert string leaves to `{en: <existing>, fr: null}` shells with provenance |

## CI gate

- `audit.js` runs on PR. Failing audit blocks merge.
- Release tags require `audit.js --strict --release` (strict shape audit plus every cartridge `fr_complete: true`).
- `cartridge_version` remains `6.1.0` across the current bilingual draft. Do not bump cartridges for app-only releases; use `--include-cartridges` only when a new cartridge schema change ships.

## Phasing

| Phase | Deliverable |
|---|---|
| 1 | Schema migration script + scaffolding for one pilot cartridge (`s3q01`) + UI catalog skeleton + server locale plumbing + locale toggle + audit script |
| 2 | UI string catalog filled (en + fr) via human translation |
| 3 | Cartridge translation pass — automated via `translate.js`, then human review batch by batch |
| 4 | Simulator gate run with French personas (Malik/Yasmine/Thomas) — gate at ≥95% locale correctness |
| 5 | Release the bilingual milestone through the SemVer process once `fr_complete: true` across all 47 cartridges |

## Non-goals (this phase)

- Other locales (es, pt, etc.) — schema is locale-keyed but only `en`/`fr` are wired.
- Translating the source exam materials in `Documentation/` — those are reference materials.
- Translating CHANGELOG entries — historical record stays in its source language.

## Acceptance

1. `scripts/i18n/audit.js --strict` passes.
2. UI honors locale toggle without reload.
3. Server returns content in requested locale or sets explicit `meta.locale_fallback`.
4. LLM responds in the active locale ≥95% of turns under simulator gate.
5. CHANGELOG entry names the locale milestone.

## Residual risk

- Quebec French has pedagogical conventions distinct from France French (decimal comma, gender of math terms, guillemets). Auto-translation needs a Quebec-aware reviewer pass — `reviewed: true` is meaningful, not a rubber stamp.
- Diagram text inside SVGs is the trickiest surface. The "render-time substitute" path covers most cases but a few diagrams have layout-dependent label positioning that breaks if string lengths diverge meaningfully (en is shorter than fr typically). Audit for those during phase 3.
- Existing simulator personas may need locale-aware variants. Either translate persona system prompts or add `personas.fr.js` as a sibling.
