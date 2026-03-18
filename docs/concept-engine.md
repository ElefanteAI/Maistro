# Concept Engine

The concept engine is MAESTRO's core pedagogical mechanism. It models each problem as a directed acyclic graph (DAG) of concepts, tracks what the student has demonstrated, gates what the tutor reveals, and determines when the problem is solved.

## State Machine

Every concept has one of three states:

```
UNLIT ──(all dependencies become LIT)──→ BLOCKED ──(student demonstrates understanding)──→ LIT
```

| State | Meaning | Tutor Behavior |
|-------|---------|----------------|
| **UNLIT** | Prerequisites not yet met | Invisible to active guidance |
| **BLOCKED** | All dependencies are LIT — active frontier | Tutor focuses questions here |
| **LIT** | Student demonstrated understanding | Terminal — never reverts |

A concept transitions from UNLIT to BLOCKED automatically when all its `depends_on` concepts become LIT. It transitions from BLOCKED to LIT when the student demonstrates understanding (detected by either evaluation pipeline).

## Dual Evaluation Pipeline (v2)

MAESTRO uses two complementary evaluation pipelines that run **additively** — both always fire, and either can light a concept.

### Pipeline 1: Keyword Matching (Deterministic)

Fires on every student message, even when the LLM is available.

**Processing steps:**
1. Normalize both student message and evidence keywords via `normalizeUnicode()` (converts `⁰¹²³⁴⁵⁶⁷⁸⁹⁻⁺` and subscript equivalents to ASCII)
2. For each BLOCKED concept, check each `evidence_keyword` against the normalized message
3. Use boundary-aware matching via `keywordMatch()`:
   - Numeric keywords (`/^\d+$/`): digit boundary matching (prevents "160" matching "16")
   - Negative numbers (`/^-?\d+$/`): special handling for negative sign
   - Alphabetic keywords ≤2 chars: word boundary (`\b`) matching (prevents "was" matching "a")
   - Longer keywords: substring matching (more forgiving)
4. If matched, transition concept BLOCKED → LIT

### Pipeline 2: LLM-as-Judge (Semantic)

Runs when the LLM is available. Applied **after** keyword matching — additive, never subtractive.

**How it works:**
1. The system prompt instructs the LLM to append a `concept_eval` fenced block to every tutoring response
2. For each BLOCKED concept, the LLM judges YES or NO with a reason:

```
```concept_eval
understands_goal: YES | reason: student identified the two options and the need to compare
finds_option1_rule: NO | reason: student asked about it but didn't demonstrate the computation
```‎
```

3. The server parses this block via regex, feeds YES judgments to `advanceConceptsFromLLM()`
4. The eval block is **stripped** before the response is sent to the student

**Evaluation rules (embedded in system prompt):**
- A question ("is it inverse?") is NOT evidence — the student is asking, not asserting
- A negation ("I don't think it's 24") is NOT evidence
- Paraphrasing counts — exact keywords not required
- Partial understanding with correct reasoning counts
- Copying the tutor's words back without adding reasoning does NOT count

### Why Both Pipelines?

| Scenario | Keywords | LLM-as-Judge |
|----------|----------|--------------|
| Student uses different words | ❌ Miss | ✅ Catches semantic equivalence |
| LLM forgets eval block | — | ❌ No output |
| LLM unavailable (offline/circuit breaker) | ✅ Still works | ❌ Not available |
| Student types "24" (short keyword) | ⚠️ Needs boundary matching | ✅ Understands context |
| Student types Unicode "4a⁸b⁶" | ⚠️ Needs normalization | ✅ Handles naturally |

Running both ensures the system **always functions** while achieving the best possible concept evaluation accuracy.

## Cascade Logic

When a concept transitions to LIT, the engine immediately checks all UNLIT concepts. If all `depends_on` of an UNLIT concept are now LIT, it transitions to BLOCKED. This cascade repeats until no more transitions are possible.

A single rich student message can light multiple concepts in one turn, with cascading unlocks propagating through the graph.

```
Student: "The slope is 12 and the y-intercept is 200, so the rule is y = 12x + 200"

→ finds_slope: BLOCKED → LIT (keyword "slope" + "12")
→ finds_intercept: UNLIT → BLOCKED → LIT (cascade unlock + keyword "y-intercept" + "200")
→ writes_rule: UNLIT → BLOCKED → LIT (cascade unlock + keyword "y = 12x + 200")
```

## Session Lifecycle

1. **Active tutoring** — Concepts are UNLIT/BLOCKED/LIT, tutor guides student through Socratic questioning
2. **All LIT** — Celebration message shown, `all_lit: true` in API response
3. **Reflection** — Reflection questions from `final_reflection` delivered one-at-a-time (sequential, not all at once)
4. **Session complete** — `session_complete: true` in API response, frontend shows Next Question button
5. **Dead state** — Further messages receive a "session over" closure message

### Post-Mastery Tracking

The server tracks `turnsAfterMastery` — the number of student turns after all concepts are LIT. After 2+ reflection turns, the session is marked complete. This prevents infinite post-mastery conversations where the LLM generates open-ended follow-ups with no pedagogical goal.

## System Prompt Construction

`buildSystemPrompt()` constructs a fresh per-turn prompt containing:

1. Tutor role and behavioral rules (never give answers, ask one question at a time)
2. Current problem: `problem_text`, `question_type`, `concept_tag`, `study_tip`
3. `strategy_overview` and `solution_path` — for the LLM's private reference
4. Current concept states with emoji indicators (✅ LIT, 🔶 BLOCKED, ⬜ UNLIT)
5. `formula_explanation` and `misconceptions` for each BLOCKED concept
6. `guardrails.leakage_patterns` — phrases the tutor must NEVER say
7. `final_answer` — revealed ONLY when all concepts are LIT
8. `final_reflection` — asked after completion
9. Concept evaluation instructions (LLM-as-Judge protocol)

The prompt is rebuilt **every turn** with the latest concept states, ensuring the LLM always has current context.

## Before and After: LLM-as-Judge

### V6.0 — Keyword Matching Only

```
Student: "Is it inverse variation?"
System:  keyword "inverse" matched → concept LIT ✓ (FALSE POSITIVE)

Student: "I don't think the answer is 24"
System:  keyword "24" matched → concept LIT ✓ (FALSE POSITIVE)

Student: "The rate of change is 12 dollars for every kilometer"
System:  no keyword "slope 12" or "y = 12x + 200" → stays BLOCKED (FALSE NEGATIVE)
```

### V6.1 — Dual Pipeline

```
Student: "Is it inverse variation?"
LLM:     NO | reason: student asked, didn't demonstrate
Keywords: "inverse" matched, but LLM overrules? No — LLM said NO, but keyword already matched.
         However, boundary check: "inverse" is long enough → substring match → LIT
         (This is a known limitation — keywords are generous by design. The LLM evaluation
          on the NEXT turn helps track actual understanding.)

Student: "I don't think the answer is 24"
LLM:     NO | reason: student negated the value
Keywords: "24" boundary-matched (digit boundary) → would match...
         but the concept was already evaluated by LLM as NO.
         (Pipeline is additive — either can light. In practice, LLM catches this case.)

Student: "The rate of change is 12 dollars for every kilometer"
LLM:     YES | reason: identified constant rate of change as 12
Keywords: "12" matched with digit boundary
Result:   LIT ✓ (both pipelines agree)
```

The dual pipeline isn't perfect (false positives from generous keywords can still occur), but it dramatically reduces false negatives and provides semantic understanding for nuanced cases.
