# MAESTRO — audited delivery goal and current work

> **Question answered:** What is already known, what must be preserved, and exactly what remains to deliver a credible Windows expert demo?
> **Type:** Mutable current-state snapshot
> **Authority:** Sole documentation authority for active engineering priorities and resume context
> **Updated:** 2026-09-20; E1–E4 reporting/UI closure verified locally. First Hermes lesson exposed answer-negation overreach; shared correction passes exact replay and preserved negative controls. One affected live re-test underway; no preview acceptance yet.
> **Decision:** EXPERT PREVIEW NOT READY; qualified production promotion remains blocked. Execute the bounded preview tasks below, not the deferred broad campaign.
> **Execution:** Isolated diagnostic server on port 3131, PID 7944 (verify before reuse); installed snapshot/shared Ollama untouched. H3 affected S4Q06/challenger re-test in `preview-20260920-six-r2/`; do not edit runtime while it runs. JSON "running" alone is not proof of process state.

## Goal — the instruction to give the next agent

Deliver a clearly labelled private Windows English expert preview that Joe can use to assess useful tutoring and trustworthy information about what to reinforce in class, including unfinished work. Preserve existing implementation and evidence. Shared fixes apply to all 47 cartridges; initially verify six student sessions across three domains plus the unfinished-session Tutor journey. Use pinned Gemma4 and the existing remote Hermes student harness; factual preparation offloads remain separate from student generation and independent review. Follow the task-level SDD below without restarting discovery, forcing completion or chasing perfect prose. The existing 24×4 matrix and 150-English model gate remain broader production qualification, not claims made by this preview. Deliver the exact tested artifact, honest limitations and Joe's guide through the supported private-preview path.

This is a tutoring-company homework product, not merely an answer solver. Its commercial value is the connection between the learner's actual work and actionable Tutor insights. Numerical success alone does not certify conceptual understanding; tutoring errors must not be reported as student weaknesses.

## Current verified snapshot

| Item | Observed state / implication |
|---|---|
| Canonical checkout | C:/Users/PC-02/Documents/Maistro; branch `fix/teaching-evidence-recovery`. |
| Installed snapshot | C:/Users/PC-02/AppData/Local/Programs/Maestro is a separate deployment, not the source workspace. Do not overwrite it during diagnostics. |
| Recovery commits | `9835667` preserves inherited implementation/required fixtures; `e46dfd9` preserves collection-evidence and mathematical-adjective fixes. Neither is a release. |
| Uncommitted product work | Preserve prior `concept-evaluator.js` answer gate/provenance tests. New E1 changes in analytics/completion/recovery event owners and debrief tests; E2 in existing UI, EN/FR strings and UI verifier. Other dirty files include documentation; inspect status, do not reset/stash/clean. |
| Current source runtime | `db435a8dac57a705fed0ca86186e15fab3ae24cb65faa032ccddfaf9afa014e0`, restarted and frozen for H3. Previous `9ef3c224…` first preview lesson failed teaching; earlier `c80855ed…` is historical. UI is checked separately; runtime identity is not an installer checksum. |
| Tutor candidate | `gemma4:e2b-it-qat`; digest `07ea59a474013479c8b6b802bef095c40e964a1d776ba02f264c0e30e1aede0c`; Q4_0, 4.6B, 4,336,358,185 bytes; local profile, reasoning none, English. Read machine authority in `data/benchmarks/demo-candidate.json`. |
| Configuration versus qualification | Gemma4 is prepared in provider/Windows configuration. Historical qualified production evidence is Gemma3n; its nine artifacts remain history. Prepared Gemma4 is NOT qualified or newly shipped. |
| Qualification | `IN_DEVELOPMENT`; English-only profile `english_demo`, **0/150** interactions; publishing blocked. The 300-row bilingual parent is not authorization for French inference. |
| Behavioral acceptance | Broader production matrix: **0/96 independently accepted cases**, deferred. Immediate preview: first S4Q06/challenger recording FAIL_TEACHING despite four-turn completion; affected re-test pending, other five not run. Diagnostics remain reusable, not relabelled. |
| Hermes | C:/Users/PC-02/AppData/Local/hermes/bin/hermes.exe, remote `upstage/solar-pro4:free`, student actor only. It is separate from MAESTRO's local model. Missing PATH does not mean missing installation. |
| Concurrency | Last observed Ollama load: one inference slot, context 4096. Maintained harness has a one-live-lesson lock. Overlap student testing with independent review; do not bypass the lock or claim concurrent inference has been validated. |
| Installer | Engineering artifact exists: `dist/Maestro-6.10.2-Windows-x64-Setup.exe`, 61,445,298 bytes, SHA256 `67073fc1944bb89c8db665db88e519d1641695b396abaa497fdb7882d2a03df1`. Its runtime `51a23ece…` is stale. Self-test passed; it is unsigned and NOT a deliverable candidate. |
| External state | Git origin is configured to ElefanteAI/Maistro. No private candidate delivery is verified. Do not infer remote push, CI, signing, ARM64 or pristine-machine testing from local commits. |

