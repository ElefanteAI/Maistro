# Developer Runbooks

> **Question answered:** Which executable maintenance runbook owns my development operation?

This folder contains materials for developers building and maintaining MAESTRO. Not required for installation or use.

---

## Contents

| File | Description |
|---|---|
| [../development/current-work.md](../development/current-work.md) | Sole active engineering priority, accepted evidence, and resume point |
| [student-simulator.md](student-simulator.md) | Automated student simulation runner, personas, and validation workflow |
| [french-review.md](french-review.md) | Human Quebec-French review and evidence registration |
| [windows-pristine-validation.md](windows-pristine-validation.md) | Fresh Windows machine and VM validation runbook |
| [../archive/](../archive/) | Frozen audits, incident narratives, and superseded simulator evidence |
| [../generated/](../generated/) | Generated evidence manifests; never current project truth |
| [../../CHANGELOG.md](../../CHANGELOG.md) | Release history |

---

## Development protocol

The canonical development rules, cartridge authoring protocol, SVG standards, and lessons learned are in **[.github/skills/maestro-v6/SKILL.md](../../.github/skills/maestro-v6/SKILL.md)**.

That file is the sole agent execution protocol. Retired prompts and historical runbooks live in `docs/archive/`.

## Workspace Hygiene

### Source, installation and evidence are different things

The canonical development checkout is `C:\Users\PC-02\Documents\M`. The supported Windows installation is `%LOCALAPPDATA%/Programs/Maestro`: a legitimate deployed snapshot, not an unwanted typo folder. Verify repository identity, package manifest and runtime before comparing similarly named directories. Never infer that a folder is disposable from its name or that source edits updated the installed app.

User configuration, installation logs and model ownership are private operational state. Bundled Node and dependencies are runtime assets. Ollama models may live outside either project directory; only the installer ownership record can establish which download the installation owns. The [installation guide](../user/installation.md) owns lifecycle behavior.

### Folder-to-owner map

| Surface | Purpose / authority | Handling |
|---|---|---|
| Root entrypoints and package files | `server.js`, shared `install.py`/`start.py`, thin launchers, model-ownership helper, version/dependencies | Preserve one shared lifecycle; package.json owns version, README owns orientation |
| `.codex/` | Development-agent profiles | Not the MAESTRO tutor's provider configuration; policy versus actual host verification remain distinct |
| `.github/` | CI workflows, canonical engineering skill, thin prompts | Prompts route to runbooks; they do not duplicate procedures or mutable status |
| `lib/` | Shared runtime, evidence, teaching and authoring modules | Imports determine execution; unintegrated modules are not shipped features |
| `public/` | Browser app and bundled licensed presentation assets | Student/Tutor/Developer boundaries; vendor copies are intentional |
| `data/cartridges/` | Runtime per-question authority | Source-grounded declarations; no competing edited SVG or answer copy |
| `data/images/` / `data/diagrams/` | Exam image assets / derived SVG exports | Preserve aliases and references; compare with cartridge/source before any regeneration |
| `data/providers/`, `data/i18n/` | Tutor provider metadata and UI localization | Separate from development-agent settings and source originals |
| `data/certification/`, `data/benchmarks/` | Registered source/behavior/model evidence and immutable release artifacts | Hash-bound evidence, not independent acceptance or next-task authority |
| `data/session-insights/` | Ignored private runtime counters | Not full transcripts; never bulk-commit |
| `Documentation/` | Original exam PDFs/DOCX and navigation-only conversion | Originals may be ignored; source manifest binds provenance; converted text cannot overrule formula objects |
| `scripts/` | Maintained verifiers, generators and diagnostics | Package scripts and owning runbook select what to run; not every script needs an npm alias |
| `student-engine/` | Existing personas, simulator and evaluator | Reuse curated work; distinguish student-provider configuration from tutor-provider configuration |
| `student-engine/results/` | Mainly ignored test/incident output with selectively tracked synthetic proofs | Preserve raw evidence; saved reports are not automatically teaching approval |
| `tmp/` | Working files, rendered source checks and selected tracked recovery helpers | “Temporary” is a location, not deletion permission; some helpers are required to replay preserved evidence |
| `installer/` | Native wrappers, payload/build/self-test tooling | Delegates installation/launch policy; output is not source authority |
| `mobile/` | Preserved separate delivery implementation | Activation belongs to current work/roadmap; do not restart that track during desktop recovery |
| `docs/` | Audience × lifecycle documentation | [Documentation map](../README.md) selects one owner; only current-work holds active status |
| `.git/`, `node_modules/`, caches | Version-control internals and third-party/reproducible material | Opaque to semantic workspace audits; no cleanup implied |
| Installed `.maestro-previous-runs/` | Local operational history | Preserve; not another development repository |

### Non-destructive audit procedure

1. Inspect Git identity/status and preserve dirty changes. Classify every top-level directory; do not recursively read secrets, transcripts, dependencies or models.
2. Run `node scripts/audit-workspace.js --write` for structural metadata, ignored/tracked classification, byte-identical candidates and explicit exclusions. Add `--installed <absolute-install-directory>` only when comparing a specific installed snapshot, and `--reference <absolute-reference-workspace>` for an explicitly scoped workspace containing historical copies. The generator validates payload hashes; source comparison separately identifies line-ending-only versus content differences. Reference copies retain their identity, clean/dirty status and unknown ancestry without importing their history.
3. Read [workspace-audit.md](../generated/workspace-audit.md) and its JSON only for this audit. They are generated evidence, not a second handoff. Duplicate bytes do not authorize deletion: derived diagram aliases and licensed vendor assets can be intentional.
4. Consolidate conflicting prose in its existing owner; redirect thin entrypoints; preserve historical records. Label unsupported/experimental claims and local-only evidence. Do not rewrite immutable archives or generated reports by hand.
5. Run `node scripts/verify-documentation-policy.js`, `node scripts/audit-workspace.js --self-test`, version/locale checks as applicable and `git diff --check`. Record the meaningful findings and remaining blockers in current-work, not a new active audit narrative.

This is a structural and authority audit, not proof that every code path, mathematical explanation or archived conclusion is correct. Complete semantic/release assurance uses the separate teaching and exact-artifact gates. No deletion, bulk moves, Git reset, model downloads or live persona sweep follows from a workspace audit request.
