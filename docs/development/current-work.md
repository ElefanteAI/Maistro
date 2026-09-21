# MAESTRO — audited delivery goal and current work

> **Question answered:** What is already known, what must be preserved, and exactly what remains to deliver a credible Windows expert demo?
> **Type:** Mutable current-state snapshot
> **Authority:** Sole documentation authority for active engineering priorities and resume context
> **Updated:** 2026-09-21; resumed evidence is `data/benchmarks/bank-recordings/preview-20260921-s3q15-fix3/review.json`. The restarted installed 6.11.0/Gemma4 runtime `7874245e...` completed a 12-turn Hermes diagnostic with no HTTP errors, but the lesson failed useful-teaching acceptance: valid function notation was rejected and a persistent constant-versus-proportional-rate question went unanswered. Earlier successful lessons remain applicable historical evidence, not a current readiness decision.
> **Decision:** NOT READY FOR EXPERT HANDOFF. The newly observed persistent teaching loop blocks this candidate. Exact a4 package integrity and isolated launch passed; its shutdown test failed because stop checked the regular application's port. That shared launcher defect is corrected and tested in source, pending rebuild. Production qualification remains pending; do not start the deferred broad campaign.
> **Execution:** Hermes diagnostic is finished and its authenticated Tutor export is saved. Installed MAESTRO remains available on port3001; shared Ollama is untouched. Follow the single current task below. Do not distribute the old `dist/` artifact or interpret historical acceptance statements below as current permission.

## Goal — the instruction to give the next agent

Deliver a clearly labelled private Windows English expert preview that an independent tutoring expert can use to assess useful tutoring and trustworthy information about what to reinforce in class, including unfinished work. Preserve existing implementation and evidence. Shared fixes apply to all 47 cartridges; initially verify six student sessions across three domains plus the unfinished-session Tutor journey. Use pinned Gemma4 and the existing remote Hermes student harness; factual preparation offloads remain separate from student generation and independent review. Follow the task-level SDD below without restarting discovery, forcing completion or chasing perfect prose. The existing 24×4 matrix and 150-English model gate remain broader production qualification, not claims made by this preview. Deliver the exact tested artifact, honest limitations and evaluator guide through the supported private-preview path.

This is a tutoring-company homework product, not merely an answer solver. Its commercial value is the connection between the learner's actual work and actionable Tutor insights. Numerical success alone does not certify conceptual understanding; tutoring errors must not be reported as student weaknesses.

## Release 6.11.0 — private-preview UX and installation gate

**Release identity:** 6.11.0 is a new, Gemma4-based private expert-preview candidate built from this checkpoint. It supersedes the installed 6.10.2/Gemma3n copy for independent expert evaluation, but it is not a production-qualified public release.

**Critical upgrade rule:** the Windows installer preserves an existing `.env`. Installing 6.11.0 over 6.10.2 therefore does **not** by itself prove that Gemma4 is active. The release procedure must make the model transition explicit and observable; no hidden configuration change or stale-model claim is acceptable.

### Release execution plan

| Stage | Action | Acceptance |
|---|---|---|
| R1 — identity | Preserve the old 6.10.2 setup/hash for rollback; stop the old app; verify the new setup checksum and version before running it. | The operator can identify exactly which artifact is being installed. |
| R2 — model transition | Use a documented fresh-install path, or an explicit migration step that sets `OLLAMA_MODEL=gemma4:e2b-it-qat`; never assume repair changed the model. | The running app reports 6.11.0, local Ollama and Gemma4 before teaching starts. |
| R3 — first-use UX | Open the app and follow **Level → Topic → Activity** without technical help. Confirm active activity, diagram readability and obvious Student/Tutor controls. | A new expert can start an activity and find Change activity without maintainer guidance. |
| R4 — learning flow | Run one typical, one misconception and one unfinished-session case using the already accepted Hermes evidence as the behavioral baseline. | Responses are relevant, no answer leakage or persistent loop occurs, and imperfect/unfinished work remains honestly represented. |
| R5 — Tutor flow | Enter Tutor password `1234`, inspect the same session, reopen saved evidence, then return to Student. | Tutor View distinguishes demonstrated, supported and unresolved understanding; Tutor actions do not alter student evidence. |
| R6 — lifecycle | Stop and relaunch the exact installed 6.11.0 copy; record model/version/health. Keep uninstall and pristine-machine status explicitly labelled if not run. | Relaunch works and the evidence points to the exact installed release, not the old copy. |
| R7 — handoff | Give the designated evaluator the exact installer, checksum, concise usage path and known limitations. | An evaluator can test the product as a tutor without editing source files or guessing which model is active. |

