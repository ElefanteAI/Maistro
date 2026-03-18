# Tutoring Design

MAESTRO implements a strict Socratic method. The tutor **never gives answers directly** — it guides the student to discover solutions through questioning.

## Session Flow

```
Session Start
    │
    ▼
INTRO HOOK ── Greeting + topic orientation + one guiding question
    │          Never restates the problem or names the answer
    ▼
GUIDED EXPLORATION ── Loop:
    │  1. Tutor asks about the next BLOCKED concept
    │  2. Student responds
    │  3. Dual evaluator: keywords + LLM-as-Judge → concept LIT or stays BLOCKED
    │  4. If stuck: escalate hints (Level 1 → 2 → 3)
    │  5. If misconception: targeted correction
    │  6. If disengaged: empathy + connection + choices
    │
    ▼
ALL CONCEPTS LIT
    │
    ▼
CELEBRATION + REFLECTION ── Congratulations, answer revealed,
    │                        2-3 extension questions (one at a time)
    ▼
SESSION COMPLETE ── Next Question button appears
```

## Hint Escalation

When students signal they're stuck ("idk", "stuck", "help", "no idea", "confused", "lost"), the system escalates through three levels:

| Level | Trigger | Strategy |
|-------|---------|----------|
| **1** | First stuck signal | Gentle redirect: "Let's step by step..." + concept focus + `formula_explanation` |
| **2** | Second stuck on same concept | `novice_scaffold`: simplified first question with hint options |
| **3** | Third+ stuck | Direct formula walkthrough with guided completion |

Each level provides progressively more direct guidance while still maintaining the Socratic approach (questions, not answers).

## Misconception Handling

Each concept can define `misconceptions` — known wrong answers paired with targeted corrections:

```json
"misconceptions": {
  "mode confusion": "Remember: the mode is the most frequent value, not the middle one.",
  "mean equals median": "The mean and median are different measures — try computing both separately."
}
```

Before stuck/disengagement checks, the system matches student messages against all misconceptions for currently BLOCKED concepts. If a match is found, the tutor delivers the specific correction instead of a generic response.

For MC questions, misconceptions are derived from the source exam's distractors — each wrong option tests a specific student error (sign confusion, formula inversion, notation misread, etc.).

## Disengagement Recovery

When students signal disengagement ("boring", "don't care", "skip", "whatever", "give up"), the system activates `engagement_response`:

1. **Empathy**: "I get it — this is a tough one."
2. **Why it matters**: Real-world connection to the math concept
3. **Choices**: Three options for the student to choose from

The third choice ("Just the answer") must NEVER contain the actual answer value — that would violate the leakage guardrail.

## Tone Rules

These rules are embedded in the LLM system prompt:

- Use "you" and "we" — conversational, not academic
- Bold key terms with `**double asterisks**`
- End every tutor message with a question (keeps the Socratic loop active)
- NEVER condescend: "it's easy", "you should know this", "simply" are all forbidden
- NEVER restate the problem text
- NEVER announce the correct answer until all concepts are LIT
- NEVER name the solving method in the opening (it collapses the discovery process)

## Anti-Leakage Architecture

The #1 security concern in MAESTRO is **premature answer disclosure**. Multiple layers prevent this:

### Surface Contracts

| Surface | Shows | Never Shows |
|---------|-------|-------------|
| **Problem panel** | Verbatim source text only | Tips, coaching, inferred summaries |
| **Diagram** | Structural visual info only | Formulas, answer values, worked hints, coaching |
| **Title** | Neutral identification | Method names that collapse the problem |
| **Tutor opening** | Orientation + one question | Problem restatement, strategy enumeration, answer |
| **API `/api/cartridge/:id`** | Safe subset only | Solutions, keywords, guardrails |

### Leakage Guardrails

Every cartridge defines `leakage_patterns` — phrases that would spoil the answer. These are injected into the system prompt:

```
GUARDRAILS — NEVER say these phrases directly:
  - "option 2"
  - "$24"
  - "$36.80"
Guide the student to discover these ideas themselves.
```

### API-Level Stripping

`GET /api/cartridge/:id` returns a stripped version. These fields are NEVER sent to the browser:

- `evidence_keywords` (would let students game keyword matching)
- `formula_explanation` (contains full solution math)
- `misconceptions` (contains answer details)
- `solution_path` (step-by-step solution)
- `final_answer` (the answer itself)
- `guardrails` (would reveal what not to say, implying the answer)
- `strategy_overview` (solving approach)

## Local Fallback

When no LLM is available (offline, API down, circuit breaker tripped), `buildLocalTutorReply()` provides rule-based responses:

1. **Misconception matching** — checks student message against known wrong answers
2. **Clarification matching** — topic-based definition lookup
3. **Stuck detection** — graduated 3-level hint escalation using `formula_explanation`
4. **Disengagement recovery** — empathy + connection + choices from `engagement_response`
5. **Default** — acknowledge progress and guide toward next BLOCKED concept

This ensures tutoring quality degrades gracefully rather than failing completely.
