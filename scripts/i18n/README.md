# i18n scripts

Implements cartridge localization and the bilingual shape audit. Load this runbook for localization or schema migration. French production review is parked and does not block the active English release; [docs/developer/french-review.md](../../docs/developer/french-review.md) owns human review, evidence registration, and the French release workflow.

## The three scripts

| Script | Purpose |
|---|---|
| `migrate.js` | Convert legacy bare-string cartridge fields to the `{en, fr}` pair shape. Idempotent. |
| `audit.js` | Verify every cartridge has en/fr parity. `--strict` enforces structural checks; `--strict --release` additionally requires French human-review evidence for a French release. |
| `translate.js` | Fill missing `fr` fields by calling Hermes or a configured OpenAI-compatible provider. Records provenance, never overwrites `reviewed:true`. |

## Migration order

```
1. node scripts/i18n/migrate.js              # dry-run all discovered cartridges
2. node scripts/i18n/migrate.js --write      # apply
3. node scripts/i18n/audit.js                # report missing fr
4. node scripts/i18n/translate.js --all --write --provider deepseek
5. node scripts/i18n/audit.js --strict       # must pass
6. <qualified human review — create the hash-bound evidence specified in the French review runbook>
7. npm run register:fr-review -- --cartridge <question-id> --evidence data/certification/french-review/<evidence>.json
8. node scripts/i18n/audit.js --strict --release # French release gate
```

Do not set `reviewed:true` or `i18n.fr_complete:true` manually. Registration validates the evidence and updates those fields atomically. English release checks use `npm run gate:production:en`; they do not certify French quality.

## Provider selection

- `--provider hermes` — calls `hermes chat -q ... --skills bilingual-i18n -Q`. Uses whatever Hermes is configured with.
- `--provider xai` — OpenAI-compatible call through xAI. Requires `XAI_API_KEY`.
- `--provider deepseek` — OpenAI-compatible call through DeepSeek. Requires `DEEPSEEK_API_KEY`; hard-gated to `deepseek-v4-flash` with thinking disabled. Never use DeepSeek Pro/thinking/reasoner models for translation.
- `--provider openrouter` — OpenAI-compatible call through OpenRouter. Requires `OPENROUTER_API_KEY`; defaults to `deepseek/deepseek-v4-flash`.

## CI

`audit.js --strict` runs on PR via `.github/workflows/i18n-check.yml`. Failing audit blocks merge.
