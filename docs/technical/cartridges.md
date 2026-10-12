# Cartridges

> **Question answered:** How is a cartridge structured, authored, compiled, validated, and admitted to production?
> **Authority:** Canonical shipped cartridge contract

A **cartridge** is a JSON file that contains everything MAESTRO needs to tutor one exam question. It is the single source of truth — the problem, the diagram, the solution path, the concept graph, the hints, the misconceptions, and the guardrails are all in one place.

Cartridges are built from real Quebec CST exam materials and live under dynamically discovered level directories in `data/cartridges/` (including `sec3/` and `sec4/`). Counts and current evidence disposition belong in [current work](../development/current-work.md#evidence-and-coverage), not a second hand-maintained inventory here.

Production availability can be runtime-filtered with `MAESTRO_PRODUCTION_EXCLUDED_CARTRIDGES`; inspect the actual runtime rather than treating availability as certification. The source-corrected S4Q07 inequality is `2x² + 3x − 1 ≥ 1`.

---

## Source Document Reference

`data/cartridges/**/*.json` is the runtime tutoring source of truth. The upstream exam/source evidence used to verify or repair a cartridge lives here:

| Source | Secondary 3 | Secondary 4 | Used for |
|---|---|---|---|
| Exam booklet | `Documentation/Secondary3/Sec 3 Math Booklet.pdf` / `.docx` | `Documentation/Secondary4/Sec 4 Math SO.docx` | Problem text, MC options, diagrams, given values, tips |
| Official solutions | `Documentation/Secondary3/Sec 3 Math Solutions.docx` | `Documentation/Secondary4/Sec 4 Math SO Solutions.docx` (`.md` conversion retained for navigation) | Final answer, solution path, formula explanations, known source conflicts |

Before editing any cartridge, check the exact source question and exact source solution. Word formulas are authoritative OMML objects in `word/document.xml`; flattened text is only a locator. Embedded diagrams must be traced through `word/_rels/document.xml.rels` to `word/media`. If the source and exact math disagree, record the conflict in `docs/debug/` before changing tutoring behavior.

Portable source provenance lives in `data/certification/source-certification.json`; registered source and behavioral artifacts carry their applicable hashes. Registration does not ensure that every local exploratory file is tracked or portable. Current L0 counts live only in current work and generated evidence; L0 clearance does not grant L3/L4 or release approval.

---

## Compilation Gate

Every cartridge is compiled before the server mutates its runtime cache. Compilation fails startup and pull-request CI when any of these invariants is violated:

- `question_id` is missing or duplicated across the bank
- `concept_order` is missing, empty, or contains a duplicate
- `concept_order` references a missing concept
- a concept is absent from `concept_order` and therefore unreachable at runtime
- `depends_on` is malformed, duplicated, or references a missing concept
- the dependency graph contains a cycle
- an optional `prompt_boundary.blocked_terms` declaration lacks non-empty `en` and `fr` arrays

Run the deterministic gate with:

```bash
npm run verify:cartridges
npm run verify:capabilities
npm run verify:certifications
```

The compiler intentionally permits multiple dependency roots because some shipped question graphs expose independent observations before convergence.

### Teaching contract compatibility (SDD-C1, revision 1)

Optional experimental `mathematical_model.kind = "rectangle_affine_sides_v1"` declares a rectangle with one side `side_coefficient * variable`, area polynomial `area_coefficients[0] * variable² + area_coefficients[1] * variable`, and given `perimeter`. All coefficients are bounded positive integers. `concepts` binds existing graph owners for `other_side`, `perimeter_equation`, `expanded_equation`, `variable`, `area_substitution`, and `area`; it adds no checkpoints. Unknown kinds/fields, invalid coefficients, missing or duplicate owners and nonpositive solved dimensions fail compilation, including nonstrict ingestion. This capability must be source-verified before authoring; it is not inferred from a question ID. Its language-neutral parameters are checked by the bilingual audit, and generated support has English/French variants.

The read-only workspace derives exact rational side expressions, parameter and dimensions, common-denominator transformations, and two consistent area routes. Compilation rejects disagreement with the existing expression, equation, parameter and final-area evidence owners. Its action selection cannot replace coefficients, substitute a side value for the parameter, or grant evidence. Availability follows existing demonstrated prerequisites, with final numerical area withheld before mastery. In the opt-in delivery path, the selected operation supplies both its mathematical rule and computed lines; the LLM selects responsive support and a non-numerical next question. Fraction-unit support explains why rewriting a whole amount must preserve its value. These are reusable capability rules, not stored question answers. This protects rendered mathematics; action relevance and teaching quality still require lesson-level checks. Current pilot acceptance belongs in `current-work.md`.

Cartridge structure and a passing evidence sample are necessary, but do not establish complete teaching support or live lesson quality. Existing declarations remain the first choice; do not introduce parallel content fields for semantics the cartridge already supplies.

- Optional `conversation_anchors.clarification_responses` must be a dictionary of non-empty bilingual explanations when supplied. Optional concept `recovery_scaffold` must likewise contain non-empty `en` and `fr` text. Bare strings, missing translations and unresolved authoring placeholders fail strict compilation. This does not require a custom scaffold for every concept.

When an existing support signal accompanies a topic named in the learner's message, its authored clarification becomes a focused teaching task rather than an extra paragraph competing with canonical next-step instructions. Authored misconception correction and verified alternative-route teaching keep priority. The server-selected clarification may explain without appending a compulsory question; mathematics, disclosure, repetition and evidence checks remain active. The explanation is teacher reference, not learner mastery. Topic matching retains existing naming/locale limitations; this is not a semantic guarantee of understanding every phrasing.
- `evidence_validations` is the preferred declaration format; legacy adapters remain supported. Consumers must use the shared `evidenceValidationSpecs` boundary rather than infer a different mathematical capability from storage format. TutorBrief's sine-law and trigonometric-ratio guidance now follows that boundary, including numeric-required steps.
- `numeric_collection` declares finite `values`, optional unique numeric `labels`, `transform` (`identity` or `absolute`) and `claim` (`transformed_values` or `ascending_order`). The shared validator derives the result and checks complete asserted collections/ordering, not isolated copied inputs or topic keywords. Tied ordering is unsupported and rejected at compilation. Optional `examples: {en: [...], fr: [...]}` supplies assurance fixtures only: the coverage/L1/L2 runners execute these through the real validator; runtime matching never treats them as accepted phrases. This bounded capability does not claim unrestricted natural-language interpretation.
- Compatibility proof covers equivalent legacy/unified declarations, an arbitrary concept ID, both locales, and unchanged learner/session state. `scripts/verify-tutor-brief.js` owns those checks; `scripts/verify-cartridge-compiler.js` owns malformed-support rejection and existing-bank admission.

These checks do not certify a lesson, a generated explanation, complete solution-set evidence, or unambiguous links from prose solution steps to concepts. The current gap map and remaining acceptance work live only in `docs/development/current-work.md`. No cartridge migration or version change is required for this revision's existing-field validation and consumer correction.

### Source-selected teaching and optional verified solution routes

**Booklet teaching rule (user clarified 2026-09-30):** Recognize valid student work, including a different method, and preserve its earned evidence. Guide subsequent teaching toward the logic and process taught by the source booklet; do not require a restart merely because the learner chose another valid method. Cartridge authors must not enumerate every possible method, wording or error. Source declarations supply the problem, mathematical relationships and taught process; shared claim interpretation must distinguish adopted work, intermediate work, questions/references, supported contradictions and unknown syntax. This is the required product behavior; the active implementation gap and acceptance evidence belong in current-work.

When no direct-topic or verified-route explanation owns the turn, the bounded selection catalog also includes unused, guard-safe cartridge clarifications. A confidently asserted misconception is not necessarily classified as a help request; neither that classification nor an internal topic name may hide useful support. The model chooses among eligible explanations; this neither infers mastery nor relaxes mathematical, disclosure or repetition checks.

Source-selected teaching is the shared default for every cartridge, including new questions with no delivery field. The optional explicit `teaching_delivery: "authored_selection"` value is redundant compatibility metadata, not a rollout switch; unsupported values fail compilation. The model selects an existing guard-checked clarification, misconception, recovery scaffold, current-concept explanation or verified alternative-route support. The server renders its exact authored text without model paraphrase. Concept explanations may contain answers, so they pass the same mathematical/disclosure guards and are never automatically considered safe. All authored support remains bilingual. Selection does not grant evidence, guarantee relevance or certify teaching quality: realistic lessons must establish those separately. Sampling limits verification scope, not runtime applicability.

An existing clarification response may additionally declare `concept_id` (an existing concept) and `variants: [{en, fr}, ...]` for source-grounded counterexamples or different representations. Metadata and bilingual variants are checked even during nonstrict compilation. Matched-topic delivery excludes text already delivered in retained history, including alternating repeats. Verified alternative-route work determines its eligible teaching task; hypothetical misconceptions are not treated as observed student errors. A sole eligible authored reply needs no model selection call and is labelled clarification, not model generation. Delivered authored support is logged separately from evidence of learning; missing concept ownership remains unassigned rather than borrowing the active graph node.

For a recurring symbolic misconception, a concept may declare `misconception_equations: [{key, source_expression, wrong_expression, variables, match_wrong_side_only?, question_clarification?}]`. `key` must point to an existing bilingual authored correction. The shared selector compares mathematical expressions, not a student's exact spelling. By default it requires an asserted two-sided equality between the source and the wrong expression. `match_wrong_side_only: true` also recognizes the wrong expression on any side of an asserted equality chain, useful when a learner propagates an earlier bad intermediate into later work. `question_clarification` names an existing clarification topic for a learner who asks about the relationship between the two forms rather than asserting the wrong equality. Use broader matching only for a distinctive wrong intermediate; quoted and hypothetical claims are excluded, and positive/negative examples must be tested. Compilation rejects unsupported syntax, identical sides, or missing referenced support. A match offers guarded teaching support only: it must not grant mastery, override a correct calculation, or imply the learner accepted the correction.

An optional `solution_routes` declaration separates a verified solution from mastery of every method-specific graph node. It does not rewrite concept states or imply that an unused method was demonstrated. Cartridges without the declaration retain graph-only completion.

Each route supplies `id`, bilingual `label` and `completion_explanation`, `source_expression`, `variables`, and a conjunction of `evidence_requirements`. The initial bounded algebra capability requires two `expression_equivalence` witnesses: an `expanded_square` (one squared, internally expanded polynomial) and an `expanded` final expression equivalent to the same source. The canonical `expected` need not have the witness's form. The existing final conclusion is additionally required. Unsupported declarations fail compilation even outside strict ingestion. Original-source review remains mandatory; passing symbolic checks is not source certification.

Optional bilingual `teaching_followups` give a route comparison a small number of source-grounded continuations. They are guard-checked, cannot award evidence, and are not a substitute for a responsive tutor: repeated questions after the support is exhausted must be handled by the shared open-concern process, not an unbounded list of canned replies.

Numeric routes instead use homogeneous `concept_numeric_result` requirements with `concept_id` and `required_form: "numeric_result"`, referencing the existing concept's numeric validator rather than copying expected values. At least one intermediate and exactly one final, last `required_current: true` requirement are necessary; the final validator must agree with the cartridge's final answer. These routes do not need algebraic `source_expression`/`variables`. Current independent final proof plus retained independent intermediate proof may establish completion without unused method mastery. Source hashes include referenced numeric declarations. A numeric receipt validates the declared results within authored tolerances, not every derivation or a named method. Explicit wrong arithmetic cannot be laundered by a later correct result.

Optional numeric `continuation_aliases` are language-neutral symbolic aliases (for example `A`) bound only beneath an adjacent heading naming the declared quantity. They are not global aliases, answer phrases or new prompt content. Blank/prose boundaries end that binding. Malformed declarations fail compilation; the original learner message remains unchanged for audit. Unsupported notation remains unknown rather than being credited by number coincidence.

The server reuses structural validation and learner/tutor-copy provenance. A final option, copied final expression, original unexpanded givens, unsupported notation or wrong transformation alone cannot complete a route. Full witness provenance is checked in memory before emission and after commit. Counter-only snapshots retain only source/contract/proof hashes and route facts, never learner or tutor messages. Resume validates that server-issued outcome against the current source and contract; it does not reconstruct absent reasoning or claim cryptographic authentication of local files. This uses the existing trusted local snapshot boundary. A source change invalidates the outcome. The receipt records a solution outcome, not a second mastery ledger.

Optional bilingual route `teaching_explanation` and per-requirement `teaching_prompt` provide source-grounded teaching support without missing answers. When independent intermediate work selects a supported route, the tutor receives a compact task with that verified learner expression, the method explanation and the next requested operation. Machine form names alone proved insufficient in live testing. The route prompt replaces competing canonical guidance rather than appending more policy. A learner-selected valid method takes precedence over canonical next-operation suggestions; route availability alone never validates their arithmetic or earns completion. Other cartridges and misconception-specific guidance retain their existing prompt path.

`all_lit` remains the literal all-concepts assertion. `session_complete` additionally permits a validated route; the API, next-step selector, snapshots and UI must agree. Tutor View keeps genuine observed concepts and labels unused method steps **unassessed**, not failed. Completion copy may explain the accepted method but must not claim universal mastery. Current acceptance and unresolved work remain in `current-work.md`; declaration support is not live-demo qualification.

### Task-meaning contract delta (SDD-C1/E1/G1, partially implemented)

Reuse `quantity_claims.claims[].aliases` as the single vocabulary owner for quantity assertions, tutor question subjects and focus validation. Do not introduce a parallel list of scripted questions. A question may request one quantity or an ordered selection of quantities; selection alone creates no learning evidence. The frozen private task must record the selected declaration identities and order. A concise answer is projected into those quantities only after original task, source and copy checks; incomplete tuples, extra values, contradictory labels and changed declarations cannot become a full result.

Optional claim `task_context` has exactly `{ "source_concept": "<concept owning source_collection>", "view": "whole_ordered_collection" }`. This supplies a source referent for descriptive quantity names, not another expected answer. The initial supported context permits neutral references to the whole dataset/list in order; subset, changed-source, negated or additional-operation qualifiers cannot inherit whole-source ownership. Other views are unsupported until they have a specified resolver and tests. Compilation rejects missing/malformed source references, unknown keys/views and ambiguous quantity aliases in strict and nonstrict modes; absence preserves the existing closed named-quantity contract. Bilingual shape and executable examples are checked separately; flat alias lists do not prove translation completeness or human French approval. Existing formula/source verification still owns mathematical correctness: this reference does not independently prove a quantity's result.

Shared subject resolution must support explicit names and bounded coordinated noun phrases from declared aliases, including a shared head such as two adjective-qualified quantities. It must preserve requested order, reject multiple owners and inspect the complete subject and qualifiers rather than a matching prefix. The same resolved targets must serve question binding and focus permission. Resolution does not exempt surrounding statements from arithmetic, disclosure or downstream-task guards. Unsupported natural language remains an explicit acceptance gap, not unrestricted model authority.

Migration is source-first and targeted. A legacy compound numeric gate may become `quantity_claims` only if the same required results and valid routes remain necessary and sufficient. Do not leave an alternative validator that can prove the whole concept from one component, or force all previously demonstrated quantities into one answer. Existing-bank admission, positive/negative evidence, held-out arbitrary quantity names, EN/FR qualifiers, source/task tampering and the full real API continuation must all pass before live inference. No new graph checkpoint, expected-result copy or question-ID branch is permitted.

Implementation boundary: `quantity-task-subject.js` supplies selected declaration identities to focus and answer binding; private frozen tasks include declaration/source hashes and ordered tuple receipts reuse the existing learner-evidence projection. Typed relationship proof now preserves the older labelled-calculation route alongside component composition. The unchanged keyword gate and extended real API continuation pass. This establishes targeted compatibility, not live teaching qualification or whole-bank acceptance.

**Relationship route delta (implemented; live qualification pending):** a `quantity_claims` specification may declare `relations: [{ "operator": "subtract", "operands": [1, 0], "result": 2 }]`, referring to claim indices within that specification. Initially support add/subtract/multiply/divide with two distinct operands and a distinct result. Compile-time checks reject unknown fields/operators, missing/non-integer/out-of-range/repeated indices, non-finite values, division by zero and a result inconsistent with the declared operands (within the result claim's tolerance). These references encode authored mathematical roles, not additional learner checkpoints or an alternative whole-concept validator. Source review remains required for authorship.

A complete, adopted, correctly labelled result calculation can prove its declared operand roles and result together. The calculation must be attached to that result's alias, use the declared operands and operation (commutation only for addition/multiplication), and have a fully correct equality chain. A coincident number, result alone, unrelated calculation elsewhere, quoted/hypothetical/question/negated calculation, incomplete prefix, wrong operand or explicit conflicting quantity does not establish the relationship. Existing copy/provenance filtering runs before learner-evidence composition. Direct quantity acceptance and historical component composition must consume the same relationship proof; no duplicate evidence ledger. Preserve the older keyword assertion and distinguish it from a genuinely incomplete result-only answer.

The capability gate executes each concept's declared positive evidence through the canonical dispatcher in English and French, rejects unrelated evidence in both locales, validates supported validator contracts, and checks the generated capability matrix for drift. Regenerate the matrix after an intentional cartridge capability change with `npm run write:capabilities`.

---

## What a Cartridge Contains

### The Problem
- **Problem text** — verbatim from the official exam booklet, including all multiple-choice options (A/B/C/D) exactly as printed
- **Final answer** — the correct answer (withheld until justified by validated learner work)
- **Solution path** — step-by-step solution (AI context only, never shown to the student)
- **Diagram** — inline SVG vector drawing or reference to a source image

### The Pedagogy
- **Concept graph** — a dependency chain of everything the student needs to understand (see below)
- **Escalating hints** — 3-level scaffold per concept: redirect → simplified question → direct walkthrough
- **Recovery scaffold** — optional concept-level checkpoint correction for wrong, drifting, or no-progress replies when no exact misconception trigger matches
- **Prompt boundary** — optional concept-level terms that the tutor must not prompt while the current checkpoint remains active
- **Misconceptions** — known wrong answers sourced from the exam's distractors, with targeted corrections
- **Intro hook** — the tutor's opening message, written in the Socratic style
- **Engagement response** — how to handle "I'm bored" / "skip this" / "just give me the answer"

### The Guardrails
- **Leakage patterns** — phrases the tutor must never say directly (the answer, key steps, intermediate results)
- **Validation pattern** — regex matching the correct final answer (used for the last concept check)

---

## The Concept Graph

Every problem is modeled as a **dependency graph**—a chain of concepts the student must demonstrate understanding of, in order. Student View exposes simple progress; authenticated Tutor View and explicit Developer View can inspect the full tracker.

### Concept States

```
UNLIT  ──(prerequisites met)──→  BLOCKED  ──(student demonstrates)──→  LIT
```

| State | What it means | What the tutor does |
|---|---|---|
| **⬜ Unlit** | Prerequisites not yet met | Not addressed — invisible to active guidance |
| **🔶 Blocked** | Ready to explore — all prerequisites are LIT | Tutor asks guiding questions here |
| **✅ Lit** | Student demonstrated understanding | Unlocks the next concept(s) |

When a concept lights up, any concept whose prerequisites are now fully met becomes active immediately. A single well-reasoned student message can cascade through multiple concepts at once.

### Example: "Renting a School Bus" (s3q17, 6 concepts)

```
understands_goal
      ↓
finds_option1_rule ──→ identifies_option1_cost
finds_option2_rule ──→ identifies_option2_cost
                              ↓ (both)
                    compares_and_concludes
```

The tutor cannot ask about costs until the student understands the rental rules. The comparison question comes last, only after both costs are understood. This sequencing is enforced automatically.

### How Understanding is Detected (structural first)

`arithmetic_relation` declares `operator`, two numeric `operands`, and `result`; optional `operand_units` (two strings) and `result_unit` bind explicit learner units to that source calculation. Supported units are litres, hours, minutes, seconds, mm/cm/m/km, and those units per time unit. This is exact unit matching, not unit conversion or general dimensional reasoning. If unit fields are used, all three must be present. Strict compilation checks arithmetic consistency and supported unit declarations.

The shared matcher accepts a complete forward/reversed elementary calculation, grouped numbers and spoken operators, with optional units when declared. It rejects quoted, conditional, negated, explanation-only and incomplete/extended equation fragments. Unsupported forms remain unverified; do not convert that absence into a misconception. Numeric route receipts and concept evidence consume the same calculation witness; explicit conflicting owned results still veto route verification. Receipt hashes include these declarations, so changing accepted relationships invalidates old receipts. A mathematical receipt does not settle a separate conceptual question or certify unperformed methods.

Checks run in parallel; first valid wins. **Core math uses declarative + shared lib** (see architecture.md):

- Setup without keyword lists: `proportion_validation` (sine_law, trig_ratio, product_formula, solve_relation) → `hasProportionSetupEvidence` / parsers in lib/proportion-evidence.js.
- Numeric-required: setup → partial (clean nudge via shouldPreferComputeNudge + buildProportionComputeNudge); value completes.
- Other: numeric_validation, rational_form_validation, validation_pattern, evidence_implications.
- Test the shipped getNext + classify + nudge path: `snapshotBlockedStepTurn` (with buildSessionAtBlockedConcept).

Normal LLM replies cannot authorize evidence or graph changes. Explicit structural declarations remain authoritative; keywords are secondary fallback, not a way to bypass a failed declaration.

Author declarative specs; extend lib/ parsers, not per-cartridge keyword bloat for core procedures. Numeric tolerances tight; setup evidence separate from result.

For geometric quantities, declare actual source identities, including reversed ray order for the same angle; sharing the middle letter alone does not make two angles identical. Explicit numeric owners also allow future-result disclosure screening without requiring praise language. Adding ownership to an existing unlabelled result changes evidence eligibility and needs saved-history verification, not just a guard test.

For a known wrong cosine-law side assignment, a concept may declare `misconception_math` to let the shared tutor-claim guard check mathematical roles instead of relying on literal trigger wording. The initial bounded type is:

```json
{
  "key": "BD^2 = AB^2 + AD^2",
  "type": "cosine_law_side_roles",
  "triangle": "ABD",
  "included_angle_vertex": "B",
  "included_angle_degrees": 135,
  "side_aliases": { "AB": ["86 cos 55", "49.33"], "AD": ["73"], "BD": [] }
}
```

The three side identities are derived from the declared triangle. Aliases bind source-grounded substituted side expressions/values to those identities. A recognized equation using the declared included angle is classified as the misconception when its squared and cross-product side roles do not match that triangle. This guard detects a named wrong claim; it does not compute an arbitrary cosine-law result or award mastery. The declaration is compiler-validated in strict and nonstrict builds, and its matcher must have wrong-role, correct symbolic, correct substituted, negation/quotation and arbitrary-triangle transfer tests. Unsupported notation remains unrecognized; it must not be praised as verified merely because a route is valid. Do not grow this bounded contract into a general symbolic algebra claim.

The numeric assertion handoff retains directly contiguous line-leading `=`/`≈` calculations attached to a declared quantity. Blank lines, prose and questions remain boundaries. Newly joined chains are checked before task partition flattens their layout: bounded literal degree-based trigonometric substitutions feed the existing safe whole-expression evaluator; unsupported symbolic work is not silently discarded as proof. This is bounded numeric evidence support, not a general mathematical-reasoning verifier or a certification of legacy same-line handling.

The generated capability matrix lives at `docs/generated/capability-coverage.md` with a full-fidelity JSON companion. It records validator, accepted positive evidence, negative behavior, contradiction and equivalent-form handling, boundary/tolerance behavior, reply guards, dependents, and deterministic/behavioral status for every concept.

The executable L1 gate lives at `scripts/verify-l1-certification.js`, with generated JSON and Markdown evidence under `docs/generated/l1-certification.*`. It exercises two authored accepted forms and an unrelated negative in both locales for every concept, plus keyword, numeric, and regex boundaries and one contradictory final answer per cartridge. Run `npm run verify:l1`; regenerate intentional evidence changes with `npm run write:l1`.

The L2 replay gate lives at `scripts/verify-l2-replays.js`, with generated transcripts under `docs/generated/l2-replays.*`. It initializes the production graph shape, classifies authored student evidence, advances through `applyOrchestratorAdvancement`, and requires complete, byte-identical two-pass replays in English and French. Run `npm run verify:l2`; regenerate intentional transcript changes with `npm run write:l2`.

The generated per-cartridge L0-L4 registry lives at `docs/generated/cartridge-certification.md`, also with a JSON companion. `npm run verify:certifications` proves that registry matches current source availability and capability evidence. `npm run gate:certifications` is the exhaustive L0-L4 diagnostic gate and fails until every discovered cartridge has current L3/L4 evidence; it is not the English tag-release gate. Regenerate intentional registry changes with `npm run write:certifications`.

The English release command is `npm run gate:production:en`. Its implementation combines L0 source clearance, L1 executable evidence, L2 bank-wide deterministic replay, desktop-model evidence and zero current L3/L4 failures. Candidate/model/corpus alignment and any known gate discrepancy belong in [current work](../development/current-work.md); cartridge admission alone is not release qualification. Exhaustive stochastic L3/L4 currency is a separate diagnostic scope.

L3/L4 evidence is bound to both a behavioral cartridge SHA-256 and `npm run hash:runtime`. The cartridge hash covers tutoring content but excludes review-only `i18n.fr_complete`, provenance, and review-evidence metadata; changing actual English/French content still invalidates it. The runtime hash follows the transitive local-import graph from the server and simulator/report entrypoints, plus provider configuration and dependency lock state. Unrelated authoring-tool changes do not stale behavioral evidence; any reachable runtime/evaluator change does.

The server publishes its startup runtime hash at `/api/health`. Before any provider call, the simulator compares that value with its worktree hash and refuses a missing or mismatched server. Saved reports carry `tutor_runtime_sha256`, and registration rejects reports without an exact current match. Restart the server after every runtime change.

Register a saved simulator report without hand-editing certification manifests:

```bash
npm run register:behavior -- --level l3 --artifact student-engine/results/<targeted>.json
npm run register:behavior -- --level l4 --artifact student-engine/results/<core>.json
```

The command validates run count, cartridge, locale, provider, and canonical L4 personas; derives completion/survey status; and binds artifact, cartridge, and runtime hashes atomically. A failing artifact requires an explicit `--failure` summary. Use `--dry-run` to inspect the resulting manifest.

Plan the current certification queue without using a provider:

```bash
npm run certify:queue
```

For an explicitly authorized cartridge, run its resumable sequential cycle with `npm run certify:queue -- --execute --question <id>`. It runs targeted challenger L3 first, registers and regenerates the registry, then runs core-persona L4 only after L3 passes. Concurrency is fixed at 1; bank-wide execution remains an explicit outer-loop decision.

French release completion is evidence-based, not a boolean flip. It is parked and does not block the active English release. When French production is reactivated, `npm run review:fr:plan` reports every provenance field still awaiting review. A human approval JSON must name the cartridge, current behavioral SHA-256, reviewer/date, `APPROVED` decision, and every reviewed provenance path. Store it under `data/certification/french-review/`, then register it with `npm run register:fr-review -- --cartridge <id> --evidence <review.json>`. `npm run gate:production:fr` requires exhaustive certification plus the human-review audit.

### Checkpoint Recovery

Complex concepts can define `recovery_scaffold` as a bilingual `{en, fr}` field. MAESTRO uses it when the active concept is still blocked and the student reply does not advance the graph or match a specific misconception. Keep this scaffold short: name the current checkpoint, correct the direction, and ask for one next micro-action. Do not use it as a keyword bucket or as a final-answer reveal.

Do not substitute `formula_explanation` as a generic student-visible recovery message. Formula explanations often contain answer-bearing solution math; recovery scaffolds must be authored separately when a concept needs flow help.

### Prompt Boundaries

A concept may declare `prompt_boundary.blocked_terms` as bilingual non-empty `en` and `fr` arrays. While that concept is active, the shared tutor claim guard rejects questions or action prompts that mention those terms. Explicit redirects that defer the blocked topic and return the student to the active checkpoint remain valid.

Action prompts include collective and modal instructions, not just a fixed set of calculation verbs. A blocked topic named in an instruction remains guarded when the following question paraphrases it. This bounded language check does not prove the meaning of a standalone question that never names a declared topic.

Use this field for progression ordering, not factual correctness. Keep question names, geometry labels, and other cartridge-specific terms in cartridge data; do not add question IDs or those terms to the shared guard.

---

## Diagram Types

Each cartridge has one of three diagram configurations:

| Type | When used | What you see |
|---|---|---|
| **Crafted SVG** | Geometry, charts, data tables | Inline vector diagram traced from the source exam |
| **Source image** | Complex figures that are not practical to trace | PNG extracted directly from the official exam booklet |
| **Formula mode** | Questions where no source-faithful visual is needed | No diagram panel — prompt-focused rendering instead |

Formula-mode questions display the prompt without a diagram panel. Discover the current bank and diagram metadata from `data/cartridges/` or the running `/api/cartridges` and `/api/cartridge/:id` endpoints. Runtime visibility is not certification.

Current bank totals, source conflicts and evidence disposition belong in [current work](../development/current-work.md#evidence-and-coverage), with generated capability/certification artifacts supplying the detailed inventory. This format contract does not maintain a second question table or mutable content totals.

---

## Adding a New Cartridge

Drop a valid JSON cartridge file into a level directory and restart the server. MAESTRO auto-discovers all cartridges at startup. Release-critical compiler, capability, L1, L2, and certification gates use the same level-agnostic discovery contract.

Adding a new level (e.g., Sec 5) is just creating the folder `data/cartridges/sec5/` and dropping JSON files inside — no code changes needed.

The strict ingestion compiler rejects incomplete tutoring content before the runtime cache changes. In addition to graph integrity, every production cartridge must provide:

- a version, stable question ID/type, final answer, and non-empty solution path;
- English and French title, problem, strategy, solution steps, and intro hook;
- English and French leakage patterns;
- for every concept: bilingual description, accepted evidence, and formula explanation.

Declared validators are also compiled, not trusted blindly. Unknown structural/rational validator types, non-numeric expected values, negative/invalid tolerances, and invalid regular expressions fail ingestion. This prevents a misspelled or cartridge-specific validator from silently falling back to weak language matching.

Then run the insertion pipeline:

```bash
npm run verify:cartridges
npm run verify:capabilities
npm run verify:l1
npm run verify:l2
npm run write:certifications
npm run gate:production:en
```

The first five commands prove structure and deterministic tutoring behavior and update the evidence registry. The English production gate also requires current desktop-model evidence and no current L3/L4 failure. A new or behaviorally changed cartridge still needs focused simulator proof before its change is considered complete; use exhaustive `gate:certifications` only when exhaustive L3/L4 currency is actually the requested outcome.

Start a draft without copying an old question:

```bash
npm run create:cartridge -- --level sec5 --id s5q01
```

The command refuses overwrites and paths outside `data/cartridges/`. Its `TODO` markers intentionally fail strict compilation, so a draft cannot become production-visible by accident. Replace them with source-backed content and complete the graph before running the pipeline. Use `--dry-run` to preview JSON without writing.

For normal authoring, prefer the smaller versioned blueprint format over editing runtime JSON. A blueprint contains problem metadata plus an ordered `steps` array. Each step supplies its bilingual learning claim, accepted evidence, explanation, optional dependencies, and declarative validators. Missing `depends_on` defaults to the previous step; roots become `BLOCKED` and dependent steps become `UNLIT` automatically.

First extract a reproducible review packet from PDF, DOCX, Markdown, or text sources:

```bash
npm run extract:sources -- \
  --prompt path/to/booklet.pdf --prompt-page 14 --prompt-locator "question text" \
  --solution path/to/solutions.docx --solution-locator "question heading"
```

The command emits bounded source text, paths, locators, and SHA-256 hashes without interpreting the mathematics. Review the packet, then author the bilingual pedagogy and solution steps in the blueprint. A source packet is explicitly `UNREVIEWED_SOURCE_PACKET`; extraction never grants L0.

After reviewing the extracted text, create a provenance-bound blueprint draft:

```bash
npm run create:blueprint -- --from packet.json --id s5q01 --level sec5 --reviewed --output s5q01.blueprint.json
```

The explicit `--reviewed` boundary prevents an unattended extraction from being treated as authored content. The generated draft intentionally contains `TODO` pedagogy, translation, evidence, and answer fields, so strict compilation rejects it until those judgments are completed.

```bash
npm run build:cartridge -- \
  --from path/to/blueprint.json \
  --output data/cartridges/sec5/s5q01.json
```

The builder compiles the generated cartridge under the strict production contract before writing, refuses path escapes and overwrites, supports `--dry-run`, and supports `--check` for source/generated drift. It also executes authored evidence through the canonical dispatcher in English and French and rejects unrelated evidence before writing.

Run the complete read-only readiness gate before writing:

```bash
npm run check:onboarding -- --from path/to/blueprint.json
```

It repeats strict compilation and bilingual evidence execution, verifies both source bindings, and rejects cartridge ID, target-path, source-hash, or L0 manifest collisions. `READY_FOR_INSERTION` means the input is safe to insert; it does not claim human source review or L3/L4 certification.

After review, insert the compiled cartridge and its pending L0 registration as one rollback-safe transaction:

```bash
npm run insert:cartridge -- --from path/to/blueprint.json --dry-run
npm run insert:cartridge -- --from path/to/blueprint.json
```

The command reruns readiness, stages both outputs, regenerates capability/L1/L2/certification evidence, runs every deterministic cartridge gate, and restores the cartridge, manifest, and generated evidence if any step fails. It never marks source review or behavioral certification as passed.

Blueprints require `source_provenance.prompt` and `source_provenance.solution`, each with a repository path and precise locator. The builder requires both files to exist, computes their SHA-256 digests, and embeds the bindings in generated JSON. `--allow-unbound-source` exists only for synthetic fixtures. See `scripts/fixtures/cartridge-blueprint-example.json` for an executable Sec 5 example.

Register the generated cartridge for L0 review without duplicating paths, locators, or hashes:

```bash
npm run register:source -- --cartridge data/cartridges/sec5/s5q01.json
```

This verifies the embedded hashes, refuses duplicate IDs or conflicting source hashes, and atomically adds `PENDING_REVIEW` prompt and solution records to `data/certification/source-certification.json`. Use `--dry-run` to inspect the complete resulting manifest first. Human/source-aware comparison still changes those records to `PASS` or adjudicated `FAIL`; registration does not pretend review occurred.

For reusable mathematical reasoning, prefer the unified array contract:

### Ordered numerical source collections (compatibility revision 2)

For a sum concept that supports positional grouping, declare `source_collection`
as `{ "operation": "sum", "source_field": "problem_text", "values": [7, 9, 14, 16] }`.
`source_field` is either `problem_text` or `diagram.description`; it is an authoring
binding, not student copy. The 2–128 finite numeric values must occur as one unique
contiguous numerical sequence in each localized source field, in that exact order.
Source entries match exact numeric values, including signs. Only the aggregate
comparison permits bounded machine roundoff (no learner tolerance or unit-scale
floor); nonfinite totals fail. The total must agree with the concept's single declared numeric result. Compilation
rejects unsupported operations, malformed declarations, ambiguous/reordered source
matches and inconsistent totals. Source-document review remains required: matching
cartridge text is not independent source certification.

Runtime uses the declaration to bind contiguous partitions and retain independently
checked group subtotals in the existing private answer-task receipt. Group witnesses
identify source positions as well as values; coincident totals cannot establish
identity. Reordered addition alone cannot authorize positional “first/next/last”
groups. Legacy concepts without this optional declaration retain existing arithmetic
support, but have no positional-partition capability. This adds neither a graph
checkpoint nor an instruction to require grouping. Blueprint steps carry the same
declaration; identifiers and numeric values need no duplicated translated copy.

The initial runtime grammar supports explicitly sized first/next/last groups with
unique labels and a complete, disjoint source cover. It does not infer a subtotal's
identity from an unlabelled list of answers or repeated ambiguous “next N” labels.
Evidence parsing reuses quotation/hypothesis and copy exclusions before admitting
labelled subtotal claims. Correct independent groups remain available when another
group is missing or wrong; copied correct work is unverified, not a misconception.
Frozen task/source bindings and receipts are revalidated before historical use.
The same checked positions supply current-task coverage and conservative remaining
source context; neither creates mastery. This bounded grammar is not general
natural-language understanding or proof of live teaching quality.

### Q2 V7 pilot: reference teaching and mathematical observations

The opt-in `solution_path_bindings` object maps existing concept IDs to unique, in-range `solution_path` indices. Path entries remain bilingual pairs. The teaching catalog and Tutor brief consume the bound source explanation; supplying it creates no learner evidence. Unbound legacy cartridges retain their behavior.

A route may opt into `proof_contract: "expanded_result_and_choice"`. It declares one source-equivalent expanded result and requires an independently adopted matching multiple-choice answer. It does not assert which method was used or require unused method observations. Legacy routes retain their expanded-square intermediate and expanded-result requirements. Receipt source/proof identity and original completion provenance remain mandatory.

SEC3 Q2 is the only V7 pilot cartridge. The two individual squares and the product of the original binomials are distinct observations with mathematical validators. Reference order supplies teaching organization, not prerequisites. The pilot remains unqualified until actual teaching and persistence checks pass.

### Unified evidence declarations

```json
"evidence_validations": [
  { "type": "product_formula", "factors": ["1/2", "base", "height"], "result": "area" }
]
```

Supported types currently are `sine_law`, `trig_ratio`, `product_formula`, `solve_relation`, `factored_fraction`, `expression_equivalence`, `equation_equivalence`, `relation_equivalence`, `quantity_claims`, and `quantity_comparison`. The canonical dispatcher executes them; the compiler rejects unknown types. Multiple declarations are allowed. Legacy `proportion_validation` and `rational_form_validation` fields remain compatibility adapters for shipped cartridges, not the preferred authoring shape.

Use `quantity_comparison` when one learning claim depends on two labelled numeric results **and their relationship**. Declare `left` and `right` as `{ "aliases": ["..."], "expected": number }` plus a mathematically consistent `relation` (`equal`, `not_equal`, `less_than`, `greater_than`, `less_or_equal`, or `greater_or_equal`). A side may declare the same optional `task_context` object as a `quantity_claims` claim (`{ "source_concept": "...", "view": "whole_ordered_collection" }`): it supplies a whole-source referent so a descriptive side name can be requested with a neutral whole-source qualifier, mirroring the claim contract without adding a second expected answer. Evidence requires both correctly labelled values and an explicit comparison in the learner's statement. A correct pair with a false relation, wrong value, question, quotation, hypothetical, or unsupported wording earns no comparison evidence. The parser recognizes bounded English/French comparison forms, singular anaphora that continues one just-asserted side while naming the other ("the median is 15. That is different from the mean, 15.6"), comma apposition of a declared value, and mathematical operators; it does not infer a relationship from the presence of both values or topic words. This capability is for a declared pair, not a general language or statistical-reasoning evaluator.

`equation_equivalence` proves mathematical equivalence by default, not that a particular transformation has been performed. If the learning claim specifically requires standard zero form, add `"required_form": "zero_side"`; an equivalent equation with neither side equal to zero then remains insufficient. Use `"required_form": "expanded"` when variable-containing additive factors must have been distributed. Reordered terms, harmless grouping, and valid combined transformations remain acceptable; collecting every like term is not an automatic extra requirement.

Use `"required_form": "isolated_variable"` when one declared variable must stand alone on one side of an equivalent equation and be absent from the other. Either declared variable may be isolated; a coefficient-bound expression is not yet isolation. If later substitution supports routes in different variables, declare both valid equations instead of relying on secondary keywords to bypass the structural contract.

For a checkpoint requiring a fully reduced authored factorization, use `expression_equivalence` with `"required_form": "authored_factorization"` and `accepted_forms`. Algebraic equivalence still applies, but a partially factored equivalent form cannot complete the step.

Use `evidence_implications` when correct downstream evidence logically proves an omitted prerequisite. Each `{child, parent}` is compiler-checked: both concepts must exist and the child must depend on the parent. This lets a student who validly combines steps advance without weakening either concept’s direct evidence contract.

For an expression-expansion claim, `expression_equivalence` may also declare `"required_form": "expanded"`. The matching result must have no undistributed variable-containing additive factors or powers; equivalent unexpanded givens and an unrelated expanded expression cannot satisfy it. Reordered terms and uncollected, correctly distributed terms remain valid. This reuses the equation form checker and adds no learner checkpoint. Plain-text powers such as `x2` are interpreted as `x^2` only for declared single-letter variables, never when `x2` itself is a declared variable. The same mathematical view feeds evidence, copy provenance and disclosure. Unsupported notation remains unverified.

Use algebraic equivalence for expansion, factoring, simplification, and rearrangement checkpoints:

```json
{
  "type": "expression_equivalence",
  "expected": "x^2 + 2x + 1",
  "variables": ["x"]
}
```

The validator compares complete mathematical expressions at several deterministic assignments. It accepts reordered terms, factored/expanded equivalents, implicit multiplication, Unicode powers, and English/French spoken arithmetic operators. Ordinary explanatory prose may surround the mathematics. Every equality in a chain must be valid; a correct last expression cannot rescue a false preceding equality. Multiline continuations and complete, valid distribution rows are supported. Unsupported mathematical tokens, incomplete expressions, and negated claims do not establish evidence. This is bounded mathematical parsing, not general semantic understanding.

Use `equation_equivalence` for equation relationships with an appropriate required form when the learning claim needs one. It compares `left − right` residuals at deterministic assignments and accepts nonzero scalar multiples, so `x + 2 = 5` is recognized as equivalent to `2x + 4 = 10`. That shared solution set does not prove the learner has isolated the unknown: use a `quantity_claims` declaration for a solved numerical value. Complete equations may appear within explanatory prose or successive equivalent transformations; contradictory equalities fail. A declared form must belong to the equivalent equation itself, not an unrelated identity elsewhere in the message.

Within one `quantity_claims` declaration, a normalized alias must identify only one claim. The compiler rejects shared aliases even when both expected numbers happen to match; one ambiguous label cannot prove two distinct quantities.

Use `relation_equivalence` for one-variable inequalities. It compares truth values across fixed probes plus numeric literals in the compared relations and nearby points. Complete equivalent transformations may appear within explanatory prose; each asserted inequality must pass. Reversed direction and strict/non-strict boundary drift fail. These finite probes are bounded evidence checks, not a general symbolic proof of arbitrary inequalities.

Use `quantity_claims` when one concept requires one or several labeled values. Each claim declares aliases covering both languages, an expected number, and optional tolerance. Every claim must be proven and correct; a partial list does not advance the graph. For typed declarations without legacy `numeric_validation`, the active concept can accumulate independently labelled quantities across their original task/copy-scoped turns, without a restatement checkpoint. The same read-only projection informs the teaching brief and disclosure guard. Later independently stated wrong or explicitly denied values invalidate the affected component until new independent correction; quotations and tutor copies do not supply proof. This is appropriate for solved unknowns, quartiles, grouped results, coordinates, dimensions, and other numeric conclusions. A single-quantity active question may accept a concise bare fraction or decimal through the existing active-answer boundary; unrelated or future concepts still require an identified quantity. Complete equality/approximation chains are checked against the declared result and tolerance, and conflicting assertions of the same quantity are not rescued by an earlier correct value.

Quantity assertions may use complete numeric expressions or ordinary label relationships (for example, a fraction assigned to a slope or a count from a named group). The parser evaluates the entire expression, not just its first number. Parenthesized and π-based calculations can prove a uniquely identified authored quantity when the full calculation is valid and matches its source operands. A digit inside a quantity label is not a second calculation that makes a copied tutor answer independent. Explicit declarations always validate the actual student assertion; an extracted keyword prefix cannot override a rejected full calculation.
