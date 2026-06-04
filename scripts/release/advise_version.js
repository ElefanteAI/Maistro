#!/usr/bin/env node
// advise_version — recommend the next semver bump from the staged diff.
//
// Usage:
//   node scripts/release/advise_version.js
//   node scripts/release/advise_version.js --check X.Y.Z
//
// Default mode: prints PATCH/MINOR/MAJOR + target version + reason. Does not mutate files.
// Check mode: verifies the requested version is plausible AND that CHANGELOG.md
// has a matching `## [X.Y.Z] — YYYY-MM-DD` entry.

import { execSync } from 'child_process';
import { readCanonicalVersion, readChangelog, loadTargets, findChangelogSection, parseSemver, compareSemver } from './lib.js';

function stagedDiff() {
  try {
    return execSync('git diff --cached', { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  } catch {
    return '';
  }
}

function adviseFromDiff(diff) {
  const reasons = [];
  let bump = 'PATCH';

  // Heuristics — conservative; choose smallest valid bump on uncertainty.
  if (/BREAKING|removed|breaking change|incompatible|migration required/i.test(diff)) {
    bump = 'MAJOR'; reasons.push('breaking-language detected in staged diff');
  } else if (/\bfeat\b|\bAdded\b|new endpoint|new flag|new field|new feature/i.test(diff)) {
    if (bump !== 'MAJOR') bump = 'MINOR';
    reasons.push('feature/addition language detected');
  } else {
    reasons.push('no breaking or feature signals — defaulting to PATCH');
  }

  // Schema-level signals (cartridge changes)
  const cartChanged = (diff.match(/data\/cartridges\/.+\.json/g) || []).length;
  if (cartChanged > 5) reasons.push(`${cartChanged} cartridge files staged — schema bump may apply (see --include-cartridges)`);

  return { bump, reasons };
}

function nextVersion(current, bump) {
  const { major, minor, patch } = parseSemver(current);
  if (bump === 'MAJOR') return `${major + 1}.0.0`;
  if (bump === 'MINOR') return `${major}.${minor + 1}.0`;
  return `${major}.${minor}.${patch + 1}`;
}

async function main() {
  const args = process.argv.slice(2);
  const checkIdx = args.indexOf('--check');
  const targets = await loadTargets();
  const current = await readCanonicalVersion();

  if (checkIdx >= 0) {
    const requested = args[checkIdx + 1];
    if (!requested) { console.error('--check requires X.Y.Z'); process.exit(2); }
    const cmp = compareSemver(requested, current);
    if (cmp < 0) {
      console.error(`FAIL: requested ${requested} is lower than current ${current}.`);
      process.exit(1);
    }
    if (cmp === 0) {
      console.error(`FAIL: requested ${requested} equals current ${current} — nothing to release.`);
      process.exit(1);
    }
    const changelog = await readChangelog();
    const section = findChangelogSection(changelog, requested, targets.changelog.heading_regex);
    if (!section) {
      console.error(`FAIL: CHANGELOG.md has no entry "## [${requested}] — YYYY-MM-DD" (or "- " variant).`);
      console.error('Add the release section before tagging.');
      process.exit(1);
    }
    const diff = stagedDiff();
    const { bump } = adviseFromDiff(diff);
    const expected = nextVersion(current, bump);
    if (requested !== expected) {
      console.error(`NOTE: heuristic advised ${bump} -> ${expected}, but you chose ${requested}. Acceptable if the override is intentional.`);
    }
    console.log(`OK: ${requested} is plausible. CHANGELOG entry dated ${section.date}.`);
    return;
  }

  const diff = stagedDiff();
  const { bump, reasons } = adviseFromDiff(diff);
  const target = nextVersion(current, bump);
  console.log(`Current: ${current}`);
  console.log(`Recommended bump: ${bump}`);
  console.log(`Target version: ${target}`);
  console.log('Reasons:');
  for (const r of reasons) console.log(`  - ${r}`);
  console.log('');
  console.log('Next steps:');
  console.log(`  1. Add a CHANGELOG entry: ## [${target}] — YYYY-MM-DD`);
  console.log(`  2. Run: node scripts/release/advise_version.js --check ${target}`);
  console.log(`  3. Run: node scripts/release/bump_version.js ${target}`);
  console.log(`  4. Run: node scripts/release/bump_version.js --check`);
  console.log(`  5. Commit, tag v${target}, push branch and tag.`);
}

main().catch(e => { console.error(e.message); process.exit(2); });
