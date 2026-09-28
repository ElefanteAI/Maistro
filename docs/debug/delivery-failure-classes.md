# Delivery Failure Classes

> **Question answered:** Which shared owner and proof route applies to a recurring tutoring failure?
> **Type:** Reusable debugging taxonomy
> **Authority:** Canonical failure signatures, structural correction rules, and verification routes
> **Not authority for:** Active status, release readiness, or next simulator work
> **Current owner:** [current-work.md](../development/current-work.md)
> **Historical evidence:** [June 25 class report](../archive/incidents/bank-wide-delivery-failure-classes-2026-06-25.md) and [incident registry](../archive/incidents/live-student-incident-registry-2026-06-25.md)

Use these classes to map a visible tutoring defect to a shared owner. A fix must enforce an invariant across the applicable cartridge shape or runtime path. Do not close a class with one stochastic run or a question-specific phrase patch.

| Class | Failure signature | Shared owner | Cheapest relevant verification |
|---|---|---|---|
| **FC-00** | Original question, diagram, official answer key, and exact mathematics cannot all be true together | Original source documents, source adjudication, and cartridge content; **not** a tutor wording rule | Inspect the original DOCX formula/image and calculate independently from the stated constraints; record the unresolved conflict in current work before any model replay or release |
| **FC-01** | Tutor reply and concept graph disagree about progress | `lib/session-orchestrator.js`, `lib/turn-bundle.js` | `node scripts/verify-live-coherence-breadth.js` |
| **FC-02** | Productive work is answered by a cartridge short circuit | `lib/pedagogy-contract.js`, `lib/llm-primary-policy.js` | `node scripts/check_keyword_matching.js` |
| **FC-03** | Tutor repeats the same request after uncertainty, a wrong attempt, or an explicit repetition complaint | `lib/scaffold-escalation.js`, `lib/recovery-action.js`, `lib/session-orchestrator.js` | `node scripts/verify-s3q01-recovery.js`, `node scripts/verify-repair-repeat-guard.js`, `node scripts/verify-subset-fallback-coverage.js`, `npm run verify:en-pilot-subset` |
| **FC-04** | Different help affordances produce the same response | `lib/student-move-classifier.js`, `lib/reply-selector.js` | `node scripts/verify-student-idle-breadth.js` |
| **FC-05** | Valid student math fails to advance, invalid math advances, or a labelled supporting value is misowned as an error on the active quantity | `lib/concept-evidence.js`, `lib/numeric-mismatch-policy.js`, `lib/concept-evaluator.js` | `node scripts/check_keyword_matching.js`, `node scripts/verify-notation-grammar-grid.js` and `node scripts/verify-opening-gate-cascade.js` |
| **FC-06** | Tutor emits an unsupported mathematical claim or concludes the active numeric result before the learner earns it | `lib/tutor-math-guard.js`, `lib/tutor-claim-guard.js`, `lib/pedagogy-selector.js` (`redactActiveAnswerFromFormula`) | `node scripts/verify-tutor-claim-guard.js`, `node scripts/verify-active-answer-disclosure.js` |
| **FC-07** | Distress, quitting, or epistemic challenge routes as ordinary math | `lib/student-move-classifier.js`, `lib/epistemic-repair.js` | focused classifier and coherence probes |
| **FC-08** | Internal state, answer-bearing text, or control syntax reaches the student; broad evidence incorrectly claims a later result as earned | `lib/matching.js`, `lib/leakage-redaction.js`, `lib/turn-bundle.js` | `node scripts/check_keyword_matching.js` and `node scripts/verify-student-api-contract.js` |
| **FC-09** | Student-facing progress or tutor analytics misrepresent the turn | `lib/session-metrics.js`, `lib/session-analytics.js` | `node scripts/verify-coach-plane.js` |
| **FC-10** | A test certifies a different provider, plane, or behavior than production | simulator/gate configuration and accepted artifact policy | compare artifact metadata with [current-work.md](../development/current-work.md) |

## Correction Protocol

1. Name one class and one falsifiable invariant.
2. Confirm the defect at the shared owner, not only in a cartridge or transcript.
3. Add positive and negative deterministic coverage.
4. Run the cheapest class-specific verifier before any simulation.
5. Use paid simulator work only when [current-work.md](../development/current-work.md) explicitly requires it and its stop conditions permit it.
6. Replace the current snapshot with the accepted result; archive incident narrative only when it adds durable evidence.

FC-00 outranks all delivery classes. A source-key conflict cannot be repaired by relaxing answer tolerance, teaching both values as equivalent, or writing a more persuasive tutor paragraph. Pause that activity until the mathematical interpretation and answer authority are explicitly adjudicated; a clean alternative activity may be selected for a preview only through an explicit scope decision. S4Q17 exposed this class when its printed solution used `DE − BC` as BD's horizontal offset despite the marked 135° angle implying a different offset. The dated adjudication in `docs/archive/adjudications/s4q17-source-booklet-authority-2026-06-25.md` records the earlier key-aligned interpretation; the current decision and computed discrepancy are in `current-work.md`.

For FC-03, compare the mathematical action, not just the surface wording. A valid recovery must answer an explicit vocabulary question, correct a wrong numeric attempt without praise, or change representation by asking a genuinely smaller operation. Wrapping the same full-step request in empathy is still repetition.

## Non-Closing Evidence

These signals can inform diagnosis but cannot by themselves close a class or support a release claim:

- one targeted or hammer run
- concept completion with a `review` or `fail` survey
- a simulator using a different tutor profile or response plane
- a cartridge-only wording change for a shared runtime failure
- generated manifests without inspection of the named artifact
