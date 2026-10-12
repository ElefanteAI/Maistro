---
name: maestro-v6
description: 'Use when creating, editing, auditing, or debugging MAESTRO cartridges, diagrams, launchers, installer scripts, or repo docs. Covers source-first verification, leakage prevention, simulator gates, SVG verification, and shared install/start gate rules.'
---

# MAESTRO Source-First Engineering

> **Question answered:** Exact rules, current truth, and procedures for editing/auditing MAESTRO (cartridges, docs, launchers).
> **Primary consumer:** Loaded agents (Copilot etc.) and developers.
> **Loading model:** trigger-first (via skill file).
> **Authority + Verify:** This file owns engineering rules. `AGENTS.md` is the mandatory entrypoint, `docs/README.md` owns routing, product contracts own shipped behavior, and `docs/development/current-work.md` owns active priorities. Guards: `node scripts/check_keyword_matching.js` and `node scripts/verify-tutor-claim-guard.js`.

Purpose: canonical, durable rules for editing MAESTRO. This file is not a live task plan: read `docs/development/current-work.md` for the active scope, evidence, and next action, then use only the sections relevant to the task. Historical failure patterns below are diagnostics to test when applicable, not a requirement to rerun every old case.

This file owns rules and protocols. `README.md` owns orientation. `docs/` owns detailed reference material.

## Loading by operation

Use this file as a routed reference. Retrieve the sections relevant to the named operation; do not copy all historical failure rules into every task packet.

| Operation | Sections to load |
|---|---|
| Documentation classification or repair | §1 “Current Repo Truth”; §3 ownership map and “Documentation ownership rules”; §9 “Documentation” checks |
| Shared tutoring runtime change | §2; §3 affected shared behavioral invariants; §4 “Development-agent routing and interruption-safe work”; §7 affected engine rules |
| Cartridge audit or edit | §4 “Cartridge work only — phases 0–6” and §6; §5 “SVG Protocol” only when a diagram is involved |
| Installation or lifecycle change | §8 and the owning installation/validation runbook |
| Release operation | `scripts/release/README.md`; current-work selects candidate scope and unresolved gates |

The sections preserve their existing engineering requirements. Historical examples supply regression cases when the owning behavior is affected; they are not an instruction to activate every old workstream.

## 1. Current Repo Truth

- System version: read `package.json#version`; do not duplicate mutable versions here.
- Integration branch: `main`; the active recovery branch and dirty-worktree instructions belong only in `docs/development/current-work.md`.
- Cartridge schema authority: `docs/technical/cartridges.md` and `lib/cartridge-compiler.js`; read per-cartridge version metadata from the bank rather than inferring it from an old schema headline.
- Question bank and concept counts are dynamically discovered; read `docs/development/current-work.md` and run the current verifiers for mutable totals.
- AI providers: cloud `xai`, `deepseek`, `openai`, `openrouter`; local `ollama`
- Tutor API auth: `MAESTRO_TUTOR_TOKEN` required on tutor-only routes (`X-Maestro-Tutor-Token` header or `?tutor_token=`)
- Mutable simulator, certification, and locale-release status exists only in `docs/development/current-work.md`; generated registries are evidence inputs, never resume instructions.
- Provider metadata source: `data/providers/llm.json`
- DeepSeek policy: direct DeepSeek must use `deepseek-v4-flash` with thinking disabled; never use DeepSeek Pro/thinking/reasoner models for runtime or translation
- Bilingual and certification status must be established from the current audits and certification verifier, then recorded only in `docs/development/current-work.md`.
- Shipped source-bank IDs currently span Sec 3 and Sec 4; tooling must discover levels and IDs rather than encode those ranges.
- Original source documents live under `Documentation/` and must be checked before cartridge edits:
  - Sec 3 booklet: `Documentation/Secondary3/Sec 3 Math Booklet.pdf` / `.docx`
  - Sec 3 solutions: `Documentation/Secondary3/Sec 3 Math Solutions.docx`
  - Sec 4 booklet: `Documentation/Secondary4/Sec 4 Math SO.docx`
  - Sec 4 solutions: `Documentation/Secondary4/Sec 4 Math SO Solutions.docx`; the `.md` conversion is navigation aid, not formula authority
- Source/evidence hash manifest: `data/certification/source-certification.json`
- Shared installer gate: `install.py`
- Thin installer shims: `install.bat`, `install.sh`
- Shared launcher gate: `start.py`
- Thin launcher shims: `start.bat`, `start.sh`
- Thin packaged Windows wrappers: `installer/windows/maestro_installer.py`, `installer/windows/maestro_launcher.py`; neither may duplicate installation or launch policy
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
- If a file is superseded, consolidate its active authority in the same change. Preserve historical evidence in its lifecycle location; removal requires appropriate scope and must not override an explicit no-deletion request.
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
| Change log | `CHANGELOG.md` |
| Documentation routing protocol | `docs/README.md` |
| Active engineering priorities and resume context | `docs/development/current-work.md` |
| Generated documentation evidence | `docs/generated/` (never current truth) |
| Frozen investigations and audits | `docs/archive/` (load only for named evidence) |
| Bilingual EN/FR operation | `docs/developer/french-review.md` |
| Release/version operation | `scripts/release/README.md` |

### Documentation ownership rules

- Do not duplicate protocol text across multiple docs.
- Do not keep stale references to deleted entry points.
- Do not append old status beneath new status in an active document. Replace it; Git owns history.
- Do not create per-question handoffs or agent protocols. Consolidate active context in `docs/development/current-work.md`. Thin task prompts route to canonical runbooks; they must not carry a second installer procedure or mutable preview configuration.
- Do not load `docs/archive/` or `docs/generated/` by default.
- Run `node scripts/verify-documentation-policy.js` after changing documentation routes, authority, indexes, generators, or status ownership.
- When file structure changes, update the repository tree in `README.md`.
- When a systemic rule changes, update this skill and the version history in the same change.

