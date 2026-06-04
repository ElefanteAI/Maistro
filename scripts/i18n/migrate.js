#!/usr/bin/env node
// migrate — convert legacy bare-string cartridge fields to the bilingual {en, fr} shape.
//
// Usage:
//   node scripts/i18n/migrate.js                    # dry-run all cartridges
//   node scripts/i18n/migrate.js --write            # apply changes to all
//   node scripts/i18n/migrate.js --cartridge s3q01  # one cartridge
//   node scripts/i18n/migrate.js --cartridge s3q01 --write
//
// What it does:
//   - Walks TRANSLATABLE_FIELDS and converts each bare string leaf to { en: <string>, fr: null }.
//   - Walks PER_LOCALE_ARRAYS and converts ["a","b"] to { en: ["a","b"], fr: [] }.
//   - Walks per-concept fields and applies the same shape changes.
//   - Adds an `i18n` block with supported_locales, fr_complete=false, and provenance shells.
//   - Idempotent: running twice does not change cartridges that are already migrated.

import {
  iterateCartridgeFiles,
  readCartridge,
  writeCartridge,
  applyPath,
  isTranslationPair,
  toPair,
  TRANSLATABLE_FIELDS,
  PER_LOCALE_ARRAYS,
  SUPPORTED_LOCALES,
} from './lib.js';

function migrateField(node) {
  if (node == null) return node;
  if (typeof node === 'string') return toPair(node);
  if (isTranslationPair(node)) return node; // already migrated
  return node;
}

function migratePerLocaleArray(arr) {
  if (arr == null) return arr;
  if (Array.isArray(arr)) return { en: arr, fr: [] };
  if (typeof arr === 'object' && SUPPORTED_LOCALES.some(l => Array.isArray(arr[l]))) return arr;
  return arr;
}

function setPath(obj, path, transform) {
  // Reuse applyPath which mutates leaves. But we need to handle the case where
  // the leaf is the entire targeted node (object/array). We rely on applyPath's
  // treatment which assigns transform(leaf) back into the parent.
  applyPath(obj, path, transform);
}

function migrateConceptBlock(concepts) {
  if (!concepts || typeof concepts !== 'object') return;
  for (const [id, c] of Object.entries(concepts)) {
    if (!c || typeof c !== 'object') continue;
    if (typeof c.description === 'string') c.description = toPair(c.description);
    if (typeof c.formula_explanation === 'string') c.formula_explanation = toPair(c.formula_explanation);
    if (typeof c.auto_celebrate === 'string') c.auto_celebrate = toPair(c.auto_celebrate);
    if (Array.isArray(c.evidence_keywords)) {
      c.evidence_keywords = { en: c.evidence_keywords, fr: [] };
    }
    if (c.misconceptions && typeof c.misconceptions === 'object' && !Array.isArray(c.misconceptions)) {
      // Two known shapes:
      //   {wrong_text: fix_text}     (string -> string)
      //   [{ wrong, fix }]           (array)
      // We keep keys (wrong_text identifiers) and translate values to pairs.
      for (const [k, v] of Object.entries(c.misconceptions)) {
        if (typeof v === 'string') c.misconceptions[k] = toPair(v);
      }
    } else if (Array.isArray(c.misconceptions)) {
      for (const m of c.misconceptions) {
        if (m && typeof m === 'object') {
          if (typeof m.fix === 'string') m.fix = toPair(m.fix);
          if (typeof m.text === 'string') m.text = toPair(m.text);
          if (typeof m.wrong === 'string') m.wrong = toPair(m.wrong);
        }
      }
    }
  }
}

function ensureI18nBlock(cart) {
  if (!cart.i18n) {
    cart.i18n = {
      supported_locales: SUPPORTED_LOCALES.slice(),
      fr_complete: false,
      translation_provenance: {},
    };
  } else {
    if (!Array.isArray(cart.i18n.supported_locales)) cart.i18n.supported_locales = SUPPORTED_LOCALES.slice();
    if (typeof cart.i18n.fr_complete !== 'boolean') cart.i18n.fr_complete = false;
    if (!cart.i18n.translation_provenance) cart.i18n.translation_provenance = {};
  }
}

function migrateCartridge(cart) {
  for (const path of TRANSLATABLE_FIELDS) {
    setPath(cart, path, migrateField);
  }
  for (const path of PER_LOCALE_ARRAYS) {
    setPath(cart, path, migratePerLocaleArray);
  }
  migrateConceptBlock(cart.concepts);
  ensureI18nBlock(cart);
  return cart;
}

async function main() {
  const args = process.argv.slice(2);
  const write = args.includes('--write');
  const cIdx = args.indexOf('--cartridge');
  const onlyId = cIdx >= 0 ? args[cIdx + 1] : null;

  let touched = 0;
  let skipped = 0;
  for await (const file of iterateCartridgeFiles()) {
    if (onlyId && file.name && !file.name.startsWith(onlyId)) continue;
    const before = JSON.stringify(await readCartridge(file.path));
    const cart = JSON.parse(before);
    migrateCartridge(cart);
    const after = JSON.stringify(cart);
    if (after === before) { skipped++; continue; }
    if (write) await writeCartridge(file.path, cart);
    console.log(`${write ? 'WROTE' : 'WOULD WRITE'}: ${file.path}`);
    touched++;
  }
  console.log(`\n${touched} migrated, ${skipped} unchanged${write ? '' : ' (dry-run, pass --write to apply)'}.`);
}

main().catch(e => { console.error(e.message); process.exit(2); });
