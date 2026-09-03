#!/usr/bin/env node
// render_release_notes — extract a single CHANGELOG section to a file.
//
// Usage:
//   node scripts/release/render_release_notes.js v6.5.2 --output release-notes.md
//   node scripts/release/render_release_notes.js 6.5.2
//   node scripts/release/render_release_notes.js v6.5.2 --require-unreleased-empty

import { writeFile } from 'fs/promises';
import { loadTargets, readChangelog, findChangelogSection } from './lib.js';

async function main() {
  const args = process.argv.slice(2);
  const outputIdx = args.indexOf('--output');
  const outPath = outputIdx >= 0 ? args[outputIdx + 1] : null;
  const requireUnreleasedEmpty = args.includes('--require-unreleased-empty');
  const skip = new Set();
  if (outputIdx >= 0) { skip.add(outputIdx); skip.add(outputIdx + 1); }
  const positional = args.filter((a, i) => !skip.has(i) && !a.startsWith('--'));
  const tagOrVersion = positional[0];
  if (!tagOrVersion) {
    console.error('Usage: render_release_notes.js <vX.Y.Z|X.Y.Z> [--output FILE] [--require-unreleased-empty]');
    process.exit(2);
  }
  const version = tagOrVersion.replace(/^v/, '');

  const targets = await loadTargets();
  const changelog = await readChangelog();
  if (requireUnreleasedEmpty) {
    const lines = changelog.split('\n');
    const start = lines.findIndex(line => line.trim() === '## [Unreleased]');
    const end = start < 0
      ? -1
      : lines.findIndex((line, index) => index > start && /^## \[/.test(line));
    const body = start < 0 ? null : lines.slice(start + 1, end < 0 ? lines.length : end).join('\n').trim();
    if (body == null) {
      console.error('FAIL: CHANGELOG.md has no [Unreleased] section');
      process.exit(1);
    }
    if (body) {
      console.error('FAIL: CHANGELOG.md still contains Unreleased changes; assign them to the intended release before tagging');
      process.exit(1);
    }
  }
  const section = findChangelogSection(changelog, version, targets.changelog.heading_regex);
  if (!section) {
    console.error(`FAIL: no CHANGELOG entry for ${version}`);
    process.exit(1);
  }

  // Strip the heading line from the body so release notes don't double up the title.
  const lines = section.body.split('\n');
  const body = lines.slice(1).join('\n').trim() + '\n';

  if (outPath) {
    await writeFile(outPath, body);
    console.error(`Wrote ${outPath} (${body.length} bytes) for ${version}, dated ${section.date}.`);
  } else {
    process.stdout.write(body);
  }
}

main().catch(e => { console.error(e.message); process.exit(2); });
