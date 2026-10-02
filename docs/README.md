# MAESTRO Documentation Map

> **Question answered:** Which single current document should I read?
> **Authority:** Sole retrieval and placement map
> **Maintenance:** [documentation.md](documentation.md)

## Agent fast path

For repository work, read only:

1. [AGENTS.md](../AGENTS.md) and the MAESTRO skill;
2. [development/current-work.md](development/current-work.md);
3. one owner from the table below.

During ordinary development, do not scan folders. An explicitly requested documentation audit may classify all files without turning them into active instructions. Do not load `archive/` or `generated/` unless a current owner names a specific artifact.

## Durable project memory

The adapted Prompt / Plan / Implement / Documentation roles use existing owners; see the [memory contract](documentation.md#durable-project-memory). Resume from [current-work](development/current-work.md#resume-checkpoint), then the [engineering execution loop](../.github/skills/maestro-v6/SKILL.md#durable-memory-execution-loop). The factory ledger owns recorded attempts and evidence; prose cannot grant acceptance. Whole-project SDD tracking is the checked dashboard in current-work: `npm run factory:report`; complete task cards: `--task <ID>`; original execution history: `--history`. The existing engineering skill owns the cycle procedure.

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

## Additional entrypoints and evidence routes

| Need | File and loading condition |
|---|---|
| Engineering rules for the current operation | [MAESTRO skill](../.github/skills/maestro-v6/SKILL.md); select its applicable section |
| Versioning, signing and release-gate procedure | [Release runbook](../scripts/release/README.md); only for release work |
| Translation pipeline and evidence registration | [i18n runbook](../scripts/i18n/README.md); only for localization work |
| Windows bootstrap task entrypoint | [Thin bootstrap prompt](../.github/prompts/windows-install-bootstrap.prompt.md); routes to current procedures |
| Recorded release history | [CHANGELOG](../CHANGELOG.md); historical entries are immutable |
| File-level documentation classification | [Workspace audit](generated/workspace-audit.md); generated inventory, not readiness |
| Historical rationale for a named question | [Archive index](archive/README.md); choose the individual artifact, never resume its next actions |
| Original exam documents and derived conversions | [Cartridge/source contract](technical/cartridges.md); Documentation originals govern source checks, Markdown conversion is navigation only |
| Development-agent configuration | [Workspace owner map](developer/README.md#workspace-hygiene); .codex profiles do not configure the product tutor or prove host model selection |

Repository state and observed implementation take precedence over historical examples when establishing facts. If they disagree with an intended requirement, expose that discrepancy rather than calling either side already fixed.