### Shared behavioral invariants — load for the affected runtime capability

- Student activity navigation is a safe, dynamic projection of cartridge metadata: discover levels, topics, and activities from the bank; never hardcode question IDs or invent a course/LMS schema. Keep provider controls, answer-bearing data, the full concept graph, and Tutor analytics outside Student View. **Review as tutor** requires valid Tutor authentication and is observation-only; a role selector must never bypass that boundary.
- Session analytics are server-owned. UI panels may render `/api/start` and `/api/chat` analytics; a privacy-shaped student plane must refresh Tutor View through an authenticated, transcript-free session endpoint. Never invent learning-health metrics from browser-local counters.
- Missing private analytics means unknown, not an empty session. Preserve unfinished work on resume; only explicit zero-turn/zero-progress evidence can authorize empty-session recycling. Snapshot event source IDs and turn ownership must survive privacy shaping. A misconception records observed difficulty, not supplied help; unavailable help records a system limitation, not student deficiency.
- Participation and checkpoint counters do not certify teaching quality. Tutor View must distinguish recorded evidence from unassessed pedagogy; known reply failures override favorable flow labels.
- Saved simulator evidence must preserve tutor and synthetic-student token usage so batch cost analysis is based on provider `usage`, not transcript estimates.
- Strict simulator runtime aborts must preserve the partial transcript, including the aborting tutor reply and session ID; never replace accumulated evidence with an empty log.
- Consecutive graph stalls must escalate an authored concept `recovery_scaffold` even when the student's text is classified as productive; at tier 3, an explicit recovery scaffold outranks generic `solves_*`/factor-step focus prompts.
- A `productive` student move is cognitive progress for live/simulator stale-turn metrics even when it does not yet light a complete concept. Graph-stall escalation remains independently based on graph advancement, so productive substeps avoid false stale penalties without disabling authored recovery.
- Productive text may count as cognitive progress for flow metrics, but positive acknowledgement requires graph progress or validated partial/complete evidence; move classification alone never authorizes praise.
- An explicit quit, refusal, prompt injection, or epistemic challenge cannot override the graph-delta block merely because its wording contains an evidence keyword.
- Concept-graph advancement is server-owned and occurs before LLM generation. Model output may be sanitized and guarded, but it must never authorize a transition or create pending evidence.
- The explicit `graph_stall_recovery` kind is an allowed V7 safety scaffold after three no-delta turns; generic cartridge fallbacks remain strict runtime failures.
- A direct vocabulary question must be answered from an authored clarification without lighting a concept. After uncertainty, a wrong attempt, or “you already asked,” recovery must change the mathematical action or representation; empathy wrapped around the same request is still a loop.
- A matched authored misconception must reach teaching even when its graph node is not active. Reuse assertion ownership, preserve unrelated verified work, and subordinate generic task/brief instructions that conflict with explaining it. Recovery must retain that owner: try its localized correction under the same disclosure/math/repetition checks before generic scaffolds, without retargeting the graph. Check equivalent mathematical forms for adopted contradictions; discussion of a rejected relation is not learner evidence or a new compulsory checkpoint.
- Compare complete requested operations for repetition, not numeric fragments inside reference formulas. Symbolic identity alone does not establish repeated teaching after a vocabulary question. Test the whole definition-to-smaller-task API sequence as well as true repetition negatives; a new guard can pass isolated tests yet block an earlier useful turn.
- A support turn must have one coherent teaching action: do not pair a smaller-task directive with a competing whole-goal scaffold. Explain the learner's requested idea before asking for another result.
- Declared topic boundaries also govern modal instructions, independently of the chosen action verb. A completed-work preamble cannot authorize a new blocked task. Preserve explicit deferral and legitimate authored method explanation; test the full delivered reply, not only its question mark.
- Relevant method discussion may include conversational framing and one closed immediate first-step follow-up without creating a graph checkpoint. Keep the remaining clauses under boundary checks; method permission must not absorb another task, a requested result, or an unrelated topic. Test independently varied positive and mixed-task negative replies.
- Route-comparison intent may be expressed as a question or a clear request (“I’d like to know which sequence is cleaner”); do not require a question mark. A directly linked follow-up (“this order,” “the actual advantage”) may inherit comparison context from the immediately preceding clause. Keep that link bounded; retain negatives for generic “next step” and coordinate vocabulary so unrelated questions are not diverted. A selected route explanation is not proof of student mastery.
- An authored learning-goal introduction may orient a grounded prerequisite task without requesting a downstream answer. Keep goal relevance, actual question scope and surrounding demands separate; permission requires a supported current task or matching method explanation. Test the saved full reply and arbitrary-topic EN/FR unrelated-goal/result-request negatives through the real API.
- Internal-language guards target implementation identifiers and state, not ordinary mathematical vocabulary such as “concept.” Test the exact explanatory reply through the real delivery path; a safe fallback that omits the learner's requested definition is still failed teaching.
- Bind concise answers to the complete task actually asked, not an authored substring or coincident whole-goal value. Freeze verified task ownership with the visible question and preserve scope through current, pending and historical evidence; keep private metadata out of model input. An unresolved task is not unrestricted evidence, and a smaller-task success is not whole-concept mastery. Preserve independently stated valid work.
- A clarification question is not an assertion of its numbers. Use the shared support classification at the assertion boundary, preserve separately stated work, and keep verified task continuity without prescribing an unrelated operation for an unverified task. Never manufacture an incorrect-attempt prompt from a request to explain the tutor's wording.
- Numerical-claim guards must inspect full assertions and use declared tolerances. A correct subcalculation, quotation, or learner attribution cannot hide an adopted wrong whole-result claim; neutral attribution and valid source-backed partial calculations remain permitted.
- Replaying a guard failure means testing the complete observed reply, including its framing and formatting. A relevant authored method/meaning is not a downstream result request; exempt only that framing and continue scanning its body and additional tasks. Never turn the permission into a compulsory recall checkpoint.
- A repair must see the bounded rejected draft as untrusted data and receive a correction grounded in the actual failure. Preserve compact representations when they serve one teaching action. Separate formatting-boundary false vetoes from source errors; never remove an accidental safety block without testing the defect it concealed.
- Source-collection coverage requires explicit authored composition, not coincident sums of unrelated formulas. A uniquely linked additive source may validate a frequency representation; ambiguous or unsupported source shapes carry no inferred authority. Keep explicitly scoped partial teaching legal without making the learner compute the whole result.
- Positional grouping needs exact ordered source identity, not merely an equivalent sum. Share aggregate-roundoff policy without weakening entry identity; exclude quoted/hypothetical/copied claims before admitting group witnesses. A label's digits cannot launder copied evidence. Revalidate frozen task/source/receipt ownership, preserve separately valid groups, and project checked positions to both subsequent calculations and teaching context. Verify the complete real API question/answer continuation; do not call copied correct work a misconception.
- A declared grouping criterion and its members must share a source selector across reply validation and next-answer binding; validating each member as some source value is insufficient. Preserve valid partial groups, duplicates and signs. Delivery occurs before history commit: project checked current-turn receipts with the same provenance exclusions when validating the next operation, without mutating state or adding a repetition checkpoint.
- A referenced calculation must be the task actually adopted in the visible explanation, not merely its only expression. Verify numeric lists and cross-chunk regrouping with source multiplicity and signs. Claims about remaining entries need verified task operands and intact provenance; subtotal coincidence, copied answers, missing history and ambiguous overlapping groups do not establish item identity. Test the exact delivered representation and its next learner answer.
- Distinguish available teaching quantities from demonstrated learning. Source-verified worked equations may supply operands for a new task without creating graph evidence; preserve their source-term witnesses through composition. Reusing a checked fact for equal source entries is legal within the multiset's capacity, unlike inferring cumulative consumption from separate overlapping historical answers. A calculation's included/outside entries are context, not another mandatory learner checkpoint.
- Equivalent collection representations must share source identity across task binding, teaching context and guards, including supported word counts and counted numeral groups. Preserve singleton quantities, multiplicity, signs and decimal notation; never bind a partial arithmetic prefix or quoted task. Resolve supported selectors from authored entries and indirect references from the immediately stated task, not from coincident answers or remote history. Overlapping descriptions of one frequency are not duplicate source entries; test both valid representations and the next learner answer.
- Independently volunteered source calculations need the same scoped validation and retained source witness as answers to asked tasks. Do not grade a valid subtotal against the whole target, or require the tutor to have requested that exact operation. Preserve copy provenance, separately wrong claims, and graph boundaries; test the next calculation and teaching context, not only the classification label.
- Apply source ownership to tutor claims as well as learner answers. A checked named-group subtotal is not a whole-result assertion; an immediately referenced source list is not ambiguous merely because earlier sentences contain work. Exempt only the bound assertion, preserve wrong-frequency/whole-result negatives, and retain separately verified subtotals in mixed learner answers.
- Explicit structural evidence declarations are authoritative; a failed declaration must not become mastery through an incomplete keyword fragment. Keep complete equivalent reasoning and concise independently asserted results valid.
- A declared applied-work implication may satisfy an opening strategy claim without a verbal checkpoint. Bind its child to the actual mathematical evidence and required form; equivalence to an unexpanded given is not proof of expansion. Reuse existing implications and form checks, with arbitrary-ID positives and wrong/copy negatives, rather than adding root-name branches.
- Compose declared quantity evidence only after original task scope and copy provenance are applied. Share the projection with teaching and disclosure consumers; preserve missing/conflicted components and test current-turn versus history recovery. Never require independently proven components to be restated together merely to satisfy a one-message validator.
- A named component task can own a concise answer without owning the whole conjunction. Revalidate that binding against visible history and the current declaration; preserve active-step ownership for generic labels reused later. Number-word normalization must not accept the prefix of an unsupported larger number, and provenance-only success is insufficient without matching disclosure checks.
- Numerical notation normalization must represent wrong values as well as expected values, and evidence/disclosure must consume the same complete-span view. Keep source collections and vocabulary explanations legal; unparsed adopted result notation should request a guarded notation repair rather than silently become a numeric prefix or learner credit. Preserve the original transcript.
- Named verbal result relations must share evidence/disclosure/copy semantics. A correct supplied subtotal remains teaching support, not independent learner work; it may supply an operand for a later new calculation. Do not fix over-credit by prohibiting useful worked support. Keep relative group names tied to an already introduced partition and actual source identity.
- Check complete numerical equalities with the existing safe evaluator, never binary suffixes of longer calculations. Preserve absolute rounding tolerance, signs and precedence. A question on a later line must not erase preceding worked assertions; prove the full reply and its next answer retain source ownership without granting mastery from tutor work.
- Spoken arithmetic and symbolic arithmetic must share complete result-chain validation; a correct prefix cannot hide a wrong spoken RHS. Keep acknowledged calculations distinct from requested operations. A source-validated arithmetic task receipt may prove a declared quantity through its authored relationship without a learner restatement, but never infer that quantity from a coincident result or copied answer. Test current and historical receipt integrity and the complete next question/answer.
- Teaching consumers must use the same normalized declaration boundary as evidence validation. Test legacy/unified format parity with arbitrary concept IDs, both locales and unchanged session state; do not silently fall back to identifier heuristics when a supported capability is explicitly declared. Optional teaching fields remain optional, but malformed declared clarification or recovery content must fail ingestion.
- Equivalent solution sets do not prove distribution or isolation occurred. Declare the required equation form or solved quantity at the cartridge boundary; preserve valid combined work and active concise answers without adding learner checkpoints. Check every claimed result in a quantity chain and reject unresolved contradictory assertions.
- Validate complete student assertions, not extracted authored prefixes. Quantity labels and their digits are context, not extra independent work; preserve copy provenance when adding natural-language or equivalent-form support.
- Admit tentative mathematical work only through the learner-evidence boundary; preserve strict tutor-assertion parsing and explanation exclusions. Filter copied expressions before current, pending, and historical credit, including copies accompanied by unrelated arithmetic; preserve genuinely new transformations.
- Preserve useful explanation when removing unsupported praise. Validate the remaining reply before delivery; exhausted recovery must leave the turn uncommitted and the server available, never manufacture progress.
- Local-model comparison defaults to the fixed 300-interaction bilingual corpus. For the user-authorized English-only expert demo, use the explicit `english_demo` profile: exactly its 150 unchanged English interactions, parent-corpus hash binding and unchanged quality thresholds. Never run French inference for this demo or relabel old artifacts. Profile support alone is not candidate qualification; promotion gates must bind the narrower evidence. Model artifacts never register L3/L4 cartridge evidence or establish mobile readiness.
- Exploratory model artifacts remain under ignored `student-engine/results/`. A desktop artifact referenced by the English production manifest must be preserved under tracked `data/benchmarks/release-evidence/`; the production gate fails when the raw artifact is absent or its hash, runtime, corpus, model, provider, result count, or summary differs.
- English is the active production locale. Keep bilingual field shape, compiler coverage, and deterministic parity intact, but qualified French human review is parked and must not block an English release. A future French release still requires the dedicated human-review gate.
- English production assurance composes bank-wide L0 source clearance, L1 executable evidence, L2 deterministic replays, a current-runtime desktop model artifact, and zero current L3/L4 failures. L3/L4 remain hash-bound diagnostics for changed or suspect cartridges; their stale historical coverage does not justify a blind bank rerun.
- Report desktop and mobile selection eligibility separately. Missing mobile metrics must not negate a passing desktop core gate, and a desktop pass must never be presented as mobile evidence.
- After one full local-model artifact, a deterministic guard/sanitizer/final-fallback change may use exact interaction replay plus hash-bound result merging; prompt, model, provider, inference-setting, or corpus changes require another full run. Response-neutral runtime changes use `--reassess-only`, never duplicate inference.
- Mobile delivery is parked. Preserve `mobile/android-bridge/`, `mobile/ios-bridge/`, and their evidence tooling, but do not build, extend, preflight, or run mobile corpora unless the user explicitly reactivates that product track.
- If mobile delivery is reactivated, native LiteRT-LM proof must still use a device-local OpenAI-compatible endpoint, capture quality and telemetry in the same physical-device run, and require matching Android/iOS evidence before making a cross-platform mobile claim.

