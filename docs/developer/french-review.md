# French Review Runbook

> **Question answered:** How does a human reviewer complete and register Quebec-French cartridge review?
> **Authority:** Executable French-review workflow
> **French release gate:** `npm run gate:production:fr`
> **Current scope:** Parked; this workflow does not block the active English production release.

## Boundary

Automated checks prove shape, provenance, and evidence integrity. They do not prove natural Quebec French, mathematical pedagogy, or classroom appropriateness. Only a qualified human reviewer may approve those fields.

## Generate the queue

```bash
npm run review:fr:plan
```

The output lists each cartridge, its behavioral hash, reviewable provenance paths, reviewed count, and remaining count. Always regenerate it; never copy counts from prose.

## Review requirements

For each cartridge, the reviewer checks every listed path for:

- correct mathematics and terminology;
- natural Quebec secondary-school French;
- faithful meaning relative to English/source content;
- Socratic, age-appropriate tutoring language;
- consistent notation, punctuation, and decimal conventions;
- absence of English leakage and machine-translation artifacts.

The evidence JSON must contain:

- `schema_version: 1`;
- the matching `cartridge_id`;
- the current `behavioral_sha256`;
- reviewer identity and `reviewed_on` date;
- `decision: "APPROVED"`;
- `reviewed_paths` exactly matching every provenance key.

Store production evidence under `data/certification/french-review/`.

## Register approval

```bash
npm run register:fr-review -- --cartridge <question-id> --evidence data/certification/french-review/<evidence>.json
```

Use the cartridge's exact `question_id` (for example `s3q01`), not its file path. Registration is atomic. It refuses stale hashes, incomplete paths, invalid decisions, and test evidence. It marks provenance reviewed and binds the evidence path/hash/reviewer/date without changing tutoring content.

## Verify

```bash
npm run review:fr:plan
node scripts/i18n/audit.js --strict
node scripts/i18n/audit.js --strict --release
```

The French release audit must remain red until every cartridge has valid human evidence. Do not set `fr_complete:true` manually. English releases use `npm run gate:production:en`, which preserves structural EN/FR parity but does not claim reviewed French production quality.

Historical reviewer questionnaires and translation rollout reports are preserved in `docs/archive/planning/`.