**Stop conditions:** stale 6.10.2/Gemma3n remains active; Student/Tutor navigation is unclear; a response repeats without new help; Tutor View misstates learner understanding; or the exact installed artifact cannot be identified. These block handoff until corrected or explicitly documented as a preview limitation.

### TypeSafe pilot (2026-09-20; diagnostic only)

The configured low-cost review path is operational without changing MAESTRO: existing Hermes student-only recordings were screened by TypeSafe Jev, while Astra retained acceptance ownership. The first request is preserved as a harness preflight because it aggregated 40 cases; it is not evidence. The corrected per-case request used 40 saved English exchanges and 120 judgments (concern type, tutor action, Tutor-truthfulness), resolved `jev-1.13.0`, 49,406 input tokens, 1.28 seconds, and `$0.002075052` against the `$0.10` ceiling. No new Hermes lesson or MAESTRO inference ran, and no code/model plane was changed.

Observed screen: 35/40 replies directly addressed the sampled concern, 2 partially addressed, and 3 did not; all 40 Tutor-truthfulness judgments were `grounded`, but this is a triage signal, not mathematical or pedagogical acceptance. Luna's independent labels identify the important counterexamples: an ignored method concern, unrelated formula teaching, and two cases where an unresolved concern was honestly preserved. TypeSafe must remain a prioritization aid only; deterministic contracts and full transcript/Tutor-export review remain authoritative. The pilot artifact is `tmp/typesafe-pilot-20260920/result-v2.json`; the temporary key is not stored in the repository. The next use should calibrate the classifier against a small human/Luna-labelled set before expanding it or wiring it into runtime.

**Calibration audit (2026-09-21):** `tmp/typesafe-pilot-20260920/calibration-20260921.json` records the read-only review; no new API calls or TypeSafe spend. Lead confirmed three existing concern flags, but no accuracy statistic is accepted. Inspected pilot inputs lack `tutor_metadata.tutor_debrief`, so `grounded` cannot establish Tutor-report truthfulness. Initial worker labels contained a misread result and later-history contamination; those claims were rejected. Future triage must preserve exact input/rubric/source hashes, include the required history/export and retain UNKNOWN for missing evidence. JEV stays outside the local app and is not a release dependency.

## Current verified snapshot

