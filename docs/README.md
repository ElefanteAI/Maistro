# MAESTRO Documentation Map

> **Question answered:** Which single current document should I read?
> **Authority:** Sole retrieval and placement map
> **Maintenance:** [documentation.md](documentation.md)

## Agent fast path

For repository work, read only:

1. [AGENTS.md](../AGENTS.md) and the MAESTRO skill;
2. [development/current-work.md](development/current-work.md);
3. one owner from the table below.

Do not scan folders. Do not load `archive/` or `generated/` unless a current owner names a specific artifact.

## Canonical owners

| Question | Owner |
|---|---|
| What is MAESTRO and how do I start? | [Project README](../README.md) |
| How do users install and troubleshoot it? | [user/installation.md](user/installation.md) |
| How does first-run Windows setup work? | [user/windows-first-run.md](user/windows-first-run.md) |
| How does a tutoring expert use and evaluate a partner build? | [user/partner-expert-guide.md](user/partner-expert-guide.md) |
| How does the shipped tutor work? | [technical/architecture.md](technical/architecture.md) |
| What is the REST/API contract? | [technical/api.md](technical/api.md) |
| How are cartridges authored, validated, and certified? | [technical/cartridges.md](technical/cartridges.md) |
| How does LLM-primary delivery work? | [technical/llm-primary-delivery.md](technical/llm-primary-delivery.md) |
| What is active now? | [development/current-work.md](development/current-work.md) |
| What accepted outcomes may happen later? | [development/roadmap.md](development/roadmap.md) |
| How do I run and interpret simulations? | [developer/student-simulator.md](developer/student-simulator.md) |
| Which developer runbook owns an operation? | [developer/README.md](developer/README.md) |
| What does each workspace folder own, and how do I audit it without deleting evidence? | [developer workspace map](developer/README.md#workspace-hygiene) |
| How do I complete French review? | [developer/french-review.md](developer/french-review.md) |
| How do I validate a pristine Windows install? | [developer/windows-pristine-validation.md](developer/windows-pristine-validation.md) |
| How do I diagnose recurring tutoring failures? | [debug/delivery-failure-classes.md](debug/delivery-failure-classes.md) |
| Which debug runbook owns a failure? | [debug/README.md](debug/README.md) |
| How is documentation maintained? | [documentation.md](documentation.md) |
| Where is historical evidence? | [archive/README.md](archive/README.md) |
| Where is machine-generated evidence? | [generated/README.md](generated/README.md) |

## Authority rules

- Shipped behavior: `README.md`, `docs/user/`, and `docs/technical/`.
- Active status: only `docs/development/current-work.md`.
- Future outcomes: only `docs/development/roadmap.md`.
- Execution rules: `.github/skills/maestro-v6/SKILL.md`.
- Runbooks: `docs/developer/`.
- Historical rationale and evidence: `docs/archive/`, never current authority.

Do not create a new active file when an owner above can answer the question. A new owner requires explicit approval and the protocol in [documentation.md](documentation.md).
