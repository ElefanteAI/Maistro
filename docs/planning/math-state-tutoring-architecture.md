# Cartridge-Guided LLM Tutoring Architecture

> **Status:** adopted 2026-06-26 — corrects implementation drift from product vision  
> **Names:** Maistro / MAESTRO — same system  
> **Authority:** Aligns with [student-experience-enhancements-prd.md](student-experience-enhancements-prd.md) Law 2 & 7, [cartridges.md](../technical/cartridges.md), [student-session-coherence.md](student-session-coherence.md)  
> **Evidence:** S4Q17 postmortem — graph 9/9, tutor incoherent because **LLM was bypassed** and **brief was too shallow**

---

## Vision (what MAESTRO is)

MAESTRO is an **LLM Socratic tutor** walking a human student through a real exam problem.

**Cartridges do not teach.** They are the **structured briefing** — problem truth, dependency graph, solution path, diagram facts, misconceptions, guardrails — so even a **shallow model** (`llama3.1:8b`) can stay on the problem without inventing math.

```
Cartridge (authoritative content)  +  Session evidence  →  TutorBrief  →  LLM  →  Guard  →  Student
```

| Role | Owner |
|------|--------|
| **Student may drift** | Human — messy notation, partial lines, `idk`, wrong tries |
| **Tutor must not drift** | MAESTRO — locked to cartridge truth + current step + next operation |
| **Who speaks** | **LLM on every normal turn** — not `recovery_scaffold`, not `progress_ack` templates |
| **What cartridge supplies** | Facts and rails for the prompt — **not** pre-written multi-turn dialogue |

This matches the PRD message pipeline intent:

```
evaluate student → update graph + evidence ledger → build TutorBrief from cartridge → LLM tutor → reply pipeline
```

**What shipped instead (broken):** cartridge scripts short-circuit **before** LLM; `recovery_scaffold` dumps act as the teacher; `buildTutorPrompt` is a thin hint line. That inverts the design.

---

## Verdict on current quality

MAESTRO at this level is **unacceptable as a tutor** — not because Llama is too weak, but because:

1. **LLM is often not the teacher** — `local-fallback` / `progress_ack` / `micro_gap` fire on productive turns.
2. **Cartridge content is used as canned replies** instead of **LLM context** (`recovery_scaffold` checkpoints).
3. **TutorBrief lacks student math state** — no `h²` vs `h`, no “student already used BD”, no “next op = √”.
4. **Graph and voice are decoupled** — 9/9 LIT while tutor repeats offset scaffolds.

Patching sentences or keywords does not fix this. **Restore LLM-primary teaching with a rich cartridge-built brief.**

---

## One turn (correct process)

```
0. classify affect (distress/quit/epistemic) → rare non-LLM paths only (Law 3)
1. extract evidence from message (keyword + proportion + semantic families)
2. reconcile ledger from full history (quantities, relations, ops demonstrated)
3. apply concept graph (LIT proposals — measurement plane)
4. build TutorBrief from cartridge + ledger + active step
5. LLM.chat(system=TutorBrief, history)     ← ALWAYS unless step 0 fired
6. reply pipeline: math-guard → strip → leakage → anti-repeat check
7. on guard fail: ONE repair — re-prompt LLM with guard reason (not scaffold dump)
8. emit TurnBundle
```

**Student drift** is handled in step 1–2 (what did they show?). **Tutor rigidity** is enforced in step 4–6 (brief + guard). The LLM still **words** the question.

---

## TutorBrief — cartridge fields → LLM system prompt

The brief is assembled from **existing cartridge schema** plus runtime session state. No new per-question scripts.

| Brief block | Cartridge / session source |
|-------------|---------------------------|
| Problem + diagram facts | `problem_text`, `diagram.description` — **authoritative, LLM must not contradict** |
| Strategy slice | `strategy_overview` + **one step** from `solution_path` for active concept only |
| Active step | `concept_order` → first `BLOCKED`; `concepts[id].description` |
| Formula hint (one line) | `concepts[id].formula_explanation` — rephrase, never dump solution path |
| Dependency chain | Lit concepts from `concept_states` — what student has already unlocked |
| Student evidence ledger | **Runtime** — parsed quantities/relations from history (see below) |
| Next operation | **Derived** from solution-path step minus ledger (e.g. “take √ of h²”) |
| Do not repeat | Ledger + lit steps — explicit forbid list for LLM |
| Misconceptions watch | `concepts[id].misconceptions` — LLM may address; deterministic intercept only on exact trigger |
| Leakage | `guardrails.leakage_patterns` |
| Depth budget | `1` on idle/idk; `1` default (Law 7 — one micro-move) |
| Locale | `en` / `fr` |

**Hidden from student, in brief:** relevant `solution_path` lines for **current step only** — never full answer, never MC letter.

Llama does not need to invent the problem. It needs to **ask one grounded question** from the brief.

---

## Student evidence ledger (feeds brief, does not replace LLM)