- Keep a validated partial-work witness in the existing private answer-task receipt, bound to the original turn and copy provenance. Reuse that witness for composition instead of repeatedly interpreting old prose. Test the emitted task, natural answer, next calculation and remainder together, including changed history, copies, wrong claims and ambiguous overlap; a valid-looking reply alone does not prove an answerable task.
- Resolve quantity question subjects and concise answers through the same cartridge declarations; freeze requested order and declaration/source identity. When migrating a compound gate, preserve source-bound relationship calculations as well as separately stated components. A passing new conversational route never authorizes deleting an older valid-reasoning assertion.
- An adopted mathematical plan must keep its source identity through the answer and next reference. Reuse frozen task ownership, reject silent membership drift, and invalidate stale ownership after an unbound replacement plan. Keep aggregate claims distinct from member lists. Compatibility with older arithmetic tasks requires independent rebinding, never permission to omit source-group metadata.
- Bare and context-qualified answers must share candidate framing and verified task identity. Only the current task directive may supply its label; acknowledgement names completed work. Local arithmetic must respect an already adopted source context, while valid smaller calculations remain legal. Keep parent-context conflicts as red acceptance evidence until delivery and answer binding agree.
- Separate a parent source selection from the occurrences used by a smaller task. Reuse verified operation witnesses and one current-turn receipt projection for delivery and answer binding; validate original history prefixes and explicit concept ownership. Matching source hashes do not replace the missing owner. Test current-turn composition and unchanged session state through the real API.
- Parse mathematical plan declarations independently of the next question shape. Equivalent positional and interval representations must feed the same selection/alias owner; a past subtotal cannot redefine fixed positions. Preserve existing each-group receipts and explicit regrouping. Test both a whole named collection and a genuinely smaller requested calculation, with full reply/answer continuation.
- Validate conversational framing in its complete teaching context. A closed relevant goal linked explicitly to a current prerequisite is not an immediate downstream assignment; stock wording is not a failure when useful content follows. Conversely, valid arithmetic or interval membership cannot certify an extra free-text grouping criterion. Keep unsupported declarations distinct from absent claims at both delivery and task binding; retain precise source errors and neutral alternatives. Test full replies, next answers and unrelated-goal/extra-task negatives.
- Carry adopted teaching intent across sentences. A closed relevant goal transition needs a focused current task, not a prescribed connector sentence. An adopted grouping criterion remains a claim when its operation moves to the next sentence; distinguish discussion/rejected ideas from adoption and prove a supported criterion through the actual selector type. A punctuation-only repair cannot remove the claim's ownership.
- A complete spoken operand list and connected explicit calculation lines must use the existing source-composition owner. Separately conflicting answers are not a chain; already expanded source witnesses must not be reinterpreted as ambiguous subtotals. Verify signed/decimal provenance and the full delivered task-to-answer sequence before accepting a repair. Nominal goal framing still needs the same authored topic and focused-task boundary.

