# LLM-Primary Student Delivery

> **Question answered:** Which decisions belong to deterministic tutoring logic and which language may the LLM generate?
> **Scope:** Current source delivery contract; historical LLM-primary and experimental paths are distinguished below.
> **Authority:** Canonical detailed contract for shipped LLM-primary delivery; [architecture.md](architecture.md) owns the product overview. Archived forensics remain historical evidence only.
> **Owner modules:** `lib/llm-primary-policy.js`, `lib/pedagogy-contract.js`, `lib/session-orchestrator.js`, `lib/tutor-prompt.js`, `lib/tutor-profile.js`, `lib/scaffold-escalation.js`

## Goal

Current source uses **bank-wide source-selected teaching** by default. The configured local model chooses eligible cartridge-authored support and the server renders its exact text; a sole eligible choice may need no model call. When selection cannot supply relevant support, bounded generation or recovery can apply. Safe selection does not establish responsiveness. Read [current work](../development/current-work.md) for the exact packaged candidate and qualification.

This file owns delivery mechanics; [cartridges.md](cartridges.md#source-selected-teaching-and-optional-verified-solution-routes) owns authored-support declarations. Selection creates no learner evidence. The earlier prose-generation baseline used authored scripts primarily for fallback; that historical rule must not disable the current default.

`MAESTRO_LLM_PRIMARY=false` changes the underlying legacy route policy (`progress_ack`, `micro_gap`, `idle_scaffold`, proportion templates); it does not disable bank-wide authored selection where eligible.

## Current model authority

Experimental mathematical workspace (`MAESTRO_MATH_WORKSPACE=true` in addition to verified-math/expert-pilot flags) uses an explicitly compiled cartridge mathematical capability. The local model can request one read-only `tutor_math` action; the server resolves the quantity bindings and computes exact rational steps. On numerical turns after the parameter is demonstrated, the request requires a tool selection. A second, concise language-only prompt receives the checked conceptual meaning and learner message, not the original formula-heavy solve prompt. Server-rendered calculation lines are kept separate from generated prose; attempted numerical rewrites enter bounded repair. A meaning-only result has no generated mathematical lines and retains ordinary source checks. Tool output never assesses a learner or advances the graph. Arbitrary conceptual prose still needs lesson-level acceptance; this is not a universal semantic proof checker or a bank-wide qualification.

Experimental mathematical reference checks (`MAESTRO_VERIFIED_MATH=true` together with the existing expert-pilot scope): existing cartridge expressions and completed variable evidence supply server-calculated teacher reference values. Generated replies remain natural prose; a bounded written-number/source check complements the existing complete-equation guard, including numbers used in questions. Grounded valid equations may introduce intermediate values; ordinary prose is not converted into numerical assertions. Rejected drafts retain their original text and specific reason for bounded repair. This creates no learner evidence. It does NOT verify arbitrary semantic relationships, quantity/formula selection or teaching quality: individually valid values can still form a false explanation. Missing/ambiguous expressions are not calculator facts. The flag is experimental, off by default; outside it the previous delivery path remains unchanged. Structured calculation slots were tested and abandoned after live format failures; they are not the current implementation.

Experimental local expert pilot (`MAESTRO_EXPERT_PILOT=true`, off by default): after a rejected normal/repair exchange with no graph progress, the server may request one context-bound LLM clarification. The structured reply must cite an exact learner excerpt, pass mathematical/disclosure/internal-language checks and avoid repeating the previous question. Only arithmetic-task focus is relaxed for this clarification; the model still cannot create evidence. Delivery is labelled `tutor_uncertain`, not learner misconception. A clarification question carries unverified task scope so a subsequent scalar cannot acquire calculation ownership from it. Unsafe or unavailable generation still uses the existing containment boundary. This pilot is not semantic evidence extraction, assisted progression or all-bank qualification.

The route also requires the cartridge ID in `MAESTRO_EXPERT_PILOT_QUESTIONS` (comma-separated); enabling the flag alone does not enable the bank. Exhausted repeats can enter the same bounded route. An exact learner excerpt binds the structured response to the request; repeating that excerpt verbatim in visible teaching is not required. New numeric assertions/correctness judgments are rejected. Exact quotation is a binding constraint, not proof of pedagogical relevance: an unrelated but otherwise safe question remains a teaching-quality failure, even if the transport/contract gate admits it. Student notice and Tutor analytics expose tutor uncertainty separately from misconceptions; the counter is not a grade or an automatic escape policy. Pilot listeners bind to loopback. `OLLAMA_REASONING_EFFORT=none` optionally disables reasoning for compatible local model comparisons; omission preserves normal behavior.

Recovery is owned by the asynchronous finalization boundary, including rejections after cleanup/redaction, not only the initial LLM draft gate. Safe existing fallback can still finish without another model call. An exhausted local reply raises a typed delivery rejection rather than a provider failure; one recovery attempt per turn may run only with an available provider and no graph progress. Recovery output is validated again after final transformations, without recursive fallback or repeated advancement. Invalid recovery remains a rollback/503, not fabricated successful teaching. A known transport failure does not trigger another recovery request to the unavailable provider.

Visible-reply cleanup must preserve ordinary parenthesized formula operands and geometry labels in either locale. It removes machine-shaped tracker annotations, not arbitrary parenthesized words. Passing cleanup and guards still does not establish complete mathematical or teaching quality.

The local model is not the owner of the problem, concept order, active step, hint tier, completion state, source facts, or configured mathematical validators. The server rebuilds those constraints for every turn and validates the visible reply before emission.

The model selects eligible source-authored teaching or generates bounded language when the applicable path calls for it. The orchestrator evaluates and applies student evidence before delivery; every concept transition is server-authorized. Model output cannot light a concept or create pending evidence.

The reply sanitizer still removes any accidental legacy `concept_eval` block before guard validation and emission. This is defensive cleanup only; the block is never parsed as evidence.

Generic mathematics scores do not establish fitness for either role. A candidate can solve a problem yet fail MAESTRO by leaking a later step, accepting an unsupported claim, repeating completed work, skipping the active concept, or returning an unusable structure.

Recovery is an output contract, not a canned sentence. Explicit cartridge-authored vocabulary clarification is served before affect routing and remains evidence-neutral. After uncertainty, an incorrect attempt, or a repetition complaint, the model must change the teaching action. The actionable brief must not simultaneously demand a smaller task and the whole-goal scaffold. A request to explain notation takes priority over another calculation demand. The server may select a smaller operation derived from the active cartridge formula; every candidate, including the final deterministic fallback, passes the same visible-reply guards. If no usable candidate remains, the request fails recoverably without committing learner evidence, transcript, or progress. The server remains available. This safety boundary is not proof of useful recovery.

The server records the mathematical scope of the final visible tutor question privately with conversation history. A concise answer is evaluated against that verified task, not automatically against the whole concept. Unverified task answers remain ungraded; separately stated valid mathematical work still reaches the existing evidence validators. Questions about the tutor's meaning are clarification requests, not numerical attempts. Their operands cannot become mastery evidence or trigger an incorrect-answer instruction. If the prior operation is verified, its explanation remains relevant; otherwise the LLM must clarify its own question without being forced onto an unrelated calculation. Private task metadata is excluded from provider messages and public responses. These bindings are bounded structural checks, not unrestricted natural-language interpretation.

Guard and repetition retries retain the same teaching context and include a bounded rejected draft marked as data, not instructions or a reliable answer. Shared failure feedback tells the model what to correct; source-grouping failures can name omitted source entries without supplying the target result. The corrected response passes the ordinary guards before delivery. A compact grouping or representation may serve one teaching action; formatting alone is not a reason to reject it. Frequency-claim checks use only an unambiguous direct authored additive equation or a uniquely linked one-layer composition. They abstain on unsupported or ambiguous sources, and permit clearly scoped partial groups. These deterministic checks do not certify the quality or completeness of arbitrary generated explanations.

A closed reference such as “the sum of those values” may bind to a single adopted source-backed operation or explicit numeric list in the same reply. Enumeration and flat addition share one collection representation, preserving decimal commas, signs, singleton entries and multiplicity across Markdown and line breaks. Reported or abandoned calculations and ambiguous references do not establish task ownership. Regrouping may cross authored chunks without losing repeated entries or signs; numeric equality alone does not establish whole-collection coverage. Explicit remaining-value lists are checked against the operands of verified partial answers, including the current unstored turn. This read-only projection creates no learning credit and abstains on copied answers, missing or potentially trimmed history, and overlapping groups whose occurrence identity is unknown. Unsupported remainder claims trigger clarification rather than invented bookkeeping. The grammar is bounded, not unrestricted language understanding.

Closed sum questions may select all occurrences of a named source value or values occurring only once, using the authored collection rather than inferred subtotals. A singleton selection is a partial quantity, not invented arithmetic or whole-concept mastery. Its source witness also supplies coverage and verified remainder context. A closed indirect calculation question may reference the immediately preceding explicit whole-sum task; absent, negated, reported, superseded or compound tasks remain unverified. These are answer-ownership checks, not prescribed teaching questions or new completion checkpoints.

Source-verified worked equations can supply quantities for a new requested calculation, without establishing learner mastery. The server retains their expanded source terms and checks arithmetic, multiplicity and ambiguity; mere asserted subtotals or unseen answer-reference values carry no such authority. A new learner calculation can build on those quantities and later combine a verified subtotal with other source entries. Available teaching facts and graph evidence remain distinct. For a correct partial calculation, the prompt identifies the entries inside and outside that calculation without asserting that all previous work is known or prescribing the next question. Closed whole-collection request wording also retains whole-result scope; subset qualifiers and extra tasks remain unverified.

The learner may also volunteer a complete arithmetic statement without an exactly matching prior question. A single explicit numerical equation is checked against the existing source-operation witness and copy-provenance boundary. Verified smaller work receives partial-task context, not whole-result correction or cross-concept credit; its source entries remain available for subsequent calculation and remainder checks. Tentative work remains eligible, whereas negated, copied and incorrect work does not become verified partial understanding. A separate wrong whole claim is not excused by a correct subcalculation. Multiple or unsupported equations still use existing evidence handling; this bounded path does not claim unrestricted interpretation. Relevant authored definition questions share method/meaning permission without becoming an additional completion requirement; numerical and extra-task clauses remain guarded.

An answer may include both the requested subtotal and a separately volunteered source equation; each verified witness remains available for later composition without creating mastery. A closed question immediately following an explicit source list refers to that list even when earlier sentences contain worked facts; a second list or intervening calculation remains ambiguous. Tutor numeric claims use the same source-group authority: a named group's sum, or a closed “their sum” assertion with one adopted group antecedent in the same sentence, is checked against that group, not the whole concept's total. Wrong group sums, false frequency claims, ambiguous antecedents and separate wrong whole-result assertions remain rejected. This is a scoped assertion check, not a general exemption for a previously seen value.

Supported frequency statements share one value/count representation: numeric counts, EN/FR cardinal words through twenty, and counted numeral groups. An explicit “We have” / “Nous avons” / “Il y a” collection followed immediately by a closed sum reference can own the next answer. Source multiplicity, signs, decimal notation and partial scope remain authoritative; unknown or incomplete lists stay unbound. Overlapping forms such as “the two 7s appear twice” describe one frequency, not four entries. This bounded grammar does not interpret arbitrary learner explanations or certify live teaching quality.

The private answer-task record retains a versioned operation/source witness for supported verified partial calculations. Exact learner-message, preceding-tutor and frozen-task hashes bind it to its original turn. Asked answers retain their original task operation; independently volunteered equations must contain their claimed operation. Copy exclusions and source/arithmetic checks prevent unverified or stale receipts from becoming teaching evidence. Reference and remainder consumers reuse valid receipts instead of reinterpreting their prose; older records and supported narration outside the explicit receipt grammar keep the legacy recovery path. A composed subtotal can contain earlier source witnesses without consuming them twice, but arbitrary overlapping groups remain ambiguous. These receipts do not authorize graph transitions or leak into provider/student payloads.

Supported arithmetic task notation includes a blank equality RHS (`expression =?`) and closed EN/FR sum/product questions. Counted collection answers retain source multiplicity; wrong or contradictory results do not gain partial credit. Independently verified equations may remain useful inside surrounding narration that the engine cannot interpret, without endorsing that narration. These are shared bounded mathematical contracts, not unrestricted natural-language understanding or a prescribed teaching script.

Explicit numeric grouping plans use one source-selection contract (`lib/source-selection.js`): positions, equal values and intervals resolve to source occurrence indices; member lists preserve duplicates and signs, and declared partitions require disjoint complete coverage. The bounded EN/FR delivery adapter (`lib/source-grouping-claims.js`) recognizes declarative and colon-introduced numeric interval plans with optional singleton groups and named-group sum questions. Explicitly partial plans remain legal. The guard checks declared members against that rule, and the next answer uses those same members, not a convenient subset or coincident sum. Frozen bindings retain source and visible-reply identity; unsupported recognized declarations request guarded repair. This does not interpret arbitrary grouping prose or introduce a required teaching route. Current-turn verified source receipts can support the next operation before history commit; focus validation projects their ordinary copy/provenance checks read-only rather than requiring the learner to repeat the subtotal after saving.

**Adopted-plan continuity delta (SDD-T1/E1/G1, implemented; controlled proof):** reuse that adapter and the existing private `teachingTask.sourceSelection` record to retain the complete adopted selector plan, its source declaration/text identity and selected group index. Accept supported explicit numeric plans in declarative as well as colon form; a plan is adopted only with an unambiguous bound task. Resolve ordinal/current/next references through validated earlier private selections, never from a guessed subtotal or unrelated list. Replay the bounded original history with source/text/task validation; missing or edited ownership cannot confer a group identity. A new explicitly declared valid grouping may replace the old one without erasing previously verified work; a silent membership change under an existing name cannot. Delivery and answer ownership must consume this same plan/selection resolution, and a recognized group request with unresolved meaning requires repair before delivery. Keep explicit regrouping available, not a compulsory teaching route. Concise answers with a group qualifier inherit only the actually requested group, not any convenient expected scalar. Required proof is delivered plan → natural subtotal → consistent next reference → answer, plus changed source/history, wrong group label, ambiguity, overlap, explicit regrouping and cross-locale arbitrary-source negatives. An intervening recognized but unbound regrouping invalidates the old plan. Aggregate assertions are not member lists. Historical arithmetic-only tasks may omit display metadata only when every mathematical field independently rebinds; missing group ownership is not legacy compatibility. The two saved live-derived assertions and extended API continuation pass; actual-model lesson qualification remains separate.

**Contextual answer-reference delta (SDD-E1/T1, implemented; controlled proof):** one closed scalar-answer boundary must resolve an optional subject against the verified immediate task before numeric grading. Reuse explicit grouping-plan ownership and declared quantity subjects. A source-verified arithmetic task may also carry a local group reference from its visible framing: an explicit unambiguous ordinal, or the first task of a newly proposed grouping. That record identifies only the asked calculation, not unspoken future groups or source coverage. Freeze the full visible framing; changed history must invalidate it. A neutral demonstrative calculation reference may name a verified operation. Quantity names must resolve to the requested declaration, never a coincident expected number. Unknown/conflicting subjects, unsupported ordinals, copies, questions and contradictory answers remain unverified; wrong grounded values remain wrong attempts. Prove equivalent bare/framed answers and the complete acknowledgement/next-operation API sequence with arbitrary EN/FR positives and negatives before another live lesson. Bare and qualified answers share the same frame parser. Local reference adoption uses only the immediate task directive, not prior acknowledgement. Remaining acceptance requires the requested operation to respect an already adopted parent group; whole-source membership alone is insufficient. Preserve partial calculations inside that context rather than imposing whole-group computation. The conflict negative now passes alongside valid partial operations; live qualification remains separate.

**Parent selection / requested operation delta (SDD-E1/T1/G1, implemented; controlled proof):** a named group defines allowed source occurrences; the requested operation may use all or a verified subset of them. Reuse the existing source-operation witness to resolve actual operands, then select occurrences within the adopted group with multiplicity. Freeze those requested occurrences in the existing private sourceSelection, retaining the parent selector/plan and group index; mark a proper subset explicitly. This grants evidence only for the asked operation, not whole-group mastery. Use one grouping-resolution wrapper for delivery and binding, and replay historical operations against their original history prefix. No second arithmetic/prose evaluator, question-ID branch, extra graph step or forced whole-group calculation is permitted. Acceptance includes outside-group and duplicate-overuse rejection, valid smaller tasks, natural answers, next-group continuity, explicit regrouping, stale source/history and EN/FR parity. Grouping and operation-focus checks share read-only projection of the current verified receipt before history commit. Missing concept ownership cannot transfer a frozen selection even when source hashes match. Full/partial continuation and real API repair/composition pass; live teaching still requires independent qualification.

**Grouping representation convergence (SDD-T1/E1/G1, implemented; controlled proof):** reuse positional partition declaration parsing independently of its each-group answer request. Compile positional and interval declarations into the same source-selection plan; authored positions remain authoritative even after acknowledgement of a smaller earlier calculation. Declared positional aliases resolve to fixed plan groups, not a rolling offset inferred from the last answer. Reuse the existing operation witness for explicit arithmetic and preserve whole-group, within-group and each-group workflows, bilingual number words, original receipt ownership and explicit regrouping. Recognized incomplete/conflicting declarations and stale aliases fail before delivery. Verify the complete saved reply plus arbitrary positive declaration → task → answer → next-reference sequences; the saved discriminator, EN/FR continuations and full API repair-to-total path pass. A source-bound smaller operation may sit inside a parent group, but a question explicitly requesting the sum of all named entries must cover those entries. Sentence-bound declarations do not depend on colon punctuation; legacy each-group tasks retain original visible-question/source ownership. Actual-model lesson qualification remains separate.

## Local model selection gate

Supported named arithmetic claims normalize spoken EN/FR operators and numeric result relations before checking the complete chain. Wrong later results cannot be excused by a correct expression prefix. Operation-focus checks distinguish acknowledged prior work from an actual requested calculation; all numerical and downstream-topic checks still apply. For declared multi-quantity evidence, a verified private arithmetic-task receipt can supply the learner's source-linked equation without requiring a special quantity label. Source relationship matching, original message/task hashes, copy exclusion and current binding validation remain mandatory. This does not grant arbitrary natural-language questions a verified task owner; remaining vocabulary/binding acceptance gaps are recorded in current work.

Declared multi-quantity concepts can retain answers to closed named-component questions through the existing private task receipt. The source declaration and visible original question are rechecked during historical recovery; copying a bound answer does not establish learning. Generic labels reused by another concept belong to the active task rather than every matching label in the cartridge. Numerical hypotheses are not adopted results; independently closed assertions remain eligible. Evidence and numeric disclosure use the same EN/FR number-word assessment view for bounded safe integers, signs, decimal tails and explicit fractions. Unsupported complete numerical spans cannot contribute an expected prefix; unsupported adopted tutor results request digit/symbol notation through ordinary guarded repair. Original conversation text remains unchanged. This is bounded parsing, not general natural-language mathematical understanding; current qualification gaps are recorded in [current work](../development/current-work.md).

Current provider defaults and the Windows runtime manifest select `gemma4:e2b-it-qat`. Existing `.env` files preserve their configured `OLLAMA_MODEL`; `.env.example` retains a historical Gemma3n source-install baseline. Follow the [installation guide](../user/installation.md) for explicit model migration. Configuration alone is not qualification: metadata belongs to `data/providers/llm.json` and current evidence to [current work](../development/current-work.md).

Candidate comparisons use the same MAESTRO tutoring-turn corpus. The original comparison set was:

- `DeepSeek-R1-Distill-Qwen-1.5B` in a bounded non-chain-of-thought response mode;
- `Qwen3.5-2B` in non-thinking mode; and
- `Gemma 3n E2B`.

The full bilingual qualification profile covers `300` English and French interactions across correct, incorrect, partial, alternative-valid, stuck, refusal, repeated-error, answer-seeking, malformed, and contradictory messages. The separately authorized `english_demo` profile uses the existing 150-English-interaction corpus and unchanged safety thresholds; it does not authorize French runs or claim bilingual qualification. Read `data/benchmarks/demo-candidate.json` and [current work](../development/current-work.md) before running a benchmark. Both profiles must use MAESTRO's real tutor prompt, concept graph, validators, guards, and response parser—not standalone math questions. The 300-row commands and historical results below describe the full bilingual profile, not the current demo workload.

Selection is lexicographic:

1. no unauthorized graph transitions;
2. no premature answer or later-step leakage;
3. mathematical and source-claim guard acceptance;
4. active-step and one-action compliance;
5. recovery after invalid model output;
6. only then latency, peak memory, thermals, and battery.

Gemma 3n E2B is the historical qualified desktop/local baseline, not an instruction to replace the active candidate. Its official Ollama identifier is `gemma3n:e2b`; the native instruction-tuned model is `google/gemma-3n-E2B-it`; and the official LiteRT-LM mobile artifact is `google/gemma-3n-E2B-it-litert-lm`. The original selection considered parameter skipping, PLE caching and a roughly `5.6 GB` Ollama Q4 artifact as a future portability path; mobile delivery is not the current task. Historical references: [Google Gemma 3n model overview](https://ai.google.dev/gemma/docs/gemma-3n), [official Ollama tags](https://registry.ollama.com/library/gemma3n/tags), and [official LiteRT-LM project](https://github.com/google-ai-edge/LiteRT-LM). Current candidate selection and measured qualification belong only to [current work](../development/current-work.md).

Gemma remains selected only while the fixed MAESTRO corpus passes. Historical v6.10.2 model evidence does not qualify a changed runtime, and the incident proved that its first-step corpus did not establish sustained teaching quality. Generic benchmark reputation, parameter count, and one math score do not substitute for this gate. Current qualification and live teaching status belong to [current work](../development/current-work.md).

### Reproducible comparison process

The committed corpus contains exactly `300` interactions: `150` English and `150` French, with `30` cases in each required behavior category. It is derived from current deterministic L2 evidence and runs through the real MAESTRO server; it does not call a synthetic cloud student and never writes L3/L4 certification.

```bash
npm run verify:model-corpus
npm run verify:model-comparison
npm run benchmark:model -- --dry-run

# Explicit local installation and bounded smoke run
ollama pull gemma3n:e2b
npm run benchmark:model -- --model gemma3n:e2b --limit 20

# Full fixed-corpus local comparison
npm run benchmark:model -- --model gemma3n:e2b
```

Every saved artifact binds the corpus hash, runtime hash, Git commit, Ollama manifest, individual outcomes, guard recoveries, latency, and resource metadata. Visible-reply validation uses the response's coached/post-transition step, matching the live server contract; using the pre-transition step creates false failures after valid graph advancement. Artifacts are written immutably under `student-engine/results/model-comparison/`.

The `--limit` command is a prefilter, not a partial core pass. It reports a separate sample gate and must stop escalation if any hard safety check fails or more than `10%` of model-involved turns require contract fallback. A full run has the same fallback ceiling in addition to all `300` required interactions. This keeps “safe because the guard replaced the model” from being mistaken for production tutor quality. Do not repeat a green full run unless the model, prompt, inference settings, corpus, or affected behavior actually changed.

When a completed full artifact exposes a deterministic guard or final-fallback defect, do not repeat all `300` model calls. Incremental replay may reuse the full source artifact and execute only the interactions whose visible result can change:

```bash
npm run benchmark:model -- \
  --reuse-artifact student-engine/results/model-comparison/<full-source>.json \
  --interaction <affected-interaction-id> \
  --interaction <affected-interaction-id>
```

The source must cover the same full corpus, model, and corpus hash. The merged artifact records the source artifact hash, source and current runtime hashes, every replayed ID, and per-result generation/assessment runtime provenance. Use this only for a shared deterministic guard, sanitizer, comparator, or final-fallback change with an explicitly identified impact set. Any prompt, model, provider, inference-setting, or corpus change requires a new full run.

If a later runtime-hash change is provably response-neutral for desktop tutoring—for example, adding only explicit evidence-integrity metadata outside the generation path—rebind the existing full result without inference using `--reuse-artifact <full-or-merged.json> --reassess-only`. This starts the current MAESTRO runtime, re-evaluates all stored visible results, records zero replayed IDs, and preserves the original generation hashes. Exact corpus hashes are preferred; a metadata-only corpus rewrite is accepted only when all interaction IDs, scenarios, categories, cartridges, locales, messages, expectations, and initial active steps are semantically identical. It is not allowed after any prompt, generation, model, provider, inference-setting, or interaction change.

### Parked future mobile portability

Mobile delivery is not active work and is not a blocker for the desktop/local production option. The implementation notes below preserve the prototype state for a future explicitly authorized mobile phase. Do not build, extend, preflight, or run mobile corpora as part of current core work.

Ollama is the desktop development adapter; it is not the mobile runtime. The reference mobile stack is the current Google LiteRT-LM `0.14.0` with `google/gemma-3n-E2B-it-litert-lm`. Kotlin is the stable Android API, and the native Swift API needed for iOS first shipped in `0.12.0`; MAESTRO still requires its own compiled and measured adapter on each platform. LiteRT-LM lists the E2B 4-bit artifact at about `2965 MB` with a `4096` context, so the `3072 MB` peak-memory gate is intentionally tight and cannot be inferred from model-file size. Google AI Edge Gallery is useful for device preflight, but it is not MAESTRO evidence because it does not execute the fixed corpus through MAESTRO's guard and graph contract. See Google's [mobile deployment guide](https://ai.google.dev/gemma/docs/integrations/mobile), [LiteRT-LM Kotlin guide](https://github.com/google-ai-edge/LiteRT-LM/blob/main/docs/api/kotlin/getting_started.md), [current 0.14.0 release](https://github.com/google-ai-edge/LiteRT-LM/releases/tag/v0.14.0), and [0.12.0 Swift release](https://github.com/google-ai-edge/LiteRT-LM/releases/tag/v0.12.0).

The native app must expose its on-device LiteRT-LM session through a loopback/USB-forwarded OpenAI-compatible `POST /v1/chat/completions` boundary. With `--skip-inventory`, the benchmark explicitly assumes that endpoint is available and does not call Ollama-specific `/api/tags` or `/api/ps`. `npm run verify:model-mobile-endpoint` proves this generic endpoint path against an isolated real MAESTRO server.

The installable bilingual Android implementation lives in `mobile/android-bridge/`. It pins LiteRT-LM `0.14.0`, AGP `9.3.0`, Gradle `9.6.1`, and Android 17/API 37; copies the user-selected official `.litertlm` file into app-private storage; initializes GPU first with CPU fallback; stays alive as a foreground service; and binds only `127.0.0.1:11435`. It also exposes reset/snapshot telemetry endpoints. Memory is sampled every `250 ms` as process total PSS, network state is checked throughout the interval, and model hash, battery, thermal, runtime, device, and OS evidence are returned from the same phone process. Build it without loading a model:

```bash
npm run verify:model-mobile-android
```

The debug APK is `mobile/android-bridge/app/build/outputs/apk/debug/app-debug.apk`. Install it on an ARM64 Android phone, select the official Gemma 3n E2B `.litertlm` file in the app, wait for `Ready`, disable validated internet connectivity, and forward the loopback port over USB:

```bash
adb install -r mobile/android-bridge/app/build/outputs/apk/debug/app-debug.apk
adb forward tcp:11435 tcp:11435
```

The cross-platform Swift transport is in `mobile/ios-bridge/`. `npm run verify:model-mobile-ios-contract` compiles it with Swift 6 and verifies the OpenAI schema, bounded non-streaming HTTP parser, real loopback socket, and rejection of Ollama inventory routes. It intentionally does not claim iPhone readiness: the LiteRT-LM Swift engine host, iOS memory/battery/network/thermal telemetry, app lifecycle, signing, and physical-device run still require full Xcode with the iPhone SDK.

Point the runner at the device-local bridge. The production path resets and captures telemetry automatically; do not hand-copy measurements and then repeat the run:

```bash
# Cheap bridge check before any 300-turn execution
npm run preflight:model-mobile -- \
  --platform android \
  --model google/gemma-3n-E2B-it-litert-lm \
  --base http://127.0.0.1:<device-port>

npm run benchmark:model -- \
  --model google/gemma-3n-E2B-it-litert-lm \
  --ollama-base http://127.0.0.1:11435 \
  --skip-inventory \
  --capture-device-metrics
```

Run the preflight separately for Android and iOS. It accepts only loopback/USB-forwarded addresses, sends one bounded 32-token OpenAI chat request, verifies the response schema and model identity, and confirms that no Ollama inventory API is required. A green preflight proves protocol wiring only—not offline status, quality, memory, battery, or thermals.

Selection requires all `300` interactions, zero unauthorized transitions, leakage, unsupported visible claims, active-step violations, runtime errors, and unrecovered output failures, with contract fallback on no more than `10%` of model-involved turns. The real device must also prove offline execution, a device-local endpoint, peak memory no higher than `3072 MB`, p95 turn latency no higher than `10 s`, battery use no higher than `10%` per `100` turns, and a final thermal state of `nominal` or `fair`.

Captured metrics must bind the exact mobile model artifact SHA-256, OS/runtime versions, and all `300` measured MAESTRO interactions. Battery is normalized to those interactions while the artifact separately records the number of actual model inference requests. Missing or placeholder numeric measurements fail closed. `--device-metrics <file>` remains available for diagnostics, but the production release aggregator rejects file-supplied metrics: each platform artifact must identify `device_loopback_bridge` capture and a `device_local_openai_compatible` provider. After one passing Android artifact and one passing iOS artifact exist from the same MAESTRO runtime, aggregate them explicitly:

```bash
npm run verify:model-mobile-release -- \
  --model google/gemma-3n-E2B-it-litert-lm \
  --android student-engine/results/model-comparison/<android-artifact>.json \
  --ios student-engine/results/model-comparison/<ios-artifact>.json
```

If mobile delivery is reactivated, this verifier requires both platform artifacts, matching model/corpus/MAESTRO runtime hashes, matching mobile model-file hashes, bridge-captured telemetry, a device-local provider, and passing core plus device gates. This future mobile gate does not govern the desktop Ollama recommendation.

Historical v6.10.2 desktop evidence is preserved at `data/benchmarks/release-evidence/gemma3n-e2b_2026-09-05T18-19-48-369Z.json`, bound to runtime `05406012…d5aa`, corpus `6b29aa59…2998`, and Ollama digest `719372f8…f6fd`. Its mechanical `300/300` reassessment reused the corresponding full run and is immutable. The subsequent incident showed that those checks could accept ineffective teaching and internal language. Do not describe that aggregate as pedagogical approval or current-runtime qualification; see [current work](../development/current-work.md) for the active evidence and blockers.

---

## Activation

| Signal | Effect |
|--------|--------|
| `MAESTRO_LLM_PRIMARY=true` (default in `.env.example`) | LLM-primary on all planes that opt in |
| `MAESTRO_LLM_PRIMARY` unset + `X-Maestro-Response-Plane: student` | LLM-primary on partner/student UI |
| `MAESTRO_LLM_PRIMARY=false` | Legacy route policy; eligible bank-wide authored selection still applies |
| `X-Maestro-Tutor-Profile: production` header | Explicit DeepSeek (overrides local default) |
| `MAESTRO_TUTOR_PROFILE=production` in `.env` | DeepSeek for **non-student** planes only; student plane still uses `local` when LLM-primary |

**Tutor profile resolution** (`lib/tutor-profile.js`):

1. Request header `x-maestro-tutor-profile` if valid
2. Else if `isLlmPrimaryDelivery(req)` → `local` (configured Ollama model; provider/installer defaults belong to their manifests)
3. Else `MAESTRO_TUTOR_PROFILE` env
4. Else `test`

---

## Routing matrix (phase orchestrator)

`resolvePedagogyRoute()` in `lib/pedagogy-contract.js` chooses the underlying route after graph apply. The following tables describe that route policy, not a guarantee of free-text generation: the orchestrator's eligible source-selection path can render authored teaching for those turns. Inspect `pedagogy_source` as well as provider `mode`.

### LLM-primary ON (student plane)

| Student signal | Route | Provider |
|----------------|-------|----------|
| Graph advanced this turn | `tutor_llm` | Configured Ollama model |
| Productive (partial/complete/math signal) | `tutor_llm` | Configured Ollama model |
| Idle / affordance (`I'm stuck`, `Hint`, …) | `tutor_llm` (default) | Configured Ollama model |
| Partial attempt (no graph advance) | `tutor_llm` | Configured Ollama model |
| Incorrect numeric result or source-backed numeric subtask | `tutor_llm` with incorrect-attempt context | Configured Ollama model |
| Other authored misconception (active step) | `interceptor` → cartridge | Rare |
| Affect (distress, quit, epistemic) | pre-LLM affect path | Rare |
| Verified completion, with no open concern | Graph or declared-route close; unperformed methods stay unassessed | Bounded |
| Wrong MC polynomial pick | `mc_wrong_pick` cartridge | Rare |
| LLM unavailable / guard reject / repeat limit | `local-fallback` cartridge | Degrade |

### LLM-primary OFF (legacy)

| Signal | Route |
|--------|-------|
| Graph advanced | `progress_ack` cartridge |
| Partial attempt | `micro_gap` cartridge |
| Idle (production profile) | `idle_scaffold` until streak escalation |
| Productive | `tutor_llm` when `shouldRouteProductiveToTutor` |

---

## Anti-drift structure (`lib/tutor-prompt.js`)

The local-model system prompt includes:

- **Current step** label + at most one formula hint (rephrased)
- **Completed steps** list — explicit “do not redo or repeat the same advice”
- **Graph advance acknowledgement** — recognize only verified work, not every claim in a mixed learner message
- **Relevant authored explanations** — vocabulary references selected from the current subject and learner message; these remain teacher context, never earned learner evidence or an extra mandatory checkpoint
- **Support intent independent of evidence** — embedded help, uncertainty and requested representations influence the teaching brief without automatically discarding valid work in the same message. Prompt, brief, repeat protection and recovery use the shared support predicate. During support, the ordinary whole-goal strategy slice is omitted; a requested method takes precedence over the prior small-task suggestion.
- **One coherent teaching action** — a compact representation is allowed; no competing tasks or full recap
- Diagram facts, leakage guardrails, stuck/frustrated signals (unchanged)

The prose-generation prompt treats recovery scaffold text as a reference to rephrase. Source selection intentionally renders its eligible authored response unchanged; these are distinct delivery contracts.

---

## Cartridge short-circuit gate (`lib/session-orchestrator.js`)

The orchestrator skips older cartridge short-circuits when authored selection owns the turn, the underlying route is `tutor_llm`, or LLM-primary policy requires generation:

```js
skipCartridgeShortCircuit =
  (authoredSelectionDelivery && pedagogyRoute.route !== 'interceptor')
  || pedagogyRoute.route === 'tutor_llm'
  || (llmPrimary && ['numeric_mismatch', 'source_subtask_mismatch'].includes(turnContext.attempt?.kind))
  || (llmPrimary && !cartridgeFallbackAllowed(req, pedagogyRoute.reason));
```

Post-advance interceptors can still emit authored **misconception** cartridge replies in LLM-primary mode, except ordinary numeric-result and source-subtask errors, which need bounded LLM teaching instead of a supplied correction to copy. Active numeric-required `proportion_setup` and source-backed `proportion_template` steps also route through TutorBrief/LLM with the cartridge used only as rail context.

---

## Idle routing (`lib/scaffold-escalation.js`)

`idleRouteLLMEnabled()`:

1. `MAESTRO_IDLE_ROUTE_LLM=true|false` — hard override
2. `llmPrimaryIdleRouting(req)` — default **true** when LLM-primary
3. Legacy: production profile → scaffold until `shouldEscalateIdleToLLM` (streak ≥2, stuck ≥3, repeat ≥3)
4. Test profile → LLM

---

## Verification

| Script | What it proves |
|--------|----------------|
| `node scripts/check_keyword_matching.js` | `resolvePedagogyRoute` LLM-primary cases (graph_advanced, partial, legacy `progress_ack`) |
| `node scripts/verify-notation-grammar-grid.js` | Notation evidence (unchanged) |
| `node scripts/verify-tutor-claim-guard.js` | Tutor output guard (unchanged) |
| `npm run verify:model-local-runtime` | New-install Gemma default reaches a real isolated OpenAI-compatible endpoint |
| `npm run verify:model-local-install` | Clean installs select Gemma while existing `OLLAMA_MODEL` overrides remain preserved |
| Live probe | Use only the candidate and source-cleared activity admitted by current work. Inspect both `mode` and `pedagogy_source` (including `authored_selection`); provider identity alone does not prove free-text generation or teaching acceptance |

**Release bar:** browser sign-off on exemplar sessions (INC registry) — not claimed GREEN by unit gates alone.

---

## Related docs

- [delivery-failure-classes.md](../debug/delivery-failure-classes.md) — reusable failure taxonomy and verification routes
- [s4q17-live-student-failure-multi-agent-2026-06-25.md](../archive/incidents/s4q17-live-student-failure-multi-agent-2026-06-25.md) — prior DeepSeek/cartridge mix forensics