| Item | Observed state / implication |
|---|---|
| Canonical checkout | C:/Users/PC-02/Documents/Maistro; branch `fix/teaching-evidence-recovery`. |
| Installed snapshot | C:/Users/PC-02/AppData/Local/Programs/Maestro is a separate deployment, not the source workspace. Do not overwrite it during diagnostics. |
| Recovery commits | `9835667` preserves inherited implementation/required fixtures; `e46dfd9` preserves collection-evidence and mathematical-adjective fixes. Neither is a release. |
| Checkpoint / preservation | `c3aed30bb6c5d503e418b39f0c765fc5f07d493f` preserved inherited answer gate, E1–E3 and answer-negation repair. This pause checkpoint adds shared source-audience/topic-credit corrections, their tests and exact R2/R3 evidence. Verify latest branch HEAD/origin on resume; checkpoint is not release. Preserve unrelated historical untracked evidence; no reset/stash/clean. |
| Historical frozen runtime | `524ab231c9fc67eb2f1a8508e41ebd58b8748be8324ff5613df39e92f37c40db`, version6.10.3, final-a2. Earlier R3/resume hash9f1a7d… and failed a1 hashc3b0ba… remain historical. UI/artifact identities are separate. |
| Tutor candidate | `gemma4:e2b-it-qat`; digest `07ea59a474013479c8b6b802bef095c40e964a1d776ba02f264c0e30e1aede0c`; Q4_0, 4.6B, 4,336,358,185 bytes; local profile, reasoning none, English. Read machine authority in `data/benchmarks/demo-candidate.json`. |
| Configuration versus qualification | Gemma4 is prepared in provider/Windows configuration. Historical qualified production evidence is Gemma3n; its nine artifacts remain history. Prepared Gemma4 is NOT qualified or newly shipped. |
| Qualification | `IN_DEVELOPMENT`; English-only profile `english_demo`, **0/150** interactions; publishing blocked. The 300-row bilingual parent is not authorization for French inference. |
| Behavioral acceptance | Broader production matrix **0/96**, deferred. Final-a2: four recorded lessons, one accepted with limits, one root-confirmed FAIL, two awaiting final adjudication. The two unused S4Q02 claims are paused. Earlier seven/twelve-turn geometry failures remain historical evidence, not the current run. All a2 cases use fully attested configuration. |
| Hermes | C:/Users/PC-02/AppData/Local/hermes/bin/hermes.exe, remote `upstage/solar-pro4:free`, student actor only. It is separate from MAESTRO's local model. Missing PATH does not mean missing installation. |
| Concurrency | Last observed Ollama load: one inference slot, context 4096. Maintained harness has a one-live-lesson lock. Overlap student testing with independent review; do not bypass the lock or claim concurrent inference has been validated. |
| Current installer | Existing a4 setup: `tmp/expert-build-6.11.0-a4/dist/Maestro-6.11.0-Windows-x64-Setup.exe`, SHA256 `85c0aa13a501a57d492c66b61eb1e8b5ca23dc8446bd6c0fbb5552611b78eb7d`, teaching runtime `7874245e...`. New exact self-test failed shutdown isolation; source correction passes the real stop-entrypoint test, but a4 does not contain it. Report: `preview-20260921-s3q15-fix3/package-self-test.json`. The older a2 `dist/` copy/hash and prior smoke evidence remain historical. Rebuild only after the teaching fix; do not substitute older evidence. Pristine, ARM64, model-download, repair and uninstall proof remain unclaimed. |
| External state | Origin ElefanteAI/Maistro has verified checkpoint `c3aed30`. No private candidate delivery, current artifact, CI/signing/ARM64/pristine proof is claimed. Unqualified private-preview distribution still awaits the explicit B0 decision; do not evade the qualification gate using another upload path. |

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
| `…-ownership/` S4Q02 | Four useful mathematical teaching turns, then USER pause during fifth generation. Replay found considered C could become pending evidence despite adopted B. | Shared answer gate checkpointed in c3aed30; exact red-before/green-after and cross-question negatives pass. No fresh full affected lesson proves end-to-end closure. |
| `…-ownership/` S3Q07 | Completed in two turns; source cone formula recorded as assistance, later application distinguished correctly in export. | Root + independent Sol diagnostic PASS; exact hashes in review.json. Older runtime 78a099…; do not relabel as current release evidence. |
| `…-transfer/` S4Q06 | Two-turn completion on c80855ed…; original mathematics is retained at T1. Redundant follow-up and completion concern remain. Export calls unresolved concern "Explanation supplied". | Latest reporting blocker; see open decisions below. Completion counter is not acceptance. |
| Existing bank guards/validators | Source-first compilation, typed relationships, alternative routes, whole-assertion math checks, evidence provenance, repetition/recovery and mutation protections have substantial reusable tests. | Preserve working boundaries; no rewrite or blanket guard relaxation. Latest focused observed results: provenance 92, S3Q02 reconciliation 20, completion 13; earlier runtime/capability checks green. |
| Windows self-test | Existing installer can package, launch an isolated installation and stop it. | Reuse build pipeline. Upgrade, model ownership/uninstall and exact final artifact journeys remain unverified. |

### Current open decisions, in priority order

1. **Truthful Tutor reporting:** E1–E3 are checkpointed. Unavailable help and observed misconceptions are separate from supplied help; snapshot source/turn ownership survives restart. Authenticated current/history views were inspected; missing/wrong credentials fail. Missing Student analytics no longer recycle unfinished work. Proof: `preview-20260920-six/ui-check.json`, not packaged proof. R2's false topic-only sine credit is now rejected at the shared evidence owner; provenance 93 and bank keyword 94 pass, retaining verbal/formula witnesses. Existing authored mathematical keyword fallback remains where structural parsing is incomplete; do not claim a complete semantic validator.
2. **Answer ownership / teaching audience:** option-negation repair held. Removed planning `strategy_overview` fallback from shared selection/completion; explicit route explanations remain eligible. Deterministic selection 31/completion 15 pass. R3 accepted independently supplied full work immediately and recorded the remaining concern honestly, but its one-turn completion did not exercise mid-lesson selection. Reviews/hashes live in R2/R3 directories. Do NOT turn variable A into option evidence, or an undeclared extra triangle pair into an error; those reviewer inferences were disproved.
3. **Current integrated misconception flow:** latest S4Q02 is user-interrupted, not a failed completed lesson. Earlier twelve-turn stalls are historical failures with subsequent shared fixes. Reuse four saved turns and exact replays; authorize another full affected lesson only to answer the remaining integration question.
4. **Legacy pending evidence:** old boolean pending flags lack provenance. The new contradiction gate prevents new faulty evidence but does not migrate existing flags. Fresh candidate sessions are required for proof. Upgrade must either safely reconcile legacy pending state or disclose and provide an explicit new-activity path without deleting saved history.
5. **Preview versus promotion:** tasks B–D own the immediate six-case preview and exact Windows journey. Broader qualification/sample requirements remain open and deferred, not solved by diagnostics.

