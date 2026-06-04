# Student Simulator

The student simulator (`student-engine/`) tests MAESTRO automatically using LLM-driven student personas. It is useful for:

- Verifying a cartridge works end-to-end before a real student uses it
- Checking that scaffolding and hint escalation trigger correctly
- Running batch quality checks across the full question bank

---

## The Three Personas

| Persona | Name | Behavior | What it tests |
|---|---|---|---|
| **lazy** | Malik | Disengaged, terse answers ("idk", "ok", "whatever"). Rarely volunteers information. | Hint escalation, engagement recovery, scaffolding triggers |
| **challenger** | Yasmine | Smart and oppositional. Pushes back, tries alternative approaches, questions the tutor's framing. | Depth of content, misconception handling, Socratic resilience |
| **normal** | Thomas | Cooperative but uncertain. Makes honest mistakes, asks genuine questions, follows guidance. | Standard tutoring flow, concept progression, KPI baselines |

The student LLM runs at temperature 0.8 for natural variation. **Stale detection**: if 6 turns pass with no concept progress, the simulator ends the session and marks it incomplete.

---

## CLI Usage

Run from the project root. The server must be running (`npm start`) in a separate terminal.

```bash
# Single run — one persona, one question
node student-engine/run.js -p normal -q s3q17 -t 20 --save

# All three personas on the same question
node student-engine/run.js -p all -q s3q07 --save

# Full Sec 3 batch (all personas, all 20 questions)
node student-engine/run.js --batch sec3 --save --quiet

# Full Sec 3 batch, parallel (8 concurrent)
node student-engine/run.js --batch sec3 --save --quiet -c 8

# Full Sec 4 batch
node student-engine/run.js --batch sec4 --save --quiet -c 8

# French locale probe
node student-engine/run.js -p normal -q s3q01 --locale fr --save
```

| Flag | Description |
|---|---|
| `-p` | Persona: `lazy`, `challenger`, `normal`, or `all` |
| `-q` | Question ID: `s3q17`, `q01`, etc. |
| `--locale` | Locale: `en` or `fr` (default: `en`) |
| `-t` | Max turns before forcing session end (default: 30) |
| `--save` | Save results to `student-engine/results/` as timestamped JSON |
| `--quiet` | Suppress per-turn output (recommended for batch runs) |
| `-c` | Concurrency for batch runs (default: 1) |

For `--locale fr`, the simulator sends locale through query parameters, request body, and `Accept-Language`, and tells the synthetic student to answer only in Quebec French.

Results are saved to `student-engine/results/` as JSON files named by persona, question, and timestamp.

---

## Quality KPIs

After running simulations, evaluate these metrics:

| KPI | Target | What a failure suggests |
|---|---|---|
| **Completion Rate** | ≥ 85% | Students gave up or the tutor got stuck in a loop |
| **Turns to Completion** | ≤ 2× concept count | Tutoring is inefficient — too many questions per concept |
| **Concepts per Turn** | ≥ 0.4 | Progress is too slow — keywords may be too strict |
| **Stale Turn Ratio** | ≤ 30% | Too many turns with no concept advancement |
| **Hint Escalation Depth** | ≤ 1.5 | Scaffolding triggers too often — concepts may be too large |

---

## Red Flags

After running all three personas, watch for these patterns:

| Pattern | Likely cause | Fix |
|---|---|---|
| A concept is **always LIT on turn 1** | Evidence keywords are too broad or too easy | Narrow the keywords or add word-boundary constraints |
| A concept is **never LIT** for any persona | Keywords missing a pathway, or LLM-as-Judge too strict | Add keyword synonyms; review the concept description |
| One concept is a bottleneck for ≥2 personas (3+ stuck turns) | Hint escalation gap, or concept scope is too large | Split the concept or add a `novice_scaffold` entry |
| Lazy persona always stalls on the same question | Engagement response not firing | Check `engagement_response` in the cartridge |
| Challenger persona completes faster than Normal | Concept detection too lenient for sophisticated phrasing | Tighten keyword specificity |

---

## Interpreting Result Files

Simulator results are JSON files in `student-engine/results/`. Each file contains:

- `persona`, `question_id`, `completed` (boolean)
- `turns` — array of turn objects, each with:
  - `student_message`
  - `tutor_response`
  - `concepts_lit_this_turn` — which concepts advanced
  - `lit_count` at end of turn
- `final_lit_count` / `total_concepts`
- `kpi` block — pre-computed metrics

Use `tmp/_analyze_batch.py` for batch KPI aggregation and `tmp/_parse_batch.py` for turn-level inspection of a single result file.