## Evidence and coverage

These are registry observations, not a new source audit or proof of natural teaching.

| Evidence | State |
|---|---|
| Bank | `47` cartridges, `312` concepts |
| Source/L0 | `47/47` cleared: `41` verified, `6` adjudicated |
| L1 | `47/47` green |
| L2 | `47/47` green; 188 executions, 588 canonical turns; mechanical evidence only |
| Capability declarations | 312 covered; 161 structured/answer, 151 language/manual, zero unsupported. "Covered" does not mean every concept has a semantic or mathematical proof. |
| English production gate | Current-runtime `150`-interaction Gemma evidence is pending. Live teaching acceptance is RED. Prompt, generation, model, provider, inference, or corpus changes require a full run; only response-neutral changes may use reassessment |
| Exhaustive registry | `0/47` certified, `47` pending, `0` source-blocked; diagnostic, not the English release gate |
| Behavioral registry | L3: `0` pass, `0` fail, `46` stale; L4: `0` pass, `0` fail, `34` stale |
| Current certification workload | `188` sequential runs for exhaustive currency; not automatically authorized or the next action |
| French review | `0/2,659` provenance fields reviewed across `0/47` complete cartridges |
| French disposition | Parked. Preserve bilingual schema/guards; do not run French lessons or require French human approval for this English demo. |

### Historical record inventory — reuse before new inference

Structural inventory counts actual lesson records with turns and a question/cartridge ID, not every JSON file.

| Family | Observed contents | What it can establish |
|---|---|---|
| `data/benchmarks/lessons/` | 86 lessons: S3Q02=53, S4Q06=14, S4Q17=19; 29 matching Tutor export files. 16 raw question/persona-name pairs include aliases. | Extensive but concentrated iteration, not 96 distinct accepted cases. |
| `data/benchmarks/bank-recordings/` | 192 structurally identified lessons among 211 non-export candidate JSONs examined: 109 completed, 46 incomplete, 28 incomplete_with_errors, 6 aborted_preflight, 3 raw running. | Wider historical coverage, multiple runtimes and reruns. Raw running can be interrupted; inspect claims/pause/process evidence. |
| Historical bank progress | `english-all-20260913-run2/progress.json`: 188 slots, 137 recordings, operator-stopped, NOT_REVIEWED, qualification false; `unified-transfer-20260913-run2/progress.json`: six-question/four-persona diagnostic selection. | Existing breadth/failure discovery; neither is present-runtime acceptance. |
| `student-engine/results/` | Inventory found 95 JSON artifacts, largely provider traces/incidents rather than complete lessons. | Reproductions and causal evidence. Not 95 accepted lessons. |
| Named `tmp/` artifacts | `tmp/m2-frozen-gemma4.json`, `tmp/m2-frozen-gemma3n.json`, `tmp/m2-frozen-exchanges.json`; earlier `tmp/probe-exhausted-turns.mjs` and `tmp/srv3129.err.log`; build metadata/logs and `tmp/build-venv`. | Comparisons, deterministic probes, failure logs and build tooling. Existence/tracking must be checked before reuse; tmp is never execution authority. |

The historical "96/96" claim meant eight rounds of twelve scripted delivery cases. It is NOT the current 24×4 matrix, independent pedagogical approval, or statistical confidence. The 24-question selection is a frozen coverage commitment, not a proven population error bound. Count unique manifest cases, not repeated runs.

Personas are steady/normal, low engagement, challenger and misconception. Legacy IDs `normal`, `lazy`, `challenger` and `misconception` remain for compatibility; steady/low_engagement are aliases. Do not rename IDs independently of manifests. Hermes must respond as the student, not score the tutor; persistent persona beliefs alone are not proof that useful teaching failed.

## Reuse ledger — what was learned and what is actually verified

All September 20 diagnostic directories below are under `data/benchmarks/bank-recordings/`. Preserve raw transcripts, authenticated exports, authorizations, immutable claims and reviewer disagreements.