The audit corrected a reviewer claim that no runtime hash existed: c80855ed… was measured for the pre-E1/E2 tree, not the current edited tree. Use measured metadata, not reviewer confidence.

**Model identity is not model use:** historical S4Q06 transfer used `local-fallback` only. The second preview lesson contains actual `ollama` middle turns; this is narrow generation evidence, not model qualification. Preserve delivery modes/usage per artifact and do not credit fluency from a pin alone.

## SDD — expert-preview design

**Status: RESUMED; E1–E4 local proof preserved, H2 teaching failure open, W1 preparation only.** The immediate deliverable is a bounded Windows English expert preview. Six lessons do not satisfy the unchanged 96-case/150-interaction production gates. Flow-review tooling assists H2; it must not displace the shared repair and Windows delivery.

### Product scope

An expert evaluator must be able to observe useful tutoring and identify what to reinforce from authenticated Tutor View, even when the learner cannot finish. Shared changes apply to all cartridges; sampling limits proof, not implementation.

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

**Starting gaps, now repaired locally:** the historical S4Q06 export called unavailable help "Explanation supplied" and Tutor View omitted unresolved_support. Shared classification/projection and UI details now distinguish them; packaged verification remains open.

**Already verified locally:** server.js persists insight snapshots after accepted turns, including unfinished session_progress. Save/history/reopen and authenticated details work after restart; the architecture description is corrected. Do not rebuild storage or repeat this diagnostic without a relevant change.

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

**Current task: close the two shared teaching decisions exposed by fix3, then verify one exact package.** Reuse the completed 12-turn transcript/export and the saved deterministic distinction (`V(t)=15000-10t` rejected; `15000-10t` accepted). First repair ownership of declared functional definitions while preserving invalid/foreign/contradictory work as negative controls. Independently make the learner's actual constant-versus-proportional-rate concern the teaching task: progression alone will not fix this. Preserve correct computations while reporting the unresolved model-choice concern; do not manufacture conceptual understanding or require a reflection interview. Prove transfer on a different question, run one bounded Hermes recovery lesson, review its Tutor export, then rebuild with the already-tested launcher port correction and verify the exact Student/Tutor/save/launch/stop journey. No new question-ID branches, phrase whitelist, blanket free generation, extra JEV dependency or broad test restart. Handoff remains blocked by the observed persistent loop, not by imperfect prose.

### Historical milestones — evidence only

The following dated milestones preserve prior engineering results. Their next-action and readiness language is superseded by the current task above; they do not authorize sharing or restarting an old sequence.

**6.10.3 repair checkpoint:** Sol traced the saved T4 loss to projected tentative inverse-trig work. The shared numeric evidence owner now recognizes a quantity-owned, checked inverse-trig calculation while retaining wrong-result, quotation, hypothetical, copy and other-quantity negatives. Root rejected an initial broad result-admission patch (bare-number false credit) before live use. Focused verifier: 15/15 with S4Q17 transfer; keyword94, provenance93, bank47 Tutor claim guard and completion integration green. Root replaced unsafe equation reconstruction with first-authored-setup hints and corrected the source cartridge's ambiguous continuations/teacher-addressed explanation in both languages. Candidate version 6.10.3 is preparation, not publication. New isolated build directory: `tmp/expert-build-6.10.3-a1/`; installed snapshot untouched. Do not rerun broad qualification or change production acceptance fields for this preview.

### Stage B — baseline and deliverability: 2,000 working tokens

| ID / requirement | Owner / dependency | Task, reuse and permitted scope | Acceptance |
|---|---|---|---|
| B0 / R6 | Astra; first | Inspect only changes since the audit, candidate guards and existing Windows partner-build path. Preserve dirty work. Establish whether an explicitly unqualified preview can be privately shared. No installer/gate edits. | Record exact candidate, supported preview path and limits, or the specific missing policy/environment decision. Never claim qualification. |
| B1 / all | Scripts + Astra; B0 | Confirm no conflicting writer/live run; freeze runtime/model/settings; identify reusable regressions, controls, UI and package evidence. Do not reread the whole archive. | One baseline record in existing evidence storage and one next task here. No repeat audit or bank run. |