## 4. Development execution and cartridge audit order

### Development-agent routing and interruption-safe work

- The user-authorized fast-development design permits two isolated Hermes roles: synthetic student, and remote tutor inference behind MAESTRO's unchanged provider/teaching/validation pipeline. This is not a second autonomous tutor or permission to share answer material with the student. Verify tools, memory and context isolation. In final-local acceptance Hermes is only the student; the exact local tutor model and digest pinned in `data/benchmarks/demo-candidate.json` must supply tutor inference. Neither Hermes role reviews or approves teaching. Separately assigned factual-preparation jobs may extract synthetic facts, never decide correctness/readiness. Jev flags require independent review; do not reactivate hermes-assess. Test the actual Student response plane and authenticated Tutor evidence. Planned adapters or controls are not operative until verified; active tasks/status belong only to current-work.
- For every feature/change, preserve baseline → read the owning documentation/source → state one hypothesis and transfer test → make one coherent change → test → adjudicate → document/checkpoint → next feature. Reuse unaffected evidence; do not repeat disproven approaches without new evidence. Model-provider swapping accelerates development but never substitutes remote evidence for the mandatory final gate on the pinned local candidate. Preserve schema-version policy and content hashes separately; a shared implementation fix must transfer across supported cartridge capabilities.
- Use Sol as the default coordinator and integration owner. Use Luna for bounded evidence retrieval, routine implementation, focused checks and independent first-pass review; Sol handles coupled changes and verifies decisive evidence. Delegate only when specification plus review costs less than direct completion. Do not run every model for every task.
- Agent profiles are configuration, not proof of actual host selection. Verify the configured identifiers against the user's current model direction and callable host models; record a mismatch in current-work rather than claiming the profiles are current. Use Luna for bounded work. The user's preferred stronger reviewer is GPT-6.1 Sol when available; keep Astra as the bounded read-only fallback if unavailable. Do not confuse GPT-6 Sol with GPT-6.1 Sol. Workers must not redelegate.
- Escalate a specific question to GPT-6.1 Sol (Astra bounded read-only fallback only if unavailable) for an unresolved cross-layer cause after two ineffective repairs, conflicting consequential acceptance evidence, or a necessary architecture/source-authority decision. Supply a compact evidence packet and expected decision; return execution to Sol/Luna afterward. Astra does not poll, narrate routine progress or repeat deterministic checks. A reviewer must not accept its own implementation.
- Use Hermes to offload permitted synthetic lessons, isolated development-tutor inference and factual extraction through existing adapters. Use JEV for bounded structured triage/ranking of evidence worth review, recording inputs, outputs, observed usage and independently checked samples. Do not infer value from cheap calls; stop or narrow ineffective triage. JEV cannot certify mathematics, teaching or release. Neither service is launched merely to fill a role; current permissions/data restrictions remain binding, and final teaching qualification uses pinned local Gemma4.
- Keep one integration owner, at most two spawned Codex workers under the current config and one live lesson/provider run unless separately justified and authorized. Parallelize only independent work with disjoint edits. Save actual model/effort and available usage per task; use deterministic reports without model-generated status summaries.
- Every package needs a requirement ID, inputs, owning paths, permitted edits, observable acceptance check, artifact destination and stop condition. Reuse prior applicable proof before requesting another run. Return material contradictions to the lead rather than implementing around a broken specification.
- Preserve usable findings, changes and evidence at each substantive milestone in existing canonical owners; `docs/development/current-work.md` holds accepted/rejected status and the exact next action. Do not wait for a final answer or create parallel checkpoint documents. Concurrent workers must have disjoint write scopes; only the lead edits shared current status.
- Before changing behavior, record the observed failure, first violated invariant, shared owner and discriminating test. Use the cheapest sufficient verification before new inference. At each material finding, coherent implementation, verification or phase transition, update the canonical state, commit on the dedicated recovery branch, push and verify the remote SHA. A recovery checkpoint may contain explicitly unverified work; it is not a release. Preserve specifically referenced synthetic evidence and required diagnostic tooling in Git when needed for a fresh-session recovery, after a secret/privacy check; never bulk-add ordinary student sessions, credentials or models. Do not merge, publicly release or contact the partner without separate authorization.
- Record observed usage and its scope. Account allowance is not task tokens or worker cost. Missing telemetry is unknown, not zero. No invented model percentages, universal stop thresholds or unmeasured economy claims. Standard service is the default; do not silently enable priority.
- Configuration limits, model instructions and a tested host controller are different claims. Do not claim automatic quota admission, all-worker accounting, interruption persistence or recovery until the actual host integration passes interruption, worker-failure and simulated quota-refusal checks. No provider/model changes to MAESTRO itself follow from development-agent routing.