Lightweight runtime structure — not a second tutor:

```ts
interface EvidenceLedger {
  quantities: Record<string, { status: 'unknown'|'setup'|'numeric'; value?: number }>;
  last_relation?: string;   // e.g. pythagorean_h2
  last_operation?: string;  // e.g. substituted, evaluated_h2
  demonstrated: string[];   // human labels: "offset ≈ 19.55", "h² ≈ 473.4"
}
```

Reconciled **every turn from full history** before `buildTutorBrief`.

Example S4Q17 height phase:

| Student wrote | Ledger updates | Brief `next_operation` |
|---------------|----------------|------------------------|
| `h² = BD² - (90-BC)²` | relation=pythagorean, h² setup | substitute numeric values |
| `h² ≈ 473.4` | h² numeric | **take square root for h** |
| `Area = ((70+90)×21.8)/2` | area formula setup | **evaluate numerically** |

LLM receives: `next_operation: "take the square root of h² to get h"` and `forbid: ["explain horizontal offset", "use BD not AB"]`.

**Cartridge `evidence_keywords` / parsers** remain the measurement plane. Ledger is the **tutoring plane input** to the brief.

---

## Micro-states — internal, not student-facing

Coarse concepts (`finds_height`) stay for UI (9 steps). Internally, map active concept → **checkpoints** from `question_type` template in brief builder:

`offset → substitute → h² → sqrt → units`

Checkpoints drive `next_operation` in the brief. **LLM phrases the question;** engine does not emit checkpoint paragraphs.

Templates live in `data/tutor-brief-templates/` by `question_type` — not S4Q17 string tables.

---

## What cartridges are NOT

| Misuse (current bug) | Correct use |
|----------------------|-------------|
| `recovery_scaffold` as primary reply | Brief ingredient: “if student stuck, simplify toward: …” — LLM rephrases one line |
| `novice_scaffold` on every idle click | Brief `depth: 1` + ledger |
| `progress_ack` cartridge on graph advance | LLM ack + next question from brief |
| Full solution path in student chat | Brief context only |
| Cartridge completes student logic | Cartridge **guides** LLM; student completes math |

**Rare non-LLM (PRD Law 3):** distress, quit, injection, epistemic repair — affect copy from `engagement_response` or localized empathy. **Everything else → LLM.**

**Guard repair:** if math-guard rejects LLM output → second LLM call with `guard_reject: reason` in brief. Cartridge `misconception` text as **one sentence** in repair brief only — not a loop of checkpoint dumps.

---

## Anti-drift rules (tutor cannot drift)

Enforced in brief + guard — student can drift, tutor cannot:

1. Diagram facts from cartridge override LLM invention (Law 2).
2. `next_operation` is single — LLM must ask **one** question targeting it (Law 7).
3. `forbid` list — emit-guard rejects replies that repeat demonstrated work.
4. `depth: 1` on idle/idk — reject multi-step numeric dumps (Problem D).
5. Numeric gate — graph does not LIT until required quantity numeric (Problem E).
6. Post-LLM validators unchanged — competence before conversation.

---

## Relation to LLM-primary delivery

[llm-primary-delivery.md](../technical/llm-primary-delivery.md) routing (student → Llama, skip cartridge short-circuit) is **necessary** but **not sufficient**.

This doc defines **what Llama receives**. Without TutorBrief + ledger, LLM-primary only produces fluent generic Socratic noise.

---

## Implementation PRs

| PR | Work |
|----|------|
| **CG-1** | `lib/tutor-brief.js` — `buildTutorBrief(cart, session, ledger, options)` from cartridge fields |
| **CG-2** | `lib/evidence-ledger.js` — reconcile from history; wire before brief |
| **CG-3** | Orchestrator: **remove** productive-turn cartridge short-circuits; LLM always step 5 |
| **CG-4** | `pythagorean_height` + `area_eval` brief templates → `next_operation` |
| **CG-5** | Guard repair = LLM retry with guard reason (not `buildLocalTutorReply` dump) |
| **CG-6** | `verify-tutor-brief-s4q17.js` — ledger + brief assertions on INC height/area replay lines |
| **CG-7** | Deprecate primary use of `recovery_scaffold` emit — brief-only |

---

## Acceptance (from postmortem)

| Case | Pass when |
|------|-----------|
| `h² ≈ 473.4` | LLM reply asks for √; brief `forbid` includes offset scaffold |
| Area formula written | LLM asks to calculate; not “find h” |
| `idk` on angle A | LLM one move; not BD + sine law + numeric |
| `cos(55)=AB/86` | Graph holds until AB numeric |
| All turns | `pedagogy_source: validated_llm` except affect/mastery |

---

## Bottom line

**Cartridges guide. LLM teaches. Student drifts; tutor does not.**

Fix = rich **TutorBrief** from cartridge + evidence ledger, **LLM every turn**, guards on output — not more deterministic sentences pretending to be a tutor.