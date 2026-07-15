# i18n scripts

Implements the bilingual cartridge audit. See [docs/developer/french-review.md](../../docs/developer/french-review.md) for the human review and release workflow.

## The three scripts

| Script | Purpose |
|---|---|
| `migrate.js` | Convert legacy bare-string cartridge fields to the `{en, fr}` pair shape. Idempotent. |
| `audit.js` | Verify every cartridge has en/fr parity. `--strict` blocks merges; `--release` blocks tags. |
| `translate.js` | Fill missing `fr` fields by calling Hermes or a configured OpenAI-compatible provider. Records provenance, never overwrites `reviewed:true`. |

## Migration order

```
1. node scripts/i18n/migrate.js              # dry-run all 47 cartridges
2. node scripts/i18n/migrate.js --write      # apply
3. node scripts/i18n/audit.js                # report missing fr
4. node scripts/i18n/translate.js --all --write --provider deepseek
5. node scripts/i18n/audit.js --strict       # must pass
6. <human review pass — set reviewed:true on each provenance entry>
7. <set i18n.fr_complete:true once cartridge is fully reviewed>
8. node scripts/i18n/audit.js --release      # release gate
```

## Provider selection

- `--provider hermes` — calls `hermes chat -q ... --skills bilingual-i18n -Q`. Uses whatever Hermes is configured with.
- `--provider xai` — OpenAI-compatible call through xAI. Requires `XAI_API_KEY`.
- `--provider deepseek` — OpenAI-compatible call through DeepSeek. Requires `DEEPSEEK_API_KEY`; hard-gated to `deepseek-v4-flash` with thinking disabled. Never use DeepSeek Pro/thinking/reasoner models for translation.
- `--provider openrouter` — OpenAI-compatible call through OpenRouter. Requires `OPENROUTER_API_KEY`; defaults to `deepseek/deepseek-v4-flash`.

## CI

`audit.js --strict` runs on PR via `.github/workflows/i18n-check.yml`. Failing audit blocks merge.