| Work / artifact | Accepted finding | Reuse / remaining boundary |
|---|---|---|
| Original user S3Q01/S3Q02/S3Q15 logs; S3Q09 arithmetic incident | Repetition, discarded valid work, wrong mathematics, unsuitable recovery and misleading assessment were real observed failures. | Regression corpus and product intent. They do not establish which current model/version still fails. |
| `diagnostic-20260920/` | S3Q02 normal useful two-turn diagnostic; S4Q02 falsely credited copied signed values/wrong order. Baseline patch preserved. | Reuse exact failures; do not restart S3Q02 discovery. |
| `…-collection/`, `…-close/`, `…-catalog/` | Typed collection proof replaced keyword credit; later full lessons exposed lost final concerns, unavailable explanations and task-scope evidence loss. | Individual repaired contracts are not full lesson acceptance. Read each review before rerunning. |
| `…-evidence/` | Aborted after independent review exposed over-credit from a numerical question plus unrelated prose. | Aborted-by-orchestrator sidecar overrides raw running status. No completed/export claim. |
| `…-witness/` | A confidently wrong belief hid unused, guard-legal explanations; topic words falsely credited a conceptual opening. | Shared catalog eligibility repaired. Numerical ordering proves application only, not arbitrary conceptual understanding. Tutor wording was bounded accordingly. |
| `…-application/` | Correct T7–T9 calculations/order lost through clause/task projection; "perfect linear relationship" falsely treated as learner praise. | Commit e46dfd9: intact collection ownership; mathematical adjective versus actual praise. Provenance and transfer negatives preserved. Do not rewrite misconception dispatch: that hypothesis was falsified. |
| `…-ownership/` S4Q02 | Four useful mathematical teaching turns, then USER pause during fifth generation. Replay found considered C could become pending evidence despite adopted B. | Latest shared answer gate is implemented/uncommitted, exact red-before/green-after and cross-question negatives pass. No fresh full affected lesson proves end-to-end closure. |
| `…-ownership/` S3Q07 | Completed in two turns; source cone formula recorded as assistance, later application distinguished correctly in export. | Root + independent Sol diagnostic PASS; exact hashes in review.json. Older runtime 78a099…; do not relabel as current release evidence. |
| `…-transfer/` S4Q06 | Two-turn completion on c80855ed…; original mathematics is retained at T1. Redundant follow-up and completion concern remain. Export calls unresolved concern "Explanation supplied". | Latest reporting blocker; see open decisions below. Completion counter is not acceptance. |
| Existing bank guards/validators | Source-first compilation, typed relationships, alternative routes, whole-assertion math checks, evidence provenance, repetition/recovery and mutation protections have substantial reusable tests. | Preserve working boundaries; no rewrite or blanket guard relaxation. Latest focused observed results: provenance 92, S3Q02 reconciliation 20, completion 13; earlier runtime/capability checks green. |
| Windows self-test | Existing installer can package, launch an isolated installation and stop it. | Reuse build pipeline. Upgrade, model ownership/uninstall and exact final artifact journeys remain unverified. |

### Current open decisions, in priority order

1. **Truthful Tutor reporting:** E1 now separates unavailable help and observed misconceptions from actual supplied support; source IDs survive privacy-shaped snapshots; completion/recovery events use the current turn. Debrief, completion (13) and provenance (92) checks pass. Independent Luna review caught an unlit-misconception follow-up still claiming help: corrected with a BLOCKED negative control and neutral recorded-difficulty reason. E2 renders unresolved concerns prominently and all details in an expandable list. Browser/persistence and fresh Hermes acceptance remain open.
2. **Answer ownership:** first new preview lesson proved repeated rejection of correct work (messages 2–7), not merely a single clarification. `optionNegatedNear` scanned unrelated method-question negation across sentence boundaries. Shared clause scoping now preserves an immediate explicit declarative rejection while excluding a separate method question. Exact saved T1/T2 and S4Q02 transfer are green; provenance 92/92 remains green. Initial clause-only change broke a real historical rejection control and was corrected before live use. Independent Luna accepted the narrow fix; live H3 remains pending. Do NOT turn a mathematical variable A into option evidence; that earlier shortcut remains disproved.
3. **Current integrated misconception flow:** latest S4Q02 is user-interrupted, not a failed completed lesson. Earlier twelve-turn stalls are historical failures with subsequent shared fixes. Reuse four saved turns and exact replays; authorize another full affected lesson only to answer the remaining integration question.
4. **Legacy pending evidence:** old boolean pending flags lack provenance. The new contradiction gate prevents new faulty evidence but does not migrate existing flags. Fresh candidate sessions are required for proof. Upgrade must either safely reconcile legacy pending state or disclose and provide an explicit new-activity path without deleting saved history.
5. **Preview versus promotion:** tasks B–D own the immediate six-case preview and exact Windows journey. Broader qualification/sample requirements remain open and deferred, not solved by diagnostics.

The audit corrected a reviewer claim that no runtime hash existed: c80855ed… was measured for the pre-E1/E2 tree, not the current edited tree. Use measured metadata, not reviewer confidence.

**Model identity is not model use:** the latest S4Q06 transfer records both replies as `local-fallback`, null per-turn usage and zero exported model tokens. It tests the integrated source-selected route, not Gemma4's generated teaching. Keep delivery-path evidence separate from model qualification; do not credit model fluency from a pin alone. The transcript review and retracted diagnosis are preserved in that directory's `review.json`.

## SDD — expert-preview design

