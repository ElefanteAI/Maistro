#!/usr/bin/env node

import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { discoverCartridgeEntries } from '../lib/cartridge-discovery.js';
import { behavioralCartridgeSha256 } from '../lib/behavioral-cartridge-hash.js';

const args = process.argv.slice(2);
const valueFor = flag => {
  const index = args.indexOf(flag);
  return index >= 0 ? args[index + 1] : null;
};
const cartridgeId = valueFor('--cartridge');
const evidencePath = valueFor('--evidence');
if (!cartridgeId || !evidencePath) {
  throw new Error('Usage: npm run register:fr-review -- --cartridge <id> --evidence <human-review.json> [--dry-run]');
}
const evidenceRoot = `${path.resolve('data/certification/french-review')}${path.sep}`;
const testPreview = args.includes('--dry-run') && args.includes('--allow-test-evidence');
if (!path.resolve(evidencePath).startsWith(evidenceRoot) && !testPreview) {
  throw new Error('French review evidence must stay under data/certification/french-review/');
}
const entry = discoverCartridgeEntries().find(item => item.cartridge.question_id === cartridgeId);
if (!entry) throw new Error(`unknown cartridge: ${cartridgeId}`);
const evidence = JSON.parse(fs.readFileSync(evidencePath, 'utf8'));
if (evidence.schema_version !== 1 || evidence.cartridge_id !== cartridgeId || evidence.decision !== 'APPROVED') {
  throw new Error('review evidence requires schema_version 1, matching cartridge_id, and decision APPROVED');
}
if (!String(evidence.reviewer || '').trim() || !/^\d{4}-\d{2}-\d{2}$/.test(evidence.reviewed_on || '')) {
  throw new Error('review evidence requires reviewer and reviewed_on (YYYY-MM-DD)');
}
const behavioralHash = behavioralCartridgeSha256(entry.cartridge);
if (evidence.behavioral_sha256 !== behavioralHash) throw new Error('review evidence targets stale cartridge content');
const provenance = entry.cartridge.i18n?.translation_provenance || {};
const expectedPaths = Object.keys(provenance).sort();
const reviewedPaths = [...new Set(evidence.reviewed_paths || [])].sort();
if (JSON.stringify(reviewedPaths) !== JSON.stringify(expectedPaths)) {
  throw new Error(`review evidence must cover all ${expectedPaths.length} translation provenance paths exactly`);
}
const evidenceHash = createHash('sha256').update(fs.readFileSync(evidencePath)).digest('hex');
for (const record of Object.values(provenance)) record.reviewed = true;
entry.cartridge.i18n.fr_complete = true;
entry.cartridge.i18n.review_evidence = {
  path: evidencePath,
  sha256: evidenceHash,
  reviewer: evidence.reviewer,
  reviewed_on: evidence.reviewed_on,
};
const rendered = `${JSON.stringify(entry.cartridge, null, 2)}\n`;
if (args.includes('--dry-run')) process.stdout.write(rendered);
else {
  const temporary = `${entry.source}.tmp-${process.pid}`;
  fs.writeFileSync(temporary, rendered, { flag: 'wx' });
  fs.renameSync(temporary, entry.source);
  console.log(`FRENCH REVIEW: APPROVED (${cartridgeId}; ${expectedPaths.length} fields)`);
}