**B0 result (2026-09-20 resume):** candidate integrity is green for the pinned Gemma4 development candidate, but strict publishing remains blocked (`IN_DEVELOPMENT`, 0/150 qualification interactions, 0/96 accepted lessons). The repository's Windows workflow requires `--require-qualified` for a partner-draft upload, so an unqualified installer cannot be privately uploaded through that path. The existing `dist/Maestro-6.10.2-Windows-x64-Setup.exe` is the previously recorded stale hash (`67073fc1…`); its self-test reports x64 install/launch/stop success, but it is not proof for the current source/model and is not a deliverable. The supported immediate path is an isolated maintainer-run source preview; packaging remains conditional on H/H2 acceptance. No installer, release, candidate gate or installed snapshot was changed.

**B1/H2 result (2026-09-20 resume):** the next authorized case, S4Q06/low-engagement, ran on a frozen source runtime with Gemma4 and Hermes student-only. It produced 7 turns, zero HTTP errors/retries, and an authenticated Tutor export. Independent Luna review: R1 PASS, R2 FAIL, R3 PASS, R4 PASS, R5 UNKNOWN. The blocking shared failure is not persona-specific: correct learner evidence is followed by repeated scaffolding/elicitation, and one displayed sine-law equation labels the wrong expression (`sin(126°) = 97.08 / 128`). Preserve the raw lesson and review at `data/benchmarks/bank-recordings/preview-20260920-resume-b1/`; do not run another lesson until the shared stale-checkpoint/fallback and equation-rendering owners are repaired and replayed with a different-question control.

**H3 result (2026-09-20):** four authorized English Hermes student-only lessons ran on fresh source runtime `5a0bee611312...`, Gemma4 `e2b-it-qat`, version6.10.3, no source edits during inference, and authenticated Tutor exports under `data/benchmarks/bank-recordings/preview-20260920-final-a3/`. S4Q06/challenger retained a complete learner calculation and honestly recorded an unresolved vertex-naming concern; S4Q06/lazy reached a useful answer with two early scaffolds and a truthful follow-up check, but pacing is bounded-not-perfect. S3Q15/normal recorded correct work but closed through a local fallback that left the learner's question unresolved. S3Q15/misconception is the blocker: T1 combines a valid linear-rate observation with the wrong “1500 hours after six hours” interpretation, yet `understands_situation` is lit; T3–T7 exhaust support before T8 supplies the answer, while the export reports completion. These are live acceptance findings, not qualification evidence. The runtime was stopped after the batch; the installed app remains untouched. Do not rebuild or share the stale a2 package until the S3Q15 false-credit/unfinished-insight path is repaired and replayed.

**H4 result (2026-09-20):** the shared matcher now accepts cartridge-declared bilingual trigger arrays; S3Q15 declares the elapsed-time contradiction and four bilingual recovery scaffolds. Deterministic proof: exact a5 wording produces no `understands_situation` delta; keyword94 and recovery24/24 remain green. Final-a7 replay on Gemma4/runtime `f1beb071fcec...` completed 10 turns with no HTTP errors: the wrong claim was not credited, the lesson progressed through `finds_water_at_6h` and `solves_remaining_time`, and the export distinguished five demonstrated concepts, authored/scaffold support, two follow-ups and three bounded support-exhaustion records. This meets the preview threshold but is not perfection: repeated scaffold wording and unresolved-support entries remain visible for evaluator feedback. S4Q06 transfer in final-a5 remained intact. Source runtime stopped; exact Windows artifact still pending.

**H5 result (2026-09-20):** fresh x64 package a3 was built from the current checkpoint after launcher→payload→setup ordering was corrected. Exact artifact self-test is green: version6.10.3, current-user scope, x64, 4776 payload/installed files, 47 cartridges, no missing or integrity/import errors, installed launch and stop both passed. Artifact, payload and runtime hashes plus the self-test are recorded in `data/benchmarks/bank-recordings/preview-20260920-final-a7/package-a3.json`. This closes the same-host package gate for the private preview. It does not prove pristine-machine, ARM64, first-time graphical install, full model download, repair or uninstall. No production qualification or GitHub publication is claimed.

**H6 result (2026-09-21):** the first installed 6.10.3 launch exposed a Windows-only launcher defect: `netstat` output was decoded with the system codec and raised `UnicodeDecodeError` before server startup. The shared `start.py` boundary now decodes with UTF-8 replacement; `verify-windows-installer.py` asserts this contract. A4 was rebuilt and its exact self-test passed. The exact a4 payload was installed over the previous copy with the pinned Gemma4 model already present. Elevated Windows smoke evidence then passed: version6.10.3, Gemma4, health true, 47 cartridges, S3Q15 diagram/start/chat, authenticated Tutor support/export, invalid Tutor-token rejection and port release after stop. A subsequent stop→relaunch→health→stop check also passed. The first restricted-shell EPERM and the retained historical server log are not product evidence; the successful elevated runs are recorded in `package-a4.json`. No production qualification or GitHub publication is claimed.