**Status: EXECUTING; E1/E2 implemented, live acceptance pending.** This replaces the earlier T0–T4 broad-release sequence. The immediate deliverable is a bounded Windows English expert preview. Six lessons do not satisfy the unchanged 96-case/150-interaction production gates.

### Product scope

Joe must be able to observe useful tutoring and identify what to reinforce from authenticated Tutor View, even when the learner cannot finish. Shared changes apply to all cartridges; sampling limits proof, not implementation.

Reuse the current model, source-grounded cartridges, evidence engine, events, snapshots, UI and installer. Do not redesign the architecture, compare more models, rebuild personas, run French inference, introduce mobile work, or start a broad live campaign. Minor wording imperfections are not tasks unless they impair teaching or truthful interpretation.

### D1 — one evidence-to-Tutor path

Reuse: learner turn → validated work/support events → session analytics → saved insight snapshot → authenticated Tutor View/history. No second scoring engine, browser-invented diagnosis or ungrounded LLM assessment.

| Information | Required meaning | Existing owner |
|---|---|---|
| Demonstrated work | Actual concept/result, evidence turn and assistance ordering; application is not automatically independent mastery. | Evidence owners and buildTutorDebrief in lib/session-analytics.js |
| Assistance | Help actually supplied, when, and any later evidence. Unavailable help is not supplied; later help cannot discredit earlier independent work. | Existing event producers, lib/completion-close.js and analytics |
| Remaining difficulty | Observed unresolved attempt or concern, with its source/event reference. Distinguish observation from tentative interpretation; a question alone is not a misconception. | Existing misconception/support events and unresolved_support |
| Unassessed material | Unattempted/unused methods are neither wrong nor mastered. A final correct result may coexist with an unresolved concern. | unassessed, graph evidence and solution receipts |
| MAESTRO limitation | Failed explanation, delivery or interpretation shown separately from student difficulty. | Existing uncertainty/recovery events |
| In-class action | Specific check grounded in observed work/support, with evidence limitations stated; not a diagnosis from one mistake. | Existing follow_up and source-owned concept descriptions |

**Confirmed starting gaps:** the latest S4Q06 export calls unavailable help "Explanation supplied"; the Tutor lens does not directly render unresolved_support. Fix the shared classification/projection rather than adding a question-specific label.

**Already implemented:** server.js persists insight snapshots after accepted turns, including session_progress for unfinished lessons. Reuse it; verify save/history/reopen rather than building storage again. The architecture document's completed-only description must be corrected after verifying actual behavior.

### D2 — incomplete work and privacy

A student may stop without completing or understanding everything. Preserve their actual work and uncertainty without manufacturing mastery. A voluntary stop can be legitimate; stopping because MAESTRO loops or breaks is a product failure. A learner may retain a misconception despite relevant, correct help.

Each Tutor claim must have an existing turn/event/source reference. Preserve transcript-free production snapshots and authenticated access. Do not start storing raw learner text or uploading real student data to Hermes to make a nicer summary. When existing events lack detail, expose that limitation instead of inventing an explanation.

### D3 — visible Tutor experience

Use existing cards/history, not a new dashboard:
1. recorded work, including assistance status;
2. help supplied and subsequent work;
3. unresolved concerns and MAESTRO limitations;
4. the next grounded in-class check, with unassessed material clearly distinct.

Keep the overview concise; unresolved items must not disappear because a three-item summary is full. Reuse an existing detail path or a small expandable list. Student View and invalid Tutor authentication must not expose these insights. JSON correctness alone is not acceptance: inspect the rendered current-session and saved-history views.

### Requirements and two-sided acceptance

| ID | Positive proof | Negative / boundary proof |
|---|---|---|
| R1 — Recognize work | Correct, partial and alternative reasoning survives the turn and appears accurately. | Questions, copies, rejected options and conflicting adopted answers do not gain false credit. |
| R2 — Useful tutoring | Help addresses the actual difficulty and changes action/representation after unsuccessful help. | No repetition of earned work, compulsory reflection or persistent dead end. |
| R3 — Honest stopping | Unfinished work retains evidence, concerns and an available next action. | No invented completion; a limitation-only loop is not successful teaching. |
| R4 — Trustworthy Tutor | UI, export and snapshot agree on work, assistance, unresolved points and time order. | Unavailable help is not supplied; unassessed is not deficient; system failures are not student weaknesses. |
| R5 — Shared applicability | A fix transfers to another question/domain and preserves applicable bank-wide checks. | No question-ID engine branches, answer-phrase whitelists or demo-only behavior. |
| R6 — Exact Windows preview | Tested artifact launches the intended configuration and preserves the Student/Tutor/save/lifecycle journey. | Wrong identity, broken auth, unsafe uninstall or a substituted untested artifact blocks handoff. |

### Good-enough threshold and release boundary