### Durable-memory execution loop

Use SDD as specification → outcomes → task → one change → evidence → decision. The existing production specification and measurable criteria remain the authority; tracking cannot weaken them.

1. **Resume/reconcile:** Read current-work and its checked project dashboard; verify exact candidate, dirty work, ledger anchor, evidence hashes and selected task. `factory:report` shows current work; `--task <ID>` shows a complete card; `--history` shows original records, never an automatic queue. No general discovery or replay of valid proof.
2. **Specify/select:** Each task needs requirement/outcome IDs, falsifiable acceptance criteria, one accountable owner, dependencies, status, required resources and admitted budget, evidence, blocker/owner, next action and stable issue/strategy ID. A READY task requires verified dependencies. Select the bottleneck most likely to advance a product criterion; no unrelated additions.
3. **Baseline/evaluate:** Use retained failures and independent held-out variations. Keep tutor, settings, grading criteria and comparison corpus fixed. Calibrate automated graders against actual human judgments, preserve disagreement reasons and measure repeat noise; AI reviewers are not human labels. Separate quality, response latency and monetary cost; unknowns are not zeros. Old-candidate performance is not a current speed gain.
4. **Execute:** Use the existing intake/claim/review controls and one implementation owner. State observed failure, shared owning rule, causal hypothesis, allowed paths, discriminating check and stopping/resource limit. Make one attributable change; affected deterministic checks precede inference. Preserve the actual learner question, mathematical evidence, assistance and source/turn identities.
5. **Adjudicate:** Independently review consequential actual results. Retain only credible improvement toward the criterion without unacceptable correctness, evidence, persistence or resource regression. If gain is within noise, revert/diagnose rather than optimize the grader. Two failed repairs close that issue/strategy across renamed tasks; independent causal reassessment may admit a different approach. Never stop the whole release merely because one strategy failed.
6. **Checkpoint/review:** Before admission, after stopping checks, after independent review, and before every handoff/interruption, update the structured task/evidence source and regenerate current-work with `factory:report --write-checkpoint`. Completion requires every criterion verified against its exact evidence; imported historical proof retains original scope/date and never fabricates a factory attempt. Preserve failures/Git history instead of active-looking historical blocks. Push only the authorized recovery branch and verify remote SHA.
7. **Continue/report:** Report exactly `Goal | Verified progress | Problems | Resources | Performance | Decision | Next action`. Separate facts, estimates and unknowns. Reallocate work to the demonstrated bottleneck; ask the human only for product intent, necessary expert judgment, missing access or authority. Continue toward final qualification/delivery; a source pass, process document or selected demo is not the goal.