**H7 result (2026-09-21):** version 6.11.0 was propagated through the canonical version targets and changelog, then rebuilt from the current source. The exact a2 setup passed its embedded self-test: x64, current-user scope, 4,776 payload files, 47 cartridges, clean launcher import, installed launch and Stop MAESTRO. The exact payload was copied using the installer’s preservation logic, the 6.11.0 engine completed with Ollama/Gemma4, and the installed setup checksum matched the artifact. A synthetic English S3Q15 Student session returned a diagram and a source-grounded tutor response; the authenticated Tutor export succeeded and an invalid token was rejected. Shutdown was confirmed after a short poll for port release. This is the release candidate for private expert evaluation, not a production qualification claim; the limitations are recorded in `package-6.11.0.json`.

### Flow review — plan, design and implementation decision

**Decision:** ready for a small offline review report using saved Hermes evidence; NOT ready for automatic teaching scores, completion prediction, Tutor UI integration or runtime control. The existing `scripts/analyze-persona-flow.mjs` is a preliminary counter extractor. Its `bounded_projection` and `blocked_or_unpredictable` fields are unvalidated heuristics, not readiness evidence. The earlier claim that they correctly predict the lesson is withdrawn. Preserve `tmp/persona-flow-analysis-20260920.json` as the prototype output.

**Purpose and hypothesis:** identify the earliest preventable tutoring failure and the grounded information an expert tutor needs for class. A report succeeds if a reviewer can distinguish useful explanation, genuine learner difficulty, lost correct work and system failure with exact turn references. A shorter conversation alone does not establish learning. One interaction means one learner message and the visible tutor response; retries and model calls are counted separately.

**Observed feasibility check (offline, no inference):** four in-memory boundary probes of the actual `analyzeAt` function showed (1) useful explanation with no graph change is labelled blocked, (2) an earlier guard rejection followed by useful progress is still labelled blocked, (3) absent state becomes zero concepts/progress, and (4) a three-turn history with only two advancing turns predicts one further turn from its per-advancing-turn median. Thus available counters are usable observations, but cannot answer whether the lesson feels helpful or estimate duration. Review semantics must remain explicit.

**Design:** one compact review sidecar per existing lesson, bound to transcript/export hashes, runtime, cartridge version/hash, tutor model/settings, persona version and reviewer. Reuse current events and transcripts; missing identity or telemetry is UNKNOWN. Keep observed facts, reviewer judgments and optional TypeSafe suggestions separate. Hermes remains the student. Scripts extract facts; Luna independently labels; Astra adjudicates and chooses the shared repair. Sol is needed only for substantial separable engineering. No additional service, persona bank or scalar quality score is required.

| Dimension | Evidence to record | Decision supported |
|---|---|---|
| Recognition (R1) | Learner's valid complete/partial/alternative work, its source or validation reference, acknowledgement and retained evidence; demanded repetition and false credit | Repair the earliest evidence/progression mistake |
| Responsiveness (R2) | The actual concern and whether the next visible response addresses it: addressed / partial / missed / bounded limitation / unknown | Repair teaching selection when useful support misses the concern |
| Adaptation (R2/R3) | Trouble signal, changed explanation/action/representation, learner's subsequent use of it, or a clearly retained unresolved point | Distinguish meaningful help from paraphrased repetition; help offered is not proof of learning |
| Tutor value (R4) | Work observed before/after support, unresolved learner concerns, unassessed skills and separate system limitations, linked to export/UI evidence | Give a tutor a justified in-class check without blaming the learner for a tutor failure |

**Checkpoints:** assess prefixes through interactions 3, 6, 10 and 15, plus the actual ending. At 3 inspect orientation/recognition; at 6 adaptation to the current difficulty; at 10 useful continuation versus repeated demand; at 15 continuation, voluntary stop or still-open difficulty. These are review moments, never target durations, mandatory questions or automatic stop rules. Allow early completion and longer productive exploration. At each checkpoint ask: what changed, what remains open, and what should happen next? Show elapsed tutor response time separately from Hermes generation time.