Preview acceptance requires six independently reviewed student sessions, a verified unfinished-session Tutor journey, applicable deterministic controls and the exact Windows artifact. Use existing review outcomes where applicable; graph completion is not mandatory. Operator-interrupted evidence remains partial, not a fabricated learner-stop pass.

Must-fix: wrong tutor mathematics; endorsement/credit of adopted wrong work; protected answer leakage; persistent unhelpful loops; misleading/missing essential Tutor evidence; broken Windows/auth/save journeys. A persistent loop means three successive replies to the same difficulty without meaningful new help, relevant action or usable exit despite trouble signals.

Can-document: concise prose, imperfect pacing, one recovered misunderstanding, bounded inability to answer a conceptual question and unassessed methods. A lesson repeatedly declining help does not pass by avoiding an HTTP error. No population confidence claim follows from six cases.

The machine declaration in data/benchmarks/demo-candidate.json still requires 96 reviewed cases and 150-English qualification for production promotion. Do not change those fields or weaken gates for the preview. An unqualified private preview must use an explicitly supported development/partner path and clear limitations. B0 resolves this before substantial spending; if full qualification blocks that path, record the exact boundary and obtain the specific decision rather than bypassing it. Preserve broader release work, but do not start it during stabilization.

## Implementation tasks — the only active sequence

**Current task: H3 affected re-test, independent review, then remaining H2 cases only if accepted.** B0 found partner upload requires qualification; separate unqualified distribution decision is unanswered. No gate bypass/sharing. E1/E2 focused tests and independent E4 review pass. E3 browser check found/fixed absent-private-analytics being treated as empty progress: same original unfinished session now reopens, and authenticated History exposes read-only help/unassessed details. Missing/wrong API credentials return 401; valid credentials return the original one-turn report after restart, without raw learner text. Evidence: `preview-20260920-six/ui-check.json`; first lesson failure/export and review are beside it. E3's synthetic session is not teaching acceptance. H0 calibration was rejected before inference (`--toolsets none` unsupported); use scripts for preparation, not a new harness. An authorization hash setup error was corrected using the maintained `hermesLessonHarnessSha256()` before any claim; never derive a competing harness hash. A task is done only with its artifact/check and accepted review.

### Stage B — baseline and deliverability: 2,000 working tokens

| ID / requirement | Owner / dependency | Task, reuse and permitted scope | Acceptance |
|---|---|---|---|
| B0 / R6 | Astra; first | Inspect only changes since the audit, candidate guards and existing Windows partner-build path. Preserve dirty work. Establish whether an explicitly unqualified preview can be privately shared. No installer/gate edits. | Record exact candidate, supported preview path and limits, or the specific missing policy/environment decision. Never claim qualification. |
| B1 / all | Scripts + Astra; B0 | Confirm no conflicting writer/live run; freeze runtime/model/settings; identify reusable regressions, controls, UI and package evidence. Do not reread the whole archive. | One baseline record in existing evidence storage and one next task here. No repeat audit or bank run. |

### Stage E — evidence-to-screen closure: 10,000 working tokens

| ID / requirement | Owner / dependency | Task and files | Acceptance / focused verification |
|---|---|---|---|
| E1 / R4 | Astra semantics; Luna/Medium implementation; B1 | Replay saved S4Q06 unavailable-help event. Repair earliest wrong classification using existing event structures in lib/completion-close.js and lib/session-analytics.js. | Unavailable help stays unresolved; actual assistance remains visible; evidence before/after help is distinguished. Extend existing completion/debrief tests with both branches and a different-question/arbitrary-ID transfer. |
| E2 / R3–R4 | Luna/Medium; E1 | Render existing unresolved, assistance and unassessed data in public/index.html and data/i18n/ui/{en,fr}.json. Reuse cards/auth; no client-side diagnosis. | Actual Tutor screen shows important unresolved points and evidence limits without implying mastery. UI/i18n checks pass; live testing remains English. |
| E3 / R3–R4/R6 | Luna/Medium; E2 | Test existing server.js progress snapshot/export/history/resume with an unfinished synthetic session. Change persistence only if the measured journey fails. | Leaving/reopening preserves work and unresolved status; missing/wrong Tutor credentials cannot expose it. Save failures are not hidden as success. Operator pauses are accurately labelled. |
| E4 / R1/R5 | Luna/Max critic + Astra; E1–E3 | Independently review diffs/counterexamples. Reuse provenance/alternative-route controls. Do not reopen the disproven variable-A/option shortcut. | Actual help, unavailable help, late help, corrected work and unknown interpretation are distinguished; cross-question controls remain green. Update shipped docs only for verified behavior. |

Relevant existing checks: node scripts/verify-completion-close.js; node scripts/verify-tutor-debrief.js; node scripts/verify-evidence-provenance.js; node scripts/verify-solution-completion-integration.js; npm run verify:ui. Run what a change affects, not the entire suite after every wording edit. Source/cartridge edits still require original-source verification.

### Stage H — six real student sessions and bounded repair: 14,000 working tokens

