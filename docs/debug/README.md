# Debug Runbooks

> **Question answered:** Where does a recurring failure class route for diagnosis and proof?

Failure runbooks, post-mortems, and validation routines. This surface is **proof-first** — entries route quickly to verification (a script, a test, a manual check), not to narrative explanation.

## Authority

Debug docs are authoritative for **how to verify a known failure class is fixed**. They are not authoritative for shipped behavior (that lives in `docs/technical/`).

Use [delivery-failure-classes.md](delivery-failure-classes.md) to map a tutoring defect to its shared owner and verification route. Active status and release claims belong only in [current-work.md](../development/current-work.md).

## Loading model

Proof-first: a failure or verifier points here as the next step. Also browse-first when a maintainer is investigating a recurring class.

## Current entries

| File | Class |
|---|---|
| [delivery-failure-classes.md](delivery-failure-classes.md) | Reusable delivery failure taxonomy, shared owners, and deterministic correction protocol |
| [llm-primary-delivery.md](../technical/llm-primary-delivery.md) | LLM-primary routing contract and verification |
| `scripts/verify-tutor-claim-guard.js` | Bank-wide tutor-output validation smoke |
| `scripts/verify-live-coherence-breadth.js` | Reusable live coherence gate |

## Evidence routes

- Dated audits, adjudications, incident narratives, and simulator investigations: [../archive/](../archive/)
- Generated simulator manifests: [../generated/](../generated/)
- Active priority and latest accepted proof: [../development/current-work.md](../development/current-work.md)

## Adding a debug entry

Update an existing failure class whenever possible. A new entry requires the documentation policy in [../README.md](../README.md), a reusable trigger, minimum reproduction, an executable verifier, and an explicit owner. Per-question handoffs and append-only investigation logs are not active debug documentation.
