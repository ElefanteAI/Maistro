# S4Q17 lazy root cause log

> Append-only. Newest entry at top. Do not delete rows; mark superseded in Status.

## Quick status

> **Simulator ≠ live:** This log tracks **oracle lazy student** simulator evidence policy. It does **not** close live partner UI failures (INC-002, INC-003). See [live-student-incident-registry-2026-06-25.md](live-student-incident-registry-2026-06-25.md).

- Cartridge concepts: **9** (`sets_angle_d_sine_law` + `computes_sin_d` split since `1f51b6a`)
- Bank-wide Sec 4: **RED** (latest full gate: `sim_batch_sec4_en_2026-06-27T17-45-08.json`); historical problematic-slice hammer is concept-complete/no-fail evidence, not pass-level release GREEN.
- Lazy slice: concept-complete/no-fail — `sim_s4q17_en_lazy_x5_2026-06-23T15-27-26.json` **5/5** at **9/9**, `0` fail verdicts, `0` stale_exit, but `review` verdicts remain non-green under the v7 pass-level contract.
- Prior RED: `sim_s4q17_en_lazy_x5_2026-06-23T13-55-24.json` **4/5** — trial 3 `stale_exit` @ `finds_bc_and_ab`

## 2026-06-23 — Trig proportion setup false mismatch (protocol hammer trial 3)

- **Trigger:** Protocol hammer `sim_s4q17_en_lazy_x5_2026-06-23T13-55-24.json` — **4/5**; trial 3 DNF **1/9**, `stale_exit` turn 10, only `understands_goal` LIT.
- **Transcript:** T3 `sin55 = BC / 86?` (valid) → tutor `misconception` `BC = 86 × sin(55°) ≈ 70.45 cm`; T4+ `cos55 = AB / 86?` → same BC numeric loop ×7.
- **Root cause (ENGINE evidence policy, not keywords):**
  1. `finds_bc_and_ab` has `evidence_requires_numeric` — setup proportions never satisfy `conceptHasEvidence`.
  2. `findNumericMismatchFeedback` treats angle/hypotenuse literals **55** and **86** as wrong BC answers whenever any number is present, firing `feedback_if_wrong` on correct setup.
  3. `compactProportionText` rewrote **sine** → `sin(e)`, breaking proportion parse on natural student phrasing.
  4. No `proportion_validation` for SOH-CAH-TOA setup (unlike sine-law setup concept).
- **Fix (structural):**
  - `lib/proportion-evidence.js` — `trig_ratio` parser; protect `sine`/`cosine`/`tangent` English tokens; strip punctuation from proportion sides.
  - `lib/concept-evidence.js` — proportion credits numeric-gated trig steps; skip numeric mismatch on proportion setup; `findDownstreamProportionSetupConcept` for cos-AB while BC blocked.
  - `s4q17_trapezoid_area.json` — `proportion_validation` (`trig_ratio`) on `finds_bc_and_ab` + `finds_ab`.
  - `server.js` — downstream proportion guard in `findBlockedNumericMismatchMatch`.
  - `scripts/check_keyword_matching.js` — regression cases for trial-3 phrases.
- **Proof:** `sim_s4q17_en_lazy_x5_2026-06-23T15-27-26.json` — **5/5**, **9/9**, all `review`, trial 3 **16/30** turns (was DNF 1/9).
- **Status:** **GREEN** (lazy×s4q17 hammer 2026-06-23).

## 2026-06-22 — Multi-agent round 3 (close remaining structural gaps)

- **Trigger:** Post-green audit found engine-hardcoded `DOWNSTREAM_IMPLICATIONS`, dual idle models, BC=70 tolerance leak, `finds_ab` formula-only credit.
- **Agents:** engine auditor, tutor-flow auditor, batch-failure analyst (parallel).
- **Root causes closed (structural):**
  1. **ENGINE:** `evidence_implications` moved to cartridge; engine reads declaratively.
  2. **ENGINE:** `reject_bands` now override tolerance for evidence + feedback (BC=70 band).
  3. **ENGINE:** `finds_ab` gets `evidence_requires_numeric`.
  4. **TUTOR_FLOW:** Idle escalation unified on `blockedIdleStreaks` (fingerprint demoted).
  5. **TUTOR_FLOW:** `buildIdleAwareLocalFallback` on offline/unusable/error paths.
  6. **TUTOR_FLOW:** Pre-LLM `findBlockedGuidedStepMatch` for phase-by-phase / so-what-now.
- **Proof:** `sim_s4q17_en_lazy_x5_2026-06-22T17-11-49.json` — **5/5**, **9/9**, all `review`, `0` fail.
- **Status:** superseded by **GREEN** hammer `15-27-26` (2026-06-23 `trig_ratio` fix).
- **Next:** User approval before full 81-run; optional lazy×s4q18 hammer (sole batch fail verdict).

## 2026-06-22 — Multi-agent root-cause round 2 (engine + flow, not keywords)