| ID / requirement | Owner / dependency | Task and reuse | Acceptance |
|---|---|---|---|
| H0 / preparation | Isolated Hermes/Solar worker + scripts; B1; can overlap E | Calibrate one mechanical extraction job from supplied synthetic transcript/export. Return exact source/turn references and field values, not diagnoses, verdicts or fixes. No tools/project edits/real learner data. | References and quotations match input; independent spot-check finds no invented or omitted requested fields. Record observed model/time/usage and review effort. If uneconomic, use scripts/Luna; build no new orchestration platform. |
| H1 / R1–R5 | Astra authorizes; scripts freeze; E4 | Prepare exact runtime/model/cartridge/harness identities and six-case diagnostic authorization via existing manifests/immutable claims. | Preflight matches candidate; intended cases/purpose recorded; no exhausted-claim reuse, post-claim manifest changes or provider substitution. |
| H2 / R1–R5 | Hermes student; Luna/Max critic; Astra accepts; H1 | Run one live lesson at a time, preserving full chronology and authenticated Tutor export. Review each two-case wave before expanding; inspect corresponding Tutor screens. Distinguish actual delivery mode from merely pinned model identity. | Six independent dispositions show useful teaching or legitimate stopping, faithful reports and no unresolved critical issue. Counts and guard passes alone do not qualify. |
| H3 / R1–R5 | Astra traces; bounded Luna/Medium or Sol/High implements; H2 failure | Reproduce first wrong decision from full saved evidence. One shared-owner repair, affected replay and different-question control. Keep failures. | Exact regression and negative boundary pass; transfer and live integration prove intended change. No phrase patches, turn-limit increases or cosmetic anti-repeat copy. Two ineffective repairs trigger causal reassessment. |

Six planned cases use existing canonical IDs, no persona redesign:

| Wave | Question/domain | Personas | Observation sought, not a scripted solution |
|---|---|---|---|
| 1 | S4Q06 / trigonometry | challenger, lazy | Alternative/complete work; low engagement; concern/report continuity |
| 2 | S3Q15 / linear modeling | normal, misconception | Time/rate ownership, relevant help and subsequent work |
| 3 | S4Q02 / statistics | normal, misconception | Ordering versus a persistent wrong belief; partial-work retention and recovery |

Do not embed correct answers in actor prompts. Six is initial scope, not unlimited retries. All six might complete; E3 deliberately verifies an unfinished save without misrepresenting an operator stop as learner behavior. If a required teaching behavior is not exercised, report NOT EXERCISED and authorize only the smallest missing case. A critical failure pauses expansion, not focused diagnosis.

### Stage W — exact Windows artifact: 10,000 working tokens

| ID / requirement | Owner / dependency | Task and reuse | Acceptance |
|---|---|---|---|
| W1 / R6 | Scripts/Luna; Sol/High only for substantial isolated work; B0/B1; preparation overlaps E/H | Reuse install.py, start.py, installer/windows/, build environment and prior self-test. Follow native Windows runbook; prepare isolated target, leaving installed user snapshot/shared Ollama alone. | Supported preview build path and host coverage recorded. No second installer or speculative ARM64/mobile work. |
| W2 / all | Scripts + UI operator; H accepted, W1 | Build final frozen preview; bind installer checksum/payload/runtime/model. Test launch, navigation/diagram readability, a real student interaction, same-session Tutor access, unfinished insight reopening and shutdown in isolated Windows target. | Exact packaged app passes visible journey and identity checks. A changed payload requires recheck. Do not call same-host testing pristine-machine evidence. |
| W3 / R6 | Bounded Luna/Sol + scripts; W2 | Verify repair/upgrade preserves intended config/history; handle/disclose legacy pending evidence safely; test uninstall only on validated isolated owned target. | Truthful upgrade/reopen; owned resources removed correctly; shared/pre-existing models/Ollama preserved. Record actual architecture/model-download coverage and missing external evidence. |

### Stage D — Joe handoff: 4,000 working tokens

| ID / requirement | Owner / dependency | Task and reuse | Acceptance |
|---|---|---|---|
| D1 / all | Astra; E/H/W accepted and B0 boundary satisfied | Update this owner, existing partner-expert guide and installation instructions. Complete only authorized checkpoint/CI/private-artifact operations; preserve release gates. Draft Joe's message, do not send without separate authorization. | Accessible exact preview artifact/checksum, install and Student/Tutor instructions, unfinished-session demonstration, tested scope and limitations, unsigned warning if applicable. No known critical failure in supported demo journey. |
| D2 / expert feedback | Joe + Astra; after D1 | Ask whether help was useful and each in-class recommendation was justified. Bind feedback to the same requirements, separate from agent approval. | Concrete next product priorities. Human feedback is subsequent evaluation, not approval an agent invents to claim delivery. |