The checkpoint reviewer and optional classifier see only the transcript and same-turn state available by that point. A final Tutor export cannot be used to judge what was known at turn 3. Missing horizons are NOT_OBSERVED; a lesson that ended at turn 7 does not have observed turns 10 or 15. Preserve its ending separately. Distinguish verified completion, voluntary learner stop, operator interruption, test cap, delivery failure and ongoing observation. An unfinished run is censored evidence, not infinite duration or failure by default. Persistent unhelpful repetition still fails the existing R2 threshold.

**Forecast boundary:** disable quantitative prediction in the first version. In future, estimate ranges only from comparable, independently reviewed lessons with runtime/cartridge/persona identity, including unsuccessful and censored runs. Freeze a range before observing later turns, then measure held-out errors, interval coverage and abstentions against a simple comparable-case baseline. Account for all learner turns, not only graph-advancing turns. Do not purchase a new campaign to fit this now; current data does not establish a calibrated range or confidence level. No finite sample proves a loop is literally infinite.

**Bounded implementation tasks and success criteria:**

| Task | Reuse and permitted work | Acceptance |
|---|---|---|
| F0 — assessment (DONE) | Existing script, recorded S4Q06 lesson/review and four offline probes | Forecast limitations and implementation scope stated here; no model runs |
| F1 — factual report (specified, not implemented) | Extend the existing script only; reuse saved per-turn state and current review artifacts | No numerical forecast; missing fields stay unknown; cutoff excludes future turns; earlier stalls do not imply ongoing failure; response/retry/model-use facts remain distinct; structured completion never grants teaching PASS |
| F2 — reviewed examples (specified, not implemented) | Add a small rubric to existing sidecars from at least two questions; use existing reviewer labels before new inference | Exact turn references distinguish useful partial work, correct-work repetition, recovered guard rejection, unresolved voluntary stop, wrong mathematics despite completion, interrupted run and missing metadata. A positive and negative example for each disputed rule must agree with independent review; record disagreements |
| F3 — optional triage calibration (deferred) | Existing TypeSafe pilot and labelled examples, within the total authorized $0.10 ceiling | Compare the SAME case/turn/rubric inputs; record misses and false alarms. Previous TypeSafe results and Luna's different sample do not establish paired agreement. If triage adds review work, omit it; do not alter acceptance to improve its score |

Smallest next use: annotate the already-required repaired lesson and different-question control with this rubric. No fresh lessons solely for metric development, no 15-turn extension, no extra gate before expert evaluation. F1/F2 may run alongside existing acceptance work only if they reduce review effort; otherwise use the same compact fields manually. The runtime fix and exact Windows journey remain the delivery priority.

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
| H0.5 / TypeSafe triage | TypeSafe Jev + Luna labels; H0 artifacts; Astra owns interpretation | Screen saved English Hermes exchanges with per-case fan-out questions for concern, visible tutor action and report truthfulness. Keep the API key in the user environment; enforce the `$0.10` ceiling; do not send learner data, alter MAESTRO, or let TypeSafe approve mathematics/readiness. Calibrate against a small Luna-labelled set before expanding. | Artifact records model/version, cases, questions, input tokens, cost and disagreements. TypeSafe findings only prioritize transcript review; they never count as lessons, qualification, Tutor truth or release evidence. |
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

### Stage D — evaluator handoff: 4,000 working tokens

| ID / requirement | Owner / dependency | Task and reuse | Acceptance |
|---|---|---|---|
| D1 / all | Astra; E/H/W accepted and B0 boundary satisfied | Update this owner, the expert-evaluation guide and installation instructions. Complete only authorized checkpoint/CI/private-artifact operations; preserve release gates. Draft the evaluator handoff message, do not send without separate authorization. | Accessible exact preview artifact/checksum, install and Student/Tutor instructions, unfinished-session demonstration, tested scope and limitations, unsigned warning if applicable. No known critical failure in supported demo journey. |
| D2 / expert feedback | Designated evaluator + Astra; after D1 | Ask whether help was useful and each in-class recommendation was justified. Bind feedback to the same requirements, separate from agent approval. | Concrete next product priorities. Human feedback is subsequent evaluation, not approval an agent invents to claim delivery. |

**Audit trail for the current mini-milestone:** read `preview-20260920-final-a2/` under bank-recordings (freeze,authorization,claims,four raw lessons+exports,review sidecars). S4Q06/lazy4turn PASS-with-limits replaces neither final-a1's12turn FAIL nor its immutable raw evidence. Challenger4turn/normal3turn initially reviewed by Luna; root requires earliest-evidence/assistance checks before accepting counters. S3Q15/misconception4turn FAIL is preserved verbatim. Installer proof is `tmp/expert-build-6.10.3-a2/dist/self-test.json`; no release qualification was modified. Failed extractions/commands are not test failures; no superseded evidence was relabelled.