- **Trigger:** User directive: stop keyword whack-a-mole; investigate lazy×s4q17 only; document and fix structurally.
- **Agents:** transcript analyst, engine/flow auditor, documentation reviewer (parallel).
- **Root cause classes (consensus):**
  1. **ENGINE:** OR-evidence over-credits lazy rounding (`BC=70`); merged setup+compute gate (pre-split); proportion matcher too phrase-list dependent.
  2. **ENGINE:** `feedback_if_wrong` / `reject_bands` defined in cartridge but never executed at runtime.
  3. **TUTOR_FLOW:** Ollama no-progress hijack → identical `local-fallback` checkpoint ×10; idle escalation keyed on message fingerprint not turn streak.
  4. **TUTOR_FLOW:** Full solution path + all formula hints visible → height drift; `sin(D)` stripped by `stripInternalTrackerLanguage` (fixed `044b92a`).
  5. **PERSONA:** "phase by phase" routed to empathy menu, not checkpoint directive.
  6. **INFRA:** DeepSeek `Premature close` — classify separately from graph failures.
- **Fix attempted (structural):**
  - `lib/proportion-evidence.js` — canonical sine-law pairing parser (declarative `proportion_validation` on cartridge).
  - `lib/concept-evidence.js` — `findNumericMismatchFeedback`, `downstreamImplicationParentIds`, `evidence_requires_numeric`.
  - `server.js` — numeric mismatch before misconceptions; idle-streak scaffold escalation; deterministic scaffold after 2 idle turns; prompt masks future steps; phase-by-phase → checkpoint.
  - `s4q17` — `proportion_validation` on setup; `reject_bands` on `computes_sin_d`; `evidence_requires_numeric` on `finds_bc_and_ab`.
- **Proof after fix:** `sim_s4q17_en_lazy_x5_2026-06-22T16-47-51.json` — **5/5**, **9/9**, all `review` verdicts, `0` fail.
- **Status:** superseded — round-3 was stochastic-green until `trig_ratio` fix (2026-06-23).
- **Next action:** User approval before any full 81-run; optional normal/challenger spot-check on s4q17.

## Hammer registry

| Timestamp (UTC) | Commit (approx) | Completed | Fail | Stall concept | Notes |
|---|---|---:|---:|---|---|
| `14-42-02` | pre-`406c5bb` | 3/5 | 2 | `sets_angle_d_sine_law` @ 3/8 | 8-concept graph |
| `15-01-28` | `832ba3e` | 3/5 | 2 | mixed early / sine-law | 8-concept |
| `15-16-38` | `406c5bb` | 0/5 | 5 | `sets_angle_d_sine_law` @ 3/8 | numeric-only gate regression |
| `15-48-14` | `1f51b6a` | 4/5 | 1 | `computes_sin_d` @ 4/9 | trial 4: `0.73` wrong sin(D) |
| `16-04-58` | `044b92a` | 3/5 | 2 | t1 `sets_angle_d`; t4 infra | 1 DeepSeek abort |
| `16-47-51` | round-2 engine | **5/5** | 0 | — | **9/9** all trials |
| `17-11-49` | round-3 hardening | **5/5** | 0 | — | **9/9** confirmation |
| `13-55-24` | pre-trig_ratio (protocol) | 4/5 | 1 | `finds_bc_and_ab` @ 1/9 | trial 3 numeric mismatch loop |
| `15-27-26` | trig_ratio fix | **5/5** | 0 | — | **9/9** hammer green |

## Failure mode index

| Mode | Blocked concept | Example student line | Engine fix | Status |
|---|---|---|---|---|
| Height over-round BC→70 | `finds_height` | `BC=70, h=21.34` | `reject_bands` on `finds_bc_and_ab` + tolerance override | **fix shipped** (round-3) |
| Proportion NL / inverted / compact | `sets_angle_d_sine_law` | `AB/sinD = 73/sin135` | `proportion_validation` parser | **fix shipped** |
| Proportion only, no sin(D) decimal | `computes_sin_d` | `so what now` after setup | split concept + idle escalation | partial |
| Wrong sin(D) band (0.73, 0.55) | `computes_sin_d` | `0.73. happy?` | `reject_bands` + mismatch handler | **fix shipped** |
| Skip-ahead sin(D) before setup lit | `sets_angle_d_sine_law` | `sin(D)=0.4778` first | downstream implication credit | **fix shipped** |
| sin(D) stripped in tutor text | (flow) | tutor says "compute sin" | `stripInternalTrackerLanguage` | closed (`044b92a`) |
| DeepSeek premature close | (runtime) | — | retry policy (pending) | open |
| Trig setup → numeric mismatch loop | `finds_bc_and_ab` | `sin55 = BC / 86?` then `cos55 = AB / 86?` | `trig_ratio` proportion_validation + mismatch guard | **fix shipped** (2026-06-23) |

## Rules for future agents

0. **Read first:** [s4q17-source-booklet-authority-2026-06-25.md](s4q17-source-booklet-authority-2026-06-25.md) — official Q17 solution, ∠ABD vs ∠BAD, sine-law pairing, height ≠ CE.
1. Default proof for lazy×s4q17: `node student-engine/run.js -p lazy -q s4q17 --trials 5 --save`.
2. Report concept counts as **X/9** after `1f51b6a`.
3. Classify runtime errors separately from graph failures.
4. Append a log entry before updating persona insights or CHANGELOG.
5. Do not add keyword lists for sine-law proportions — extend `proportion_validation` or parser.
6. No full Sec 4 81-run without explicit user approval.
