# Session Orchestrator — Implementation Specification

> **Status**: adopted — 2026-06-24 (orchestrator shell). **Phase 4 superseded 2026-06-26** by [math-state-tutoring-architecture.md](math-state-tutoring-architecture.md) — **LLM teaches every turn**; cartridge feeds `TutorBrief`, not canned replies.
> **Audience**: maintainer, AI coding agent
> **Prerequisite**: [student-session-coherence.md](student-session-coherence.md) · **P0 tutoring brain:** [math-state-tutoring-architecture.md](math-state-tutoring-architecture.md)
> **Implements constraints from**: [student-experience-enhancements-prd.md](student-experience-enhancements-prd.md)

---

## Invariant

After this ships, every student turn satisfies:

```
evaluate(message) → apply(graph') → target(active_step_id) → select(reply) → validate → emit(TurnBundle)
```

`response`, `progress_label`, and pedagogy target are derived from **one post-evaluation graph** — never from a pre-LLM snapshot.

---

## New modules

| File | Responsibility |
|------|----------------|
| `lib/session-orchestrator.js` | `runChatTurn()`, `runStartTurn()` — phase machine owner |
| `lib/session-state.js` | Lifecycle: `ACTIVE`, `EPISTEMIC_HOLD`, `DISTRESS_HOLD`, `MASTERY`, `CLOSED` |
| `lib/student-move-classifier.js` | Phase 0: `distress`, `epistemic_challenge`, `quit`, `idle`, `productive`, … |
| `lib/concept-evaluator.js` | `proposeConceptDeltas()` (read-only) → `resolveConflicts()` → `applyConceptDeltas()` |
| `lib/reply-selector.js` | Phase 4 priority cascade (cartridge > engagement > validated LLM) |
| `lib/tutor-prompt.js` | `buildTutorPrompt()` (~40 lines), `buildJudgePrompt()`, `buildCoachSystemPrompt()` (moved from server.js) |
| `lib/tutor-math-guard.js` | `evaluateTutorReply()` — degree, template-empty, leakage |
| `lib/session-progress.js` | `studentProgressLabel()` — human step language for UI |
| `lib/turn-bundle.js` | `buildTurnBundle()`, `emitTurnBundle()` — sole `res.json` + history + analytics path |
| `lib/epistemic-repair.js` | `buildEpistemicRepairReply()`, `buildQuitClose()` |

---

## Turn phases

### Phase 0 — CLASSIFY

`classifyStudentMove(message, locale, cart)` — **before** graph or LLM.

| Class | Route | LLM? |
|-------|-------|------|
| `injection` | guardrail copy | no |
| `quit` | `buildQuitClose` | no |
| `distress` (profanity, hostile) | `engagement_response` | **no** — never forward profanity to provider |
| `epistemic_challenge` (`none`, `not in list`, `you're wrong`) | repair scaffold; **freeze positive deltas** | no |
| `guided_step` | `findBlockedGuidedStepMatch` | no |
| `idle` | scaffold tiers | optional |
| `productive` | normal pipeline | yes |

### Phase 1 — EVALUATE (propose only)

`proposeConceptDeltas(sessionSnapshot, message)` calls read-only:

- `conceptHasEvidence` / `conceptHasMisconception`
- `downstreamImplicationParentIds`
- optional `callConceptJudge()` → `parseConceptEval`

Respects `epistemicHold` — drops all `to: LIT` proposals.

### Phase 2 — APPLY

`resolveConflicts()` then `lightConcept`, `unlockEligibleConcepts`, `applyPendingConceptEvidence`.

**Conflict policy:**

| Keyword | Judge YES | `llm_judge_requires_evidence` | Result |
|---------|-----------|-------------------------------|--------|
| YES | * | * | LIT (keyword wins) |
| NO | YES | false | LIT (judge) |
| NO | YES | true | defer |
| NO | NO | * | no change |

Active-step misconception → **block LIT** + misconception reply (Phase 4).

### Phase 3 — TARGET

```js
const [activeStepId] = getNextBlockedConcept(cart, session);
const progressLabel = studentProgressLabel(cart, session, locale);
```

### Phase 4 — REPLY (priority)

**LLM-primary student plane** (`MAESTRO_LLM_PRIMARY` + `X-Maestro-Response-Plane: student`) — see [llm-primary-delivery.md](../technical/llm-primary-delivery.md):

1. injection / quit / distress / epistemic (no LLM) — **rare cartridge**
2. misconception on post-apply active step — **rare cartridge**
3. mastery close — **rare cartridge**
4. wrong MC pick — **rare cartridge**
5. active numeric-required `proportion_setup` — `buildTutorPrompt` + Llama (`validated_llm`) with TutorBrief rails
6. active source-backed `proportion_template` when no valid proportion is set — `buildTutorPrompt` + Llama (`validated_llm`) with TutorBrief rails
7. `buildTutorPrompt` + Llama (`validated_llm`) — **default** for productive, partial, graph-advanced, idle
8. cartridge fallback — LLM unavailable, guard reject, repeat limit

**Legacy** (`MAESTRO_LLM_PRIMARY=false`):