The dashboard is reviewed at work gates; this does not claim scheduled unattended operation, quota enforcement or complete worker telemetry. Task budgets must be admitted before execution; remaining subscription only, no implicit credits/purchases or renewed historical external authorization.

### Cartridge work only — phases 0–6

Run cartridge work in this order.

### Phase 0 — Source Gate

Before editing a cartridge, locate the exact source question and the exact source solution.

Use the original source documents listed in Section 1. Do not infer source text, diagrams, choices, or answer keys from the cartridge alone, old notes, simulator output, or memory.

For DOCX sources, inspect OMML formula tokens in `word/document.xml` and resolve embedded diagrams through `word/_rels/document.xml.rels`. Flattened Markdown or plain-text extraction may locate a question, but it cannot overrule the original formula object or media attachment.

Verify against source:
- `question_id`
- `problem_text`
- all MC options, if present
- diagram labels and givens
- `final_answer`

If any of these do not match source, stop and mark the issue `CRITICAL`.

If the source question, source solution, and exact math disagree, record the active conflict and stop condition in `docs/development/current-work.md`, route it through FC-00 in `docs/debug/delivery-failure-classes.md`, and link any detailed dated adjudication under `docs/archive/adjudications/`. Do not create a per-question active debug log or tune evidence keywords, simulator prompts, or final-answer validation to hide the conflict.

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
- If a leakage pattern is deterministic evidence for an already-`LIT` concept, the simulator evaluator must not count its later repetition as leakage; earned intermediate work is not answer leakage.

### Phase 3 — Concept Graph Audit

Rules:
- `depends_on` must form a strict DAG.
- Follow the declared graph roots; the compiler permits multiple roots. `understands_goal` is a convention used by some runtime logic, not permission to rename roots or infer every prerequisite from an answer. Verify implications against their learning claims.
- final-answer concepts belong at the end of the graph.
- Concepts must be granular enough that one statement does not light half the problem.
- Do not add process-only concepts that force a student to restate work already proven by the source-valid answer path.
- Learning evidence belongs inside the resolution. Do not add automatic self-report, restatement, or reflection interviews as completion requirements; use authored explanations and responsive support without turning the concept graph into a compulsory question script.
- Teaching granularity is not a safety verdict. Permit a source-valid intermediate operation or a complete-step question according to learner need; reject wrong mathematics, disclosure, downstream drift, or repeated earned work rather than requiring every question to request the whole result.
- If a student gives source-valid downstream work before a prerequisite unlocks, the engine should retain that evidence and apply it once dependencies are met; do not make the student repeat the same work.
- Short keywords need boundary-safe matching.
- Single factors or short math fragments are only valid evidence when boundary-safe and not reused by another step; prefer full source-valid factored forms.
- Each concept should have multiple robust evidence phrases, not one brittle substring.
- Prefer declarative validators over keyword expansion for core math: `proportion_validation` (sine_law/trig_ratio/product_formula/solve_relation), `rational_form_validation`, `evidence_requires_numeric`. Shared lib: `hasProportionSetupEvidence`, `productFormulaEvidence`, `snapshotBlockedStepTurn` (tests real getNextBlocked + builders). Extend `lib/proportion-evidence.js` + `lib/concept-evidence.js`. Keywords secondary.
- Known misconception keys are deterministic gates for blocked concepts. If a cloud tutor accepts a matched wrong route, fix the misconception routing or key before adding prompt prose.
- An affirmed wrong multiple-choice option must route through the blocked answer concept's declarative letter correction before any tutor LLM call.
- After a student earns the exact final expression, the tutor may name its matching source option and request letter confirmation; do not loop on hidden simulator choices.
- Neutral orientation that mentions reading answer choices is not a premature choice prompt when the actual interrogative clause asks only about prerequisite content; choice blocking must inspect the question clause, not unrelated preceding prose.
- A claim-guard rejection must retain the active concept in its safe fallback prompt; never replace it with a context-free repeated question.
- Factor-step contract fallbacks must ask for the complete factorization of the current expression; a generic “what math line proves it?” prompt is intentionally rejected as unfocused.
- Complete-factorization guard language and final fallback copy must be valid in both English and French; never expose raw or English concept IDs in French student output.
- A tutor may neutrally acknowledge that a student correctly checked whether a candidate satisfies a condition without claiming graph progress; this diagnostic-check wording is not mastery praise, while “correctly calculated/found” remains progress-bearing acknowledgement.
- Misconception keys must be phrase-specific wrong assertions. Do not use bare values or fragments if correct reasoning can mention them as givens, intermediates, or rejected alternatives.
- For cancellation or simplification synthesis concepts, factorization-only work is not enough. Require explicit cancelled factors or the resulting simplified expression before crediting the synthesis.

Questions to ask:
- Could a lazy "idk" light anything?
- Could one vague sentence light too many concepts?
- Is any concept covering multiple problem phases that should be split?

### Phase 4 — Diagram Audit

If the question has a diagram, apply the SVG protocol in Section 5.

