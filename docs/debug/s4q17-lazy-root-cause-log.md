# S4Q17 lazy root cause log

> Append-only. Newest entry at top. Do not delete rows; mark superseded in Status.

## Quick status

- Cartridge concepts: **9** (`sets_angle_d_sine_law` + `computes_sin_d` split since `1f51b6a`)
- Bank-wide Sec 4: **RED** (latest full gate: `sim_batch_sec4_en_2026-06-22T13-50-59.json`)
- Lazy slice: **stochastic-green** — `sim_s4q17_en_lazy_x5_2026-06-22T17-11-49.json` **5/5** at **9/9** after round-3 structural hardening (prior: `16-47-51`)
- Prior best: **4/5** (`15-48-14`) before proportion parser + idle escalation + reject_bands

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
- **Status:** **stochastic-green** (round-3 confirmation).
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
- **Status:** **stochastic-green** on lazy×s4q17 hammer (2026-06-22).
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

## Rules for future agents

1. Default proof for lazy×s4q17: `node student-engine/run.js -p lazy -q s4q17 --trials 5 --save`.
2. Report concept counts as **X/9** after `1f51b6a`.
3. Classify runtime errors separately from graph failures.
4. Append a log entry before updating persona insights or CHANGELOG.
5. Do not add keyword lists for sine-law proportions — extend `proportion_validation` or parser.
6. No full Sec 4 81-run without explicit user approval.