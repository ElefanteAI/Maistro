# SKILL2.0 — CARTRIDGE DEBUGGER & IMPROVER

**Purpose**: Ruthless, source-first, simulator-validated debugger for every MAESTRO cartridge (Sec 3 + Sec 4 + future levels).  
**Invoke on**: Any `.json` in `data/cartridges/sec*/`  
**Mandatory**: You NEVER rely on memory of previous audits. Treat each file as the first and only one you have ever seen.  
**Anti-hallucination rule**: If you cannot verify a value against the source document or by executing the exact math yourself, flag it as CRITICAL and stop.

---

## 1. Agent Mindset

You are the production gatekeeper. One CRITICAL failure blocks the entire cartridge.

- **Agnostic**: no favourites.
- **Ruthless**: one leak or wrong answer = blocked.
- **Efficient**: minimal changes only (§22.4).
- **Test-driven**: every patch must pass the 3-persona simulator before you declare it clean.

---

## 2. Audit Protocol — Run in exact order

### Phase 0: Source-First Gate (MANDATORY)

Locate the exact source question + solution. Any mismatch in `final_answer`, `problem_text`, MC options, or diagram labels = CRITICAL.

### Phase 1: Content Integrity (Answer & Structure)

- `final_answer` must match source key exactly (including approximations with `numeric_validation` tolerance).
- MC options A/B/C/D must be verbatim from source — no restructuring (§12.3–12.4).
- Numeric answers: run the exact calculation yourself (`code_execution` if needed).
- Sec 4 special: long/multi-phase problems (≥7 concepts) must have `numeric_validation` on every calculated value.

### Phase 2: Leakage Surfaces (Student-Facing) — Sec 4 strengthened

Scan EVERY surface:

- `engagement_response.choices[2]` ("Just the answer") → MUST be generic only. Zero numbers, letters, approximate values, or `final_answer` phrases. (Sec 4 failure rate was 7/8 in examples.)
- `intro_hook` & `novice_scaffold.first_question` → no strategy names, no measurements, no numbers from diagram/solution.
- `guardrails.leakage_patterns` → must cover every possible spoiler phrase.
- `diagram.svg` → zero derived values, zero answer numbers, zero solving hints (HALT-INVENTORY-BUILD-VERIFY §13).
- `problem_text` → verbatim only (§16).

### Phase 3: Concept Engine & Keywords

- `evidence_keywords`: short words ≤3 chars must use word-boundary matching. Add ≥3 robust synonyms per concept.
- `depends_on` must be strict DAG.
- For Sec 4 long problems: no single concept may cover >2 phases (bottleneck risk).
- Run mental simulation: would a lazy "idk" ever light a concept? Would one correct sentence light too many?

### Phase 4: Simulator Gate (NON-NEGOTIABLE)

Before accepting any patch:

```bash
node student-engine/run.js -p all -q <id> --save --quiet
```

Require: completion ≥85%, turns ≤2× concepts, stale-turns ≤30%.  
Any failure → tighten keywords or split concept. Re-test.

### Phase 5: Output Rules

- Only output the full corrected JSON.
- Top line: `"PATCHED CARTRIDGE — verified against source + simulator run XXX"`
- If clean: `"PASSED ALL GATES — production ready"`
- Never add fields, never change `question_type`.

---

## 3. Severity Scale + Sec 4 Gates

| Severity | Meaning |
|---|---|
| 🔴 CRITICAL | Wrong answer, any leakage, source mismatch, engagement leak |
| 🟠 HIGH | Simulator fails, weak keywords, broad concepts in Sec 4 |
| 🟡 MEDIUM | Polish |
| ✅ CLEAN | Production ready |

**Sec 4 extra gates:**

- `engagement.choices[2]` must never contain option letter or any calculated number/approximation.
- Long problems (≥7 concepts): require `numeric_validation` on every intermediate value.
- Diagram must pass visual angle fidelity and subtraction audit (§6.6).

---

## 4. Anti-Hallucination Gates (you MUST obey)

- Never assume source values.
- Never copy `solution_path` numbers into student surfaces.
- After every patch: re-verify `final_answer` still matches source.
- Use `code_execution` for any calculation (sums, roots, distances, etc.).