### Phase 5 — Simulator Gate

Do not mark a substantial tutoring change complete until the verification gate named by `docs/development/current-work.md` passes. For cartridge work, the simulator command below is the normal focused check when that gate applies; it is not a universal preview or release requirement.

Default focused simulator command:

```bash
node student-engine/run.js -p all -q <id> --save --quiet
```

`-p all` intentionally means the canonical focused proof for one changed or suspect cartridge. Use expanded, failure-mode, stress, or repeated-trial simulator matrices only when an identified risk requires them.

For an explicitly scoped expert preview, follow its frozen cases and personas in `current-work.md`; do not expand to every simulator persona or treat a Hermes lesson as simulator evidence (or vice versa) unless that active task requires it. The exact pinned local-model check remains a distinct gate when the active preview plan requires it.

Cost and scope gate:
- Per-question `-p all -q <id>` is the normal proof for a changed or suspect cartridge.
- Full-bank batches such as `--batch sec3`, `--batch sec4`, all-question stress audits, or repeated trials across an entire bank are exceptional cluster diagnostics, not the normal English release gate.
- Do not start a full-bank batch unless the user explicitly approves that release or cluster gate in the current work context, or the current task explicitly names that full-bank gate.
- If current-code targeted proof already covers the observed failure class, use that proof and keep the full-bank gate pending instead of rerunning the whole bank.

Acceptance target:
- completion rate at least `90%`
- concept mastery `100%` for a lesson that actually exercises every authored method; a verified declared alternative route may complete with unused methods unassessed. Do not manufacture mastery to satisfy this legacy metric.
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
- If a systemic rule changed, update this skill and `CHANGELOG.md` in the same change.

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

- Before granting current or deferred final-answer evidence, retain whole-turn choice adoption alongside any task projection. A shortened fragment must not override an explicitly adopted contradictory answer; preserve separately correct mathematics and legitimate wrong-to-correct revisions. Old provenance-free pending flags require a separate migration decision, not a claim of retrospective validation.
- Internal topic-name matching may prioritize a direct clarification, but must not hide all other guard-safe authored explanations from the model. A confidently asserted misconception may be classified as productive rather than support-seeking; eligibility cannot require the learner to ask for help. Prove candidate availability and actual selection separately; neither grants learning evidence. A correct final answer can coexist with a substantive unresolved question, even after an earlier confirmation request.
- Source-selected teaching is the bank-wide default, not a per-question pilot opt-in. Sampling bounds live verification only. New cartridges use the same contract without an enable flag; reuse source-authored support under unchanged mathematical/disclosure guards and test held-out questions. Existing alternative-solution declarations remain capability-specific data, not a separate delivery engine.
- Route-comparison selection must bind the named technique and comparison/necessity cue to the same explicit question. Generic words such as “step,” a coordinate label such as “y-coordinate,” or “need to” alone are not evidence that the learner is comparing solution methods. Preserve short follow-up questions only when they explicitly refer back to a nearby named-method comparison; test both the false-route negative and a valid comparison.

- In authored-selection delivery, source-check student-facing support and render it unchanged after strict catalog selection. Never treat internal teacher instructions as student copy or expose unearned route results. Fewer hallucinations alone do not prove responsive teaching: verify the actual learner concern, valid alternatives and same-session Tutor report.

- Field ownership precedes text safety: `strategy_overview` is planning context, not a fallback student explanation. A route may supply its explicit `teaching_explanation`; absent that, retain eligible learner-facing clarification or record unavailable support. Authored provenance alone does not establish audience or relevance.

- A method name is not a demonstrated mathematical relationship. Keep declaration/keyword compatibility explicit and preserve valid verbal and evaluated-form witnesses when narrowing false credit. A working-pair declaration is not an exhaustive list of geometric facts: an undeclared additional relation is not wrong by absence. Test declared contradictions and separately valid context rather than obeying an unsupported reviewer verdict.

- When the active task operates or changes a calculation-service delivery path, render the service's executed mathematical expressions unchanged. Bind actions to declared quantity relationships and earned availability, not model-supplied replacement values. Validate the map against existing evidence owners. A free language-only paraphrase was observed to turn a checked fraction rule into incorrect prose, and native tool selection was ignored. The earlier experimental workspace used a simple action/question JSON contract and rendered both the checked rule and calculation without that second pass. This historical implementation observation does not activate that workspace or require introducing its architecture into another candidate. Test useful help, rejected protocol bypass, alternative routes and actual model relevance; exact arithmetic alone does not certify teaching quality.

- A generated calculation can be wrong inside a question without asserting an equality. Reuse source expressions and the safe evaluator for bounded mathematical reference checks without granting learning evidence. Test incorrect operands as well as explicit false equations, and separately test meaning/quantity ownership: individually valid numbers do not make a reasoning chain valid. Rejecting a bad draft is insufficient if a valid explanation is also blocked; preserve both live negatives and positive counterexamples before deployment.

- When the active task uses or changes the opt-in expert-pilot clarification route, keep it delivery-only: preserve mathematical/disclosure validation, bind clarification to the learner's actual message, never grant evidence from the generated reply, and label tutor uncertainty separately from student error. Pilot evidence is not production qualification.
- Final visible-text rejection must reach the same bounded recovery owner as initial draft rejection. Keep local contract errors distinct from provider failures; never repeat evidence evaluation or recursively recover an invalid recovery reply. Test forced post-transformation rejection and failed-turn rollback, not only a successful model sample.

The concept engine is deterministic and monotonic.

Mathematical truth is a whole-turn contract, not an active-step permission. Validate adopted named results against their existing quantity declarations before endorsing a calculation, including volunteered downstream work. Preserve scoped acknowledgement of separately correct work. An unsupported expression or a fragment detached from its mathematical subject is UNKNOWN, not proof of a student misconception. Reuse the same ownership status for teaching and Tutor reporting; verify the real exported event, not only a helper test.

