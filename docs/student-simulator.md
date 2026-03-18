# Student Simulator

The `student-engine/` directory provides automated end-to-end testing using LLM-driven student personas that interact with MAESTRO's tutor API.

## Purpose

The simulator validates that the tutoring system works end-to-end: opening hooks, concept progression, hint escalation, misconception handling, and session completion. It helps identify:

- Cartridges where no persona can light any concepts (broken keywords/scaffolding)
- Concepts that are always-LIT on the first turn (keywords too broad)
- Concepts that are never-LIT across all personas (missing evidence pathways)
- Stale tutoring loops where the conversation goes nowhere

## Three Personas

| Persona | Name | Effort | Accuracy | Attention Span | Personality |
|---------|------|--------|----------|----------------|-------------|
| **lazy** | Malik | 0.20 | 0.45 | 5 turns | Disengaged, terse ("idk", "ok", "whatever"). Not stupid — just checked out. Occasionally surprises with correct intuition. |
| **challenger** | Yasmine | 0.70 | 0.65 | 12 turns | Smart, oppositional, questions everything. Tries alternative approaches. Gets excited on deep understanding ("OHHH wait, that's cool"). |
| **normal** | Thomas | 0.55 | 0.50 | 15 turns | Cooperative, lacks confidence. Second-guesses correct answers ("I think... maybe?"). Makes classic student mistakes. Learns genuinely. |

Each persona has:
- A detailed LLM system prompt (30+ lines) shaping behavior
- Behavior templates for different situations (opening, stuck, disengaged, success, wrong attempt)
- Numeric traits driving dynamic modifiers

## Simulation Mechanics

```
Student Engine                          MAESTRO Server
────────────────                        ──────────────
1. Load persona config
2. POST /api/start (get intro)     ──→  Start session, send intro_hook
3. Generate student response       ←──  Student LLM plays persona
4. POST /api/chat (send response)  ──→  Evaluate concepts, generate tutor reply
5. Parse concept states
6. Loop until all_lit or max_turns or stale
7. Save results to JSON
```

### Parameters

- **Student LLM**: Runs at temperature 0.8 (high variability), max 200 tokens
- **Conversation window**: 20 messages for student LLM context
- **Stale detection**: No concept progress for 6 consecutive turns → simulation ends
- **Dynamic modifiers**: Frustration builds over turns, attention drifts past span threshold, careless errors injected based on `accuracy_base` probability
- **Role flipping**: Tutor messages become "user" in the student's LLM context and vice versa

## CLI Usage

```bash
# Single persona, single question
node student-engine/run.js -p normal -q s3q17 -t 20 --save

# All three personas against one question
node student-engine/run.js -p all -q s3q07 --save

# Batch: all personas × all Sec 3 questions
node student-engine/run.js --batch sec3 --save --quiet

# Parallel batch (8 concurrent simulations)
node student-engine/run.js --batch sec3 --save --quiet -c 8

# With local Ollama model
node student-engine/run.js -p lazy -q s3q01 --provider ollama
```

### Options

| Flag | Description |
|------|-------------|
| `-p, --persona` | `normal`, `lazy`, `challenger`, or `all` |
| `-q, --question` | Question ID (e.g., `s3q17`, `q01`) |
| `-t, --turns` | Max turns (default: 20) |
| `--batch` | Run all personas × all questions for a level (`sec3` or `sec4`) |
| `--save` | Save results to `student-engine/results/` |
| `--quiet` | Suppress turn-by-turn output |
| `-c, --concurrency` | Parallel simulations (default: 1) |
| `--provider` | Override LLM provider (`xai` or `ollama`) |

Results are saved as timestamped JSON with full conversation logs.

## KPIs

### Per-Session

| KPI | Formula | Target |
|-----|---------|--------|
| Completion Rate | `lit_count / total_concepts × 100` | ≥ 85% |
| Turns to Completion | Total student turns at `all_lit` | ≤ 2× concept count |
| Concepts per Turn | `concepts_lit / turns_used` | ≥ 0.4 |
| Stale Turn Ratio | `turns_without_progress / total_turns` | ≤ 30% |
| Hint Escalation Depth | Average stuck_level reached | ≤ 1.5 |

### Per-Cartridge

| KPI | Red Flag |
|-----|----------|
| Always-LIT concepts | Too-easy keywords (lights on first turn for all personas) |
| Never-LIT concepts | Missing evidence pathways |
| Bottleneck concepts | ≥2 personas stuck ≥3 turns |
| Answer-before-LIT | Student states answer before last concept lit (graph too permissive) |

### Cross-Persona

| KPI | Lazy | Challenger | Normal |
|-----|------|------------|--------|
| Completion Rate | Lower expected | High expected | Moderate |
| Stale Turns | Higher expected | Lower expected | Baseline |
| If Lazy finishes 0% | → Scaffolding too complex |
| If Challenger takes MORE turns | → Tutor talking down |
| If Normal has high stale | → Keywords too narrow |

## Cost

Running simulations doubles LLM cost (student LLM + tutor LLM):

| Scenario | Estimated Cost (xAI Grok) |
|----------|--------------------------|
| 1 persona × 1 question | ~$0.05–0.15 |
| 3 personas × 1 question | ~$0.15–0.45 |
| 3 personas × 47 questions | ~$7–21 |

Using Ollama is free but produces lower-quality student simulation.
