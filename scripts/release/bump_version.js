#!/usr/bin/env node
// bump_version — propagate the canonical version to every declared target.
//
// Usage:
//   node scripts/release/bump_version.js X.Y.Z
//   node scripts/release/bump_version.js --check
//   node scripts/release/bump_version.js X.Y.Z --include-cartridges
//
// Refuses to downgrade a published version. Fails on any missing target. The --check
// mode reads every target and exits non-zero if any version differs from the source.

import { join } from 'path';
import {
  REPO_ROOT,
  loadTargets,
  parseSemver,
  compareSemver,
  jsonReplaceVersion,
  regexReplaceVersion,
  jsonReadVersion,
  regexReadVersion,
  iterateCartridges,
} from './lib.js';
import { readFile } from 'fs/promises';

async function readSourceVersion(targets) {
  const { path, field } = targets.source;
  const text = await readFile(join(REPO_ROOT, path), 'utf8');
  return JSON.parse(text)[field];
}

async function applyTarget(target, oldV, newV) {
  const abs = join(REPO_ROOT, target.path);
  if (target.format === 'json') {
    const fields = target.fields || target.field;
    return jsonReplaceVersion(abs, fields, oldV, newV);
  }
  if (target.format === 'regex') {
    return regexReplaceVersion(abs, target.pattern, target.flags || '', oldV, newV);
  }
  throw new Error(`Unknown target format: ${target.format}`);
}

async function readTargetVersion(target) {
  const abs = join(REPO_ROOT, target.path);
  if (target.format === 'json') {
    const fields = target.fields || target.field;
    const out = await jsonReadVersion(abs, fields);
    return out;
  }
  if (target.format === 'regex') {
    const v = await regexReadVersion(abs, target.pattern, target.flags || '');
    return [{ field: target.pattern, value: v }];
  }
  return [];
}

async function checkDrift() {
  const targets = await loadTargets();
  const source = await readSourceVersion(targets);
  let drift = 0;
  console.log(`Canonical version (${targets.source.path}#${targets.source.field}): ${source}`);
  for (const t of targets.targets) {
    const reads = await readTargetVersion(t);
    for (const r of reads) {
      if (r.value === undefined) {
        console.error(`MISSING: ${t.path}:${r.field}`);
        drift++;
      } else if (r.value !== source) {
        console.error(`DRIFT:   ${t.path}:${r.field} = ${r.value} (expected ${source})`);
        drift++;
      } else {
        console.log(`OK:      ${t.path}:${r.field} = ${r.value}`);
      }
    }
  }
  if (drift > 0) {
    console.error(`\n${drift} drift/missing target(s).`);
    process.exit(1);
  }
  console.log('\nNo drift.');
}

async function bump(newVersion, opts) {
  const targets = await loadTargets();
  const source = await readSourceVersion(targets);
  parseSemver(newVersion); // throws if invalid

  if (compareSemver(newVersion, source) < 0 && !opts.allowDowngrade) {
    console.error(`REFUSE: ${newVersion} < current ${source}. Use --allow-downgrade only for unpublished local rebaselines.`);
    process.exit(1);
  }
  if (compareSemver(newVersion, source) === 0) {
    console.error(`NOOP:  ${newVersion} == current ${source}. Nothing to do.`);
    process.exit(0);
  }

  console.log(`Bumping ${source} -> ${newVersion}`);
  let touched = 0;
  let missing = 0;
  for (const t of targets.targets) {
    const r = await applyTarget(t, source, newVersion);
    if (r.missing) {
      console.error(`MISSING: ${t.path} (target not found)`);
      missing++;
      continue;
    }
    if (r.changed) {
      console.log(`UPDATED: ${t.path}`);
      touched++;
    } else {
      console.log(`UNCHANGED: ${t.path} (already ${newVersion})`);
    }
  }

  if (opts.includeCartridges) {
    const cartTarget = targets.optional_targets.find(o => o.id === 'cartridges');
    if (cartTarget) {
      let n = 0;
      for await (const file of iterateCartridges('data/cartridges')) {
        const r = await jsonReplaceVersion(file, cartTarget.field, source, newVersion);
        if (r.changed) n++;
      }
      console.log(`UPDATED: ${n} cartridge cartridge_version fields`);
    }
  } else {
    console.log('NOTE: cartridges NOT bumped. Pass --include-cartridges if this release is a cartridge schema change.');
  }

  if (missing > 0) {
    console.error(`\nFAIL: ${missing} target(s) missing. Tree is in inconsistent state — fix before committing.`);
    process.exit(1);
  }
  console.log(`\nDone. ${touched} target(s) updated.`);
}

async function main() {
  const args = process.argv.slice(2);
  if (args.includes('--check')) return checkDrift();
  const newVersion = args.find(a => /^\d+\.\d+\.\d+$/.test(a));
  if (!newVersion) {
    console.error('Usage: bump_version.js X.Y.Z [--include-cartridges] | --check');
    process.exit(2);
  }
  await bump(newVersion, {
    includeCartridges: args.includes('--include-cartridges'),
    allowDowngrade: args.includes('--allow-downgrade'),
  });
}

main().catch(e => { console.error(e.message); process.exit(2); });
