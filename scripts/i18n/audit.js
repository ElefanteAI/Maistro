#!/usr/bin/env node
// audit — verify every cartridge has en/fr parity for translatable fields.
//
// Usage:
//   node scripts/i18n/audit.js              # report missing pairs, exit 0 always
//   node scripts/i18n/audit.js --strict     # exit non-zero if any missing pairs
//   node scripts/i18n/audit.js --release    # also fail if any cartridge fr_complete:false
//
// What's checked:
//   - Every translatable string leaf is the {en, fr} pair shape.
//   - Both en and fr are non-empty strings.
//   - Per-locale arrays have entries for both en and fr.
//   - Per-concept evidence_keywords have entries for both locales.
//   - Cartridge has an i18n metadata block with supported_locales.

import {
  iterateCartridgeFiles,
  readCartridge,
  readPath,
  isTranslationPair,
  TRANSLATABLE_FIELDS,
  PER_LOCALE_ARRAYS,
  SUPPORTED_LOCALES,
  NON_TRANSLATABLE_CONTRACTS,
} from './lib.js';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

function checkPair(node) {
  if (!isTranslationPair(node)) return { ok: false, reason: 'not a {en,fr} pair' };
  for (const loc of SUPPORTED_LOCALES) {
    const v = node[loc];
    if (v == null || (typeof v === 'string' && v.trim() === '')) {
      return { ok: false, reason: `missing ${loc}` };
    }
  }
  return { ok: true };
}

function checkPerLocaleArray(node) {
  if (!node || typeof node !== 'object' || Array.isArray(node)) {
    return { ok: false, reason: 'expected per-locale array object' };
  }
  for (const loc of SUPPORTED_LOCALES) {
    if (!Array.isArray(node[loc])) return { ok: false, reason: `missing ${loc} array` };
    if (node[loc].length === 0) return { ok: false, reason: `empty ${loc} array` };
  }
  return { ok: true };
}

export function auditCartridge(cart, file) {
  const issues = [];
  for (const contract of NON_TRANSLATABLE_CONTRACTS) {
    const error = contract.validate(cart);
    if (error) issues.push(`${contract.field}: ${error}`);
  }

  // Translatable string leaves
  for (const path of TRANSLATABLE_FIELDS) {
    const leaves = readPath(cart, path);
    for (const { value, breadcrumb } of leaves) {
      if (value == null) continue;
      // Trigger metadata is validated by the compiler; audit the actual translated reply and variants.
      const clarification = path === 'conversation_anchors.clarification_responses.{*}' && value && typeof value === 'object';
      const pair = clarification ? { en: value.en, fr: value.fr } : value;
      const r = checkPair(pair);
      if (!r.ok) issues.push(`${breadcrumb}: ${r.reason}`);
      if (clarification && value.variants !== undefined) {
        if (!Array.isArray(value.variants) || !value.variants.length) issues.push(`${breadcrumb}.variants: not a non-empty array`);
        else value.variants.forEach((variant, index) => {
          const checked = checkPair(variant);
          if (!checked.ok) issues.push(`${breadcrumb}.variants[${index}]: ${checked.reason}`);
        });
      }
    }
  }

  // Per-locale arrays (guardrails)
  for (const path of PER_LOCALE_ARRAYS) {
    const leaves = readPath(cart, path);
    for (const { value, breadcrumb } of leaves) {
      if (value == null) continue;
      const r = checkPerLocaleArray(value);
      if (!r.ok) issues.push(`${breadcrumb}: ${r.reason}`);
    }
  }

  // Concept blocks
  if (cart.concepts && typeof cart.concepts === 'object') {
    for (const [id, c] of Object.entries(cart.concepts)) {
      if (!c) continue;
      if (c.description != null) {
        const r = checkPair(c.description);
        if (!r.ok) issues.push(`concepts.${id}.description: ${r.reason}`);
      }
      if (c.formula_explanation != null) {
        const r = checkPair(c.formula_explanation);
        if (!r.ok) issues.push(`concepts.${id}.formula_explanation: ${r.reason}`);
      }
      if (c.recovery_scaffold != null) {
        const r = checkPair(c.recovery_scaffold);
        if (!r.ok) issues.push(`concepts.${id}.recovery_scaffold: ${r.reason}`);
      }
      if (c.auto_celebrate != null) {
        const r = checkPair(c.auto_celebrate);
        if (!r.ok) issues.push(`concepts.${id}.auto_celebrate: ${r.reason}`);
      }
      if (c.evidence_keywords != null) {
        const r = checkPerLocaleArray(c.evidence_keywords);
        if (!r.ok) issues.push(`concepts.${id}.evidence_keywords: ${r.reason}`);
      }
      if (c.misconceptions && typeof c.misconceptions === 'object') {
        if (Array.isArray(c.misconceptions)) {
          c.misconceptions.forEach((m, index) => {
            for (const key of ['text', 'wrong', 'fix']) {
              if (m?.[key] == null) continue;
              const r = checkPair(m[key]);
              if (!r.ok) issues.push(`concepts.${id}.misconceptions[${index}].${key}: ${r.reason}`);
            }
          });
        } else {
          for (const [wrong, correction] of Object.entries(c.misconceptions)) {
            const r = checkPair(correction);
            if (!r.ok) issues.push(`concepts.${id}.misconceptions.${wrong}: ${r.reason}`);
          }
        }
      }
    }
  }

  if (!cart.i18n) issues.push('missing i18n metadata block');
  else {
    if (!Array.isArray(cart.i18n.supported_locales)) issues.push('i18n.supported_locales not an array');
    if (typeof cart.i18n.fr_complete !== 'boolean') issues.push('i18n.fr_complete missing');
    if (cart.i18n.fr_complete === true) {
      const provenance = Object.entries(cart.i18n.translation_provenance || {});
      if (provenance.length === 0) issues.push('i18n.fr_complete requires translation provenance');
      for (const [path, record] of provenance) {
        if (record?.reviewed !== true) issues.push(`i18n.translation_provenance.${path}: not reviewed`);
      }
      const evidence = cart.i18n.review_evidence;
      if (!evidence?.path || !evidence?.sha256 || !evidence?.reviewer || !evidence?.reviewed_on) {
        issues.push('i18n.fr_complete requires hash-bound human review_evidence');
      } else if (!fs.existsSync(evidence.path)) {
        issues.push(`i18n.review_evidence missing: ${evidence.path}`);
      } else {
        const digest = createHash('sha256').update(fs.readFileSync(evidence.path)).digest('hex');
        if (digest !== evidence.sha256) issues.push(`i18n.review_evidence hash changed: ${evidence.path}`);
      }
    }
  }

  return issues;
}

