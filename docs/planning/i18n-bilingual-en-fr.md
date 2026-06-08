# Bilingual EN/FR Rollout (PRD)

> **Status**: Phase 2 — shape-complete French draft, human review pending; factual audit corrections applied 2026-06-08. Authority: this PRD is the adoption record; the skill at `~/.hermes/skills/elefante/bilingual-i18n/SKILL.md` is the authoritative process.
>
> **Audience**: maintainer, content author, Quebec-French reviewer.
>
> **Loading model**: browse-first (humans), trigger-first (when adding a cartridge or auditing translation).
>
> **Verification path**: `scripts/i18n/audit.js --strict` must exit 0; simulator gate must show ≥95% locale-correct turns under `fr` sessions.

## Execution state — 2026-06-08

This is the durable tracking surface for the French rollout. Do not create a parallel rollout tracker unless `docs/README.md` is first updated to route there.

Current baseline:

- App version: `6.5.1`.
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
- `scripts/i18n/translate.js --batch` can fill missing French leaves via Hermes or configured OpenAI-compatible cloud providers (`xai`, `deepseek`, `openrouter`). Direct DeepSeek is hard-gated to `deepseek-v4-flash` with thinking disabled.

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
- Release tags require `audit.js --release` (every cartridge `fr_complete: true`).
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