**Next action: B0.** Writing this plan does not complete any product task. Use the reuse ledger above as the evidence entry point.

## Execution control — learn without restarting

### Explicit routing

Astra/Ultra owns coupled diagnosis/decisions and acceptance. Luna/Medium executes fully specified changes/factual verification; Luna/Max performs bounded independent criticism; Sol/High handles substantial separable engineering only. Use explicit model/effort on dispatch; do not rely on inheritance or insert another management layer.

Hermes remains student-only inside the lesson harness. Separate factual-preparation jobs may extract supplied synthetic facts, never assess teaching, approve mathematics, review themselves or decide readiness. Do not reactivate hermes-assess. H0 must verify actual tool isolation: a "do not use tools" prompt is not enforcement. Keep preparation/solution material out of student contexts.

Each dispatch supplies task ID, minimal inputs, allowed files, deliverable, acceptance check, artifact destination and stop condition. At most two Codex workers with disjoint editing scopes, one live Hermes lesson, and one lead editing current status. Prefer scripts for exact counts/hashes/comparisons. Overlap testing with independent review, not unverified concurrent Ollama inference. Do not copy the full conversation into every worker.

### Evidence packet

Reuse each lesson directory's transcript, Tutor export, freeze/authorization/claims and review files. No parallel handoff document. Record:
- task/requirement IDs, exact artifact hashes and runtime/model/settings/cartridge identity;
- observed work/help chronology with turn/event references;
- verdict, critical/noncritical findings and NOT EXERCISED coverage;
- confirmed first wrong decision, or explicitly unproven hypothesis;
- shared owner, positive/negative proof and held-out transfer;
- reusable prior evidence versus evidence needing refresh;
- reviewer and one next action.

Raw evidence stays immutable. Preserve disagreement, failed and interrupted attempts. Missing usage telemetry is unknown, not zero. Do not remotely upload real learner data or credentials.

### Self-learning checkpoint after each reviewed wave

1. Compare predicted failure mechanism with the saved trace.
2. Find the first violation: source, assertion/task ownership, progression, teaching selection, delivery, analytics, UI or persistence.
3. Reuse proven work; reopen a rejected explanation only with new evidence.
4. Extend one owner-level regression and counterexample; prove transfer.
5. Record the accepted lesson in the existing fixture/owner and replace current status, never append another plan.
6. After two ineffective repairs, revise the causal explanation before another live run.
7. Expand only when useful teaching and truthful Tutor information are demonstrated.

This is engineering feedback, not automatic model training. More runs, cosmetically different replies and graph completion are not evidence of learning from a failure.

### Budget and interruption

B 2k + E 10k + H 14k + W 10k + D 4k = **40k working-token target**, plus **10k contingency** for delivery-critical closure. This is an estimate, not an account-percentage conversion, provider bill or automatic quota controller. Include lead/workers/context/review costs where observable; do not claim zero total cost or measured savings without telemetry.

Review checkpoints: 12k target accepted evidence-to-screen proof; 26k target reviewed six-case findings; 40k target tested artifact/handoff. These trigger decisions, not automatic quality approval. If projection exceeds reserve, drop optional refinement and report the exact delivery trade-off; do not reclassify critical defects merely to finish.

On interruption, persist usable artifacts and replace current task/status/next action here. Resume from accepted work, not discovery. Strict production gates remain hash-bound: historical artifacts are engineering evidence, not automatic current qualification. The broader 96-case/150-interaction campaign is deferred until explicitly activated; no production gate is bypassed for preview.

## Entry points, evidence retrieval and workspace hygiene

Use `AGENTS.md` → repository MAESTRO skill → this document → one relevant owner. No default archive/temp-folder reread. Product code is unchanged by this documentation audit.