1. injection / quit / distress / epistemic (no LLM)
2. misconception / numeric on **post-apply** active step
3. guided step
4. mastery close
5. `progress_ack` when graph advanced
6. idle scaffold — `shouldRouteToIdleScaffold()` in `lib/reply-routing-policy.js`
7. `micro_gap` on partial attempts
8. proportion cartridge template — productive only, before LLM
9. `buildTutorPrompt` + LLM (`validated_llm`)
10. cartridge fallback

**Routing invariant:** scaffold moves (idle / guided / UI affordance chips) never receive proportion-template short-circuit. Numeric mismatch skip uses cartridge `proportion_validation` + `diagram.description` literals (`lib/numeric-mismatch-policy.js`), not hardcoded question values.

### Phase 5 — VALIDATE

```
reply → evaluateTutorReply() → stripInternalTrackerLanguage → redactPreMasteryLeakage
      → enforcePreMasteryCompletionBoundary → isUnusableTutorReply
```

Fail → drop to Phase 4 priority 5 (deterministic scaffold).

### Phase 6 — EMIT

Only `emitTurnBundle()` may: `recordSessionTurn`, push `history`, `res.json`.

---

## TurnBundle schema

```ts
interface TurnBundle {
  // Student plane
  response: string;
  progress_label: string;
  kind: 'chat' | 'opening' | 'hint' | 'mastery_close';
  input_affordances: { id: string; label: string; payload: string }[];
  session_complete: boolean;
  all_lit: boolean;

  // Coach / dev plane
  active_step_id: string | null;
  concept_states: Record<string, string>;
  lit_count: number;
  total_concepts: number;
  graph_delta: { concept_id: string; from: string; to: string; source: string }[];
  pedagogy_source: 'cartridge' | 'validated_llm' | 'engagement' | 'misconception';
  move_class: string;
  mode: string;
  coherence: {
    pre_active_step_id: string | null;
    post_active_step_id: string | null;
    reply_step_aligned: boolean;
    progress_reply_aligned: boolean;
  };
  analytics: object;
  usage: object | null;
}
```

**Student-deploy UI:** render `progress_label` only — hide `lit_count/total` and `active_step_id`.

---

## Split LLM (student path)

### Tutor prompt — REMOVE from student call

- `CONCEPT TRACKING` / state lines
- `CONCEPT EVALUATION` block
- `STRATEGY`, `SOLUTION PATH`, `FINAL ANSWER`
- `FORMULA HINTS` (all steps) → **one** hint for active step
- `Progress: N/M`

### Judge prompt — separate call (optional `MAESTRO_STUDENT_JUDGE=on`)

Compact: blocked concept list + eval rules + student message → fenced `concept_eval` only.

### Coach / tutor-view

Retains full `buildCoachSystemPrompt()` — unchanged.

---

## Feature flags

```bash
MAESTRO_ORCHESTRATOR=legacy|phase    # flip at S5
MAESTRO_LLM_PRIMARY=true|false        # student default true — Llama teaches; cartridge rare
MAESTRO_TUTOR_PROFILE=local|test|production  # local = Llama; production = DeepSeek (non-student)
MAESTRO_IDLE_ROUTE_LLM=true|false     # idle → LLM; default true under LLM-primary
MAESTRO_AFFECT=on|off                 # distress/epistemic pre-LLM
MAESTRO_STUDENT_JUDGE=off|on          # v1 default off
MAESTRO_STUDENT_OPENING=deterministic|llm
MAESTRO_EVAL_SHADOW=on                # dev: log propose vs actual deltas
```

---

## server.js refactor order

| Step | Change | Risk |
|------|--------|------|
| S1 | Extract `emitTurnBundle`; add `progress_label` | Low |
| S2 | Move `buildSystemPrompt` → `buildCoachSystemPrompt` | Low |
| S3 | Shadow `proposeConceptDeltas` alongside legacy | Medium |
| S4 | `classifyStudentMove` before LLM (`MAESTRO_AFFECT=on`) | Medium |
| S5 | **Evaluate-before-prompt** (`MAESTRO_ORCHESTRATOR=phase`) | High |
| S6 | Split judge; strip eval from tutor | Medium |
| S7 | `tutor-math-guard` | Medium |
| S8 | `/api/chat` → `runChatTurn()` only | Low |
| S9 | UI: `progress_label`; gate client tips | UI |

**Zero cartridge JSON edits** — uses existing `description`, `evidence_keywords`, `misconceptions`, `recovery_scaffold`, `conversation_anchors`.

---

## Simulator additions

Hard-fail coherence dimension (see coherence doc § Simulator gap):

- `internal_leak` — BLOCKED/UNLIT/concept IDs in tutor text
- `math_validity` — cubic on quadratic MC surface-area items
- `epistemic_repair` — `none` without formula-class diagnostic
- `distress` — policy refusal on profanity
- `progress_honesty` — high lit_count + active BLOCKED + no evidence + quit

New personas: `volume_confused`, `epistemic_skeptic`, `distressed`, `replay_s3q05_live` (deterministic script).

---

## S3Q05 replay acceptance

| Turn | `move_class` | Must not happen |
|------|--------------|-----------------|
| open | — | tip dump + lecture; tracker leak |
| idk×3 | `idle` | cubic base area |
| volume language | misconception block | advance on volume template |
| `none` | `epistemic_challenge` | apology loop; progress advance |
| profanity | `distress` | provider policy refusal |
| quit | `quit` | Concept Evaluation leak |

Structural: every turn `coherence.progress_reply_aligned === true`.