### Superseded H3 mini-milestone — historical reuse only

Do not execute this old capsule. The Current task above is the only next action. H3 source/formula and tentative-numeric fixes are checkpointed at c860d58; final-a2 now exposes the separate false-credit blocker. The old counts, PIDs and build paths below are historical, not current authority.

1. **Reuse completed evidence.** R3 challenger is a complete-work control; `preview-20260920-resume-b1/s4q06_lazy.json` and its export/review are the failed seven-turn teaching case. The recorded runtime is historical once worker changes are applied; recompute rather than copying its hash. Preserve all dirty work and raw artifacts.
2. **Repair verification comes first.** Assess the received H3 patch against the exact first failure and turns 4–6, then affected replay and a different-question control. Four S3Q15/S4Q02 cases remain unrun. A seven-turn completion and zero HTTP errors did not establish useful teaching. Apply the flow rubric to those same required checks.
3. **Admission:** both S4Q06 claims in `preview-20260920-six-r3/authorization.json` have been consumed. The manifest expires 2026-09-22 and remains immutable. After lead acceptance of the patch, create a bounded diagnostic authorization bound to the new runtime/configuration for the repair check/control; never reuse consumed claims or restart the campaign.
4. **Restart only the isolated source preview:** working directory canonical checkout; Node with `--import dotenv/config server.js`; port 3131; provider Ollama; `gemma4:e2b-it-qat`; reasoning `none`; profile `local`; insight directory `tmp/preview-20260920-insights`. Set matching authorized Tutor credentials through environment, not an artifact. Launch hidden/detached with new stdout/stderr files and record PID. Last logs `tmp/preview-3131-v4.{out,err}.log` remain evidence. Leave installed Maestro/shared Ollama untouched.
5. **Maintained student command:** set `MAESTRO_URL`, `MAESTRO_TUTOR_TOKEN`, `MAESTRO_HERMES_RUN_AUTHORIZATION`, then use `node --import dotenv/config scripts/hermes-bank-record.mjs --worker <question> <persona> <new-artifact-path>` for the authorized repair case. Do not overwrite the previous lesson or reuse its consumed authorization. Hermes remains student-only; review full chronology, actual delivered modes and authenticated Tutor export. No code edits during a lesson.
6. **Reusable checks:** provenance 93, keyword 94, source selection 31, completion 15, Tutor claim bank 47, debrief and solution-completion integration green. The old structural verifier cannot run on Windows because it writes a hardcoded `/var/folders/.../server-entry-math.log`; this is an infrastructure error, not a green check. It was not repaired. No French inference ran.
7. **Build preparation is reusable:** `tmp/preview-build-20260920/dist/Maestro.exe` SHA256 `4e8c9320c66e32b7317e947e86a9ac5075c6cc49d541c3319db54fb49cc4265b`; x64 payload prepared successfully at `tmp/preview-build-20260920/payload`, manifest SHA256 `c35faf97ef4bd762ee305e7cdea6bce27f6d96fbf2e2639a9840bb8485a3a0b7`. No new setup was built/tested. Resume the existing native setup recipe only after acceptance; PyInstaller resource/version paths must be absolute when using an isolated `--specpath` (a relative-path attempt failed, then launcher build succeeded). Do not rebuild the unchanged launcher by default or silently use the stale setup in dist/.
8. **Historical delivery boundary:** this superseded capsule predates the 6.11.0 package. Its old unqualified-preview and artifact-handoff statements are retained as history only; use the current package row and H7 evidence for the private expert-evaluation candidate. Windows validators passed, but static validation is not lifecycle proof. Known legacy pending evidence requires fresh testing sessions and an explicit upgrade disposition.

Latest observed Codex account window: 38% used / 62% remaining (weekly), not task consumption or an enforced budget. Hermes student telemetry is preserved where present; unavailable usage is unknown. No new paid integration/provider change was authorized by this checkpoint.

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
| Packaging / evaluator | [Pristine Windows verification](../developer/windows-pristine-validation.md), [installation](../user/installation.md), [expert guide](../user/partner-expert-guide.md); existing `install.py`, `start.py` and `installer/windows/` wrappers. No second installer. |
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
- **Preview completion means the exact tested private-preview installer and evaluator guide are accessible, with six reviewed cases and truthful unfinished-session insights. It does not mean production qualification.**
