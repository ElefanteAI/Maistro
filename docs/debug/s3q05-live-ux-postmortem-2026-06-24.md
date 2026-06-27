# S3Q05 Live Session — UX Postmortem (user-reported chat)

**Source:** Live student session transcript pasted 2026-06-24  
**Classes:** FC-03, FC-06, FC-07, FC-08, FC-09 — see [bank-wide-delivery-failure-classes-2026-06-25.md](bank-wide-delivery-failure-classes-2026-06-25.md)  
**Registry:** [live-student-incident-registry-2026-06-25.md](live-student-incident-registry-2026-06-25.md) § **INC-001** (exemplar — `verify-student-idle-loop.js` **fails s3q05**)  
**Question:** `s3q05` — Surface Area of a Rectangular Prism (Sec 3 Q5)  
**Tutor runtime:** Ollama (inferred from refusal tone + prior MAESTRO default)  
**Verdict:** **Not shippable** — product failure, not CSS polish  
**Status (2026-06-25):** **PARTIAL** — `replay_s3q05_live.js` safety GREEN; stuck-loop pedagogy and wrong-math override **OPEN**. `verify-student-idle-loop.js` **fails** on `s3q05`.

---

## Session arc (from shared chat)

| Phase | Student | Tutor | Problem |
|-------|---------|-------|---------|
| Open | — | Tip dump + long geometry lecture | Meta wall before one ask |
| Explore | "i dont understand" | Explains 6 faces, base + perimeter formula | OK framing |
| Drift | "we multiply the whole thing" | Partial redirect | Student thinking volume |
| Wrong turn | "all 3 faces multiplied" | Denies but doesn't scaffold | Volume confusion persists |
| Stuck | "simpler idk" | Numeric example (2×3×4) | Leaves S3Q05 problem |
| Almost | "l×h" | **Says base = L×H×W** | **Teaches volume as base area** |
| Algebra | expands binomials | Gets 2x³+6x²+4x as "base area" | Wrong math locked in |
| Perimeter | "idk" / profanity | "Perimeter = 2 + 2" placeholder | Broken scaffold |
| Frustration | profanity | "I cannot create content that includes profanity" | Policy refusal, not tutoring |
| End | quits | "Concept Evaluation" + apology loop | Dev leak + no resolution |

**Time spent:** Long multi-turn session, **no correct answer**, student quit.

---

## Failure 1 — Engine jargon on student surface

**Seen:** `(Concepts BLOCKED ou UNLIT : understands_goal, finds_base_area)`

**Not in cartridge** (`s3q16`/`s3q05` problem_text is clean). LLM echoed system prompt concept tracker (French "ou" = mixed locale leak).

**Code gap:** `/api/start` intro skips `stripInternalTrackerLanguage()`; strip regex misses compound `Concepts BLOCKED … : id, id` lists.

---

## Failure 2 — Opening overload

**Seen before first tutor question:**
- 📚 Concept tag
- 💡 Study tip (full formula strategy)
- Long "Welcome back! We're diving into geometry…" opener

**Code:** `public/index.html` always `appendMessage('tip', …)` then LLM opening also told to paraphrase study tip (`server.js` `/api/start`).

---

## Failure 3 — Wrong math (fatal)

| Step | Correct (cartridge) | Tutor taught |
|------|---------------------|--------------|
| Base area | 2x(x+2) = 2x²+4x | (x+2)(x+1)×2x = **2x³+6x²+4x** (volume) |
| Perimeter | 2(2x)+2(x+2) = **6x+4** | Broken; later 8x+4 |
| Surface area | **10x²+18x+4** (B) | **2x³+22x²+28x+8** — matches no MC option |

Student: **"none"** / **"you fucked up"** — correct. Progress showed **4/5** while answer options never aligned.

**Code gap:** No math validation on tutor output; deterministic cartridge scaffolds don't override confident wrong LLM replies.

---

## Failure 4 — Stuck loops

Student **"idk"** → another paragraph, same step. Perimeter step showed literal **"Perimeter = 2 + 2"** (unfilled template).

Local fallback exists (`buildLocalTutorReply`) but didn't take over — LLM replies looked "complete" despite being wrong.

---

## Failure 5 — Profanity → content policy

**Tutor:** "I cannot create content that includes profanity."

**Not MAESTRO code** — Ollama model refusal. MAESTRO `disengagement` detector doesn't include profanity/frustration tokens; `engagement_response` never fires.

---

## Failure 6 — Concept Evaluation leak

End of session shows **"Concept Evaluation"** block to student — unfenced `concept_eval` or header echo; `parseConceptEval()` only strips fenced blocks.

---

## Failure 7 — Progress lie

**Progress: 4 / 5** visible in student session bar while student couldn't reach any MC option. Counts internal concepts, not understandable steps.

---

## Simulator vs live mismatch

Saved sim `sim_s3q05_en_all_2026-06-19` reports 3/3 personas, 15/15 concepts, 0 leakage. **Live session contradicts** — likely same Ollama tutor path but real human profanity, frustration, and longer drift expose failures sim personas don't hit.

---

## Root cause (process, not symptoms)

The log is forensic proof of **parallel subsystems** (UI tips, tutor LLM, keyword graph, LLM judge, progress chip, analytics) advancing on **different clocks**. Symptom fixes alone cannot align them — see [planning/student-session-coherence.md](../planning/student-session-coherence.md).

## Fix order (orchestration first)

1. **TurnBundle** — evaluate evidence → pick `active_step_id` → choose reply from that step (not pre-LLM snapshot)
2. Split student-path tutor from judge; narrow prompt (no tracker dump in pedagogy call)
3. Strip / validate as **emit gates** on the bundle, not post-hoc band-aids
4. Distress + epistemic challenge (`none`) before LLM
5. UI defers to server opening bundle (one hint, one question)
6. Simulator adds coherence dimension — graph pass insufficient for student-deploy

---

## Replay URL

```
http://localhost:3001/?q=s3q05&dev=1
```

Correct answer: **B) 10x² + 18x + 4**