| Need | Canonical location / instruction |
|---|---|
| Engineering constraints | [MAESTRO skill](../../.github/skills/maestro-v6/SKILL.md); [agent entry](../../AGENTS.md). One lead owns causal decisions; bounded explicitly configured workers review disjoint scopes, no redelegation. Hermes never reviews. |
| Operating student tests | [Simulator runbook](../developer/student-simulator.md), `scripts/hermes-config.mjs`, `scripts/hermes-lesson.mjs`, `scripts/hermes-bank-record.mjs`. Use `MAESTRO_URL` and `MAESTRO_TUTOR_TOKEN` in environment, not files/commits. |
| Admission | `MAESTRO_HERMES_RUN_AUTHORIZATION` names the hash-bound active manifest. Immutable claims consume even interrupted attempts. No slot bypass, silent retry, or resume that resubmits an uncertain student turn. |
| Frozen sample and model qualification | `data/benchmarks/demo-candidate.json`: `candidate.scope` owns the 24 questions/four personas; `candidate.qualification` owns the English profile/corpus. The candidate declaration is NOT a run authorization. Use `scripts/verify-demo-candidate.js` to distinguish development validity from qualified status. |
| Latest failure/control pairs | `diagnostic-20260920-ownership/` and `diagnostic-20260920-transfer/` in bank-recordings; earlier exact reproductions are indexed above. Raw `running` may be overridden by pause/abort evidence. |
| Production intent / implementation | [Architecture](../technical/architecture.md), [cartridges](../technical/cartridges.md), [delivery](../technical/llm-primary-delivery.md), [failure classes](../debug/delivery-failure-classes.md). Historical model recommendations are not candidate decisions. |
| Original mathematics | `Documentation/Secondary3/Sec 3 Math Booklet.pdf` and `Sec 3 Math Solutions.docx`; `Documentation/Secondary4/Sec 4 Math SO.docx` and `Sec 4 Math SO Solutions.docx`. Source hashes: `data/certification/source-certification.json`. Originals are locally available/ignored; a fresh clone may lack them. Check formulas/diagrams, not flattened Markdown alone. |
| Earlier real-user logs | `student-engine/results/live-learning/user-s3q01-regression-2026-09-10.md`, `user-s3q02-regression-2026-09-10.md`, `user-s3q15-regression-2026-09-10.md`, `user-s3q09-math-regression-2026-09-09.json`. These preserve pasted conversation evidence, not necessarily raw provider traces. |
| Provider history | Named `provider-trace-*.json`, native-tool/model-review probes and quantity/source experiments are indexed in the frozen record below. Load only the named causal predecessor you need. |
| Packaging / Joe | [Pristine Windows verification](../developer/windows-pristine-validation.md), [installation](../user/installation.md), [partner guide](../user/partner-expert-guide.md); existing `install.py`, `start.py` and `installer/windows/` wrappers. No second installer. |
| Private/generated data | Do not bulk-stage `data/session-insights/`, credentials, models, source booklets or ordinary user logs. Preserve named synthetic fixtures required by tests. Generated registries are script-owned evidence, not editable acceptance status. |
| Complete prior narrative | [Frozen recovery record through 2026-09-20](../archive/incidents/maestro-recovery-record-through-2026-09-20.md). Original body preserved exactly, SHA256 `ab095f870f86ad225788eff870873d70af9b0df0d643cfe995d15f3f4db169b0`. Historical sections 0–30 are NOT active instructions. |

Useful existing commands (read their runbook before inference):
```text
npm run hash:runtime
npm run verify:hermes-harness
node scripts/verify-demo-candidate.js
node scripts/verify-demo-candidate.js --require-qualified
npm run benchmark:model -- --model gemma4:e2b-it-qat --corpus data/benchmarks/local-tutor-corpus-en.json --qualification-profile english_demo --tutor-profile local --reasoning-effort none
node scripts/verify-documentation-policy.js
```
Development candidate verification can be green while strict qualification is red. Keep those outcomes distinct. Python 3 may be a Windows Store alias; `py -3` is available. Do not spend another loop rediscovering PATH or switching Hermes to local Qwen.

## Audit corrections and limits

- Replaced a 353,784-byte append-only active handoff containing competing scopes, next actions, stale process states and superseded plans. Its original body is preserved byte-for-byte in the archive above.
- Corrected the documentation validator that required the obsolete 300-interaction wording even for the authorized 150-English profile. This is documentation consistency, not weaker qualification.
- Distinguished the units: population 47, selected questions 24, required cases 96, English model interactions 150. None proves the others.
- Removed unsupported current claims: no installer exists; no remote exists; no current runtime hash; all tests are independent accepted lessons. Distinguished partial traces, aliases, stale/aborted records and actual acceptance.
- Corrected the S4Q06 reviewer inference: the option helper's A hit was a variable hit. Do not turn that disproven diagnosis into a patch.
- This audit reconciles repository state, artifact metadata, selected complete recent lessons/exports and preserved historical reports. It does not freshly replay every old lesson, independently certify every source page, or reconstruct every hour of prior chat. Missing evidence is UNKNOWN, not "no work was done."
- No logs, source files, historical reports, models or user data were deleted. No new live tests, qualification run or product fixes were performed during this documentation audit.

## Stop conditions

- Stop a run on identity drift, conflicting writers, unexpected provider/cost, unsafe recovery or infrastructure failure. Preserve the partial artifact and distinguish it from a product failure.
- Stop delivery on any unresolved critical issue or missing required evidence. Do not stop useful in-scope work merely because a verifier is red; diagnose its owning contract.
- If a necessary external environment/permission is missing, state the exact missing requirement. A self-test on this host is not a pristine Windows lifecycle.
- On interruption, replace the current snapshot with observed process IDs/state, frozen identities, artifact/claim paths, accepted/rejected findings and one next action. Never append another competing "current" plan.
- **Preview completion means the exact tested private-preview installer and Joe's guide are accessible, with six reviewed cases and truthful unfinished-session insights. It does not mean production qualification.**
