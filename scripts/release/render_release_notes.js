#!/usr/bin/env node
// render_release_notes — extract a single CHANGELOG section to a file.
//
// Usage:
//   node scripts/release/render_release_notes.js v6.5.2 --output release-notes.md
//   node scripts/release/render_release_notes.js 6.5.2

import { writeFile } from 'fs/promises';
import { loadTargets, readChangelog, findChangelogSection } from './lib.js';

async function main() {
  const args = process.argv.slice(2);
  const outputIdx = args.indexOf('--output');
  const outPath = outputIdx >= 0 ? args[outputIdx + 1] : null;
  const skip = new Set();
  if (outputIdx >= 0) { skip.add(outputIdx); skip.add(outputIdx + 1); }
  const positional = args.filter((a, i) => !skip.has(i) && !a.startsWith('--'));
  const tagOrVersion = positional[0];
  if (!tagOrVersion) {
    console.error('Usage: render_release_notes.js <vX.Y.Z|X.Y.Z> [--output FILE]');
    process.exit(2);
  }
  const version = tagOrVersion.replace(/^v/, '');

  const targets = await loadTargets();
  const changelog = await readChangelog();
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