async function main() {
  const args = process.argv.slice(2);
  const strict = args.includes('--strict');
  const release = args.includes('--release');

  let totalCartridges = 0;
  let totalIssues = 0;
  let unfinishedFr = 0;
  const sectionStats = new Map();

  for await (const file of iterateCartridgeFiles()) {
    totalCartridges++;
    const cart = await readCartridge(file.path);
    const issues = auditCartridge(cart, file);
    const stats = sectionStats.get(file.section) || {
      cartridges: 0,
      issueCartridges: 0,
      cleanShape: 0,
      issues: 0,
      frComplete: 0,
    };
    stats.cartridges++;
    if (issues.length > 0) {
      console.log(`\n${file.path}:`);
      for (const issue of issues) console.log(`  - ${issue}`);
      totalIssues += issues.length;
      stats.issueCartridges++;
      stats.issues += issues.length;
    } else {
      stats.cleanShape++;
    }
    if (cart.i18n?.fr_complete === true) stats.frComplete++;
    if (cart.i18n && cart.i18n.fr_complete === false) unfinishedFr++;
    sectionStats.set(file.section, stats);
  }

  console.log(`\nAudited ${totalCartridges} cartridges. ${totalIssues} issue(s). ${unfinishedFr} cartridge(s) with fr_complete:false.`);
  for (const [section, stats] of [...sectionStats.entries()].sort(([a], [b]) => a.localeCompare(b))) {
    console.log(`${section}: ${stats.cleanShape}/${stats.cartridges} shape-clean; ${stats.frComplete}/${stats.cartridges} fr_complete:true; ${stats.issues} issue(s).`);
  }

  if (strict && totalIssues > 0) {
    console.error('STRICT: missing translation pairs.');
    process.exit(1);
  }
  if (release && unfinishedFr > 0) {
    console.error('RELEASE: not all cartridges have fr_complete:true.');
    process.exit(1);
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch(e => { console.error(e.message); process.exit(2); });
}