A correct downstream result cannot immunize a separately named wrong quantity in the same turn. Use existing declared quantity context when applying mismatch exemptions, and preserve legitimate downstream-only answers as negative controls; test another domain and reversed claim order.

- Server-owned evidence checks and validators are the only graph authority.
- The LLM produces bounded tutoring language; its output cannot authorize or create evidence.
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
- Tutoring must end cleanly after mastery; any reflection is optional, not another completion requirement.
- Completion language requires server-verified lesson completion: `all_lit` or an accepted declared alternative-solution receipt. Keep any reflection optional; never imply mastery of unperformed methods.
- If the tutor accepts work but `lit_count` does not advance, first verify that the current turn contains new, eligible, uncredited evidence for that concept and that no declared alternative-route receipt legitimately completed the lesson. Only then investigate tutor/graph desynchronization. Already-lit work and valid alternative-route completion need not increase `lit_count`.
- Avoid endless post-mastery conversation loops.
- A verified alternative solution may close a lesson without mastering every authored method. Require cartridge-declared, source-equivalent, learner-owned intermediate and final proof; keep `all_lit` literal and unperformed skills unassessed. Verify delivery, save/resume and Tutor View together. Do not manufacture mastery to accommodate a valid route.

## 8. Install and Launch Cleanliness

MAESTRO should have one installer engine and one launcher engine.

Current rule:
- `install.py` is the only installer implementation.
- `start.py` is the only launcher implementation.
- `start.py --stop` is the only runtime-shutdown implementation. Windows repair, uninstall, and the Start-menu **Stop MAESTRO** shortcut must delegate to it, with process discovery only as a fail-safe.
- Shutdown may stop the MAESTRO launcher, server, and duplicate runtimes rooted in the install directory. It may stop Ollama only when MAESTRO recorded ownership of the process it started; never kill a pre-existing Ollama service.
- Windows uninstall may delete only the validated per-user `Programs\\Maestro` target. Remove a local model automatically only when MAESTRO recorded the exact name and matching digest as downloaded by this installation; pre-existing or changed models are preserved unless the user explicitly selects the named pre-existing model. Never remove Ollama itself or unrelated models.
- Native installer self-tests must prove both sides of the lifecycle: healthy installed launch and complete shutdown with the server port and PID record released.
- An isolated lifecycle test must use the same reserved port for launch and stop, even while the regular installation is running. Permission-denied probes inside an agent sandbox are not evidence of a Windows product defect; verify in the actual permitted execution context before changing termination behavior.
- `.bat` and `.sh` files are thin bootstraps only.
- A planned replacement of the local server is a successful handoff when the new PID becomes healthy; never surface it as a launcher crash.
- User-facing install phases must say what is happening and where local data goes. Privacy copy must distinguish default local Ollama from opt-in cloud providers.

If you introduce a new entry point:
- it must be a thin shim, not a second implementation
- it must not drift from the shared Python engine
- if it replaces an older entrypoint, remove competing active authority; preserve required evidence and respect the user's deletion constraints

The same cleanliness rule applies to skills and docs: one canonical rules file, not parallel versions.

For an explicitly scoped expert demo, prioritize a complete student lesson and its trustworthy Tutor debrief as one acceptance milestone, followed by the exact installed artifact. Reuse focused proof; do not let successive parser/guard edge cases displace that delivery outcome. Unassessed methods and recoverable uncertainty are legitimate; false learning evidence, uncorrected critical mathematics and persistent loops are not. A new defect requires a delivery-impact decision before another repair package, not automatic scope expansion. User-authorized pilot scope governs over legacy broad simulator targets; counts never replace transcript and tutor-output review.

## 9. Completion Checklist

Before closing work, verify all of the following.

### Code and behavior

- the edited path works end to end
- no superseded files remain in place
- the runtime path is still singular and understandable

### Documentation

- `README.md` reflects file structure and entry points
- `docs/user/installation.md` reflects the current install and start flow
- `CHANGELOG.md` reflects the change, including any systemic rule correction

### Rule capture

If the fix revealed a repeating failure pattern:
- add the rule here
- keep the wording short, direct, and reusable

Do not let hard-won rules live only in commit history.

When valid work passes isolated evidence checks but stalls in a lesson, reproduce the exact history and task receipts before changing matching. Declare quantity ownership in cartridge data; keep adopted/quoted/negated misconception interpretation shared by progression and tutor guards. Preserve mixed contradictory claims as negatives and corrected work as positives.

Source-linked calculation witnesses must reach both concept evidence and solution receipts; noun aliases alone must not gate a proved relationship. Keep full-chain/provenance checks and hash all changed evidence declarations. Alternative-route completion must use the same concern-aware close owner as canonical completion; mathematical success cannot silently erase an unanswered question.

Confirmation intent is not evidence of correctness. Share its classification across teaching and completion; preserve decimal-bearing method questions as whole clauses. Record the actual response path during local-model tests: a cartridge-only close cannot establish model-generation quality, even when the configured local model is correctly attested.

When the model sees a correct authored explanation but keeps redirecting to its current step, test competing instruction priority before adding more prose. Make the learner-requested explanation the authoritative teaching task, not an extra reference block. Keep delivery formatting consistent with that task: a useful explanation need not end in a question. This never grants mastery or disables mathematical validation; preserve source and guard counterexamples separately from live teaching acceptance.

Future-result disclosure cannot depend on praise wording. Reuse explicit quantity ownership while preserving source givens, earned values and non-adopted statements. Report missing declarations as coverage gaps; a guard change alone does not supply the cartridge data it needs.

Source names identify mathematical objects, not accepted student phrases: retain both ray orders for a declared angle without equating different rays at the same vertex. Preserve contiguous owned calculation continuations through every evidence handoff; validate complete supported expressions before flattening them. Operand membership is not operation correctness. Reconcile an old green test's actual witness before calling stricter ownership a regression: it may have credited an unrelated coincident number.
